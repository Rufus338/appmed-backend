// src/license-authority/credential.util.ts
import { createHash, timingSafeEqual } from 'crypto';

export function hashCredential(plain: string): string {
  return createHash('sha256').update(plain).digest('hex');
}

export function credentialMatches(plain: string, hash: string): boolean {
  try {
    const computed = Buffer.from(hashCredential(plain), 'hex');
    const stored = Buffer.from(hash, 'hex');
    if (computed.length !== stored.length) {
      return false;
    }
    return timingSafeEqual(computed, stored);
  } catch {
    return false;
  }
}
