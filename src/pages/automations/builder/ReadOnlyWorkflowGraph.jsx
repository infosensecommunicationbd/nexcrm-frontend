import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';
import { ReactFlow, ReactFlowProvider, Background, Controls, useReactFlow } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { nodeTypes } from './WorkflowNodes';
import { layoutGraph } from './useWorkflowGraph';
import { automationToGraph } from './graphSerializer';
import { formatLabel, durationLabel } from '../automationConstants';

const edgeLabel = (b) => ({ yes: i18n.t('automations:graph.yes'), no: i18n.t('automations:builder.edgeNo'), a: 'A', b: 'B' }[b] || b);

// Stable identity so React Flow doesn't see a "new" options object every render.
// minZoom floor is low enough that Fit View always shows the WHOLE flow from the trigger
// (a high floor previously prevented tall workflows from fitting); padding keeps the
// left-most node label off the edge.
const FIT_VIEW_OPTIONS = { padding: 0.22, minZoom: 0.35, maxZoom: 1 };

function condLine(c) {
  const op = String(c?.operator || 'is').replace(/_/g, ' ');
  const needsValue = !['is_empty', 'is_not_empty', 'changed'].includes(c?.operator);
  return `${c?.field || '?'} ${op}${needsValue && (c?.value ?? '') !== '' ? ` "${c.value}"` : ''}`;
}

/** Read-only details for a clicked node (config review without opening the editor). */
function NodeDetails({ node, onClose }) {
  const { t } = useTranslation('automations');
  const cfg = node.config || {};
  const rows = [];
  if (node.type === 'trigger') {
    rows.push([t('graph.event'), formatLabel(cfg.trigger_event) || '—']);
    if (cfg.scope) rows.push([t('graph.module'), formatLabel(cfg.scope)]);
    const conds = cfg.enrollment_conditions || cfg.conditions || [];
    if (conds.length) rows.push([t('graph.onlyWhen'), conds.map(condLine).join(' AND ')]);
  } else if (node.type === 'action') {
    rows.push([t('graph.action'), formatLabel(cfg.action_type)]);
    // Show every configured field (not a fixed whitelist) so new action options are visible;
    // flatten object values like webhook headers instead of rendering "[object Object]".
    Object.entries(cfg)
      .filter(([k, v]) => k !== 'action_type' && v !== '' && v != null && v !== false
        && !(typeof v === 'object' && Object.keys(v).length === 0))
      .forEach(([k, v]) => {
        const display = v && typeof v === 'object'
          ? Object.entries(v).map(([hk, hv]) => `${hk}: ${hv}`).join(', ')
          : v === true ? t('graph.yes') : String(v);
        rows.push([formatLabel(k), display]);
      });
  } else if (node.type === 'branch') {
    // One row per condition so the actual rule is visible (e.g. `If  stage is "new"`),
    // not just a count. Subsequent rows show the AND/OR connector.
    const conds = cfg.conditions || [];
    if (!conds.length) rows.push([t('graph.condition'), t('graph.alwaysCondition')]);
    else conds.forEach((c, i) => rows.push([i === 0 ? t('graph.if') : (c?.logic ? c.logic.toUpperCase() : 'AND'), condLine(c)]));
  } else if (node.type === 'split') {
    const r = cfg.ratio ?? 50;
    rows.push([t('graph.split'), t('graph.splitValue', { a: r, b: 100 - r })]);
  } else if (node.type === 'delay') {
    const mode = cfg.mode || 'duration';
    const label = mode === 'until_date' ? t('graph.waitUntil', { value: cfg.date || t('graph.aDate') })
      : mode === 'until_field' ? t('graph.waitUntil', { value: cfg.field || t('graph.aDateField') })
        : mode === 'weekday_time' ? t('graph.waitUntil', { value: `${cfg.weekday || 'monday'} ${cfg.time || '09:00'}` })
          : durationLabel(cfg.amount, cfg.unit);
    rows.push([t('graph.wait'), label]);
  } else {
    rows.push(['', t('graph.endsPath')]);
  }

  return (
    <div className="absolute end-3 top-3 z-10 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t(`graph.titles.${node.type}`, { defaultValue: t('graph.step') })}</span>
        <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600" aria-label={t('graph.close')}>
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
        </button>
      </div>
      <dl className="space-y-1.5">
        {rows.map(([k, v], i) => (
          <div key={i} className="text-sm">
            {k ? <dt className="text-xs text-slate-500">{k}</dt> : null}
            <dd className="break-words font-medium text-slate-800">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * Inner canvas — must live inside <ReactFlowProvider> so it can call fitView() imperatively.
 * Re-fits the view on init and whenever the container transitions to a real size: that covers
 * the overview tab being re-shown after the run-history tab (the container is display:none
 * while hidden, so React Flow measures 0×0 and would otherwise render blank on return) and a
 * viewport-height change. The graph shape (fitKey) changing also re-fits.
 */
function Canvas({ rfNodes, rfEdges, wrapperRef, fitKey, onNodeSelect, onPaneClick }) {
  const { fitView } = useReactFlow();
  const refit = useCallback(() => {
    requestAnimationFrame(() => { try { fitView(FIT_VIEW_OPTIONS); } catch (_) { /* not mounted yet */ } });
  }, [fitView]);

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    let pw = el.clientWidth;
    let ph = el.clientHeight;
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      if (!cr) return;
      // Re-fit only when coming back from a collapsed (hidden) state to a real size,
      // so normal viewing isn't disturbed by spurious refits.
      if (cr.width > 0 && cr.height > 0 && (pw === 0 || ph === 0)) refit();
      pw = cr.width; ph = cr.height;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [wrapperRef, refit]);

  useEffect(() => { refit(); }, [fitKey, refit]);

  return (
    <ReactFlow
      nodes={rfNodes}
      edges={rfEdges}
      nodeTypes={nodeTypes}
      fitView
      fitViewOptions={FIT_VIEW_OPTIONS}
      minZoom={0.3}
      maxZoom={1.5}
      nodesDraggable={false}
      nodesConnectable={false}
      onInit={refit}
      onNodeClick={(_, node) => onNodeSelect(node.id)}
      onPaneClick={onPaneClick}
    >
      <Background color="#e2e8f0" gap={20} />
      <Controls showInteractive={false} fitViewOptions={FIT_VIEW_OPTIONS} />
    </ReactFlow>
  );
}

/**
 * Read-only render of an automation's workflow graph. When `executedNodeIds` is given
 * (from a run log's actions_executed[].node_id, plus the trigger), those nodes + the edges
 * between them are highlighted green so you can see the path a run actually took. Nodes are
 * clickable to review their config inline.
 */
export default function ReadOnlyWorkflowGraph({ automation, executedNodeIds = [], counts = {}, onSelectNode }) {
  const { t } = useTranslation('automations');
  const { nodes, edges } = useMemo(() => automationToGraph(automation), [automation]);
  const laid = useMemo(() => {
    const computed = layoutGraph(nodes, edges);
    return computed.map((n) => {
      const orig = nodes.find((x) => x.id === n.id);
      return orig?.position ? { ...n, position: orig.position } : n;
    });
  }, [nodes, edges]);
  const execSet = useMemo(() => new Set((executedNodeIds || []).filter(Boolean)), [executedNodeIds]);
  const [selectedId, setSelectedId] = useState(null);
  const wrapperRef = useRef(null);
  const handleSelect = useCallback((nodeId) => { setSelectedId(nodeId); onSelectNode?.(nodeId); }, [onSelectNode]);
  const clearSelect = useCallback(() => setSelectedId(null), []);
  const selectedNode = laid.find((n) => n.id === selectedId) || null;

  const rfNodes = useMemo(() => laid.map((n) => ({
    id: n.id, type: n.type, position: n.position, draggable: false,
    data: { node: n, readOnly: true, executedIds: execSet, counts, selectedId, onSelect: handleSelect },
  })), [laid, execSet, counts, selectedId, handleSelect]);

  const rfEdges = useMemo(() => edges.map((e) => {
    const hot = execSet.has(e.source) && execSet.has(e.target);
    return {
      id: e.id, source: e.source, target: e.target, type: 'smoothstep',
      label: e.branch ? edgeLabel(e.branch) : undefined,
      labelStyle: { fontSize: 11, fill: '#64748b' },
      style: { stroke: hot ? '#34d399' : '#cbd5e1', strokeWidth: hot ? 2.5 : 1.5 },
    };
  }), [edges, execSet]);

  // Defensive: a malformed/empty graph (no nodes or no trigger) shouldn't crash the page.
  if (!laid.length || !laid.some((n) => n.type === 'trigger')) {
    return (
      <div className="flex h-[68vh] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-400">
        {t('graph.noSteps')}
      </div>
    );
  }

  // transform-gpu promotes the canvas to its own compositing layer so it keeps repainting
  // when the page scrolls under the sticky tab bar (without it, the layer could blank out).
  return (
    <div ref={wrapperRef} className="relative h-[68vh] transform-gpu rounded-xl border border-slate-200 bg-slate-50">
      {selectedNode && <NodeDetails node={selectedNode} onClose={clearSelect} />}
      <ReactFlowProvider>
        <Canvas
          rfNodes={rfNodes}
          rfEdges={rfEdges}
          wrapperRef={wrapperRef}
          fitKey={`${automation?.id ?? 'x'}:${laid.length}`}
          onNodeSelect={handleSelect}
          onPaneClick={clearSelect}
        />
      </ReactFlowProvider>
    </div>
  );
}
