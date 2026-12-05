import { useCallback, useMemo, useState } from 'react';

let _seq = 1;
const newId = (type) => `${type}-${Date.now().toString(36)}-${_seq++}`;

function defaultConfig(kind) {
  if (kind === 'action') return { action_type: '' };
  if (kind === 'branch') return { conditions: [] };
  if (kind === 'delay') return { amount: 1, unit: 'days' };
  return {};
}

/** BFS layered top-down layout: y by depth, x by slot within the depth. */
export function layoutGraph(nodes, edges) {
  const trigger = nodes.find((n) => n.type === 'trigger') || nodes[0];
  const pos = {};
  const slotAtDepth = {};
  const seen = new Set();
  const queue = trigger ? [[trigger.id, 0]] : [];
  while (queue.length) {
    const [id, depth] = queue.shift();
    if (seen.has(id)) continue;
    seen.add(id);
    const slot = slotAtDepth[depth] || 0;
    slotAtDepth[depth] = slot + 1;
    pos[id] = { x: slot * 280, y: depth * 140 };
    edges
      .filter((e) => e.source === id)
      .forEach((e) => { if (!seen.has(e.target)) queue.push([e.target, depth + 1]); });
  }
  let fallbackY = (Math.max(0, ...Object.values(pos).map((p) => p.y / 140)) + 1);
  return nodes.map((n) => ({ ...n, position: pos[n.id] || { x: 320, y: (fallbackY++) * 140 } }));
}

export default function useWorkflowGraph(initial) {
  const [graph, setGraph] = useState(() => ({ nodes: initial.nodes || [], edges: initial.edges || [] }));
  const [dirty, setDirty] = useState(false);

  const mutate = useCallback((fn) => {
    setGraph((g) => fn({ nodes: [...g.nodes], edges: [...g.edges] }));
    setDirty(true);
  }, []);

  const updateNodeConfig = useCallback((id, config) => {
    mutate((g) => ({ ...g, nodes: g.nodes.map((n) => (n.id === id ? { ...n, config } : n)) }));
  }, [mutate]);

  /** Insert a new node of `kind` after `sourceId` (optionally on a 'yes'/'no' branch edge). Returns the new node's id. */
  const insertAfter = useCallback((sourceId, kind, branch = null) => {
    const id = newId(kind);
    mutate((g) => {
      const nodes = g.nodes;
      const edges = g.edges;
      const eIdx = edges.findIndex((e) => e.source === sourceId && (branch ? e.branch === branch : !e.branch));
      const existingTarget = eIdx >= 0 ? edges[eIdx].target : null;

      if (kind === 'end') {
        nodes.push({ id, type: 'end', config: {} });
        if (eIdx >= 0) edges.splice(eIdx, 1);
        edges.push({ id: `e-${sourceId}-${id}`, source: sourceId, target: id, ...(branch ? { branch } : {}) });
        return { nodes, edges };
      }

      if (kind === 'branch') {
        const endNo = { id: newId('end'), type: 'end', config: {} };
        nodes.push({ id, type: 'branch', config: { conditions: [] } }, endNo);
        if (eIdx >= 0) edges.splice(eIdx, 1);
        edges.push({ id: `e-${sourceId}-${id}`, source: sourceId, target: id, ...(branch ? { branch } : {}) });
        // yes keeps the previous downstream (or a fresh end); no goes to a fresh end.
        let yesTarget = existingTarget;
        if (!yesTarget) {
          const endYes = { id: newId('end'), type: 'end', config: {} };
          nodes.push(endYes);
          yesTarget = endYes.id;
        }
        edges.push({ id: `e-${id}-yes`, source: id, target: yesTarget, branch: 'yes' });
        edges.push({ id: `e-${id}-no`, source: id, target: endNo.id, branch: 'no' });
        return { nodes, edges };
      }

      if (kind === 'split') {
        // A/B split — same two-path shape as a branch, but edges labelled a/b.
        const endB = { id: newId('end'), type: 'end', config: {} };
        nodes.push({ id, type: 'split', config: { ratio: 50 } }, endB);
        if (eIdx >= 0) edges.splice(eIdx, 1);
        edges.push({ id: `e-${sourceId}-${id}`, source: sourceId, target: id, ...(branch ? { branch } : {}) });
        let aTarget = existingTarget;
        if (!aTarget) {
          const endA = { id: newId('end'), type: 'end', config: {} };
          nodes.push(endA);
          aTarget = endA.id;
        }
        edges.push({ id: `e-${id}-a`, source: id, target: aTarget, branch: 'a' });
        edges.push({ id: `e-${id}-b`, source: id, target: endB.id, branch: 'b' });
        return { nodes, edges };
      }

      // action / delay — splice in: source -> new -> existingTarget
      nodes.push({ id, type: kind, config: defaultConfig(kind) });
      if (eIdx >= 0) {
        edges[eIdx] = { ...edges[eIdx], target: id };
        edges.push({ id: `e-${id}-${existingTarget}`, source: id, target: existingTarget });
      } else {
        edges.push({ id: `e-${sourceId}-${id}`, source: sourceId, target: id, ...(branch ? { branch } : {}) });
      }
      return { nodes, edges };
    });
    return id;
  }, [mutate]);

  /**
   * Delete a node.
   *  - action / delay / end: reconnect its incoming edge to its outgoing target.
   *  - branch / split: collapse the decision — keep the primary path (Yes/A) and its
   *    downstream, and remove the node plus the entire discarded (No/B) sub-tree.
   * The trigger is never deletable.
   */
  const deleteNode = useCallback((id) => {
    mutate((g) => {
      const node = g.nodes.find((n) => n.id === id);
      if (!node || node.type === 'trigger') return g;

      if (node.type === 'branch' || node.type === 'split') {
        const incoming = g.edges.find((e) => e.target === id);
        const keepLabel = node.type === 'branch' ? 'yes' : 'a';
        const dropLabel = node.type === 'branch' ? 'no' : 'b';
        const keep = g.edges.find((e) => e.source === id && e.branch === keepLabel);
        const drop = g.edges.find((e) => e.source === id && e.branch === dropLabel);

        // Collect the discarded sub-tree (the node + everything reachable from the dropped path).
        const remove = new Set([id]);
        const stack = drop ? [drop.target] : [];
        while (stack.length) {
          const nid = stack.pop();
          if (remove.has(nid)) continue;
          remove.add(nid);
          g.edges.filter((e) => e.source === nid).forEach((e) => stack.push(e.target));
        }

        let edges = g.edges.filter((e) => !remove.has(e.source) && !remove.has(e.target));
        if (incoming && keep) {
          edges.push({ id: `e-${incoming.source}-${keep.target}`, source: incoming.source, target: keep.target, ...(incoming.branch ? { branch: incoming.branch } : {}) });
        }
        return { nodes: g.nodes.filter((n) => !remove.has(n.id)), edges };
      }

      const incoming = g.edges.find((e) => e.target === id);
      const outgoing = g.edges.find((e) => e.source === id && !e.branch);
      let edges = g.edges.filter((e) => e.source !== id && e.target !== id);
      if (incoming && outgoing) {
        edges.push({ id: `e-${incoming.source}-${outgoing.target}`, source: incoming.source, target: outgoing.target, ...(incoming.branch ? { branch: incoming.branch } : {}) });
      }
      return { nodes: g.nodes.filter((n) => n.id !== id), edges };
    });
  }, [mutate]);

  /** Duplicate a linear step (action / delay): clone its config and splice the copy in right after it. */
  const duplicateNode = useCallback((id) => {
    mutate((g) => {
      const node = g.nodes.find((n) => n.id === id);
      if (!node || !['action', 'delay'].includes(node.type)) return g;
      const cloneId = newId(node.type);
      const clone = { id: cloneId, type: node.type, config: JSON.parse(JSON.stringify(node.config || {})) };
      const outgoing = g.edges.find((e) => e.source === id && !e.branch);
      const nodes = [...g.nodes, clone];
      let edges = [...g.edges];
      if (outgoing) {
        // original -> clone -> original's old target
        edges = edges.map((e) => (e.id === outgoing.id ? { ...e, target: cloneId } : e));
        edges.push({ id: `e-${cloneId}-${outgoing.target}`, source: cloneId, target: outgoing.target });
      } else {
        edges.push({ id: `e-${id}-${cloneId}`, source: id, target: cloneId });
      }
      return { nodes, edges };
    });
  }, [mutate]);

  /** Persist a user-dragged position onto the node (survives save + reload). */
  const setNodePosition = useCallback((id, position) => {
    mutate((g) => ({ ...g, nodes: g.nodes.map((n) => (n.id === id ? { ...n, position } : n)) }));
  }, [mutate]);

  /** "Tidy": drop manual positions so every node falls back to the auto BFS layout. */
  const tidy = useCallback(() => {
    mutate((g) => ({ ...g, nodes: g.nodes.map(({ position, ...n }) => n) }));
  }, [mutate]);

  /** Replace the whole graph (used when instantiating a template). */
  const replaceGraph = useCallback((next) => {
    setGraph({ nodes: next.nodes || [], edges: next.edges || [] });
    setDirty(true);
  }, []);

  // Auto-layout, but honor any explicit (user-dragged) position on a node.
  const laidOut = useMemo(() => {
    const computed = layoutGraph(graph.nodes, graph.edges);
    return computed.map((n) => {
      const orig = graph.nodes.find((x) => x.id === n.id);
      return orig?.position ? { ...n, position: orig.position } : n;
    });
  }, [graph]);

  return {
    nodes: graph.nodes,
    edges: graph.edges,
    laidOutNodes: laidOut,
    dirty,
    setDirty,
    updateNodeConfig,
    insertAfter,
    deleteNode,
    duplicateNode,
    setNodePosition,
    tidy,
    replaceGraph,
  };
}
