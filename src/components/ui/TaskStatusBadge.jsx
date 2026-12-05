import Badge, { BADGE_DOT_COLOR } from './Badge';
import { TASK_STATUS_BADGE_COLOR, TASK_STATUS_LABELS } from '../../constants/crmOptions';

/* TaskStatusBadge — the one way a task status is rendered (table, tree, board
   card, detail header). Strong tint + leading dot so To Do / Pending / Due /
   Completed / Failed / Cancelled are distinguishable at a glance; Cancelled is
   struck through. Colours come from TASK_STATUS_BADGE_COLOR (single source). */
export default function TaskStatusBadge({ status, className = '' }) {
  const color = TASK_STATUS_BADGE_COLOR[status] || 'gray';
  return (
    <Badge color={color} variant="strong" dot strike={status === 'cancelled'} className={className}>
      {TASK_STATUS_LABELS[status] || status || '—'}
    </Badge>
  );
}

/* Add a coloured status swatch to {value,label} options so the inline-edit
   dropdown (CellEditor renders option.icon) matches the badge in the cell. */
export function withStatusDots(options = [], colorMap = TASK_STATUS_BADGE_COLOR) {
  return options.map((o) => (o.value
    ? { ...o, icon: <span className={`inline-block h-2 w-2 rounded-full ${BADGE_DOT_COLOR[colorMap[o.value]] || BADGE_DOT_COLOR.gray}`} aria-hidden="true" /> }
    : o));
}
