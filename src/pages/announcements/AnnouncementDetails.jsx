import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Badge, Card, LoadingState, EmptyState, ErrorState,
  RecordDetailShell, RecordMetaCard, InlineField,
} from '../../components';
import { formatDate } from '../../utils/formatters';
import announcementService from '../../services/announcementService';
import DynamicDetailFields from '../../components/custom-fields/DynamicDetailFields';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { getErrorMessage } from '../../utils/apiError';
import { useToast } from '../../components/ui/Toast';
import { saved } from '../../constants/messages';

const SEVERITY_VALUES = ['info', 'success', 'warning', 'critical'];
const SEVERITY_COLORS = { info: 'blue', success: 'green', warning: 'orange', critical: 'red' };
const AUDIENCE_VALUES = ['all', 'internal', 'organization', 'sales', 'support-agent', 'employee'];

const ICONS = {
  overview: 'M10.34 15.84c-.688-.06-1.386-.09-2.09-.09H7.5a4.5 4.5 0 110-9h.75c.704 0 1.402-.03 2.09-.09m0 9.18c.253.962.584 1.892.985 2.783.247.55.06 1.21-.463 1.511l-.657.38c-.551.318-1.26.117-1.527-.461a20.845 20.845 0 01-1.44-4.282m3.102.069a18.03 18.03 0 01-.59-4.59c0-1.586.205-3.124.59-4.59m0 9.18a23.848 23.848 0 018.835 2.535M10.34 6.66a23.847 23.847 0 008.835-2.535',
};

export default function AnnouncementDetails() {
  const { t } = useTranslation('marketing');
  const severityLabel = (v) => t(`enums.severity.${v}`, { defaultValue: v });
  const audienceLabel = (v) => t(`enums.audience.${v}`, { defaultValue: v });
  const severityOptions = SEVERITY_VALUES.map((v) => ({ value: v, label: severityLabel(v) }));
  const audienceOptions = AUDIENCE_VALUES.map((v) => ({ value: v, label: audienceLabel(v) }));
  const pinnedOptions = [{ value: '1', label: t('enums.pinnedStatus.pinned') }, { value: '0', label: t('enums.pinnedStatus.notPinned') }];
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [ann, setAnn] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchAnn = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError(null);
      const res = await announcementService.get(id);
      setAnn(res.data);
    } catch (err) {
      if (!silent) setError(getErrorMessage(err, { action: 'load', entity: 'the announcement' }));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchAnn(); }, [fetchAnn]);

  // The backend requires publish_date on every update, so include it unless it's
  // the field being edited.
  const saveField = async (field, value) => {
    const payload = { [field]: value === '' ? null : value };
    if (field !== 'publish_date') payload.publish_date = ann.publish_date ? String(ann.publish_date).slice(0, 10) : null;
    await announcementService.update(id, payload);
    await fetchAnn({ silent: true });
    toast.success(saved);
  };

  const handleDelete = async () => {
    const ok = await confirm({ title: t('announcementDetails.deleteConfirmTitle'), message: t('announcementDetails.deleteConfirmMessage'), confirmLabel: t('common:actions.delete'), variant: 'danger' });
    if (!ok) return;
    try { await announcementService.remove(id); navigate('/announcements'); }
    catch (err) { toast.error(getErrorMessage(err, { action: 'delete', entity: 'the announcement' })); }
  };

  if (loading) return <LoadingState />;
  if (error) return <ErrorState message={error} onRetry={fetchAnn} />;
  if (!ann) return <EmptyState title={t('announcementDetails.notFound')} />;

  const title = ann.title || (ann.images?.length ? t('announcements.imageAnnouncement') : t('announcements.untitled'));
  const badges = (
    <>
      <Badge color={SEVERITY_COLORS[ann.severity] || 'blue'}>{severityLabel(ann.severity)}</Badge>
      {ann.is_pinned ? <Badge color="yellow">{t('enums.pinnedStatus.pinned')}</Badge> : null}
    </>
  );
  const subtitle = <span>{audienceLabel(ann.audience)} · {ann.publish_date ? formatDate(ann.publish_date) : '—'}</span>;

  return (
    <>
      <RecordDetailShell
        pageTitle={title}
        title={title}
        badges={badges}
        subtitle={subtitle}
        onBack={() => navigate('/announcements')}
        backLabel={t('announcementDetails.backLabel')}
        menuItems={[{ label: t('announcementDetails.deleteMenu'), danger: true, onClick: handleDelete }]}
        tabs={[{ key: 'overview', label: t('campaignDetail.overviewTab'), icon: ICONS.overview }]}
        activeTab="overview"
        onTabChange={() => {}}
      >
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            <Card className="!p-3">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('announcementDetails.heading')}</h3>
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                <InlineField label={t('fields.title')} value={ann.title} onSave={(v) => saveField('title', v)} />
                <InlineField label={t('announcements.severityLabel')} value={ann.severity} options={severityOptions} display={() => <Badge color={SEVERITY_COLORS[ann.severity] || 'blue'}>{severityLabel(ann.severity)}</Badge>} onSave={(v) => saveField('severity', v)} />
                <InlineField label={t('announcements.audienceLabel')} value={ann.audience} options={audienceOptions} display={() => audienceLabel(ann.audience)} onSave={(v) => saveField('audience', v)} />
                <InlineField label={t('enums.pinnedStatus.pinned')} value={ann.is_pinned ? '1' : '0'} options={pinnedOptions} display={() => (ann.is_pinned ? t('enums.pinnedStatus.pinned') : t('enums.pinnedStatus.notPinned'))} onSave={(v) => saveField('is_pinned', v === '1')} />
                <InlineField label={t('announcements.publishDate')} value={ann.publish_date ? String(ann.publish_date).slice(0, 10) : ''} type="date" onSave={(v) => saveField('publish_date', v)} />
                <InlineField label={t('announcements.expiresOptional').replace(/\s*\(.*\)\s*$/, '')} value={ann.expires_at ? String(ann.expires_at).slice(0, 10) : ''} type="date" onSave={(v) => saveField('expires_at', v)} />
                <InlineField label={t('announcements.linkUrlOptional').replace(/\s*\(.*\)\s*$/, '')} value={ann.link_url} copyable onSave={(v) => saveField('link_url', v)} />
              </div>
              <div className="mt-3 border-t border-slate-100 pt-3">
                <InlineField label={t('fields.body')} value={ann.body} type="textarea" onSave={(v) => saveField('body', v)} />
              </div>
            </Card>

            {ann.images?.length ? (
              <Card className="!p-3">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t('announcementDetails.imagesHeading')} <span className="text-slate-400">({ann.images.length})</span></h3>
                <p className="mb-3 text-xs text-slate-400">{t('announcementDetails.manageImagesNote')}</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {ann.images.map((img) => (
                    <a key={img.id} href={img.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-slate-200">
                      <img src={img.url} alt={img.original_name || ''} className="aspect-[4/3] w-full object-cover" />
                    </a>
                  ))}
                </div>
              </Card>
            ) : null}

            <DynamicDetailFields
              entityType="announcement"
              record={ann}
              onSave={async (patch) => {
                await announcementService.update(id, {
                  publish_date: ann.publish_date ? String(ann.publish_date).slice(0, 10) : null,
                  custom_fields: { ...(ann.custom_fields || {}), ...patch },
                });
                await fetchAnn({ silent: true });
              }}
            />
          </div>
          <div className="space-y-3">
            <RecordMetaCard
              owner={ann.creator?.name}
              createdAt={ann.created_at}
              updatedAt={ann.updated_at}
            />
          </div>
        </div>
      </RecordDetailShell>
      <ConfirmDialogEl />
    </>
  );
}
