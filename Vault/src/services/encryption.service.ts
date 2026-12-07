const PBKDF2_ITERATIONS = 600_000;
const ENCRYPTION_VERSION = 1;
const AES_GCM_IV_BYTES = 12;
const KDF_SALT_BYTES = 16;
const CIPHERTEXT_PREFIX = 'v1';

function getCrypto(): Crypto {
  if (typeof globalThis.crypto === 'undefined' || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API is not available in this environment.');
  }
  return globalThis.crypto;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateRandomBytes(length: number): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(length);
  const bytes = new Uint8Array(buffer);
  getCrypto().getRandomValues(bytes);
  return bytes;
}

export async function deriveKeyFromMasterPassword(
  masterPassword: string,
  saltBase64: string,
  iterations: number = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const crypto = getCrypto();
  const encoder = new TextEncoder();
  const passwordBytes = encoder.encode(masterPassword);
  const saltBytes = fromBase64(saltBase64);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    passwordBytes,
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface CreatedVaultKeyBundle {
  vaultKey: CryptoKey;
  encryptedVaultKey: string;
  kdfSalt: string;
  keyIv: string;
  kdfIterations: number;
  encryptionVersion: number;
}

export async function createVaultKeyBundle(
  masterPassword: string
): Promise<CreatedVaultKeyBundle> {
  const crypto = getCrypto();

  const rawVaultKey = generateRandomBytes(32);
  const kdfSalt = toBase64(generateRandomBytes(KDF_SALT_BYTES));
  const keyIvBytes = generateRandomBytes(AES_GCM_IV_BYTES);
  const keyIv = toBase64(keyIvBytes);

  const kek = await deriveKeyFromMasterPassword(
    masterPassword,
    kdfSalt,
    PBKDF2_ITERATIONS
  );

  const encryptedBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: keyIvBytes,
    },
    kek,
    rawVaultKey
  );

  const vaultKey = await crypto.subtle.importKey(
    'raw',
    rawVaultKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  rawVaultKey.fill(0);

  return {
    vaultKey,
    encryptedVaultKey: toBase64(new Uint8Array(encryptedBuffer)),
    kdfSalt,
    keyIv,
    kdfIterations: PBKDF2_ITERATIONS,
    encryptionVersion: ENCRYPTION_VERSION,
  };
}

export interface VaultKeyMaterial {
  encrypted_vault_key: string;
  kdf_salt: string;
  key_iv: string;
  kdf_iterations: number;
}

export async function unlockVaultKey(
  masterPassword: string,
  settings: VaultKeyMaterial
): Promise<CryptoKey> {
  const crypto = getCrypto();
  const kek = await deriveKeyFromMasterPassword(
    masterPassword,
    settings.kdf_salt,
    settings.kdf_iterations
  );

  const iv = fromBase64(settings.key_iv);
  const encryptedBytes = fromBase64(settings.encrypted_vault_key);

  let rawVaultKeyBuffer: ArrayBuffer;
  try {
    rawVaultKeyBuffer = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv,
      },
      kek,
      encryptedBytes
    );
  } catch {
    throw new Error('Incorrect master password.');
  }

  const rawVaultKey = new Uint8Array(rawVaultKeyBuffer);
  const vaultKey = await crypto.subtle.importKey(
    'raw',
    rawVaultKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );

  rawVaultKey.fill(0);
  return vaultKey;
}

export async function rewrapVaultKey(
  currentMasterPassword: string,
  newMasterPassword: string,
  settings: VaultKeyMaterial
): Promise<{
  encryptedVaultKey: string;
  kdfSalt: string;
  keyIv: string;
  kdfIterations: number;
}> {
  const crypto = getCrypto();
  const currentKek = await deriveKeyFromMasterPassword(
    currentMasterPassword,
    settings.kdf_salt,
    settings.kdf_iterations
  );

  let rawVaultKeyBuffer: ArrayBuffer;
  try {
    rawVaultKeyBuffer = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: fromBase64(settings.key_iv),
      },
      currentKek,
      fromBase64(settings.encrypted_vault_key)
    );
  } catch {
    throw new Error('Current master password is incorrect.');
  }

  const rawVaultKey = new Uint8Array(rawVaultKeyBuffer);
  const newSalt = toBase64(generateRandomBytes(KDF_SALT_BYTES));
  const newIvBytes = generateRandomBytes(AES_GCM_IV_BYTES);
  const newKek = await deriveKeyFromMasterPassword(
    newMasterPassword,
    newSalt,
    PBKDF2_ITERATIONS
  );

  const reEncryptedBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: newIvBytes,
    },
    newKek,
    rawVaultKey
  );

  rawVaultKey.fill(0);

  return {
    encryptedVaultKey: toBase64(new Uint8Array(reEncryptedBuffer)),
    kdfSalt: newSalt,
    keyIv: toBase64(newIvBytes),
    kdfIterations: PBKDF2_ITERATIONS,
  };
}

export async function encryptField(
  plaintext: string,
  vaultKey: CryptoKey
): Promise<string> {
  const crypto = getCrypto();
  const encoder = new TextEncoder();
  const iv = generateRandomBytes(AES_GCM_IV_BYTES);
  const encoded = encoder.encode(plaintext);

  const ciphertextBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
    },
    vaultKey,
    encoded
  );

  return `${CIPHERTEXT_PREFIX}:${toBase64(iv)}:${toBase64(new Uint8Array(ciphertextBuffer))}`;
}

export async function decryptField(
  payload: string,
  vaultKey: CryptoKey
): Promise<string> {
  const crypto = getCrypto();
  const parts = payload.split(':');
  if (parts.length !== 3 || parts[0] !== CIPHERTEXT_PREFIX) {
    throw new Error('Unsupported encrypted payload format.');
  }

  const iv = fromBase64(parts[1]);
  const ciphertext = fromBase64(parts[2]);

  const plaintextBuffer = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv,
    },
    vaultKey,
    ciphertext
  );

  return new TextDecoder().decode(plaintextBuffer);
}
