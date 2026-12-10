import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Fingerprint, Lock, LogOut, ShieldCheck, Smartphone } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useVault } from '../contexts/VaultContext';
import { useToast } from '../contexts/ToastContext';
import {
  updateAccountPassword,
  updateUserProfile,
} from '../services/auth.service';
import {
  AutofillStatus,
  BiometricStatus,
  disableBiometricUnlock,
  getAndroidAutofillStatus,
  getBiometricStatus,
  isNativeAndroid,
  requestEnableAndroidAutofill,
} from '../services/autofill.service';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { PasswordStrengthMeter } from '../components/common/PasswordStrengthMeter';

export function Settings() {
  const { user, profile, refreshProfile, logout } = useAuth();
  const {
    hasVault,
    isUnlocked,
    vaultSettings,
    clipboardClearSeconds,
    setClipboardClearSeconds,
    lockVault,
    updateMasterPassword,
  } = useVault();
  const { showToast } = useToast();
  const navigate = useNavigate();

  // Profile state
  const [fullName, setFullName] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Account password state
  const [newAccountPassword, setNewAccountPassword] = useState('');
  const [confirmAccountPassword, setConfirmAccountPassword] = useState('');
  const [savingAccountPassword, setSavingAccountPassword] = useState(false);

  // Master password rotation state
  const [currentMaster, setCurrentMaster] = useState('');
  const [newMaster, setNewMaster] = useState('');
  const [confirmNewMaster, setConfirmNewMaster] = useState('');
  const [savingMaster, setSavingMaster] = useState(false);

  // Android Autofill & Biometric state
  const nativeAndroid = isNativeAndroid();
  const [autofillStatus, setAutofillStatus] = useState<AutofillStatus>({
    supported: false,
    enabled: false,
  });
  const [biometricStatus, setBiometricStatus] = useState<BiometricStatus>({
    available: false,
    enrolled: false,
  });

  const refreshAutofillStatus = useCallback(async () => {
    if (!nativeAndroid) return;
    try {
      const [status, bio] = await Promise.all([
        getAndroidAutofillStatus(),
        getBiometricStatus(),
      ]);
      setAutofillStatus(status);
      setBiometricStatus(bio);
    } catch {
      // Ignore on unsupported environments
    }
  }, [nativeAndroid]);

  useEffect(() => {
    void refreshAutofillStatus();
    if (!nativeAndroid) return;
    const onFocus = () => {
      void refreshAutofillStatus();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [nativeAndroid, refreshAutofillStatus]);

  useEffect(() => {
    const initialName =
      profile?.full_name ||
      (user?.user_metadata?.full_name as string | undefined) ||
      '';
    setFullName(initialName);
  }, [profile, user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (fullName.trim().length < 2) {
      showToast({
        title: 'Invalid name',
        description: 'Full name must be at least 2 characters.',
        variant: 'error',
      });
      return;
    }

    setSavingProfile(true);
    try {
      await updateUserProfile(user.id, fullName);
      await refreshProfile();
      showToast({
        title: 'Profile updated',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Update failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangeAccountPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newAccountPassword.length < 8) {
      showToast({
        title: 'Weak password',
        description: 'Account password must be at least 8 characters.',
        variant: 'error',
      });
      return;
    }
    if (newAccountPassword !== confirmAccountPassword) {
      showToast({
        title: 'Passwords do not match',
        variant: 'error',
      });
      return;
    }

    setSavingAccountPassword(true);
    try {
      await updateAccountPassword(newAccountPassword);
      setNewAccountPassword('');
      setConfirmAccountPassword('');
      showToast({
        title: 'Account password updated',
        description: 'Your login password has been changed.',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Password change failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setSavingAccountPassword(false);
    }
  };

  const handleChangeMasterPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMaster) {
      showToast({
        title: 'Current master password required',
        variant: 'error',
      });
      return;
    }
    if (newMaster.length < 10) {
      showToast({
        title: 'Master password too short',
        description: 'Use at least 10 characters.',
        variant: 'error',
      });
      return;
    }
    if (newMaster !== confirmNewMaster) {
      showToast({
        title: 'New master passwords do not match',
        variant: 'error',
      });
      return;
    }

    setSavingMaster(true);
    try {
      await updateMasterPassword(currentMaster, newMaster);
      if (nativeAndroid && biometricStatus.enrolled) {
        const updatedBio = await disableBiometricUnlock();
        setBiometricStatus(updatedBio);
      }
      setCurrentMaster('');
      setNewMaster('');
      setConfirmNewMaster('');
      showToast({
        title: 'Master password updated',
        description: 'Your vault encryption key was re-wrapped securely.',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Master password update failed',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setSavingMaster(false);
    }
  };

  const handleLogout = async () => {
    lockVault();
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-text">Settings</h1>
        <p className="mt-0.5 text-sm text-text-secondary">
          Manage your profile, account security, and vault encryption preferences.
        </p>
      </div>

      {/* Profile Information */}
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-base font-semibold text-text">Profile information</h2>
        <p className="mt-0.5 text-xs text-text-secondary">
          Your display name and account email.
        </p>

        <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
          <Input
            label="Email address"
            type="email"
            value={user?.email ?? ''}
            disabled
            hint="Account email is managed through Supabase Auth."
          />

          <Input
            label="Full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Your full name"
            required
          />

          <div className="flex justify-end">
            <Button type="submit" loading={savingProfile}>
              Save profile
            </Button>
          </div>
        </form>
      </section>

      {/* Account Login Password */}
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-base font-semibold text-text">Account login password</h2>
        <p className="mt-0.5 text-xs text-text-secondary">
          Changes the password used to sign in to Passwault. Does not change your
          vault Master Password.
        </p>

        <form onSubmit={handleChangeAccountPassword} className="mt-4 space-y-4">
          <Input
            label="New account password"
            type="password"
            value={newAccountPassword}
            onChange={(e) => setNewAccountPassword(e.target.value)}
            placeholder="At least 8 characters"
            autoComplete="new-password"
          />

          {newAccountPassword && (
            <PasswordStrengthMeter password={newAccountPassword} />
          )}

          <Input
            label="Confirm new account password"
            type="password"
            value={confirmAccountPassword}
            onChange={(e) => setConfirmAccountPassword(e.target.value)}
            placeholder="Re-enter new password"
            autoComplete="new-password"
          />

          <div className="flex justify-end">
            <Button type="submit" loading={savingAccountPassword}>
              Update account password
            </Button>
          </div>
        </form>
      </section>

      {/* Vault Security & Master Password */}
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-tint text-primary">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-text">
              Vault encryption &amp; Master Password
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-text-secondary">
              Credentials are encrypted client-side with AES-256-GCM. Your Master
              Password derives a key-encryption key via PBKDF2-SHA256 (
              {vaultSettings?.kdf_iterations?.toLocaleString() ?? '600,000'} iterations)
              and is never stored in plaintext.
            </p>
          </div>
        </div>

        <div className="space-y-1.5 border-t border-border pt-4">
          <label
            htmlFor="clipboard-timeout"
            className="block text-sm font-medium text-text"
          >
            Auto-clear clipboard after copying
          </label>
          <select
            id="clipboard-timeout"
            value={clipboardClearSeconds}
            onChange={(e) =>
              setClipboardClearSeconds(Number.parseInt(e.target.value, 10))
            }
            className="min-h-[44px] sm:min-h-[40px] w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-text focus:border-primary focus:outline-none sm:w-56"
          >
            <option value={15}>15 seconds</option>
            <option value={30}>30 seconds</option>
            <option value={60}>60 seconds</option>
            <option value={120}>120 seconds</option>
          </select>
        </div>

        {hasVault && (
          <form
            onSubmit={handleChangeMasterPassword}
            className="space-y-4 border-t border-border pt-4"
          >
            <h3 className="text-sm font-medium text-text">
              Change Master Password
            </h3>
            <Input
              label="Current Master Password"
              type="password"
              value={currentMaster}
              onChange={(e) => setCurrentMaster(e.target.value)}
              placeholder="Enter current master password"
              autoComplete="current-password"
            />
            <Input
              label="New Master Password"
              type="password"
              value={newMaster}
              onChange={(e) => setNewMaster(e.target.value)}
              placeholder="At least 10 characters"
              autoComplete="new-password"
            />
            {newMaster && <PasswordStrengthMeter password={newMaster} />}
            <Input
              label="Confirm New Master Password"
              type="password"
              value={confirmNewMaster}
              onChange={(e) => setConfirmNewMaster(e.target.value)}
              placeholder="Re-enter new master password"
              autoComplete="new-password"
            />
            <div className="flex justify-end">
              <Button type="submit" loading={savingMaster}>
                Rotate Master Password
              </Button>
            </div>
          </form>
        )}
      </section>

      {/* Fingerprint Vault Unlock (Android) */}
      {nativeAndroid && biometricStatus.available && (
        <section className="rounded-lg border border-border bg-surface p-5 sm:p-6 space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-tint text-primary">
              <Fingerprint className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-text">
                Fingerprint Vault Unlock
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-text-secondary">
                {biometricStatus.enrolled
                  ? 'Fingerprint unlock is enabled on this device using Android Keystore.'
                  : 'Lock your vault and unlock with your Master Password once to enable Fingerprint unlock.'}
              </p>
            </div>
          </div>

          {biometricStatus.enrolled && (
            <div className="flex justify-end border-t border-border pt-3">
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  const updated = await disableBiometricUnlock();
                  setBiometricStatus(updated);
                  showToast({
                    title: 'Fingerprint unlock disabled',
                    variant: 'info',
                  });
                }}
              >
                Disable Fingerprint Unlock
              </Button>
            </div>
          )}
        </section>
      )}

      {/* Android System Autofill */}
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-tint text-primary">
            <Smartphone className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-text">
              Android System Autofill
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-text-secondary">
              {nativeAndroid
                ? 'Allow Passwault to detect login fields in mobile browsers and apps, autofill saved credentials, and capture new logins.'
                : 'Available when running Passwault as an Android APK via Capacitor. Enables system-wide autofill across phone apps and mobile browsers.'}
            </p>
          </div>
        </div>

        {nativeAndroid && (
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs">
                <span className="text-text-muted">Autofill service status: </span>
                <span
                  className={`font-semibold ${
                    autofillStatus.enabled ? 'text-success' : 'text-warning'
                  }`}
                >
                  {autofillStatus.enabled ? 'Enabled' : 'Not enabled'}
                </span>
              </div>
              <Button
                variant={autofillStatus.enabled ? 'outline' : 'primary'}
                size="sm"
                onClick={async () => {
                  try {
                    const updated = await requestEnableAndroidAutofill();
                    setAutofillStatus(updated);
                  } catch (err) {
                    showToast({
                      title: 'Autofill unavailable',
                      description:
                        err instanceof Error ? err.message : 'Unable to open system settings.',
                      variant: 'error',
                    });
                  }
                }}
              >
                {autofillStatus.enabled ? 'Manage Android Autofill' : 'Enable Android Autofill'}
              </Button>
            </div>
            <p className="text-[11px] leading-relaxed text-text-muted">
              For Chrome: open <strong>Chrome → Settings → Autofill services</strong> and
              select <strong>Autofill using another service</strong> so Chrome uses Passwault
              instead of Google Password Manager.
            </p>
          </div>
        )}
      </section>

      {/* Session & Actions */}
      <section className="rounded-lg border border-border bg-surface p-5 sm:p-6">
        <h2 className="text-base font-semibold text-text">Session</h2>
        <p className="mt-0.5 text-xs text-text-secondary">
          Signed in as <span className="font-medium text-text">{user?.email}</span>.
          Vault status:{' '}
          <span className="font-medium text-text">
            {isUnlocked ? 'Unlocked in memory' : 'Locked'}
          </span>
          .
        </p>

        <div className="mt-4 flex flex-wrap gap-2.5">
          {isUnlocked && (
            <Button
              variant="outline"
              onClick={() => {
                lockVault();
                showToast({ title: 'Vault locked', variant: 'info' });
              }}
            >
              <Lock className="h-4 w-4" aria-hidden="true" />
              Lock vault
            </Button>
          )}
          <Button variant="danger" onClick={handleLogout}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </Button>
        </div>
      </section>
    </div>
  );
}
