import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../ui/Modal';
import savedViewService from '../../services/savedViewService';

const VISIBILITY_PRIVATE = 'private';
const VISIBILITY_ORG = 'organization';
const VISIBILITY_SPECIFIC = 'specific';

function initials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || '?';
}

/**
 * ManageSharingModal — let a saved view's owner choose who can see it.
 *
 * Sharing keeps the view a single record owned by the creator, so recipients
 * always see the owner's exact current settings (filters, sort, view type).
 *
 * Props:
 *  - isOpen, onClose
 *  - view: { id, name, visibility, sharedUserIds }
 *  - onSave(payload) => Promise  // { visibility, shared_user_ids }; resolves on success
 */
export default function ManageSharingModal({ isOpen, onClose, view, onSave }) {
  const { t } = useTranslation('records');
  const [visibility, setVisibility] = useState(VISIBILITY_PRIVATE);
  const [selectedIds, setSelectedIds] = useState([]);
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  // Seed the controls from the view each time the modal opens.
  useEffect(() => {
    if (!isOpen || !view) return;
    setVisibility(view.visibility || VISIBILITY_PRIVATE);
    setSelectedIds(Array.isArray(view.sharedUserIds) ? view.sharedUserIds.map(Number) : []);
    setSearch('');
    setError(null);
  }, [isOpen, view]);

  // Load shareable teammates once when the modal opens.
  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    setLoadingUsers(true);
    (async () => {
      try {
        const res = await savedViewService.shareableUsers();
        if (!cancelled) setUsers(res.data || []);
      } catch (err) {
        if (!cancelled) setError(err.message || t('sharing.failedLoad'));
      } finally {
        if (!cancelled) setLoadingUsers(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
    );
  }, [users, search]);

  const toggleUser = (id) => {
    const numeric = Number(id);
    setSelectedIds((current) =>
      current.includes(numeric)
        ? current.filter((value) => value !== numeric)
        : [...current, numeric]
    );
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave?.({
        visibility,
        shared_user_ids: visibility === VISIBILITY_SPECIFIC ? selectedIds : [],
      });
      onClose?.();
    } catch (err) {
      setError(err?.message || t('sharing.failedUpdate'));
    } finally {
      setSaving(false);
    }
  };

  const options = [
    {
      id: VISIBILITY_PRIVATE,
      title: t('sharing.private'),
      desc: t('sharing.privateDesc'),
    },
    {
      id: VISIBILITY_ORG,
      title: t('sharing.everyone'),
      desc: t('sharing.everyoneDesc'),
    },
    {
      id: VISIBILITY_SPECIFIC,
      title: t('sharing.specificPeople'),
      desc: t('sharing.specificPeopleDesc'),
    },
  ];

  const footer = (
    <>
      <button
        type="button"
        onClick={onClose}
        className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50"
      >
        {t('common:actions.cancel')}
      </button>
      <button
        type="button"
        onClick={handleSave}
        disabled={saving}
        className="rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {saving ? t('common:actions.saving') : t('sharing.saveSharing')}
      </button>
    </>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={view ? t('sharing.shareNamed', { name: view.name }) : t('sharing.shareView')}
      size="md"
      footer={footer}
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-500">
          {t('sharing.syncDesc')}
        </p>

        <div className="space-y-2">
          {options.map((option) => {
            const active = visibility === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setVisibility(option.id)}
                className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-start transition-colors ${
                  active
                    ? 'border-primary-300 bg-primary-50'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                    active ? 'border-primary-600' : 'border-slate-300'
                  }`}
                >
                  {active ? <span className="h-2 w-2 rounded-full bg-primary-600" /> : null}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-slate-800">{option.title}</span>
                  <span className="block text-xs text-slate-500">{option.desc}</span>
                </span>
              </button>
            );
          })}
        </div>

        {visibility === VISIBILITY_SPECIFIC ? (
          <div className="rounded-xl border border-slate-200">
            <div className="border-b border-slate-100 p-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('sharing.searchTeammates')}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 placeholder-slate-400 outline-none focus:border-primary-300 focus:ring-2 focus:ring-primary-100"
              />
            </div>
            <div className="max-h-56 overflow-y-auto py-1">
              {loadingUsers ? (
                <p className="px-4 py-3 text-sm text-slate-400">{t('sharing.loadingTeammates')}</p>
              ) : filteredUsers.length === 0 ? (
                <p className="px-4 py-3 text-sm text-slate-400">
                  {users.length === 0 ? t('sharing.noTeammates') : t('sharing.noMatchingTeammates')}
                </p>
              ) : (
                filteredUsers.map((user) => {
                  const checked = selectedIds.includes(Number(user.id));
                  return (
                    <label
                      key={user.id}
                      className="flex cursor-pointer items-center gap-3 px-3 py-2 transition-colors hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleUser(user.id)}
                        className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-200"
                      />
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700">
                        {initials(user.name)}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-slate-700">{user.name}</span>
                        <span className="block truncate text-xs text-slate-400">
                          {user.role ? `${user.role} · ` : ''}{user.email}
                        </span>
                      </span>
                    </label>
                  );
                })
              )}
            </div>
            {selectedIds.length > 0 ? (
              <div className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
                {t('sharing.sharingWith', { count: selectedIds.length })}
              </div>
            ) : null}
          </div>
        ) : null}

        {error ? <p className="text-sm font-medium text-red-600">{error}</p> : null}
      </div>
    </Modal>
  );
}
