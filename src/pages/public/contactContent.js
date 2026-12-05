/**
 * Copy for the public Contact Us page (/contact). All human-readable text now
 * lives in the `landing` i18n namespace under the `contact` group
 * (src/locales/{lng}/landing.json) and is read at render time via
 * useContactContent(), which returns the same CONTACT shape the page has
 * always consumed. Topic values live in constants/contactInquiry.js (shared
 * with the super-admin inbox).
 *
 * The reply-time promise ("2–3 business days") is repeated by the backend's
 * acknowledgement email — change both together.
 */
import { useTranslation } from 'react-i18next';

export function useContactContent() {
  const { t } = useTranslation('landing');

  const CONTACT = {
    DOC_TITLE: t('contact.docTitle'),
    EYEBROW: t('contact.eyebrow'),
    TITLE: t('contact.title'),
    SUBTITLE: t('contact.subtitle'),

    FORM_TITLE: t('contact.formTitle'),
    FORM_SUBTITLE: t('contact.formSubtitle'),
    FIELD_NAME: t('contact.fields.name'),
    FIELD_EMAIL: t('contact.fields.email'),
    FIELD_PHONE: t('contact.fields.phone'),
    FIELD_COMPANY: t('contact.fields.company'),
    FIELD_TOPIC: t('contact.fields.topic'),
    FIELD_MESSAGE: t('contact.fields.message'),
    OPTIONAL: t('contact.optional'),
    TOPIC_PLACEHOLDER: t('contact.topicPlaceholder'),
    MESSAGE_PLACEHOLDER: t('contact.messagePlaceholder'),
    MESSAGE_HINT: t('contact.messageHint'),
    SENDING: t('contact.sending'),
    CONSENT: t('contact.consent'),
    WEBSITE: t('contact.website'),

    SENT_TITLE: t('contact.sentTitle'),
    SENT_BODY: (name, email) =>
      t('contact.sentBody', { namePart: name ? `, ${name}` : '', email }),
    SENT_REFERENCE: (reference) => t('contact.sentReference', { reference }),
    SEND_ANOTHER: t('contact.sendAnother'),

    ERR_NAME: t('contact.errors.name'),
    ERR_EMAIL: t('contact.errors.email'),
    ERR_EMAIL_FORMAT: t('contact.errors.emailFormat'),
    ERR_TOPIC: t('contact.errors.topic'),
    ERR_MESSAGE: t('contact.errors.message'),
    ERR_GENERAL: t('contact.errors.general'),

    EMAIL_TITLE: t('contact.email.title'),
    EMAIL_BODY: t('contact.email.body'),
    HELP_TITLE: t('contact.help.title'),
    HELP_BODY: t('contact.help.body'),
    HELP_LINK: t('contact.help.link'),
    TICKET_TITLE: t('contact.ticket.title'),
    TICKET_BODY_IN: t('contact.ticket.bodyIn'),
    TICKET_BODY_OUT: t('contact.ticket.bodyOut'),
    TICKET_LINK_IN: t('contact.ticket.linkIn'),
    TICKET_LINK_OUT: t('contact.ticket.linkOut'),
    HOURS_TITLE: t('contact.hours.title'),
    HOURS_BODY: t('contact.hours.body'),
  };

  return CONTACT;
}
