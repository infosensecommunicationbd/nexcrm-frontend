import { useTranslation } from 'react-i18next';
import Card from '../ui/Card';
import { FieldRow } from './fields/FieldRow';

function formatStamp(value) {
  if (!value) return null;
  try {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  } catch {
    return String(value);
  }
}

/**
 * "Record" metadata card shared by every detail page: owner (with optional
 * reassign), created/updated timestamps, and any entity-specific extra rows.
 *
 * Props:
 *  - owner          // string or node (e.g. owner name)
 *  - onReassignOwner()  // optional → renders a "Change" link
 *  - createdAt, updatedAt
 *  - extraRows = [{ label, value }]
 */
export default function RecordMetaCard({ owner, onReassignOwner, createdAt, updatedAt, extraRows = [] }) {
  const { t } = useTranslation('records');
  return (
    <Card className="!p-3">
      <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('detail.record')}</h3>
      <div className="space-y-2.5">
        {(owner != null || onReassignOwner) && (
          <FieldRow
            label={t('detail.owner')}
            value={
              <span className="flex items-center gap-2">
                <span className="truncate">{owner || <span className="text-slate-400">{t('detail.unassigned')}</span>}</span>
                {onReassignOwner && (
                  <button type="button" onClick={onReassignOwner} className="text-[11px] font-medium text-primary-600 hover:text-primary-700">
                    {t('detail.change')}
                  </button>
                )}
              </span>
            }
          />
        )}
        {extraRows.map((r) => <FieldRow key={r.label} label={r.label} value={r.value} />)}
        {createdAt && <FieldRow label={t('detail.created')} value={formatStamp(createdAt)} />}
        {updatedAt && <FieldRow label={t('detail.lastUpdated')} value={formatStamp(updatedAt)} />}
      </div>
    </Card>
  );
}
