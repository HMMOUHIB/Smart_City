// Passwords: scrypt with a random salt. Tokens: JWT signed with HS256.
// Both use only Node's crypto module, so there is nothing extra to package in the Lambda.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';
import { unauthorized } from './errors.js';

export function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32);
  return `scrypt$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(password, stored) {
  const [scheme, saltB64, hashB64] = String(stored || '').split('$');
  if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = scryptSync(password, Buffer.from(saltB64, 'base64'), expected.length);
  return timingSafeEqual(expected, actual);
}

const b64url = (input) => Buffer.from(input).toString('base64url');
const sign = (data) => createHmac('sha256', config.jwtSecret).update(data).digest('base64url');

export function signToken({ sub, role, name }) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({ sub, role, name, iat: now, exp: now + config.tokenTtlSeconds }));
  return `${header}.${payload}.${sign(`${header}.${payload}`)}`;
}

export function verifyToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw unauthorized('Invalid token');
  const [header, payload, signature] = parts;
  const expected = Buffer.from(sign(`${header}.${payload}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw unauthorized('Invalid token');
  let claims;
  try {
    claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    throw unauthorized('Invalid token');
  }
  if (!claims.exp || claims.exp < Math.floor(Date.now() / 1000)) throw unauthorized('Session expired, please log in again');
  return { id: claims.sub, role: claims.role, name: claims.name };
}
