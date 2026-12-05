import { useNavigate } from 'react-router-dom';
import PageHeader from '../../../components/ui/PageHeader';
import BackButton from '../../../components/ui/BackButton';
import Button from '../../../components/ui/Button';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../../constants/routes';
import MarkAttendanceForm from './MarkAttendanceForm';

export default function MarkAttendance() {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const navigate = useNavigate();
  return (
    <div>
      <PageHeader
        title={t('attendance.markAttendance')}
        description={t('attendance.recordDescription')}
        leftActions={<BackButton onClick={() => navigate(ROUTES.HR_ATTENDANCE)} label={t('attendance.title')} />}
        actions={<Button variant="secondary" size="sm" onClick={() => navigate(ROUTES.HR_ATTENDANCE)}>{tc('actions.cancel')}</Button>}
      />
      <MarkAttendanceForm
        onSuccess={() => navigate(ROUTES.HR_ATTENDANCE)}
        onCancel={() => navigate(ROUTES.HR_ATTENDANCE)}
      />
    </div>
  );
}
