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

export interface UserProfile {
  id: string;
  full_name: string;
  created_at: string;
  updated_at: string;
}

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

export type SortOption = 'updated_desc' | 'created_desc' | 'alpha_asc';

export interface PasswordGeneratorOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
}

export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}
