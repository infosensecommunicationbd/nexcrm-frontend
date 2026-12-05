import { useTranslation } from 'react-i18next';
import { useState, useEffect, useRef, useCallback } from 'react';
import { Button, Select, LoadingState, Spinner, EmptyState, ErrorState } from '../../../components';
import { LABELS } from '../../../constants/labels';
import { deleted } from '../../../constants/messages';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import Tooltip from '../../../components/ui/Tooltip';
import { PROJECT_CONTENT_VISIBILITY_OPTIONS } from '../../../constants/crmOptions';
import projectService from '../../../services/projectService';
import usePagePermissions from '../../../hooks/usePagePermissions';
import { formatDistanceToNow } from '../../../utils/formatters';
import { getErrorMessage } from '../../../utils/apiError';

const NOTE_ICON = 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z';
const AUTOSAVE_MS = 700;

const isLocalId = (id) => String(id).startsWith('local-');
const notePayload = (note) => ({ title: note.title, content: note.content, visibility: note.visibility });

const NotesTab = ({ projectId }) => {
  const { t } = useTranslation('projects');
  const toast = useToast();
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [savingNoteId, setSavingNoteId] = useState(null);
  const [savedAt, setSavedAt] = useState({});     // noteId -> ISO string of the last SUCCESSFUL save
  const [saveError, setSaveError] = useState({}); // noteId -> message of the last failed auto-save
  const [activeNoteId, setActiveNoteId] = useState(null);
  const notesRef = useRef([]);        // latest notes, readable from timer closures
  const debounceRef = useRef({});     // noteId -> { timer, note, projectId }
  const pendingLocalRef = useRef({}); // localId -> latest draft typed while POST /notes is in flight
  const [confirm, ConfirmDialogEl] = useConfirm();
  const { canCreate, canEdit, canDelete } = usePagePermissions('project-notes');

  useEffect(() => { notesRef.current = notes; }, [notes]);

  const fetchNotes = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await projectService.getNotes(projectId);
      setNotes(res.data || []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'notes' }));
    } finally { setLoading(false); }
  }, [projectId]);

  useEffect(() => { fetchNotes(); }, [fetchNotes]);

  // Flush (never drop) pending auto-saves when the tab unmounts or the project
  // switches — each entry carries its own projectId + note snapshot.
  useEffect(() => () => {
    Object.values(debounceRef.current).forEach(({ timer, note, projectId: pid }) => {
      clearTimeout(timer);
      if (!isLocalId(note.id)) projectService.updateNote(pid, note.id, notePayload(note)).catch(() => {});
    });
    debounceRef.current = {};
    pendingLocalRef.current = {};
  }, [projectId]);

  const persistNote = useCallback(async (note) => {
    if (isLocalId(note.id)) {
      // POST /notes hasn't returned yet — park the draft; addNote flushes it against the real id.
      pendingLocalRef.current[note.id] = note;
      return;
    }
    setSavingNoteId(note.id);
    try {
      const res = await projectService.updateNote(projectId, note.id, notePayload(note));
      const stamp = res?.data?.updated_at || new Date().toISOString();
      setSavedAt((s) => ({ ...s, [note.id]: stamp }));
      setSaveError((s) => {
        if (!s[note.id]) return s;
        const next = { ...s };
        delete next[note.id];
        return next;
      });
    } catch (err) {
      const message = getErrorMessage(err, { action: 'save', entity: 'note' });
      setSaveError((s) => ({ ...s, [note.id]: message }));
      toast.error(message);
    } finally {
      setSavingNoteId((cur) => (cur === note.id ? null : cur));
    }
  }, [projectId, toast]);

  const updateNote = (id, patch) => {
    if (!canEdit) return;
    const pending = debounceRef.current[id];
    // Build on the latest pending snapshot (not the rendered row) so rapid
    // keystrokes accumulate instead of overwriting each other.
    const base = pending?.note || notesRef.current.find((n) => n.id === id);
    if (!base) return;
    const next = { ...base, ...patch };
    setNotes((cur) => cur.map((n) => (n.id === id ? { ...n, ...patch } : n)));
    if (pending) clearTimeout(pending.timer);
    debounceRef.current[id] = {
      note: next,
      projectId,
      timer: setTimeout(() => {
        delete debounceRef.current[id];
        persistNote(next);
      }, AUTOSAVE_MS),
    };
  };

  const addNote = async () => {
    const localId = `local-${Date.now()}`;
    const now = new Date().toISOString();
    const draft = {
      id: localId,
      _key: localId, // stable React key so re-keying to the server id doesn't remount (and blur) the card
      title: t('projects:notes.untitledPlaceholder'),
      content: '',
      visibility: 'internal',
      author: { name: 'You' },
      updated_at: now,
      created_at: now,
    };
    setNotes((n) => [draft, ...n]);
    setActiveNoteId(localId);
    try {
      const res = await projectService.createNote(projectId, notePayload(draft));
      const created = res?.data;
      if (!created?.id) throw new Error('The server did not return the new note.');
      const stillListed = notesRef.current.some((x) => x.id === localId);
      if (!stillListed) {
        // Deleted before the create finished — don't leave an orphan on the server.
        projectService.deleteNote(projectId, created.id).catch(() => {});
        return;
      }
      // Re-key the row to the real id but keep whatever the user typed meanwhile;
      // author / timestamps come from the server.
      setNotes((n) => n.map((x) => (x.id === localId
        ? { ...x, id: created.id, author: created.author || x.author, created_at: created.created_at || x.created_at, updated_at: created.updated_at || x.updated_at }
        : x)));
      setActiveNoteId((cur) => (cur === localId ? created.id : cur));
      // Keystrokes typed while the request was in flight are still keyed to the
      // local id — flush them against the real id so nothing is lost.
      const pending = debounceRef.current[localId];
      if (pending) { clearTimeout(pending.timer); delete debounceRef.current[localId]; }
      const typed = pending?.note || pendingLocalRef.current[localId];
      delete pendingLocalRef.current[localId];
      if (typed) persistNote({ ...typed, id: created.id });
    } catch (err) {
      const pending = debounceRef.current[localId];
      if (pending) { clearTimeout(pending.timer); delete debounceRef.current[localId]; }
      delete pendingLocalRef.current[localId];
      setNotes((n) => n.filter((x) => x.id !== localId));
      setActiveNoteId((cur) => (cur === localId ? null : cur));
      toast.error(getErrorMessage(err, { action: 'create', entity: 'note' }));
    }
  };

  const deleteNote = async (note) => {
    const ok = await confirm({
      title: t('projects:notes.deleteNoteTitle'),
      message: t('projects:confirm.deleteTaskMessage', { name: note.title }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    const pending = debounceRef.current[note.id];
    if (pending) { clearTimeout(pending.timer); delete debounceRef.current[note.id]; }
    const index = notesRef.current.findIndex((n) => n.id === note.id);
    setNotes((cur) => cur.filter((n) => n.id !== note.id));
    if (isLocalId(note.id)) return;
    try {
      await projectService.deleteNote(projectId, note.id);
      toast.success(deleted('Note'));
    } catch (err) {
      // Put the note back where it was so nothing silently vanishes.
      setNotes((cur) => {
        const next = cur.filter((n) => n.id !== note.id);
        next.splice(Math.max(0, Math.min(index, next.length)), 0, note);
        return next;
      });
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'note' }));
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-semibold text-slate-800">{t('projects:tabs.notes')} ({notes.length})</h3>
        {canCreate && <Button size="sm" onClick={addNote}>{t('projects:notes.addNote')}</Button>}
      </div>

      {loading ? (
        <LoadingState message={t('projects:loading.notes')} className="py-12" spinnerClassName="h-8 w-8" />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchNotes} />
      ) : notes.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {notes.map((note) => {
            const isActive = activeNoteId === note.id;
            const isSaving = savingNoteId === note.id;
            const failed = saveError[note.id];
            const lastSaved = savedAt[note.id] || note.updated_at;
            return (
              <div
                key={note._key || note.id}
                className={`rounded-lg border bg-white p-4 transition-shadow ${
                  isActive ? 'border-primary-300 shadow-sm' : 'border-slate-200 hover:shadow-sm'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <input
                    value={note.title}
                    readOnly={!canEdit}
                    onChange={(e) => updateNote(note.id, { title: e.target.value })}
                    onFocus={() => setActiveNoteId(note.id)}
                    className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-slate-800 focus:outline-none focus:ring-0 border-0 px-0"
                    placeholder={t('projects:notes.untitledPlaceholder')}
                  />
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <Select
                      id={`note-vis-${note.id}`}
                      options={PROJECT_CONTENT_VISIBILITY_OPTIONS}
                      value={note.visibility || 'internal'}
                      disabled={!canEdit}
                      onChange={(e) => updateNote(note.id, { visibility: e.target.value })}
                      className="w-36"
                    />
                    {canDelete && (
                      <Tooltip title={t('projects:notes.deleteNoteTitle')} description={t('projects:notes.deleteHint')}>
                        <button
                          type="button"
                          onClick={() => deleteNote(note)}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600 md:h-9 md:w-9"
                          aria-label={t('projects:notes.deleteNoteTitle')}
                        >
                          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </Tooltip>
                    )}
                  </div>
                </div>
                <textarea
                  value={note.content || ''}
                  readOnly={!canEdit}
                  onChange={(e) => updateNote(note.id, { content: e.target.value })}
                  onFocus={() => setActiveNoteId(note.id)}
                  rows={isActive ? 8 : 4}
                  className="w-full resize-none bg-transparent border-0 px-0 text-sm text-slate-600 focus:outline-none focus:ring-0 whitespace-pre-wrap"
                  placeholder={canEdit ? 'Start writing — auto-saves as you type.' : ''}
                />
                <div className="flex items-center justify-between gap-2 mt-3 text-xs text-slate-400">
                  <span>{note.author?.name || 'You'}</span>
                  <span>
                    {isSaving ? (
                      <span className="inline-flex items-center gap-1 text-primary-600">
                        <Spinner className="h-3 w-3" />
                        Saving…
                      </span>
                    ) : failed ? (
                      <span className="inline-flex items-center gap-1 text-rose-600" title={failed}>
                        Not saved —
                        <button
                          type="button"
                          onClick={() => persistNote(note)}
                          className="font-medium underline hover:text-rose-700"
                        >
                          Retry
                        </button>
                      </span>
                    ) : lastSaved ? (
                      <span>Edited {formatDistanceToNow(lastSaved)}</span>
                    ) : null}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white">
          <EmptyState
            icon={NOTE_ICON}
            title={t('projects:notes.emptyPeriod')}
            description={t('projects:notes.emptyHint')}
            action={canCreate ? <Button size="sm" onClick={addNote}>{t('projects:notes.addNote')}</Button> : null}
          />
        </div>
      )}

      <ConfirmDialogEl />
    </div>
  );
};

export default NotesTab;
