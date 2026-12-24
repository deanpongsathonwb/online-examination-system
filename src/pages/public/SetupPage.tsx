import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppIcon } from '../../components/common/AppIcon';
import { Alert } from '../../components/feedback/Alert';
import { PasswordInput } from '../../components/forms/PasswordInput';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ROUTES, UI } from '../../constants';
import { useAuthStore } from '../../stores/auth.store';
import { useUiStore } from '../../stores/ui.store';
import { completeServerPrimaryBootstrap } from '../../utils/gasSync';
import { getLogoDataUri } from '../../utils/logo';
import { evaluatePasswordStrength } from '../../utils/passwordPolicy';
import { segmentThaiText } from '../../utils/textWrap';

export default function SetupPage() {
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);
  const pushToast = useUiStore((s) => s.pushToast);

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const strength = evaluatePasswordStrength(password);

  const handleBootstrap = async () => {
    setErrorMsg(null);
    if (!fullName.trim() || !username.trim() || !email.trim()) {
      setErrorMsg(UI.common.errorGeneric);
      return;
    }
    if (!strength.valid) {
      setErrorMsg(UI.auth.setup.passwordPolicyHint);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg(UI.validation.passwordMismatch);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await completeServerPrimaryBootstrap({
        fullName: fullName.trim(),
        username: username.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        password,
      });
      if (!res.ok) {
        const msg =
          res.errorCode === 'DUPLICATE_USERNAME'
            ? UI.auth.registerDuplicateUsername
            : res.errorCode === 'DUPLICATE_EMAIL'
              ? UI.auth.registerDuplicateEmail
              : UI.common.errorGeneric;
        setErrorMsg(msg);
        return;
      }

      // Clear any stale client session and redirect to /login without auto-login
      logout();
      const setupEl = document.getElementById('gas-setup-status');
      if (setupEl) {
        setupEl.textContent = JSON.stringify({ needsSetup: false, primaryBootstrapLocked: true });
      }
      pushToast('success', UI.auth.setup.successMessage);
      navigate(ROUTES.PUBLIC.LOGIN, { replace: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 py-12">
      <div className="text-center mb-6 max-w-md">
        <img src={getLogoDataUri()} alt={UI.system.name} className="w-12 h-12 mx-auto mb-3" />
        <h1 className="text-xl font-bold text-slate-900 text-balance leading-snug">
          {segmentThaiText(UI.auth.setup.title)}
        </h1>
        <p className="text-sm text-slate-500 mt-1">{UI.auth.setup.subtitle}</p>
      </div>

      <Card padding="lg" className="w-full max-w-md">
        {errorMsg && <Alert variant="danger" message={errorMsg} className="mb-4" />}
        <div
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void handleBootstrap();
            }
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="setup-fullname" className="block text-sm font-medium text-slate-700 mb-1">
              {UI.auth.fullNameLabel}
            </label>
            <input
              id="setup-fullname"
              type="text"
              autoComplete="off"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div>
            <label htmlFor="setup-username" className="block text-sm font-medium text-slate-700 mb-1">
              {UI.auth.usernameLabel}
            </label>
            <input
              id="setup-username"
              type="text"
              autoComplete="off"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div>
            <label htmlFor="setup-email" className="block text-sm font-medium text-slate-700 mb-1">
              {UI.auth.emailLabel}
            </label>
            <input
              id="setup-email"
              type="email"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div>
            <label htmlFor="setup-phone" className="block text-sm font-medium text-slate-700 mb-1">
              {UI.auth.phoneLabel}
            </label>
            <input
              id="setup-phone"
              type="tel"
              autoComplete="off"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          <div>
            <label htmlFor="setup-password" className="block text-sm font-medium text-slate-700 mb-1">
              {UI.auth.passwordLabel}
            </label>
            <PasswordInput
              id="setup-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={UI.auth.passwordPlaceholder}
            />
            {password && (
              <p
                className={`mt-1 text-xs font-medium ${
                  strength.level === 'strong'
                    ? 'text-emerald-600'
                    : strength.level === 'medium'
                      ? 'text-amber-600'
                      : 'text-rose-600'
                }`}
              >
                {strength.level === 'strong'
                  ? UI.auth.setup.strengthStrong
                  : strength.level === 'medium'
                    ? UI.auth.setup.strengthMedium
                    : UI.auth.setup.strengthWeak}
              </p>
            )}
            <p className="mt-1 text-xs text-slate-500">{UI.auth.setup.passwordPolicyHint}</p>
          </div>

          <div>
            <label htmlFor="setup-confirm" className="block text-sm font-medium text-slate-700 mb-1">
              {UI.auth.confirmPasswordLabel}
            </label>
            <PasswordInput
              id="setup-confirm"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={UI.auth.confirmPasswordPlaceholder}
            />
          </div>

          <Button
            type="button"
            variant="primary"
            className="w-full"
            isLoading={isSubmitting}
            loadingText={UI.auth.setup.submitting}
            onClick={() => void handleBootstrap()}
          >
            <AppIcon name="shieldCheck" className="w-4 h-4" />
            <span>{UI.auth.setup.submitButton}</span>
          </Button>
        </div>
      </Card>
    </div>
  );
}
