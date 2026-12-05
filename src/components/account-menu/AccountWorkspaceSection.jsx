import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ROLES } from '../../constants/roles';
import workspaceService from '../../services/workspaceService';

export default function AccountWorkspaceSection({ userRole, onRequestEdit, refreshKey = 0 }) {
  const { t } = useTranslation('nav');
  const isAdmin = [ROLES.SUPER_ADMIN, ROLES.ORGANIZATION].includes(userRole);
  const [workspace, setWorkspace] = useState({ name: null, plan: null });

  useEffect(() => {
    workspaceService.get()
      .then((res) => {
        if (res?.data) setWorkspace({ name: res.data.name, plan: res.data.plan || null });
      })
      .catch(() => {});
  }, [refreshKey]);

  return (
    <div className="mx-3 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-100/80 text-primary-600">
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 21h16.5M4.5 3h15M5.25 3v18m13.5-18v18M9 6.75h1.5m-1.5 3h1.5m-1.5 3h1.5m3-6H15m-1.5 3H15m-1.5 3H15M9 21v-3.375c0-.621.504-1.125 1.125-1.125h3.75c.621 0 1.125.504 1.125 1.125V21" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold leading-tight text-slate-800">
            {workspace.name || t('account.workspace.default')}
          </p>
          <p className="mt-0.5 text-[11px] leading-tight text-slate-400">{workspace.plan || t('account.workspace.freePlan')}</p>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={() => onRequestEdit?.(workspace.name)}
            className="shrink-0 rounded-md p-1.5 text-slate-400 transition-all duration-150 hover:bg-white hover:text-primary-600 hover:shadow-sm"
            title={t('account.workspace.manage')}
            aria-label={t('account.workspace.manage')}
          >
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Zm0 0L19.5 7.125" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
