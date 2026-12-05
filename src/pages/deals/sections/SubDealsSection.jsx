import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Badge, Modal, Input, Select, EmptyState } from '../../../components';
import { formatDate, formatCurrency, todayInput } from '../../../utils/formatters';
import { subDealService } from '../../../services/dealLifecycleService';
import usePagePermissions from '../../../hooks/usePagePermissions';
import SpreadsheetImport from '../../../components/imports/SpreadsheetImport';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import Tooltip from '../../../components/ui/Tooltip';
import { getErrorMessage } from '../../../utils/apiError';
import { PO_STATUS_COLORS, PO_STATUS_LABELS } from '../../../constants/financeColors';

// Allowed sub-deal status transitions (mirrors the server-side state machine).
// 'completed' must not be reachable directly from 'draft', and 'superseded' is
// terminal (set only via the revise/supersede flow), so neither is offered as a
// free edit. On create (no current status) only the entry states are offered.
const SUBDEAL_STATUS_TRANSITIONS = {
  draft: ['draft', 'active', 'cancelled'],
  active: ['active', 'in_progress', 'completed', 'cancelled'],
  in_progress: ['in_progress', 'completed', 'cancelled'],
  completed: ['completed'],
  cancelled: ['cancelled'],
  superseded: ['superseded'],
};

const statusOptionsFor = (current) =>
  (SUBDEAL_STATUS_TRANSITIONS[current] || ['draft', 'active', 'cancelled']).map((value) => ({
    value,
    label: PO_STATUS_LABELS[value] || value,
  }));

const emptyForm = {
  po_number: '', po_date: '', po_amount: '', status: 'active',
  company_id: '', contact_id: '', notes: '',
};

export default function SubDealsSection({ dealId, subDeals = [], companies = [], contacts = [], onRefresh }) {
  const { t } = useTranslation('crm');
  const navigate = useNavigate();
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [showModal, setShowModal] = useState(false);
  const [showReviseModal, setShowReviseModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [revisingItem, setRevisingItem] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [reviseForm, setReviseForm] = useState({ po_number: '', po_amount: '', po_date: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [reviseError, setReviseError] = useState('');
  const [showImport, setShowImport] = useState(false);

  const activeSubDeals = subDeals.filter(s => s.status !== 'superseded');
  const supersededSubDeals = subDeals.filter(s => s.status === 'superseded');

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const handleReviseChange = (e) => setReviseForm({ ...reviseForm, [e.target.name]: e.target.value });

  const openAdd = () => {
    setForm(emptyForm);
    setEditing(null);
    setError('');
    setShowModal(true);
  };

  const openEdit = (sd) => {
    setForm({
      po_number: sd.po_number || '',
      po_date: sd.po_date || '',
      po_amount: sd.po_amount || '',
      status: sd.status || 'active',
      company_id: sd.company_id || '',
      contact_id: sd.contact_id || '',
      notes: sd.notes || '',
    });
    setEditing(sd);
    setError('');
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.po_number.trim()) { setError(t('crm:sections.poNumberRequired')); return; }
    try {
      setSaving(true);
      const payload = {
        ...form,
        po_amount: form.po_amount || 0,
        company_id: form.company_id || null,
        contact_id: form.contact_id || null,
        po_date: form.po_date || null,
      };
      if (editing) {
        await subDealService.update(dealId, editing.id, payload);
      } else {
        await subDealService.create(dealId, payload);
      }
      setShowModal(false);
      onRefresh();
    } catch (err) {
      setError(getErrorMessage(err, { action: 'save', entity: 'client PO' }));
    } finally {
      setSaving(false);
    }
  };

  const openRevise = (sd) => {
    setRevisingItem(sd);
    setReviseForm({
      po_number: sd.po_number,
      po_amount: sd.po_amount || '',
      po_date: todayInput(),
      notes: '',
    });
    setReviseError('');
    setShowReviseModal(true);
  };

  const handleRevise = async (e) => {
    e.preventDefault();
    if (!reviseForm.po_number.trim()) { setReviseError(t('crm:sections.poNumberRequired')); return; }
    try {
      setSaving(true);
      await subDealService.revise(dealId, revisingItem.id, {
        po_number: reviseForm.po_number,
        po_date: reviseForm.po_date || null,
        po_amount: reviseForm.po_amount || revisingItem.po_amount,
        company_id: revisingItem.company_id,
        contact_id: revisingItem.contact_id,
        notes: reviseForm.notes || t('crm:sections.revisedFrom', { number: revisingItem.po_number, rev: revisingItem.revision_number }),
      });
      setShowReviseModal(false);
      onRefresh();
    } catch (err) {
      setReviseError(getErrorMessage(err, { action: 'update', entity: 'client PO' }));
    } finally {
      setSaving(false);
    }
  };

  const openDelete = async (sd) => {
    const ok = await confirm({
      title: t('crm:sections.deleteClientPoTitle'),
      message: t('crm:sections.deleteClientPoMessage', { number: sd.po_number }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      setSaving(true);
      await subDealService.delete(dealId, sd.id);
      onRefresh();
    } catch (err) {
      setError(getErrorMessage(err, { action: 'delete', entity: 'client PO' }));
    } finally {
      setSaving(false);
    }
  };

  const companyOptions = [{ value: '', label: t('crm:fields.selectCompany') }, ...companies.map(c => ({ value: c.id, label: c.name }))];
  const contactOptions = [{ value: '', label: t('crm:fields.selectContact') }, ...contacts.map(c => ({ value: c.id, label: c.full_name || `${c.first_name} ${c.last_name}` }))];

  return (
    <Card>
      <div className="flex justify-between items-center mb-4">
        <h3 className="text-lg font-semibold text-slate-800">{t('crm:sections.clientPosTitle')}</h3>
        {canCreate && (
          <div className="flex items-center gap-2">
            <Tooltip title={t('crm:sections.importFromSheet')} description={t('crm:sections.importPosDesc')}>
              <span className="inline-flex"><Button size="sm" variant="secondary" onClick={() => setShowImport(true)}>{t('crm:sections.importFromSheet')}</Button></span>
            </Tooltip>
            <Tooltip title={t('crm:sections.addClientPoTitle')} description={t('crm:sections.addClientPoDesc')}>
              <span className="inline-flex"><Button size="sm" onClick={openAdd}>{t('crm:sections.addClientPo')}</Button></span>
            </Tooltip>
          </div>
        )}
      </div>

      <SpreadsheetImport
        target="client_po"
        label={t('crm:sections.clientPoLabel')}
        context={{ deal_id: dealId }}
        sheetScope={{ documentable_type: 'deal', documentable_id: dealId }}
        isOpen={showImport}
        onClose={() => setShowImport(false)}
        onImported={() => onRefresh?.()}
      />

      {error && !showModal && <p className="text-red-600 text-sm mb-3">{error}</p>}

      {activeSubDeals.length === 0 ? (
        <EmptyState title={t('crm:sections.noClientPos')} description={t('crm:sections.noClientPosDesc')} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-300">
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50">
                <tr className="text-start">
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.poNumber')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.amount')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.date')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.status')}</th>
                  <th className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.revision')}</th>
                  <th className="px-3 py-2 text-end text-[11px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">{t('crm:fields.actions')}</th>
                </tr>
              </thead>
              <tbody>
                {activeSubDeals.map((sd) => (
                  <tr key={sd.id} className="border-b border-slate-200 hover:bg-slate-50 transition-colors">
                    <td className="px-3 py-2 text-sm whitespace-nowrap">
                      <Tooltip title={t('crm:sections.viewClientPo')} description={t('crm:sections.viewClientPoDesc')}>
                        <button className="text-primary-600 hover:underline font-medium" onClick={() => navigate(`/deals/${dealId}/sub-deals/${sd.id}`)}>
                          {sd.po_number}
                        </button>
                      </Tooltip>
                    </td>
                    <td className="px-3 py-2 text-sm text-slate-700 whitespace-nowrap">{formatCurrency(sd.po_amount)}</td>
                    <td className="px-3 py-2 text-sm text-slate-700 whitespace-nowrap">{sd.po_date ? formatDate(sd.po_date) : '—'}</td>
                    <td className="px-3 py-2 whitespace-nowrap"><Badge color={PO_STATUS_COLORS[sd.status]}>{PO_STATUS_LABELS[sd.status] || sd.status}</Badge></td>
                    <td className="px-3 py-2 text-sm text-slate-500 whitespace-nowrap">v{sd.revision_number}</td>
                    <td className="px-3 py-2 text-end whitespace-nowrap">
                      <div className="flex gap-1 justify-end">
                        {canEdit && (
                          <Tooltip title={t('crm:sections.editTitle')} description={t('crm:sections.editDescPo')}>
                            <span className="inline-flex"><Button variant="secondary" size="sm" onClick={() => openEdit(sd)}>{t('common:actions.edit')}</Button></span>
                          </Tooltip>
                        )}
                        {canEdit && !['completed', 'cancelled'].includes(sd.status) && (
                          <Tooltip title={t('crm:sections.reviseTitle')} description={t('crm:sections.reviseDesc')}>
                            <span className="inline-flex"><Button variant="secondary" size="sm" onClick={() => openRevise(sd)}>{t('crm:shared.revise')}</Button></span>
                          </Tooltip>
                        )}
                        {canDelete && (
                          <Tooltip title={t('common:actions.delete')} description={t('crm:sections.deleteDescPo')}>
                            <span className="inline-flex"><Button variant="danger" size="sm" onClick={() => openDelete(sd)}>{t('common:actions.delete')}</Button></span>
                          </Tooltip>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {supersededSubDeals.length > 0 && (
        <details className="mt-4">
          <summary className="text-sm text-slate-500 cursor-pointer hover:text-slate-700">
            {t('crm:sections.supersededPos', { count: supersededSubDeals.length })}
          </summary>
          <div className="mt-2 space-y-1">
            {supersededSubDeals.map((sd) => (
              <div key={sd.id} className="flex items-center gap-3 text-sm text-slate-400 py-1">
                <span className="line-through">{sd.po_number}</span>
                <span>{formatCurrency(sd.po_amount)}</span>
                <Badge color={PO_STATUS_COLORS.superseded}>{PO_STATUS_LABELS.superseded}</Badge>
                <span>v{sd.revision_number}</span>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Add/Edit Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? t('crm:sections.editClientPo') : t('crm:sections.addClientPo')}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.loading') : t('common:actions.save')}</Button>
          </div>
        }
      >
        <form onSubmit={handleSave}>
          {error && <p className="text-red-600 text-sm mb-3">{error}</p>}
          <div className="space-y-3">
            <Input label={t('crm:fields.poNumber')} name="po_number" value={form.po_number} onChange={handleChange} required />
            <Input label={t('crm:fields.poDate')} name="po_date" type="date" value={form.po_date} onChange={handleChange} />
            <Input label={t('crm:fields.poAmount')} name="po_amount" type="number" value={form.po_amount} onChange={handleChange} />
            <Select label={t('crm:fields.status')} name="status" options={statusOptionsFor(editing?.status)} value={form.status} onChange={handleChange} />
            <Select label={t('crm:fields.company')} name="company_id" options={companyOptions} value={form.company_id} onChange={handleChange} />
            <Select label={t('crm:fields.contact')} name="contact_id" options={contactOptions} value={form.contact_id} onChange={handleChange} />
            <Input label={t('crm:fields.notes')} name="notes" value={form.notes} onChange={handleChange} />
          </div>
        </form>
      </Modal>

      {/* Revise Modal */}
      <Modal
        isOpen={showReviseModal}
        onClose={() => setShowReviseModal(false)}
        title={t('crm:sections.revisePoTitle', { number: revisingItem?.po_number || '' })}
        placement="right"
        footer={
          <div className="flex gap-2 justify-end">
            <Button variant="secondary" onClick={() => setShowReviseModal(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleRevise} disabled={saving}>{saving ? t('crm:shared.revising') : t('crm:sections.createRevision')}</Button>
          </div>
        }
      >
        <form onSubmit={handleRevise}>
          {reviseError && <p className="text-red-600 text-sm mb-3">{reviseError}</p>}
          <p className="text-sm text-slate-500 mb-4">
            {t('crm:sections.reviseIntro')}
          </p>
          <div className="space-y-3">
            <Input label={t('crm:sections.newPoNumber')} name="po_number" value={reviseForm.po_number} onChange={handleReviseChange} required />
            <Input label={t('crm:sections.newPoDate')} name="po_date" type="date" value={reviseForm.po_date} onChange={handleReviseChange} />
            <Input label={t('crm:sections.newPoAmount')} name="po_amount" type="number" value={reviseForm.po_amount} onChange={handleReviseChange} />
            <Input label={t('crm:sections.revisionNotes')} name="notes" value={reviseForm.notes} onChange={handleReviseChange} />
          </div>
        </form>
      </Modal>

      <ConfirmDialogEl />
    </Card>
  );
}
