import { createHmac, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain/errors.js';

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

function secretValue(secret) {
  const value = secret ?? process.env.JWT_SECRET;
  if (typeof value !== 'string' || value.length < 32) throw new Error('Set JWT_SECRET to a secret with at least 32 characters');
  return value;
}

function signature(input, secret) {
  return createHmac('sha256', secretValue(secret)).update(input).digest('base64url');
}

export function signToken(user, { secret, expiresInSeconds = 60 * 60 } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({ sub: user.id, email: user.email, role: user.role, iat: now, exp: now + expiresInSeconds });
  const input = `${header}.${payload}`;
  return `${input}.${signature(input, secret)}`;
}

export function verifyToken(token, { secret } = {}) {
  try {
    if (typeof token !== 'string') throw new Error('Missing token');
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('Malformed token');
    const [headerPart, payloadPart, givenSignature] = parts;
    const header = JSON.parse(Buffer.from(headerPart, 'base64url').toString('utf8'));
    if (header.alg !== 'HS256') throw new Error('Unsupported signing algorithm');
    const expected = Buffer.from(signature(`${headerPart}.${payloadPart}`, secret));
    const received = Buffer.from(givenSignature);
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) throw new Error('Invalid signature');
    const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
    if (typeof payload.sub !== 'string' || typeof payload.role !== 'string' || !Number.isInteger(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) {
      throw new Error('Expired or invalid claims');
    }
    return payload;
  } catch {
    throw new DomainError('A valid bearer token is required', 'UNAUTHENTICATED');
  }
}
