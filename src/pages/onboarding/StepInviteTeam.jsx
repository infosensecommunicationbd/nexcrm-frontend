import { Button, Input } from '../../components';
import { useTranslation } from 'react-i18next';
import { Glyph, WIZARD } from './wizardShared';

export const MAX_INVITES = 5;

/**
 * Step 3 — up to five email inputs + "Send Invites". Sending is optional: the
 * wizard's Continue / Skip buttons work whether or not any invite was sent.
 */
export default function StepInviteTeam({ emails, errors, sending, sentSummary, onChange, onSend }) {
  const { t } = useTranslation('portal');
  const filled = emails.filter((e) => String(e || '').trim() !== '').length;

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        {emails.map((value, idx) => (
          <Input
            key={idx}
            id={`invite_email_${idx}`}
            type="email"
            placeholder={idx === 0 ? t('onboarding.teammatePlaceholderFirst') : t('onboarding.teammatePlaceholderOther')}
            aria-label={t('onboarding.teammateAria', { number: idx + 1 })}
            value={value}
            onChange={(e) => onChange(idx, e.target.value)}
            error={errors[idx]}
            autoComplete="off"
          />
        ))}
      </div>

      {sentSummary ? (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800">
          <Glyph d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{sentSummary}</span>
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-500">
          {filled === 0 ? t('onboarding.noOneToInvite') : t('onboarding.teammatesCount', { filled, max: MAX_INVITES })}
        </p>
        <Button size="sm" variant="secondary" onClick={onSend} disabled={sending || filled === 0}>
          {sending ? WIZARD.SENDING : WIZARD.SEND_INVITES}
        </Button>
      </div>
    </div>
  );
}
