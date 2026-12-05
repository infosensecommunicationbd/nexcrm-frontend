import CompanyAvatar from './CompanyAvatar';

export default function CompanyLink({ company, onClick, compact = false }) {
  if (!company?.name) {
    return <span className="text-slate-300">--</span>;
  }

  const content = (
    <>
      <CompanyAvatar company={company} size={compact ? 24 : 32} />
      <span className="min-w-0 truncate font-medium text-slate-700">{company.name}</span>
    </>
  );

  if (!onClick) {
    return <span className="inline-flex max-w-full items-center gap-2">{content}</span>;
  }

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onClick(company);
      }}
      className="inline-flex max-w-full items-center gap-2 rounded-md text-left hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-100"
    >
      {content}
    </button>
  );
}
