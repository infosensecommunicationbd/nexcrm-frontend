import { useTranslation } from 'react-i18next';
import UserAvatar from '../ui/UserAvatar';

/**
 * "Approved By" cell for a leave request: who approved it — or, for a rejected
 * request, who rejected it. Pending / cancelled requests show a dash.
 */
export default function LeaveApprover({ leave }) {
  const { t } = useTranslation('hr');
  const decided = leave?.status === 'approved' || leave?.status === 'rejected';
  if (!decided || !leave.approver_name) return <span className="text-slate-300">—</span>;

  return (
    <div className="flex min-w-0 items-center gap-2">
      <UserAvatar user={{ name: leave.approver_name, avatar_url: leave.approver_avatar_url }} size={24} className="flex-shrink-0" />
      <span className="truncate text-sm text-slate-700">
        {leave.status === 'rejected' ? t('leaves.rejectedBy', { name: leave.approver_name }) : leave.approver_name}
      </span>
    </div>
  );
}
