import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { PrivacyNoticeModal } from '../../components/common/PrivacyNoticeModal';
import { Alert } from '../../components/feedback/Alert';
import { PasswordInput } from '../../components/forms/PasswordInput';
import { PasswordStrengthMeter } from '../../components/forms/PasswordStrengthMeter';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI } from '../../constants';
import { getLogoDataUri } from '../../utils/logo';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';
import { segmentThaiText } from '../../utils/textWrap';
import { registerSchema, type RegisterFormValues } from '../../validations/forms/auth.schema';

export default function RegisterPage() {
  const navigate = useNavigate();
  const allowRegistration = useAppStore((s) => s.settings.allowRegistration);
  const systemOwner = useAppStore((s) => s.settings.systemOwner);
  const registerUser = useAuthStore((s) => s.register);
  const pushToast = useUiStore((s) => s.pushToast);
  const [formError, setFormError] = useState<string | null>(null);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema) as never,
    defaultValues: {
      fullName: '',
      username: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
      acceptedPrivacy: false,
    },
  });

  if (!allowRegistration) {
    return (
      <div className="min-h-[calc(100vh-8rem)] flex items-center justify-center px-4 py-12">
        <Card padding="lg" className="w-full max-w-md space-y-5 text-center">
          <Alert variant="warning" message={UI.auth.registerDisabled} />
          <Link to={ROUTES.PUBLIC.LOGIN} className="inline-block">
            <Button variant="primary">{UI.auth.backToLogin}</Button>
          </Link>
        </Card>
      </div>
    );
  }

  const onSubmit = async (values: RegisterFormValues) => {
    setFormError(null);
    const result = await registerUser({
      fullName: values.fullName,
      username: values.username,
      email: values.email,
      phone: values.phone,
      password: values.password,
    });
    if (!result.ok) {
      setFormError(result.errorMessage ?? UI.common.errorGeneric);
      return;
    }
    pushToast('success', UI.auth.registerSuccessMessage);
    navigate(ROUTES.PUBLIC.LOGIN);
  };

  return (
    <div className="min-h-[calc(100vh-8rem)] flex flex-col items-center justify-center px-4 py-12">
      {/* Separated Brand Header */}
      <div className="text-center mb-6 max-w-lg">
        <img src={getLogoDataUri()} alt={UI.system.name} className="w-12 h-12 mx-auto mb-3" />
        <p className="text-lg font-bold text-slate-900 text-balance leading-snug">
          {segmentThaiText(UI.system.name)}
        </p>
        <p className="text-xs text-slate-500 mt-0.5 leading-snug">
          {segmentThaiText(systemOwner)}
        </p>
      </div>

      <Card padding="lg" className="w-full max-w-lg">
        <div className="mb-6">
          <h1 className="text-xl font-bold text-slate-900 leading-snug">
            {segmentThaiText(UI.auth.registerTitle)}
          </h1>
          <p className="text-sm text-slate-500 mt-1 leading-snug">
            {segmentThaiText(UI.auth.registerSubtitle)}
          </p>
        </div>

        {formError && <Alert variant="danger" message={formError} className="mb-5" />}

        <div
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void handleSubmit(onSubmit)();
            }
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="fullName" className="block text-sm font-medium text-slate-700 mb-1">
              {UI.auth.fullNameLabel}
            </label>
            <input
              id="fullName"
              type="text"
              autoComplete="off"
              aria-invalid={Boolean(errors.fullName)}
              aria-describedby={errors.fullName ? 'fullName-error' : undefined}
              placeholder={UI.auth.fullNamePlaceholder}
              {...register('fullName')}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                errors.fullName
                  ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                  : 'border-slate-300 focus:border-blue-500 focus:ring-blue-500/20'
              }`}
            />
            {errors.fullName && (
              <p id="fullName-error" className="mt-1 text-xs text-rose-600">
                {errors.fullName.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="username" className="block text-sm font-medium text-slate-700 mb-1">
                {UI.auth.usernameLabel}
              </label>
              <input
                id="username"
                type="text"
                autoComplete="off"
                aria-invalid={Boolean(errors.username)}
                aria-describedby={errors.username ? 'username-error' : undefined}
                placeholder={UI.auth.usernamePlaceholder}
                {...register('username')}
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                  errors.username
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                    : 'border-slate-300 focus:border-blue-500 focus:ring-blue-500/20'
                }`}
              />
              {errors.username && (
                <p id="username-error" className="mt-1 text-xs text-rose-600">
                  {errors.username.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="phone" className="block text-sm font-medium text-slate-700 mb-1">
                {UI.auth.phoneLabel}
              </label>
              <input
                id="phone"
                type="tel"
                autoComplete="off"
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={errors.phone ? 'phone-error' : undefined}
                placeholder={UI.auth.phonePlaceholder}
                {...register('phone')}
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                  errors.phone
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                    : 'border-slate-300 focus:border-blue-500 focus:ring-blue-500/20'
                }`}
              />
              {errors.phone && (
                <p id="phone-error" className="mt-1 text-xs text-rose-600">
                  {errors.phone.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1">
              {UI.auth.emailLabel}
            </label>
            <input
              id="email"
              type="email"
              autoComplete="off"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-error' : undefined}
              placeholder={UI.auth.emailPlaceholder}
              {...register('email')}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                errors.email
                  ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                  : 'border-slate-300 focus:border-blue-500 focus:ring-blue-500/20'
              }`}
            />
            {errors.email && (
              <p id="email-error" className="mt-1 text-xs text-rose-600">
                {errors.email.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-700 mb-1">
                {UI.auth.passwordLabel}
              </label>
              <PasswordInput
                id="password"
                hasError={Boolean(errors.password)}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'reg-password-error' : undefined}
                placeholder={UI.auth.passwordPlaceholder}
                {...register('password')}
              />
              <PasswordStrengthMeter password={watch('password') ?? ''} />
              <p className="mt-1 text-xs text-slate-500">{UI.auth.passwordHint}</p>
              {errors.password && (
                <p id="reg-password-error" className="mt-1 text-xs text-rose-600">
                  {errors.password.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                {UI.auth.confirmPasswordLabel}
              </label>
              <PasswordInput
                id="confirmPassword"
                hasError={Boolean(errors.confirmPassword)}
                aria-invalid={Boolean(errors.confirmPassword)}
                aria-describedby={errors.confirmPassword ? 'confirmPassword-error' : undefined}
                placeholder={UI.auth.confirmPasswordPlaceholder}
                {...register('confirmPassword')}
              />
              {errors.confirmPassword && (
                <p id="confirmPassword-error" className="mt-1 text-xs text-rose-600">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>
          </div>

          <p className="text-xs text-slate-500">{UI.auth.passwordHint}</p>

          <div>
            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                aria-invalid={Boolean(errors.acceptedPrivacy)}
                aria-describedby={errors.acceptedPrivacy ? 'acceptedPrivacy-error' : undefined}
                {...register('acceptedPrivacy')}
                className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="leading-snug">
                {UI.pdpa.consentPrefix}{' '}
                <button
                  type="button"
                  onClick={() => setPrivacyOpen(true)}
                  className="font-semibold text-blue-600 hover:text-blue-700 underline cursor-pointer"
                >
                  {UI.pdpa.linkLabel}
                </button>
              </span>
            </label>
            {errors.acceptedPrivacy && (
              <p id="acceptedPrivacy-error" className="mt-1 text-xs text-rose-600">
                {errors.acceptedPrivacy.message}
              </p>
            )}
          </div>

          <PrivacyNoticeModal open={privacyOpen} onClose={() => setPrivacyOpen(false)} />

          <Button
            type="button"
            variant="primary"
            className="w-full"
            isLoading={isSubmitting}
            loadingText={UI.auth.registering}
            onClick={() => void handleSubmit(onSubmit)()}
          >
            <AppIcon name="userPlus" className="w-4 h-4" />
            <span>{UI.auth.registerButton}</span>
          </Button>
        </div>

        <p className="mt-6 text-center text-sm text-slate-600">
          {UI.auth.hasAccountPrompt}{' '}
          <Link to={ROUTES.PUBLIC.LOGIN} className="font-semibold text-blue-600 hover:text-blue-700">
            {UI.auth.loginLink}
          </Link>
        </p>
      </Card>
    </div>
  );
}
