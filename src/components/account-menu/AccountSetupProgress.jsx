import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import workspaceService from '../../services/workspaceService';
import Modal from '../ui/Modal';

/* ── Inline icons (Heroicons-style; the app has no icon dependency) ── */
function Glyph({ d, className = 'h-[18px] w-[18px]', strokeWidth = 1.7 }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" strokeWidth={strokeWidth} stroke="currentColor" aria-hidden="true">
      {Array.isArray(d) ? d.map((p) => <path key={p} strokeLinecap="round" strokeLinejoin="round" d={p} />)
        : <path strokeLinecap="round" strokeLinejoin="round" d={d} />}
    </svg>
  );
}
const IconCamera = (p) => <Glyph {...p} d={['M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.9 47.9 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.8 48.8 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z', 'M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0Z']} />;
const IconUser = (p) => <Glyph {...p} d={['M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z', 'M4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.9 17.9 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z']} />;
const IconLink = (p) => <Glyph {...p} d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244" />;
const IconCalendar = (p) => <Glyph {...p} d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5" />;
const IconSparkles = (p) => <Glyph {...p} d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09Z" />;

// Presentation-only metadata per step (the API sends id/label/href/done/bonus).
// `desc` is a short "why it matters" line shown under each step's label.
const IconUsers = (p) => <Glyph {...p} d="M18 18.72a9.094 9.094 0 0 0 3.741-.479 3 3 0 0 0-4.682-2.72m.94 3.198.001.031c0 .225-.012.447-.037.666A11.944 11.944 0 0 1 12 21c-2.17 0-4.207-.576-5.963-1.584A6.062 6.062 0 0 1 6 18.719m12 0a5.971 5.971 0 0 0-.941-3.197m0 0A5.995 5.995 0 0 0 12 12.75a5.995 5.995 0 0 0-5.058 2.772m0 0a3 3 0 0 0-4.681 2.72 8.986 8.986 0 0 0 3.74.477m.94-3.197a5.971 5.971 0 0 0-.94 3.197M15 6.75a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm6 3a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Zm-13.5 0a2.25 2.25 0 1 1-4.5 0 2.25 2.25 0 0 1 4.5 0Z" />;
const IconBuilding = (p) => <Glyph {...p} d="M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21" />;
const IconTrend = (p) => <Glyph {...p} d="M2.25 18 9 11.25l4.306 4.306a11.95 11.95 0 0 1 5.814-5.518l2.74-1.22m0 0-5.94-2.281m5.94 2.28-2.28 5.941" />;
const IconFolder = (p) => <Glyph {...p} d="M2.25 12.75V12A2.25 2.25 0 0 1 4.5 9.75h15A2.25 2.25 0 0 1 21.75 12v.75m-8.69-6.44-2.12-2.12a1.5 1.5 0 0 0-1.061-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.379a1.5 1.5 0 0 1-1.06-.44Z" />;
const IconCheckList = (p) => <Glyph {...p} d="M9 12.75 11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 0 1-1.043 3.296 3.745 3.745 0 0 1-3.296 1.043A3.745 3.745 0 0 1 12 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 0 1-3.296-1.043 3.745 3.745 0 0 1-1.043-3.296A3.745 3.745 0 0 1 3 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 0 1 1.043-3.296 3.746 3.746 0 0 1 3.296-1.043A3.746 3.746 0 0 1 12 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 0 1 3.296 1.043 3.746 3.746 0 0 1 1.043 3.296A3.745 3.745 0 0 1 21 12Z" />;
const IconTicket = (p) => <Glyph {...p} d="M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.375 5.25c-.621 0-1.125.504-1.125 1.125v3.026a2.999 2.999 0 0 1 0 5.198v3.026c0 .621.504 1.125 1.125 1.125h17.25c.621 0 1.125-.504 1.125-1.125v-3.026a2.999 2.999 0 0 1 0-5.198V6.375c0-.621-.504-1.125-1.125-1.125H3.375Z" />;
const IconMail = (p) => <Glyph {...p} d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75" />;
const IconMegaphone = (p) => <Glyph {...p} d="M10.34 15.84c-.688-.06-1.386-.09-2.09-.09H7.5a4.5 4.5 0 1 1 0-9h.75c.704 0 1.402-.03 2.09-.09m0 9.18c.253.962.584 1.892.985 2.783.247.55.06 1.21-.463 1.511l-.657.38c-.551.318-1.26.117-1.527-.461a20.845 20.845 0 0 1-1.44-4.282m3.102.069a18.03 18.03 0 0 1-.59-4.59c0-1.586.205-3.124.59-4.59m0 9.18a23.848 23.848 0 0 1 8.835 2.535M10.34 6.66a23.847 23.847 0 0 0 8.835-2.535m0 0A23.74 23.74 0 0 0 18.795 3m.38 1.125a23.91 23.91 0 0 1 1.014 5.395m-1.014 8.855c-.118.38-.245.754-.38 1.125m.38-1.125a23.91 23.91 0 0 0 1.014-5.395m0-3.46c.495.413.811 1.035.811 1.73 0 .695-.316 1.317-.811 1.73m0-3.46a24.347 24.347 0 0 1 0 3.46" />;
const IconIdCard = (p) => <Glyph {...p} d="M15 9h3.75M15 12h3.75M15 15h3.75M4.5 19.5h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Zm6-10.125a1.875 1.875 0 1 1-3.75 0 1.875 1.875 0 0 1 3.75 0Zm1.294 6.336a6.721 6.721 0 0 1-3.17.789 6.721 6.721 0 0 1-3.168-.789 3.376 3.376 0 0 1 6.338 0Z" />;
const IconQuote = (p) => <Glyph {...p} d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />;
const IconClock = (p) => <Glyph {...p} d="M12 6v6h4.5m4.5 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />;
const IconUserPlus = (p) => <Glyph {...p} d="M18 7.5v3m0 0v3m0-3h3m-3 0h-3m-2.25-4.125a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0ZM3 19.235v-.11a6.375 6.375 0 0 1 12.75 0v.109A12.318 12.318 0 0 1 9.374 21c-2.331 0-4.512-.645-6.374-1.766Z" />;
const IconForm = (p) => <Glyph {...p} d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 0 0 2.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 0 0-1.123-.08M15.75 18H18M8.25 8.25V6.108c0-1.135.845-2.098 1.976-2.192a48.424 48.424 0 0 1 1.123-.08M8.25 8.25H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25Z" />;
const IconSwatch = (p) => <Glyph {...p} d="M4.098 19.902a3.75 3.75 0 0 0 5.304 0l6.401-6.402M6.75 21A3.75 3.75 0 0 1 3 17.25V4.125C3 3.504 3.504 3 4.125 3h5.25c.621 0 1.125.504 1.125 1.125v4.072M6.75 21a3.75 3.75 0 0 0 3.75-3.75V8.197M6.75 21h13.125c.621 0 1.125-.504 1.125-1.125v-5.25c0-.621-.504-1.125-1.125-1.125h-4.072M10.5 8.197l2.88-2.88c.438-.439 1.15-.439 1.59 0l3.712 3.713c.44.44.44 1.152 0 1.59l-2.879 2.88M6.75 17.25h.008v.008H6.75v-.008Z" />;
const IconFlag = (p) => <Glyph {...p} d="M3 3v1.5M3 21v-6m0 0 2.77-.693a9 9 0 0 1 6.208.682l.108.054a9 9 0 0 0 6.086.71l3.114-.732a48.524 48.524 0 0 1-.005-10.499l-3.11.732a9 9 0 0 1-6.085-.711l-.108-.054a9 9 0 0 0-6.208-.682L3 4.5M3 15V4.5" />;

// Presentation-only metadata per step (the API sends id/label/href/done/bonus,
// and for getting_started rows also description/recommended). `desc` is the
// fallback "why it matters" line when the API sends no description.
const STEP_META = {
  profile_photo: { descKey: 'account.setup.steps.profilePhoto', Icon: IconCamera },
  profile_info: { descKey: 'account.setup.steps.profileInfo', Icon: IconUser },
  google: { descKey: 'account.setup.steps.google', Icon: IconLink },
  meeting_link: { descKey: 'account.setup.steps.meetingLink', Icon: IconCalendar },
  todo_app: { descKey: 'account.setup.steps.todoApp', Icon: IconSparkles },
  // Getting Started (org-scoped, tailored by the onboarding wizard's goals)
  add_contacts: { Icon: IconUsers },
  add_company: { Icon: IconBuilding },
  create_deal: { Icon: IconTrend },
  create_project: { Icon: IconFolder },
  create_task: { Icon: IconCheckList },
  open_ticket: { Icon: IconTicket },
  invite_team: { Icon: IconUsers },
  connect_gmail: { Icon: IconMail },
  create_campaign: { Icon: IconMegaphone },
  add_employee: { Icon: IconIdCard },
  create_quote: { Icon: IconQuote },
  log_time: { Icon: IconClock },
  invite_client: { Icon: IconUserPlus },
  create_form: { Icon: IconForm },
  set_up_brand: { Icon: IconSwatch },
  add_holidays: { Icon: IconCalendar },
  create_goal: { Icon: IconFlag },
};

/** A setup step's icon (shared with the Dashboard setup card). */
export function StepIcon({ id, className }) {
  const Icon = STEP_META[id]?.Icon || IconUser;
  return <Icon className={className} />;
}

/**
 * Order a Getting Started list for display: recommended & not done first, then
 * the other open steps, then everything already done. Stable within each group.
 */
export function orderGettingStarted(steps = []) {
  const rank = (s) => (s.done ? 2 : s.recommended ? 0 : 1);
  return [...steps].sort((a, b) => rank(a) - rank(b));
}

function SuccessCheck({ className = 'h-5 w-5' }) {
  return <Glyph className={className} strokeWidth={1.8} d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />;
}

function StepRow({ step, onNavigate }) {
  const { t } = useTranslation('nav');
  const meta = STEP_META[step.id] || {};
  const Icon = meta.Icon || IconUser;
  const done = !!step.done;
  const actionable = !done && !!step.href;
  const Wrapper = actionable ? 'button' : 'div';
  const tile = done
    ? 'bg-emerald-50 text-emerald-600'
    : step.bonus ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-500';

  return (
    <Wrapper
      type={actionable ? 'button' : undefined}
      onClick={actionable ? () => onNavigate(step.href) : undefined}
      className={`group flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
        done
          ? 'border-slate-100 bg-slate-50/60'
          : 'border-slate-200 bg-white hover:border-primary-200 hover:bg-primary-50/40'
      }`}
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tile}`}>
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className={`block truncate text-sm font-medium ${done ? 'text-slate-500' : 'text-slate-900'}`}>{step.label}</span>
          {!done && step.recommended ? (
            <span className="shrink-0 rounded-full bg-primary-50 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-primary-600">{t('account.setup.recommended')}</span>
          ) : null}
        </span>
        <span className="mt-0.5 block truncate text-xs text-slate-500">{done ? t('account.setup.done') : (step.description || (meta.descKey ? t(meta.descKey) : meta.desc))}</span>
      </span>
      {actionable ? (
        <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-primary-600">
          {t('account.setup.setUp')}
          <Glyph className="h-4 w-4 transition-transform group-hover:translate-x-0.5" strokeWidth={2} d="m8.25 4.5 7.5 7.5-7.5 7.5" />
        </span>
      ) : done ? (
        <SuccessCheck className="h-5 w-5 shrink-0 text-emerald-500" />
      ) : null}
    </Wrapper>
  );
}

/**
 * The "Complete Your Setup" progress widget shown in the account dropdown.
 * This is the TRIGGER only — it fetches the per-user setup progress, renders the
 * mini progress bar, and on click hands the data up via `onView` so the parent
 * can open <SetupChecklistModal> as a sibling of the dropdown popover. (Rendering
 * the modal inside the popover made its buttons unclickable — the popover's
 * outside-click closed the modal before the click landed.)
 */
export default function AccountSetupProgress({ onView }) {
  const { t } = useTranslation('nav');
  const [data, setData] = useState({ progress: 0, completed: 0, total: 4, steps: [] });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    workspaceService.setupProgress()
      .then((res) => { if (alive && res?.data) setData(res.data); })
      .catch(() => {})
      .finally(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, []);

  const clamped = Math.min(100, Math.max(0, data.progress || 0));
  const allDone = loaded && clamped >= 100;
  const remaining = Math.max(0, (data.total || 0) - (data.completed || 0));
  const bonusLeft = (data.steps || []).some((b) => b.bonus && !b.done);

  return (
    <button
      type="button"
      onClick={() => onView?.(data)}
      aria-label={!loaded ? t('account.setup.loadingAria') : allDone ? t('account.setup.completeAria') : t('account.setup.percentAria', { percent: clamped })}
      className="group mx-3 w-[calc(100%-1.5rem)] rounded-xl border border-slate-100 bg-gradient-to-br from-slate-50/80 to-white p-3 text-left transition-all duration-150 hover:border-primary-200 hover:from-primary-50/50 hover:shadow-sm active:scale-[0.99]"
    >
      {!loaded ? (
        <>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[13px] font-semibold text-slate-800">{t('account.setup.title')}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full w-1/3 animate-pulse rounded-full bg-slate-200" />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400">{t('account.setup.checking')}</p>
        </>
      ) : allDone ? (
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <SuccessCheck className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-slate-800">{t('account.setup.allSet')}</p>
            <p className="text-[11px] text-slate-500">{bonusLeft ? t('account.setup.bonusWaiting') : t('account.setup.workspaceReady')}</p>
          </div>
        </div>
      ) : (
        <>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[13px] font-semibold text-slate-800">{t('account.setup.title')}</span>
            <span className="rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-primary-600">
              {clamped}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={clamped}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary-400 to-primary-600 transition-all duration-700 ease-out"
              style={{ width: `${clamped}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            {t('account.setup.stepsLeft', { count: remaining })}
          </p>
        </>
      )}
    </button>
  );
}

/**
 * The setup checklist modal. Rendered as a SIBLING of the account popover (not
 * inside it) so its action buttons stay clickable and actually navigate.
 * `data` null ⇒ closed.
 */
export function SetupChecklistModal({ data, onClose, onNavigate }) {
  const { t } = useTranslation('nav');
  const clamped = Math.min(100, Math.max(0, data?.progress || 0));
  const completed = data?.completed || 0;
  const total = data?.total || 4;
  const allDone = clamped >= 100;
  const coreSteps = (data?.steps || []).filter((s) => !s.bonus);
  const bonusSteps = (data?.steps || []).filter((s) => s.bonus);
  const bonusLeft = bonusSteps.some((b) => !b.done);
  // Org-scoped Getting Started checklist (recommended steps lead the list).
  const gettingStarted = orderGettingStarted(data?.getting_started || []);
  const gsProgress = data?.getting_started_progress || null;
  const gsDone = gsProgress?.completed ?? gettingStarted.filter((s) => s.done).length;
  const gsTotal = gsProgress?.total ?? gettingStarted.length;

  return (
    <Modal isOpen={!!data} onClose={onClose} title={t('account.setup.checklist')} size="md">
      {allDone ? (
        <div className="mb-4 flex items-center gap-3 rounded-xl border border-emerald-100 bg-emerald-50/60 px-4 py-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <SuccessCheck className="h-6 w-6" />
          </span>
          <div>
            <p className="text-sm font-semibold text-slate-900">{t('account.setup.allSetTitle')}</p>
            <p className="text-xs text-slate-600">
              {bonusLeft ? t('account.setup.workspaceReadyBonus') : t('account.setup.workspaceFullySet')}
            </p>
          </div>
        </div>
      ) : (
        <div className="mb-4">
          <div className="mb-1.5 flex items-end justify-between">
            <p className="text-sm text-slate-600">
              {t('account.setup.stepsComplete', { completed, total })}
            </p>
            <span className="text-sm font-bold tabular-nums text-primary-600">{clamped}%</span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={clamped}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary-400 to-primary-600 transition-all duration-700 ease-out"
              style={{ width: `${clamped}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">{t('account.setup.finishHint')}</p>
        </div>
      )}

      {gettingStarted.length > 0 && (
        <>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-primary-600">{t('account.setup.gettingStarted')}</span>
            <span className="text-[11px] tabular-nums text-slate-500">{t('account.setup.doneCount', { done: gsDone, total: gsTotal })}</span>
          </div>
          <div className="space-y-2">
            {gettingStarted.map((s) => <StepRow key={s.id} step={s} onNavigate={onNavigate} />)}
          </div>
          <div className="my-3 flex items-center gap-2">
            <span className="h-px flex-1 bg-slate-100" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{t('account.setup.yourAccount')}</span>
            <span className="h-px flex-1 bg-slate-100" />
          </div>
        </>
      )}

      <div className="space-y-2">
        {coreSteps.map((s) => <StepRow key={s.id} step={s} onNavigate={onNavigate} />)}
      </div>

      {bonusSteps.length > 0 && (
        <>
          <div className="my-3 flex items-center gap-2">
            <span className="h-px flex-1 bg-slate-100" />
            <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-600">{t('account.setup.bonus')}</span>
            <span className="h-px flex-1 bg-slate-100" />
          </div>
          <div className="space-y-2">
            {bonusSteps.map((s) => <StepRow key={s.id} step={s} onNavigate={onNavigate} />)}
          </div>
        </>
      )}
    </Modal>
  );
}
