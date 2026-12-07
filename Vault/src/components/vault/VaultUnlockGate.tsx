import React, { useState } from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import { useVault } from '../../contexts/VaultContext';
import { useToast } from '../../contexts/ToastContext';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { PasswordStrengthMeter } from '../common/PasswordStrengthMeter';

interface VaultUnlockGateProps {
  children: React.ReactNode;
}

export function VaultUnlockGate({ children }: VaultUnlockGateProps) {
  const { hasVault, isUnlocked, isCheckingVault, setupVault, unlockVault } = useVault();
  const { showToast } = useToast();

  const [masterPassword, setMasterPassword] = useState('');
  const [confirmMasterPassword, setConfirmMasterPassword] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (isCheckingVault) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-10">
        <div className="h-8 w-48 animate-pulse rounded bg-surface-subtle" />
        <div className="h-48 animate-pulse rounded-lg border border-border bg-surface" />
      </div>
    );
  }

  if (isUnlocked) {
    return <>{children}</>;
  }

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (masterPassword.length < 10) {
      setError('Master password must be at least 10 characters long.');
      return;
    }
    if (masterPassword !== confirmMasterPassword) {
      setError('Master passwords do not match.');
      return;
    }
    if (!acknowledged) {
      setError('Please acknowledge the zero-knowledge recovery notice.');
      return;
    }

    setSubmitting(true);
    try {
      await setupVault(masterPassword);
      setMasterPassword('');
      setConfirmMasterPassword('');
      showToast({
        title: 'Encrypted vault created',
        description: 'Your AES-256-GCM encryption key is ready.',
        variant: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initialize vault.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!masterPassword) {
      setError('Enter your master password.');
      return;
    }

    setSubmitting(true);
    try {
      await unlockVault(masterPassword);
      setMasterPassword('');
      showToast({
        title: 'Vault unlocked',
        variant: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Incorrect master password.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!hasVault) {
    return (
      <div className="mx-auto max-w-lg py-4">
        <div className="rounded-lg border border-border bg-surface p-6">
          <div className="mb-5 flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary-tint text-primary">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-text">
                Create your Master Password
              </h1>
              <p className="mt-1 text-sm text-text-secondary">
                This password derives your local encryption key using PBKDF2-SHA256
                (600,000 iterations) to protect all stored credentials.
              </p>
            </div>
          </div>

          <div className="mb-5 flex items-start gap-2.5 rounded-md border border-warning/30 bg-warning-tint p-3.5 text-xs leading-relaxed text-text">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <p>
              <strong>Important:</strong> Passwault uses zero-knowledge encryption. Your
              master password is never stored or transmitted. If you lose it, your
              encrypted credentials cannot be recovered — even by resetting your
              account login password.
            </p>
          </div>

          <form onSubmit={handleSetup} className="space-y-4">
            <Input
              label="Master Password"
              type="password"
              value={masterPassword}
              onChange={(e) => setMasterPassword(e.target.value)}
              placeholder="At least 10 characters"
              autoComplete="new-password"
              required
            />

            <PasswordStrengthMeter password={masterPassword} />

            <Input
              label="Confirm Master Password"
              type="password"
              value={confirmMasterPassword}
              onChange={(e) => setConfirmMasterPassword(e.target.value)}
              placeholder="Re-enter master password"
              autoComplete="new-password"
              required
            />

            <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-border bg-surface-subtle p-3 text-xs text-text-secondary">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-primary"
              />
              <span>
                I understand that my master password cannot be reset or recovered if I
                forget it.
              </span>
            </label>

            {error && (
              <p role="alert" className="text-xs font-medium text-danger">
                {error}
              </p>
            )}

            <Button type="submit" fullWidth loading={submitting}>
              Initialize Encrypted Vault
            </Button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="rounded-lg border border-border bg-surface p-6">
        <div className="mb-5 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary-tint text-primary">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-text">Unlock your vault</h1>
            <p className="mt-1 text-sm text-text-secondary">
              Enter your master password to decrypt your saved credentials in memory.
            </p>
          </div>
        </div>

        <form onSubmit={handleUnlock} className="space-y-4">
          <Input
            label="Master Password"
            type="password"
            value={masterPassword}
            onChange={(e) => setMasterPassword(e.target.value)}
            placeholder="Enter master password"
            autoComplete="current-password"
            error={error ?? undefined}
            autoFocus
            required
          />

          <Button type="submit" fullWidth loading={submitting}>
            Unlock Vault
          </Button>
        </form>
      </div>
    </div>
  );
}
