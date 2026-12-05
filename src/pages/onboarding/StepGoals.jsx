import { Glyph, goalDescription, goalIcon } from './wizardShared';

/**
 * Step 2 — multi-select goal cards. Each card is a toggle button (role="checkbox")
 * so keyboard + screen-reader users get the same affordance as the visual tick.
 */
export default function StepGoals({ goals, selected, error, onToggle }) {
  return (
    <div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {(goals || []).map((goal) => {
          const active = selected.includes(goal.key);
          return (
            <button
              key={goal.key}
              type="button"
              role="checkbox"
              aria-checked={active}
              onClick={() => onToggle(goal.key)}
              className={`group flex items-start gap-3 rounded-lg border p-3 text-start transition-colors focus:outline-none focus:ring-2 focus:ring-primary-200 ${
                active
                  ? 'border-primary-500 bg-primary-50/70'
                  : 'border-slate-200 bg-white hover:border-primary-200 hover:bg-primary-50/40'
              }`}
            >
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                  active ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-500 group-hover:bg-primary-100 group-hover:text-primary-600'
                }`}
              >
                <Glyph d={goalIcon(goal.key)} className="h-[18px] w-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-900">{goal.label}</span>
                <span className="mt-0.5 block text-xs text-slate-500">{goalDescription(goal.key)}</span>
              </span>
              <span
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                  active ? 'border-primary-600 bg-primary-600 text-white' : 'border-slate-300 bg-white text-transparent'
                }`}
                aria-hidden="true"
              >
                <Glyph d="M5 13l4 4L19 7" className="h-3.5 w-3.5" strokeWidth={3} />
              </span>
            </button>
          );
        })}
      </div>
      {error ? <p className="mt-2 text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
