// src/deployment/license/license-crypto.util.ts
import {
  createPrivateKey,
  createPublicKey,
  KeyObject,
  sign as cryptoSign,
  verify as cryptoVerify,
} from 'crypto';

const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');

export function importPublicKey(raw: string): KeyObject {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    throw new Error('Public key is empty');
  }

  if (trimmed.includes('-----BEGIN')) {
    return createPublicKey(trimmed);
  }

  const decoded = Buffer.from(trimmed, 'base64');
  if (decoded.length === 32) {
    return createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, decoded]),
      format: 'der',
      type: 'spki',
    });
  }

  return createPublicKey({ key: decoded, format: 'der', type: 'spki' });
}

export function importPrivateKey(raw: string): KeyObject {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    throw new Error('Private key is empty');
  }

  if (trimmed.includes('-----BEGIN')) {
    return createPrivateKey(trimmed);
  }

  const decoded = Buffer.from(trimmed, 'base64');
  if (decoded.length === 32) {
    return createPrivateKey({
      key: Buffer.concat([ED25519_PKCS8_PREFIX, decoded]),
      format: 'der',
      type: 'pkcs8',
    });
  }

  return createPrivateKey({ key: decoded, format: 'der', type: 'pkcs8' });
}

export function verifySignature(
  payloadRaw: string,
  signatureBase64: string,
  publicKey: KeyObject,
): boolean {
  try {
    const signature = Buffer.from((signatureBase64 || '').trim(), 'base64');
    if (signature.length !== 64) {
      return false;
    }

    return cryptoVerify(
      null,
      Buffer.from(payloadRaw, 'utf8'),
      publicKey,
      signature,
    );
  } catch {
    return false;
  }
}

export function signPayload(
  payloadRaw: string,
  privateKey: KeyObject,
): string {
  return cryptoSign(
    null,
    Buffer.from(payloadRaw, 'utf8'),
    privateKey,
  ).toString('base64');
}
