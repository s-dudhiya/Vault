import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  CredentialFormInput,
  DecryptedCredential,
  VaultSettings,
} from '../types';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import {
  createEncryptedCredential,
  deleteCredentialRecord,
  fetchAndDecryptCredentials,
  fetchVaultSettings,
  initializeVault,
  rotateMasterPassword,
  unlockUserVault,
  updateEncryptedCredential,
} from '../services/vault.service';
import {
  clearAndroidAutofillCache,
  consumePendingAndroidAutofillSaves,
  syncCredentialsToAndroidAutofill,
} from '../services/autofill.service';

interface VaultContextValue {
  vaultSettings: VaultSettings | null;
  hasVault: boolean;
  isUnlocked: boolean;
  isCheckingVault: boolean;
  credentials: DecryptedCredential[];
  isLoadingCredentials: boolean;
  clipboardClearSeconds: number;
  setClipboardClearSeconds: (seconds: number) => void;
  setupVault: (masterPassword: string) => Promise<void>;
  unlockVault: (masterPassword: string) => Promise<void>;
  lockVault: () => void;
  refreshCredentials: () => Promise<void>;
  addCredential: (input: CredentialFormInput) => Promise<DecryptedCredential>;
  updateCredential: (
    credentialId: string,
    input: CredentialFormInput
  ) => Promise<DecryptedCredential>;
  deleteCredential: (credentialId: string) => Promise<void>;
  updateMasterPassword: (
    currentMasterPassword: string,
    newMasterPassword: string
  ) => Promise<void>;
  copySensitiveText: (value: string, label: string) => Promise<void>;
}

const VaultContext = createContext<VaultContextValue | undefined>(undefined);

const CLIPBOARD_PREF_KEY = 'passwault_clipboard_clear_seconds';

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [vaultSettings, setVaultSettings] = useState<VaultSettings | null>(null);
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [isCheckingVault, setIsCheckingVault] = useState<boolean>(false);
  const [credentials, setCredentials] = useState<DecryptedCredential[]>([]);
  const [isLoadingCredentials, setIsLoadingCredentials] = useState<boolean>(false);
  const [clipboardClearSeconds, setClipboardClearSecondsState] = useState<number>(() => {
    const saved = window.localStorage.getItem(CLIPBOARD_PREF_KEY);
    const parsed = saved ? Number.parseInt(saved, 10) : 30;
    return Number.isFinite(parsed) && parsed >= 10 && parsed <= 120 ? parsed : 30;
  });

  const clipboardTimerRef = useRef<number | null>(null);

  const setClipboardClearSeconds = useCallback((seconds: number) => {
    setClipboardClearSecondsState(seconds);
    window.localStorage.setItem(CLIPBOARD_PREF_KEY, String(seconds));
  }, []);

  const lockVault = useCallback(() => {
    setVaultKey(null);
    setCredentials([]);
    void clearAndroidAutofillCache();
  }, []);

  useEffect(() => {
    if (!user) {
      setVaultSettings(null);
      lockVault();
      setIsCheckingVault(false);
      return;
    }

    let isMounted = true;
    setIsCheckingVault(true);

    fetchVaultSettings(user.id)
      .then((settings) => {
        if (!isMounted) return;
        setVaultSettings(settings);
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        showToast({
          title: 'Failed to load vault settings',
          description: err instanceof Error ? err.message : 'Please try again.',
          variant: 'error',
        });
      })
      .finally(() => {
        if (isMounted) setIsCheckingVault(false);
      });

    return () => {
      isMounted = false;
    };
  }, [user, lockVault, showToast]);

  const loadCredentials = useCallback(
    async (userId: string, key: CryptoKey) => {
      setIsLoadingCredentials(true);
      try {
        const pendingSaves = await consumePendingAndroidAutofillSaves();
        const newlySaved: DecryptedCredential[] = [];
        for (const pending of pendingSaves) {
          if (pending.password) {
            const created = await createEncryptedCredential(
              userId,
              {
                platform_name: pending.platform_name || 'Saved Login',
                username: pending.username || '',
                password: pending.password,
                website_url: pending.website_url || '',
                category: 'General',
                notes: 'Captured via Android Autofill',
              },
              key
            );
            newlySaved.push(created);
          }
        }

        const decrypted = await fetchAndDecryptCredentials(userId, key);
        setCredentials(decrypted);
        void syncCredentialsToAndroidAutofill(decrypted);

        if (newlySaved.length > 0) {
          showToast({
            title: `Imported ${newlySaved.length} captured ${
              newlySaved.length === 1 ? 'login' : 'logins'
            }`,
            description: 'Encrypted and saved from Android Autofill.',
            variant: 'success',
          });
        }
      } finally {
        setIsLoadingCredentials(false);
      }
    },
    [showToast]
  );

  const setupVault = useCallback(
    async (masterPassword: string) => {
      if (!user) throw new Error('Not authenticated.');
      const { settings, vaultKey: newKey } = await initializeVault(
        user.id,
        masterPassword
      );
      setVaultSettings(settings);
      setVaultKey(newKey);
      setCredentials([]);
    },
    [user]
  );

  const unlockVault = useCallback(
    async (masterPassword: string) => {
      if (!user) throw new Error('Not authenticated.');
      if (!vaultSettings) throw new Error('Vault is not initialized.');
      const key = await unlockUserVault(masterPassword, vaultSettings);
      setVaultKey(key);
      await loadCredentials(user.id, key);
    },
    [user, vaultSettings, loadCredentials]
  );

  const refreshCredentials = useCallback(async () => {
    if (!user || !vaultKey) return;
    await loadCredentials(user.id, vaultKey);
  }, [user, vaultKey, loadCredentials]);

  const addCredential = useCallback(
    async (input: CredentialFormInput) => {
      if (!user || !vaultKey) {
        throw new Error('Vault is locked.');
      }
      const created = await createEncryptedCredential(user.id, input, vaultKey);
      setCredentials((prev) => {
        const next = [created, ...prev];
        void syncCredentialsToAndroidAutofill(next);
        return next;
      });
      return created;
    },
    [user, vaultKey]
  );

  const updateCredential = useCallback(
    async (credentialId: string, input: CredentialFormInput) => {
      if (!user || !vaultKey) {
        throw new Error('Vault is locked.');
      }
      const updated = await updateEncryptedCredential(
        user.id,
        credentialId,
        input,
        vaultKey
      );
      setCredentials((prev) => {
        const next = prev.map((item) =>
          item.id === credentialId ? updated : item
        );
        void syncCredentialsToAndroidAutofill(next);
        return next;
      });
      return updated;
    },
    [user, vaultKey]
  );

  const deleteCredential = useCallback(
    async (credentialId: string) => {
      if (!user || !vaultKey) {
        throw new Error('Vault is locked.');
      }
      await deleteCredentialRecord(user.id, credentialId);
      setCredentials((prev) => {
        const next = prev.filter((item) => item.id !== credentialId);
        void syncCredentialsToAndroidAutofill(next);
        return next;
      });
    },
    [user, vaultKey]
  );

  const updateMasterPassword = useCallback(
    async (currentMasterPassword: string, newMasterPassword: string) => {
      if (!user || !vaultSettings) {
        throw new Error('Vault is not initialized.');
      }
      const updatedSettings = await rotateMasterPassword(
        user.id,
        currentMasterPassword,
        newMasterPassword,
        vaultSettings
      );
      setVaultSettings(updatedSettings);
    },
    [user, vaultSettings]
  );

  const copySensitiveText = useCallback(
    async (value: string, label: string) => {
      if (!navigator.clipboard) {
        showToast({
          title: 'Clipboard unavailable',
          description: 'Your browser blocked clipboard access.',
          variant: 'error',
        });
        return;
      }

      await navigator.clipboard.writeText(value);
      showToast({
        title: `${label} copied`,
        description: `Clipboard will be cleared in ${clipboardClearSeconds} seconds.`,
        variant: 'success',
      });

      if (clipboardTimerRef.current) {
        window.clearTimeout(clipboardTimerRef.current);
      }

      clipboardTimerRef.current = window.setTimeout(async () => {
        try {
          const current = await navigator.clipboard.readText();
          if (current === value) {
            await navigator.clipboard.writeText('');
          }
        } catch {
          // Browsers may restrict readText without focus; ignore silently.
        }
      }, clipboardClearSeconds * 1000);
    },
    [clipboardClearSeconds, showToast]
  );

  useEffect(() => {
    return () => {
      if (clipboardTimerRef.current) {
        window.clearTimeout(clipboardTimerRef.current);
      }
    };
  }, []);

  return (
    <VaultContext.Provider
      value={{
        vaultSettings,
        hasVault: Boolean(vaultSettings),
        isUnlocked: Boolean(vaultKey),
        isCheckingVault,
        credentials,
        isLoadingCredentials,
        clipboardClearSeconds,
        setClipboardClearSeconds,
        setupVault,
        unlockVault,
        lockVault,
        refreshCredentials,
        addCredential,
        updateCredential,
        deleteCredential,
        updateMasterPassword,
        copySensitiveText,
      }}
    >
      {children}
    </VaultContext.Provider>
  );
}

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) {
    throw new Error('useVault must be used within a VaultProvider');
  }
  return ctx;
}
