import { useEffect, useState, useCallback, useMemo } from 'react';
import Modal from '../../../components/ui/Modal';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Textarea from '../../../components/ui/Textarea';
import Select from '../../../components/ui/Select';
import Badge from '../../../components/ui/Badge';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useToast } from '../../../components/ui/Toast';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../../utils/formatters';
import hrService from '../../../services/hrService';
import { getErrorMessage } from '../../../utils/apiError';

export default function InviteEmployeeModal({ isOpen, onClose, defaultEmail = '', assignableRoles = [] }) {
  const { t } = useTranslation('hr');
  const [tab, setTab] = useState('email');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('');
  const [message, setMessage] = useState('');
  const [emailError, setEmailError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [inviteLink, setInviteLink] = useState('');
  const [linkGenerated, setLinkGenerated] = useState(false);
  const [copied, setCopied] = useState(false);

  // Pending-invites tab state
  const [pending, setPending] = useState([]);
  const [pendingLoading, setPendingLoading] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [resendingId, setResendingId] = useState(null);
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  // Default to the Link tab when opened standalone (no specific employee), and to
  // the Email tab when launched from a row that already has an email to invite.
  useEffect(() => {
    if (!isOpen) return;
    setEmail(defaultEmail || '');
    setTab(defaultEmail ? 'email' : 'link');
  }, [isOpen, defaultEmail]);

  // Role <Select> options — blank entry maps to the default Employee role.
  const roleOptions = useMemo(
    () => [
      { value: '', label: t('employeeForm.defaultEmployee') },
      ...assignableRoles.map((r) => ({ value: r.slug, label: r.name })),
    ],
    [assignableRoles]
  );
  const roleLabel = useCallback(
    (slug) => assignableRoles.find((r) => r.slug === slug)?.name || (slug ? slug : t('roles.employee')),
    [assignableRoles]
  );

  const loadPending = useCallback(async () => {
    setPendingLoading(true);
    try {
      const res = await hrService.getInvitations({ status: 'pending', per_page: 100 });
      setPending(res.data?.items || []);
    } catch {
      setPending([]);
    } finally {
      setPendingLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && tab === 'pending') loadPending();
  }, [isOpen, tab, loadPending]);

  const handleSendInvite = async () => {
    if (!email.trim()) {
      setEmailError(t('validation.emailRequired'));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailError(t('invite.validEmail'));
      return;
    }
    setEmailError('');
    setSending(true);
    try {
      await hrService.sendInvitation({ email, message, method: 'email', role: role || undefined });
      setSent(true);
    } catch (err) {
      setEmailError(getErrorMessage(err, { action: 'create', entity: 'invitation', fallback: t('employeeForm.inviteFailed') }));
    } finally {
      setSending(false);
    }
  };

  const handleGenerateLink = async () => {
    setSending(true);
    try {
      const res = await hrService.generateInviteLink({ role: role || undefined });
      setInviteLink(res.data?.link || '');
      setLinkGenerated(true);
    } catch (err) {
      setEmailError(getErrorMessage(err, { action: 'create', entity: t('employeeForm.inviteLink'), fallback: t('employeeForm.generateLinkFailed') }));
    } finally {
      setSending(false);
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyPending = (item) => {
    if (!item.link) return;
    navigator.clipboard.writeText(item.link);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Re-issue an invite (usually an expired one): new link valid 7 more days,
  // and the email again for an email invite. The old link stops working.
  const handleResend = async (item) => {
    setResendingId(item.id);
    try {
      const res = await hrService.resendInvitation(item.id);
      setPending((current) => current.map((i) => (i.id === item.id ? { ...i, ...res.data } : i)));
      toast.success(res.message || t('invite.resent'));
    } catch (err) {
      toast.error(getErrorMessage(err, { fallback: t('invite.resendFailed') }));
    } finally {
      setResendingId(null);
    }
  };

  const handleRevoke = async (item) => {
    const ok = await confirm({
      title: t('invite.revokeTitle'),
      message: t('invite.revokeMessage', { target: item.email ? t('invite.forEmail', { email: item.email }) : t('invite.link').toLowerCase() }),
      confirmLabel: t('invite.revoke'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    try {
      await hrService.revokeInvitation(item.id);
      setPending((current) => current.filter((i) => i.id !== item.id));
    } catch {
      // Leave the row so the admin can retry; refresh to resync state.
      loadPending();
    }
  };

  const handleClose = () => {
    onClose();
    setTab('email');
    setEmail('');
    setRole('');
    setMessage('');
    setEmailError('');
    setSent(false);
    setInviteLink('');
    setLinkGenerated(false);
    setPending([]);
  };

  const tabButton = (key, label) => (
    <button
      type="button"
      className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
        tab === key
          ? 'border-primary-600 text-primary-600'
          : 'border-transparent text-slate-500 hover:text-slate-700'
      }`}
      onClick={() => setTab(key)}
    >
      {label}
    </button>
  );

  const roleField = (
    <Select
      label={t('fields.role')}
      id="invite-role"
      name="invite-role"
      value={role}
      options={roleOptions}
      onChange={(e) => setRole(e.target.value)}
    />
  );

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title={t('employees.inviteEmployee')} placement="right">
      {/* Tabs */}
      <div className="flex border-b border-slate-200 mb-5">
        {tabButton('email', t('invite.byEmail'))}
        {tabButton('link', t('employeeForm.inviteByLink'))}
        {tabButton('pending', t('status.pending'))}
      </div>

      {tab === 'email' && (
        <div className="space-y-4">
          <div className="bg-primary-50 border border-primary-100 rounded-lg px-4 py-3">
            <p className="text-sm text-primary-800">
              {t('invite.emailIntro')}
            </p>
          </div>

          {sent ? (
            <div className="space-y-4">
              <div className="bg-green-50 border border-green-200 rounded-lg px-4 py-3 text-center">
                <p className="text-sm text-green-800 font-medium">{t('invite.sentSuccess')}</p>
              </div>
              <Button onClick={handleClose} className="w-full">{t('common:actions.close')}</Button>
            </div>
          ) : (
            <>
              <Input
                label={t('fields.email')}
                required
                id="invite-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={emailError}
                placeholder={t('employeeForm.emailPlaceholder')}
              />
              {roleField}
              <Textarea
                label={t('invite.invitationMessage')}
                id="invite-msg"
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t('invite.messageOptional')}
              />
              <Button onClick={handleSendInvite} disabled={sending} className="w-full">
                {sending ? t('common:actions.loading') : t('invite.sendInvite')}
              </Button>
            </>
          )}
        </div>
      )}

      {tab === 'link' && (
        <div className="space-y-4">
          <div className="bg-primary-50 border border-primary-100 rounded-lg px-4 py-3">
            <p className="text-sm text-primary-800">
              {t('invite.linkIntro')}
            </p>
          </div>

          {linkGenerated ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Input
                  id="invite-link"
                  type="text"
                  readOnly
                  value={inviteLink}
                  className="flex-1"
                />
                <Button variant="secondary" size="sm" onClick={handleCopyLink}>
                  {copied ? t('employeeForm.copied') : t('employeeForm.copyLink')}
                </Button>
              </div>
              <p className="text-xs text-slate-500">
                {t('invite.joinsAs')} <span className="font-medium text-slate-700">{roleLabel(role)}</span>. {t('invite.generateAnotherNote')}
              </p>
              <Button variant="secondary" onClick={() => { setLinkGenerated(false); setInviteLink(''); }} className="w-full">
                {t('invite.generateAnotherLink')}
              </Button>
            </div>
          ) : (
            <>
              {roleField}
              <Button onClick={handleGenerateLink} disabled={sending} className="w-full">
                {sending ? t('common:actions.loading') : t('employeeForm.generateLink')}
              </Button>
            </>
          )}
        </div>
      )}

      {tab === 'pending' && (
        <div className="space-y-3">
          <p className="text-sm text-slate-500">
            {t('invite.pendingIntro')}
          </p>
          {pendingLoading ? (
            <p className="text-sm text-slate-400 py-4 text-center">{t('common:actions.loading')}</p>
          ) : pending.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">{t('invite.noPending')}</p>
          ) : (
            <div className="space-y-2">
              {pending.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 px-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-800 truncate">
                        {item.email || t('invite.sharedLink')}
                      </span>
                      <Badge color={item.method === 'link' ? 'blue' : 'gray'}>
                        {item.method === 'link' ? t('invite.link') : t('fields.email')}
                      </Badge>
                      {item.is_expired ? <Badge color="red">{t('invite.expired')}</Badge> : null}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {t('invite.roleLine', { role: roleLabel(item.role) })}
                      {item.expires_at ? (
                        <span className={item.is_expired ? 'text-red-600' : ''}>
                          {item.is_expired ? ` · ${t('invite.expired')} ${formatDate(item.expires_at)}` : ` · ${t('idCardModal.expires', { date: formatDate(item.expires_at) })}`}
                        </span>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {/* An expired link no longer works, so don't offer to copy it. */}
                    {item.link && !item.is_expired ? (
                      <Button variant="secondary" size="sm" onClick={() => handleCopyPending(item)}>
                        {copiedId === item.id ? t('employeeForm.copied') : t('employeeForm.copyLink')}
                      </Button>
                    ) : null}
                    {item.email || item.is_expired ? (
                      <Button
                        variant={item.is_expired ? 'primary' : 'secondary'}
                        size="sm"
                        disabled={resendingId === item.id}
                        onClick={() => handleResend(item)}
                      >
                        {resendingId === item.id ? t('common:actions.loading') : item.email ? t('invite.resend') : t('invite.newLink')}
                      </Button>
                    ) : null}
                    <Button variant="danger" size="sm" onClick={() => handleRevoke(item)}>
                      {t('invite.revoke')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      <ConfirmDialogEl />
    </Modal>
  );
}
