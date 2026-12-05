// Standard transient feedback copy — keep wording identical across the app.
//
// Convention: short, Title-Case entity, NO trailing period (toast style); always
// "deleted" (never "removed"). Success/confirmation goes through these builders +
// the global toast (useToast); failures go through getErrorMessage(err,{action,
// entity}) from utils/apiError. See the Messaging Standard in CLAUDE.md.
//
//   import { useToast } from '../../components/ui/Toast';
//   import { created, updated, deleted } from '../../constants/messages';
//   toast.success(selected ? updated('Contact') : created('Contact'));
//
// i18n (phase 2): the sentence templates resolve through the `common`
// namespace (common:toasts.*) in the active language; the entity argument is
// inserted as-is, so callers should pass an already-localized entity name.
// `saved` is a live binding refreshed on language change.

import i18n from '../i18n';

const toastText = (key, entity) => i18n.t(`common:toasts.${key}`, { entity });

export const created = (entity) => toastText('created', entity);
export const updated = (entity) => toastText('updated', entity);
export const deleted = (entity) => toastText('deleted', entity);
export const duplicated = (entity) => toastText('duplicated', entity);
export const sent = (entity) => toastText('sent', entity);

export let saved = i18n.t('common:toasts.saved');
i18n.on('languageChanged', () => {
  saved = i18n.t('common:toasts.saved');
});

// Convenience namespace for callers that prefer a single import.
export const msg = {
  created,
  updated,
  deleted,
  duplicated,
  sent,
  get saved() {
    return saved;
  },
};

export default msg;
