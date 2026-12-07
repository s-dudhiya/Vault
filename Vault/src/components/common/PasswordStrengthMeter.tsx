import { evaluatePasswordStrength } from '../../utils/password';

interface PasswordStrengthMeterProps {
  password: string;
}

const BAR_COLORS: Record<number, string> = {
  1: 'bg-danger',
  2: 'bg-warning',
  3: 'bg-secondary',
  4: 'bg-success',
};

const TEXT_COLORS: Record<number, string> = {
  0: 'text-text-muted',
  1: 'text-danger',
  2: 'text-warning',
  3: 'text-secondary',
  4: 'text-success',
};

export function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  const { score, label } = evaluatePasswordStrength(password);

  return (
    <div className="space-y-1.5" aria-live="polite">
      <div className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((step) => (
          <div
            key={step}
            className={`h-1.5 rounded-full transition-colors ${
              score >= step ? BAR_COLORS[score] : 'bg-border'
            }`}
          />
        ))}
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-text-muted">Password strength</span>
        <span className={`font-medium ${TEXT_COLORS[score]}`}>{label}</span>
      </div>
    </div>
  );
}
