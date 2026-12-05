import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, Badge, Button, RecordDetailShell, StatRow, RecordMetaCard, LoadingState, ErrorState, PageHeader } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import Tooltip from '../../components/ui/Tooltip';
import { FormModal, fromForm } from './Forms';
import marketingService from '../../services/marketingService';
import { exportRowsToCsv } from '../../utils/exportCsv';
import { formatDateTime } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { FORM_STATUS_BADGE_COLOR } from '../../constants/crmOptions';

const ICONS = {
  overview: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  list: 'M4 6h16M4 12h16M4 18h7',
};



export default function FormDetail() {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const renderVal = (v) => (Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? tc('actions.yes') : tc('actions.no')) : (v ?? ''));
  const formStatusLabel = (v) => t(`enums.formStatus.${v}`, { defaultValue: v });
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [subs, setSubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('overview');
  const [editing, setEditing] = useState(false);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const load = async () => {
    try {
      setLoading(true); setError(null);
      const [f, s] = await Promise.all([marketingService.getForm(id), marketingService.formSubmissions(id)]);
      setForm(f.data);
      setSubs(Array.isArray(s.data) ? s.data : []);
    } catch (err) { setError(getErrorMessage(err, { action: 'load', entity: 'the form' })); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  // Submission table columns: value-collecting fields (those with a machine name).
  const fieldCols = useMemo(
    () => (form?.fields || []).filter((f) => f.name).map((f) => ({ key: f.name, label: f.label || f.name })),
    [form],
  );
  const rows = useMemo(
    () => subs.map((s) => ({ id: s.id, contact_name: s.contact_name, contact_id: s.contact_id, lead_id: s.lead_id, created_at: s.created_at, ...(s.data || {}) })),
    [subs],
  );

  const copyLink = async () => {
    try { await navigator.clipboard.writeText(form.public_url); toast.success(t('toasts.formLinkCopied')); }
    catch { toast.info(t('toasts.linkWithUrl', { url: form.public_url })); }
  };
  const exportCsv = () => {
    const cols = [...fieldCols, { key: 'created_at', label: t('fields.submitted') }];
    const data = rows.map((r) => ({ ...r, created_at: r.created_at ? formatDateTime(r.created_at) : '' }));
    exportRowsToCsv(data, cols, `${form.name}-submissions`);
  };
  const remove = async () => {
    const ok = await confirm({ title: t('confirms.deleteForm.title'), message: t('confirms.deleteForm.message', { name: form.name }), confirmLabel: tc('actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await marketingService.removeForm(id); navigate('/marketing/forms'); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the form' })); }
  };

  if (loading) return <div><PageHeader title={t('formDetail.pageTitle')} /><LoadingState /></div>;
  if (error) return <div><PageHeader title={t('formDetail.pageTitle')} /><ErrorState message={error} onRetry={load} /></div>;
  if (!form) return null;

  const settings = form.settings || {};
  const fieldCount = (form.fields || []).length;
  const subCount = form.submissions_count ?? subs.length;
  const badges = <Badge color={FORM_STATUS_BADGE_COLOR[form.status] || 'gray'}>{formStatusLabel(form.status)}</Badge>;
  const subtitle = <span>{t('forms.fieldsCount', { count: fieldCount })} · {t('forms.submissionsCount', { count: subCount })}</span>;

  const actions = (
    <Tooltip title={t('formDetail.editFormTooltipTitle')} description={t('formDetail.editFormTooltipDescription')}>
      <span className="inline-flex"><Button variant="secondary" size="sm" onClick={() => setEditing(true)}>{t('formDetail.editForm')}</Button></span>
    </Tooltip>
  );
  const menuItems = [
    { label: t('actions.copyLink'), onClick: copyLink },
    { label: t('formDetail.openPublicForm'), onClick: () => window.open(form.public_url, '_blank', 'noopener,noreferrer') },
    { label: tc('actions.delete'), danger: true, onClick: remove },
  ];
  const tabs = [
    { key: 'overview', label: t('formDetail.overviewTab'), icon: ICONS.overview },
    { key: 'submissions', label: t('formDetail.submissionsTab'), icon: ICONS.list, count: subs.length },
  ];
  const stats = [
    { key: 'fields', label: t('fields.fields'), value: fieldCount, icon: ICONS.overview },
    { key: 'subs', label: t('fields.submissions'), value: subCount, icon: ICONS.list, bg: 'bg-emerald-50', iconColor: 'text-emerald-600' },
  ];

  return (
    <>
      <RecordDetailShell
        pageTitle={form.name}
        title={form.name}
        badges={badges}
        subtitle={subtitle}
        onBack={() => navigate('/marketing/forms')}
        backLabel={t('formDetail.backLabel')}
        actions={actions}
        menuItems={menuItems}
        tabs={tabs}
        activeTab={tab}
        onTabChange={setTab}
      >
        {tab === 'submissions' ? (
          <Card className="!p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{t('formDetail.submissionsWithCount', { count: subs.length })}</h3>
              <Tooltip title={t('formDetail.exportCsvTooltipTitle')} description={t('formDetail.exportCsvTooltipDescription')}>
                <span className="inline-flex"><Button variant="secondary" size="sm" onClick={exportCsv} disabled={!subs.length}>{t('formDetail.exportCsv')}</Button></span>
              </Tooltip>
            </div>
            {subs.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">{t('formDetail.noSubmissionsYet')}</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-300">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-start text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      {fieldCols.map((c) => <th key={c.key} className="px-3 py-2">{c.label}</th>)}
                      <th className="px-3 py-2 whitespace-nowrap">{t('fields.submitted')}</th>
                      <th className="px-3 py-2">CRM</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50">
                        {fieldCols.map((c) => <td key={c.key} className="max-w-[260px] truncate px-3 py-2 text-slate-700" title={renderVal(r[c.key])}>{renderVal(r[c.key])}</td>)}
                        <td className="whitespace-nowrap px-3 py-2 text-slate-500">{r.created_at ? formatDateTime(r.created_at) : '—'}</td>
                        <td className="whitespace-nowrap px-3 py-2">
                          {r.contact_id
                            ? <Tooltip title={t('formDetail.viewContactTitle')} description={t('formDetail.viewContactDescription')}><button type="button" onClick={() => navigate(`/contacts/${r.contact_id}`)} className="font-medium text-primary-600 hover:underline">{r.contact_name || t('formDetail.contactFallback')}</button></Tooltip>
                            : r.lead_id
                              ? <Tooltip title={t('formDetail.viewLeadTitle')} description={t('formDetail.viewLeadDescription')}><button type="button" onClick={() => navigate(`/leads/${r.lead_id}`)} className="font-medium text-primary-600 hover:underline">{t('formDetail.leadFallback')}</button></Tooltip>
                              : <span className="text-slate-300">—</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <Card className="!p-4">
                <h3 className="mb-3 text-sm font-semibold text-slate-900">{t('formDetail.overviewHeading')}</h3>
                <StatRow stats={stats} className="grid grid-cols-2 gap-3" />
                {form.description ? <p className="mt-3 whitespace-pre-line text-sm text-slate-600">{form.description}</p> : null}
              </Card>

              <Card className="!p-4">
                <h3 className="mb-2 text-sm font-semibold text-slate-900">{t('formDetail.publicLinkHeading')}</h3>
                <div className="flex items-center gap-2">
                  <a href={form.public_url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-sm text-primary-600 hover:underline">{form.public_url}</a>
                  <Tooltip title={t('formDetail.copyTooltipTitle')} description={t('formDetail.copyTooltipDescription')}>
                    <span className="inline-flex"><Button variant="secondary" size="sm" onClick={copyLink}>{tc('actions.copy')}</Button></span>
                  </Tooltip>
                  <Tooltip title={t('formDetail.openTooltipTitle')} description={t('formDetail.openTooltipDescription')}>
                    <span className="inline-flex"><Button variant="secondary" size="sm" onClick={() => window.open(form.public_url, '_blank', 'noopener,noreferrer')}>{t('shared.open')}</Button></span>
                  </Tooltip>
                </div>
                {form.status !== 'active' ? <p className="mt-2 text-xs text-amber-600">{t('formDetail.inactiveNote')}</p> : null}
              </Card>

              <Card className="!p-4">
                <h3 className="mb-2 text-sm font-semibold text-slate-900">{t('formDetail.fieldsHeading')}</h3>
                <div className="space-y-1.5">
                  {(form.fields || []).map((f, i) => (
                    <div key={i} className="flex items-center justify-between gap-2 border-b border-slate-100 py-1.5 text-sm last:border-0">
                      <span className="text-slate-700">{f.label}{f.required ? <span className="text-red-500"> *</span> : null}</span>
                      <span className="text-xs text-slate-400">{f.type}</span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            <div className="space-y-6">
              <Card className="!p-4">
                <h3 className="mb-2 text-sm font-semibold text-slate-900">{t('formDetail.leadCaptureHeading')}</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex items-center justify-between"><span className="text-slate-500">{t('formDetail.createContact')}</span><Badge color={settings.create_contact ? 'green' : 'gray'}>{settings.create_contact ? t('shared.on') : t('shared.off')}</Badge></div>
                  <div className="flex items-center justify-between"><span className="text-slate-500">{t('formDetail.createLead')}</span><Badge color={settings.create_lead ? 'green' : 'gray'}>{settings.create_lead ? t('shared.on') : t('shared.off')}</Badge></div>
                </div>
                <Tooltip title={t('formDetail.editInBuilderTooltipTitle')} description={t('formDetail.editInBuilderTooltipDescription')}>
                  <button type="button" onClick={() => setEditing(true)} className="mt-3 text-xs font-medium text-primary-600 hover:text-primary-700">{t('formDetail.editInBuilder')}</button>
                </Tooltip>
              </Card>
              <RecordMetaCard createdAt={form.created_at} extraRows={[{ label: t('fields.status'), value: formStatusLabel(form.status) }]} />
            </div>
          </div>
        )}
      </RecordDetailShell>

      {editing && (
        <FormModal
          initial={{ ...fromForm(form), id: form.id }}
          onClose={() => setEditing(false)}
          onSaved={() => { setEditing(false); toast.success(t('toasts.formUpdated')); load(); }}
        />
      )}
      <ConfirmDialogEl />
    </>
  );
}
