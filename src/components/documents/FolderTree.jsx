import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

const FolderIcon = () => (
  <svg className="h-4 w-4 shrink-0 text-amber-500" fill="currentColor" viewBox="0 0 20 20">
    <path d="M2 5a2 2 0 012-2h4l2 2h6a2 2 0 012 2v7a2 2 0 01-2 2H4a2 2 0 01-2-2V5z" />
  </svg>
);

function Node({ folder, childrenMap, currentFolderId, onSelect, depth, expanded, onToggle }) {
  const { t } = useTranslation('portal');
  const kids = childrenMap[folder.id] || [];
  const open = expanded.has(folder.id);
  const active = String(currentFolderId) === String(folder.id);

  return (
    <li>
      <div
        className={`flex items-center gap-1 rounded-md py-1 pe-2 text-sm transition-colors ${
          active ? 'bg-primary-50 font-medium text-primary-700' : 'text-slate-600 hover:bg-slate-50'
        }`}
        style={{ paddingInlineStart: 6 + depth * 14 }}
      >
        {kids.length > 0 ? (
          <button type="button" onClick={() => onToggle(folder.id)} className="w-4 text-slate-400 hover:text-slate-600" aria-label={open ? t('docs.collapse') : t('docs.expand')}>
            {open ? '▾' : '▸'}
          </button>
        ) : (
          <span className="inline-block w-4" />
        )}
        <button type="button" onClick={() => onSelect(folder.id)} className="flex flex-1 items-center gap-1.5 truncate text-left">
          <FolderIcon />
          <span className="truncate">{folder.name}</span>
        </button>
      </div>
      {open && kids.length > 0 && (
        <ul>
          {kids.map((k) => (
            <Node key={k.id} folder={k} childrenMap={childrenMap} currentFolderId={currentFolderId} onSelect={onSelect} depth={depth + 1} expanded={expanded} onToggle={onToggle} />
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * Recursive folder tree from a flat folder list. Folders whose parent isn't in the
 * visible set surface as top-level roots (so a shared sub-folder still appears).
 *
 * Expansion is controlled here (one Set) so the tree starts collapsed for a clean
 * view and survives re-renders; opening a chevron flips one id. The ancestor path
 * of the current folder auto-expands so the selection stays visible.
 */
export default function FolderTree({ folders = [], currentFolderId, onSelect }) {
  const { t } = useTranslation('portal');
  const ids = new Set(folders.map((f) => f.id));
  const childrenMap = {};
  folders.forEach((f) => {
    if (f.parent_id && ids.has(f.parent_id)) {
      (childrenMap[f.parent_id] = childrenMap[f.parent_id] || []).push(f);
    }
  });
  const roots = folders.filter((f) => !f.parent_id || !ids.has(f.parent_id));

  const [expanded, setExpanded] = useState(() => new Set());
  const onToggle = (id) => setExpanded((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  // Additively expand the ancestors of the current folder (never collapses the
  // user's own expansions).
  useEffect(() => {
    if (currentFolderId == null) return;
    const byId = Object.fromEntries(folders.map((f) => [f.id, f]));
    const anc = [];
    let id = byId[currentFolderId]?.parent_id;
    let guard = 0;
    while (id && byId[id] && guard++ < 50) { anc.push(id); id = byId[id].parent_id; }
    if (anc.length) setExpanded((prev) => { const next = new Set(prev); anc.forEach((a) => next.add(a)); return next; });
  }, [currentFolderId, folders]);

  return (
    <ul className="space-y-0.5">
      <li>
        <button
          type="button"
          onClick={() => onSelect(null)}
          className={`flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm transition-colors ${
            currentFolderId == null ? 'bg-primary-50 font-medium text-primary-700' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          🏠 {t('docs.allDocuments')}
        </button>
      </li>
      {roots.map((r) => (
        <Node key={r.id} folder={r} childrenMap={childrenMap} currentFolderId={currentFolderId} onSelect={onSelect} depth={0} expanded={expanded} onToggle={onToggle} />
      ))}
    </ul>
  );
}
