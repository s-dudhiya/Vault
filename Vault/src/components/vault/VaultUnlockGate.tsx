import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Fingerprint, Lock, ShieldAlert } from 'lucide-react';
import { useVault } from '../../contexts/VaultContext';
import { useToast } from '../../contexts/ToastContext';
import { Input } from '../common/Input';
import { Button } from '../common/Button';
import { PasswordStrengthMeter } from '../common/PasswordStrengthMeter';
import {
  authenticateBiometricUnlock,
  BiometricStatus,
  enrollBiometricUnlock,
  getBiometricStatus,
  isNativeAndroid,
} from '../../services/autofill.service';

interface VaultUnlockGateProps {
  children: React.ReactNode;
}

export function VaultUnlockGate({ children }: VaultUnlockGateProps) {
  const { hasVault, isUnlocked, isCheckingVault, setupVault, unlockVault } = useVault();
  const { showToast } = useToast();

  const [masterPassword, setMasterPassword] = useState('');
  const [confirmMasterPassword, setConfirmMasterPassword] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [enableBiometricOnUnlock, setEnableBiometricOnUnlock] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [biometricLoading, setBiometricLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [biometricStatus, setBiometricStatus] = useState<BiometricStatus>({
    available: false,
    enrolled: false,
  });
  const autoPromptedRef = useRef(false);

  const handleBiometricUnlock = useCallback(async () => {
    setError(null);
    setBiometricLoading(true);
    try {
      const recoveredMaster = await authenticateBiometricUnlock();
      await unlockVault(recoveredMaster);
      showToast({
        title: 'Vault unlocked',
        variant: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg && !msg.toLowerCase().includes('use master password') && !msg.toLowerCase().includes('cancel')) {
        setError(msg);
      }
    } finally {
      setBiometricLoading(false);
    }
  }, [unlockVault, showToast]);

  useEffect(() => {
    if (!isNativeAndroid() || !hasVault || isUnlocked || isCheckingVault) return;

    let mounted = true;
    getBiometricStatus()
      .then((status) => {
        if (!mounted) return;
        setBiometricStatus(status);
        if (status.available && status.enrolled && !autoPromptedRef.current) {
          autoPromptedRef.current = true;
          void handleBiometricUnlock();
        }
      })
      .catch(() => {
        // Ignore if biometric unavailable
      });

    return () => {
      mounted = false;
    };
  }, [hasVault, isUnlocked, isCheckingVault, handleBiometricUnlock]);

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
      const enteredMaster = masterPassword;
      await unlockVault(enteredMaster);

      if (
        isNativeAndroid() &&
        biometricStatus.available &&
        !biometricStatus.enrolled &&
        enableBiometricOnUnlock
      ) {
        try {
          await enrollBiometricUnlock(enteredMaster);
        } catch {
          // Non-fatal if user cancels fingerprint enrollment
        }
      }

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
      <div className="rounded-lg border border-border bg-surface p-6 space-y-5">
        <div className="flex items-start gap-3">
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

        {biometricStatus.available && biometricStatus.enrolled && (
          <>
            <Button
              type="button"
              variant="outline"
              fullWidth
              loading={biometricLoading}
              onClick={handleBiometricUnlock}
            >
              <Fingerprint className="h-4 w-4 text-primary" aria-hidden="true" />
              Unlock with Fingerprint
            </Button>

            <div className="relative flex items-center justify-center">
              <div className="w-full border-t border-border" />
              <span className="bg-surface px-2.5 text-[11px] uppercase tracking-wider text-text-muted">
                or
              </span>
            </div>
          </>
        )}

        <form onSubmit={handleUnlock} className="space-y-4">
          <Input
            label="Master Password"
            type="password"
            value={masterPassword}
            onChange={(e) => setMasterPassword(e.target.value)}
            placeholder="Enter master password"
            autoComplete="current-password"
            error={error ?? undefined}
            autoFocus={!biometricStatus.enrolled}
            required
          />

          {isNativeAndroid() &&
            biometricStatus.available &&
            !biometricStatus.enrolled && (
              <label className="flex cursor-pointer items-center gap-2.5 rounded-md border border-border bg-surface-subtle px-3 py-2.5 text-xs text-text-secondary">
                <input
                  type="checkbox"
                  checked={enableBiometricOnUnlock}
                  onChange={(e) => setEnableBiometricOnUnlock(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <span>Enable Fingerprint unlock for future sessions</span>
              </label>
            )}

          <Button type="submit" fullWidth loading={submitting}>
            Unlock Vault
          </Button>
        </form>
      </div>
    </div>
  );
}
