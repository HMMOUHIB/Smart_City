// Loads backend/.env into process.env (no dependency needed). Existing variables win.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function loadEnv() {
  // --aws: talk to the real AWS account, ignore the local .env (DynamoDB Local endpoint, etc.)
  if (process.argv.includes('--aws')) {
    delete process.env.DYNAMODB_ENDPOINT;
    return;
  }
  const file = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (!m || line.trim().startsWith('#')) continue;
    const value = m[2].replace(/^['"]|['"]$/g, '');
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}
