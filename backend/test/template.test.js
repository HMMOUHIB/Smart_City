// Guards against drift: every route in the code must be declared in template.yaml (and vice versa),
// and every function must use LabRole (Learner Lab: no IAM role creation).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { routes as auth } from '../src/handlers/auth.js';
import { routes as incidents } from '../src/handlers/incidents.js';
import { routes as admin } from '../src/handlers/admin.js';

const template = readFileSync(fileURLToPath(new URL('../../template.yaml', import.meta.url)), 'utf8');

test('template.yaml declares exactly the routes the handlers implement', () => {
  const declared = [...template.matchAll(/Path: '?([^'\s,]+)'?, Method: (\w+)/g)].map(([, p, m]) => `${m.toUpperCase()} ${p.trim()}`).sort();
  const code = [...auth, ...incidents, ...admin].map((r) => `${r.method} ${r.path}`).sort();
  assert.deepEqual(declared, code);
});

test('every function uses LabRole and no IAM role is created', () => {
  const functions = template.match(/Type: AWS::Serverless::Function/g).length;
  const roles = template.match(/Role: !Sub 'arn:aws:iam::\$\{AWS::AccountId\}:role\/LabRole'/g).length;
  assert.equal(roles, functions);
  assert.doesNotMatch(template, /AWS::IAM::Role/);
});
