import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { Alert } from '../../components/feedback/Alert';
import { PasswordInput } from '../../components/forms/PasswordInput';
import { PasswordStrengthMeter } from '../../components/forms/PasswordStrengthMeter';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI } from '../../constants';
import {
  hasGasEnvironment,
  requestServerPasswordReset,
  verifyServerAuthToken,
} from '../../utils/gasSync';
import { getLogoDataUri } from '../../utils/logo';
import { useAppStore } from '../../stores/app.store';
import { useUiStore } from '../../stores/ui.store';
import { segmentThaiText } from '../../utils/textWrap';
import {
  forgotPasswordEmailSchema,
  resetPasswordSchema,
  type ForgotPasswordEmailValues,
  type ResetPasswordValues,
} from '../../validations/forms/auth.schema';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const urlToken = searchParams.get('token');
  const users = useAppStore((s) => s.users);
  const systemOwner = useAppStore((s) => s.settings.systemOwner);
  const updateUser = useAppStore((s) => s.updateUser);
  const pushToast = useUiStore((s) => s.pushToast);

  const [verifiedUserId, setVerifiedUserId] = useState<string | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(urlToken);
  const [requestSentMessage, setRequestSentMessage] = useState<string | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (urlToken) {
      setResetToken(urlToken);
    }
  }, [urlToken]);

  const emailForm = useForm<ForgotPasswordEmailValues>({
    resolver: zodResolver(forgotPasswordEmailSchema) as never,
    defaultValues: { email: '' },
  });

  const resetForm = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema) as never,
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const handleEmailLookup = async (values: ForgotPasswordEmailValues) => {
    setLookupError(null);
    setRequestSentMessage(null);

    if (hasGasEnvironment()) {
      setIsProcessing(true);
      try {
        const res = await requestServerPasswordReset(values.email.trim());
        if (res && res.errorCode === 'RATE_LIMITED') {
          setLookupError(UI.auth.loginErrorRateLimited);
          return;
        }
        setRequestSentMessage(UI.auth.forgotPasswordRequestSent);
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    const matched = users.find(
      (u) => u.email.toLowerCase() === values.email.trim().toLowerCase(),
    );
    if (!matched) {
      setLookupError(UI.auth.emailNotFound);
      return;
    }
    setVerifiedUserId(matched.id);
  };

  const handleResetPassword = async (values: ResetPasswordValues) => {
    setLookupError(null);
    if (resetToken && hasGasEnvironment()) {
      setIsProcessing(true);
      try {
        const res = await verifyServerAuthToken(resetToken, values.newPassword);
        if (!res.ok) {
          setLookupError(
            res.errorCode === 'RATE_LIMITED'
              ? UI.auth.loginErrorRateLimited
              : res.errorCode === 'INVALID_OR_WEAK_INPUT'
                ? UI.auth.setup.passwordPolicyHint
                : UI.auth.tokenInvalidOrExpired,
          );
          return;
        }
        pushToast('success', UI.auth.resetCompleteMessage);
        navigate(ROUTES.PUBLIC.LOGIN);
      } finally {
        setIsProcessing(false);
      }
      return;
    }

    if (!verifiedUserId) return;
    updateUser(verifiedUserId, { password: values.newPassword });
    pushToast('success', UI.auth.resetCompleteMessage);
    navigate(ROUTES.PUBLIC.LOGIN);
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] flex flex-col items-center justify-center px-4 py-12">
      {/* Separated Brand Header */}
      <div className="text-center mb-6 max-w-md">
        <img src={getLogoDataUri()} alt={UI.system.name} className="w-12 h-12 mx-auto mb-3" />
        <p className="text-lg font-bold text-slate-900 text-balance leading-snug">
          {segmentThaiText(UI.system.name)}
        </p>
        <p className="text-xs text-slate-500 mt-0.5 leading-snug">
          {segmentThaiText(systemOwner)}
        </p>
      </div>

      <Card padding="lg" className="w-full max-w-md">
        <div className="mb-6 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <AppIcon name="keyRound" className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 leading-snug">
              {segmentThaiText(UI.auth.forgotTitle)}
            </h1>
            <p className="text-sm text-slate-500 mt-0.5 leading-snug">
              {segmentThaiText(UI.auth.forgotSubtitle)}
            </p>
          </div>
        </div>

        {lookupError && <Alert variant="danger" message={lookupError} className="mb-4" />}
        {requestSentMessage && <Alert variant="success" message={requestSentMessage} className="mb-4" />}

        {!verifiedUserId && !resetToken ? (
          <div
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void emailForm.handleSubmit(handleEmailLookup)();
              }
            }}
            className="space-y-4"
          >
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1.5">
                {UI.auth.emailLabel}
              </label>
              <input
                id="email"
                type="email"
                autoComplete="off"
                aria-invalid={Boolean(emailForm.formState.errors.email)}
                aria-describedby={emailForm.formState.errors.email ? 'forgot-email-error' : undefined}
                placeholder={UI.auth.emailPlaceholder}
                {...emailForm.register('email')}
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                  emailForm.formState.errors.email
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                    : 'border-slate-300 focus:border-blue-500 focus:ring-blue-500/20'
                }`}
              />
              {emailForm.formState.errors.email && (
                <p id="forgot-email-error" className="mt-1 text-xs text-rose-600">
                  {emailForm.formState.errors.email.message}
                </p>
              )}
            </div>
            <Button
              type="button"
              variant="primary"
              className="w-full"
              isLoading={isProcessing}
              onClick={() => void emailForm.handleSubmit(handleEmailLookup)()}
            >
              {UI.auth.sendResetButton}
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <Alert
              variant="success"
              title={UI.auth.resetSuccessTitle}
              message={UI.auth.resetSuccessMessage}
            />
            <div
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void resetForm.handleSubmit(handleResetPassword)();
                }
              }}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="newPassword"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  {UI.auth.newPasswordLabel}
                </label>
                <PasswordInput
                  id="newPassword"
                  hasError={Boolean(resetForm.formState.errors.newPassword)}
                  aria-invalid={Boolean(resetForm.formState.errors.newPassword)}
                  aria-describedby={
                    resetForm.formState.errors.newPassword ? 'reset-new-password-error' : undefined
                  }
                  placeholder={UI.auth.passwordPlaceholder}
                  {...resetForm.register('newPassword')}
                />
                <PasswordStrengthMeter password={resetForm.watch('newPassword') ?? ''} />
                <p className="mt-1 text-xs text-slate-500">{UI.auth.passwordHint}</p>
                {resetForm.formState.errors.newPassword && (
                  <p id="reset-new-password-error" className="mt-1 text-xs text-rose-600">
                    {resetForm.formState.errors.newPassword.message}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="confirmPassword"
                  className="block text-sm font-medium text-slate-700 mb-1.5"
                >
                  {UI.auth.confirmPasswordLabel}
                </label>
                <PasswordInput
                  id="confirmPassword"
                  hasError={Boolean(resetForm.formState.errors.confirmPassword)}
                  aria-invalid={Boolean(resetForm.formState.errors.confirmPassword)}
                  aria-describedby={
                    resetForm.formState.errors.confirmPassword
                      ? 'reset-confirm-password-error'
                      : undefined
                  }
                  placeholder={UI.auth.confirmPasswordPlaceholder}
                  {...resetForm.register('confirmPassword')}
                />
                {resetForm.formState.errors.confirmPassword && (
                  <p id="reset-confirm-password-error" className="mt-1 text-xs text-rose-600">
                    {resetForm.formState.errors.confirmPassword.message}
                  </p>
                )}
              </div>
              <Button
                type="button"
                variant="primary"
                className="w-full"
                isLoading={resetForm.formState.isSubmitting}
                loadingText={UI.common.saving}
                onClick={() => void resetForm.handleSubmit(handleResetPassword)()}
              >
                {UI.auth.resetPasswordButton}
              </Button>
            </div>
          </div>
        )}

        <div className="mt-6 text-center">
          <Link
            to={ROUTES.PUBLIC.LOGIN}
            className="text-sm font-medium text-blue-600 hover:text-blue-700"
          >
            {UI.auth.backToLogin}
          </Link>
        </div>
      </Card>
    </div>
  );
}
