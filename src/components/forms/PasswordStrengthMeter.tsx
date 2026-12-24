import { UI } from '../../constants';
import { evaluatePasswordStrength } from '../../utils/passwordPolicy';

interface PasswordStrengthMeterProps {
  password: string;
}

export function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  if (!password) return null;
  const strength = evaluatePasswordStrength(password);

  return (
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
  );
}
