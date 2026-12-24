import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { Alert } from '../../components/feedback/Alert';
import { PasswordInput } from '../../components/forms/PasswordInput';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI } from '../../constants';
import { getLogoDataUri } from '../../utils/logo';
import { useAppStore } from '../../stores/app.store';
import { useAuthStore } from '../../stores/auth.store';
import { segmentThaiText } from '../../utils/textWrap';
import { loginSchema, type LoginFormValues } from '../../validations/forms/auth.schema';

export default function LoginPage() {
  const navigate = useNavigate();
  const login = useAuthStore((s) => s.login);
  const allowRegistration = useAppStore((s) => s.settings.allowRegistration);
  const systemOwner = useAppStore((s) => s.settings.systemOwner);
  const [authError, setAuthError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema) as never,
    defaultValues: {
      identifier: '',
      password: '',
      rememberMe: false,
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setAuthError(null);
    const result = await login(values.identifier, values.password, Boolean(values.rememberMe));
    if (!result.ok) {
      setAuthError(result.errorMessage ?? UI.auth.loginErrorInvalid);
      return;
    }

    const user = useAuthStore.getState().getCurrentUser();
    if (user?.role === 'admin') {
      navigate(ROUTES.ADMIN.DASHBOARD, { replace: true });
    } else if (user?.role === 'teacher') {
      navigate(ROUTES.TEACHER.DASHBOARD, { replace: true });
    } else {
      navigate(ROUTES.STUDENT.DASHBOARD, { replace: true });
    }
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
        <div className="mb-6">
          <h1 className="text-xl font-bold text-slate-900 leading-snug">
            {segmentThaiText(UI.auth.loginTitle)}
          </h1>
          <p className="text-sm text-slate-500 mt-1 leading-snug">
            {segmentThaiText(UI.auth.loginSubtitle)}
          </p>
        </div>

        {authError && <Alert variant="danger" message={authError} className="mb-5" />}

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
            <label
              htmlFor="identifier"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              {UI.auth.identifierLabel}
            </label>
            <input
              id="identifier"
              type="text"
              autoComplete="off"
              data-lpignore="true"
              data-form-type="other"
              aria-invalid={Boolean(errors.identifier)}
              aria-describedby={errors.identifier ? 'identifier-error' : undefined}
              placeholder={UI.auth.identifierPlaceholder}
              {...register('identifier')}
              className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                errors.identifier
                  ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                  : 'border-slate-300 focus:border-blue-500 focus:ring-blue-500/20'
              }`}
            />
            {errors.identifier && (
              <p id="identifier-error" className="mt-1 text-xs text-rose-600">
                {errors.identifier.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-slate-700 mb-1.5"
            >
              {UI.auth.passwordLabel}
            </label>
            <PasswordInput
              id="password"
              hasError={Boolean(errors.password)}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-error' : undefined}
              placeholder={UI.auth.passwordPlaceholder}
              {...register('password')}
            />
            {errors.password && (
              <p id="password-error" className="mt-1 text-xs text-rose-600">
                {errors.password.message}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-sm">
            <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                {...register('rememberMe')}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>{UI.auth.rememberMe}</span>
            </label>
            <Link
              to={ROUTES.PUBLIC.FORGOT_PASSWORD}
              className="font-medium text-blue-600 hover:text-blue-700"
            >
              {UI.auth.forgotPasswordLink}
            </Link>
          </div>

          <Button
            type="button"
            variant="primary"
            className="w-full"
            isLoading={isSubmitting}
            loadingText={UI.auth.loggingIn}
            onClick={() => void handleSubmit(onSubmit)()}
          >
            <AppIcon name="logIn" className="w-4 h-4" />
            <span>{UI.auth.loginButton}</span>
          </Button>
        </div>

        {allowRegistration && (
          <p className="mt-6 text-center text-sm text-slate-600">
            {UI.auth.noAccountPrompt}{' '}
            <Link
              to={ROUTES.PUBLIC.REGISTER}
              className="font-semibold text-blue-600 hover:text-blue-700"
            >
              {UI.auth.registerLink}
            </Link>
          </p>
        )}
      </Card>
    </div>
  );
}
