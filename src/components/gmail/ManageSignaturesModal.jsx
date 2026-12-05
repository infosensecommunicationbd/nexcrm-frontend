import { useCallback, useEffect, useRef, useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import LoadingState from '../ui/LoadingState';
import Tooltip from '../ui/Tooltip';
import { usePrompt } from '../ui/PromptDialog';
import { useConfirm } from '../ui/ConfirmDialog';
import api from '../../services/api';
import { useTranslation } from 'react-i18next';
import useAuth from '../../hooks/useAuth';

const newSigId = () => `sig_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/* ── Minimal rich-text toolbar (mirrors GmailComposeModal) ──────── */
function ToolbarBtn({ title, onClick, children }) {
  return (
    <Tooltip title={title}>
      <button
        type="button"
        onMouseDown={(e) => { e.preventDefault(); onClick(); }}
        className="flex h-7 w-7 items-center justify-center rounded text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900"
      >
        {children}
      </button>
    </Tooltip>
  );
}

const Icons = {
  Bold:      () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M15.6 10.79c.97-.67 1.65-1.77 1.65-2.79 0-2.26-1.75-4-4-4H7v14h7.04c2.09 0 3.71-1.7 3.71-3.79 0-1.52-.86-2.82-2.15-3.42zM10 6.5h3c.83 0 1.5.67 1.5 1.5S13.83 9.5 13 9.5h-3V6.5zm3.5 9H10V13h3.5c.83 0 1.5.67 1.5 1.5S14.33 15.5 13.5 15.5z"/></svg>,
  Italic:    () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4v3h2.21l-3.42 8H6v3h8v-3h-2.21l3.42-8H18V4z"/></svg>,
  Underline: () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M12 17c3.31 0 6-2.69 6-6V3h-2.5v8c0 1.93-1.57 3.5-3.5 3.5S8.5 12.93 8.5 11V3H6v8c0 3.31 2.69 6 6 6zm-7 2v2h14v-2H5z"/></svg>,
  Link:      () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M13.828 10.172a4 4 0 0 0-5.656 0l-4 4a4 4 0 1 0 5.656 5.656l1.102-1.101m-.758-4.899a4 4 0 0 0 5.656 0l4-4a4 4 0 0 0-5.656-5.656l-1.1 1.1" /></svg>,
  Image:     () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><path d="M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/></svg>,
  Pen:       () => <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931z"/></svg>,
  Sparkle:   () => <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d="M11 3l1.6 4.4L17 9l-4.4 1.6L11 15l-1.6-4.4L5 9l4.4-1.6L11 3z"/><path d="M18 13l.9 2.5L21.5 16l-2.6.9L18 19.5l-.9-2.6L14.5 16l2.6-.5L18 13z"/></svg>,
  Check:     () => <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>,
};

/* A faithful, shrunk-to-fit thumbnail of a signature's HTML. `zoom` scales the
   rendered markup down while still laying it out naturally (no manual height
   math), and the clip box caps very tall signatures. */
function SignaturePreview({ html, zoom = 0.66, maxHeight = 190, className = '' }) {
  const { t } = useTranslation('portal');
  return (
    <div className={`overflow-hidden ${className}`} style={{ maxHeight }}>
      {/* pointer-events-none so the rendered links/buttons inside don't hijack
          clicks on the surrounding card. */}
      {/* eslint-disable-next-line react/no-danger */}
      <div
        className="pointer-events-none select-none"
        style={{ zoom }}
        dangerouslySetInnerHTML={{ __html: html || `<span style="color:#94a3b8">${t('signatures.blankSignature')}</span>` }}
      />
    </div>
  );
}

export default function ManageSignaturesModal({ open, onClose, startInCreate = false }) {
  const { t } = useTranslation('portal');
  const { user, checkAuth } = useAuth();
  const signatures = user?.email_signatures ?? [];
  const defaultId = user?.default_signature_id ?? null;

  const [promptDialog, PromptDialogEl] = usePrompt();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [mode, setMode] = useState('list'); // 'list' | 'gallery' | 'edit'
  const [editingId, setEditingId] = useState(null); // null = creating
  const [name, setName] = useState('');
  const [draftBody, setDraftBody] = useState(''); // seeds the editor for a NEW signature
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const editorRef = useRef(null);

  // Template gallery state
  const [templates, setTemplates] = useState([]);
  const [tplLoading, setTplLoading] = useState(false);
  const [tplError, setTplError] = useState('');
  const [selectedKey, setSelectedKey] = useState(''); // highlighted card
  const [previewKey, setPreviewKey] = useState(null); // full-size preview sub-view

  // Lazily fetch the pre-filled signature templates (logo/photo + the user's
  // real details) once per session.
  const loadTemplates = useCallback(async () => {
    setTplLoading(true);
    setTplError('');
    try {
      const res = await api.get('/settings/signature-templates');
      setTemplates(res.data?.data ?? []);
    } catch (err) {
      setTplError(err?.response?.data?.message || err.message || t('signatures.loadTemplatesFailed'));
    } finally {
      setTplLoading(false);
    }
  }, []);

  // Reset / initialize whenever the modal opens. New users (or "create") start
  // in the gallery so they pick a style first; otherwise show the list.
  useEffect(() => {
    if (!open) return;
    setError('');
    setEditingId(null);
    setName('');
    setDraftBody('');
    setPreviewKey(null);
    setSelectedKey('');
    if (startInCreate || signatures.length === 0) {
      setMode('gallery');
      if (templates.length === 0) loadTemplates();
    } else {
      setMode('list');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Default-select the first style once the gallery has templates.
  useEffect(() => {
    if (mode === 'gallery' && !selectedKey && templates.length > 0) {
      setSelectedKey(templates[0].key);
    }
  }, [mode, templates, selectedKey]);

  // Populate the editor when entering edit mode — from the saved signature when
  // editing, or from the chosen template / blank draft when creating.
  useEffect(() => {
    if (mode !== 'edit' || !editorRef.current) return;
    const sig = editingId ? signatures.find((s) => s.id === editingId) : null;
    editorRef.current.innerHTML = editingId ? (sig?.body ?? '') : draftBody;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, editingId]);

  const exec = useCallback((cmd, value = null) => {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
  }, []);

  const insertLink = useCallback(async () => {
    const url = await promptDialog({
      title: t('signatures.insertLink'),
      label: t('signatures.urlLabel'),
      placeholder: 'https://example.com',
      confirmLabel: t('signatures.insert'),
    });
    if (url) exec('createLink', url);
  }, [exec, promptDialog]);

  const insertImage = useCallback(async () => {
    const url = await promptDialog({
      title: t('signatures.insertImage'),
      label: t('signatures.imageUrlLabel'),
      message: t('signatures.imageUrlMessage'),
      placeholder: 'https://example.com/logo.png',
      confirmLabel: t('signatures.insert'),
    });
    if (url) exec('insertImage', url.trim());
  }, [exec, promptDialog]);

  const persist = useCallback(async (nextSigs, nextDefaultId) => {
    const defaultBody = nextSigs.find((s) => s.id === nextDefaultId)?.body ?? '';
    await api.patch('/settings/ui-preferences', {
      preferences: {
        email_signatures: nextSigs,
        default_signature_id: nextDefaultId,
        email_signature: defaultBody,
      },
    });
    await checkAuth();
  }, [checkAuth]);

  /* ── Navigation ─────────────────────────────────────────────── */
  const openGallery = () => {
    setEditingId(null);
    setName('');
    setDraftBody('');
    setError('');
    setPreviewKey(null);
    setSelectedKey('');
    setMode('gallery');
    if (templates.length === 0) loadTemplates();
  };

  const startFromTemplate = (tpl) => {
    setEditingId(null);
    setName(tpl.name || t('signatures.mySignature'));
    setDraftBody(tpl.body || '');
    setError('');
    setPreviewKey(null);
    setMode('edit');
  };

  const startBlank = () => {
    setEditingId(null);
    setName('');
    setDraftBody('');
    setError('');
    setPreviewKey(null);
    setMode('edit');
  };

  const startEdit = (sig) => {
    setEditingId(sig.id);
    setName(sig.name);
    setDraftBody(sig.body || '');
    setError('');
    setMode('edit');
  };

  const backFromEdit = () => {
    setError('');
    if (editingId) {
      setMode('list');
    } else {
      setMode('gallery');
      if (templates.length === 0) loadTemplates();
    }
  };

  const backFromGallery = () => {
    setError('');
    if (signatures.length > 0) setMode('list');
    else onClose();
  };

  /* ── Mutations ──────────────────────────────────────────────── */
  const handleSave = async () => {
    const trimmedName = name.trim();
    const body = editorRef.current?.innerHTML?.trim() ?? '';
    if (!trimmedName) { setError(t('signatures.nameRequired')); return; }
    if (!body || body === '<br>') { setError(t('signatures.contentRequired')); return; }

    setSaving(true);
    setError('');
    try {
      let nextSigs;
      let nextDefault = defaultId;
      if (editingId) {
        nextSigs = signatures.map((s) => (s.id === editingId ? { ...s, name: trimmedName, body } : s));
      } else {
        const created = { id: newSigId(), name: trimmedName, body };
        nextSigs = [...signatures, created];
        // First signature created auto-becomes default
        if (!defaultId || signatures.length === 0) nextDefault = created.id;
      }
      await persist(nextSigs, nextDefault);
      setMode('list');
      setEditingId(null);
      setName('');
      setDraftBody('');
    } catch (err) {
      setError(err?.response?.data?.message || err.message || t('signatures.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (id) => {
    setSaving(true);
    setError('');
    try {
      await persist(signatures, id);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || t('signatures.defaultFailed'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    const sig = signatures.find((s) => s.id === id);
    const ok = await confirm({
      title: t('signatures.deleteTitle'),
      message: t('signatures.deleteMessage', { name: sig?.name || t('signatures.untitled') }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    setSaving(true);
    setError('');
    try {
      const nextSigs = signatures.filter((s) => s.id !== id);
      let nextDefault = defaultId;
      if (defaultId === id) {
        nextDefault = nextSigs[0]?.id ?? null;
      }
      await persist(nextSigs, nextDefault);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || t('signatures.deleteFailed'));
    } finally {
      setSaving(false);
    }
  };

  const previewTpl = previewKey ? templates.find((t) => t.key === previewKey) : null;
  const inPreview = mode === 'gallery' && !!previewTpl;
  const selectedTpl = templates.find((t) => t.key === selectedKey) || null;

  const title = mode === 'gallery' ? (
    <span className="inline-flex items-center gap-2.5">
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary-600 text-white">
        <Icons.Pen />
      </span>
      {inPreview ? t('signatures.previewStyle') : t('signatures.chooseStyle')}
    </span>
  ) : mode === 'edit'
    ? (editingId ? t('signatures.edit') : t('signatures.new'))
    : t('signatures.manage');

  /* ── Footer (per mode / sub-view) ───────────────────────────── */
  let footer;
  if (mode === 'list') {
    footer = (
      <>
        <button type="button" onClick={onClose} className="text-sm font-medium text-slate-500 hover:text-slate-700">
          Close
        </button>
        <Button onClick={openGallery} disabled={saving}>{t('signatures.newButton')}</Button>
      </>
    );
  } else if (mode === 'gallery' && inPreview) {
    footer = (
      <div className="flex w-full items-center justify-between">
        <Button variant="secondary" onClick={() => setPreviewKey(null)}>{t('signatures.backToStyles')}</Button>
        <Button onClick={() => startFromTemplate(previewTpl)} disabled={saving}>{t('signatures.useThisStyle')}</Button>
      </div>
    );
  } else if (mode === 'gallery') {
    footer = (
      <div className="flex w-full items-center justify-between">
        <Button variant="secondary" onClick={backFromGallery} disabled={saving}>
          {signatures.length > 0 ? t('common:actions.back') : t('common:actions.cancel')}
        </Button>
        <div className="flex items-center gap-3">
          <Button
            variant="secondary"
            onClick={() => selectedTpl && setPreviewKey(selectedTpl.key)}
            disabled={!selectedTpl || saving}
          >
            Preview
          </Button>
          <Button
            onClick={() => selectedTpl && startFromTemplate(selectedTpl)}
            disabled={!selectedTpl || saving}
          >
            Use
          </Button>
        </div>
      </div>
    );
  } else {
    footer = (
      <>
        <Button variant="secondary" onClick={backFromEdit} disabled={saving}>{t('common:actions.back')}</Button>
        <Button onClick={handleSave} disabled={saving}>
          {saving ? t('common:actions.saving') : editingId ? t('common:actions.save') : t('signatures.createSignature')}
        </Button>
      </>
    );
  }

  // "Start Blank" lives in the header (top-right, before the close button)
  // while choosing a style.
  const headerActions = mode === 'gallery' ? (
    <Button size="sm" className="gap-1.5" onClick={startBlank} disabled={saving}>
      <Icons.Sparkle /> {t('signatures.startBlank')}
    </Button>
  ) : null;

  return (
    <Modal isOpen={open} onClose={onClose} title={title} size="2xl" headerActions={headerActions} footer={footer}>
      {error && (
        <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
      )}

      {/* ── List: manage existing signatures ─────────────────────── */}
      {mode === 'list' && (
        signatures.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-4 py-12 text-center">
            <p className="text-sm text-slate-500">No signatures yet.</p>
            <p className="mt-1 text-xs text-slate-400">Click “＋ New Signature” to pick a style and create one.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {signatures.map((sig) => {
              const isDefault = sig.id === defaultId;
              return (
                <div key={sig.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <div className="p-4">
                    <div className="mb-2 flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-slate-800">{sig.name}</span>
                      {isDefault && (
                        <span className="rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-semibold text-primary-600">Default</span>
                      )}
                    </div>
                    <SignaturePreview html={sig.body} className="rounded-lg bg-white p-3 ring-1 ring-slate-100" />
                  </div>
                  <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5">
                    <button
                      type="button"
                      disabled={isDefault || saving}
                      onClick={() => handleSetDefault(sig.id)}
                      className="text-xs font-semibold text-primary-600 hover:text-primary-700 disabled:cursor-default disabled:text-slate-300"
                    >
                      {isDefault ? t('signatures.defaultSignature') : t('signatures.setAsDefault')}
                    </button>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => startEdit(sig)}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800 disabled:opacity-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleDelete(sig.id)}
                        className="text-xs font-semibold text-red-500 hover:text-red-700 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* ── Gallery: Step 1 — choose a starting point ────────────── */}
      {mode === 'gallery' && (
        inPreview ? (
          <div>
            <p className="mb-3 text-sm text-slate-500">
              Full preview of the <span className="font-semibold text-slate-700">{previewTpl.name}</span> style. Use it as-is or tweak it after.
            </p>
            <div className="flex justify-center rounded-2xl border border-slate-200 bg-white p-8">
              <SignaturePreview html={previewTpl.body} zoom={1} maxHeight={9999} />
            </div>
          </div>
        ) : (
          <div>
            <p className="mb-4 text-sm text-slate-500">
              Each style is pre-filled with your name, title, company and logo (or photo). Select one, then Preview or Use it below — you can edit it after.
            </p>
            {tplLoading && (
              <LoadingState message="Loading templates…" className="py-12" spinnerClassName="h-8 w-8" />
            )}
            {tplError && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{tplError}</p>
            )}
            {!tplLoading && !tplError && (
              templates.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 px-4 py-12 text-center">
                  <p className="text-sm text-slate-500">No ready-made templates yet.</p>
                  <p className="mx-auto mt-1 max-w-md text-xs text-slate-400">
                    Add your company logo and complete your profile to auto-generate styled signatures — or use “Start Blank” below.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {templates.map((tpl) => {
                    const selected = tpl.key === selectedKey;
                    return (
                      <div
                        key={tpl.key}
                        role="button"
                        tabIndex={0}
                        aria-pressed={selected}
                        onClick={() => setSelectedKey(tpl.key)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedKey(tpl.key); }
                        }}
                        onDoubleClick={() => startFromTemplate(tpl)}
                        className={`flex cursor-pointer flex-col overflow-hidden rounded-2xl border bg-white text-left transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-200 ${
                          selected
                            ? 'border-primary-500 shadow-sm ring-1 ring-primary-500'
                            : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
                        }`}
                      >
                        <div className="relative p-5">
                          {selected && (
                            <span className="absolute right-4 top-4 inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary-600 text-white shadow">
                              <Icons.Check />
                            </span>
                          )}
                          <SignaturePreview html={tpl.body} zoom={0.75} maxHeight={210} />
                        </div>
                        <div
                          className={`flex items-center justify-between border-t px-5 py-3 ${
                            selected ? 'border-primary-100 bg-primary-50/60' : 'border-slate-100'
                          }`}
                        >
                          <span className="text-sm font-semibold text-slate-800">{tpl.name}</span>
                          {selected && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600">
                              <Icons.Check /> {t('signatures.selected')}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>
        )
      )}

      {/* ── Editor: Step 2 — name + WYSIWYG (also the live preview) ─ */}
      {mode === 'edit' && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={backFromEdit}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 transition-colors hover:text-slate-800"
          >
            ← {editingId ? t('signatures.backToSignatures') : t('signatures.backToTemplates')}
          </button>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">Name</label>
            <input
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
              placeholder={t('signatures.namePlaceholder')}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">Signature</label>
            <div className="mb-2 flex flex-wrap items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5">
              <ToolbarBtn title={t('signatures.bold')}        onClick={() => exec('bold')}>      <Icons.Bold /></ToolbarBtn>
              <ToolbarBtn title={t('signatures.italic')}      onClick={() => exec('italic')}>    <Icons.Italic /></ToolbarBtn>
              <ToolbarBtn title={t('signatures.underline')}   onClick={() => exec('underline')}> <Icons.Underline /></ToolbarBtn>
              <div className="mx-1.5 h-4 w-px bg-slate-200" />
              <ToolbarBtn title={t('signatures.insertLink')}  onClick={insertLink}>             <Icons.Link /></ToolbarBtn>
              <ToolbarBtn title={t('signatures.insertImage')} onClick={insertImage}>            <Icons.Image /></ToolbarBtn>
            </div>
            <div
              ref={editorRef}
              contentEditable
              suppressContentEditableWarning
              className="min-h-40 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100 [&:empty]:before:text-slate-400 [&:empty]:before:content-[attr(data-placeholder)]"
              data-placeholder={t('signatures.bodyPlaceholder')}
              style={{ direction: 'ltr' }}
            />
            <p className="mt-1.5 text-xs text-slate-400">This is exactly how your signature will look in emails.</p>
          </div>
        </div>
      )}
      <PromptDialogEl />
      <ConfirmDialogEl />
    </Modal>
  );
}
