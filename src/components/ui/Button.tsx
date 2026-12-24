import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { AppIcon } from '../common/AppIcon';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  loadingText?: string;
  children: ReactNode;
}

const VARIANT_MAP: Record<ButtonVariant, string> = {
  primary: 'bg-blue-600 text-white hover:bg-blue-700 border-transparent shadow-xs',
  secondary: 'bg-slate-100 text-slate-800 hover:bg-slate-200 border-transparent',
  outline: 'bg-white text-slate-700 hover:bg-slate-50 border-slate-300',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 border-transparent shadow-xs',
  ghost: 'bg-transparent text-slate-600 hover:bg-slate-100 border-transparent',
};

const SIZE_MAP: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 min-h-9 text-xs rounded-lg gap-1.5',
  md: 'px-4 py-2 min-h-10 text-sm rounded-xl gap-2',
  lg: 'px-5 py-2.5 min-h-11 text-base rounded-xl gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  loadingText,
  className = '',
  disabled,
  children,
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || isLoading);

  return (
    <button
      {...rest}
      disabled={isDisabled}
      aria-busy={isLoading || undefined}
      className={`inline-flex items-center justify-center border font-medium leading-snug select-none cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60 disabled:cursor-not-allowed whitespace-normal sm:whitespace-nowrap ${VARIANT_MAP[variant]} ${SIZE_MAP[size]} ${className}`}
    >
      {isLoading ? (
        <>
          <AppIcon name="refresh" className="w-4 h-4 animate-spin shrink-0" />
          <span>{loadingText ?? children}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
