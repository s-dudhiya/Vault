import { isSupabaseConfigured, supabase } from './supabase';
import {
  CredentialCategory,
  CredentialFormInput,
  DecryptedCredential,
  EncryptedCredentialRow,
  VaultSettings,
  CREDENTIAL_CATEGORIES,
} from '../types';
import {
  createVaultKeyBundle,
  decryptField,
  encryptField,
  rewrapVaultKey,
  unlockVaultKey,
} from './encryption.service';
import { normalizeUrl } from '../utils/validation';

function ensureConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured.');
  }
}

function normalizeCategory(value: string): CredentialCategory {
  if (CREDENTIAL_CATEGORIES.includes(value as CredentialCategory)) {
    return value as CredentialCategory;
  }
  return 'General';
}

export async function fetchVaultSettings(
  userId: string
): Promise<VaultSettings | null> {
  ensureConfigured();
  const { data, error } = await supabase
    .from('vault_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data as VaultSettings | null;
}

export async function initializeVault(
  userId: string,
  masterPassword: string
): Promise<{ settings: VaultSettings; vaultKey: CryptoKey }> {
  ensureConfigured();
  const bundle = await createVaultKeyBundle(masterPassword);

  const { data, error } = await supabase
    .from('vault_settings')
    .insert({
      user_id: userId,
      encrypted_vault_key: bundle.encryptedVaultKey,
      kdf_salt: bundle.kdfSalt,
      key_iv: bundle.keyIv,
      kdf_iterations: bundle.kdfIterations,
      encryption_version: bundle.encryptionVersion,
    })
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return {
    settings: data as VaultSettings,
    vaultKey: bundle.vaultKey,
  };
}

export async function unlockUserVault(
  masterPassword: string,
  settings: VaultSettings
): Promise<CryptoKey> {
  return unlockVaultKey(masterPassword, settings);
}

export async function rotateMasterPassword(
  userId: string,
  currentMasterPassword: string,
  newMasterPassword: string,
  currentSettings: VaultSettings
): Promise<VaultSettings> {
  ensureConfigured();
  const rewrapped = await rewrapVaultKey(
    currentMasterPassword,
    newMasterPassword,
    currentSettings
  );

  const { data, error } = await supabase
    .from('vault_settings')
    .update({
      encrypted_vault_key: rewrapped.encryptedVaultKey,
      kdf_salt: rewrapped.kdfSalt,
      key_iv: rewrapped.keyIv,
      kdf_iterations: rewrapped.kdfIterations,
    })
    .eq('user_id', userId)
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as VaultSettings;
}

async function decryptCredentialRow(
  row: EncryptedCredentialRow,
  vaultKey: CryptoKey
): Promise<DecryptedCredential> {
  const [username, password, notes] = await Promise.all([
    decryptField(row.username_encrypted, vaultKey),
    decryptField(row.password_encrypted, vaultKey),
    row.notes_encrypted
      ? decryptField(row.notes_encrypted, vaultKey)
      : Promise.resolve(''),
  ]);

  return {
    id: row.id,
    user_id: row.user_id,
    platform_name: row.platform_name,
    username,
    password,
    website_url: row.website_url ?? '',
    category: normalizeCategory(row.category),
    notes,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function fetchAndDecryptCredentials(
  userId: string,
  vaultKey: CryptoKey
): Promise<DecryptedCredential[]> {
  ensureConfigured();
  const { data, error } = await supabase
    .from('credentials')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  const rows = (data ?? []) as EncryptedCredentialRow[];
  return Promise.all(rows.map((row) => decryptCredentialRow(row, vaultKey)));
}

export async function createEncryptedCredential(
  userId: string,
  input: CredentialFormInput,
  vaultKey: CryptoKey
): Promise<DecryptedCredential> {
  ensureConfigured();
  const [usernameEncrypted, passwordEncrypted, notesEncrypted] = await Promise.all([
    encryptField(input.username.trim(), vaultKey),
    encryptField(input.password, vaultKey),
    input.notes.trim()
      ? encryptField(input.notes.trim(), vaultKey)
      : Promise.resolve(null),
  ]);

  const normalizedUrl = normalizeUrl(input.website_url);

  const { data, error } = await supabase
    .from('credentials')
    .insert({
      user_id: userId,
      platform_name: input.platform_name.trim(),
      username_encrypted: usernameEncrypted,
      password_encrypted: passwordEncrypted,
      website_url: normalizedUrl || null,
      category: input.category,
      notes_encrypted: notesEncrypted,
    })
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return decryptCredentialRow(data as EncryptedCredentialRow, vaultKey);
}

export async function updateEncryptedCredential(
  userId: string,
  credentialId: string,
  input: CredentialFormInput,
  vaultKey: CryptoKey
): Promise<DecryptedCredential> {
  ensureConfigured();
  const [usernameEncrypted, passwordEncrypted, notesEncrypted] = await Promise.all([
    encryptField(input.username.trim(), vaultKey),
    encryptField(input.password, vaultKey),
    input.notes.trim()
      ? encryptField(input.notes.trim(), vaultKey)
      : Promise.resolve(null),
  ]);

  const normalizedUrl = normalizeUrl(input.website_url);

  const { data, error } = await supabase
    .from('credentials')
    .update({
      platform_name: input.platform_name.trim(),
      username_encrypted: usernameEncrypted,
      password_encrypted: passwordEncrypted,
      website_url: normalizedUrl || null,
      category: input.category,
      notes_encrypted: notesEncrypted,
    })
    .eq('id', credentialId)
    .eq('user_id', userId)
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return decryptCredentialRow(data as EncryptedCredentialRow, vaultKey);
}

export async function deleteCredentialRecord(
  userId: string,
  credentialId: string
): Promise<void> {
  ensureConfigured();
  const { error } = await supabase
    .from('credentials')
    .delete()
    .eq('id', credentialId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
