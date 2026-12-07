import { PasswordGeneratorOptions } from '../types';

const UPPERCASE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWERCASE_CHARS = 'abcdefghijkmnopqrstuvwxyz';
const NUMBER_CHARS = '23456789';
const SYMBOL_CHARS = '!@#$%^&*()-_=+[]{}|;:,.<>?';

function getSecureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 0) {
    throw new Error('maxExclusive must be positive');
  }
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj || !cryptoObj.getRandomValues) {
    throw new Error('Cryptographically secure RNG is unavailable.');
  }

  const maxValid = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
  const buf = new Uint32Array(1);
  let value: number;
  do {
    cryptoObj.getRandomValues(buf);
    value = buf[0];
  } while (value >= maxValid);

  return value % maxExclusive;
}

export function generateSecurePassword(options: PasswordGeneratorOptions): string {
  const pools: string[] = [];
  if (options.uppercase) pools.push(UPPERCASE_CHARS);
  if (options.lowercase) pools.push(LOWERCASE_CHARS);
  if (options.numbers) pools.push(NUMBER_CHARS);
  if (options.symbols) pools.push(SYMBOL_CHARS);

  if (pools.length === 0) {
    throw new Error('Select at least one character set.');
  }

  const length = Math.max(8, Math.min(64, Math.floor(options.length)));
  const combinedPool = pools.join('');
  const chars: string[] = [];

  // Guarantee at least one character from each selected pool
  for (const pool of pools) {
    if (chars.length < length) {
      chars.push(pool[getSecureRandomInt(pool.length)]);
    }
  }

  while (chars.length < length) {
    chars.push(combinedPool[getSecureRandomInt(combinedPool.length)]);
  }

  // Fisher-Yates shuffle using CSPRNG
  for (let i = chars.length - 1; i > 0; i--) {
    const j = getSecureRandomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Very weak' | 'Weak' | 'Fair' | 'Strong' | 'Very strong';
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return { score: 0, label: 'Very weak' };
  }

  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (password.length >= 16) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/\d/.test(password)) points += 1;
  if (/[^A-Za-z0-9]/.test(password)) points += 1;

  if (points <= 1) return { score: 1, label: 'Weak' };
  if (points <= 3) return { score: 2, label: 'Fair' };
  if (points <= 4) return { score: 3, label: 'Strong' };
  return { score: 4, label: 'Very strong' };
}
