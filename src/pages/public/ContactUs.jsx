/**
 * Public Contact Us page (/contact).
 *
 * Logged-out visitors see it inside PublicLayout, signed-in users inside the
 * app shell (AppRoutes picks the layout). The form posts to POST /api/contact;
 * the backend stores the message, emails the support inbox and sends the
 * visitor an acknowledgement. Copy lives in contactContent.js; the topic list
 * is shared with the super-admin inbox (constants/contactInquiry.js). The
 * invisible "website" field is a honeypot — people never see it, bots fill it.
 */
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { usePageTitle } from '../../contexts/PageTitleContext';
import useAuth from '../../hooks/useAuth';
import { ROUTES } from '../../constants/routes';
import { LABELS } from '../../constants/labels';
import { CONTACT_TOPIC_LABELS, CONTACT_TOPIC_OPTIONS } from '../../constants/contactInquiry';
import { Button, Input, Select, Textarea } from '../../components';
import { CtaLink, EASE, LandingIcon, Reveal, RevealGroup, RevealItem } from '../landing/landingUi';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { isValidPhone, PHONE_ERROR, PHONE_PLACEHOLDER } from '../../utils/phone';
import contactInquiryService from '../../services/contactInquiryService';
import { useContactContent } from './contactContent';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MESSAGE_MIN = 10;
const MESSAGE_MAX = 5000;
const EMPTY_FORM = { name: '', email: '', phone: '', company: '', topic: '', message: '', website: '' };

// Outline glyphs for the side cards + the success check.
const ICONS = {
  mail: 'M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75',
  book: 'M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25',
  ticket: 'M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 0 1 0 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 0 1 0-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375Z',
  clock: 'M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  check: 'M4.5 12.75l6 6 9-13.5',
};

const sideLinkClass =
  'mt-2 inline-flex items-center gap-1 text-sm font-medium text-primary-600 hover:text-primary-700 hover:underline';

function ChannelCard({ icon, title, children }) {
  return (
    <RevealItem className="flex gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
        <LandingIcon d={icon} className="h-6 w-6" />
      </div>
      <div className="min-w-0">
        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
        {children}
      </div>
    </RevealItem>
  );
}

function SuccessPanel({ sent, onReset }) {
  const CONTACT = useContactContent();
  return (
    <motion.div
      role="status"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: EASE }}
      className="py-6 text-center sm:py-10"
    >
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.1, duration: 0.4, ease: EASE }}
        className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"
      >
        <LandingIcon d={ICONS.check} className="h-7 w-7" />
      </motion.div>
      <h2 className="mt-4 text-xl font-semibold text-slate-900">{CONTACT.SENT_TITLE}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">
        {CONTACT.SENT_BODY(sent.name, sent.email)}
      </p>
      {sent.reference ? (
        <p className="mt-2 text-xs font-medium text-slate-500">{CONTACT.SENT_REFERENCE(sent.reference)}</p>
      ) : null}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <Button variant="secondary" onClick={onReset}>{CONTACT.SEND_ANOTHER}</Button>
        <CtaLink to={ROUTES.PUBLIC_HELP_CENTER}>{LABELS.HELP_CENTER}</CtaLink>
      </div>
    </motion.div>
  );
}

export default function ContactUs() {
  const CONTACT = useContactContent();
  usePageTitle(CONTACT.DOC_TITLE);
  const { user, isAuthenticated } = useAuth();

  // Browser-tab title for the public page (usePageTitle only feeds the in-app
  // header); restored on unmount like the landing page does.
  useEffect(() => {
    const previous = document.title;
    document.title = `${CONTACT.DOC_TITLE} — ${LABELS.APP_NAME}`;
    return () => { document.title = previous; };
  }, [CONTACT.DOC_TITLE]);
  const [searchParams] = useSearchParams();
  // ?topic=sales (e.g. from a pricing link) pre-selects a valid topic.
  const [form, setForm] = useState(() => {
    const topic = searchParams.get('topic');
    return { ...EMPTY_FORM, topic: CONTACT_TOPIC_LABELS[topic] ? topic : '' };
  });
  const [formErrors, setFormErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(null);

  // A signed-in visitor shouldn't retype what we already know. Fill only the
  // fields they haven't touched (the user object can arrive after mount).
  useEffect(() => {
    if (!user) return;
    setForm((f) => ({
      ...f,
      name: f.name || user.name || '',
      email: f.email || user.email || '',
      company: f.company || user.organization?.name || '',
    }));
  }, [user]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    setFormErrors((fe) => (fe[name] || fe.general ? { ...fe, [name]: undefined, general: undefined } : fe));
  };

  const validate = () => {
    const errors = {};
    if (!form.name.trim()) errors.name = CONTACT.ERR_NAME;
    const email = form.email.trim();
    if (!email) errors.email = CONTACT.ERR_EMAIL;
    else if (!EMAIL_RE.test(email)) errors.email = CONTACT.ERR_EMAIL_FORMAT;
    if (form.phone.trim() && !isValidPhone(form.phone)) errors.phone = PHONE_ERROR;
    if (!form.topic) errors.topic = CONTACT.ERR_TOPIC;
    if (form.message.trim().length < MESSAGE_MIN) errors.message = CONTACT.ERR_MESSAGE;
    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = validate();
    if (Object.keys(errors).length) {
      setFormErrors(errors);
      document.getElementById(`contact-${Object.keys(errors)[0]}`)?.focus();
      return;
    }
    setSubmitting(true);
    setFormErrors({});
    try {
      const res = await contactInquiryService.submit({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        company: form.company.trim() || null,
        topic: form.topic,
        message: form.message.trim(),
        website: form.website,
      });
      setSent({
        name: form.name.trim().split(/\s+/)[0],
        email: form.email.trim(),
        reference: res?.data?.reference || null,
      });
    } catch (err) {
      setFormErrors({ general: getErrorMessage(err, { fallback: CONTACT.ERR_GENERAL }), ...getFieldErrors(err) });
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setSent(null);
    setFormErrors({});
    setForm((f) => ({ ...EMPTY_FORM, name: f.name, email: f.email, company: f.company }));
  };

  return (
    <div className="mx-auto w-full max-w-5xl">
      <Reveal className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-primary-500">{CONTACT.EYEBROW}</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{CONTACT.TITLE}</h1>
        <p className="mt-3 text-base leading-relaxed text-slate-600">{CONTACT.SUBTITLE}</p>
      </Reveal>

      <div className="mt-8 grid gap-6 lg:mt-10 lg:grid-cols-5 lg:items-start">
        {/* ── Form ── */}
        <Reveal delay={0.1} className="lg:col-span-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <AnimatePresence mode="wait" initial={false}>
              {sent ? (
                <SuccessPanel key="sent" sent={sent} onReset={reset} />
              ) : (
                <motion.form
                  key="form"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.25 }}
                  onSubmit={handleSubmit}
                  noValidate
                  className="relative"
                >
                  <h2 className="text-lg font-semibold text-slate-900">{CONTACT.FORM_TITLE}</h2>
                  <p className="mt-1 text-sm text-slate-500">{CONTACT.FORM_SUBTITLE}</p>

                  {formErrors.general ? (
                    <div role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
                      {formErrors.general}
                    </div>
                  ) : null}

                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <Input
                      label={CONTACT.FIELD_NAME}
                      id="contact-name"
                      name="name"
                      autoComplete="name"
                      value={form.name}
                      onChange={handleChange}
                      error={formErrors.name}
                      required
                    />
                    <Input
                      label={CONTACT.FIELD_EMAIL}
                      id="contact-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      value={form.email}
                      onChange={handleChange}
                      error={formErrors.email}
                      required
                    />
                    <Input
                      label={`${CONTACT.FIELD_PHONE} ${CONTACT.OPTIONAL}`}
                      id="contact-phone"
                      name="phone"
                      type="tel"
                      placeholder={PHONE_PLACEHOLDER}
                      value={form.phone}
                      onChange={handleChange}
                      error={formErrors.phone}
                    />
                    <Input
                      label={`${CONTACT.FIELD_COMPANY} ${CONTACT.OPTIONAL}`}
                      id="contact-company"
                      name="company"
                      autoComplete="organization"
                      value={form.company}
                      onChange={handleChange}
                      error={formErrors.company}
                    />
                    <Select
                      label={CONTACT.FIELD_TOPIC}
                      id="contact-topic"
                      name="topic"
                      options={CONTACT_TOPIC_OPTIONS}
                      placeholder={CONTACT.TOPIC_PLACEHOLDER}
                      value={form.topic}
                      onChange={handleChange}
                      error={formErrors.topic}
                      required
                      className="sm:col-span-2"
                    />
                    <div className="sm:col-span-2">
                      <Textarea
                        label={CONTACT.FIELD_MESSAGE}
                        id="contact-message"
                        name="message"
                        rows={6}
                        maxLength={MESSAGE_MAX}
                        placeholder={CONTACT.MESSAGE_PLACEHOLDER}
                        value={form.message}
                        onChange={handleChange}
                        error={formErrors.message}
                        required
                      />
                      <div className="mt-1 flex items-center justify-between gap-3 text-xs text-slate-400">
                        <span>{CONTACT.MESSAGE_HINT}</span>
                        <span className="shrink-0 tabular-nums">
                          {form.message.length.toLocaleString()} / {MESSAGE_MAX.toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Honeypot — off-screen, out of the tab order and hidden from screen readers. */}
                  <div className="absolute left-[-10000px] top-0 h-px w-px overflow-hidden" aria-hidden="true">
                    <label htmlFor="contact-website">{CONTACT.WEBSITE}</label>
                    <input
                      id="contact-website"
                      name="website"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={form.website}
                      onChange={handleChange}
                    />
                  </div>

                  <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-slate-500">
                      {CONTACT.CONSENT}{' '}
                      <Link to={ROUTES.PRIVACY_POLICY} className="font-medium text-primary-600 hover:underline">
                        {LABELS.PRIVACY_POLICY}
                      </Link>
                      .
                    </p>
                    <Button type="submit" size="lg" disabled={submitting} className="sm:min-w-[11rem]">
                      {submitting ? CONTACT.SENDING : LABELS.SEND_MESSAGE}
                    </Button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </Reveal>

        {/* ── Other ways to reach us ── */}
        <RevealGroup className="space-y-4 lg:col-span-2">
          <ChannelCard icon={ICONS.mail} title={CONTACT.EMAIL_TITLE}>
            <p className="mt-1 text-sm text-slate-500">{CONTACT.EMAIL_BODY}</p>
            <a href={`mailto:${LABELS.SUPPORT_EMAIL}`} className={sideLinkClass}>{LABELS.SUPPORT_EMAIL}</a>
          </ChannelCard>

          <ChannelCard icon={ICONS.book} title={CONTACT.HELP_TITLE}>
            <p className="mt-1 text-sm text-slate-500">{CONTACT.HELP_BODY}</p>
            <Link to={ROUTES.PUBLIC_HELP_CENTER} className={sideLinkClass}>
              {CONTACT.HELP_LINK} <span aria-hidden="true">→</span>
            </Link>
          </ChannelCard>

          <ChannelCard icon={ICONS.ticket} title={CONTACT.TICKET_TITLE}>
            <p className="mt-1 text-sm text-slate-500">
              {isAuthenticated ? CONTACT.TICKET_BODY_IN : CONTACT.TICKET_BODY_OUT}
            </p>
            <Link to={isAuthenticated ? ROUTES.SUPPORT : ROUTES.SIGN_IN} className={sideLinkClass}>
              {isAuthenticated ? CONTACT.TICKET_LINK_IN : CONTACT.TICKET_LINK_OUT} <span aria-hidden="true">→</span>
            </Link>
          </ChannelCard>

          <ChannelCard icon={ICONS.clock} title={CONTACT.HOURS_TITLE}>
            <p className="mt-1 text-sm text-slate-500">{CONTACT.HOURS_BODY}</p>
          </ChannelCard>
        </RevealGroup>
      </div>
    </div>
  );
}
