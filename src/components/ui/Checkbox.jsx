import { forwardRef } from 'react';

function Checkbox({ checked = false, indeterminate = false, onChange, onClick, 'aria-label': ariaLabel, className = '', ...props }, ref) {
  const isChecked = checked || indeterminate;

  return (
    <button
      ref={ref}
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : checked}
      aria-label={ariaLabel}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
        onChange?.({ target: { checked: !checked } });
      }}
      className={`
        relative flex items-center justify-center w-[18px] h-[18px] rounded-[4px] border-[1.5px] transition-all duration-150 flex-shrink-0
        focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:ring-offset-1
        before:absolute before:-inset-3 before:content-[''] md:before:hidden
        ${isChecked
          ? 'bg-primary-600 border-primary-600 hover:bg-primary-700 hover:border-primary-700'
          : 'bg-white border-slate-300 hover:border-primary-400'
        }
        ${className}
      `}
      {...props}
    >
      {indeterminate ? (
        <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 10 10">
          <path d="M2 5h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ) : checked ? (
        <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 10 10">
          <path d="M1.5 5.5L3.5 7.5L8.5 2.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      ) : null}
    </button>
  );
}

export default forwardRef(Checkbox);
