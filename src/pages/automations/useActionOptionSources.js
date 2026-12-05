import { useEffect, useState } from 'react';
import employeeService from '../../services/employeeService';
import dealService from '../../services/dealService';
import { DEAL_PIPELINE_OPTIONS } from '../../constants/crmOptions';
import { fetchAllPages } from '../../utils/exportCsv';
import { formatLabel } from './automationConstants';

// Dynamic option sources for the action config UI: assignable users (for "Assign to" /
// owner pickers) and the org's deal pipelines. Fetched once per session and cached at
// module scope (mirrors useAutomationCatalog) so opening many action drawers is cheap.

let cache = null;
let inflight = null;

const FALLBACK = { users: [], pipelines: DEAL_PIPELINE_OPTIONS };

async function load() {
  const [usersRes, pipelinesRes] = await Promise.allSettled([
    // Page through every assignable user (the API caps per_page at 100).
    fetchAllPages(employeeService.getCrmAssignable, { sort_by: 'name', sort_order: 'asc' }),
    dealService.getPipelines(),
  ]);

  const userRows = usersRes.status === 'fulfilled' ? (usersRes.value || []) : [];
  // Select compares with String(value), so user ids must be strings.
  const users = userRows
    .filter((u) => u && u.id)
    .map((u) => ({ value: String(u.id), label: u.name || u.email || `User #${u.id}` }));

  let pipelines = DEAL_PIPELINE_OPTIONS;
  if (pipelinesRes.status === 'fulfilled') {
    const raw = pipelinesRes.value;
    const list = Array.isArray(raw) ? raw : (raw?.data || []);
    if (list.length) {
      pipelines = list.map((p) => ({ value: String(p), label: formatLabel(String(p)) }));
    }
  }

  return { users, pipelines };
}

export default function useActionOptionSources() {
  const [sources, setSources] = useState(cache || FALLBACK);

  useEffect(() => {
    if (cache) { setSources(cache); return undefined; }
    if (!inflight) {
      inflight = load()
        .then((s) => { cache = s; return cache; })
        .catch(() => { cache = FALLBACK; return cache; })
        .finally(() => { inflight = null; });
    }
    let alive = true;
    inflight.then((s) => { if (alive) setSources(s); });
    return () => { alive = false; };
  }, []);

  return sources;
}
