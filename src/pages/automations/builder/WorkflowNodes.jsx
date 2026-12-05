import { Handle, Position } from '@xyflow/react';
import i18n from '../../../i18n';
import { durationLabel } from '../automationConstants';
import { actionPhrase } from './workflowSummary';

// Soft icon-tile tint per node type (Zapier-style: a tinted icon container + a muted
// eyebrow label, instead of a big solid colour block). Static class strings for Tailwind.
const NODE_TONE = {
  trigger: 'bg-primary-50 text-primary-600',
  action: 'bg-emerald-50 text-emerald-600',
  branch: 'bg-amber-50 text-amber-600',
  split: 'bg-fuchsia-50 text-fuchsia-600',
  delay: 'bg-sky-50 text-sky-600',
  end: 'bg-slate-100 text-slate-500',
};

// Inline SVG path per node type — shown in the card's icon tile so steps scan at a glance.
const NODE_ICON = {
  trigger: 'M13 10V3L4 14h7v7l9-11h-7z',
  action: 'M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.985V5.653z',
  branch: 'M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-9L21 3m0 0l-4.5 4.5M21 3H7.5',
  split: 'M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15m11.25 5.25h-4.5m4.5 0v-4.5m0 4.5L15 15',
  delay: 'M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z',
  end: 'M5.25 7.5A2.25 2.25 0 017.5 5.25h9a2.25 2.25 0 012.25 2.25v9a2.25 2.25 0 01-2.25 2.25h-9a2.25 2.25 0 01-2.25-2.25v-9z',
};

const DELAY_SUMMARY = (cfg) => {
  const mode = cfg.mode || 'duration';
  if (mode === 'until_date') return i18n.t('automations:nodes.waitUntil', { value: cfg.date || i18n.t('automations:nodes.aDate') });
  if (mode === 'until_field') return i18n.t('automations:nodes.waitUntilField', { value: pretty(cfg.field || i18n.t('automations:nodes.aDateField')) });
  if (mode === 'weekday_time') return i18n.t('automations:nodes.waitWeekday', { weekday: pretty(cfg.weekday || 'monday'), time: cfg.time || '09:00' });
  return i18n.t('automations:nodes.wait', { duration: durationLabel(cfg.amount, cfg.unit) });
};

// Title Case for canvas labels: "lead_created" / "Send email" -> "Lead Created" / "Send Email".
const pretty = (s) => String(s || '').replace(/[_\s]+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase());

// One condition rendered readably, e.g. {field:'stage',operator:'is',value:'new'} -> `stage is "new"`.
const condText = (c) => {
  const op = String(c?.operator || 'is').replace(/_/g, ' ');
  const needsValue = !['is_empty', 'is_not_empty', 'changed'].includes(c?.operator);
  return `${c?.field || '?'} ${op}${needsValue && (c?.value ?? '') !== '' ? ` "${c.value}"` : ''}`;
};

// Branch node summary — show the real condition (not just a count) so the canvas is self-describing.
const branchSummary = (conds) => {
  if (!conds?.length) return i18n.t('automations:nodes.setCondition');
  const first = condText(conds[0]);
  return conds.length > 1 ? `${first} ${i18n.t('automations:nodes.moreSuffix', { count: conds.length - 1 })}` : first;
};

function AddBtn({ label, onClick }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className="rounded-full border border-dashed border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 transition-colors hover:border-primary-400 hover:text-primary-600"
    >
      + {label}
    </button>
  );
}

// Trigger can't be removed; End can't be duplicated/deleted. Branch/Split collapse to their
// primary path on delete; only the linear steps (action/delay) can be duplicated.
const CAN_DELETE = new Set(['action', 'delay', 'branch', 'split']);
const CAN_DUPLICATE = new Set(['action', 'delay']);

const ICON = {
  duplicate: 'M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z',
  trash: 'M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
};

/** Hover-revealed Duplicate / Delete controls on a node card (hidden by default). */
function NodeQuickActions({ data, node }) {
  if (data.readOnly) return null;
  const canDup = CAN_DUPLICATE.has(node.type) && data.onDuplicate;
  const canDel = CAN_DELETE.has(node.type) && data.onDelete;
  if (!canDup && !canDel) return null;
  return (
    <div className="absolute end-1.5 top-1.5 flex items-center gap-1 opacity-0 transition-opacity duration-100 group-hover:opacity-100">
      {canDup && (
        <button
          type="button"
          title={i18n.t('automations:nodes.duplicateStep')}
          onClick={(e) => { e.stopPropagation(); data.onDuplicate(node.id); }}
          className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:bg-slate-50 hover:text-slate-700"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d={ICON.duplicate} /></svg>
        </button>
      )}
      {canDel && (
        <button
          type="button"
          title={i18n.t('automations:nodes.deleteStep')}
          onClick={(e) => { e.stopPropagation(); data.onDelete(node.id); }}
          className="flex h-6 w-6 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 shadow-sm transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d={ICON.trash} /></svg>
        </button>
      )}
    </div>
  );
}

function Shell({ data, title, summary, hasTarget = true, hasSource = true, addButtons = null }) {
  const node = data.node;
  const isSel = data.selectedId === node.id;
  const isExec = data.executedIds?.has?.(node.id);
  const here = Number(data.counts?.[node.id] || 0); // records currently parked at this node
  const ring = isSel
    ? 'border-primary-500 ring-2 ring-primary-100'
    : isExec
      ? 'border-emerald-400 ring-2 ring-emerald-100'
      : 'border-slate-200 hover:border-slate-300';
  return (
    <div className="flex flex-col items-center">
      {hasTarget && <Handle type="target" position={Position.Top} className="!h-2 !w-2 !bg-slate-300" />}
      <div
        onClick={() => data.onSelect?.(node.id)}
        className={`group relative w-[240px] rounded-xl border bg-white px-3 py-2.5 shadow-sm transition-all ${ring} ${data.onSelect ? 'cursor-pointer' : 'cursor-default'}`}
      >
        {here > 0 ? (
          <span title={i18n.t('automations:nodes.recordsHere', { count: here })} className="absolute -end-2 -top-2 inline-flex min-w-[20px] items-center justify-center rounded-full bg-primary-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow">{here}</span>
        ) : null}
        <NodeQuickActions data={data} node={node} />
        <div className="flex items-start gap-2.5">
          <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${NODE_TONE[node.type] || NODE_TONE.end}`}>
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d={NODE_ICON[node.type] || NODE_ICON.end} />
            </svg>
          </span>
          <div className="min-w-0 pe-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{title}</p>
            <p className="truncate text-sm font-semibold text-slate-800">{summary || '—'}</p>
          </div>
        </div>
      </div>
      {hasSource && <Handle type="source" position={Position.Bottom} className="!h-2 !w-2 !bg-slate-300" />}
      {addButtons && !data.readOnly ? <div className="mt-1.5 flex gap-1.5">{addButtons}</div> : null}
    </div>
  );
}

function TriggerNode({ data }) {
  const cfg = data.node.config || {};
  return (
    <Shell
      data={data}
      title={i18n.t('automations:nodes.trigger')}
      summary={cfg.trigger_event ? pretty(cfg.trigger_event) : i18n.t('automations:nodes.chooseTrigger')}
      hasTarget={false}
      addButtons={<AddBtn label={i18n.t('automations:nodes.step')} onClick={() => data.onAdd(data.node.id, null)} />}
    />
  );
}

function ActionNode({ data }) {
  const cfg = data.node.config || {};
  // Self-describing summary (e.g. 'Set status to "won"', 'Email the assigned user') matching the
  // branch/delay nodes, instead of just the action type. Shell truncates on the fixed-width card.
  return (
    <Shell
      data={data}
      title={i18n.t('automations:nodes.action')}
      summary={cfg.action_type ? actionPhrase(cfg) : i18n.t('automations:nodes.chooseAction')}
      addButtons={<AddBtn label={i18n.t('automations:nodes.step')} onClick={() => data.onAdd(data.node.id, null)} />}
    />
  );
}

function DelayNode({ data }) {
  const cfg = data.node.config || {};
  return (
    <Shell
      data={data}
      title={i18n.t('automations:nodes.waitTitle')}
      summary={DELAY_SUMMARY(cfg)}
      addButtons={<AddBtn label={i18n.t('automations:nodes.step')} onClick={() => data.onAdd(data.node.id, null)} />}
    />
  );
}

function SplitNode({ data }) {
  const cfg = data.node.config || {};
  const ratio = cfg.ratio ?? 50;
  return (
    <Shell
      data={data}
      title={i18n.t('automations:nodes.split')}
      summary={`${ratio} / ${100 - ratio}`}
      addButtons={(
        <>
          <AddBtn label="A" onClick={() => data.onAdd(data.node.id, 'a')} />
          <AddBtn label="B" onClick={() => data.onAdd(data.node.id, 'b')} />
        </>
      )}
    />
  );
}

function BranchNode({ data }) {
  const cfg = data.node.config || {};
  return (
    <Shell
      data={data}
      title={i18n.t('automations:nodes.branch')}
      summary={branchSummary(cfg.conditions)}
      addButtons={(
        <>
          <AddBtn label={i18n.t('automations:builder.edgeYes')} onClick={() => data.onAdd(data.node.id, 'yes')} />
          <AddBtn label={i18n.t('automations:builder.edgeNo')} onClick={() => data.onAdd(data.node.id, 'no')} />
        </>
      )}
    />
  );
}

function EndNode({ data }) {
  return <Shell data={data} title={i18n.t('automations:nodes.end')} summary={i18n.t('automations:nodes.stop')} hasSource={false} />;
}

export const nodeTypes = {
  trigger: TriggerNode,
  action: ActionNode,
  branch: BranchNode,
  split: SplitNode,
  delay: DelayNode,
  end: EndNode,
};
