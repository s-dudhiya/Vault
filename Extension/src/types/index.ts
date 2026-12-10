export type CredentialCategory =
  | 'General'
  | 'Work'
  | 'Finance'
  | 'Social'
  | 'Shopping'
  | 'Developer'
  | 'Entertainment';

export const CREDENTIAL_CATEGORIES: CredentialCategory[] = [
  'General',
  'Work',
  'Finance',
  'Social',
  'Shopping',
  'Developer',
  'Entertainment',
];

export interface VaultSettings {
  id: string;
  user_id: string;
  encrypted_vault_key: string;
  kdf_salt: string;
  key_iv: string;
  kdf_iterations: number;
  encryption_version: number;
  created_at: string;
  updated_at: string;
}

export interface EncryptedCredentialRow {
  id: string;
  user_id: string;
  platform_name: string;
  username_encrypted: string;
  password_encrypted: string;
  website_url: string | null;
  category: string;
  notes_encrypted: string | null;
  created_at: string;
  updated_at: string;
}

export interface DecryptedCredential {
  id: string;
  user_id: string;
  platform_name: string;
  username: string;
  password: string;
  website_url: string;
  category: CredentialCategory;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface CredentialFormInput {
  platform_name: string;
  username: string;
  password: string;
  website_url: string;
  category: CredentialCategory;
  notes: string;
}

export type VaultStatePayload = {
  authenticated: boolean;
  email: string | null;
  hasVault: boolean;
  unlocked: boolean;
  credentials: DecryptedCredential[];
};
