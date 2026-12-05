import { useEffect, useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Button, Input, Card, LoadingState } from '../../components';
import DynamicFormFields from '../../components/custom-fields/DynamicFormFields';
import { ROUTES } from '../../constants/routes';
import invitationService from '../../services/invitationService';
import useAuth from '../../hooks/useAuth';
import useAutoDismiss from '../../hooks/useAutoDismiss';
import { setToken, getToken } from '../../utils/token';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { useTranslation } from 'react-i18next';

const destFor = (u) => (u?.role?.slug === 'client' ? ROUTES.CLIENT_DASHBOARD : ROUTES.DASHBOARD);

export default function AcceptInvitation() {
  const { t } = useTranslation('auth');
  const { t: tc } = useTranslation('common');
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const navigate = useNavigate();
  const { checkAuth, user, logout } = useAuth();

  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState(null);       // { type, email, name, organization, collect_profile, fields }
  const [lookupError, setLookupError] = useState('');
  const [form, setForm] = useState({ name: '', email: '', password: '', password_confirmation: '', custom_fields: {} });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  // True when the submit failed because the invitee's email already belongs to a
  // user (HTTP 409 / "already exists") — drives an inline "Sign in" prompt.
  const [emailExists, setEmailExists] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Set after a successful accept when a DIFFERENT session is already active in
  // this browser — holds { token, user } pending the user's switch/keep choice.
  const [accepted, setAccepted] = useState(null);
  useAutoDismiss(error, setError, 6000);

  // Resolve the token up front so we know which fields to show and which org
  // the person is joining.
  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await invitationService.lookup(token);
        if (!cancelled) {
          const data = res.data || null;
          setInfo(data);
          // Prefill any name/email the invite already knows.
          setForm((f) => ({ ...f, name: data?.name || '', email: data?.email || '' }));
        }
      } catch (err) {
        if (!cancelled) setLookupError(getErrorMessage(err, { fallback: t('acceptInvitation.invalidOrExpired') }));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  // Employee self-registration (a shared link with no pre-created record) collects
  // the org's configured employee fields. A pre-created employee (manual create) or
  // a project invite just sets a password.
  const collectProfile = info?.type === 'employee' && info?.collect_profile;
  const needsName = info && !collectProfile && !info.name;
  const needsEmail = info && !collectProfile && !info.email;

  // Adopt the newly-created account's token as this browser's session.
  const adoptSession = async (newToken, newUser) => {
    setToken(newToken);
    await checkAuth();
    navigate(destFor(newUser));
  };

  // Existing account (one login, many organizations): the invite is for someone
  // who already has a NexCRM sign-in. Signed in as that person → one-click Join
  // (adds a membership and moves this session into the inviting org). Not
  // signed in → sign in first and come straight back here. Works for both
  // invite types: an employee invite joins the team, a project invite makes
  // the account a client of that organization (POST /invitations/join takes
  // either token).
  const existingAccount = !!info?.existing_account;
  const sessionMatchesInvite = !!user && !!info?.email
    && (user.email || '').toLowerCase() === info.email.toLowerCase();
  const canJoinWithSession = !!user
    && (sessionMatchesInvite || (info?.type === 'employee' && !info?.email && !existingAccount));
  const signInRedirect = `${ROUTES.SIGN_IN}?redirect=${encodeURIComponent(`${ROUTES.ACCEPT_INVITATION}?token=${token || ''}`)}`;
  const [joining, setJoining] = useState(false);

  const handleJoin = async () => {
    setError('');
    setJoining(true);
    try {
      const response = await invitationService.join({ token });
      // A new session pinned to the inviting organization; hard-reload so every
      // per-org cache starts clean (same as switching from the account menu).
      setToken(response.data.token);
      window.location.assign(destFor(response.data.user));
    } catch (err) {
      setError(getErrorMessage(err, { action: 'join', entity: 'this organization' }));
      setJoining(false);
    }
  };

  const switchAccount = async () => {
    try { await logout(); } catch { /* proceed */ }
    navigate(signInRedirect);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});
    setEmailExists(false);

    if (!token || !info) {
      setError(t('acceptInvitation.invalidToken'));
      return;
    }
    if (needsName && !form.name.trim()) {
      setError(t('acceptInvitation.enterName'));
      return;
    }
    if (needsEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setError(t('acceptInvitation.enterValidEmail'));
      return;
    }
    if ((form.password || '').length < 8) {
      setError(t('acceptInvitation.passwordMin'));
      return;
    }
    if (form.password !== form.password_confirmation) {
      setError(t('signUp.validation.passwordsMismatch'));
      return;
    }

    setIsSubmitting(true);
    try {
      let payload;
      if (collectProfile) {
        // Send every collected field (system flat + custom_fields) plus credentials.
        payload = {
          ...form,
          token,
          name: (form.name || '').trim(),
          email: (form.email || '').trim(),
        };
      } else {
        payload = {
          token,
          password: form.password,
          password_confirmation: form.password_confirmation,
        };
        if (needsName) payload.name = form.name.trim();
        if (needsEmail) payload.email = form.email.trim();
      }

      const response = info.type === 'employee'
        ? await invitationService.acceptEmployee(payload)
        : await invitationService.acceptProject(payload);

      const newToken = response.data.token;
      const newUser = response.data.user;

      // If a DIFFERENT session is already active in this browser (e.g. an admin
      // opened this invite in a new tab), don't silently overwrite their token —
      // localStorage is shared across tabs, so that would sign them out of every
      // tab without warning. Offer an explicit Switch/Keep choice instead.
      if (getToken()) {
        setAccepted({ token: newToken, user: newUser });
        return;
      }

      // No existing session → the invitee is signing in for the first time.
      await adoptSession(newToken, newUser);
    } catch (err) {
      // Surface field-level validation (required fields) on the form. The Axios
      // interceptor exposes field errors via getFieldErrors (not err.response).
      const fErrors = getFieldErrors(err);
      const message = getErrorMessage(err, { action: 'save', entity: 'your invitation' });
      // The backend returns 409 "An account with this email already exists.
      // Please sign in instead." when the invitee's email is already a user.
      // Detect it (status / message / a field error on email) and steer the
      // person to sign in rather than leaving them stuck on a generic error.
      const isEmailTaken = err?.response?.status === 409
        || /already exists/i.test(message)
        || !!fErrors.email;
      if (isEmailTaken) {
        setEmailExists(true);
        setFieldErrors({ ...fErrors, email: fErrors.email || message });
      } else {
        setFieldErrors(fErrors);
        setError(message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <LoadingState message={t('acceptInvitation.loading')} className="py-8" spinnerClassName="h-8 w-8" />
      </Card>
    );
  }

  if (!token || lookupError || !info) {
    return (
      <Card>
        <h2 className="text-xl font-semibold text-slate-900 text-center mb-6">{t('acceptInvitation.title')}</h2>
        <div className="p-3 rounded-lg bg-red-50 text-sm text-red-600">
          {lookupError || t('acceptInvitation.invalidTokenLong')}
        </div>
      </Card>
    );
  }

  // A session was already active when this invite was accepted — let the person
  // decide whether to switch this browser to the new account or stay signed in
  // as who they were (prevents the silent cross-tab session takeover).
  if (accepted) {
    return (
      <Card>
        <h2 className="text-xl font-semibold text-slate-900 text-center mb-2">{t('acceptInvitation.titleAccepted')}</h2>
        <p className="text-sm text-slate-500 text-center mb-6">
          {accepted.user?.email ? t('acceptInvitation.accountReadyFor', { email: accepted.user.email }) : t('acceptInvitation.accountReady')}
        </p>
        {user ? (
          <div className="mb-4 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 text-sm text-amber-800">
            {t('acceptInvitation.currentlySignedIn', { email: user.email })}
          </div>
        ) : null}
        <div className="space-y-3">
          <Button className="w-full" onClick={() => adoptSession(accepted.token, accepted.user)}>
            {t('acceptInvitation.switchTo', { account: accepted.user?.email || t('acceptInvitation.theNewAccount') })}
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => navigate(destFor(user))}>
            {t('acceptInvitation.keepCurrentSession')}
          </Button>
        </div>
      </Card>
    );
  }

  // Existing-account path: join with the current session, or sign in first.
  if (existingAccount || canJoinWithSession) {
    const orgName = info.organization || t('acceptInvitation.theOrganization');
    return (
      <Card>
        <h2 className="text-xl font-semibold text-slate-900 text-center mb-2">{t('acceptInvitation.joinTitle', { org: orgName })}</h2>
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 text-sm text-red-600">{error}</div>
        )}
        {canJoinWithSession ? (
          info.join_blocked_reason ? (
            <>
              <div className="mb-4 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 text-sm text-amber-800">
                {info.join_blocked_reason}
              </div>
              <Button variant="secondary" className="w-full" onClick={() => navigate(destFor(user))}>{t('acceptInvitation.backToNexCRM')}</Button>
            </>
          ) : (
            <>
              <p className="text-sm text-slate-500 text-center mb-6">
                {t('acceptInvitation.joinSignedIn', { email: user.email, org: orgName })}
              </p>
              <Button className="w-full" onClick={handleJoin} disabled={joining}>
                {joining ? tc('actions.loading') : t('acceptInvitation.joinButton', { org: orgName })}
              </Button>
            </>
          )
        ) : user ? (
          <>
            <p className="text-sm text-slate-500 text-center mb-6">
              {t('acceptInvitation.inviteForOther', { invitedEmail: info.email, email: user.email })}
            </p>
            <div className="space-y-3">
              <Button className="w-full" onClick={switchAccount}>{t('acceptInvitation.signInAs', { email: info.email })}</Button>
              <Button variant="secondary" className="w-full" onClick={() => navigate(destFor(user))}>{t('acceptInvitation.keepCurrentSession')}</Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-500 text-center mb-6">
              {t('acceptInvitation.alreadyHasAccount', { email: info.email, org: orgName })}
            </p>
            {info.join_blocked_reason && (
              <div className="mb-4 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 text-sm text-amber-800">
                {info.join_blocked_reason}
              </div>
            )}
            <Button className="w-full" onClick={() => navigate(signInRedirect)}>{t('acceptInvitation.signInToJoin')}</Button>
          </>
        )}
      </Card>
    );
  }

  return (
    <Card>
      <h2 className="text-xl font-semibold text-slate-900 text-center mb-2">
        {info.organization ? t('acceptInvitation.joinTitle', { org: info.organization }) : t('acceptInvitation.title')}
      </h2>
      <p className="text-sm text-slate-500 text-center mb-6">
        {collectProfile
          ? t('acceptInvitation.subtitleCollect')
          : t('acceptInvitation.subtitlePasswordOnly')}
      </p>

      {info.email && !collectProfile ? (
        <div className="mb-4 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-sm text-slate-600">
          {t('acceptInvitation.signingInAs')} <span className="font-medium text-slate-800">{info.email}</span>
        </div>
      ) : null}

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 text-sm text-red-600">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {collectProfile ? (
          /* Org-configured employee fields (Settings → Custom Fields), fed from the
             token lookup so this public page renders the same set as Add Employee. */
          <DynamicFormFields
            definitions={info.fields || []}
            values={form}
            onChange={setForm}
            errors={fieldErrors}
            columns={1}
            groupHeaders={false}
          />
        ) : (
          <>
            {needsName ? (
              <Input
                label={t('acceptInvitation.fullNameLabel')}
                id="name"
                name="name"
                type="text"
                placeholder={t('acceptInvitation.fullNamePlaceholder')}
                value={form.name}
                onChange={handleChange}
                required
              />
            ) : null}

            {needsEmail ? (
              <Input
                label={t('fields.email')}
                id="email"
                name="email"
                type="email"
                placeholder={t('fields.emailPlaceholder')}
                value={form.email}
                onChange={handleChange}
                error={fieldErrors.email}
                required
              />
            ) : null}
          </>
        )}

        {emailExists && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2.5 text-sm text-amber-800">
            {t('acceptInvitation.emailExists')}{' '}
            <Link to={ROUTES.SIGN_IN} className="text-primary-600 hover:text-primary-700 font-medium">
              {t('signIn.title')}
            </Link>{' '}
            {t('acceptInvitation.instead')}
          </div>
        )}

        <Input
          label={t('fields.password')}
          id="password"
          name="password"
          type="password"
          placeholder={t('acceptInvitation.passwordPlaceholder')}
          value={form.password}
          onChange={handleChange}
          required
        />
        <Input
          label={t('fields.confirmPassword')}
          id="password_confirmation"
          name="password_confirmation"
          type="password"
          placeholder={t('signUp.confirmPasswordPlaceholder')}
          value={form.password_confirmation}
          onChange={handleChange}
          required
        />
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? tc('actions.loading') : t('acceptInvitation.acceptButton')}
        </Button>
        {collectProfile ? (
          <p className="text-center text-xs text-slate-400">
            {t('acceptInvitation.addRestLater')}
          </p>
        ) : null}
      </form>
    </Card>
  );
}
