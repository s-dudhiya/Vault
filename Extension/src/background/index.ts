import { supabase } from '../services/supabase';
import {
  exportVaultKeyJwk,
  importVaultKeyJwk,
} from '../services/encryption.service';
import {
  createEncryptedCredential,
  deleteCredentialRecord,
  fetchAndDecryptCredentials,
  fetchVaultSettings,
  initializeVault,
  unlockUserVault,
  updateEncryptedCredential,
} from '../services/vault.service';
import {
  CredentialFormInput,
  DecryptedCredential,
  VaultSettings,
  VaultStatePayload,
} from '../types';

let vaultKey: CryptoKey | null = null;
let cachedSettings: VaultSettings | null = null;
let cachedCredentials: DecryptedCredential[] = [];
let pendingSave: {
  hostname: string;
  website_url: string;
  platform_name: string;
  username: string;
  password: string;
} | null = null;

function extractHost(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '').toLowerCase();
  } catch {
    return rawUrl.replace(/^www\./, '').toLowerCase();
  }
}

function matchHost(cred: DecryptedCredential, hostname: string): boolean {
  const target = hostname.replace(/^www\./, '').toLowerCase();
  if (!target) return false;

  const urlHost = cred.website_url ? extractHost(cred.website_url) : '';
  const platform = cred.platform_name.toLowerCase();

  if (urlHost && (urlHost === target || target.endsWith(`.${urlHost}`) || urlHost.endsWith(`.${target}`))) {
    return true;
  }
  if (platform && target.includes(platform)) {
    return true;
  }
  return false;
}

const SESSION_JWK_KEY = 'passwault_session_jwk';
const SESSION_CREDS_KEY = 'passwault_session_creds';

async function persistSessionVault(key: CryptoKey, creds: DecryptedCredential[]) {
  if (!chrome.storage?.session) return;
  const jwk = await exportVaultKeyJwk(key);
  await chrome.storage.session.set({
    [SESSION_JWK_KEY]: jwk,
    [SESSION_CREDS_KEY]: creds,
  });
}

async function clearSessionVault() {
  if (!chrome.storage?.session) return;
  await chrome.storage.session.remove([SESSION_JWK_KEY, SESSION_CREDS_KEY]);
}

async function ensureSessionRestored() {
  if (vaultKey || !chrome.storage?.session) return;
  const stored = await chrome.storage.session.get([SESSION_JWK_KEY, SESSION_CREDS_KEY]);
  const jwk = stored[SESSION_JWK_KEY] as JsonWebKey | undefined;
  const creds = stored[SESSION_CREDS_KEY] as DecryptedCredential[] | undefined;
  if (jwk) {
    vaultKey = await importVaultKeyJwk(jwk);
    cachedCredentials = Array.isArray(creds) ? creds : [];
  }
}

async function getCurrentUser() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user ?? null;
}

async function buildState(): Promise<VaultStatePayload> {
  const user = await getCurrentUser();
  if (!user) {
    vaultKey = null;
    cachedSettings = null;
    cachedCredentials = [];
    return {
      authenticated: false,
      email: null,
      hasVault: false,
      unlocked: false,
      credentials: [],
    };
  }

  if (!cachedSettings) {
    cachedSettings = await fetchVaultSettings(user.id);
  }

  return {
    authenticated: true,
    email: user.email ?? null,
    hasVault: Boolean(cachedSettings),
    unlocked: Boolean(vaultKey),
    credentials: vaultKey ? cachedCredentials : [],
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      await ensureSessionRestored();
      switch (message?.type) {
        case 'GET_STATE': {
          sendResponse({ ok: true, state: await buildState() });
          break;
        }

        case 'SIGN_IN': {
          const { email, password } = message.payload as {
            email: string;
            password: string;
          };
          const { error } = await supabase.auth.signInWithPassword({
            email: email.trim(),
            password,
          });
          if (error) throw new Error(error.message);
          cachedSettings = null;
          vaultKey = null;
          cachedCredentials = [];
          sendResponse({ ok: true, state: await buildState() });
          break;
        }

        case 'SIGN_OUT': {
          await supabase.auth.signOut();
          vaultKey = null;
          cachedSettings = null;
          cachedCredentials = [];
          pendingSave = null;
          await clearSessionVault();
          sendResponse({ ok: true, state: await buildState() });
          break;
        }

        case 'SETUP_VAULT': {
          const user = await getCurrentUser();
          if (!user) throw new Error('Not signed in.');
          const { masterPassword } = message.payload as { masterPassword: string };
          const { settings, vaultKey: newKey } = await initializeVault(
            user.id,
            masterPassword
          );
          cachedSettings = settings;
          vaultKey = newKey;
          cachedCredentials = [];
          await persistSessionVault(vaultKey, cachedCredentials);
          sendResponse({ ok: true, state: await buildState() });
          break;
        }

        case 'UNLOCK_VAULT': {
          const user = await getCurrentUser();
          if (!user) throw new Error('Not signed in.');
          if (!cachedSettings) {
            cachedSettings = await fetchVaultSettings(user.id);
          }
          if (!cachedSettings) throw new Error('Vault not initialized.');
          const { masterPassword } = message.payload as { masterPassword: string };
          vaultKey = await unlockUserVault(masterPassword, cachedSettings);
          cachedCredentials = await fetchAndDecryptCredentials(user.id, vaultKey);
          await persistSessionVault(vaultKey, cachedCredentials);
          sendResponse({ ok: true, state: await buildState() });
          break;
        }

        case 'LOCK_VAULT': {
          vaultKey = null;
          cachedCredentials = [];
          await clearSessionVault();
          sendResponse({ ok: true, state: await buildState() });
          break;
        }

        case 'REFRESH_CREDENTIALS': {
          const user = await getCurrentUser();
          if (!user || !vaultKey) throw new Error('Vault is locked.');
          cachedCredentials = await fetchAndDecryptCredentials(user.id, vaultKey);
          await persistSessionVault(vaultKey, cachedCredentials);
          sendResponse({ ok: true, state: await buildState() });
          break;
        }

        case 'GET_MATCHES_FOR_HOST': {
          const user = await getCurrentUser();
          if (!user || !vaultKey) {
            sendResponse({
              ok: true,
              unlocked: false,
              authenticated: Boolean(user),
              matches: [],
            });
            break;
          }
          const hostname = String(message.hostname ?? '');
          const matches = cachedCredentials
            .filter((c) => matchHost(c, hostname))
            .map((c) => ({
              id: c.id,
              platform_name: c.platform_name,
              username: c.username,
              password: c.password,
              website_url: c.website_url,
            }));
          sendResponse({
            ok: true,
            unlocked: true,
            authenticated: true,
            matches,
          });
          break;
        }

        case 'SAVE_CREDENTIAL': {
          const user = await getCurrentUser();
          if (!user || !vaultKey) throw new Error('Unlock Passwault first.');
          const input = message.payload as CredentialFormInput;
          const created = await createEncryptedCredential(user.id, input, vaultKey);
          cachedCredentials = [created, ...cachedCredentials];
          pendingSave = null;
          await persistSessionVault(vaultKey, cachedCredentials);
          sendResponse({ ok: true, credential: created, state: await buildState() });
          break;
        }

        case 'UPDATE_CREDENTIAL': {
          const user = await getCurrentUser();
          if (!user || !vaultKey) throw new Error('Unlock Passwault first.');
          const { id, input } = message.payload as {
            id: string;
            input: CredentialFormInput;
          };
          const updated = await updateEncryptedCredential(user.id, id, input, vaultKey);
          cachedCredentials = cachedCredentials.map((c) =>
            c.id === id ? updated : c
          );
          await persistSessionVault(vaultKey, cachedCredentials);
          sendResponse({ ok: true, credential: updated, state: await buildState() });
          break;
        }

        case 'DELETE_CREDENTIAL': {
          const user = await getCurrentUser();
          if (!user || !vaultKey) throw new Error('Unlock Passwault first.');
          const { id } = message.payload as { id: string };
          await deleteCredentialRecord(user.id, id);
          cachedCredentials = cachedCredentials.filter((c) => c.id !== id);
          await persistSessionVault(vaultKey, cachedCredentials);
          sendResponse({ ok: true, state: await buildState() });
          break;
        }

        case 'SET_PENDING_SAVE': {
          const data = message.payload as typeof pendingSave;
          if (!data || !data.password) {
            sendResponse({ ok: true, shouldPrompt: false });
            break;
          }
          const incomingUser = data.username.trim().toLowerCase();
          const alreadyExists =
            Boolean(vaultKey) &&
            cachedCredentials.some((c) => {
              if (!matchHost(c, data.hostname)) return false;
              if (c.password !== data.password) return false;
              return !incomingUser || c.username.trim().toLowerCase() === incomingUser;
            });
          if (!alreadyExists) {
            pendingSave = data;
          } else {
            pendingSave = null;
          }
          sendResponse({ ok: true, shouldPrompt: !alreadyExists });
          break;
        }

        case 'GET_PENDING_SAVE': {
          sendResponse({
            ok: true,
            unlocked: Boolean(vaultKey),
            pendingSave,
          });
          break;
        }

        case 'CLEAR_PENDING_SAVE': {
          pendingSave = null;
          sendResponse({ ok: true });
          break;
        }

        default:
          sendResponse({ ok: false, error: 'Unknown message type.' });
      }
    } catch (err) {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : 'Unexpected error.',
      });
    }
  })();

  return true;
});
