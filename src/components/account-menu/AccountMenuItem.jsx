export default function AccountMenuItem({
  icon,
  label,
  onClick,
  href,
  badge,
  subtitle,
  danger = false,
  className = '',
}) {
  const baseClass = `group flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-all duration-150 ${
    danger
      ? 'text-red-600 hover:bg-red-50'
      : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
  } ${className}`;

  const content = (
    <>
      {icon && (
        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors duration-150 ${
          danger
            ? 'bg-red-50 text-red-500'
            : 'bg-slate-50 text-slate-400 group-hover:bg-primary-50 group-hover:text-primary-600'
        }`}>
          {icon}
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate leading-tight">{label}</span>
        {subtitle && (
          <span className="truncate text-[11px] font-normal leading-tight text-slate-400">
            {subtitle}
          </span>
        )}
      </span>
      {badge && (
        <span className="shrink-0 rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary-600">
          {badge}
        </span>
      )}
    </>
  );

  if (href) {
    return (
      <a href={href} className={baseClass} onClick={onClick}>
        {content}
      </a>
    );
  }

  return (
    <button type="button" onClick={onClick} className={baseClass}>
      {content}
    </button>
  );
}
