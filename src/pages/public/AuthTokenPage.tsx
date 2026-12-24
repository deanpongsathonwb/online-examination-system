import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { Alert } from '../../components/feedback/Alert';
import { LoadingState } from '../../components/feedback/LoadingState';
import { PasswordInput } from '../../components/forms/PasswordInput';
import { PasswordStrengthMeter } from '../../components/forms/PasswordStrengthMeter';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI } from '../../constants';
import { useAppStore } from '../../stores/app.store';
import { useUiStore } from '../../stores/ui.store';
import {
  hasGasEnvironment,
  verifyServerAuthToken,
  verifyServerAuthTokenStatus,
} from '../../utils/gasSync';
import { getLogoDataUri } from '../../utils/logo';
import { segmentThaiText } from '../../utils/textWrap';
import { resetPasswordSchema, type ResetPasswordValues } from '../../validations/forms/auth.schema';

export default function AuthTokenPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const systemOwner = useAppStore((s) => s.settings.systemOwner);
  const pushToast = useUiStore((s) => s.pushToast);

  const [rawToken, setRawToken] = useState<string>('');
  const [isVerifying, setIsVerifying] = useState(true);
  const [tokenValid, setTokenValid] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const form = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema) as never,
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  useEffect(() => {
    const paramToken = searchParams.get('token')?.trim() ?? '';
    const activeToken = paramToken || rawToken;

    if (paramToken) {
      setRawToken(paramToken);
      // Immediately strip ?token=... from router URL and GAS outer URL (never persist in storage)
      navigate(ROUTES.PUBLIC.ADMIN_AUTH_TOKEN, { replace: true });
      try {
        window.google?.script?.history?.replace({}, {}, '');
      } catch {
        // Non-fatal outside GAS iframe
      }
    }

    if (!activeToken) {
      setIsVerifying(false);
      setTokenValid(false);
      setTokenError(UI.auth.tokenInvalidOrExpired);
      return;
    }

    if (!hasGasEnvironment()) {
      setIsVerifying(false);
      setTokenValid(false);
      setTokenError(UI.auth.tokenInvalidOrExpired);
      return;
    }

    let cancelled = false;
    setIsVerifying(true);
    void verifyServerAuthTokenStatus(activeToken).then((res) => {
      if (cancelled) return;
      setIsVerifying(false);
      if (res.ok) {
        setTokenValid(true);
        setTokenError(null);
      } else {
        setTokenValid(false);
        setTokenError(
          res.errorCode === 'RATE_LIMITED'
            ? UI.auth.loginErrorRateLimited
            : UI.auth.tokenInvalidOrExpired,
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [navigate, rawToken, searchParams]);

  const handleSubmit = async (values: ResetPasswordValues) => {
    if (!rawToken) return;
    setTokenError(null);
    setIsSubmitting(true);
    try {
      const res = await verifyServerAuthToken(rawToken, values.newPassword);
      if (!res.ok) {
        setTokenError(
          res.errorCode === 'RATE_LIMITED'
            ? UI.auth.loginErrorRateLimited
            : res.errorCode === 'INVALID_OR_WEAK_INPUT'
              ? UI.auth.setup.passwordPolicyHint
              : UI.auth.tokenInvalidOrExpired,
        );
        return;
      }
      pushToast('success', UI.auth.resetCompleteMessage);
      try {
        window.google?.script?.history?.replace({}, {}, '');
      } catch {
        // Non-fatal
      }
      navigate(ROUTES.PUBLIC.LOGIN, { replace: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] flex flex-col items-center justify-center px-4 py-12">
      <div className="text-center mb-6 max-w-md">
        <Link to={ROUTES.PUBLIC.LANDING} className="inline-block mb-3">
          <img src={getLogoDataUri()} alt={UI.system.name} className="w-12 h-12 mx-auto" />
        </Link>
        <p className="text-base font-bold text-slate-900 leading-snug">
          {segmentThaiText(UI.system.name)}
        </p>
        <p className="text-xs text-slate-500 mt-0.5 leading-snug">
          {segmentThaiText(systemOwner)}
        </p>
      </div>

      <Card padding="lg" className="w-full max-w-md">
        <div className="mb-6">
          <h1 className="text-xl font-bold text-slate-900 leading-snug">
            {segmentThaiText(UI.auth.authTokenTitle)}
          </h1>
          <p className="text-sm text-slate-500 mt-1 leading-snug">
            {segmentThaiText(UI.auth.authTokenSubtitle)}
          </p>
        </div>

        {isVerifying ? (
          <div className="py-6">
            <LoadingState message={UI.auth.verifyingToken} />
          </div>
        ) : !tokenValid ? (
          <div className="space-y-4">
            <Alert variant="danger" message={tokenError ?? UI.auth.tokenInvalidOrExpired} />
            <Link
              to={ROUTES.PUBLIC.LOGIN}
              className="inline-flex items-center justify-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 w-full py-2"
            >
              <AppIcon name="chevronLeft" className="w-4 h-4" />
              <span>{UI.auth.backToLogin}</span>
            </Link>
          </div>
        ) : (
          <div
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void form.handleSubmit(handleSubmit)();
              }
            }}
            className="space-y-4"
          >
            {tokenError && <Alert variant="danger" message={tokenError} />}

            <div>
              <label
                htmlFor="auth-token-new-password"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                {UI.auth.newPasswordLabel}
              </label>
              <PasswordInput
                id="auth-token-new-password"
                hasError={Boolean(form.formState.errors.newPassword)}
                aria-invalid={Boolean(form.formState.errors.newPassword)}
                aria-describedby={
                  form.formState.errors.newPassword ? 'auth-token-new-pw-err' : undefined
                }
                placeholder={UI.auth.passwordPlaceholder}
                {...form.register('newPassword')}
              />
              <PasswordStrengthMeter password={form.watch('newPassword') ?? ''} />
              <p className="mt-1 text-xs text-slate-500">{UI.auth.passwordHint}</p>
              {form.formState.errors.newPassword && (
                <p id="auth-token-new-pw-err" className="mt-1 text-xs text-rose-600">
                  {form.formState.errors.newPassword.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="auth-token-confirm-password"
                className="block text-sm font-medium text-slate-700 mb-1.5"
              >
                {UI.auth.confirmPasswordLabel}
              </label>
              <PasswordInput
                id="auth-token-confirm-password"
                hasError={Boolean(form.formState.errors.confirmPassword)}
                aria-invalid={Boolean(form.formState.errors.confirmPassword)}
                aria-describedby={
                  form.formState.errors.confirmPassword ? 'auth-token-confirm-pw-err' : undefined
                }
                placeholder={UI.auth.confirmPasswordPlaceholder}
                {...form.register('confirmPassword')}
              />
              {form.formState.errors.confirmPassword && (
                <p id="auth-token-confirm-pw-err" className="mt-1 text-xs text-rose-600">
                  {form.formState.errors.confirmPassword.message}
                </p>
              )}
            </div>

            <Button
              type="button"
              variant="primary"
              className="w-full"
              isLoading={isSubmitting}
              onClick={() => void form.handleSubmit(handleSubmit)()}
            >
              {UI.auth.resetPasswordButton}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
