import { useNavigate } from 'react-router-dom';
import BackButton from '../../components/ui/BackButton';
import { LABELS } from '../../constants/labels';

export default function ComingSoonPage({ title, description }) {
  const navigate = useNavigate();

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-md text-center">
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-primary-50">
          <svg className="h-10 w-10 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>

        <h2 className="mb-2 text-2xl font-bold text-slate-900">
          {title || LABELS.COMING_SOON_TITLE}
        </h2>
        <p className="mb-6 text-slate-500">
          {description || LABELS.COMING_SOON_DESCRIPTION}
        </p>

        <div className="flex items-center justify-center">
          <BackButton onClick={() => navigate(-1)} label={LABELS.COMING_SOON_BACK || 'Back'} />
        </div>
      </div>
    </div>
  );
}
