const UPPERCASE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWERCASE_CHARS = 'abcdefghijkmnopqrstuvwxyz';
const NUMBER_CHARS = '23456789';
const SYMBOL_CHARS = '!@#$%^&*()-_=+[]{}|;:,.<>?';

function getSecureRandomInt(maxExclusive: number): number {
  const buf = new Uint32Array(1);
  const maxValid = Math.floor(0xffffffff / maxExclusive) * maxExclusive;
  let value: number;
  do {
    crypto.getRandomValues(buf);
    value = buf[0];
  } while (value >= maxValid);
  return value % maxExclusive;
}

export function generateSecurePassword(length = 20): string {
  const pools = [UPPERCASE_CHARS, LOWERCASE_CHARS, NUMBER_CHARS, SYMBOL_CHARS];
  const combined = pools.join('');
  const chars: string[] = pools.map((pool) => pool[getSecureRandomInt(pool.length)]);

  while (chars.length < length) {
    chars.push(combined[getSecureRandomInt(combined.length)]);
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = getSecureRandomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
