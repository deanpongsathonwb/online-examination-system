import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { UI } from '../../constants';
import { AppIcon } from '../common/AppIcon';

interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  hasError?: boolean;
}

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ hasError = false, className = '', ...rest }, ref) => {
    const [visible, setVisible] = useState(false);

    return (
      <div className="relative">
        <input
          {...rest}
          ref={ref}
          type="text"
          autoComplete="off"
          spellCheck={false}
          data-lpignore="true"
          data-form-type="other"
          className={`w-full rounded-xl border bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
            !visible ? 'password-masked' : ''
          } ${
            hasError
              ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-slate-300 focus:border-blue-500 focus:ring-blue-500/20'
          } ${className}`}
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? UI.auth.hidePassword : UI.auth.showPassword}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 focus-visible:outline-2 focus-visible:outline-blue-600 rounded-md"
        >
          <AppIcon name={visible ? 'eyeOff' : 'eye'} className="w-4 h-4" />
        </button>
      </div>
    );
  },
);

PasswordInput.displayName = 'PasswordInput';
