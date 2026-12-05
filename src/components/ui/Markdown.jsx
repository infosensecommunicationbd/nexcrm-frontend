import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * Markdown — renders trusted Markdown (authored by super-admin in the Help
 * Center) with Tailwind/slate styling consistent with the rest of the app.
 *
 * react-markdown sanitizes by default (no raw HTML is rendered), so this is
 * safe to use for stored article bodies.
 */
const COMPONENTS = {
  h1: ({ node, ...props }) => (
    <h1 className="mt-6 mb-3 text-xl font-bold text-slate-900 first:mt-0" {...props} />
  ),
  h2: ({ node, ...props }) => (
    <h2 className="mt-6 mb-2 text-lg font-semibold text-slate-900 first:mt-0" {...props} />
  ),
  h3: ({ node, ...props }) => (
    <h3 className="mt-5 mb-2 text-base font-semibold text-slate-900 first:mt-0" {...props} />
  ),
  p: ({ node, ...props }) => (
    <p className="mb-3 leading-relaxed text-slate-700" {...props} />
  ),
  ul: ({ node, ...props }) => (
    <ul className="mb-3 list-disc space-y-1 ps-6 text-slate-700" {...props} />
  ),
  ol: ({ node, ...props }) => (
    // Numbering (incl. hierarchical 1 / 1.1 / 1.1.1) is owned by the
    // `.md-content ol` CSS counters in src/index.css.
    <ol className="mb-3 space-y-1 text-slate-700" {...props} />
  ),
  li: ({ node, ...props }) => <li className="leading-relaxed" {...props} />,
  a: ({ node, ...props }) => (
    <a className="text-primary-600 hover:underline" target="_blank" rel="noopener noreferrer" {...props} />
  ),
  strong: ({ node, ...props }) => <strong className="font-semibold text-slate-900" {...props} />,
  blockquote: ({ node, ...props }) => (
    <blockquote className="my-3 border-s-4 border-slate-200 ps-4 text-slate-600 italic" {...props} />
  ),
  code: ({ node, inline, ...props }) =>
    inline ? (
      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[0.85em] font-mono text-slate-800" {...props} />
    ) : (
      <code className="font-mono text-sm text-slate-800" {...props} />
    ),
  pre: ({ node, ...props }) => (
    <pre className="mb-3 overflow-x-auto rounded-lg bg-slate-900 p-4 text-sm text-slate-100" {...props} />
  ),
  hr: ({ node, ...props }) => <hr className="my-5 border-slate-100" {...props} />,
  table: ({ node, ...props }) => (
    <div className="mb-3 overflow-x-auto">
      <table className="w-full border-collapse text-sm" {...props} />
    </div>
  ),
  th: ({ node, ...props }) => (
    <th className="border border-slate-200 bg-slate-50 px-3 py-2 text-start font-semibold text-slate-700" {...props} />
  ),
  td: ({ node, ...props }) => (
    <td className="border border-slate-200 px-3 py-2 text-slate-700" {...props} />
  ),
};

export default function Markdown({ children = '', className = '' }) {
  return (
    <div className={`md-content text-sm ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={COMPONENTS}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
