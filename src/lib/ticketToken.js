import { createHmac, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain/errors.js';

function readSecret(secret) {
  const value = secret ?? process.env.TICKET_TOKEN_SECRET;
  if (typeof value !== 'string' || value.length < 32) {
    throw new Error('Set TICKET_TOKEN_SECRET to a secret with at least 32 characters');
  }
  if (value === process.env.JWT_SECRET) throw new Error('TICKET_TOKEN_SECRET must be different from JWT_SECRET');
  return value;
}

function sign(encodedPayload, secret) {
  return createHmac('sha256', readSecret(secret)).update(encodedPayload).digest();
}

export function signTicketToken(reference, { secret, issuedAt = Math.floor(Date.now() / 1000) } = {}) {
  if (typeof reference !== 'string' || !reference.trim()) throw new TypeError('A booking reference is required');
  if (!Number.isSafeInteger(issuedAt) || issuedAt < 0) throw new TypeError('issuedAt must be a non-negative whole number');
  // Keep this payload deliberately small and private: no attendee name or email.
  const payload = Buffer.from(JSON.stringify({ reference: reference.trim(), issuedAt })).toString('base64url');
  return `${payload}.${sign(payload, secret).toString('base64url')}`;
}

export function verifyTicketToken(token, { secret } = {}) {
  try {
    if (typeof token !== 'string') throw new Error('Malformed ticket token');
    const parts = token.split('.');
    if (parts.length !== 2 || !parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) throw new Error('Malformed ticket token');
    const [payloadPart, signaturePart] = parts;
    const expected = sign(payloadPart, secret);
    const actual = Buffer.from(signaturePart, 'base64url');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error('Invalid ticket signature');
    const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
    const keys = payload && typeof payload === 'object' && !Array.isArray(payload) ? Object.keys(payload).sort() : [];
    if (keys.length !== 2 || keys[0] !== 'issuedAt' || keys[1] !== 'reference' ||
        typeof payload.reference !== 'string' || !payload.reference ||
        !Number.isSafeInteger(payload.issuedAt) || payload.issuedAt < 0) throw new Error('Invalid ticket claims');
    return payload;
  } catch {
    throw new DomainError('Ticket code is invalid', 'INVALID');
  }
}
