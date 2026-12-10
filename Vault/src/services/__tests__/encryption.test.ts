import { describe, it, expect } from 'vitest';
import {
  createVaultKeyBundle,
  decryptField,
  encryptField,
  rewrapVaultKey,
  unlockVaultKey,
} from '../encryption.service';
import {
  evaluatePasswordStrength,
  generateSecurePassword,
} from '../../utils/password';
import { compareSemver, normalizeVersion } from '../update.service';

describe('Encryption Service (AES-256-GCM + PBKDF2)', () => {
  it('creates a vault key bundle, unlocks it, and encrypts/decrypts fields', async () => {
    const masterPassword = 'Correct-Horse-Battery-Staple-99!';
    const bundle = await createVaultKeyBundle(masterPassword);

    expect(bundle.encryptedVaultKey).toBeTruthy();
    expect(bundle.kdfSalt).toBeTruthy();
    expect(bundle.keyIv).toBeTruthy();
    expect(bundle.kdfIterations).toBe(600_000);

    const unlockedKey = await unlockVaultKey(masterPassword, {
      encrypted_vault_key: bundle.encryptedVaultKey,
      kdf_salt: bundle.kdfSalt,
      key_iv: bundle.keyIv,
      kdf_iterations: bundle.kdfIterations,
    });

    const secret = 'S3cur3!Passw0rd#2026';
    const cipherA = await encryptField(secret, unlockedKey);
    const cipherB = await encryptField(secret, unlockedKey);

    // Unique random IVs ensure identical plaintexts produce different ciphertexts
    expect(cipherA).not.toBe(cipherB);
    expect(cipherA.startsWith('v1:')).toBe(true);

    const decryptedA = await decryptField(cipherA, unlockedKey);
    const decryptedB = await decryptField(cipherB, unlockedKey);
    expect(decryptedA).toBe(secret);
    expect(decryptedB).toBe(secret);
  });

  it('rejects an incorrect master password', async () => {
    const bundle = await createVaultKeyBundle('MasterKey#12345');

    await expect(
      unlockVaultKey('WrongMasterKey', {
        encrypted_vault_key: bundle.encryptedVaultKey,
        kdf_salt: bundle.kdfSalt,
        key_iv: bundle.keyIv,
        kdf_iterations: bundle.kdfIterations,
      })
    ).rejects.toThrow('Incorrect master password.');
  });

  it('rotates master password while preserving decryption of existing ciphertexts', async () => {
    const oldMaster = 'OldMaster#Pass123';
    const newMaster = 'NewMaster#Pass456';
    const bundle = await createVaultKeyBundle(oldMaster);

    const ciphertext = await encryptField('alice@example.com', bundle.vaultKey);

    const rotated = await rewrapVaultKey(oldMaster, newMaster, {
      encrypted_vault_key: bundle.encryptedVaultKey,
      kdf_salt: bundle.kdfSalt,
      key_iv: bundle.keyIv,
      kdf_iterations: bundle.kdfIterations,
    });

    const unlockedWithNew = await unlockVaultKey(newMaster, {
      encrypted_vault_key: rotated.encryptedVaultKey,
      kdf_salt: rotated.kdfSalt,
      key_iv: rotated.keyIv,
      kdf_iterations: rotated.kdfIterations,
    });

    expect(await decryptField(ciphertext, unlockedWithNew)).toBe('alice@example.com');
  });
});

describe('Password Generator & Strength Evaluator', () => {
  it('generates passwords of requested length using enabled character pools', () => {
    const pwd = generateSecurePassword({
      length: 20,
      uppercase: true,
      lowercase: true,
      numbers: true,
      symbols: true,
    });

    expect(pwd).toHaveLength(20);
    expect(/[A-Z]/.test(pwd)).toBe(true);
    expect(/[a-z]/.test(pwd)).toBe(true);
    expect(/[0-9]/.test(pwd)).toBe(true);
    expect(/[^A-Za-z0-9]/.test(pwd)).toBe(true);
  });

  it('evaluates weak and strong passwords accurately', () => {
    expect(evaluatePasswordStrength('abc').score).toBe(1);
    expect(evaluatePasswordStrength('Correct!Horse99Battery').score).toBe(4);
  });
});

describe('Update Service Version Comparison', () => {
  it('normalizes version tags and compares semver accurately', () => {
    expect(normalizeVersion('v1.0.12')).toBe('1.0.12');
    expect(compareSemver('v1.0.12', '1.0.9')).toBe(1);
    expect(compareSemver('1.0.9', 'v1.0.9')).toBe(0);
    expect(compareSemver('1.0.8', 'v1.0.10')).toBe(-1);
  });
});
