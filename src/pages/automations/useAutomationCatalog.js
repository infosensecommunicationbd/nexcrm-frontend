import { useEffect, useState } from 'react';
import automationService from '../../services/automationService';
import {
  SCOPES, TRIGGER_EVENTS, ACTION_TYPES, CONDITION_OPERATORS,
  CONDITION_FIELDS, EMAIL_RECIPIENTS, formatLabel,
} from './automationConstants';

// Static fallback (already kept in sync with the backend catalog). Built lazily so the
// getter-backed labels in automationConstants resolve in the active language.
const getFallback = () => ({
  scopes: SCOPES,
  triggerEvents: TRIGGER_EVENTS,
  actions: ACTION_TYPES.map((a) => ({ value: a.value, label: a.label })),
  operators: CONDITION_OPERATORS,
  conditionFields: CONDITION_FIELDS,
  recipients: EMAIL_RECIPIENTS,
});

// Module-level cache so the catalog is fetched once per session.
let cache = null;
let inflight = null;

function shape(payload) {
  const groups = payload?.trigger_groups || [];
  const triggerEvents = {};
  const scopes = [];
  groups.forEach((g) => {
    scopes.push({ value: g.module, label: g.label });
    triggerEvents[g.module] = (g.triggers || []).map((t) => ({
      value: t.event, label: t.label, scheduled: t.kind === 'scheduled',
    }));
  });
  const conditionFields = {};
  Object.entries(payload?.condition_fields || {}).forEach(([mod, fields]) => {
    // Field VALUES come from the live catalog; labels reuse the curated static ones
    // where available ("Company", not "Company Id"), falling back to formatLabel.
    const curated = CONDITION_FIELDS[mod] || [];
    conditionFields[mod] = (fields || []).map((f) => ({
      value: f,
      label: curated.find((c) => c.value === f)?.label || formatLabel(f),
    }));
  });
  return {
    scopes: scopes.length ? scopes : getFallback().scopes,
    triggerEvents: Object.keys(triggerEvents).length ? triggerEvents : getFallback().triggerEvents,
    actions: payload?.actions?.length ? payload.actions.map((a) => ({ value: a.type, label: a.label })) : getFallback().actions,
    operators: payload?.operators || getFallback().operators,
    conditionFields: Object.keys(conditionFields).length ? conditionFields : getFallback().conditionFields,
    recipients: payload?.recipients || getFallback().recipients,
  };
}

/**
 * Returns the automation builder catalog, sourced from the backend (so the
 * dropdowns always match what the engine fires), falling back to the static
 * constants while loading or if the request fails.
 */
export default function useAutomationCatalog() {
  const [catalog, setCatalog] = useState(() => cache || getFallback());

  useEffect(() => {
    if (cache) { setCatalog(cache); return; }
    if (!inflight) {
      inflight = automationService.getCatalog()
        .then((res) => { cache = shape(res?.data || res); return cache; })
        .catch(() => { cache = getFallback(); return cache; })
        .finally(() => { inflight = null; });
    }
    let alive = true;
    inflight.then((c) => { if (alive) setCatalog(c); });
    return () => { alive = false; };
  }, []);

  return catalog;
}
