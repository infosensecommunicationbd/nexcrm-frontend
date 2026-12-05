import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import FloatingPopover from '../ui/FloatingPopover';
import useAuth from '../../hooks/useAuth';
import { ROLES } from '../../constants/roles';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import FeedbackModal from '../feedback/FeedbackModal';
import AccountSummary from './AccountSummary';
import AccountSetupProgress, { SetupChecklistModal } from './AccountSetupProgress';
import AccountBillingSection from './AccountBillingSection';
import AccountFooter from './AccountFooter';
import { useTranslation } from 'react-i18next';
import AccountOrganizationsSection from './AccountOrganizationsSection';
import OrganizationSwitcherModal from './OrganizationSwitcherModal';
import { useToast } from '../ui/Toast';
import { useConfirm } from '../ui/ConfirmDialog';
import { getErrorMessage } from '../../utils/apiError';
import { ROUTES } from '../../constants/routes';

function Divider() {
  return <div className="mx-4 my-0.5 border-t border-slate-100" />;
}

export default function AccountDropdown({ open, onClose, anchorRef }) {
  const { t } = useTranslation(['nav', 'common']);
  const navigate = useNavigate();
  const { user, logout, switchOrganization, leaveOrganization } = useAuth();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [leavingId, setLeavingId] = useState(null);
  const scrollRef = useRef(null);
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [checklistData, setChecklistData] = useState(null);
  const [showSwitcher, setShowSwitcher] = useState(false);
  const [switchingId, setSwitchingId] = useState(null);

  const userRole = user?.role?.slug || user?.role || '';
  const isClient = userRole === ROLES.CLIENT;
  // One login, many organizations: team members always see the Organizations
  // row (they may create another company); a client — who only ever gets
  // invited — sees it once a second organization has invited them.
  const showOrganizations = !isClient || (user?.organizations?.length || 0) > 1;

  const handleNavigate = (path) => {
    onClose();
    navigate(path);
  };

  // Switch this session into another organization the account belongs to.
  // On success the hook adopts the new token and reloads the app inside it.
  const handleSwitch = async (org) => {
    if (!org || org.is_active || switchingId || leavingId) return;
    setSwitchingId(org.id);
    try {
      await switchOrganization(org.id);
    } catch (err) {
      setSwitchingId(null);
      toast.error(getErrorMessage(err, { action: 'switch', entity: 'organization' }));
    }
  };

  // Leave an organization you don't own. Leaving the one you're working in
  // moves this session to another of your organizations (full reload).
  const handleLeave = async (org) => {
    if (!org || leavingId || switchingId) return;
    const ok = await confirm({
      title: `${t('account.leaveTitle')}: ${org.name}`,
      message: `${t('account.leaveMessage', { name: org.name })}${org.is_active ? t('account.leaveMessageActive') : ''}`,
      confirmLabel: t('account.leave'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    setLeavingId(org.id);
    try {
      const res = await leaveOrganization(org.id);
      if (!res?.data?.token) toast.success(res?.message || t('account.leftOrganization', { name: org.name }));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'leave', entity: 'the organization' }));
    } finally {
      setLeavingId(null);
    }
  };

  const askSignOut = () => setShowSignOutConfirm(true);

  const confirmSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
      setShowSignOutConfirm(false);
      onClose();
    }
  };

  return (
    <>
      <FloatingPopover
        open={open}
        anchorRef={anchorRef}
        onClose={onClose}
        placement="bottom-end"
        offset={8}
        className="w-[360px] focus:outline-none"
        group="header"
      >
        <div className="flex max-h-[calc(100vh-80px)] flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xl shadow-slate-900/8">
          {/* Fixed header: user summary */}
          <AccountSummary
            user={user}
            onProfileClick={() => {
              onClose();
              // Always include ?tab=profile so the Profile Settings tab
              // becomes active even when the user is already on /settings.
              // Use replace+scroll-to-top so the page lands at the form.
              navigate('/settings?tab=profile');
              window.scrollTo({ top: 0, behavior: 'instant' });
            }}
          />

          <div className="border-t border-slate-100" />

          {/* Scrollable content */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto overscroll-contain scroll-smooth"
          >
            {/* Setup progress — admin only */}
            {!isClient && (
              <div className="py-2">
                <AccountSetupProgress onView={(d) => { onClose(); setChecklistData(d); }} />
              </div>
            )}

            {/* Current organization + Switch — one login, many organizations */}
            {showOrganizations && (
              <>
                <Divider />
                <AccountOrganizationsSection
                  user={user}
                  onOpenSwitcher={() => { onClose(); setShowSwitcher(true); }}
                />
              </>
            )}

            <Divider />

            {/* Account (admin only) + Resources */}
            <AccountBillingSection
              userRole={userRole}
              onNavigate={handleNavigate}
              onGiveFeedback={() => { onClose(); setShowFeedback(true); }}
            />
          </div>

          {/* Fixed footer: sign out + legal */}
          <AccountFooter onSignOut={askSignOut} onClose={onClose} />
        </div>
      </FloatingPopover>

      {/* Modals are siblings of the popover so they don't get unmounted
          when the dropdown closes from an outside-click on the modal overlay. */}
      <Modal
        isOpen={showSignOutConfirm}
        onClose={() => (signingOut ? null : setShowSignOutConfirm(false))}
        title={t('account.signOutTitle')}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowSignOutConfirm(false)} disabled={signingOut}>{t('actions.cancel', { ns: 'common' })}</Button>
            <Button onClick={confirmSignOut} disabled={signingOut}>
              {signingOut ? t('account.signingOut') : t('account.signOut')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">{t('account.signOutConfirm')}</p>
      </Modal>

      <FeedbackModal isOpen={showFeedback} onClose={() => setShowFeedback(false)} />

      {/* Organization picker — a sibling of the popover (same reason as the
          other modals); switching reloads the app inside the chosen org, and
          "Create Organization" is a deliberate full-page step. */}
      <OrganizationSwitcherModal
        isOpen={showSwitcher}
        onClose={() => setShowSwitcher(false)}
        user={user}
        isClient={isClient}
        switchingId={switchingId}
        leavingId={leavingId}
        onSwitch={handleSwitch}
        onLeave={handleLeave}
        onCreate={() => { setShowSwitcher(false); navigate(ROUTES.CREATE_ORGANIZATION); }}
      />
      <ConfirmDialogEl />

      {/* Setup checklist — a sibling of the popover so its action buttons stay
          clickable (a child of the popover would be unmounted by the outside-click
          handler the instant a button is pressed). */}
      <SetupChecklistModal
        data={checklistData}
        onClose={() => setChecklistData(null)}
        onNavigate={(href) => { setChecklistData(null); navigate(href); }}
      />
    </>
  );
}
