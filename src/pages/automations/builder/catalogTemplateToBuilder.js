// Turn a backend catalog template (GET /automation-templates) into the builder's
// { meta, graph } shape, so picking a template opens the SAME visual Workflow Builder as
// "Add New" and saves as an is_workflow automation through the same flow.
//
// A template's stored `graph` (multi-step workflows: waits/branches) is used verbatim;
// a linear template (flat trigger + default_actions/default_conditions) is converted into a
// trigger -> action(s) -> end graph by the shared automationToGraph util (the same path the
// builder already uses to render a classic automation).

import { automationToGraph } from './graphSerializer';

const clone = (v) => JSON.parse(JSON.stringify(v));

export function catalogTemplateToBuilder(template = {}) {
  const t = template || {};
  const graph = automationToGraph({
    graph: t.graph || undefined,
    trigger_event: t.trigger_event || '',
    scope: t.scope || '',
    conditions: t.default_conditions || [],
    actions: t.default_actions || [],
  });
  return {
    meta: {
      name: t.name || '',
      description: t.description || '',
      category: t.category || '',
      status: 'draft',
      run_once: false,
      allow_reenrollment: false,
      cooldown_minutes: '',
      priority: 0,
      exit_conditions: [],
    },
    // deep clone so editing the canvas never mutates the fetched template object
    graph: clone(graph),
  };
}
