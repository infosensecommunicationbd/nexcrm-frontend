export default function DatePicker({
  label,
  id,
  value,
  onChange,
  error,
  required = false,
  className = '',
  ...props
}) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-900">
          {label}
          {required && <span className="ml-0.5 text-red-500">*</span>}
        </label>
      )}
      <input
        id={id}
        type="date"
        value={value || ''}
        onChange={onChange}
        className={`block h-11 w-full rounded-lg border px-3 py-2 text-base text-slate-900 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-0 md:h-9 md:text-sm ${
          error
            ? 'border-red-500 focus:ring-red-500'
            : 'border-slate-200 focus:border-primary-500 focus:ring-primary-500'
        }`}
        {...props}
      />
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}
