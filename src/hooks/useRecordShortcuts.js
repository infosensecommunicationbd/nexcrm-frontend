import { useEffect } from 'react';

/**
 * Keyboard shortcuts for record detail pages: E (edit), N (note), T (task),
 * Esc (cancel/close). Ignores key presses while typing in inputs/textareas/
 * selects/contentEditable. The page supplies the handlers (targets differ per
 * entity); pass `enabled: false` to disable (e.g. while the record is loading).
 */
export default function useRecordShortcuts({ enabled = true, onEdit, onNote, onTask, onEscape } = {}) {
  useEffect(() => {
    if (!enabled) return undefined;
    const handler = (e) => {
      if (e.key === 'Escape') { onEscape?.(); return; }
      const tag = (e.target?.tagName || '').toLowerCase();
      if (['input', 'textarea', 'select'].includes(tag) || e.target?.isContentEditable) return;
      if (e.key === 'e' || e.key === 'E') onEdit?.();
      else if (e.key === 'n' || e.key === 'N') onNote?.();
      else if (e.key === 't' || e.key === 'T') onTask?.();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [enabled, onEdit, onNote, onTask, onEscape]);
}
