import type { ReactNode } from 'react';
import { UI } from '../../constants';
import type { IconId } from '../../constants/icons';
import { AppIcon } from '../common/AppIcon';

interface EmptyStateProps {
  icon?: IconId;
  title?: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({
  icon = 'folderOpen',
  title = UI.common.noData,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white py-12 px-6 text-center">
      <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
        <AppIcon name={icon} className="w-6 h-6" />
      </div>
      <h3 className="text-base font-semibold text-slate-800">{title}</h3>
      {description && <p className="text-sm text-slate-500 mt-1 max-w-md">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
