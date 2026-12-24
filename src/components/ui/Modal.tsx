import { useEffect, useRef, type ReactNode } from 'react';
import { UI } from '../../constants';
import { wasKeyboardInteraction } from '../../utils/focusModality';
import { segmentThaiText } from '../../utils/textWrap';
import { AppIcon } from '../common/AppIcon';

let openModalCount = 0;
let lockedScrollY = 0;

function lockBackgroundScroll(): void {
  if (openModalCount === 0) {
    lockedScrollY = window.scrollY;
    document.body.style.position = 'fixed';
    document.body.style.top = `-${lockedScrollY}px`;
    document.body.style.left = '0';
    document.body.style.right = '0';
    document.body.style.overflow = 'hidden';
  }
  openModalCount += 1;
}

function unlockBackgroundScroll(): void {
  openModalCount = Math.max(0, openModalCount - 1);
  if (openModalCount === 0) {
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.left = '';
    document.body.style.right = '';
    document.body.style.overflow = '';
    window.scrollTo(0, lockedScrollY);
  }
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  maxWidthClass?: string;
  preventClose?: boolean;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidthClass = 'max-w-lg',
  preventClose = false,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const preventCloseRef = useRef(preventClose);
  preventCloseRef.current = preventClose;

  useEffect(() => {
    if (!open) return undefined;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    lockBackgroundScroll();
    dialogRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (!preventCloseRef.current) {
          onCloseRef.current();
        }
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        );
        if (focusables.length === 0) {
          e.preventDefault();
          return;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || document.activeElement === dialogRef.current) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      unlockBackgroundScroll();
      if (wasKeyboardInteraction()) {
        previousFocusRef.current?.focus({ preventScroll: true });
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !preventClose) {
          onCloseRef.current();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-4 [@media(max-height:540px)]:p-2 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`w-full ${maxWidthClass} rounded-2xl bg-white shadow-xl border border-slate-200 max-h-[92dvh] sm:max-h-[90vh] [@media(max-height:540px)]:max-h-[96dvh] flex flex-col overflow-hidden focus:outline-none`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-4 [@media(max-height:540px)]:py-2.5 shrink-0">
          <h2 id="modal-title" className="text-[15px] sm:text-base font-bold text-slate-900 leading-snug">
            {segmentThaiText(title)}
          </h2>
          <button
            type="button"
            disabled={preventClose}
            onClick={() => {
              if (!preventClose) onCloseRef.current();
            }}
            aria-label={UI.common.close}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <AppIcon name="x" className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 [@media(max-height:540px)]:p-3.5">
          {children}
        </div>
      </div>
    </div>
  );
}
