import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, Input, Select, Textarea } from '../../components';
import UserAvatar from '../../components/ui/UserAvatar';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import ImageCropModal from '../../components/media/ImageCropModal';
import { timezoneOptionsFor } from '../../constants/timezones';
import { languageOptionsFor } from '../../constants/languages';
import LanguageSwitcher from '../../components/LanguageSwitcher';
import useAuth from '../../hooks/useAuth';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { isValidPhone, PHONE_ERROR } from '../../utils/phone';
import { useRegisterSettingsSave } from './settingsSaveContext';
import api from '../../services/api';

const EMPTY_PROFILE = {
  name: '',
  email: '',
  phone: '',
  address_line: '',
  city: '',
  state: '',
  country: '',
  postal_code: '',
  bio: '',
  timezone: '',
  language: '',
};

function profileFromUser(user) {
  if (!user) return { ...EMPTY_PROFILE };
  return {
    name: user.name || '',
    email: user.email || '',
    phone: user.phone || '',
    address_line: user.address_line || '',
    city: user.city || '',
    state: user.state || '',
    country: user.country || '',
    postal_code: user.postal_code || '',
    bio: user.bio || '',
    timezone: user.timezone || '',
    language: user.language || '',
  };
}

function AvatarEditor({ name, email, avatarUrl, uploading, onPickFile, onRemove }) {
  const { t } = useTranslation('settings');
  const fileInputRef = useRef(null);

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      onPickFile(file);
    }
    // Reset so picking the same file again re-triggers change
    e.target.value = '';
  };

  return (
    <div className="flex items-center gap-4">
      <div className="relative">
        <UserAvatar
          user={{ name, avatar_url: avatarUrl }}
          size={80}
          className="shadow-sm ring-4 ring-primary-100"
        />
        <button
          type="button"
          onClick={handleClick}
          disabled={uploading}
          className="absolute -bottom-1 -end-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-primary-600 text-white shadow-sm transition-colors hover:bg-primary-700 disabled:opacity-50"
          title={t('profile.changePhoto')}
          aria-label={t('profile.changePhoto')}
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 0 1 5.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 0 0-1.134-.175 2.31 2.31 0 0 1-1.64-1.055l-.822-1.316a2.192 2.192 0 0 0-1.736-1.039 48.774 48.774 0 0 0-5.232 0 2.192 2.192 0 0 0-1.736 1.039l-.821 1.316Z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0ZM18.75 10.5h.008v.008h-.008V10.5Z" />
          </svg>
        </button>
      </div>

      <div className="flex flex-1 flex-col gap-2">
        <div>
          <p className="text-sm font-medium text-slate-900">{name || email || t('profile.userFallback')}</p>
          <p className="text-xs text-slate-500">{email}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={handleClick} disabled={uploading}>
            {uploading ? t('profile.uploading') : avatarUrl ? t('profile.changePhoto') : t('profile.uploadPhoto')}
          </Button>
          {avatarUrl && (
            <Button type="button" size="sm" variant="secondary" onClick={onRemove} disabled={uploading}>
              {t('common:actions.remove')}
            </Button>
          )}
        </div>
        <p className="text-[11px] text-slate-400">{t('profile.photoHint')}</p>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        onChange={handleFileChange}
        className="hidden"
      />
    </div>
  );
}

export default function ProfileTab() {
  const { t } = useTranslation('settings');
  const { user, checkAuth } = useAuth();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();

  const [profileForm, setProfileForm] = useState(() => profileFromUser(user));
  const [profileErrors, setProfileErrors] = useState({});
  const [profileSaving, setProfileSaving] = useState(false);

  const [avatarUploading, setAvatarUploading] = useState(false);
  const [cropFile, setCropFile] = useState(null);

  useEffect(() => {
    setProfileForm(profileFromUser(user));
  }, [user]);

  const onProfileChange = (e) => {
    const { name, value } = e.target;
    setProfileForm((prev) => ({ ...prev, [name]: value }));
    setProfileErrors((prev) => (prev[name] ? { ...prev, [name]: undefined } : prev));
  };

  const onProfileSubmit = async (e) => {
    e?.preventDefault();
    if (!isValidPhone(profileForm.phone)) {
      setProfileErrors((prev) => ({ ...prev, phone: PHONE_ERROR }));
      return;
    }
    setProfileSaving(true);
    try {
      await api.put('/settings/profile', profileForm);
      setProfileErrors({});
      toast.success(t('profile.updated'));
      await checkAuth();
    } catch (err) {
      // Bind per-field 422s (duplicate email, bad timezone…) to their inputs.
      setProfileErrors(getFieldErrors(err));
      toast.error(getErrorMessage(err, { action: 'update', entity: 'profile' }));
    } finally {
      setProfileSaving(false);
    }
  };

  const onProfileReset = () => {
    setProfileForm(profileFromUser(user));
    setProfileErrors({});
  };

  // Surface Save in the shared Settings header (top-right).
  useRegisterSettingsSave(onProfileSubmit, { saving: profileSaving });

  const onAvatarPick = async (file) => {
    if (file.size > 2 * 1024 * 1024) {
      toast.error(t('profile.imageTooLarge'));
      return;
    }
    setAvatarUploading(true);
    try {
      const formData = new FormData();
      formData.append('avatar', file);
      await api.post('/settings/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(t('profile.photoUpdated'));
      await checkAuth();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'profile photo' }));
    } finally {
      setAvatarUploading(false);
    }
  };

  const onAvatarRemove = async () => {
    const ok = await confirm({
      title: t('profile.removePhotoTitle'),
      message: t('profile.removePhotoMessage'),
      confirmLabel: t('common:actions.remove'),
      variant: 'danger',
      requireText: false,
    });
    if (!ok) return;
    setAvatarUploading(true);
    try {
      await api.delete('/settings/avatar');
      toast.success(t('profile.photoRemoved'));
      await checkAuth();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'profile photo' }));
    } finally {
      setAvatarUploading(false);
    }
  };

  return (
    <div className="w-full space-y-4">
      <ConfirmDialogEl />
      {/* Personal Info */}
      <Card>
        <h3 className="mb-3 text-sm font-semibold text-slate-900">{t('profile.personalInfo')}</h3>

        <div className="mb-6">
          <AvatarEditor
            name={profileForm.name}
            email={profileForm.email}
            avatarUrl={user?.avatar_url}
            uploading={avatarUploading}
            onPickFile={(file) => setCropFile(file)}
            onRemove={onAvatarRemove}
          />
          <ImageCropModal
            open={!!cropFile}
            file={cropFile}
            busy={avatarUploading}
            onCancel={() => setCropFile(null)}
            onCropped={async (croppedFile) => {
              await onAvatarPick(croppedFile);
              setCropFile(null);
            }}
          />
          {user?.role?.name && (
            <span className="mt-3 inline-flex items-center rounded-full bg-primary-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-700">
              {user.role.name}
            </span>
          )}
        </div>

        <form onSubmit={onProfileSubmit} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Input
              label={t('profile.fullName')}
              id="name"
              name="name"
              value={profileForm.name}
              onChange={onProfileChange}
              error={profileErrors.name}
              required
            />
            <Input
              label={t('profile.email')}
              id="email"
              name="email"
              type="email"
              value={profileForm.email}
              onChange={onProfileChange}
              error={profileErrors.email}
              required
            />
            <Input
              label={t('profile.phone')}
              id="phone"
              name="phone"
              type="tel"
              placeholder="+1 (555) 000-0000"
              value={profileForm.phone}
              onChange={onProfileChange}
              error={profileErrors.phone}
            />
            <Select
              label={t('profile.timezone')}
              id="timezone"
              name="timezone"
              placeholder={t('profile.selectTimezone')}
              value={profileForm.timezone}
              onChange={onProfileChange}
              searchable
              options={timezoneOptionsFor(profileForm.timezone)}
            />
            <Select
              label={t('common:language.label')}
              id="language"
              name="language"
              placeholder={t('profile.selectLanguage')}
              value={profileForm.language}
              onChange={onProfileChange}
              searchable
              options={languageOptionsFor(profileForm.language)}
            />
          </div>

          {/* App (UI) language — distinct from the profile language above:
              switches the whole interface via LanguageSwitcher and mirrors
              to ui_preferences. */}
          <div className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-1.5">
            <span className="text-sm font-medium text-slate-700">{t('common:language.appLanguage')}</span>
            <LanguageSwitcher />
          </div>

          <Textarea
            label={t('profile.bio')}
            id="bio"
            name="bio"
            rows={3}
            value={profileForm.bio}
            onChange={onProfileChange}
            placeholder={t('profile.bioPlaceholder')}
          />

          <div className="border-t border-slate-100 pt-4">
            <h4 className="mb-3 text-sm font-semibold text-slate-800">{t('profile.address')}</h4>
            <div className="space-y-4">
              <Input
                label={t('profile.streetAddress')}
                id="address_line"
                name="address_line"
                value={profileForm.address_line}
                onChange={onProfileChange}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                <Input
                  label={t('profile.city')}
                  id="city"
                  name="city"
                  value={profileForm.city}
                  onChange={onProfileChange}
                />
                <Input
                  label={t('profile.state')}
                  id="state"
                  name="state"
                  value={profileForm.state}
                  onChange={onProfileChange}
                />
                <Input
                  label={t('profile.country')}
                  id="country"
                  name="country"
                  value={profileForm.country}
                  onChange={onProfileChange}
                />
                <Input
                  label={t('profile.postalCode')}
                  id="postal_code"
                  name="postal_code"
                  value={profileForm.postal_code}
                  onChange={onProfileChange}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 border-t border-slate-100 pt-4">
            <Button type="button" variant="secondary" onClick={onProfileReset} disabled={profileSaving}>
              {t('common:actions.reset')}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
