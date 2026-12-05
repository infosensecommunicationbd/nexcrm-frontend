/**
 * UiStyleguide — TEMPORARY visual gallery of every shared UI primitive.
 *
 * Built to eyeball the design system catalogued in the `nexcrm-ui` skill
 * (.claude/skills/nexcrm-ui). NOT a production page — safe to delete.
 *
 * To remove: delete this file and the single `/ui-kitchen-sink` route +
 * import in src/routes/AppRoutes.jsx. Nothing else references it.
 */
import { useMemo, useRef, useState } from 'react';

// CRM / project shared cells (see the nexcrm-ui catalog)
import ProjectHealthBadge from '../../components/projects/ProjectHealthBadge';
import EngagementScoreCard from '../../components/crm/EngagementScoreCard';
import { CurrencyCell, CountCell, EngagementCell, countLabel } from '../../components/records/CrmListCells';

// Barrel primitives
import {
  Button,
  BackButton,
  Input,
  Textarea,
  Select,
  MultiSelect,
  DatePicker,
  DateRangePicker,
  PeriodFilter,
  Checkbox,
  Badge,
  Card,
  Modal,
  KebabMenu,
  EmptyState,
  LoadingState,
  Spinner,
  ErrorState,
  Table,
  SortableList,
  Markdown,
  StatRow,
  RecordMetaCard,
  InlineField,
  CopyButton,
  FieldRow,
  DataTable,
} from '../../components';

// Direct imports (not in the barrel)
import Toggle from '../../components/ui/Toggle';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import PromptDialog from '../../components/ui/PromptDialog';
import Tooltip from '../../components/ui/Tooltip';
import UserAvatar from '../../components/ui/UserAvatar';
import CompanyAvatar from '../../components/company/CompanyAvatar';
import PriorityIndicator from '../../components/ui/PriorityIndicator';
import TaskStatusBadge from '../../components/ui/TaskStatusBadge';
import StarRating from '../../components/ui/StarRating';
import OtpInput from '../../components/ui/OtpInput';
import RichTextEditor from '../../components/ui/RichTextEditor';
import SignaturePad from '../../components/ui/SignaturePad';
import LabeledFilterDropdown from '../../components/ui/LabeledFilterDropdown';
import ImageCropModal from '../../components/media/ImageCropModal';
import { CollapsibleSection } from '../../components/ui/DraggableSection';
import FloatingPopover from '../../components/ui/FloatingPopover';
import BrandLogo from '../../components/ui/BrandLogo';
import AccessDenied from '../../components/ui/AccessDenied';

/* ── tiny layout helpers (local to this throwaway page) ── */
function Section({ title, subtitle, children }) {
  return (
    <section className="mb-8">
      <div className="mb-3 border-b border-slate-200 pb-1.5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p> : null}
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-4">{children}</div>
    </section>
  );
}

function Row({ label, children }) {
  return (
    <div className="mb-4 last:mb-0">
      {label ? <p className="mb-1.5 text-xs font-medium text-slate-400">{label}</p> : null}
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}

const SELECT_OPTIONS = [
  { value: 'discovery', label: 'Discovery' },
  { value: 'proposal', label: 'Proposal' },
  { value: 'negotiation', label: 'Negotiation' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];

const BADGE_COLORS = ['blue', 'green', 'red', 'yellow', 'gray', 'orange', 'navy', 'violet'];
// Literal class strings — Tailwind's JIT only generates classes it can see whole in source.
const PRIMARY_SWATCHES = [
  { shade: 50, cls: 'bg-primary-50' },
  { shade: 100, cls: 'bg-primary-100' },
  { shade: 200, cls: 'bg-primary-200' },
  { shade: 300, cls: 'bg-primary-300' },
  { shade: 400, cls: 'bg-primary-400' },
  { shade: 500, cls: 'bg-primary-500' },
  { shade: 600, cls: 'bg-primary-600' },
  { shade: 700, cls: 'bg-primary-700' },
  { shade: 800, cls: 'bg-primary-800' },
  { shade: 900, cls: 'bg-primary-900' },
];

// Sample data for the interactive DataTable demo.
const STAGE_OPTIONS = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'proposal', label: 'Proposal' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];
const STAGE_COLOR = { new: 'blue', contacted: 'yellow', qualified: 'green', proposal: 'blue', won: 'green', lost: 'red' };
const INITIAL_TABLE_ROWS = [
  { id: 1, full_name: 'Jane Cooper', email: 'jane@acme.com', phone: '+1 555-0101', company: { id: 11, name: 'Acme Inc' }, stage: 'qualified', owner: 'Sam Lee' },
  { id: 2, full_name: 'Cody Fisher', email: 'cody@globex.com', phone: '+1 555-0102', company: { id: 12, name: 'Globex' }, stage: 'new', owner: 'Priya R' },
  { id: 3, full_name: 'Esther Howard', email: 'esther@hooli.com', phone: '+1 555-0103', company: { id: 13, name: 'Hooli' }, stage: 'proposal', owner: 'Sam Lee' },
  { id: 4, full_name: 'Jenny Wilson', email: 'jenny@initech.com', phone: '+1 555-0104', company: { id: 14, name: 'Initech' }, stage: 'won', owner: 'Alex Kim' },
  { id: 5, full_name: 'Robert Fox', email: 'robert@umbrella.com', phone: '+1 555-0105', company: { id: 15, name: 'Umbrella' }, stage: 'lost', owner: 'Priya R' },
];
const TABLE_COLUMNS = [
  { key: 'full_name', label: 'Name', sortable: true },
  { key: 'email', label: 'Email', sortable: true },
  { key: 'phone', label: 'Phone' },
  { key: 'company', label: 'Company', render: (v) => v?.name || '—' },
  { key: 'stage', label: 'Stage', sortable: true, editable: true, editType: 'select', editOptions: STAGE_OPTIONS, render: (v) => <Badge color={STAGE_COLOR[v] || 'gray'}>{v}</Badge> },
  { key: 'owner', label: 'Owner', editable: true, editType: 'text' },
];

export default function UiStyleguide() {
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();

  // form state
  const [text, setText] = useState('');
  const [demoRefreshing, setDemoRefreshing] = useState(false);
  const [pwd, setPwd] = useState('');
  const [area, setArea] = useState('');
  const [sel, setSel] = useState('proposal');
  const [multi, setMulti] = useState(['discovery', 'won']);
  const [date, setDate] = useState('');
  const [range, setRange] = useState({ from: '', to: '' });
  const [period, setPeriod] = useState({});
  const [filterVal, setFilterVal] = useState('won');
  const [otp, setOtp] = useState('');
  const [rte, setRte] = useState('<p>Edit me — <strong>bold</strong>, <em>italic</em>.</p>');
  const [chk, setChk] = useState(true);
  const [chkIndet] = useState(true);
  const [tgl, setTgl] = useState(true);
  const [stars, setStars] = useState(4);

  // overlays
  const [centerModal, setCenterModal] = useState(false);
  const [rightModal, setRightModal] = useState(false);
  const [prompt, setPrompt] = useState(false);
  const [cropFile, setCropFile] = useState(null);
  const [cropOpen, setCropOpen] = useState(false);
  const fileRef = useRef(null);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const popoverAnchor = useRef(null);

  // Interactive DataTable demo state
  const [tableRows, setTableRows] = useState(INITIAL_TABLE_ROWS);
  const [tableSelected, setTableSelected] = useState([]);
  const [tableSearch, setTableSearch] = useState('');
  const [tableFilters, setTableFilters] = useState({});
  const [tableSort, setTableSort] = useState({ by: '', order: 'asc' });
  const filteredRows = useMemo(() => {
    let rows = tableRows;
    if (tableSearch) rows = rows.filter((r) => r.full_name.toLowerCase().includes(tableSearch.toLowerCase()));
    if (tableFilters.stage) rows = rows.filter((r) => r.stage === tableFilters.stage);
    if (tableSort.by) {
      rows = [...rows].sort((a, b) => {
        const av = String(a[tableSort.by] ?? '');
        const bv = String(b[tableSort.by] ?? '');
        return tableSort.order === 'asc' ? av.localeCompare(bv) : bv.localeCompare(av);
      });
    }
    return rows;
  }, [tableRows, tableSearch, tableFilters, tableSort]);

  const [list, setList] = useState([
    { id: '1', name: 'First item' },
    { id: '2', name: 'Second item' },
    { id: '3', name: 'Third item' },
  ]);

  return (
    <div className="min-h-screen bg-slate-100">
    <div className="mx-auto max-w-5xl px-4 py-6">
      <header className="mb-6">
        <div className="flex items-center gap-2 text-xs text-amber-600">
          <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium">Temporary</span>
          <span>Visual gallery for the <code>nexcrm-ui</code> skill — safe to delete.</span>
        </div>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">UI Component Gallery</h1>
        <p className="mt-1 text-sm text-slate-500">
          Every shared primitive, rendered with its real styles. Reachable at <code>/ui-kitchen-sink</code>.
        </p>
      </header>

      {/* ── Color palette ── */}
      <Section title="Brand palette" subtitle="Navy primary-50 → primary-900 (tailwind.config.js)">
        <div className="flex flex-wrap gap-2">
          {PRIMARY_SWATCHES.map(({ shade, cls }) => (
            <div key={shade} className="text-center">
              <div className={`h-12 w-16 rounded-lg border border-slate-200 ${cls}`} />
              <p className="mt-1 text-[11px] text-slate-500">{shade}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* ── Buttons ── */}
      <Section title="Buttons" subtitle="Button.jsx — variants × sizes">
        <Row label="Variants (md)">
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="danger">Danger</Button>
          <Button variant="success">Success</Button>
          <Button disabled>Disabled</Button>
        </Row>
        <Row label="Busy states (one tap, one action)">
          <Button loading>Saving…</Button>
          <Button variant="secondary" onClick={() => new Promise((r) => setTimeout(r, 1500))}>Async onClick (locks itself)</Button>
          <span className="text-xs text-slate-400">an onClick that returns a promise disables + spins until it settles; pass `loading` to force it</span>
        </Row>
        <Row label="Sizes">
          <Button size="sm">Small</Button>
          <Button size="md">Medium</Button>
          <Button size="lg">Large</Button>
        </Row>
        <Row label="BackButton (icon-only)">
          <BackButton label="List" onClick={() => {}} />
          <span className="text-xs text-slate-400">tooltip: Back to List</span>
        </Row>
      </Section>

      {/* ── Form inputs ── */}
      <Section title="Form inputs" subtitle="Input / Textarea / Select / MultiSelect / Date / OTP / RichText">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input label="Text input" placeholder="Type here…" value={text} onChange={(e) => setText(e.target.value)} />
          <Input label="With error" value={text} onChange={(e) => setText(e.target.value)} error="This field is required" />
          <Input label="Password (toggle)" type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} />
          <Input label="Required" required value={text} onChange={(e) => setText(e.target.value)} />
          <Textarea label="Textarea" rows={3} value={area} onChange={(e) => setArea(e.target.value)} placeholder="Multi-line…" />
          <Select label="Select (single)" name="sel" options={SELECT_OPTIONS} value={sel} onChange={(e) => setSel(e.target.value)} />
          <MultiSelect label="MultiSelect" options={SELECT_OPTIONS} value={multi} onChange={setMulti} />
          <DatePicker label="DatePicker" value={date} onChange={(e) => setDate(e?.target ? e.target.value : e)} />
        </div>
        <Row label="DateRangePicker / PeriodFilter">
          <DateRangePicker value={range} onChange={setRange} />
          <PeriodFilter value={period} onChange={setPeriod} />
        </Row>
        <Row label="OTP input">
          <OtpInput value={otp} onChange={setOtp} />
        </Row>
        <Row label="RichTextEditor">
          <div className="w-full">
            <RichTextEditor value={rte} onChange={setRte} placeholder="Write…" />
          </div>
        </Row>
      </Section>

      {/* ── Toggles & checkboxes ── */}
      <Section title="Toggles & checkboxes" subtitle="Checkbox / Toggle">
        <Row label="Checkbox: unchecked · checked · indeterminate">
          <Checkbox checked={false} aria-label="unchecked" onChange={() => {}} />
          <Checkbox checked={chk} aria-label="checked" onChange={(e) => setChk(e.target.checked)} />
          <Checkbox indeterminate={chkIndet} aria-label="indeterminate" onChange={() => {}} />
        </Row>
        <Row label="Toggle (switch)">
          <Toggle checked={tgl} onChange={setTgl} label="demo toggle" />
          <span className="text-sm text-slate-500">{tgl ? 'On' : 'Off'}</span>
        </Row>
      </Section>

      {/* ── Status & indicators ── */}
      <Section title="Status & indicators" subtitle="Badge / PriorityIndicator / StarRating">
        <Row label="Badge — all 8 colors">
          {BADGE_COLORS.map((c) => (
            <Badge key={c} color={c}>{c}</Badge>
          ))}
        </Row>
        <Row label='Badge variant="strong" + dot (status cells that must read at a glance)'>
          {BADGE_COLORS.map((c) => (
            <Badge key={c} color={c} variant="strong" dot>{c}</Badge>
          ))}
          <Badge color="gray" variant="strong" dot strike>cancelled</Badge>
        </Row>
        <Row label="TaskStatusBadge — the one way a task status renders (table · tree · board · detail)">
          {['todo', 'pending', 'due', 'completed', 'failed', 'cancelled'].map((s) => (
            <TaskStatusBadge key={s} status={s} />
          ))}
        </Row>
        <Row label='PriorityIndicator — default variant="pill" (lists / cards)'>
          <PriorityIndicator priority="urgent" />
          <PriorityIndicator priority="high" />
          <PriorityIndicator priority="medium" />
          <PriorityIndicator priority="low" />
          <PriorityIndicator priority="none" />
        </Row>
        <Row label='PriorityIndicator variant="text" (quiet, icon + label — dropdown options use showLabel={false})'>
          <PriorityIndicator priority="high" variant="text" />
          <PriorityIndicator priority="medium" variant="text" />
          <PriorityIndicator priority="low" variant="text" />
          <PriorityIndicator priority="high" variant="text" showLabel={false} />
        </Row>
        <Row label="StarRating (read-only / interactive)">
          <StarRating value={4} readOnly />
          <StarRating value={stars} onChange={setStars} />
        </Row>
      </Section>

      {/* ── Avatars & upload ── */}
      <Section title="Avatars & upload" subtitle="UserAvatar / CompanyAvatar / ImageCropModal">
        <Row label="UserAvatar sizes">
          <UserAvatar user={{ name: 'Jane Doe' }} size={28} />
          <UserAvatar user={{ name: 'Sam Lee' }} size={40} />
          <UserAvatar user={{ name: 'Priya R' }} size={56} />
        </Row>
        <Row label="CompanyAvatar">
          <CompanyAvatar name="Acme Inc" size={40} />
          <CompanyAvatar name="Globex" size={40} />
        </Row>
        <Row label="Image upload (crop UX)">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) { setCropFile(f); setCropOpen(true); }
            }}
          />
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>Upload photo…</Button>
          <span className="text-xs text-slate-400">Opens ImageCropModal (drag + zoom)</span>
        </Row>
      </Section>

      {/* ── Overlays, dialogs & menus ── */}
      <Section title="Overlays, dialogs & menus" subtitle="Modal / ConfirmDialog / PromptDialog / KebabMenu / Tooltip">
        <Row label="Modals">
          <Button onClick={() => setCenterModal(true)}>Open center modal</Button>
          <Button variant="secondary" onClick={() => setRightModal(true)}>Open right drawer</Button>
        </Row>
        <Row label="Confirm / Prompt">
          <Button
            variant="danger"
            onClick={async () => {
              const ok = await confirm({
                title: 'Delete item',
                message: 'Permanently delete this item? This cannot be undone.',
                confirmLabel: 'Delete',
                variant: 'danger',
              });
              if (ok) toast.success('Deleted');
            }}
          >
            Delete (typed gate)
          </Button>
          <Button variant="secondary" onClick={() => setPrompt(true)}>Prompt for text</Button>
        </Row>
        <Row label="KebabMenu (three-dots)">
          <KebabMenu
            items={[
              { label: 'Edit', onClick: () => toast.info('Edit') },
              { label: 'Duplicate', onClick: () => toast.info('Duplicate') },
              { label: 'Delete', danger: true, onClick: () => toast.error('Delete') },
            ]}
          />
        </Row>
        <Row label="LabeledFilterDropdown">
          <LabeledFilterDropdown
            label="Stage"
            value={filterVal}
            options={SELECT_OPTIONS}
            onChange={setFilterVal}
          />
        </Row>
        <Row label="Tooltip (hover the button)">
          <Tooltip title="Helpful hint" description="Tooltips use the navy box style.">
            <Button variant="secondary">Hover me</Button>
          </Tooltip>
        </Row>
      </Section>

      {/* ── Feedback & states ── */}
      <Section title="Feedback & states" subtitle="Toast / LoadingState / Spinner / EmptyState / ErrorState">
        <Row label="Toasts">
          <Button onClick={() => toast.success('Saved successfully')}>Success toast</Button>
          <Button variant="danger" onClick={() => toast.error('Something went wrong')}>Error toast</Button>
          <Button variant="secondary" onClick={() => toast.info('Heads up')}>Info toast</Button>
        </Row>
        <Row label="Loading">
          <Spinner className="h-6 w-6" />
          <div className="w-60"><LoadingState message="Loading…" className="py-6" /></div>
        </Row>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200">
            <EmptyState title="No records found" description="Try adjusting your search or add a new record." />
          </div>
          <div className="rounded-lg border border-slate-200">
            <ErrorState message="Couldn't load this list." onRetry={() => toast.info('Retry')} />
          </div>
        </div>
      </Section>

      {/* ── Containers & lists ── */}
      <Section title="Containers & lists" subtitle="Card / Table / SortableList / Markdown / SignaturePad">
        <Row label="Card">
          <Card>
            <p className="text-sm font-medium text-slate-800">Card title</p>
            <p className="mt-1 text-sm text-slate-500">Standard white card — rounded-lg, slate border, p-4.</p>
          </Card>
        </Row>
        <Row label="Table">
          <div className="w-full overflow-hidden rounded-lg border border-slate-200">
            <Table
              columns={[
                { key: 'name', label: 'Name' },
                { key: 'stage', label: 'Stage' },
                { key: 'value', label: 'Value' },
              ]}
              data={[
                { name: 'Acme renewal', stage: 'Proposal', value: '$12,000' },
                { name: 'Globex expansion', stage: 'Won', value: '$48,500' },
              ]}
            />
          </div>
        </Row>
        <Row label="SortableList (up/down reorder)">
          <div className="w-72">
            <SortableList
              items={list}
              onReorder={(ids) => setList(ids.map((id) => list.find((i) => i.id === id)))}
              renderItem={(item) => <span className="px-2 text-sm text-slate-700">{item.name}</span>}
            />
          </div>
        </Row>
        <Row label="Markdown">
          <Markdown>{'**Bold**, _italic_, and a [link](https://nexcrm.net).\n\n- one\n- two'}</Markdown>
        </Row>
        <Row label="SignaturePad">
          <div className="w-80"><SignaturePad onChange={() => {}} /></div>
        </Row>
      </Section>

      {/* ── Data table (interactive) ── */}
      <Section title="Data table" subtitle="DataTable — selection · search & filters · inline View / Edit / Delete icons + 3-dot overflow menu · hover quick-actions · inline edit · bulk bar · pagination · refreshing state">
        <p className="mb-3 text-xs text-slate-400">
          Try it: hover a row to reveal the checkbox + the name/email quick-actions, click the Stage or Owner cell to edit inline,
          use the row action icons (View / Edit / Delete render inline; anything else — here "Duplicate" — goes to the ⋮ overflow;
          the last row hides Delete via <code>hidden(row)</code>), filter by Stage, or select rows for the bulk bar.
        </p>
        <label className="mb-3 flex items-center gap-2 text-xs text-slate-600">
          <Checkbox checked={demoRefreshing} onChange={(e) => setDemoRefreshing(e.target.checked)} aria-label="Toggle refreshing" />
          <span><code>refreshing</code> keeps rows on screen, dims them and shows a 2px primary progress bar; <code>loading</code> still shows the skeleton.</span>
        </label>
        <div className="flex h-[460px] flex-col">
          <DataTable
            moduleLabel="Contacts"
            entityType="contacts"
            columns={TABLE_COLUMNS}
            data={filteredRows}
            refreshing={demoRefreshing}
            selectable
            selectedRows={tableSelected}
            onSelectionChange={setTableSelected}
            search={tableSearch}
            onSearchChange={setTableSearch}
            searchPlaceholder="Search contacts…"
            filters={[{ key: 'stage', label: 'Stage', type: 'select', options: STAGE_OPTIONS }]}
            filterValues={tableFilters}
            onFilterChange={setTableFilters}
            sortBy={tableSort.by}
            sortOrder={tableSort.order}
            onSort={(by, order) => setTableSort({ by, order })}
            actions={[
              { label: 'View', onClick: (row) => toast.info(`View ${row.full_name}`) },
              { label: 'Edit', onClick: (row) => toast.info(`Edit ${row.full_name}`) },
              { label: 'Duplicate', onClick: (row) => toast.info(`Duplicate ${row.full_name}`) },
              {
                label: 'Delete',
                variant: 'danger',
                hidden: (row) => row.id === filteredRows[filteredRows.length - 1]?.id,
                onClick: (row) => setTableRows((rows) => rows.filter((r) => r.id !== row.id)),
              },
            ]}
            onCellSave={(row, key, value) =>
              setTableRows((rows) => rows.map((r) => (r.id === row.id ? { ...r, [key]: value } : r)))
            }
            bulkActions={[
              {
                label: 'Delete',
                variant: 'danger',
                icon: (
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.7}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                  </svg>
                ),
                onClick: () => {
                  setTableRows((rows) => rows.filter((r) => !tableSelected.includes(r.id)));
                  setTableSelected([]);
                },
              },
            ]}
            onRowClick={(row) => toast.info(`Open ${row.full_name}`)}
            pagination={{ current_page: 1, last_page: 1, per_page: 10, total: filteredRows.length }}
            onPageChange={() => {}}
            onPerPageChange={() => {}}
          />
        </div>
      </Section>

      {/* ── Detail-page helpers ── */}
      <Section title="Detail-page helpers" subtitle="StatRow / InlineField / RecordMetaCard / CopyButton — RecordDetailShell building blocks">
        <Row label="StatRow (stat tiles)">
          <div className="w-full">
            <StatRow
              stats={[
                { key: 'deals', label: 'Open Deals', value: 12, icon: 'M3 7h18M3 12h18M3 17h18' },
                { key: 'revenue', label: 'Revenue', value: '$84k', icon: 'M12 8v8m-3-5h6M5 21h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2z', progress: 72 },
                { key: 'tasks', label: 'Tasks Done', value: '7/9', icon: 'M9 12l2 2 4-4', progress: 78 },
              ]}
              className="grid grid-cols-2 gap-3 sm:grid-cols-3"
            />
          </div>
        </Row>
        <Row label="InlineField (click the value to edit)">
          <div className="w-72 rounded-lg border border-slate-200 p-3">
            <InlineField label="Email" value="jane@acme.com" type="email" copyable onSave={async () => {}} />
            <InlineField label="Stage" value="proposal" type="select" options={SELECT_OPTIONS} onSave={async () => {}} />
          </div>
        </Row>
        <Row label="CopyButton">
          <span className="text-sm text-slate-700">jane@acme.com <CopyButton value="jane@acme.com" /></span>
        </Row>
        <Row label="FieldRow (read-only label / value)">
          <div className="w-72 space-y-2 rounded-lg border border-slate-200 p-3">
            <FieldRow label="Phone" value="+1 555-0101" />
            <FieldRow label="Source" value="Website" />
          </div>
        </Row>
        <Row label="RecordMetaCard">
          <div className="w-72">
            <RecordMetaCard
              owner="Sam Lee"
              createdAt="2026-01-15T10:30:00Z"
              updatedAt="2026-06-20T14:05:00Z"
              extraRows={[{ label: 'Source', value: 'Website' }]}
            />
          </div>
        </Row>
      </Section>

      {/* ── CRM & project cells ── */}
      <Section title="CRM & project cells" subtitle="CrmListCells / ProjectHealthBadge / EngagementScoreCard — decision columns and record scores">
        <Row label="ProjectHealthBadge (server-computed project.health)">
          <ProjectHealthBadge health={{ score: 88, label: 'healthy', factors: [] }} showScore />
          <ProjectHealthBadge health={{ score: 58, label: 'at_risk', factors: [{ key: 'overdue_tasks', label: 'Overdue tasks', impact: -20, detail: '2 overdue tasks' }] }} showScore />
          <ProjectHealthBadge health={{ score: 24, label: 'critical', factors: [] }} showScore />
          <ProjectHealthBadge health={{ score: null, label: 'not_started', factors: [] }} />
          <ProjectHealthBadge health={{ score: null, label: null }} />
        </Row>
        <Row label="CurrencyCell / CountCell / EngagementCell (list columns)">
          <div className="w-full max-w-lg divide-y divide-slate-200 rounded-lg border border-slate-200">
            <div className="flex items-center justify-between gap-4 px-3 py-2">
              <span className="text-xs text-slate-400">Open Deals</span><CurrencyCell value={48250} hint={countLabel(3, 'deal')} />
            </div>
            <div className="flex items-center justify-between gap-4 px-3 py-2">
              <span className="text-xs text-slate-400">Due Tasks</span><CountCell value={4} tone="alert" />
            </div>
            <div className="flex items-center justify-between gap-4 px-3 py-2">
              <span className="text-xs text-slate-400">Open Projects</span><CountCell value={0} />
            </div>
            <div className="flex items-center justify-between gap-4 px-3 py-2">
              <span className="text-xs text-slate-400">Engagement</span><EngagementCell value={72} />
            </div>
            <div className="flex items-center justify-between gap-4 px-3 py-2">
              <span className="text-xs text-slate-400">Engagement (unscored)</span><EngagementCell value={null} />
            </div>
          </div>
        </Row>
        <Row label="EngagementScoreCard (server score + breakdown; null = 'Not scored yet.')">
          <div className="w-72">
            <EngagementScoreCard
              score={72}
              rows={[{ key: 'deals', label: 'Deals', pts: 30 }, { key: 'won_deals', label: 'Won deals', pts: 15 }, { key: 'emails_90d', label: 'Emails (90d)', pts: 27 }]}
              inlineBreakdown
            />
          </div>
          <div className="w-64">
            <EngagementScoreCard score={null} rows={[]} />
          </div>
        </Row>
        <p className="text-xs text-slate-400">RevenueTab (src/components/crm/RevenueTab.jsx) is a whole tab — it needs a live fetcher, so it is described here rather than rendered. See Contact / Company / Client detail.</p>
      </Section>

      {/* ── Sections, popovers & system ── */}
      <Section title="Sections, popovers & system" subtitle="CollapsibleSection / FloatingPopover / BrandLogo / AccessDenied">
        <Row label="CollapsibleSection">
          <div className="w-full max-w-md">
            <CollapsibleSection title="Collapsible section" count={3} defaultOpen>
              <p className="px-2 py-2 text-sm text-slate-600">Body content inside a collapsible detail-page card.</p>
            </CollapsibleSection>
          </div>
        </Row>
        <Row label="FloatingPopover">
          <button
            ref={popoverAnchor}
            type="button"
            onClick={() => setPopoverOpen((o) => !o)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50"
          >
            Toggle popover
          </button>
          <FloatingPopover
            open={popoverOpen}
            anchorRef={popoverAnchor}
            onClose={() => setPopoverOpen(false)}
            className="rounded-lg border border-slate-200 bg-white p-3 shadow-xl"
          >
            <p className="text-sm text-slate-600">Smart-positioned popover (auto-flips, clamps on-screen).</p>
          </FloatingPopover>
        </Row>
        <Row label="BrandLogo">
          <BrandLogo className="h-7" />
        </Row>
        <Row label="AccessDenied (403 screen)">
          <div className="w-full rounded-lg border border-slate-200">
            <AccessDenied message="You don't have permission to view this." />
          </div>
        </Row>
      </Section>

      {/* ── Page-level patterns (not rendered) ── */}
      <Section title="Page-level patterns" subtitle="Whole-page frameworks — described, not rendered (they need live data + context)">
        <p className="text-sm leading-relaxed text-slate-600">
          The <strong>DataTable</strong> above is the real interactive table. <strong>RecordsView</strong> wraps it with the
          full list-page shell (saved views, board/calendar/report/tree),{' '}
          <strong>RecordDetailShell</strong> (detail header + URL tabs), <strong>BoardView / CalendarView / ListView / ReportView</strong>,
          and the custom-field renderers <strong>DynamicFormFields / DynamicDetailFields</strong> are page-level compositions that
          require real records and providers. See <code>Contacts</code> (list + detail) for the canonical live examples.
        </p>
      </Section>

      {/* ── overlay instances ── */}
      <Modal
        isOpen={centerModal}
        onClose={() => setCenterModal(false)}
        title="Center modal"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCenterModal(false)}>Cancel</Button>
            <Button onClick={() => setCenterModal(false)}>Save Changes</Button>
          </div>
        }
      >
        <p className="text-sm text-slate-600">This is a centered modal with the standard glass backdrop, rounded-2xl card, and header/footer.</p>
      </Modal>

      <Modal
        isOpen={rightModal}
        onClose={() => setRightModal(false)}
        title="Right drawer"
        placement="right"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRightModal(false)}>Cancel</Button>
            <Button onClick={() => setRightModal(false)}>Save</Button>
          </div>
        }
      >
        <p className="text-sm text-slate-600">The right-placement drawer is the standard host for create/edit forms.</p>
      </Modal>

      <PromptDialog
        isOpen={prompt}
        title="Rename"
        label="New name"
        placeholder="Enter a name"
        onCancel={() => setPrompt(false)}
        onSubmit={(val) => { setPrompt(false); toast.success(`Renamed to "${val}"`); }}
      />

      <ImageCropModal
        open={cropOpen}
        file={cropFile}
        onCancel={() => setCropOpen(false)}
        onCropped={() => { setCropOpen(false); toast.success('Photo ready'); }}
      />

      <ConfirmDialogEl />
      </div>
    </div>
  );
}
