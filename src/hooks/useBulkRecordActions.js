import { useCallback, useState } from 'react';

/**
 * useBulkRecordActions — shared Delete + Edit handlers for a multi-select records table.
 *
 * The page owns selection, data fetching, confirm and toast; this hook just batches the
 * work and reports results consistently. `remove(id)` and `update(id, patch)` are passed
 * by the page so service method-name differences don't matter. Every change is one
 * org-scoped request per id (safe under the tenant global scope).
 *
 * @returns { bulkEditOpen, openBulkEdit, closeBulkEdit, applying, handleBulkEdit, handleBulkDelete }
 */
export default function useBulkRecordActions({
  selectedRows = [],
  setSelectedRows,
  refetch,
  remove,
  update,
  entityLabel = 'records',
  confirm,
  toast,
}) {
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [applying, setApplying] = useState(false);

  const noun = useCallback(
    (n) => (n === 1
      ? (/ies$/.test(entityLabel) ? entityLabel.replace(/ies$/, 'y') : entityLabel.replace(/s$/, ''))
      : entityLabel),
    [entityLabel]
  );

  const openBulkEdit = useCallback(() => setBulkEditOpen(true), []);
  const closeBulkEdit = useCallback(() => setBulkEditOpen(false), []);

  // Report fulfilled/rejected counts from a Promise.allSettled batch.
  const report = useCallback(
    (results, verb) => {
      const failed = results.filter((r) => r.status === 'rejected').length;
      const ok = results.length - failed;
      const base = verb === 'Deleted' ? 'delete' : 'update';
      if (failed === 0) {
        toast?.success(`${verb} ${ok} ${noun(ok)}`);
      } else if (ok === 0) {
        toast?.error(`Couldn't ${base} ${failed} ${noun(failed)}. Please try again.`);
      } else {
        toast?.error(`${verb} ${ok} ${noun(ok)} · ${failed} failed`);
      }
    },
    [toast, noun]
  );

  const handleBulkEdit = useCallback(
    async (patch) => {
      if (applying || !selectedRows.length || !patch || Object.keys(patch).length === 0) return;
      setApplying(true);
      try {
        const results = await Promise.allSettled(selectedRows.map((id) => update(id, patch)));
        report(results, 'Updated');
        setBulkEditOpen(false);
        setSelectedRows?.([]);
        await refetch?.();
      } finally {
        setApplying(false);
      }
    },
    [applying, selectedRows, update, report, setSelectedRows, refetch]
  );

  const handleBulkDelete = useCallback(async () => {
    if (applying || !selectedRows.length) return;
    const n = selectedRows.length;
    const ok = await confirm?.({
      title: `Delete ${n} ${noun(n)}`,
      message: `Delete ${n} selected ${noun(n)}? This cannot be undone.`,
      confirmLabel: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;
    setApplying(true);
    try {
      const results = await Promise.allSettled(selectedRows.map((id) => remove(id)));
      report(results, 'Deleted');
      setSelectedRows?.([]);
      await refetch?.();
    } finally {
      setApplying(false);
    }
  }, [applying, selectedRows, confirm, noun, remove, report, setSelectedRows, refetch]);

  return { bulkEditOpen, openBulkEdit, closeBulkEdit, applying, handleBulkEdit, handleBulkDelete };
}
