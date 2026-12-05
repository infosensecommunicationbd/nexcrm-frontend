import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, Button, Spinner } from '../../components';
import apiAccessService from '../../services/apiAccessService';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import usePlanAccess from '../../hooks/usePlanAccess';
import { getErrorMessage } from '../../utils/apiError';

function LockIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="4" y="11" width="16" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 1 1 8 0v3" />
    </svg>
  );
}

const EVENT_LABEL_KEYS = {
  'contact.created': 'events.contactCreated',
  'deal.created': 'events.dealCreated',
  'deal.stage_changed': 'events.dealStageChanged',
  'deal.won': 'events.dealWon',
};

const ALL_EVENTS = Object.keys(EVENT_LABEL_KEYS);

function formatDate(value, neverLabel) {
  if (!value) return neverLabel;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? neverLabel : d.toLocaleString();
}

/** Amber "shown once" box with a copy button — used for the new API token
 *  and for a webhook's signing secret. */
function OnceBox({ title, body, value, onDone }) {
  const { t } = useTranslation('apiAccess');
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard unavailable */ }
  };
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-700/60 dark:bg-amber-900/20">
      <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">{title}</p>
      <p className="mt-0.5 text-xs text-amber-800/80 dark:text-amber-200/70">{body}</p>
      <div className="mt-2 flex items-center gap-2">
        <code className="flex-1 min-w-0 break-all rounded-md bg-white/80 px-2.5 py-1.5 font-mono text-xs text-slate-800 ring-1 ring-amber-200 dark:bg-slate-900/60 dark:text-amber-100">
          {value}
        </code>
        <Button type="button" size="sm" variant="secondary" className="shrink-0" onClick={copy}>
          {copied ? t('common:actions.copied') : t('common:actions.copy')}
        </Button>
        <Button type="button" size="sm" className="shrink-0" onClick={onDone}>
          {t('tokens.done')}
        </Button>
      </div>
    </div>
  );
}

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100';

/**
 * API tokens & outgoing webhooks — Settings → Integrations.
 *
 * Rendered only for organization admins (and super-admins); the backend
 * enforces the same role rule plus the `api` plan module (Professional /
 * Enterprise, trials full access). When the plan doesn't include it, a
 * locked card explains the upgrade instead of the controls.
 */
export default function ApiAccessPanel() {
  const { t } = useTranslation('apiAccess');
  const toast = useToast();
  const confirm = useConfirm();
  const { allows, gated, isOrgAdmin, roleSlug } = usePlanAccess();

  const [tokens, setTokens] = useState([]);
  const [endpoints, setEndpoints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tokenName, setTokenName] = useState('');
  const [creatingToken, setCreatingToken] = useState(false);
  const [newToken, setNewToken] = useState(null);

  const emptyForm = { url: '', description: '', events: ['contact.created'] };
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [savingEndpoint, setSavingEndpoint] = useState(false);
  const [newSecret, setNewSecret] = useState(null); // { endpointId, secret }
  const [deliveriesFor, setDeliveriesFor] = useState(null);
  const [deliveries, setDeliveries] = useState([]);
  const [deliveriesLoading, setDeliveriesLoading] = useState(false);

  const planAllows = allows('api');
  const visible = isOrgAdmin || roleSlug === 'super-admin';

  const backendOrigin = import.meta.env.VITE_API_URL || window.location.origin;
  const baseUrl = `${backendOrigin.replace(/\/$/, '')}/api/integration`;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [tokRes, hookRes] = await Promise.all([
        apiAccessService.listTokens(),
        apiAccessService.listWebhooks(),
      ]);
      setTokens(tokRes.data?.data?.items ?? []);
      setEndpoints(hookRes.data?.data?.items ?? []);
    } catch (err) {
      toast.error(getErrorMessage(err, t('loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [t, toast]);

  useEffect(() => {
    if (visible && planAllows) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, planAllows]);

  if (!visible) return null;

  if (!planAllows) {
    return (
      <Card>
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500 dark:bg-slate-700/60">
            <LockIcon className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t('title')}</h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('locked.body')}</p>
          </div>
        </div>
      </Card>
    );
  }

  // ---------- tokens ----------

  const createToken = async () => {
    if (!tokenName.trim() || creatingToken) return;
    setCreatingToken(true);
    try {
      const res = await apiAccessService.createToken({ name: tokenName.trim() });
      setNewToken(res.data?.data?.token ?? null);
      setTokenName('');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, t('tokens.createFailed')));
    } finally {
      setCreatingToken(false);
    }
  };

  const revokeToken = async (token) => {
    const ok = await confirm({
      title: t('tokens.revokeTitle'),
      message: t('tokens.revokeMessage'),
      confirmLabel: t('tokens.revoke'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      await apiAccessService.revokeToken(token.id);
      toast.success(t('tokens.revoked'));
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, t('tokens.revokeFailed')));
    }
  };

  // ---------- webhooks ----------

  const toggleEvent = (event) => {
    setForm((f) => ({
      ...f,
      events: f.events.includes(event) ? f.events.filter((e) => e !== event) : [...f.events, event],
    }));
  };

  const saveEndpoint = async () => {
    if (savingEndpoint) return;
    setSavingEndpoint(true);
    try {
      const payload = {
        url: form.url.trim(),
        description: form.description.trim() || null,
        events: form.events,
      };
      if (editingId) {
        await apiAccessService.updateWebhook(editingId, payload);
        toast.success(t('webhooks.saved'));
      } else {
        const res = await apiAccessService.createWebhook(payload);
        const data = res.data?.data;
        if (data?.secret) setNewSecret({ endpointId: data.id, secret: data.secret });
        toast.success(t('webhooks.saved'));
      }
      setForm(emptyForm);
      setEditingId(null);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, t('webhooks.saveFailed')));
    } finally {
      setSavingEndpoint(false);
    }
  };

  const toggleActive = async (endpoint) => {
    try {
      await apiAccessService.updateWebhook(endpoint.id, { is_active: !endpoint.is_active });
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, t('webhooks.saveFailed')));
    }
  };

  const deleteEndpoint = async (endpoint) => {
    const ok = await confirm({
      title: t('webhooks.deleteTitle'),
      message: t('webhooks.deleteMessage'),
      confirmLabel: t('webhooks.delete'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      await apiAccessService.deleteWebhook(endpoint.id);
      toast.success(t('webhooks.deleted'));
      if (deliveriesFor === endpoint.id) setDeliveriesFor(null);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, t('webhooks.saveFailed')));
    }
  };

  const showDeliveries = async (endpoint) => {
    if (deliveriesFor === endpoint.id) {
      setDeliveriesFor(null);
      return;
    }
    setDeliveriesFor(endpoint.id);
    setDeliveriesLoading(true);
    try {
      const res = await apiAccessService.listDeliveries(endpoint.id, { per_page: 20 });
      setDeliveries(res.data?.data?.items ?? []);
    } catch (err) {
      toast.error(getErrorMessage(err, t('webhooks.deliveriesLoadFailed')));
      setDeliveries([]);
    } finally {
      setDeliveriesLoading(false);
    }
  };

  return (
    <>
      {/* API tokens */}
      <Card>
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t('tokens.title')}</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('tokens.description')}</p>

        <div className="mt-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{t('tokens.baseUrlLabel')}</p>
          <code className="mt-1 block truncate rounded-md bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700">
            {baseUrl}
          </code>
        </div>

        {newToken && (
          <div className="mt-4">
            <OnceBox
              title={t('tokens.onceTitle')}
              body={t('tokens.onceBody')}
              value={newToken}
              onDone={() => setNewToken(null)}
            />
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-end gap-2">
          <div className="min-w-52 flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">{t('tokens.nameLabel')}</label>
            <input
              className={inputCls}
              value={tokenName}
              onChange={(e) => setTokenName(e.target.value)}
              placeholder={t('tokens.namePlaceholder')}
              maxLength={100}
            />
          </div>
          <Button type="button" onClick={createToken} disabled={creatingToken || !tokenName.trim()}>
            {creatingToken ? t('tokens.creating') : t('tokens.create')}
          </Button>
        </div>

        <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-700/60">
          {loading ? (
            <div className="flex justify-center py-4"><Spinner /></div>
          ) : tokens.length === 0 ? (
            <p className="py-3 text-sm text-slate-400">{t('tokens.empty')}</p>
          ) : (
            tokens.map((token) => (
              <div key={token.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{token.name}</p>
                  <p className="text-xs text-slate-400">
                    {t('tokens.created')}: {formatDate(token.created_at, '—')}
                    {' · '}
                    {t('tokens.lastUsed')}: {formatDate(token.last_used_at, t('tokens.neverUsed'))}
                  </p>
                </div>
                <Button type="button" size="sm" variant="danger" onClick={() => revokeToken(token)}>
                  {t('tokens.revoke')}
                </Button>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* Webhooks */}
      <Card>
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">{t('webhooks.title')}</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('webhooks.description')}</p>

        <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-700/60">
          {loading ? (
            <div className="flex justify-center py-4"><Spinner /></div>
          ) : endpoints.length === 0 ? (
            <p className="py-3 text-sm text-slate-400">{t('webhooks.empty')}</p>
          ) : (
            endpoints.map((endpoint) => (
              <div key={endpoint.id} className="py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono text-sm text-slate-800 dark:text-slate-100">{endpoint.url}</p>
                    {endpoint.description && (
                      <p className="truncate text-xs text-slate-400">{endpoint.description}</p>
                    )}
                    <div className="mt-1 flex flex-wrap gap-1">
                      {(endpoint.events ?? []).map((event) => (
                        <span key={event} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-700/60 dark:text-slate-300">
                          {t(EVENT_LABEL_KEYS[event] ?? event)}
                        </span>
                      ))}
                    </div>
                    {endpoint.last_delivery && (
                      <p className="mt-1 text-xs text-slate-400">
                        {t('webhooks.lastDelivery')}: {formatDate(endpoint.last_delivery.created_at, '—')}
                        {' · '}
                        {endpoint.last_delivery.successful ? t('webhooks.statusOk') : t('webhooks.statusFailed')}
                        {endpoint.last_delivery.status_code ? ` (${endpoint.last_delivery.status_code})` : ''}
                      </p>
                    )}
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${endpoint.is_active ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-slate-100 text-slate-500 dark:bg-slate-700/60 dark:text-slate-300'}`}>
                    {endpoint.is_active ? t('webhooks.active') : t('webhooks.paused')}
                  </span>
                  <Button type="button" size="sm" variant="secondary" onClick={() => toggleActive(endpoint)}>
                    {endpoint.is_active ? t('webhooks.pause') : t('webhooks.resume')}
                  </Button>
                  <Button type="button" size="sm" variant="secondary" onClick={() => { setEditingId(endpoint.id); setForm({ url: endpoint.url, description: endpoint.description ?? '', events: endpoint.events ?? [] }); }}>
                    {t('webhooks.edit')}
                  </Button>
                  <Button type="button" size="sm" variant="secondary" onClick={() => showDeliveries(endpoint)}>
                    {deliveriesFor === endpoint.id ? t('webhooks.hideDeliveries') : t('webhooks.deliveries')}
                  </Button>
                  <Button type="button" size="sm" variant="danger" onClick={() => deleteEndpoint(endpoint)}>
                    {t('webhooks.delete')}
                  </Button>
                </div>

                {newSecret?.endpointId === endpoint.id && (
                  <div className="mt-3">
                    <OnceBox
                      title={t('webhooks.secretTitle')}
                      body={t('webhooks.secretBody')}
                      value={newSecret.secret}
                      onDone={() => setNewSecret(null)}
                    />
                  </div>
                )}

                {deliveriesFor === endpoint.id && (
                  <div className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-900/50">
                    {deliveriesLoading ? (
                      <div className="flex justify-center py-3"><Spinner /></div>
                    ) : deliveries.length === 0 ? (
                      <p className="text-sm text-slate-400">{t('webhooks.noDeliveries')}</p>
                    ) : (
                      <ul className="divide-y divide-slate-200/70 dark:divide-slate-700/50">
                        {deliveries.map((d) => (
                          <li key={d.id} className="flex flex-wrap items-center gap-2 py-2 text-xs">
                            <span className={`h-2 w-2 shrink-0 rounded-full ${d.successful ? 'bg-emerald-500' : 'bg-red-500'}`} />
                            <span className="font-medium text-slate-700 dark:text-slate-200">{t(EVENT_LABEL_KEYS[d.event] ?? d.event)}</span>
                            <span className="text-slate-400">{formatDate(d.created_at, '—')}</span>
                            <span className="text-slate-400">
                              {d.successful ? t('webhooks.statusOk') : t('webhooks.statusFailed')}
                              {d.status_code ? ` · HTTP ${d.status_code}` : ''}
                              {` · ${d.attempts} ${t('webhooks.attempts')}`}
                            </span>
                            {d.error && <span className="w-full truncate text-red-500" title={d.error}>{d.error}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Add / edit form */}
        <div className="mt-5 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
          <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            {editingId ? t('webhooks.editTitle') : t('webhooks.addTitle')}
          </h4>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">{t('webhooks.urlLabel')}</label>
              <input
                className={inputCls}
                value={form.url}
                onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
                placeholder={t('webhooks.urlPlaceholder')}
                maxLength={500}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">{t('webhooks.descriptionLabel')}</label>
              <input
                className={inputCls}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                placeholder={t('webhooks.descriptionPlaceholder')}
                maxLength={150}
              />
            </div>
          </div>
          <p className="mt-3 text-xs font-medium text-slate-500 dark:text-slate-400">{t('webhooks.eventsLabel')}</p>
          <div className="mt-1.5 flex flex-wrap gap-3">
            {ALL_EVENTS.map((event) => (
              <label key={event} className="flex cursor-pointer items-center gap-1.5 text-sm text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                  checked={form.events.includes(event)}
                  onChange={() => toggleEvent(event)}
                />
                {t(EVENT_LABEL_KEYS[event])}
              </label>
            ))}
          </div>
          <div className="mt-4 flex gap-2">
            <Button type="button" onClick={saveEndpoint} disabled={savingEndpoint || !form.url.trim() || form.events.length === 0}>
              {editingId ? t('webhooks.save') : t('webhooks.add')}
            </Button>
            {editingId && (
              <Button type="button" variant="secondary" onClick={() => { setEditingId(null); setForm(emptyForm); }}>
                {t('webhooks.cancel')}
              </Button>
            )}
          </div>
        </div>
      </Card>
    </>
  );
}
