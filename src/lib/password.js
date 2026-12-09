import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const saltBytes = 16;
const keyBytes = 64;

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8) throw new TypeError('Password must contain at least 8 characters');
  const salt = randomBytes(saltBytes);
  const derived = await scrypt(password, salt, keyBytes);
  return `scrypt$${salt.toString('hex')}$${Buffer.from(derived).toString('hex')}`;
}

export async function verifyPassword(password, encodedHash) {
  if (typeof password !== 'string' || typeof encodedHash !== 'string') return false;
  const [algorithm, saltHex, hashHex, extra] = encodedHash.split('$');
  if (algorithm !== 'scrypt' || !saltHex || !hashHex || extra !== undefined || !/^[\da-f]+$/i.test(saltHex) || !/^[\da-f]+$/i.test(hashHex)) return false;
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  if (salt.length !== saltBytes || expected.length !== keyBytes) return false;
  const actual = Buffer.from(await scrypt(password, salt, expected.length));
  return timingSafeEqual(actual, expected);
}
