import type { AlertVariant } from '../../types/common.types';
import { AppIcon } from '../common/AppIcon';
import type { IconId } from '../../constants/icons';

interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  message: string;
  className?: string;
}

const VARIANT_STYLES: Record<AlertVariant, { container: string; icon: IconId }> = {
  info: {
    container: 'bg-blue-50 border-blue-200 text-blue-800',
    icon: 'info',
  },
  success: {
    container: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    icon: 'checkCircle',
  },
  warning: {
    container: 'bg-amber-50 border-amber-200 text-amber-800',
    icon: 'alertTriangle',
  },
  danger: {
    container: 'bg-rose-50 border-rose-200 text-rose-800',
    icon: 'alertCircle',
  },
};

export function Alert({ variant = 'info', title, message, className = '' }: AlertProps) {
  const style = VARIANT_STYLES[variant];
  return (
    <div
      role="alert"
      className={`flex items-start gap-3 rounded-xl border p-4 text-sm select-text cursor-default ${style.container} ${className}`}
    >
      <AppIcon name={style.icon} className="w-5 h-5 shrink-0 mt-0.5" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        <p className="leading-relaxed">{message}</p>
      </div>
    </div>
  );
}
