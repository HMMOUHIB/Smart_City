import { randomBytes } from 'node:crypto';

// Short, readable ids such as INC-K7Q2M9XD (no 0/O/1/I to avoid confusion when read aloud).
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export function newId(prefix, length = 8) {
  const bytes = randomBytes(length);
  let id = '';
  for (const b of bytes) id += ALPHABET[b % ALPHABET.length];
  return `${prefix}-${id}`;
}

export const nowIso = () => new Date().toISOString();
