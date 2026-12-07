import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, RefreshCw } from 'lucide-react';
import { PasswordGeneratorOptions } from '../../types';
import { generateSecurePassword } from '../../utils/password';
import { PasswordStrengthMeter } from '../common/PasswordStrengthMeter';
import { Button } from '../common/Button';
import { useVault } from '../../contexts/VaultContext';

interface PasswordGeneratorPanelProps {
  onUsePassword?: (password: string) => void;
  compact?: boolean;
}

const DEFAULT_OPTIONS: PasswordGeneratorOptions = {
  length: 20,
  uppercase: true,
  lowercase: true,
  numbers: true,
  symbols: true,
};

export function PasswordGeneratorPanel({
  onUsePassword,
  compact = false,
}: PasswordGeneratorPanelProps) {
  const { copySensitiveText } = useVault();
  const [options, setOptions] = useState<PasswordGeneratorOptions>(DEFAULT_OPTIONS);
  const [generated, setGenerated] = useState<string>(() =>
    generateSecurePassword(DEFAULT_OPTIONS)
  );
  const [copied, setCopied] = useState(false);

  const regenerate = useCallback((nextOptions: PasswordGeneratorOptions) => {
    setGenerated(generateSecurePassword(nextOptions));
    setCopied(false);
  }, []);

  useEffect(() => {
    regenerate(options);
  }, [options, regenerate]);

  const toggleOption = (key: keyof Omit<PasswordGeneratorOptions, 'length'>) => {
    setOptions((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      const activeCount = [
        next.uppercase,
        next.lowercase,
        next.numbers,
        next.symbols,
      ].filter(Boolean).length;
      if (activeCount === 0) return prev;
      return next;
    });
  };

  const handleCopy = async () => {
    await copySensitiveText(generated, 'Generated password');
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className={`rounded-lg border border-border bg-surface ${
        compact ? 'p-4' : 'p-5 sm:p-6'
      } space-y-4`}
    >
      <div className="flex items-center justify-between gap-2 rounded-md border border-border-strong bg-bg px-3.5 py-3">
        <code className="min-w-0 flex-1 break-all font-mono text-sm font-medium text-text sm:text-base">
          {generated}
        </code>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => regenerate(options)}
            aria-label="Generate new password"
            className="flex h-9 w-9 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-subtle hover:text-text"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy generated password"
            className="flex h-9 w-9 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-subtle hover:text-text"
          >
            {copied ? (
              <Check className="h-4 w-4 text-success" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <PasswordStrengthMeter password={generated} />

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <label htmlFor="pwd-length-range" className="font-medium text-text">
            Length
          </label>
          <span className="font-mono font-medium text-primary">
            {options.length} characters
          </span>
        </div>
        <input
          id="pwd-length-range"
          type="range"
          min={8}
          max={64}
          value={options.length}
          onChange={(e) =>
            setOptions((prev) => ({
              ...prev,
              length: Number.parseInt(e.target.value, 10),
            }))
          }
          className="h-2 w-full cursor-pointer accent-primary"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {(
          [
            ['uppercase', 'Uppercase (A-Z)'],
            ['lowercase', 'Lowercase (a-z)'],
            ['numbers', 'Numbers (0-9)'],
            ['symbols', 'Symbols (!@#$)'],
          ] as const
        ).map(([key, label]) => (
          <label
            key={key}
            className={`flex min-h-[42px] cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-xs font-medium transition-colors ${
              options[key]
                ? 'border-primary/40 bg-primary-tint text-primary'
                : 'border-border bg-surface text-text-secondary hover:bg-surface-subtle'
            }`}
          >
            <input
              type="checkbox"
              checked={options[key]}
              onChange={() => toggleOption(key)}
              className="h-3.5 w-3.5 accent-primary"
            />
            <span className="truncate">{label}</span>
          </label>
        ))}
      </div>

      <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:justify-end">
        <Button
          variant="outline"
          size={compact ? 'sm' : 'md'}
          onClick={() => regenerate(options)}
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Regenerate
        </Button>
        {onUsePassword ? (
          <Button
            variant="primary"
            size={compact ? 'sm' : 'md'}
            onClick={() => onUsePassword(generated)}
          >
            Use this password
          </Button>
        ) : (
          <Button
            variant="primary"
            size="md"
            onClick={handleCopy}
          >
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            {copied ? 'Copied' : 'Copy password'}
          </Button>
        )}
      </div>
    </div>
  );
}
