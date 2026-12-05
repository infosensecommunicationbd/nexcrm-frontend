import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import partnerService from '../../services/partnerService';
import { getErrorMessage } from '../../utils/apiError';
import { formatDate } from '../../utils/formatters';

/**
 * Super-admin partners list (/super-admin/partners).
 *
 * Applications to the reseller program with everything the admin needs in
 * one row: applicant, company, referral code, referred-org count, and the
 * controls to approve / suspend / reinstate, switch tier (Partner free vs
 * White-Label $149/mo) and override the commission rate. All edits go
 * through PATCH /super-admin/partners/{id}; there are no payouts in v1 and
 * commission figures remain estimates until billing is live.
 */
export default function SuperAdminPartners() {
  const { t } = useTranslation('admin');
  const tp = (key, fallback) => t(`partners.${key}`, fallback);

  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState(null);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [rateDrafts, setRateDrafts] = useState({});
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await partnerService.adminList({
        page,
        search: search || undefined,
        status: statusFilter || undefined,
        tier: tierFilter || undefined,
      });
      const payload = res?.data || {};
      setRows(payload.items || []);
      setPagination(payload.pagination || null);
      setSummary(payload.summary || null);
    } catch (err) {
      setError(getErrorMessage(err, tp('loadError', 'Could not load partners.')));
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, tierFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  const update = async (partner, patch) => {
    setBusyId(partner.id);
    setNotice('');
    setError('');
    try {
      await partnerService.adminUpdate(partner.id, patch);
      setNotice(tp('updated', 'Partner updated.'));
      await load();
    } catch (err) {
      setError(getErrorMessage(err, tp('updateError', 'Could not update the partner.')));
    } finally {
      setBusyId(null);
    }
  };

  const statusBadge = (status) => {
    const styles = {
      approved: 'bg-emerald-50 text-emerald-700',
      pending: 'bg-amber-50 text-amber-700',
      suspended: 'bg-rose-50 text-rose-700',
    };
    return (
      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[status] || 'bg-slate-100 text-slate-600'}`}>
        {tp(`statuses.${status}`, status)}
      </span>
    );
  };

  const selectClass = 'rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-700';

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{tp('title', 'Partners')}</h1>
        <p className="mt-1 text-sm text-slate-500">{tp('subtitle', '')}</p>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {['total', 'pending', 'approved', 'suspended', 'white_label'].map((key) => (
            <div key={key} className="rounded-xl border border-slate-200 bg-white px-4 py-3">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">{tp(`summary.${key}`, key)}</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{summary[key] ?? 0}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder={tp('searchPlaceholder', 'Search…')}
          className="w-72 max-w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className={selectClass}>
          <option value="">{tp('colStatus', 'Status')}</option>
          {['pending', 'approved', 'suspended'].map((s) => (
            <option key={s} value={s}>{tp(`statuses.${s}`, s)}</option>
          ))}
        </select>
        <select value={tierFilter} onChange={(e) => { setTierFilter(e.target.value); setPage(1); }} className={selectClass}>
          <option value="">{tp('colTier', 'Tier')}</option>
          <option value="partner">{tp('tiers.partner', 'Partner')}</option>
          <option value="white_label">{tp('tiers.white_label', 'White-Label')}</option>
        </select>
      </div>

      {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
      {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{notice}</div>}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
              <th className="px-4 py-3 font-medium">{tp('colPartner', 'Partner')}</th>
              <th className="px-4 py-3 font-medium">{tp('colCompany', 'Company')}</th>
              <th className="px-4 py-3 font-medium">{tp('colReferralCode', 'Referral code')}</th>
              <th className="px-4 py-3 font-medium">{tp('colStatus', 'Status')}</th>
              <th className="px-4 py-3 font-medium">{tp('colTier', 'Tier')}</th>
              <th className="px-4 py-3 font-medium">{tp('colRate', 'Rate')}</th>
              <th className="px-4 py-3 font-medium">{tp('colReferred', 'Referred orgs')}</th>
              <th className="px-4 py-3 font-medium">{tp('colApplied', 'Applied')}</th>
              <th className="px-4 py-3 font-medium">{tp('colActions', 'Actions')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((partner) => (
              <tr key={partner.id} className="border-b border-slate-100 align-top last:border-0">
                <td className="px-4 py-3">
                  <p className="font-medium text-slate-800">{partner.user?.name || '—'}</p>
                  <p className="text-xs text-slate-500">{partner.user?.email || ''}</p>
                </td>
                <td className="px-4 py-3">
                  <p className="text-slate-800">{partner.company_name}</p>
                  <p className="text-xs text-slate-500">{partner.contact_email}</p>
                </td>
                <td className="px-4 py-3"><code className="rounded bg-slate-50 px-2 py-1 text-xs">{partner.referral_code}</code></td>
                <td className="px-4 py-3">{statusBadge(partner.status)}</td>
                <td className="px-4 py-3">
                  <select
                    value={partner.tier}
                    disabled={busyId === partner.id}
                    onChange={(e) => update(partner, { tier: e.target.value })}
                    className={selectClass}
                  >
                    <option value="partner">{tp('tiers.partner', 'Partner')}</option>
                    <option value="white_label">{tp('tiers.white_label', 'White-Label')}</option>
                  </select>
                </td>
                <td className="px-4 py-3">
                  <span className="flex items-center gap-1">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.5"
                      defaultValue={partner.commission_rate}
                      onChange={(e) => setRateDrafts((d) => ({ ...d, [partner.id]: e.target.value }))}
                      className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                    />
                    <span className="text-slate-500">%</span>
                    <button
                      type="button"
                      disabled={busyId === partner.id || rateDrafts[partner.id] === undefined}
                      onClick={() => update(partner, { commission_rate: Number(rateDrafts[partner.id]) })}
                      className="rounded-lg bg-slate-100 px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 disabled:opacity-50"
                    >
                      {tp('save', 'Save')}
                    </button>
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-700">{partner.referred_organizations_count ?? 0}</td>
                <td className="px-4 py-3 text-slate-600">{formatDate(partner.created_at)}</td>
                <td className="px-4 py-3">
                  <span className="flex flex-wrap gap-1.5">
                    {partner.status !== 'approved' && (
                      <button
                        type="button"
                        disabled={busyId === partner.id}
                        onClick={() => update(partner, { status: 'approved' })}
                        className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        {tp('approve', 'Approve')}
                      </button>
                    )}
                    {partner.status === 'approved' && (
                      <button
                        type="button"
                        disabled={busyId === partner.id}
                        onClick={() => update(partner, { status: 'suspended' })}
                        className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                      >
                        {tp('suspend', 'Suspend')}
                      </button>
                    )}
                    {partner.status === 'suspended' && (
                      <button
                        type="button"
                        disabled={busyId === partner.id}
                        onClick={() => update(partner, { status: 'approved' })}
                        className="rounded-lg bg-slate-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-700 disabled:opacity-50"
                      >
                        {tp('reinstate', 'Reinstate')}
                      </button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-sm text-slate-500">{tp('empty', 'No partners yet.')}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pagination && pagination.last_page > 1 && (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-50"
          >
            ←
          </button>
          <span className="text-sm text-slate-600">{page} / {pagination.last_page}</span>
          <button
            type="button"
            disabled={page >= pagination.last_page}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:opacity-50"
          >
            →
          </button>
        </div>
      )}
    </div>
  );
}
