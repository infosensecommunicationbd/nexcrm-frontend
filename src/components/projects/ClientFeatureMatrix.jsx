import { useTranslation } from 'react-i18next';
import { Select } from '../index';
import {
  PROJECT_CLIENT_FEATURES,
  clientFeatureLevelOptions,
  normalizeClientFeatureMap,
} from '../../constants/crmOptions';

/**
 * Per-feature client-sharing matrix. Each project feature (Updates, Files, Chat,
 * Tasks, Milestones, Notes, Comments) gets a level: Hidden / View / Interact.
 * `value` is the feature_permissions map; `onChange(nextMap)` gets the full map.
 */
export default function ClientFeatureMatrix({ value, onChange, disabled = false }) {
  const { t } = useTranslation('projects');
  const map = normalizeClientFeatureMap(value || {});

  const setLevel = (key, level) => onChange({ ...map, [key]: level });

  return (
    <div className="rounded-lg border border-slate-200 divide-y divide-slate-100">
      <div className="flex items-center justify-between px-3 py-2 bg-slate-50">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('fields.feature')}</span>
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('fields.clientAccess')}</span>
      </div>
      {PROJECT_CLIENT_FEATURES.map((feature) => (
        <div key={feature.key} className="flex items-center justify-between gap-3 px-3 py-2">
          <span className="text-sm text-slate-700">{feature.label}</span>
          <div className="w-44">
            <Select
              id={`feature-${feature.key}`}
              options={clientFeatureLevelOptions(feature)}
              value={map[feature.key]}
              disabled={disabled}
              onChange={(e) => setLevel(feature.key, e.target.value)}
            />
          </div>
        </div>
      ))}
      <p className="px-3 py-2 text-xs text-slate-400">
        {t('members.featureAccessNote')}
      </p>
    </div>
  );
}
