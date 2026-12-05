// Pre-save validation for a workflow graph. Returns an array of human-readable errors.
import i18n from '../../../i18n';
export function validateGraph(nodes = [], edges = [], meta = {}) {
  const errors = [];

  if (!meta.name || !meta.name.trim()) errors.push(i18n.t('automations:validation.nameRequired'));

  const triggers = nodes.filter((n) => n.type === 'trigger');
  if (triggers.length === 0) errors.push(i18n.t('automations:validation.triggerRequired'));
  if (triggers.length > 1) errors.push(i18n.t('automations:validation.oneTrigger'));
  const trigger = triggers[0];
  if (trigger && !trigger.config?.trigger_event) errors.push(i18n.t('automations:validation.chooseTrigger'));

  const actionNodes = nodes.filter((n) => n.type === 'action');
  if (actionNodes.length === 0) errors.push(i18n.t('automations:validation.oneAction'));
  actionNodes.forEach((n) => {
    if (!n.config?.action_type) errors.push(i18n.t('automations:validation.actionMissing'));
  });

  nodes.filter((n) => n.type === 'branch').forEach((n) => {
    const hasYes = edges.some((e) => e.source === n.id && e.branch === 'yes');
    const hasNo = edges.some((e) => e.source === n.id && e.branch === 'no');
    if (!hasYes || !hasNo) errors.push(i18n.t('automations:validation.branchPaths'));
    if (!n.config?.conditions?.length) errors.push(i18n.t('automations:validation.branchCondition'));
  });

  nodes.filter((n) => n.type === 'split').forEach((n) => {
    const hasA = edges.some((e) => e.source === n.id && e.branch === 'a');
    const hasB = edges.some((e) => e.source === n.id && e.branch === 'b');
    if (!hasA || !hasB) errors.push(i18n.t('automations:validation.splitPaths'));
  });

  // Reachability — every non-trigger node should be reachable from the trigger.
  if (trigger) {
    const seen = new Set([trigger.id]);
    const stack = [trigger.id];
    while (stack.length) {
      const id = stack.pop();
      edges.filter((e) => e.source === id).forEach((e) => {
        if (!seen.has(e.target)) { seen.add(e.target); stack.push(e.target); }
      });
    }
    if (nodes.some((n) => !seen.has(n.id))) errors.push(i18n.t('automations:validation.notConnected'));
  }

  return errors;
}
