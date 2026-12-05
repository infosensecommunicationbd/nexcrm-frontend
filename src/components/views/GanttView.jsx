import { useTranslation } from 'react-i18next';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LABELS } from '../../constants/labels';
import { isTaskOverdue } from '../../constants/crmOptions';
import LoadingState from '../ui/LoadingState';
import EmptyState from '../ui/EmptyState';
import UserAvatar from '../ui/UserAvatar';
import Tooltip from '../ui/Tooltip';
import { useToast } from '../ui/Toast';
import { useConfirm } from '../ui/ConfirmDialog';
import { exportTimelinePng, exportTimelinePdf } from '../../utils/exportTimeline';

/**
 * GanttView — a custom, dependency-free timeline for tasks.
 *
 * Bars span start_date → due_date. Tasks with only a due date render as a single
 * day; tasks with no dates are listed in an "Unscheduled" tray below the chart.
 * Dates are parsed/compared timezone-safely (string YYYY-MM-DD), never via
 * new Date('YYYY-MM-DD') which is UTC-parsed and off-by-one in negative offsets.
 *
 * Drag a bar to reschedule (shifts start+due, preserving duration); drag the
 * right edge to change the due date. Commits via onTaskReschedule.
 */

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const LEFT_W = 288; // 18rem — matches the CalendarView aside
const HEADER_H = 56;
const BAND_H = 24; // month band at the top of the header
const TICK_H = HEADER_H - BAND_H; // tick row (Day: one row; Week: label row + day-number strip)
const WEEK_LABEL_H = 16;
const WEEK_DAY_H = TICK_H - WEEK_LABEL_H;
const ROW_H = 44;
const GROUP_H = 38;
const MIN_BAR_PX = 14;
const DAY_WIDTH = { day: 40, week: 18, month: 7 };
const PAD = { day: 3, week: 7, month: 14 };

// More than this many concurrent (overlapping) tasks on a single day flags an
// assignee as over-allocated in the Workload panel.
const OVERLOAD_THRESHOLD = 3;

// Keyed to the canonical task vocabulary (todo/pending/due/completed), with the
// legacy values (open/in_progress/closed/done/…) kept as aliases so older rows
// still colour correctly instead of falling back to default slate.
const STATUS_BAR_COLORS = {
  todo: 'bg-primary-600 text-white',
  pending: 'bg-amber-500 text-white',
  due: 'bg-red-500 text-white',
  completed: 'bg-emerald-500 text-white',
  // legacy aliases
  open: 'bg-primary-600 text-white',
  in_progress: 'bg-amber-500 text-white',
  in_review: 'bg-amber-500 text-white',
  blocked: 'bg-red-500 text-white',
  done: 'bg-emerald-500 text-white',
  closed: 'bg-slate-400 text-white',
};
const PRIORITY_BAR_COLORS = {
  none: 'bg-slate-400 text-white',
  low: 'bg-slate-400 text-white',
  medium: 'bg-primary-600 text-white',
  high: 'bg-amber-500 text-white',
  urgent: 'bg-red-500 text-white',
};

/* -------------------- timezone-safe date helpers -------------------- */

function parseRecordDate(value) {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) {
    const [year, month, day] = value.slice(0, 10).split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date, n) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
}

// Math.round (not floor) absorbs the ±1h DST wobble between two local midnights.
function diffInDays(a, b) {
  return Math.round((startOfDay(b) - startOfDay(a)) / 86400000);
}

function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function formatHuman(date) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// "Sep 2" — the compact form used by the axis labels and the bar end-date pill.
function formatShort(date) {
  return `${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}`;
}

// Week-run label: "Sep 13" (1 day) · "Sep 13 – 19" (same month) · "Sep 27 – Oct 3"
// (crosses a month). `full=false` drops the range suffix for narrow ticks.
function formatWeekRange(start, end, full) {
  const head = formatShort(start);
  if (!full || isSameDay(start, end)) return head;
  if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
    return `${head} – ${end.getDate()}`;
  }
  return `${head} – ${formatShort(end)}`;
}

/* -------------------- axis builders -------------------- */

function buildBands(days, dayWidth) {
  const bands = [];
  let cur = null;
  days.forEach((d, i) => {
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    if (!cur || cur.key !== key) {
      if (cur) bands.push(cur);
      cur = { key, label: `${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`, left: i * dayWidth, width: dayWidth };
    } else {
      cur.width += dayWidth;
    }
  });
  if (cur) bands.push(cur);
  return bands;
}

function buildTicks(days, zoom, dayWidth, today) {
  if (zoom === 'month') return [];
  if (zoom === 'day') {
    return days.map((d, i) => ({
      key: i,
      label: String(d.getDate()),
      left: i * dayWidth,
      width: dayWidth,
      weekend: d.getDay() === 0 || d.getDay() === 6,
      today: isSameDay(d, today),
    }));
  }
  // week — group from each Sunday. Each run is labelled as a date RANGE anchored
  // (left-aligned) at its Sunday boundary, so the label never floats over the
  // middle of the week. Ticks narrower than 48px drop the range suffix.
  const ticks = [];
  let i = 0;
  while (i < days.length) {
    const d = days[i];
    let len = 1;
    while (i + len < days.length && days[i + len].getDay() !== 0) len += 1;
    const width = len * dayWidth;
    ticks.push({
      key: i,
      label: formatWeekRange(d, days[i + len - 1], width >= 48),
      left: i * dayWidth,
      width,
      weekend: false,
      today: false,
    });
    i += len;
  }
  return ticks;
}

/* -------------------- grouping -------------------- */

function buildGroups(tasks, grouping, custom) {
  if (grouping === 'none') return [{ id: '__all', label: null, tasks }];

  // Generic grouping by an arbitrary dimension (e.g. event type) — driven by the
  // optional getGroupKey/getGroupLabel/groupOrder props. Project linkage is N/A
  // here, so projectId stays null and rows order by the supplied groupOrder.
  if (typeof custom?.getGroupKey === 'function') {
    const order = [];
    const map = new Map();
    tasks.forEach((t) => {
      const key = custom.getGroupKey(t);
      const id = key == null ? '__none' : String(key);
      if (!map.has(id)) {
        map.set(id, { id, label: custom.getGroupLabel ? custom.getGroupLabel(key) : id, projectId: null, tasks: [] });
        order.push(id);
      }
      map.get(id).tasks.push(t);
    });
    const ord = Array.isArray(custom.groupOrder) ? custom.groupOrder.map(String) : [];
    order.sort((a, b) => {
      const ia = ord.indexOf(a);
      const ib = ord.indexOf(b);
      if (ia === -1 && ib === -1) return 0;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    return order.map((id) => map.get(id));
  }

  const order = [];
  const map = new Map();
  tasks.forEach((t) => {
    let id;
    let label;
    let projectId = null;
    if (grouping === 'section') {
      id = t.section_id == null ? '__none' : String(t.section_id);
      label = t.section?.name || (typeof t.section === 'string' ? t.section : null) || 'No section';
    } else if (grouping === 'project') {
      projectId = t.project_id ?? null;
      id = projectId == null ? '__none' : String(projectId);
      label = t.project_name || t.project?.name || 'No project';
    } else {
      id = t.assigned_to == null ? '__none' : String(t.assigned_to);
      label = t.assignee_name || t.assignee?.name || 'Unassigned';
    }
    if (!map.has(id)) {
      map.set(id, { id, label, projectId, tasks: [] });
      order.push(id);
    }
    map.get(id).tasks.push(t);
  });
  // '__none' bucket sorts last
  order.sort((a, b) => (a === '__none' ? 1 : b === '__none' ? -1 : 0));
  return order.map((id) => map.get(id));
}

/* -------------------- validated-drag clamping -------------------- */

// Clamp a [start, end] range into a project's [ps, pe] window (either bound may
// be null). The duration is preserved when possible; if the task is longer than
// the window it pins to the bounds. Returns whether anything was clamped.
function clampRangeToWindow(start, end, ps, pe) {
  if (!ps && !pe) return { start, end, clamped: false };
  let s = start;
  let e = end;
  const dur = Math.max(0, diffInDays(s, e));
  if (ps && diffInDays(ps, s) < 0) { // starts before the window
    s = ps;
    e = addDays(s, dur);
  }
  if (pe && diffInDays(e, pe) < 0) { // ends after the window
    e = pe;
    s = addDays(e, -dur);
    if (ps && diffInDays(ps, s) < 0) s = ps; // duration exceeds window → pin start
  }
  const clamped = diffInDays(start, s) !== 0 || diffInDays(end, e) !== 0;
  return { start: s, end: e, clamped };
}

/* -------------------- dependency arrows + critical path -------------------- */

// A horizontal cubic bezier from a predecessor's finish (x1,y1) to a successor's
// start (x2,y2). Handles backward edges (successor left of predecessor) gracefully.
function connectorPath(x1, y1, x2, y2) {
  const dx = Math.max(24, Math.abs(x2 - x1) / 2);
  return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
}

// Critical-path via CPM forward/backward pass over the dependency DAG. Only tasks
// that participate in an edge (and have a duration) are considered; tasks with
// zero total slack are "critical". Returns a Set of critical task ids.
function computeCriticalPath(edges, durationById) {
  const nodes = new Set();
  edges.forEach(({ predecessorId, successorId }) => {
    if (durationById.has(predecessorId) && durationById.has(successorId)) {
      nodes.add(predecessorId);
      nodes.add(successorId);
    }
  });
  if (nodes.size === 0) return new Set();

  const preds = new Map();
  const succs = new Map();
  nodes.forEach((n) => { preds.set(n, []); succs.set(n, []); });
  edges.forEach(({ predecessorId, successorId }) => {
    if (!nodes.has(predecessorId) || !nodes.has(successorId)) return;
    preds.get(successorId).push(predecessorId);
    succs.get(predecessorId).push(successorId);
  });

  // Kahn topological order
  const indeg = new Map();
  nodes.forEach((n) => indeg.set(n, preds.get(n).length));
  const queue = [...nodes].filter((n) => indeg.get(n) === 0);
  const topo = [];
  while (queue.length) {
    const n = queue.shift();
    topo.push(n);
    succs.get(n).forEach((s) => {
      indeg.set(s, indeg.get(s) - 1);
      if (indeg.get(s) === 0) queue.push(s);
    });
  }
  if (topo.length !== nodes.size) return new Set(); // cycle (shouldn't happen) → bail

  const ES = new Map();
  const EF = new Map();
  topo.forEach((n) => {
    const es = Math.max(0, ...preds.get(n).map((p) => EF.get(p)));
    ES.set(n, es);
    EF.set(n, es + durationById.get(n));
  });
  const projectEnd = Math.max(0, ...[...nodes].map((n) => EF.get(n)));

  const LS = new Map();
  [...topo].reverse().forEach((n) => {
    const sl = succs.get(n);
    const lf = sl.length ? Math.min(...sl.map((s) => LS.get(s))) : projectEnd;
    LS.set(n, lf - durationById.get(n));
  });

  const critical = new Set();
  nodes.forEach((n) => { if (LS.get(n) - ES.get(n) === 0) critical.add(n); });
  return critical;
}

/* ==================================================================== */

export default function GanttView({
  data = [],
  titleKey = 'title',
  startKey = 'start_date',
  endKey = 'due_date',
  onItemClick,
  onTaskReschedule,
  onAddDependency,
  onRemoveDependency,
  loading = false,
  grouping: groupingProp = 'none',
  colorBy: colorByProp = 'status',
  statusColors = STATUS_BAR_COLORS,
  priorityColors = PRIORITY_BAR_COLORS,
  statusLabels = {},
  priorityLabels = {},
  defaultZoom = 'week',
  // --- generic reuse hooks (all optional; defaults preserve task behavior) ---
  // When provided, overrides the per-bar status/priority color (and hides the
  // "Color by" dropdown). Used by My Calendar to color by event TYPE.
  barColorClass,
  // Group rows by an arbitrary dimension instead of project/section/assignee.
  getGroupKey,
  getGroupLabel,
  groupOrder,
  groupingOptions,
  // Optional leading glyph rendered inside each bar (e.g. a calendar event icon).
  itemIcon,
  // Per-item drag capability resolver → 'none' | 'move' | 'resize'. Lets a mixed
  // feed make some bars movable, some resizable, and some locked. When omitted,
  // every bar is fully draggable ('resize') iff onTaskReschedule is supplied.
  getDragMode,
  // Toggle task-only chrome off for read-only/non-task data.
  showWorkload = true,
  markOverdue = true,
  // Empty-state copy (defaults match the task-specific wording).
  emptyTitle = 'No tasks to schedule',
  emptyDescription,
  emptyScheduledText,
}) {
  const { t } = useTranslation('views');
  emptyDescription = emptyDescription ?? t('views:gantt.emptyDescription');
  const [zoom, setZoom] = useState(defaultZoom);
  const [grouping, setGrouping] = useState(groupingProp);
  const [colorBy, setColorBy] = useState(colorByProp);
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [trayOpen, setTrayOpen] = useState(false);
  const [workloadOpen, setWorkloadOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showDeps, setShowDeps] = useState(true);
  const [showCritical, setShowCritical] = useState(false);
  const [linkDrag, setLinkDrag] = useState(null); // { sourceId, x1, y1, x2, y2 } during a connector drag
  const [drag, setDrag] = useState(null); // { taskId, mode, startX, origStart, origEnd, deltaDays }
  const [hoveredId, setHoveredId] = useState(null); // bar under the pointer → shows its end-date pill
  const scrollRef = useRef(null);
  const contentRef = useRef(null);
  const didAutoScrollRef = useRef(false);
  const movedRef = useRef(false);
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();

  // Bars are draggable only when a reschedule handler is supplied. Read-only
  // consumers (e.g. My Calendar's aggregate feed) omit it → no drag/resize.
  const canReschedule = !!onTaskReschedule;

  const dayWidth = DAY_WIDTH[zoom];
  const today = useMemo(() => startOfDay(new Date()), []);

  const { scheduled, unscheduled } = useMemo(() => {
    const s = [];
    const u = [];
    data.forEach((t) => {
      if (t[startKey] || t[endKey]) s.push(t);
      else u.push(t);
    });
    return { scheduled: s, unscheduled: u };
  }, [data, startKey, endKey]);

  // Chart domain: min/max across all scheduled dates + today, padded.
  const domain = useMemo(() => {
    let min = today;
    let max = today;
    scheduled.forEach((t) => {
      const s = parseRecordDate(t[startKey]) || parseRecordDate(t[endKey]);
      const e = parseRecordDate(t[endKey]) || parseRecordDate(t[startKey]);
      if (s && s < min) min = s;
      if (e && e > max) max = e;
    });
    const pad = PAD[zoom];
    const rangeStart = addDays(min, -pad);
    const rangeEnd = addDays(max, pad);
    const totalDays = diffInDays(rangeStart, rangeEnd) + 1;
    return { rangeStart, totalDays, width: totalDays * dayWidth };
  }, [scheduled, today, zoom, dayWidth, startKey, endKey]);

  const days = useMemo(
    () => Array.from({ length: domain.totalDays }, (_, i) => addDays(domain.rangeStart, i)),
    [domain]
  );
  const bands = useMemo(() => buildBands(days, dayWidth), [days, dayWidth]);
  const ticks = useMemo(() => buildTicks(days, zoom, dayWidth, today), [days, zoom, dayWidth, today]);
  const todayPx = useMemo(() => diffInDays(domain.rangeStart, today) * dayWidth, [domain, today, dayWidth]);

  const groups = useMemo(
    () => buildGroups(scheduled, grouping, { getGroupKey, getGroupLabel, groupOrder }),
    [scheduled, grouping, getGroupKey, getGroupLabel, groupOrder]
  );

  // Milestone markers are derived from the tasks themselves (each task carries its
  // milestone with a due_date). NOTE: only milestones that have at least one task
  // in the current list appear — a dedicated milestones feed would be a follow-up.
  const milestones = useMemo(() => {
    const map = new Map();
    data.forEach((t) => {
      const m = t.milestone;
      if (m && m.id != null && m.due_date && !map.has(m.id)) {
        map.set(m.id, {
          id: m.id,
          name: m.name || 'Milestone',
          due_date: String(m.due_date).slice(0, 10),
          project_id: m.project_id ?? t.project_id ?? null,
          status: m.status || null,
        });
      }
    });
    return Array.from(map.values());
  }, [data]);

  // Resource allocation: bucket scheduled tasks by assignee and flag days where an
  // assignee has more than OVERLOAD_THRESHOLD overlapping tasks (over-allocated).
  const workload = useMemo(() => {
    const buckets = new Map();
    scheduled.forEach((t) => {
      const id = t.assigned_to == null ? '__none' : String(t.assigned_to);
      if (!buckets.has(id)) {
        buckets.set(id, {
          id,
          name: t.assignee_name || t.assignee?.name || 'Unassigned',
          avatar: t.assignee_avatar_url || t.assignee?.avatar_url || null,
          assignedTo: t.assigned_to ?? null,
          tasks: [],
          spans: [],
        });
      }
      const b = buckets.get(id);
      b.tasks.push(t);
      const s = parseRecordDate(t[startKey]) || parseRecordDate(t[endKey]);
      let e = parseRecordDate(t[endKey]) || parseRecordDate(t[startKey]);
      if (s && e) {
        if (diffInDays(s, e) < 0) e = s;
        b.spans.push([s, e]);
      }
    });
    const list = Array.from(buckets.values()).map((b) => {
      const dayCounts = new Map();
      b.spans.forEach(([s, e]) => {
        let d = s;
        // Bound the walk so a stray multi-year span can't run away.
        let guard = 0;
        while (diffInDays(d, e) >= 0 && guard < 3660) {
          const k = formatDayKey(d);
          dayCounts.set(k, (dayCounts.get(k) || 0) + 1);
          d = addDays(d, 1);
          guard += 1;
        }
      });
      let overloadedDays = 0;
      dayCounts.forEach((c) => { if (c > OVERLOAD_THRESHOLD) overloadedDays += 1; });
      return { ...b, count: b.tasks.length, scheduledDays: dayCounts.size, overloadedDays };
    });
    list.sort((a, b) => (a.id === '__none' ? 1 : b.id === '__none' ? -1 : b.count - a.count));
    return list;
  }, [scheduled, startKey, endKey]);

  const taskById = useMemo(() => {
    const m = new Map();
    data.forEach((t) => m.set(t.id, t));
    return m;
  }, [data]);

  // Flatten every task's predecessors into edges {predecessorId → successorId}.
  const edges = useMemo(() => {
    const list = [];
    data.forEach((t) => {
      (t.dependencies || []).forEach((d) => {
        if (d.depends_on_task_id != null) {
          list.push({ successorId: t.id, predecessorId: d.depends_on_task_id, depId: d.id });
        }
      });
    });
    return list;
  }, [data]);

  const hasDeps = edges.length > 0;

  // Critical path over the dependency DAG (durations from each task's own dates).
  const criticalSet = useMemo(() => {
    if (!hasDeps) return new Set();
    const durationById = new Map();
    data.forEach((t) => {
      const s = parseRecordDate(t[startKey]) || parseRecordDate(t[endKey]);
      const e = parseRecordDate(t[endKey]) || parseRecordDate(t[startKey]);
      if (s && e) durationById.set(t.id, Math.max(1, diffInDays(s, e) + 1));
    });
    return computeCriticalPath(edges, durationById);
  }, [data, edges, hasDeps, startKey, endKey]);

  // Top Y (within the content div) of each visible task row, plus total height —
  // for positioning dependency arrows. Collapsed groups contribute no rows.
  const { rowTop, contentHeight } = useMemo(() => {
    const map = new Map();
    let y = HEADER_H;
    groups.forEach((g) => {
      if (g.label != null) y += GROUP_H;
      if (collapsed.has(g.id)) return;
      g.tasks.forEach((t) => { map.set(t.id, y); y += ROW_H; });
    });
    return { rowTop: map, contentHeight: y };
  }, [groups, collapsed]);

  // Auto-scroll so "today" is comfortably in view on first paint.
  useEffect(() => {
    if (didAutoScrollRef.current || !scrollRef.current || domain.width === 0) return;
    didAutoScrollRef.current = true;
    scrollRef.current.scrollLeft = Math.max(0, todayPx - 120);
  }, [todayPx, domain.width]);

  const scrollToToday = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ left: Math.max(0, todayPx - 120), behavior: 'smooth' });
    }
  };

  async function handleExport(kind) {
    setExportOpen(false);
    if (!scrollRef.current || exporting) return;
    setExporting(true);
    try {
      const base = `gantt-${formatDayKey(today)}`;
      if (kind === 'pdf') await exportTimelinePdf(scrollRef.current, base);
      else await exportTimelinePng(scrollRef.current, base);
    } catch {
      toast.error(t('views:gantt.exportFailed'));
    } finally {
      setExporting(false);
    }
  }

  const toggleCollapse = (id) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  /* -------- drag-to-connect a dependency (predecessor finish → successor start) -------- */

  function beginLink(e, task, layout) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const x1 = LEFT_W + layout.left + layout.width;
    const y1 = (rowTop.get(task.id) ?? 0) + ROW_H / 2;
    setLinkDrag({ sourceId: task.id, x1, y1, x2: x1, y2: y1 });
  }

  function moveLink(e) {
    if (!linkDrag) return;
    e.stopPropagation();
    const rect = contentRef.current?.getBoundingClientRect();
    if (!rect) return;
    setLinkDrag((d) => (d ? { ...d, x2: e.clientX - rect.left, y2: e.clientY - rect.top } : d));
  }

  function endLink(e) {
    if (!linkDrag) return;
    e.stopPropagation();
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-gantt-task-id]');
    const targetId = target ? Number(target.getAttribute('data-gantt-task-id')) : null;
    const { sourceId } = linkDrag;
    setLinkDrag(null);
    // The dragged-from bar is the predecessor (its finish); the drop target is the
    // successor (it becomes blocked by the source).
    if (targetId && targetId !== sourceId) {
      onAddDependency?.(targetId, sourceId);
    }
  }

  async function handleRemoveLink(edge) {
    if (!onRemoveDependency) return;
    const ok = await confirm({
      title: 'Remove dependency',
      message: 'Remove this dependency link between the two tasks?',
      confirmLabel: t('common:actions.remove'),
      variant: 'danger',
      requireText: false,
    });
    if (ok) {
      onRemoveDependency(edge.successorId, edge.depId);
    }
  }

  function barLayout(task) {
    const rawStart = parseRecordDate(task[startKey]);
    const rawEnd = parseRecordDate(task[endKey]);
    if (!rawStart && !rawEnd) return null;
    let start = rawStart || rawEnd;
    let end = rawEnd || rawStart;
    let invalid = false;
    if (diffInDays(start, end) < 0) {
      end = start; // clamp start>due to a single day
      invalid = true;
    }
    // Apply live drag preview if this bar is being dragged.
    if (drag && drag.taskId === task.id && drag.deltaDays) {
      if (drag.mode === 'move') {
        start = addDays(start, drag.deltaDays);
        end = addDays(end, drag.deltaDays);
      } else if (drag.mode === 'resize') {
        end = addDays(end, drag.deltaDays);
        if (diffInDays(start, end) < 0) end = start;
      }
    }
    const startOffset = diffInDays(domain.rangeStart, start);
    const span = diffInDays(start, end) + 1;
    return {
      left: startOffset * dayWidth,
      width: Math.max(span * dayWidth, MIN_BAR_PX),
      start,
      end,
      invalid,
      singleDay: !rawStart,
    };
  }

  // Shared overdue rule (past due_date + still open) so the Gantt agrees with
  // every other task surface. Only evaluated when markOverdue is on (tasks).
  function isOverdue(task) {
    return isTaskOverdue(task, today);
  }

  /* -------- drag handlers (pointer-based, snapped to day) -------- */

  function beginDrag(e, task, mode, layout) {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    movedRef.current = false;
    setDrag({ taskId: task.id, mode, startX: e.clientX, origStart: layout.start, origEnd: layout.end, deltaDays: 0 });
  }

  function moveDrag(e) {
    if (!drag) return;
    const deltaDays = Math.round((e.clientX - drag.startX) / dayWidth);
    if (deltaDays !== 0) movedRef.current = true;
    if (deltaDays !== drag.deltaDays) setDrag((d) => (d ? { ...d, deltaDays } : d));
  }

  function endDrag(e) {
    if (!drag) return;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    const { mode, origStart, origEnd, deltaDays, taskId } = drag;
    setDrag(null);
    if (!deltaDays) return;

    // Validated drag: keep the rescheduled task inside its parent project's
    // start–due window (when the task has a project with dates). No window ⇒
    // commit unchanged, as before.
    const task = data.find((t) => t.id === taskId);
    const ps = task?.project?.start_date ? parseRecordDate(task.project.start_date) : null;
    const pe = task?.project?.due_date ? parseRecordDate(task.project.due_date) : null;
    const projName = task?.project_name || task?.project?.name || null;
    const warnClamped = () => {
      const range = [ps ? formatHuman(ps) : null, pe ? formatHuman(pe) : null].filter(Boolean).join(' – ');
      toast.info(`Kept within ${projName ? `"${projName}"` : 'the project'} dates${range ? ` (${range})` : ''}.`);
    };

    if (mode === 'move') {
      const { start, end, clamped } = clampRangeToWindow(
        addDays(origStart, deltaDays),
        addDays(origEnd, deltaDays),
        ps,
        pe,
      );
      if (clamped) warnClamped();
      onTaskReschedule?.(taskId, { start_date: formatDayKey(start), due_date: formatDayKey(end) });
    } else if (mode === 'resize') {
      let newEnd = addDays(origEnd, deltaDays);
      if (diffInDays(origStart, newEnd) < 0) newEnd = origStart;
      let clamped = false;
      if (pe && diffInDays(newEnd, pe) < 0) { newEnd = pe; clamped = true; } // past the project end
      if (diffInDays(origStart, newEnd) < 0) newEnd = origStart; // never before its own start
      if (clamped) warnClamped();
      onTaskReschedule?.(taskId, { due_date: formatDayKey(newEnd) });
    }
  }

  if (loading) {
    return <LoadingState message={t('common:actions.loading')} className="py-16" spinnerClassName="h-8 w-8" />;
  }

  if (data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  // Lane gridlines. The week line repeats every 7 days and is ANCHORED to the
  // first Sunday of the domain (not x=0) so body lines coincide with the header's
  // Sunday tick borders; on Week zoom a fainter per-day line sits underneath so
  // every 18px day column is visible. The anchor is a whole number of days, so
  // the per-day line (and Day zoom) stay aligned to the day grid too.
  const weekAnchorPx = ((7 - domain.rangeStart.getDay()) % 7) * dayWidth;
  const dayLine = (color) =>
    `repeating-linear-gradient(to right, transparent, transparent ${dayWidth - 1}px, ${color} ${dayWidth - 1}px, ${color} ${dayWidth}px)`;
  const weekLine = `repeating-linear-gradient(to right, transparent, transparent ${7 * dayWidth - 1}px, #eef2f7 ${7 * dayWidth - 1}px, #eef2f7 ${7 * dayWidth}px)`;
  const laneBg =
    zoom === 'day'
      ? dayLine('#eef2f7')
      : zoom === 'week'
        ? `${weekLine}, ${dayLine('#f4f6fa')}`
        : 'none';
  const laneBgPosition = zoom === 'month' ? undefined : `${weekAnchorPx}px 0`;

  const ZOOMS = [
    { id: 'day', label: 'Day' },
    { id: 'week', label: t('views:calendar.week') },
    { id: 'month', label: t('views:calendar.month') },
  ];

  const renderBar = (task) => {
    const layout = barLayout(task);
    if (!layout) return null;
    const colorClass =
      (barColorClass ? barColorClass(task) : (colorBy === 'priority' ? priorityColors[task.priority] : statusColors[task.status])) || 'bg-slate-400 text-white';
    const overdue = markOverdue && isOverdue(task);
    const critical = showCritical && criticalSet.has(task.id);
    const title = typeof titleKey === 'function' ? titleKey(task) : task[titleKey];
    const icon = itemIcon ? itemIcon(task) : null;
    // Per-bar drag capability. Default (no getDragMode) = fully draggable when a
    // reschedule handler exists, preserving the Tasks page behavior.
    const dragMode = canReschedule ? (getDragMode ? (getDragMode(task) || 'none') : 'resize') : 'none';
    const canDrag = dragMode !== 'none';
    const canResizeBar = dragMode === 'resize';
    const progress = task.subtasks_total > 0 ? Math.round((task.subtasks_completed / task.subtasks_total) * 100) : null;
    const labelInside = layout.width >= 64;
    const showAvatar = (task.assignee || task.assignee_name) && layout.width >= 100;
    // End-date pill: while the bar is hovered or being moved/resized, print the
    // (live-preview) start → end just right of the bar so the mapping from the
    // bar edge to a day is explicit. Sits past the connector dot when one exists.
    const showDatePill = hoveredId === task.id || drag?.taskId === task.id;
    const pillLabel = isSameDay(layout.start, layout.end)
      ? formatShort(layout.end)
      : `${formatShort(layout.start)} → ${formatShort(layout.end)}`;
    const pillLeft = layout.left + layout.width + (onAddDependency ? 16 : 6);

    const tip = [
      title,
      barColorClass ? null : ((colorBy === 'priority' ? priorityLabels[task.priority] : statusLabels[task.status]) || task.status),
      `${formatHuman(layout.start)} → ${formatHuman(layout.end)}`,
      task.assignee_name ? `Assignee: ${task.assignee_name}` : null,
      progress != null ? `${task.subtasks_completed}/${task.subtasks_total} subtasks` : null,
      task.time_logged_hours ? `⏱ ${task.time_logged_hours}h logged` : null,
      layout.invalid ? 'Start is after due date' : null,
    ].filter(Boolean).join(' · ');

    return (
      <>
        <Tooltip title={title} description={tip}>
          <button
            type="button"
            data-gantt-task-id={task.id}
            onPointerDown={canDrag ? (e) => beginDrag(e, task, 'move', layout) : undefined}
            onPointerMove={canDrag ? moveDrag : undefined}
            onPointerUp={canDrag ? endDrag : undefined}
            onPointerEnter={() => setHoveredId(task.id)}
            onPointerLeave={() => setHoveredId((id) => (id === task.id ? null : id))}
            onClick={() => {
              if (movedRef.current) { movedRef.current = false; return; }
              onItemClick?.(task);
            }}
            style={{ left: layout.left, width: layout.width }}
            className={`group/bar absolute top-1/2 flex h-7 -translate-y-1/2 items-center overflow-hidden rounded-md shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300 ${
              canDrag ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
            } ${colorClass} ${
              critical ? 'ring-2 ring-red-500' : overdue ? 'ring-2 ring-red-400/70' : ''
            } ${layout.invalid ? 'ring-2 ring-amber-400/80' : ''}`}
          >
            {progress != null ? (
              <span className="absolute inset-y-0 left-0 bg-black/15" style={{ width: `${progress}%` }} aria-hidden="true" />
            ) : null}
            {icon ? (
              <span className="relative z-10 ms-1.5 shrink-0 text-xs leading-none" aria-hidden="true">{icon}</span>
            ) : null}
            {labelInside ? (
              <span className={`relative z-10 truncate text-xs font-medium ${icon ? 'ps-1 pe-2' : 'px-2'}`}>{title}</span>
            ) : null}
            {showAvatar ? (
              <span className="relative z-10 ms-auto me-1">
                <UserAvatar user={{ name: task.assignee_name || task.assignee?.name, avatar_url: task.assignee_avatar_url }} size={18} className="ring-1 ring-white/40" />
              </span>
            ) : null}
            {/* right-edge resize handle — stop propagation so the bar's own
                pointer handlers (move/commit) don't also fire from bubbling.
                Only shown when the bar supports resizing (move-only/locked omit it). */}
            {canResizeBar ? (
              <span
                onPointerDown={(e) => beginDrag(e, task, 'resize', layout)}
                onPointerMove={(e) => { e.stopPropagation(); moveDrag(e); }}
                onPointerUp={(e) => { e.stopPropagation(); endDrag(e); }}
                className="absolute inset-y-0 right-0 z-20 w-1.5 cursor-ew-resize bg-white/0 transition-colors group-hover/bar:bg-white/30"
                aria-hidden="true"
              />
            ) : null}
          </button>
        </Tooltip>
        {!labelInside ? (
          <span
            className="pointer-events-none absolute top-1/2 z-0 -translate-y-1/2 truncate text-xs font-medium text-slate-600"
            style={{ left: layout.left + layout.width + 6, maxWidth: 180 }}
          >
            {title}
          </span>
        ) : null}
        {showDatePill ? (
          <span
            className="pointer-events-none absolute top-1/2 z-30 -translate-y-1/2 whitespace-nowrap rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-slate-700 shadow-sm"
            style={{ left: pillLeft }}
            aria-hidden="true"
          >
            {pillLabel}
          </span>
        ) : null}
        {/* connector dot — drag from a bar's finish onto another bar to link them.
            Rendered in the lane (not inside the overflow-hidden bar) so it isn't
            clipped; shown on lane hover or while this bar is the link source. */}
        {onAddDependency ? (
          <span
            onPointerDown={(e) => beginLink(e, task, layout)}
            onPointerMove={moveLink}
            onPointerUp={endLink}
            title={t('views:gantt.dragLinkHint')}
            style={{ left: layout.left + layout.width + 7, top: '50%' }}
            className={`absolute z-30 h-3 w-3 -translate-x-1/2 -translate-y-1/2 cursor-crosshair rounded-full border-2 border-white bg-slate-600 shadow transition-transform hover:scale-110 ${
              linkDrag?.sourceId === task.id ? 'block' : 'hidden group-hover/lane:block'
            }`}
          />
        ) : null}
      </>
    );
  };

  const hasScheduled = scheduled.length > 0;

  return (
    // `isolate` keeps the sticky date header's z-index contained: without its own
    // stacking context the header's z-30 competes at the page root and pokes
    // ABOVE the app TopHeader (z-20) + its Quick Add/Search dropdowns. Isolating
    // resolves the gantt's z-10/20/30 internally so app chrome stays on top.
    <div className="isolate flex flex-col">
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3">
        <div className="inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {ZOOMS.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => setZoom(z.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                zoom === z.id ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {z.label}
            </button>
          ))}
        </div>

        <select
          value={grouping}
          onChange={(e) => setGrouping(e.target.value)}
          className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-100"
          aria-label={t('views:gantt.groupBy')}
        >
          {Array.isArray(groupingOptions) ? (
            groupingOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)
          ) : (
            <>
              <option value="none">{t('views:gantt.noGrouping')}</option>
              <option value="project">{t('views:gantt.groupByProject')}</option>
              <option value="section">{t('views:gantt.groupBySection')}</option>
              <option value="assignee">{t('views:gantt.groupByAssignee')}</option>
            </>
          )}
        </select>

        {barColorClass ? null : (
          <select
            value={colorBy}
            onChange={(e) => setColorBy(e.target.value)}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-100"
            aria-label={t('views:gantt.colorBy')}
          >
            <option value="status">{t('views:gantt.colorByStatus')}</option>
            <option value="priority">{t('views:gantt.colorByPriority')}</option>
          </select>
        )}

        {hasDeps ? (
          <>
            <button
              type="button"
              onClick={() => setShowDeps((v) => !v)}
              aria-pressed={showDeps}
              title={t('views:gantt.dependenciesHint')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                showDeps ? 'border-primary-200 bg-primary-50 text-primary-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>{t('views:gantt.dependencies')}</button>
            <button
              type="button"
              onClick={() => setShowCritical((v) => !v)}
              aria-pressed={showCritical}
              title={t('views:gantt.criticalPathHint')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                showCritical ? 'border-red-200 bg-red-50 text-red-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>{t('views:gantt.criticalPath')}</button>
          </>
        ) : null}

        <button
          type="button"
          onClick={scrollToToday}
          className="inline-flex h-8 items-center rounded-lg border border-primary-200 bg-primary-50 px-3 text-xs font-medium text-primary-700 transition-colors hover:bg-primary-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
        >{t('views:calendar.today')}</button>

        {/* right cluster — workload, export, unscheduled */}
        <div className="ms-auto flex items-center gap-2">
          {showWorkload ? (
            <button
              type="button"
              onClick={() => setWorkloadOpen((o) => !o)}
              aria-pressed={workloadOpen}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 ${
                workloadOpen ? 'border-primary-200 bg-primary-50 text-primary-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a4 4 0 00-3-3.87M9 20H4v-2a4 4 0 013-3.87m6-1.13a4 4 0 10-4-4 4 4 0 004 4z" />
              </svg>{t('projects:tasks.workload')}</button>
          ) : null}

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((o) => !o)}
              disabled={!hasScheduled || exporting}
              aria-haspopup="menu"
              aria-expanded={exportOpen}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M12 4v12m0 0l-4-4m4 4l4-4" />
              </svg>
              {exporting ? 'Exporting…' : 'Export'}
            </button>
            {exportOpen ? (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setExportOpen(false)} aria-hidden="true" />
                <div className="absolute right-0 z-40 mt-1 w-40 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-xl">
                  <button type="button" onClick={() => handleExport('png')} className="block w-full px-3 py-2 text-start text-xs text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-700">{t('views:gantt.pngImage')}</button>
                  <button type="button" onClick={() => handleExport('pdf')} className="block w-full px-3 py-2 text-start text-xs text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-700">{t('views:gantt.pdfDocument')}</button>
                </div>
              </>
            ) : null}
          </div>

          {unscheduled.length > 0 ? (
            <button
              type="button"
              onClick={() => setTrayOpen((o) => !o)}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
            >
              {trayOpen ? 'Hide' : 'Show'} {unscheduled.length} unscheduled
            </button>
          ) : null}
        </div>
      </div>

      {/* timeline */}
      {hasScheduled ? (
        <div ref={scrollRef} className="nexcrm-board-scrollbar relative max-h-[44rem] overflow-auto">
          <div ref={contentRef} className="relative" style={{ width: LEFT_W + domain.width }}>
            {/* header */}
            <div className="sticky top-0 z-30 flex" style={{ height: HEADER_H }}>
              <div
                className="sticky left-0 z-10 flex items-end border-b border-e border-slate-200 bg-white px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-500"
                style={{ width: LEFT_W }}
              >{t('projects:fields.task')}</div>
              <div className="relative bg-white" style={{ width: domain.width }}>
                {/* month band */}
                <div className="relative border-b border-slate-100" style={{ height: 24 }}>
                  {bands.map((b) => (
                    <div
                      key={b.key}
                      className="absolute top-0 truncate border-e border-slate-100 px-2 text-[11px] font-semibold text-slate-500"
                      style={{ left: b.left, width: b.width, lineHeight: '24px' }}
                    >
                      {b.label}
                    </div>
                  ))}
                </div>
                {/* tick row */}
                <div className="relative border-b border-slate-200" style={{ height: TICK_H }}>
                  {zoom === 'week' ? (
                    <>
                      {/* Week ticks: the label is LEFT-aligned at the Sunday boundary (a
                          centred label would float over Wednesday) and reads as a range so
                          the run's last day is explicit. A 1-day run (mid-week domain start)
                          is too narrow for any text — the day strip below still shows it. */}
                      {ticks.map((t) => (
                        <div
                          key={t.key}
                          className="absolute top-0 overflow-visible whitespace-nowrap border-e border-slate-100 px-1 text-start text-[11px] font-medium text-slate-500"
                          style={{ left: t.left, width: t.width, height: TICK_H, lineHeight: `${WEEK_LABEL_H}px` }}
                        >
                          {t.width < 2 * dayWidth ? null : t.label}
                        </div>
                      ))}
                      {/* Per-day strip: day-of-month centred in each 18px column so a bar
                          edge can be read against an exact day. */}
                      {days.map((d, i) => {
                        const dow = d.getDay();
                        const isToday = isSameDay(d, today);
                        return (
                          <div
                            key={i}
                            className={`absolute text-center text-[9px] leading-none ${
                              isToday ? 'font-bold text-primary-700' : dow === 0 || dow === 6 ? 'text-slate-300' : 'text-slate-400'
                            }`}
                            style={{
                              left: i * dayWidth,
                              width: dayWidth,
                              top: WEEK_LABEL_H,
                              height: WEEK_DAY_H,
                              lineHeight: `${WEEK_DAY_H}px`,
                              borderRight: dow === 6 ? undefined : '1px solid #f4f6fa',
                            }}
                          >
                            {d.getDate()}
                          </div>
                        );
                      })}
                    </>
                  ) : (
                    ticks.map((t) => {
                      // Day zoom (unchanged): tight ticks render full-width, left-aligned
                      // and allowed to overflow right, instead of truncating to "3…".
                      const tight = t.width < 48;
                      return (
                        <div
                          key={t.key}
                          className={`absolute top-0 border-e border-slate-100 px-1 text-[11px] ${
                            tight ? 'overflow-visible whitespace-nowrap text-start' : 'truncate text-center'
                          } ${
                            t.today ? 'font-bold text-primary-700' : t.weekend ? 'text-slate-300' : 'text-slate-500'
                          }`}
                          style={{ left: t.left, width: t.width, lineHeight: `${TICK_H}px` }}
                        >
                          {t.label}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* body */}
            {groups.map((group) => {
              const isCollapsed = collapsed.has(group.id);
              return (
                <Fragment key={group.id}>
                  {group.label != null ? (
                    <div className="flex" style={{ height: GROUP_H }}>
                      <div
                        className="sticky left-0 z-20 flex w-full items-center gap-2 border-b border-e border-slate-200 bg-slate-50 px-3 text-xs font-semibold uppercase tracking-wide text-slate-600"
                        style={{ width: LEFT_W }}
                      >
                        <button
                          type="button"
                          onClick={() => toggleCollapse(group.id)}
                          aria-label={isCollapsed ? 'Expand group' : 'Collapse group'}
                          className="flex shrink-0 items-center"
                        >
                          <svg
                            className={`h-3.5 w-3.5 transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2}
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                        {group.projectId != null ? (
                          <button
                            type="button"
                            onClick={() => navigate(`/projects/${group.projectId}`)}
                            title={`Open ${group.label}`}
                            className="truncate text-start normal-case tracking-normal text-slate-700 transition-colors hover:text-primary-700 hover:underline"
                          >
                            {group.label}
                          </button>
                        ) : (
                          <button type="button" onClick={() => toggleCollapse(group.id)} className="truncate text-start">
                            {group.label}
                          </button>
                        )}
                        <span className="ms-1 rounded-full bg-slate-200 px-1.5 text-[10px] text-slate-600">{group.tasks.length}</span>
                      </div>
                      <div className="border-b border-slate-200 bg-slate-50" style={{ width: domain.width }} />
                    </div>
                  ) : null}

                  {isCollapsed
                    ? null
                    : group.tasks.map((task) => {
                        const title = typeof titleKey === 'function' ? titleKey(task) : task[titleKey];
                        return (
                          <div key={task.id} className="flex" style={{ height: ROW_H }}>
                            <div
                              className="sticky left-0 z-20 flex flex-col justify-center border-b border-e border-slate-200 bg-white px-3"
                              style={{ width: LEFT_W }}
                            >
                              <span className="truncate text-sm font-medium text-slate-800">{title}</span>
                              <span className="truncate text-[11px] text-slate-400">
                                {task.project?.name || task.assignee_name || ''}
                              </span>
                            </div>
                            <div
                              className="group/lane relative border-b border-slate-100"
                              style={{ width: domain.width, backgroundImage: laneBg, backgroundPosition: laneBgPosition }}
                            >
                              {renderBar(task)}
                            </div>
                          </div>
                        );
                      })}
                </Fragment>
              );
            })}

            {/* today marker */}
            <div
              className="pointer-events-none absolute z-10 w-px bg-red-400/70"
              style={{ left: LEFT_W + todayPx, top: HEADER_H, bottom: 0 }}
            />

            {/* milestone markers — violet diamonds at each milestone's due date */}
            {milestones.map((m) => {
              const due = parseRecordDate(m.due_date);
              if (!due) return null;
              const off = diffInDays(domain.rangeStart, due);
              if (off < 0 || off >= domain.totalDays) return null;
              const x = LEFT_W + off * dayWidth;
              return (
                <Fragment key={`ms-${m.id}`}>
                  <div
                    className="pointer-events-none absolute z-10 w-px bg-violet-400/60"
                    style={{ left: x, top: HEADER_H, bottom: 0 }}
                  />
                  <Tooltip title={m.name} description={`Milestone · ${formatHuman(due)}${m.status ? ` · ${m.status}` : ''}`}>
                    <button
                      type="button"
                      onClick={() => m.project_id && navigate(`/projects/${m.project_id}`)}
                      style={{ left: x, top: HEADER_H + 8 }}
                      className="absolute z-20 -translate-x-1/2 -translate-y-1/2 cursor-pointer focus-visible:outline-none"
                    >
                      <span className="block h-2.5 w-2.5 rotate-45 rounded-[2px] bg-violet-500 shadow ring-2 ring-white transition-transform hover:scale-125" />
                    </button>
                  </Tooltip>
                </Fragment>
              );
            })}

            {/* dependency arrows (predecessor finish → successor start) */}
            {showDeps && (hasDeps || linkDrag) ? (
              <svg
                className="pointer-events-none absolute left-0 top-0 z-10"
                width={LEFT_W + domain.width}
                height={contentHeight}
                style={{ overflow: 'visible' }}
              >
                <defs>
                  <marker id="gantt-arrow" markerWidth="7" markerHeight="7" refX="5.5" refY="3" orient="auto">
                    <path d="M0,0 L6,3 L0,6 Z" className="fill-slate-400" />
                  </marker>
                  <marker id="gantt-arrow-crit" markerWidth="7" markerHeight="7" refX="5.5" refY="3" orient="auto">
                    <path d="M0,0 L6,3 L0,6 Z" className="fill-red-500" />
                  </marker>
                </defs>
                {edges.map((e) => {
                  const py = rowTop.get(e.predecessorId);
                  const sy = rowTop.get(e.successorId);
                  if (py == null || sy == null) return null; // collapsed / hidden
                  const pTask = taskById.get(e.predecessorId);
                  const sTask = taskById.get(e.successorId);
                  if (!pTask || !sTask) return null;
                  const pl = barLayout(pTask);
                  const sl = barLayout(sTask);
                  if (!pl || !sl) return null; // unscheduled
                  const x1 = LEFT_W + pl.left + pl.width;
                  const y1 = py + ROW_H / 2;
                  const x2 = LEFT_W + sl.left;
                  const y2 = sy + ROW_H / 2;
                  const crit = showCritical && criticalSet.has(e.predecessorId) && criticalSet.has(e.successorId);
                  return (
                    <path
                      key={`dep-${e.depId}`}
                      d={connectorPath(x1, y1, x2, y2)}
                      fill="none"
                      strokeWidth={crit ? 2.25 : 1.5}
                      markerEnd={`url(#${crit ? 'gantt-arrow-crit' : 'gantt-arrow'})`}
                      className={`pointer-events-auto cursor-pointer ${crit ? 'stroke-red-500' : 'stroke-slate-400 hover:stroke-slate-600'}`}
                      onClick={() => handleRemoveLink(e)}
                    >
                      <title>{t('views:gantt.clickRemoveDependency')}</title>
                    </path>
                  );
                })}
                {linkDrag ? (
                  <line
                    x1={linkDrag.x1}
                    y1={linkDrag.y1}
                    x2={linkDrag.x2}
                    y2={linkDrag.y2}
                    className="stroke-primary-500"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                  />
                ) : null}
              </svg>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="px-4 py-12 text-center text-sm text-slate-500">
          {emptyScheduledText || (
            <>
              No tasks have start or due dates yet. Add dates to place them on the timeline
              {unscheduled.length > 0 ? ', or open one from the unscheduled list above.' : '.'}
            </>
          )}
        </div>
      )}

      {/* unscheduled tray */}
      {trayOpen && unscheduled.length > 0 ? (
        <div className="border-t border-slate-200 bg-slate-50/60 px-4 py-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Unscheduled ({unscheduled.length})</p>
          <div className="flex flex-wrap gap-2">
            {unscheduled.map((task) => {
              const title = typeof titleKey === 'function' ? titleKey(task) : task[titleKey];
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onItemClick?.(task)}
                  className="inline-flex max-w-[16rem] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-start text-xs font-medium text-slate-700 shadow-sm transition-colors hover:border-primary-200 hover:bg-primary-50 hover:text-primary-700"
                >
                  <span className="truncate">{title}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* workload / resource allocation */}
      {showWorkload && workloadOpen ? (
        <div className="border-t border-slate-200 bg-slate-50/60 px-4 py-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('projects:tasks.workload')}</p>
            <p className="text-[11px] text-slate-400">Over {OVERLOAD_THRESHOLD} overlapping tasks/day = overloaded</p>
          </div>
          {workload.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">{t('views:gantt.workloadEmpty')}</p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {workload.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => { setGrouping('assignee'); setWorkloadOpen(false); }}
                  title={t('views:gantt.groupByAssigneeHint')}
                  className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-start transition-colors hover:border-primary-200 hover:bg-primary-50"
                >
                  <UserAvatar user={{ name: w.name, avatar_url: w.avatar }} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{w.name}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {w.count} task{w.count === 1 ? '' : 's'} · {w.scheduledDays} day{w.scheduledDays === 1 ? '' : 's'}
                    </p>
                  </div>
                  {w.overloadedDays > 0 ? (
                    <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-red-700">
                      {w.overloadedDays}d over
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-emerald-700">{t('views:gantt.balanced')}</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}
      <ConfirmDialogEl />
    </div>
  );
}
