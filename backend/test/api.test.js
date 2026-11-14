// API + failure tests: call the real Lambda handlers with API Gateway events, against DynamoDB Local.
// Needs DYNAMODB_ENDPOINT (backend/.env). Each run uses a fresh table, so your dev data is untouched.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { marshall } from '@aws-sdk/util-dynamodb';
import { loadEnv } from '../scripts/env.js';

loadEnv();
const endpoint = process.env.DYNAMODB_ENDPOINT;
const reachable = endpoint ? await fetch(endpoint).then(() => true, () => false) : false;
const dataDir = mkdtempSync(join(tmpdir(), 'smartcity-test-'));
Object.assign(process.env, {
  TABLE_NAME: `SmartCityTest${Date.now()}`, STORAGE: 'local', LOCAL_DATA_DIR: dataDir,
  JWT_SECRET: 'test-secret', METRICS: 'off',
});
// Keep the test output readable: business logs go to /dev/null.
const realLog = console.log;

const skip = !reachable && `DynamoDB not reachable at ${endpoint} - start it with "docker compose up -d"`;
let H; // handlers
let tokens = {};
let users = {};

async function call(handler, method, resource, { params, body, token, query } = {}) {
  let path = resource;
  for (const [k, v] of Object.entries(params || {})) path = path.replace(`{${k}}`, v);
  const res = await handler({
    httpMethod: method, resource, path, pathParameters: params || null, queryStringParameters: query || null,
    headers: token ? { Authorization: `Bearer ${token}` } : {}, body: body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body),
  }, { awsRequestId: 'test' });
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
}

before(async () => {
  if (skip) return;
  console.log = () => {};
  const { createTable } = await import('../scripts/table.js');
  await createTable();
  const { DEFAULT_CATEGORIES, putCategory } = await import('../src/data/categories.js');
  for (const c of DEFAULT_CATEGORIES) await putCategory(c);
  const { createUser } = await import('../src/data/users.js');
  const { signToken } = await import('../src/lib/auth.js');
  const make = async (key, role) => {
    const u = await createUser({ name: key, email: `${key}@test.tn`, password: 'Password1!', role });
    users[key] = u;
    tokens[key] = signToken({ sub: u.id, role, name: key });
  };
  await make('admin', 'ADMIN');
  await make('op1', 'OPERATOR');
  await make('op2', 'OPERATOR');
  await make('cit1', 'CITIZEN');
  await make('cit2', 'CITIZEN');
  H = {
    auth: (await import('../src/handlers/auth.js')).handler,
    inc: (await import('../src/handlers/incidents.js')).handler,
    admin: (await import('../src/handlers/admin.js')).handler,
    photo: (await import('../src/handlers/photoProcessor.js')).handler,
    notifier: await import('../src/handlers/notifier.js'),
    storage: await import('../src/lib/storage.js'),
  };
});

after(async () => {
  console.log = realLog;
  rmSync(dataDir, { recursive: true, force: true });
  if (skip) return;
  const { DeleteTableCommand } = await import('@aws-sdk/client-dynamodb');
  const { rawClient } = await import('../scripts/table.js');
  await rawClient().send(new DeleteTableCommand({ TableName: process.env.TABLE_NAME })).catch(() => {});
});

const report = (token, overrides = {}) => call(H.inc, 'POST', '/reports', {
  token,
  body: { categoryCode: 'STREETLIGHT', severity: 'LOW', description: "Lampadaire cassé près de l'université", lat: 36.8936, lng: 10.1873, ...overrides },
});

test('auth: register, login, wrong password, missing token', { skip }, async () => {
  const reg = await call(H.auth, 'POST', '/auth/register', { body: { name: 'Salma', email: 'salma@test.tn', password: 'Secret123!' } });
  assert.equal(reg.status, 201);
  assert.equal(reg.body.user.role, 'CITIZEN', 'self-registration always gives CITIZEN');
  assert.equal(reg.body.user.passwordHash, undefined, 'hash never leaves the server');
  const dup = await call(H.auth, 'POST', '/auth/register', { body: { name: 'Salma', email: 'SALMA@test.tn', password: 'Secret123!' } });
  assert.equal(dup.status, 409);
  const ok = await call(H.auth, 'POST', '/auth/login', { body: { email: 'salma@test.tn', password: 'Secret123!' } });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.token);
  const bad = await call(H.auth, 'POST', '/auth/login', { body: { email: 'salma@test.tn', password: 'nope' } });
  assert.equal(bad.status, 401);
  assert.equal((await call(H.auth, 'GET', '/me')).status, 401);
  assert.equal((await call(H.auth, 'GET', '/me', { token: 'abc.def.ghi' })).status, 401);
});

test('validation errors are 400 and name the field', { skip }, async () => {
  const r = await report(tokens.cit1, { lat: 200 });
  assert.equal(r.status, 400);
  assert.equal(r.body.error.details.field, 'lat');
  const r2 = await report(tokens.cit1, { categoryCode: 'NOPE' });
  assert.equal(r2.body.error.details.field, 'categoryCode');
  const r3 = await call(H.inc, 'POST', '/reports', { token: tokens.cit1, body: '{not json' });
  assert.equal(r3.status, 400);
});

test('roles are checked on the server', { skip }, async () => {
  assert.equal((await call(H.inc, 'GET', '/incidents', { token: tokens.cit1 })).status, 403);
  assert.equal((await call(H.admin, 'GET', '/admin/stats', { token: tokens.op1 })).status, 403);
  assert.equal((await report(tokens.op1)).status, 403, 'operators do not file reports');
  assert.equal((await call(H.admin, 'POST', '/admin/operators', { token: tokens.cit1, body: {} })).status, 403);
});

test('full scenario: duplicate linking, strict lifecycle, assignment, notifications', { skip }, async () => {
  // Citizen 1 reports, citizen 2 reports the same street light 40 m away -> same incident.
  const first = await report(tokens.cit1);
  assert.equal(first.status, 201);
  assert.equal(first.body.outcome, 'CREATED');
  const id = first.body.incident.id;
  const second = await report(tokens.cit2, { lat: 36.8939, lng: 10.1875, description: 'Le lampadaire devant la fac est cassé' });
  assert.equal(second.body.outcome, 'LINKED');
  assert.equal(second.body.incident.id, id);
  assert.equal(second.body.incident.reportCount, 2);

  // Citizen 2 can see the incident (they reported it); citizen 2 sees citizen 1's report anonymised.
  const seen = await call(H.inc, 'GET', '/incidents/{id}', { token: tokens.cit2, params: { id } });
  assert.equal(seen.status, 200);
  assert.equal(seen.body.reports.length, 2);
  assert.ok(seen.body.reports.every((r) => r.mine || r.citizenId === undefined));

  const go = (token, to, extra = {}) => call(H.inc, 'POST', '/incidents/{id}/transitions', { token, params: { id }, body: { to, ...extra } });

  // Skipping steps is refused.
  const skipStep = await go(tokens.admin, 'CLOSED');
  assert.equal(skipStep.status, 422);
  assert.equal(skipStep.body.error.code, 'INVALID_TRANSITION');
  assert.equal((await go(tokens.cit1, 'REVIEWED')).status, 403);
  // Assign before review is refused.
  assert.equal((await call(H.inc, 'POST', '/incidents/{id}/assign', { token: tokens.op1, params: { id }, body: { operatorId: users.op1.id } })).status, 422);

  assert.equal((await go(tokens.op1, 'REVIEWED')).status, 200);
  const assigned = await call(H.inc, 'POST', '/incidents/{id}/assign', { token: tokens.op1, params: { id }, body: { operatorId: users.op1.id } });
  assert.equal(assigned.status, 200);
  assert.equal(assigned.body.incident.status, 'ASSIGNED');

  // Another operator can no longer see or move it.
  assert.equal((await call(H.inc, 'GET', '/incidents/{id}', { token: tokens.op2, params: { id } })).status, 403);
  assert.equal((await go(tokens.op2, 'IN_PROGRESS')).status, 403);

  assert.equal((await go(tokens.op1, 'IN_PROGRESS')).status, 200);
  assert.equal((await go(tokens.op1, 'RESOLVED')).status, 400, 'a resolution note is required');
  assert.equal((await go(tokens.op1, 'RESOLVED', { note: 'Ampoule et starter remplacés.' })).status, 200);
  const comment = await call(H.inc, 'POST', '/incidents/{id}/comments', { token: tokens.op1, params: { id }, body: { text: 'Vérifié sur place ce soir.' } });
  assert.equal(comment.status, 201);
  assert.equal((await go(tokens.op1, 'CLOSED')).status, 200);
  assert.equal((await go(tokens.op1, 'CLOSED')).status, 422, 'nothing after CLOSED');

  const detail = await call(H.inc, 'GET', '/incidents/{id}', { token: tokens.admin, params: { id } });
  const kinds = detail.body.events.map((e) => e.kind);
  assert.deepEqual(kinds.filter((k) => k === 'STATUS_CHANGED').length, 4);
  assert.ok(kinds.includes('CREATED') && kinds.includes('REPORT_LINKED') && kinds.includes('ASSIGNED'));
  assert.ok(detail.body.events.every((e) => e.at && e.by), 'every change is timestamped with its author');

  // Notifier: feed it the stream record DynamoDB would produce for RESOLVED -> CLOSED.
  const image = (status) => marshall({ PK: `INC#${id}`, SK: 'META', id, status, categoryLabel: 'Éclairage' });
  await H.notifier.handler({ Records: [{ eventName: 'MODIFY', dynamodb: { OldImage: image('RESOLVED'), NewImage: image('CLOSED') } }] });
  for (const who of ['cit1', 'cit2']) {
    const n = await call(H.auth, 'GET', '/me/notifications', { token: tokens[who] });
    assert.ok(n.body.items.some((x) => x.kind === 'CLOSED' && x.incidentId === id), `${who} was notified`);
  }
});

test('two operators cannot move the same incident at the same time', { skip }, async () => {
  const { body } = await report(tokens.cit1, { categoryCode: 'WASTE', description: 'Poubelles pleines depuis une semaine', lat: 36.85, lng: 10.20 });
  const id = body.incident.id;
  const results = await Promise.all([tokens.op1, tokens.op2].map((t) => call(H.inc, 'POST', '/incidents/{id}/transitions', { token: t, params: { id }, body: { to: 'REVIEWED' } })));
  const codes = results.map((r) => r.status).sort();
  assert.deepEqual(codes, [200, 409]);
});

test('merge: an operator confirms a suggested duplicate', { skip }, async () => {
  const a = await report(tokens.cit1, { categoryCode: 'ROAD', severity: 'MEDIUM', description: 'Nid de poule dangereux', lat: 36.81, lng: 10.17 });
  // Different category, same spot -> never auto-linked.
  const b = await report(tokens.cit2, { categoryCode: 'TRAFFIC', severity: 'MEDIUM', description: 'Nid de poule dangereux, la circulation bloque', lat: 36.8101, lng: 10.1701 });
  assert.equal(b.body.outcome, 'CREATED');
  assert.ok(b.body.suggestions.some((s) => s.incidentId === a.body.incident.id), 'the first one is suggested');
  const merged = await call(H.inc, 'POST', '/incidents/{id}/merge', { token: tokens.op1, params: { id: b.body.incident.id }, body: { intoId: a.body.incident.id } });
  assert.equal(merged.status, 200);
  assert.equal(merged.body.incident.reportCount, 2);
  const source = await call(H.inc, 'GET', '/incidents/{id}', { token: tokens.admin, params: { id: b.body.incident.id } });
  assert.equal(source.body.incident.status, 'MERGED');
  // Citizen 2 now follows the target incident.
  const mine = await call(H.inc, 'GET', '/reports/mine', { token: tokens.cit2 });
  assert.ok(mine.body.items.some((r) => r.incidentId === a.body.incident.id));
});

test('photos: upload URL, S3 event validates real images and rejects fakes', { skip }, async () => {
  const ask = () => call(H.inc, 'POST', '/uploads', { token: tokens.cit1, body: { purpose: 'REPORT', contentType: 'image/jpeg' } });
  const good = await ask();
  const bad = await ask();
  assert.equal(good.status, 201);
  assert.match(good.body.uploadUrl, /sig=/);
  await H.storage.localWrite(good.body.key, Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1]));
  await H.storage.localWrite(bad.body.key, Buffer.from('<?php echo "not an image"; ?>'));
  await H.photo({ Records: [good, bad].map((u) => ({ s3: { object: { key: encodeURIComponent(u.body.key) } } })) });
  const { getPhoto } = await import('../src/data/photos.js');
  assert.equal((await getPhoto(good.body.key)).status, 'VALID');
  const rejected = await getPhoto(bad.body.key);
  assert.equal(rejected.status, 'REJECTED');
  assert.match(rejected.reason, /not a JPEG/);
  const withBad = await report(tokens.cit1, { photoKey: bad.body.key, lat: 36.7, lng: 10.0 });
  assert.equal(withBad.status, 400);
  const withGood = await report(tokens.cit1, { photoKey: good.body.key, lat: 36.7, lng: 10.0 });
  assert.equal(withGood.status, 201);
  assert.equal((await call(H.inc, 'POST', '/uploads', { token: tokens.cit1, body: { purpose: 'REPORT', contentType: 'application/pdf' } })).status, 400);
});

test('admin: categories, operators and dashboard', { skip }, async () => {
  const cat = await call(H.admin, 'POST', '/admin/categories', { token: tokens.admin, body: { code: 'GRAFFITI', label: 'Tags et graffitis', weight: 0.2 } });
  assert.equal(cat.status, 201);
  assert.equal((await call(H.admin, 'POST', '/admin/categories', { token: tokens.admin, body: { code: 'GRAFFITI', label: 'Autre libellé', weight: 0.2 } })).status, 409);
  assert.equal((await call(H.admin, 'PUT', '/admin/categories/{code}', { token: tokens.admin, params: { code: 'GRAFFITI' }, body: { weight: 2 } })).status, 400);
  const op = await call(H.admin, 'POST', '/admin/operators', { token: tokens.admin, body: { name: 'Op Trois', email: 'op3@test.tn', password: 'Password1!' } });
  assert.equal(op.status, 201);
  assert.equal(op.body.user.role, 'OPERATOR');
  assert.equal((await call(H.admin, 'PATCH', '/admin/users/{id}', { token: tokens.admin, params: { id: users.admin.id }, body: { active: false } })).status, 422);
  const stats = await call(H.admin, 'GET', '/admin/stats', { token: tokens.admin });
  assert.equal(stats.status, 200);
  for (const k of ['total', 'open', 'resolved', 'avgResolutionHours', 'byCategory', 'byZone', 'byPriority']) assert.ok(k in stats.body, k);
  assert.ok(stats.body.resolved >= 1);
  assert.ok(stats.body.avgResolutionHours !== null);
});

test('unknown route and unknown incident', { skip }, async () => {
  assert.equal((await call(H.inc, 'GET', '/nope', { token: tokens.admin })).status, 404);
  assert.equal((await call(H.inc, 'GET', '/incidents/{id}', { token: tokens.admin, params: { id: 'INC-DOESNOTEXIST' } })).status, 404);
});

test('preview + citizen choice: join an existing incident, or force a new one', { skip }, async () => {
  const base = { categoryCode: 'WATER_LEAK', severity: 'HIGH', description: "Fuite d'eau sur le trottoir devant la poste", lat: 36.77, lng: 10.22 };
  const first = await report(tokens.cit1, base);
  const id = first.body.incident.id;

  const preview = await call(H.inc, 'POST', '/reports/preview', { token: tokens.cit2, body: { categoryCode: 'WATER_LEAK', lat: 36.7701, lng: 10.2201, description: "fuite d'eau devant la poste" } });
  assert.equal(preview.status, 200);
  assert.equal(preview.body.matches[0].incidentId, id);
  assert.equal(preview.body.matches[0].reportCount, 1);
  const far = await call(H.inc, 'POST', '/reports/preview', { token: tokens.cit2, body: { categoryCode: 'WATER_LEAK', lat: 36.70, lng: 10.30 } });
  assert.equal(far.body.matches.length, 0);
  assert.equal((await call(H.inc, 'POST', '/reports/preview', { token: tokens.op1, body: {} })).status, 403);

  // "Join their report"
  const joined = await report(tokens.cit2, { ...base, lat: 36.7701, lng: 10.2201, choice: 'join', joinIncidentId: id });
  assert.equal(joined.body.outcome, 'LINKED');
  assert.equal(joined.body.report.linkedBy, 'CITIZEN');
  assert.equal(joined.body.incident.reportCount, 2);
  // "No, it's a different problem": new incident even though it is a strong match, operator still sees the match.
  const separate = await report(tokens.cit2, { ...base, lat: 36.7701, lng: 10.2201, choice: 'new' });
  assert.equal(separate.body.outcome, 'CREATED');
  assert.ok(separate.body.suggestions.some((s) => s.incidentId === id));
  // Joining something that is not a nearby match is refused.
  const wrong = await report(tokens.cit2, { ...base, lat: 36.60, lng: 10.10, choice: 'join', joinIncidentId: id });
  assert.equal(wrong.status, 422);
  assert.equal(wrong.body.error.code, 'NOT_A_DUPLICATE');
});

test('stats: public figures without login, admin date range', { skip }, async () => {
  const pub = await call(H.admin, 'GET', '/stats/public');
  assert.equal(pub.status, 200);
  for (const k of ['total', 'resolved', 'avgResolutionHours']) assert.ok(k in pub.body, k);
  assert.equal(pub.body.byCategory, undefined, 'public stats stay minimal');
  const future = await call(H.admin, 'GET', '/admin/stats', { token: tokens.admin, query: { from: '2099-01-01' } });
  assert.equal(future.body.total, 0);
  const today = new Date().toISOString().slice(0, 10);
  const ranged = await call(H.admin, 'GET', '/admin/stats', { token: tokens.admin, query: { from: today, to: today } });
  assert.ok(ranged.body.total > 0);
  assert.equal((await call(H.admin, 'GET', '/admin/stats', { token: tokens.admin, query: { from: 'yesterday' } })).status, 400);
});
