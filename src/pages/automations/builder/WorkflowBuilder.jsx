import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../../i18n';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { ReactFlow, Background, Controls, MiniMap, useNodesState } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Button, BackButton, Input, Select, Textarea, Checkbox, Modal, LoadingState, ErrorState } from '../../../components';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import Tooltip from '../../../components/ui/Tooltip';
import { useToast } from '../../../components/ui/Toast';
import { created, updated } from '../../../constants/messages';
import automationService from '../../../services/automationService';
import useAutomationCatalog from '../useAutomationCatalog';
import AutomationConditionBuilder from '../AutomationConditionBuilder';
import { CATEGORIES, STATUSES, WORKFLOW_STEP_KINDS, STEP_TONE_CLASSES } from '../automationConstants';
import useWorkflowGraph from './useWorkflowGraph';
import { nodeTypes } from './WorkflowNodes';
import NodeConfigDrawer from './NodeConfigDrawer';
import { automationToGraph, graphToPayload } from './graphSerializer';
import { validateGraph } from './graphValidation';
import { catalogTemplateToBuilder } from './catalogTemplateToBuilder';
import { getErrorMessage } from '../../../utils/apiError';

const DEFAULT_META = { name: '', description: '', category: '', status: 'draft', run_once: false, allow_reenrollment: false, cooldown_minutes: '', priority: 0, exit_conditions: [] };

const edgeLabel = (b) => ({ yes: i18n.t('automations:builder.edgeYes'), no: i18n.t('automations:builder.edgeNo'), a: 'A', b: 'B' }[b] || b);

const TEST_TONE_CLS = {
  success: 'border-emerald-100 bg-emerald-50 text-emerald-700',
  skipped: 'border-amber-100 bg-amber-50 text-amber-700',
  failed: 'border-red-100 bg-red-50 text-red-700',
};

export default function WorkflowBuilder() {
  const { id } = useParams();
  const location = useLocation();
  const isEditing = Boolean(id);
  const [loading, setLoading] = useState(isEditing);
  const [error, setError] = useState(null);
  // When launched from a record's Automation panel: enroll that record on save + return there.
  const enrollAfter = location.state?.enrollAfter || null;
  const returnTo = location.state?.returnTo || null;
  // A new builder seeds from a catalog template when one is passed via router state
  // (the /automation/templates "Use Template" action), or pre-scoped to a record's module
  // (the record "Start from Scratch" action), otherwise it starts blank — so every path
  // opens in the exact same builder as "Add New".
  const [loaded, setLoaded] = useState(() => {
    if (isEditing) return null;
    const tpl = location.state?.template;
    const built = tpl
      ? catalogTemplateToBuilder(tpl)
      : { meta: { ...DEFAULT_META }, graph: automationToGraph({ scope: location.state?.initialScope || '', trigger_event: location.state?.initialTriggerEvent || '' }) };
    // Launched from a record (auto-enroll on save): default to active so it runs for this
    // record now and auto-triggers future ones. The status dropdown stays editable.
    if (location.state?.enrollAfter) built.meta = { ...built.meta, status: 'active' };
    return built;
  });

  useEffect(() => {
    if (!isEditing) return;
    (async () => {
      try {
        const res = await automationService.getById(id);
        const d = res.data;
        setLoaded({
          meta: {
            name: d.name || '', description: d.description || '', category: d.category || d.type || '',
            status: d.status || 'draft', run_once: d.run_once || false, allow_reenrollment: d.allow_reenrollment || false,
            cooldown_minutes: d.cooldown_minutes || '', priority: d.priority || 0, exit_conditions: d.exit_conditions || [],
          },
          graph: automationToGraph(d),
        });
      } catch (e) {
        setError(getErrorMessage(e, { action: 'load', entity: 'the automation' }));
      } finally {
        setLoading(false);
      }
    })();
  }, [id, isEditing]);

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} />;
  if (!loaded) return <LoadingState />;

  return <BuilderCanvas id={id} isEditing={isEditing} initialMeta={loaded.meta} initialGraph={loaded.graph} enrollAfter={enrollAfter} returnTo={returnTo} />;
}

function BuilderCanvas({ id, isEditing, initialMeta, initialGraph, enrollAfter, returnTo }) {
  const { t } = useTranslation('automations');
  const navigate = useNavigate();
  // Router location (NOT window.location): handleTest re-navigates a brand-new builder to its
  // saved id and must carry the router state (enrollAfter/returnTo) through the remount.
  const location = useLocation();
  const toast = useToast();
  const catalog = useAutomationCatalog();
  const [meta, setMeta] = useState(initialMeta);
  const [metaDirty, setMetaDirty] = useState(false);
  const { nodes, edges, laidOutNodes, dirty, setDirty, updateNodeConfig, insertAfter, deleteNode, duplicateNode, setNodePosition, tidy, replaceGraph } = useWorkflowGraph(initialGraph);
  const [selectedId, setSelectedId] = useState(null);
  const [pendingAdd, setPendingAdd] = useState(null);
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [catalogTemplates, setCatalogTemplates] = useState([]);
  const [pendingNav, setPendingNav] = useState(null);

  // Templates come from the single backend catalog (same list the /automation/templates page
  // shows) so picking one here matches picking one there. Only relevant when creating new.
  useEffect(() => {
    if (isEditing) return undefined;
    let active = true;
    automationService.getTemplates()
      .then((r) => { if (active) setCatalogTemplates(r.data || []); })
      .catch((e) => { console.error('Failed to load automation templates', e); });
    return () => { active = false; };
  }, [isEditing]);

  const isDirty = dirty || metaDirty;
  const triggerNode = nodes.find((n) => n.type === 'trigger');
  const triggerScope = triggerNode?.config?.scope || '';
  const triggerConfigured = !!triggerNode?.config?.trigger_event;
  const selectedNode = nodes.find((n) => n.id === selectedId) || null;
  const executedIds = useMemo(() => new Set(testResult?.executedIds || []), [testResult]);

  const setMetaField = (key, value) => { setMeta((m) => ({ ...m, [key]: value })); setMetaDirty(true); };
  const clearTest = () => setTestResult(null);

  const openPalette = useCallback((nodeId, branch) => setPendingAdd({ nodeId, branch }), []);

  // Per-node canvas quick actions (hover buttons). Stable identities so the node data
  // memo doesn't churn (which would reset React Flow's local node state mid-drag).
  const handleNodeDelete = useCallback((nodeId) => {
    deleteNode(nodeId);
    setSelectedId((current) => (current === nodeId ? null : current));
    setTestResult(null);
  }, [deleteNode]);
  const handleNodeDuplicate = useCallback((nodeId) => {
    duplicateNode(nodeId);
    setTestResult(null);
  }, [duplicateNode]);

  // Warn before leaving (browser nav / refresh / close) with unsaved edits.
  useEffect(() => {
    if (!isDirty) return undefined;
    const handler = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // Non-blocking unsaved-changes guard. (A synchronous window.confirm() blocks the main
  // thread and can hang the renderer in embedded webviews — use an in-app dialog instead.)
  const guardedNavigate = (to) => {
    if (isDirty) { setPendingNav(to); return; }
    navigate(to);
  };

  // Free-drag: React Flow needs local node state + onNodesChange to move nodes during a drag.
  // We seed it from the (layout- or position-) computed nodes and persist the final position
  // to the graph on drag-stop, so manual layouts survive save + reload.
  const [rfNodes, setRfNodes, onNodesChange] = useNodesState([]);
  const builtNodes = useMemo(() => laidOutNodes.map((n) => ({
    id: n.id,
    type: n.type,
    position: n.position,
    draggable: true,
    data: { node: n, onSelect: setSelectedId, onAdd: openPalette, onDelete: handleNodeDelete, onDuplicate: handleNodeDuplicate, catalog, selectedId, executedIds },
  })), [laidOutNodes, catalog, selectedId, openPalette, handleNodeDelete, handleNodeDuplicate, executedIds]);
  useEffect(() => { setRfNodes(builtNodes); }, [builtNodes, setRfNodes]);

  const rfEdges = useMemo(() => edges.map((e) => {
    const hot = executedIds.has(e.source) && executedIds.has(e.target);
    return {
      id: e.id,
      source: e.source,
      target: e.target,
      type: 'smoothstep',
      label: e.branch ? edgeLabel(e.branch) : undefined,
      labelStyle: { fontSize: 11, fill: '#64748b' },
      style: { stroke: hot ? '#34d399' : '#cbd5e1', strokeWidth: hot ? 2 : 1.5 },
    };
  }), [edges, executedIds]);

  const handleAddKind = (kind) => {
    if (pendingAdd) {
      const newNodeId = insertAfter(pendingAdd.nodeId, kind, pendingAdd.branch);
      setPendingAdd(null);
      clearTest();
      // Auto-open the config drawer for the new step so it can be set up immediately.
      // End has no configuration, so skip it.
      if (newNodeId && kind !== 'end') setSelectedId(newNodeId);
    }
  };

  const persist = async () => {
    const payload = graphToPayload(meta, nodes, edges);
    if (isEditing) { await automationService.update(id, payload); return id; }
    const res = await automationService.create(payload);
    return res.data.id;
  };

  const handleSave = async ({ stay = false } = {}) => {
    const errs = validateGraph(nodes, edges, meta);
    if (errs.length) { setErrors(errs); return; }
    setErrors([]);
    try {
      setSaving(true);
      const savedId = await persist();
      setDirty(false); setMetaDirty(false);
      // Launched from a record: enroll it now, then return to that record. Best-effort —
      // if the trigger was changed away from the record's type the backend rejects enroll,
      // so the workflow is still created, just not enrolled.
      if (!isEditing && enrollAfter) {
        let enrolled = false;
        try {
          await automationService.enroll(savedId, { enrollable_type: enrollAfter.type, enrollable_id: enrollAfter.id });
          enrolled = true;
        } catch { /* trigger may not match this record's type — created, just not enrolled */ }
        if (enrolled) toast.success(t('builder.createdEnrolled'));
        else toast.success(t('builder.createdNotEnrolled', { type: enrollAfter.type }));
        navigate(returnTo || '/automation');
        return;
      }
      if (!isEditing) {
        toast.success(t('builder.savedDraft'));
        // Land on detail with a clear next-step (test → activate), not a silent list dump.
        navigate(`/automation/${savedId}`);
        return;
      }
      toast.success(updated('Workflow'));
      if (!stay) navigate(returnTo || `/automation/${savedId || id}`);
    } catch (e) {
      setErrors([getErrorMessage(e, { action: 'save', entity: 'the workflow' })]);
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    const errs = validateGraph(nodes, edges, meta);
    if (errs.length) { setErrors(errs); return; }
    setErrors([]);
    try {
      setTesting(true);
      // Save first so brand-new workflows get an id, then dry-run against a sample record.
      const savedId = await persist();
      setDirty(false); setMetaDirty(false);
      if (!isEditing && savedId) {
        // Stay on builder under the new id so Test + further edits work without a list hop.
        navigate(`/automation/${savedId}/builder`, { replace: true, state: location.state });
      }
      const res = await automationService.testRun(savedId || id);
      const log = res.data;
      if (!log) {
        // The run produced no log (e.g. no runnable steps) — don't paint a fake success path.
        setTestResult(null);
        toast.info(res.message || t('builder.testNoResult'));
        return;
      }
      const ids = (log.actions_executed || []).map((a) => a.node_id).filter(Boolean);
      const reason = log.metadata?.reason || log.error_message || null;
      setTestResult({ status: log.status || 'success', executedIds: ids, reason });
      if (log.status === 'success' || !log.status) {
        toast.success(t('builder.testSuccess'));
      }
    } catch (e) {
      toast.error(getErrorMessage(e, { action: 'save', entity: 'the test run' }));
    } finally {
      setTesting(false);
    }
  };

  const applyTemplate = (template) => {
    const built = catalogTemplateToBuilder(template);
    replaceGraph(built.graph);
    setMeta(built.meta);
    setMetaDirty(true);
    setShowTemplates(false);
    setSelectedId(null);
    clearTest();
  };

  const tone = testResult ? { cls: TEST_TONE_CLS[testResult.status] || TEST_TONE_CLS.success, label: t(testResult.status === 'skipped' ? 'builder.toneSkipped' : testResult.status === 'failed' ? 'builder.toneFailed' : 'builder.toneSuccess') } : null;

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center gap-2 rounded-t-xl border border-b-0 border-slate-200 bg-white px-3 py-2.5 sm:gap-3 sm:px-4">
        <BackButton onClick={() => guardedNavigate(returnTo || '/automation')} label={returnTo ? t('builder.back') : t('list.importLabel')} />
        <div className="min-w-[10rem] flex-1 sm:max-w-[14rem]">
          <Input id="wf-name" placeholder={t('builder.namePlaceholder')} value={meta.name} onChange={(e) => setMetaField('name', e.target.value)} />
        </div>
        <div className="w-36 sm:w-40">
          <Select id="wf-cat" value={meta.category} onChange={(e) => setMetaField('category', e.target.value)} options={[{ value: '', label: t('builder.categoryPlaceholder') }, ...CATEGORIES]} />
        </div>
        <Tooltip title={t('builder.statusTooltipTitle')} description={t('builder.statusTooltipDesc')}>
          <div className="w-32 sm:w-36">
            <Select id="wf-status" value={meta.status} onChange={(e) => setMetaField('status', e.target.value)} options={STATUSES} />
          </div>
        </Tooltip>
        <div className="ms-auto flex flex-wrap items-center gap-1.5 sm:gap-2">
          {!isEditing && (
            <button
              type="button"
              onClick={() => setShowTemplates(true)}
              className="rounded-lg border border-primary-200 bg-primary-50 px-2.5 py-1.5 text-xs font-semibold text-primary-700 hover:bg-primary-100 sm:text-sm"
            >
              {t('builder.templates')}
            </button>
          )}
          <Tooltip title={t('builder.tidyTooltipTitle')} description={t('builder.tidyTooltipDesc')}>
            <button type="button" onClick={tidy} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 sm:text-sm">{t('builder.tidyLayout')}</button>
          </Tooltip>
          <Tooltip title={t('builder.settingsTooltipTitle')} description={t('builder.settingsTooltipDesc')}>
            <button type="button" onClick={() => setShowSettings(true)} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 sm:text-sm">{t('builder.settings')}</button>
          </Tooltip>
          <Tooltip title={t('builder.testTooltipTitle')} description={t('builder.testTooltipDesc')}>
            <span className="inline-flex">
              <Button size="sm" variant="secondary" onClick={handleTest} disabled={testing || saving}>
                {testing ? t('builder.testing') : t('builder.testRun')}
              </Button>
            </span>
          </Tooltip>
          <Button size="sm" variant="secondary" onClick={() => guardedNavigate(returnTo || '/automation')} disabled={saving || testing}>{t('common:actions.cancel')}</Button>
          <Button size="sm" onClick={() => handleSave()} disabled={saving || testing}>{saving ? t('builder.saving') : t('builder.saveWorkflow')}</Button>
        </div>
      </div>

      {errors.length > 0 && (
        <div className="border-x border-red-100 bg-red-50 px-4 py-2 text-sm text-red-700">
          {errors.map((e, i) => <div key={i}>• {e}</div>)}
        </div>
      )}

      {tone && (
        <div className={`flex items-center justify-between gap-3 border-x px-4 py-2 text-sm ${tone.cls}`}>
          <span>{tone.label}{testResult.reason ? ` ${testResult.reason}` : ''}</span>
          <button type="button" onClick={clearTest} className="text-xs underline opacity-80 hover:opacity-100">{t('builder.clear')}</button>
        </div>
      )}

      {!triggerConfigured && (
        <div className="flex flex-wrap items-center gap-2 border-x border-primary-100 bg-primary-50 px-3 py-2 text-xs text-primary-800 sm:px-4 sm:text-sm">
          <svg className="h-4 w-4 shrink-0 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" />
          </svg>
          <span className="min-w-0 flex-1">
            <span className="font-semibold">{t('builder.gettingStarted')}</span>{' '}
            {t('builder.gsBody1')}{' '}
            <button type="button" onClick={() => triggerNode && setSelectedId(triggerNode.id)} className="font-semibold underline underline-offset-2 hover:text-primary-900">{t('builder.gsTrigger')}</button>
            {' '}{t('builder.gsBody2')} <span className="font-medium">{t('builder.gsStep')}</span> {t('builder.gsBody3')} <span className="font-medium">{t('builder.gsActive')}</span> {t('builder.gsBody4')}
          </span>
          {!isEditing && (
            <button
              type="button"
              onClick={() => setShowTemplates(true)}
              className="shrink-0 rounded-md bg-white/80 px-2 py-1 text-xs font-semibold text-primary-700 ring-1 ring-primary-200 hover:bg-white"
            >
              {t('builder.orTemplate')}
            </button>
          )}
        </div>
      )}

      <div className="h-[72vh] rounded-b-xl border border-t-0 border-slate-200 bg-slate-50">
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          nodeTypes={nodeTypes}
          fitView
          fitViewOptions={{ padding: 0.22, minZoom: 0.35, maxZoom: 1 }}
          minZoom={0.3}
          maxZoom={1.5}
          nodesDraggable
          nodesConnectable={false}
          onNodesChange={onNodesChange}
          onNodeClick={(_, node) => setSelectedId(node.id)}
          onNodeDragStop={(_, node) => { setNodePosition(node.id, node.position); clearTest(); }}
          onPaneClick={() => setSelectedId(null)}
        >
          <Background color="#e2e8f0" gap={20} />
          <Controls showInteractive={false} />
          <MiniMap pannable zoomable />
        </ReactFlow>
      </div>

      <Modal isOpen={!!pendingAdd} onClose={() => setPendingAdd(null)} title={t('builder.addStepTitle')}>
        <p className="mb-3 text-sm text-slate-500">{t('builder.addStepBody')}</p>
        <div className="space-y-2">
          {WORKFLOW_STEP_KINDS.map((step) => (
            <button
              key={step.kind}
              type="button"
              onClick={() => handleAddKind(step.kind)}
              className="flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-start transition-colors hover:border-primary-400 hover:bg-primary-50"
            >
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${STEP_TONE_CLASSES[step.tone] || STEP_TONE_CLASSES.slate}`}>
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                  <path strokeLinecap="round" strokeLinejoin="round" d={step.icon} />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-800">{step.label}</span>
                <span className="block text-xs text-slate-500">{step.description}</span>
              </span>
            </button>
          ))}
        </div>
      </Modal>

      <Modal isOpen={showTemplates} onClose={() => setShowTemplates(false)} title={t('builder.templateModalTitle')} size="lg">
        <div className="space-y-3">
          <p className="text-sm text-slate-500">
            {t('builder.templateModalBody')} <span className="font-medium">{t('builder.gsActive')}</span>.
          </p>
          {catalogTemplates.length === 0 ? (
            <p className="rounded-lg bg-slate-50 px-3 py-6 text-center text-sm text-slate-400">{t('builder.templateNone')}</p>
          ) : (
            <ul className="max-h-[55vh] space-y-2 overflow-y-auto pe-0.5">
              {catalogTemplates.map((tpl) => (
                <li key={tpl.id}>
                  <button
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-start transition-colors hover:border-primary-400 hover:bg-primary-50"
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-800">{tpl.name}</span>
                      {tpl.description ? (
                        <span className="mt-0.5 block text-xs leading-snug text-slate-500">{tpl.description}</span>
                      ) : null}
                      {tpl.trigger_event ? (
                        <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-slate-500">
                          <span className="font-semibold text-primary-600">{t('builder.when')}</span>
                          {String(tpl.trigger_event).replace(/_/g, ' ')}
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 self-center text-xs font-semibold text-primary-600">{t('builder.use')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>

      <Modal isOpen={showSettings} onClose={() => setShowSettings(false)} title={t('builder.settingsTitle')} placement="right">
        <div className="space-y-4">
          <p className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-500">
            {t('builder.settingsIntro')}
          </p>
          <Textarea label={t('builder.descriptionLabel')} id="wf-desc" rows={3} value={meta.description} onChange={(e) => setMetaField('description', e.target.value)} placeholder={t('builder.descriptionPlaceholder')} />

          <label className="flex items-start gap-2.5 rounded-lg border border-slate-100 px-3 py-2.5 text-sm">
            <Checkbox checked={!!meta.allow_reenrollment} onChange={(e) => setMetaField('allow_reenrollment', e.target.checked)} className="mt-0.5" />
            <span>
              <span className="font-medium text-slate-800">{t('builder.reenrollTitle')}</span>
              <br />
              <span className="text-xs text-slate-500">{t('builder.reenrollBody')}</span>
            </span>
          </label>

          <label className="flex items-start gap-2.5 rounded-lg border border-slate-100 px-3 py-2.5 text-sm">
            <Checkbox checked={!!meta.run_once} onChange={(e) => setMetaField('run_once', e.target.checked)} className="mt-0.5" />
            <span>
              <span className="font-medium text-slate-800">{t('builder.runOnceTitle')}</span>
              <br />
              <span className="text-xs text-slate-500">{t('builder.runOnceBody')}</span>
            </span>
          </label>

          <Input label={t('builder.cooldownLabel')} id="wf-cooldown" type="number" value={meta.cooldown_minutes} onChange={(e) => setMetaField('cooldown_minutes', e.target.value)} placeholder={t('builder.cooldownPlaceholder')} />
          <Input label={t('builder.priorityLabel')} id="wf-priority" type="number" value={meta.priority} onChange={(e) => setMetaField('priority', parseInt(e.target.value, 10) || 0)} placeholder={t('builder.priorityPlaceholder')} />

          <div className="border-t border-slate-100 pt-3">
            <p className="text-sm font-medium text-slate-800">{t('builder.exitTitle')}</p>
            <p className="mb-2 mt-0.5 text-xs text-slate-500">{t('builder.exitBody')}</p>
            <AutomationConditionBuilder conditions={meta.exit_conditions || []} scope={triggerScope} fields={(catalog.conditionFields || {})[triggerScope]} onChange={(c) => setMetaField('exit_conditions', c)} />
          </div>
        </div>
      </Modal>

      {selectedNode && (
        <NodeConfigDrawer
          node={selectedNode}
          catalog={catalog}
          scope={triggerScope}
          onChange={(cfg) => { updateNodeConfig(selectedNode.id, cfg); clearTest(); }}
          onClose={() => setSelectedId(null)}
          onDelete={(nid) => { deleteNode(nid); setSelectedId(null); clearTest(); }}
        />
      )}

      <ConfirmDialog
        isOpen={!!pendingNav}
        onConfirm={() => { const to = pendingNav; setPendingNav(null); setDirty(false); setMetaDirty(false); navigate(to); }}
        onCancel={() => setPendingNav(null)}
        title={t('builder.discardTitle')}
        message={t('builder.discardMessage')}
        confirmLabel={t('builder.discardConfirm')}
        cancelLabel={t('builder.stay')}
        variant="danger"
        requireText={false}
      />
    </div>
  );
}
