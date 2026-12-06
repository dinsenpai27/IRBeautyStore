import * as crypto from 'node:crypto';

const SCRYPT_PREFIX = 'scrypt$';

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${SCRYPT_PREFIX}${salt}$${derived}`;
}

export function verifyPin(pin: string, stored: string): boolean {
  if (!stored) return false;
  if (!stored.startsWith(SCRYPT_PREFIX)) {
    // Backward compatibility with legacy plaintext seed data
    return pin === stored;
  }

  const parts = stored.slice(SCRYPT_PREFIX.length).split('$');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;

  try {
    const derived = crypto.scryptSync(pin, salt, 64);
    const expected = Buffer.from(hexHash, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function isHashedPin(stored: string): boolean {
  return Boolean(stored && stored.startsWith(SCRYPT_PREFIX));
}
