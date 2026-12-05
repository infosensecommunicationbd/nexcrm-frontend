import { useTranslation } from 'react-i18next';
import { useState, useEffect, useCallback } from 'react';
import { Button, Card, Badge, DataTable, Modal, Input, Select, Checkbox, EmptyState, LoadingState } from '../../../../components';
import { LABELS } from '../../../../constants/labels';
import usePagePermissions from '../../../../hooks/usePagePermissions';
import { formatCurrency, formatDate } from '../../../../utils/formatters';
import projectFinanceService from '../../../../services/projectFinanceService';
import { useConfirm } from '../../../../components/ui/ConfirmDialog';
import Tooltip from '../../../../components/ui/Tooltip';
import { getErrorMessage } from '../../../../utils/apiError';
import { EXPENSE_STATUS_COLORS, EXPENSE_STATUS_LABELS } from '../../../../constants/financeColors';

const statusOptions = Object.entries(EXPENSE_STATUS_LABELS).map(([value, label]) => ({ value, label }));
const currencyOptions = ['USD', 'EUR', 'GBP', 'AED', 'INR', 'CAD', 'AUD'].map((c) => ({ value: c, label: c }));

const emptyForm = { title: '', category: '', amount: '', currency: 'USD', expense_date: '', billable: false, status: 'pending', notes: '' };

/**
 * Internal project expenses (team/project costs distinct from external vendor
 * bills). Self-fetching, project-scoped CRUD; feeds the actual-cost rollup.
 */
export default function ProjectExpensesSection({ projectId, onChanged }) {
  const { t } = useTranslation('projects');
  const { canCreate, canEdit, canDelete } = usePagePermissions();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await projectFinanceService.listExpenses(projectId);
      setItems(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'expenses' }));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  const refresh = () => { fetchItems(); onChanged?.(); };
  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const openAdd = () => { setForm(emptyForm); setEditing(null); setError(''); setShowModal(true); };
  const openEdit = (ex) => {
    setForm({
      title: ex.title || '', category: ex.category || '', amount: ex.amount || '',
      currency: ex.currency || 'USD', expense_date: ex.expense_date || '',
      billable: !!ex.billable, status: ex.status || 'pending', notes: ex.notes || '',
    });
    setEditing(ex); setError(''); setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) { setError('Title is required'); return; }
    try {
      setSaving(true);
      const payload = { ...form, amount: form.amount || 0, expense_date: form.expense_date || null };
      if (editing) await projectFinanceService.updateExpense(projectId, editing.id, payload);
      else await projectFinanceService.createExpense(projectId, payload);
      setShowModal(false);
      refresh();
    } catch (err) { setError(getErrorMessage(err, { action: 'save', entity: 'expense' })); } finally { setSaving(false); }
  };

  const openDelete = async (ex) => {
    const ok = await confirm({ title: t('projects:finance.deleteExpenseTitle'), message: t('projects:finance.deleteExpenseMessage', { title: ex.title, amount: formatCurrency(ex.amount, ex.currency) }), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await projectFinanceService.deleteExpense(projectId, ex.id); refresh(); }
    catch (err) { setError(getErrorMessage(err, { action: 'delete', entity: 'expense' })); }
  };

  const total = items.filter((e) => e.status !== 'rejected').reduce((a, e) => a + (Number(e.amount) || 0), 0);

  const columns = [
    { key: 'expense', label: 'Expense', sortable: false, render: (_, ex) => <span className="font-medium text-slate-800">{ex.title}</span> },
    { key: 'category', label: t('projects:fields.category'), sortable: false, render: (v) => v || '—' },
    { key: 'expense_date', label: t('projects:fields.date'), sortable: false, render: (v) => (v ? formatDate(v) : '—') },
    { key: 'amount', label: t('projects:fields.amount'), sortable: false, render: (v, ex) => formatCurrency(v, ex.currency) },
    { key: 'billable', label: t('projects:fields.billable'), sortable: false, render: (v) => (v ? <Badge color="green">{t('common:actions.yes')}</Badge> : <span className="text-xs text-slate-400">{t('common:actions.no')}</span>) },
    { key: 'status', label: t('projects:fields.status'), sortable: false, render: (v) => <Badge color={EXPENSE_STATUS_COLORS[v] || 'gray'}>{EXPENSE_STATUS_LABELS[v] || v}</Badge> },
  ];

  const rowActions = [
    { label: t('common:actions.edit'), onClick: openEdit, hidden: () => !canEdit },
    { label: t('common:actions.delete'), variant: 'danger', onClick: openDelete, hidden: () => !canDelete },
  ];

  return (
    <Card>
      <div className="flex justify-between items-center mb-4">
        <div>
          <h3 className="text-lg font-semibold text-slate-800">{t('projects:finance.expenses')}</h3>
          <p className="text-xs text-slate-500 mt-0.5">Internal project costs (travel, software, contractors…). Total: <span className="font-semibold text-slate-700">{formatCurrency(total)}</span></p>
        </div>
        {canCreate && (
          <Tooltip title={t('projects:finance.addExpense')} description="Log an internal project cost to track true cost and margin.">
            <span className="inline-flex"><Button size="sm" onClick={openAdd}>{t('projects:finance.addExpense')}</Button></span>
          </Tooltip>
        )}
      </div>

      {error && !showModal && <p className="text-red-600 text-sm mb-3">{error}</p>}

      {loading ? (
        <LoadingState message={t('common:actions.loading')} className="py-8" spinnerClassName="h-8 w-8" />
      ) : items.length === 0 ? (
        <EmptyState title="No expenses" description="Log internal costs to track this project's true cost and margin." />
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-300 bg-white">
          <DataTable
            columns={columns}
            data={items}
            actions={rowActions}
            moduleLabel="Expenses"
            emptyMessage="No expenses yet."
            hideToolbar
          />
        </div>
      )}

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? 'Edit Expense' : 'Add Expense'} placement="right"
        footer={<div className="flex gap-2 justify-end"><Button variant="secondary" onClick={() => setShowModal(false)}>{t('common:actions.cancel')}</Button><Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.loading') : t('common:actions.save')}</Button></div>}>
        <form onSubmit={handleSave}>
          {error && <p className="text-red-600 text-sm mb-3">{error}</p>}
          <div className="space-y-3">
            <Input label={t('projects:fields.title')} name="title" value={form.title} onChange={handleChange} required />
            <Input label={t('projects:fields.category')} name="category" value={form.category} onChange={handleChange} placeholder="e.g., Travel, Software" />
            <div className="grid grid-cols-2 gap-3">
              <Input label={t('projects:fields.amount')} name="amount" type="number" step="0.01" value={form.amount} onChange={handleChange} />
              <Select label={t('projects:fields.currency')} name="currency" options={currencyOptions} value={form.currency} onChange={handleChange} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Expense Date" name="expense_date" type="date" value={form.expense_date} onChange={handleChange} />
              <Select label={t('projects:fields.status')} name="status" options={statusOptions} value={form.status} onChange={handleChange} />
            </div>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <Checkbox checked={form.billable} onChange={(e) => setForm({ ...form, billable: e.target.checked })} aria-label={t('projects:fields.billable')} />
              Billable to client
            </label>
            <Input label={t('projects:fields.notes')} name="notes" value={form.notes} onChange={handleChange} />
          </div>
        </form>
      </Modal>

      <ConfirmDialogEl />
    </Card>
  );
}
