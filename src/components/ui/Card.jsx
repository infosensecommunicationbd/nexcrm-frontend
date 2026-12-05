export default function Card({ children, className = '' }) {
  return (
    <div className={`rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-sm ${className}`}>
      {children}
    </div>
  );
}
