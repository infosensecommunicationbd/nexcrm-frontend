// Convert between an Automation record and the visual graph ({nodes, edges}),
// and back to the save payload (graph + legacy conditions/actions mirror).

/** Build the canvas graph from an automation: use its saved graph, or synthesize a
 *  linear trigger → action(s) → end chain from the legacy conditions/actions. */
export function automationToGraph(automation = {}) {
  if (automation?.graph?.nodes?.length) {
    return {
      nodes: automation.graph.nodes,
      edges: automation.graph.edges || [],
    };
  }

  const nodes = [{
    id: 'trigger',
    type: 'trigger',
    config: {
      scope: automation.scope || '',
      trigger_event: automation.trigger_event || '',
      enrollment_conditions: automation.conditions || [],
    },
  }];
  const edges = [];
  let prev = 'trigger';

  const actions = (automation.actions?.length ? automation.actions : (automation.action_type ? [{ type: automation.action_type, config: automation.config || {} }] : []));
  actions.forEach((a, i) => {
    const nid = `a${i + 1}`;
    nodes.push({ id: nid, type: 'action', config: { action_type: a.type, ...(a.config || {}) } });
    edges.push({ id: `e-${prev}-${nid}`, source: prev, target: nid });
    prev = nid;
  });

  nodes.push({ id: 'end', type: 'end', config: {} });
  edges.push({ id: `e-${prev}-end`, source: prev, target: 'end' });
  return { nodes, edges };
}

/** Follow the default (non-branch) path from the trigger, collecting action steps —
 *  used to mirror the graph into legacy `actions[]` so list/detail views still work. */
function mainPathActions(nodes, edges) {
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const next = (id, branch = null) => edges.find((e) => e.source === id && (branch ? e.branch === branch : !e.branch))?.target || null;
  const actions = [];
  // Find the trigger by TYPE (its id is 'trigger' for builder-made graphs, but any id is
  // valid per the backend graph guard) and stop on end-typed nodes, not a literal 'end' id.
  const triggerId = nodes.find((n) => n.type === 'trigger')?.id;
  let cursor = triggerId ? next(triggerId) : null;
  let guard = 0;
  while (cursor && guard++ < 100) {
    const node = byId[cursor];
    if (!node || node.type === 'end') break;
    if (node.type === 'action') {
      const { action_type, ...cfg } = node.config || {};
      if (action_type) actions.push({ type: action_type, config: cfg });
      cursor = next(node.id);
    } else if (node.type === 'branch') {
      cursor = next(node.id, 'yes');
    } else if (node.type === 'split') {
      cursor = next(node.id, 'a');
    } else {
      cursor = next(node.id);
    }
  }
  return actions;
}

/** Build the create/update payload from the builder's meta + graph. */
export function graphToPayload(meta, nodes, edges) {
  const trigger = nodes.find((n) => n.type === 'trigger');
  const tcfg = trigger?.config || {};
  return {
    name: meta.name,
    description: meta.description || '',
    type: meta.category || meta.type || 'workflow',
    category: meta.category || '',
    status: meta.status || 'draft',
    run_once: !!meta.run_once,
    allow_reenrollment: !!meta.allow_reenrollment,
    cooldown_minutes: meta.cooldown_minutes ? parseInt(meta.cooldown_minutes, 10) : null,
    priority: meta.priority || 0,
    scope: tcfg.scope || '',
    trigger_event: tcfg.trigger_event || '',
    conditions: tcfg.enrollment_conditions || [],
    exit_conditions: meta.exit_conditions || [],
    actions: mainPathActions(nodes, edges),
    is_workflow: true,
    graph: { nodes, edges },
  };
}
