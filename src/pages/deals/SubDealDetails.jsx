import { useCallback, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Badge, LoadingState, EmptyState, ErrorState, DataTable,
  RecordDetailShell, RecordMetaCard, InlineField, FieldRow,
  DetailSection, DetailLayout, DetailFieldGrid, StatRow,
} from '../../components';
import { formatCurrency, formatDate } from '../../utils/formatters';
import { subDealService } from '../../services/dealLifecycleService';
import SummarizeButton from '../../components/ai/SummarizeButton';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import Tooltip from '../../components/ui/Tooltip';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import usePagePermissions from '../../hooks/usePagePermissions';
import {
  PO_STATUS_COLORS, PO_STATUS_LABELS,
  VENDOR_COST_STATUS_COLORS, VENDOR_COST_STATUS_LABELS,
  INVOICE_STATUS_COLORS, INVOICE_STATUS_LABELS,
} from '../../constants/financeColors';
import { PROJECT_STATUS_LABELS, PROJECT_STATUS_BADGE_COLOR } from '../../constants/crmOptions';

const ICONS = {
  overview: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
};

const vendorCostColumns = [
  { key: 'vendor_name', label: i18n.t('crm:fields.vendor'), sortable: false },
  { key: 'cost_amount', label: i18n.t('crm:fields.amount'), sortable: false, render: (v) => formatCurrency(v) },
  { key: 'total_paid', label: i18n.t('crm:fields.paid'), sortable: false, render: (v) => formatCurrency(v) },
  { key: 'status', label: i18n.t('crm:fields.status'), sortable: false, render: (v) => <Badge color={VENDOR_COST_STATUS_COLORS[v]}>{VENDOR_COST_STATUS_LABELS[v] || v}</Badge> },
];
const invoiceColumns = [
  { key: 'invoice_number', label: i18n.t('crm:fields.invoiceHash'), sortable: false },
  { key: 'amount', label: i18n.t('crm:fields.amount'), sortable: false, render: (v) => formatCurrency(v) },
  { key: 'total_paid', label: i18n.t('crm:fields.paid'), sortable: false, render: (v) => formatCurrency(v) },
  { key: 'status', label: i18n.t('crm:fields.status'), sortable: false, render: (v) => <Badge color={INVOICE_STATUS_COLORS[v]}>{INVOICE_STATUS_LABELS[v] || v}</Badge> },
];

// Allowed sub-deal status transitions (mirrors the server-side state machine).
const SUBDEAL_STATUS_TRANSITIONS = {
  draft: ['draft', 'active', 'cancelled'],
  active: ['active', 'in_progress', 'completed', 'cancelled'],
  in_progress: ['in_progress', 'completed', 'cancelled'],
  completed: ['completed'],
  cancelled: ['cancelled'],
  superseded: ['superseded'],
};
const statusOptionsFor = (current) =>
  (SUBDEAL_STATUS_TRANSITIONS[current] || [current]).map((value) => ({ value, label: PO_STATUS_LABELS[value] || value }));

export default function SubDealDetails() {
  const { t } = useTranslation('crm');
  const { id: dealId, subDealId } = useParams();
  const navigate = useNavigate();
  const { canEdit, canDelete } = usePagePermissions();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();
  const [subDeal, setSubDeal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchSubDeal = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const response = await subDealService.getById(dealId, subDealId);
      setSubDeal(response.data);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err, { action: 'load', entity: 'the sub-deal' }));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [dealId, subDealId]);

  useEffect(() => { fetchSubDeal(); }, [fetchSubDeal]);

  const saveField = async (field, value) => {
    const cleaned = value === '' ? null : value;
    // Status and PO Amount back NOT NULL columns — refuse to clear them (the
    // shared InlineField offers a "—" clear row that would otherwise send null).
    if ((field === 'status' || field === 'po_amount') && cleaned === null) {
      toast.error(field === 'status' ? t('crm:subdeal.statusRequired') : t('crm:subdeal.poAmountRequired'));
      return;
    }
    // Terminal status transitions are one-way (see SUBDEAL_STATUS_TRANSITIONS) —
    // confirm before committing. A cancelled confirm leaves the original value.
    if (field === 'status' && (cleaned === 'cancelled' || cleaned === 'completed')) {
      const ok = await confirm(
        cleaned === 'cancelled'
          ? {
              title: t('crm:subdeal.cancelPoTitle'),
              message: t('crm:subdeal.cancelPoMessage', { number: subDeal.po_number }),
              confirmLabel: t('crm:subdeal.cancelPoConfirm'),
              cancelLabel: t('crm:subdeal.keep'),
              variant: 'danger',
              requireText: false,
            }
          : {
              title: t('crm:subdeal.completePoTitle'),
              message: t('crm:subdeal.completePoMessage', { number: subDeal.po_number }),
              confirmLabel: t('crm:subdeal.completePoConfirm'),
              variant: 'info',
            }
      );
      if (!ok) return;
    }
    try {
      await subDealService.update(dealId, subDealId, { [field]: cleaned });
      await fetchSubDeal({ silent: true });
      toast.success(t('crm:shared.saved'));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'the sub-deal' }));
      throw err;
    }
  };

  const handleDelete = async () => {
    const ok = await confirm({ title: t('crm:sections.deleteClientPoTitle'), message: t('crm:subdeal.deletePoConfirmMessage', { number: subDeal.po_number }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await subDealService.delete(dealId, subDealId); navigate(`/deals/${dealId}`); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'sub-deal' })); }
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchSubDeal} />;
  if (!subDeal) return <EmptyState title={t('crm:subdeal.notFound')} />;

  // A superseded PO is read-only server-side (edits/deletes 422). Also honor the
  // org's edit/delete permission so a view-only user can't mutate the PO.
  const isSuperseded = subDeal.status === 'superseded';
  const canEditFields = canEdit && !isSuperseded;
  const menuItems = canDelete && !isSuperseded
    ? [{ label: t('crm:subdeal.deletePoMenu'), danger: true, onClick: handleDelete }]
    : [];

  const badges = <Badge color={PO_STATUS_COLORS[subDeal.status]}>{PO_STATUS_LABELS[subDeal.status] || subDeal.status}</Badge>;
  const subtitle = (
    <span>
      {formatCurrency(subDeal.po_amount)} · v{subDeal.revision_number}
      {subDeal.company ? ` · ${subDeal.company.name}` : ''}
    </span>
  );

  const vendorTotal = (subDeal.vendor_cost_records || []).reduce((s, r) => s + Number(r.cost_amount || 0), 0);
  const invoiceTotal = (subDeal.invoices || []).reduce((s, r) => s + Number(r.amount || 0), 0);
  const projectCount = (subDeal.projects || []).length;

  const stats = [
    { key: 'amount', label: t('crm:fields.poAmount'), value: formatCurrency(subDeal.po_amount), icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
    { key: 'projects', label: t('crm:fields.projects'), value: projectCount, icon: 'M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z' },
    { key: 'vendor', label: t('crm:sections.vendorCostLabel'), value: formatCurrency(vendorTotal), icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    { key: 'invoices', label: t('crm:fields.invoiced'), value: formatCurrency(invoiceTotal), icon: 'M9 14h6m-6-4h6m2 9l-3-2-3 2-3-2-3 2V5a2 2 0 012-2h10a2 2 0 012 2v14z' },
  ];

  return (
    <>
      <RecordDetailShell
        pageTitle={t('crm:subdeal.clientPoTitle', { number: subDeal.po_number })}
        title={t('crm:subdeal.clientPoTitle', { number: subDeal.po_number })}
        badges={badges}
        subtitle={subtitle}
        onBack={() => navigate(`/deals/${dealId}`)}
        backLabel={t('crm:subdeal.backToDealLabel')}
        actions={<SummarizeButton entity="subdeal" id={subDealId} />}
        menuItems={menuItems}
        tabs={[{ key: 'overview', label: t('crm:fields.overview'), icon: ICONS.overview }]}
        activeTab="overview"
        onTabChange={() => {}}
      >
        <div className="mb-3">
          <StatRow stats={stats} className="grid grid-cols-2 gap-2 sm:grid-cols-4" />
        </div>

        <DetailLayout
          main={(
            <>
              <DetailSection title={t('crm:subdeal.poDetails')}>
                {isSuperseded && (
                  <p className="mb-2.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-700">
                    {t('crm:subdeal.supersededNote')}
                  </p>
                )}
                <DetailFieldGrid>
                  {canEditFields ? (
                    <>
                      <InlineField label={t('crm:fields.poNumber')} value={subDeal.po_number} onSave={(v) => saveField('po_number', v)} />
                      <InlineField label={t('crm:fields.poAmount')} value={subDeal.po_amount} type="number" display={() => formatCurrency(subDeal.po_amount)} onSave={(v) => saveField('po_amount', v)} />
                      <InlineField label={t('crm:fields.poDate')} value={subDeal.po_date ? String(subDeal.po_date).slice(0, 10) : ''} type="date" onSave={(v) => saveField('po_date', v)} />
                      <InlineField label={t('crm:fields.status')} value={subDeal.status} options={statusOptionsFor(subDeal.status)} display={() => <Badge color={PO_STATUS_COLORS[subDeal.status]}>{PO_STATUS_LABELS[subDeal.status] || subDeal.status}</Badge>} onSave={(v) => saveField('status', v)} />
                    </>
                  ) : (
                    <>
                      <FieldRow label={t('crm:fields.poNumber')} value={subDeal.po_number} />
                      <FieldRow label={t('crm:fields.poAmount')} value={formatCurrency(subDeal.po_amount)} />
                      <FieldRow label={t('crm:fields.poDate')} value={subDeal.po_date ? formatDate(subDeal.po_date) : '—'} />
                      <FieldRow label={t('crm:fields.status')} value={<Badge color={PO_STATUS_COLORS[subDeal.status]}>{PO_STATUS_LABELS[subDeal.status] || subDeal.status}</Badge>} />
                    </>
                  )}
                  <FieldRow label={t('crm:fields.revision')} value={`v${subDeal.revision_number}`} />
                  {subDeal.company && (
                    <FieldRow label={t('crm:fields.company')} value={<Tooltip title={t('crm:subdeal.viewCompany')} description={t('crm:subdeal.viewCompanyDesc')}><button type="button" className="text-sm font-medium text-primary-600 hover:underline" onClick={() => navigate(`/companies/${subDeal.company.id}`)}>{subDeal.company.name}</button></Tooltip>} />
                  )}
                  {subDeal.contact && (
                    <FieldRow label={t('crm:fields.contact')} value={<Tooltip title={t('crm:subdeal.viewContact')} description={t('crm:subdeal.viewContactDesc')}><button type="button" className="text-sm font-medium text-primary-600 hover:underline" onClick={() => navigate(`/contacts/${subDeal.contact.id}`)}>{subDeal.contact.full_name}</button></Tooltip>} />
                  )}
                </DetailFieldGrid>
                <div className="mt-2.5 border-t border-slate-100 pt-2.5">
                  {canEditFields ? (
                    <InlineField label={t('crm:fields.notes')} value={subDeal.notes} type="textarea" onSave={(v) => saveField('notes', v)} />
                  ) : (
                    <FieldRow label={t('crm:fields.notes')} value={subDeal.notes || '—'} />
                  )}
                </div>
              </DetailSection>

              <DetailSection title={t('crm:sections.linkedProjects')}>
                {(!subDeal.projects || subDeal.projects.length === 0) ? (
                  <EmptyState title={t('crm:sections.noLinkedProjects')} description={t('crm:subdeal.noProjectsLinkedDesc')} />
                ) : (
                  <div className="space-y-1.5">
                    {subDeal.projects.map((p) => (
                      <div key={p.id} className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                        <Tooltip title={t('crm:subdeal.viewProject')} description={t('crm:subdeal.viewProjectDesc')}>
                          <button type="button" className="truncate text-sm font-medium text-primary-600 hover:underline" onClick={() => navigate(`/projects/${p.id}`)}>{p.name}</button>
                        </Tooltip>
                        <Badge color={PROJECT_STATUS_BADGE_COLOR[p.status] || 'gray'}>{PROJECT_STATUS_LABELS[p.status] || p.status}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </DetailSection>

              <DetailSection title={t('crm:sections.vendorCostRecords')} noPad>
                <div className="overflow-hidden">
                  <DataTable columns={vendorCostColumns} data={subDeal.vendor_cost_records || []} emptyMessage={t('crm:subdeal.noVendorCostRecords')} hideToolbar />
                </div>
              </DetailSection>

              <DetailSection title={t('crm:sections.invoices')} noPad>
                <div className="overflow-hidden">
                  <DataTable columns={invoiceColumns} data={subDeal.invoices || []} emptyMessage={t('crm:subdeal.noInvoicesLinked')} hideToolbar />
                </div>
              </DetailSection>
            </>
          )}
          sidebar={(
            <>
              <RecordMetaCard
                createdAt={subDeal.created_at}
                updatedAt={subDeal.updated_at}
                extraRows={[{ label: t('crm:fields.status'), value: <Badge color={PO_STATUS_COLORS[subDeal.status]}>{PO_STATUS_LABELS[subDeal.status] || subDeal.status}</Badge> }]}
              />
              {subDeal.replaced_revisions && subDeal.replaced_revisions.length > 0 && (
                <DetailSection title={t('crm:subdeal.previousRevisions')} description={t('crm:subdeal.previousRevisionsDesc')}>
                  <div className="space-y-1.5">
                    {subDeal.replaced_revisions.map((rev) => (
                      <div key={rev.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5 text-xs">
                        <span className="text-slate-400 line-through">{rev.po_number}</span>
                        <span className="text-slate-500">v{rev.revision_number}</span>
                        <span className="text-slate-400">{formatCurrency(rev.po_amount)}</span>
                        <Badge color="gray">{t('crm:subdeal.supersededBadge')}</Badge>
                      </div>
                    ))}
                  </div>
                </DetailSection>
              )}
            </>
          )}
        />
      </RecordDetailShell>
      <ConfirmDialogEl />
    </>
  );
}
