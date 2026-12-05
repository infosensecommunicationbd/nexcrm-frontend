import Tooltip from '../ui/Tooltip';

/**
 * A single round header action: an icon button with a small label underneath.
 * Shared across record detail headers (Contact, Company, Lead, Deal) via
 * RecordActionBar so every page renders the same compact action cluster.
 */
export default function CircleActionButton({ icon, label, onClick, disabled = false, title }) {
  const tip = title || label;

  return (
    <div className="flex flex-col items-center gap-1">
      <Tooltip title={tip}>
        <button
          type="button"
          onClick={onClick}
          disabled={disabled}
          className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors md:h-8 md:w-8 ${
            disabled
              ? 'bg-slate-50 text-slate-300 cursor-not-allowed'
              : 'bg-slate-100 text-slate-600 hover:bg-primary-600 hover:text-white'
          }`}
          aria-label={label}
        >
          {icon}
        </button>
      </Tooltip>
      <span className="text-[11px] font-medium text-slate-500">{label}</span>
    </div>
  );
}
