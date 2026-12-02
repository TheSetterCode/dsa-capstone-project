import { randomBytes, randomUUID } from 'node:crypto';

const REFERENCE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const REFERENCE_LENGTH = 8;

export function newId() {
  return randomUUID();
}

export function newReference() {
  // Rejection sampling avoids modulo bias while keeping codes easy to read aloud.
  const limit = Math.floor(256 / REFERENCE_ALPHABET.length) * REFERENCE_ALPHABET.length;
  let reference = '';
  while (reference.length < REFERENCE_LENGTH) {
    for (const byte of randomBytes(REFERENCE_LENGTH)) {
      if (byte < limit) reference += REFERENCE_ALPHABET[byte % REFERENCE_ALPHABET.length];
      if (reference.length === REFERENCE_LENGTH) break;
    }
  }
  return reference;
}
