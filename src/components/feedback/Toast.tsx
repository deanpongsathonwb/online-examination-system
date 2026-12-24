import { UI } from '../../constants';
import { segmentThaiText } from '../../utils/textWrap';
import { useUiStore } from '../../stores/ui.store';
import type { AlertVariant } from '../../types/common.types';
import { AppIcon } from '../common/AppIcon';
import type { IconId } from '../../constants/icons';

const TOAST_STYLE: Record<AlertVariant, { bg: string; icon: IconId }> = {
  info: { bg: 'bg-slate-900 text-white', icon: 'info' },
  success: { bg: 'bg-emerald-700 text-white', icon: 'checkCircle' },
  warning: { bg: 'bg-amber-600 text-white', icon: 'alertTriangle' },
  danger: { bg: 'bg-rose-700 text-white', icon: 'alertCircle' },
};

export function ToastContainer() {
  const toasts = useUiStore((s) => s.toasts);
  const dismissToast = useUiStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed inset-x-4 bottom-4 sm:left-auto sm:right-4 sm:w-full sm:max-w-sm z-50 flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => {
        const style = TOAST_STYLE[toast.variant];
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-center justify-between gap-3 rounded-xl px-4 py-3 shadow-lg text-sm font-medium ${style.bg}`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AppIcon name={style.icon} className="w-4 h-4 shrink-0" />
              <span className="leading-snug">{segmentThaiText(toast.message)}</span>
            </div>
            <button
              type="button"
              tabIndex={-1}
              onClick={() => dismissToast(toast.id)}
              aria-label={UI.common.close}
              className="p-1 rounded-lg hover:bg-white/15 transition-colors shrink-0"
            >
              <AppIcon name="x" className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
