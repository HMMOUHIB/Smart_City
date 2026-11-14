// In-browser stand-in for the API (npm run dev:mock). Same routes, same JSON, same error codes,
// and the SAME business rules: the state machine, priority and duplicate detection are imported
// from backend/src/domain, so the demo behaves exactly like AWS.
import { checkTransition, LIFECYCLE, OPEN_STATUSES } from '../../../backend/src/domain/stateMachine.js';
import { hotspots } from '../../../backend/src/domain/hotspots.js';
import { rankCandidates } from '../../../backend/src/domain/duplicates.js';
import { ZONES, zoneOf } from '../../../backend/src/domain/geo.js';
import { applyPriority, getDb, photoDataUrl, saveDb } from './db.js';

const STATUS_FR = { PENDING: 'signalé', REVIEWED: 'examiné', ASSIGNED: 'confié à un opérateur', IN_PROGRESS: 'en cours de traitement', RESOLVED: 'résolu', CLOSED: 'clôturé', MERGED: 'regroupé avec un autre signalement' };
const delay = () => new Promise((r) => setTimeout(r, 160 + Math.random() * 260));
const now = () => new Date().toISOString();
const rid = (p) => `${p}-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;

class Fail extends Error {
  constructor(status, code, message, details) { super(message); Object.assign(this, { status, code, details }); }
}
const need = (cond, status, code, message, details) => { if (!cond) throw new Fail(status, code, message, details); };
const bad = (field, message) => new Fail(400, 'VALIDATION_ERROR', message, { field });

function auth(headers, roles) {
  const token = (headers.Authorization || '').replace('Bearer ', '');
  const user = getDb().users.find((u) => `mock.${u.id}` === token);
  need(user, 401, 'UNAUTHORIZED', 'Authentication required');
  need(user.active, 403, 'FORBIDDEN', 'This account is deactivated');
  if (roles) need(roles.includes(user.role), 403, 'FORBIDDEN', `This action requires role ${roles.join(' or ')}`);
  return user;
}
const pub = ({ password: _password, ...u }) => u;
const summary = (i) => ({ ...i });
const canSee = (u, i) => u.role === 'ADMIN' || (u.role === 'OPERATOR' && (i.assignedTo === u.id || ['PENDING', 'REVIEWED'].includes(i.status)));

function notify(db, incident, text) {
  const citizens = new Set(db.reports.filter((r) => r.incidentId === incident.id).map((r) => r.citizenId));
  citizens.forEach((userId) => db.notifications.push({ id: rid('NTF'), userId, incidentId: incident.id, kind: incident.status, message: text, createdAt: now() }));
}
function event(db, incident, e) { db.events.push({ incidentId: incident.id, at: now(), ...e }); }

function nearbyRanked(db, report) {
  const open = db.incidents.filter((i) => OPEN_STATUSES.includes(i.status) && Math.abs(i.lat - report.lat) < 0.02 && Math.abs(i.lng - report.lng) < 0.02)
    .map((i) => ({ ...i, descriptions: db.reports.filter((r) => r.incidentId === i.id).slice(-5).map((r) => r.description) }));
  return rankCandidates(report, open);
}

function nextActions(u, i) {
  if (u.role === 'CITIZEN' || i.status === 'MERGED') return [];
  const mine = u.role === 'ADMIN' || i.assignedTo === u.id;
  const a = { PENDING: ['REVIEWED', 'MERGE'], REVIEWED: ['ASSIGN', 'MERGE'], ASSIGNED: mine ? ['IN_PROGRESS', 'REASSIGN'] : [], IN_PROGRESS: mine ? ['RESOLVED', 'EVIDENCE', 'REASSIGN'] : [], RESOLVED: mine ? ['CLOSED', 'EVIDENCE'] : [] }[i.status] || [];
  return mine || ['PENDING', 'REVIEWED'].includes(i.status) ? [...a, 'COMMENT'] : a;
}

const photo = (db, key) => {
  const p = db.photos[key];
  return { key, status: p?.status || 'MISSING', url: p?.status === 'VALID' ? p.url : null, reason: p?.reason };
};

function stats(db, from, to) {
  const all = db.incidents.filter((i) => i.status !== 'MERGED' && (!from || i.createdAt >= from) && (!to || i.createdAt <= `${to}T23:59:59.999Z`));
  const open = all.filter((i) => OPEN_STATUSES.includes(i.status));
  const done = all.filter((i) => ['RESOLVED', 'CLOSED'].includes(i.status));
  const hours = done.filter((i) => i.resolvedAt).map((i) => (new Date(i.resolvedAt) - new Date(i.createdAt)) / 3_600_000);
  const count = (arr, f) => arr.reduce((a, i) => { const k = f(i) || 'N/A'; a[k] = (a[k] || 0) + 1; return a; }, {});
  const end = to ? Math.min(new Date(`${to}T23:59:59Z`).getTime(), Date.now()) : Date.now();
  const start = Math.max(from ? new Date(from).getTime() : end - 13 * 86_400_000, end - 91 * 86_400_000);
  const perDayMap = count(all, (i) => i.createdAt.slice(0, 10));
  const perDay = [];
  for (let t = start; t <= end + 1; t += 86_400_000) { const day = new Date(t).toISOString().slice(0, 10); perDay.push({ day, count: perDayMap[day] || 0 }); }
  return {
    generatedAt: now(), range: { from: from || null, to: to || null }, total: all.length, open: open.length, resolved: done.length,
    reports: all.reduce((s, i) => s + i.reportCount, 0),
    avgResolutionHours: hours.length ? Math.round((hours.reduce((a, b) => a + b, 0) / hours.length) * 10) / 10 : null,
    byStatus: Object.fromEntries(LIFECYCLE.map((s) => [s, all.filter((i) => i.status === s).length])),
    byCategory: count(all, (i) => i.categoryLabel), byZone: count(all, (i) => i.zone), byPriority: count(open, (i) => i.priorityLevel), perDay,
    topOpen: [...open].sort((a, b) => b.priorityScore - a.priorityScore).slice(0, 5),
  };
}

const routes = [
  ['POST', '/auth/login', (db, { body }) => {
    const u = db.users.find((x) => x.email === String(body.email || '').toLowerCase());
    need(u && u.password === body.password, 401, 'UNAUTHORIZED', 'Wrong email or password');
    need(u.active, 403, 'FORBIDDEN', 'This account is deactivated. Contact the administrator.');
    return { token: `mock.${u.id}`, user: pub(u) };
  }],
  ['POST', '/auth/register', (db, { body }) => {
    if (!body.name || body.name.length < 2) throw bad('name', 'Name must be at least 2 characters');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email || '')) throw bad('email', 'Email has an invalid format');
    if (!body.password || body.password.length < 8) throw bad('password', 'Password must be at least 8 characters');
    need(!db.users.some((u) => u.email === body.email.toLowerCase()), 409, 'CONFLICT', 'An account with this email already exists', { field: 'email' });
    const u = { id: rid('USR'), role: 'CITIZEN', name: body.name, email: body.email.toLowerCase(), password: body.password, phone: body.phone, active: true, createdAt: now() };
    db.users.push(u);
    return [201, { token: `mock.${u.id}`, user: pub(u) }];
  }],
  ['GET', '/me', (db, { headers }) => ({ user: pub(auth(headers)) })],
  ['GET', '/me/notifications', (db, { headers }) => {
    const u = auth(headers);
    return { items: db.notifications.filter((n) => n.userId === u.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50) };
  }],
  ['GET', '/categories', (db, { headers }) => {
    const u = auth(headers);
    return { items: db.categories.filter((c) => u.role === 'ADMIN' || c.active).sort((a, b) => b.weight - a.weight) };
  }],
  ['GET', '/zones', () => ({ items: ZONES })],
  ['GET', '/stats/public', (db) => { const s = stats(db); return { total: s.total, open: s.open, resolved: s.resolved, reports: s.reports, avgResolutionHours: s.avgResolutionHours, zones: Object.keys(s.byZone).length, hotspots: hotspots(db.incidents.filter((i) => OPEN_STATUSES.includes(i.status))) }; }],
  ['GET', '/operators', (db, { headers }) => { auth(headers, ['OPERATOR', 'ADMIN']); return { items: db.users.filter((u) => u.role === 'OPERATOR' && u.active).map((u) => ({ id: u.id, name: u.name, zone: u.zone })) }; }],
  ['POST', '/uploads', (db, { headers, body }) => {
    const u = auth(headers);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(body.contentType)) throw bad('contentType', 'File type must be one of: image/jpeg, image/png, image/webp');
    if (body.purpose === 'EVIDENCE') {
      const i = db.incidents.find((x) => x.id === body.incidentId);
      need(i, 404, 'NOT_FOUND', 'Incident not found');
      need(u.role === 'ADMIN' || i.assignedTo === u.id, 403, 'FORBIDDEN', 'Only the assigned operator can add evidence');
      need(['IN_PROGRESS', 'RESOLVED'].includes(i.status), 422, 'EVIDENCE_NOT_ALLOWED', 'Evidence can be added while the incident is IN_PROGRESS or RESOLVED');
    }
    const key = `photos/${(body.purpose || 'report').toLowerCase()}/${u.id}/${rid('IMG')}.jpg`;
    db.photos[key] = { status: 'PENDING', ownerId: u.id, purpose: body.purpose, incidentId: body.incidentId };
    return [201, { key, uploadUrl: `mock-upload://${key}`, method: 'PUT', headers: { 'Content-Type': body.contentType }, expiresIn: 300, maxBytes: 5 * 1024 * 1024 }];
  }],
  ['POST', '/reports/preview', (db, { headers, body }) => {
    auth(headers, ['CITIZEN']);
    const ranked = nearbyRanked(db, { ...body, description: body.description || '', createdAt: now() }).filter((r) => r.decision !== 'NONE');
    return { matches: ranked.slice(0, 3).map((r) => ({ incidentId: r.incident.id, decision: r.decision, score: r.score, distanceM: r.distanceM, parts: r.parts, categoryCode: r.incident.categoryCode, categoryLabel: r.incident.categoryLabel, description: r.incident.description, status: r.incident.status, reportCount: r.incident.reportCount, priorityLevel: r.incident.priorityLevel, lat: r.incident.lat, lng: r.incident.lng, createdAt: r.incident.createdAt })) };
  }],
  ['POST', '/reports', (db, { headers, body }) => {
    const u = auth(headers, ['CITIZEN']);
    const cat = db.categories.find((c) => c.code === body.categoryCode && c.active);
    if (!cat) throw bad('categoryCode', 'Category must be one of the active categories');
    if (!['LOW', 'MEDIUM', 'HIGH'].includes(body.severity)) throw bad('severity', 'Severity is required');
    if (!body.description || body.description.trim().length < 10) throw bad('description', 'Description must be at least 10 characters');
    if (!Number.isFinite(body.lat) || !Number.isFinite(body.lng)) throw bad('lat', 'Latitude is required');
    const report = { id: rid('RPT'), citizenId: u.id, citizenName: u.name, categoryCode: cat.code, severity: body.severity, description: body.description.trim(), lat: body.lat, lng: body.lng, address: body.address, photoKey: body.photoKey, createdAt: now() };
    const ranked = nearbyRanked(db, report);
    const link = (m, linkedBy) => {
      const inc = db.incidents.find((i) => i.id === m.incident.id);
      const similarity = { score: m.score, parts: m.parts, distanceM: m.distanceM };
      db.reports.push({ ...report, incidentId: inc.id, linkedBy, similarity });
      inc.reportCount += 1; inc.updatedAt = now();
      if (report.photoKey) inc.photoKeys.push(report.photoKey);
      event(db, inc, { kind: 'REPORT_LINKED', by: u.id, byName: u.name, details: { reportId: report.id, similarity } });
      applyPriority(db, inc);
      db.notifications.push({ id: rid('NTF'), userId: u.id, incidentId: inc.id, kind: 'LINKED', message: `Votre signalement correspond à l'incident ${inc.id} déjà signalé. Vous suivrez son traitement.`, createdAt: now() });
      return [201, { outcome: 'LINKED', report: { ...report, incidentId: inc.id, linkedBy }, incident: summary(inc), similarity }];
    };
    if (body.choice === 'join') {
      const m = ranked.find((r) => r.incident.id === body.joinIncidentId && r.decision !== 'NONE');
      need(m, 422, 'NOT_A_DUPLICATE', 'This incident is not a nearby open match any more.', { field: 'joinIncidentId' });
      return link(m, 'CITIZEN');
    }
    if (!body.choice && ranked[0]?.decision === 'AUTO') return link(ranked[0], 'AUTO');
    const inc = {
      id: rid('INC'), categoryCode: cat.code, categoryLabel: cat.label, severity: body.severity, description: report.description, address: body.address,
      lat: body.lat, lng: body.lng, zone: zoneOf(body.lat, body.lng), status: 'PENDING', reportCount: 1, reporterId: u.id,
      photoKeys: body.photoKey ? [body.photoKey] : [], evidenceKeys: [],
      possibleDuplicates: ranked.filter((r) => r.decision !== 'NONE').slice(0, 3).map((r) => ({ incidentId: r.incident.id, score: r.score, distanceM: r.distanceM })),
      createdAt: report.createdAt, updatedAt: report.createdAt, statusChangedAt: report.createdAt,
    };
    applyPriority(db, inc);
    db.incidents.push(inc);
    db.reports.push({ ...report, incidentId: inc.id, linkedBy: 'NEW' });
    event(db, inc, { kind: 'CREATED', to: 'PENDING', by: u.id, byName: u.name });
    db.notifications.push({ id: rid('NTF'), userId: u.id, incidentId: inc.id, kind: 'CREATED', message: `Votre signalement ${inc.id} (${cat.label}) a bien été reçu.`, createdAt: now() });
    return [201, { outcome: 'CREATED', report: { ...report, incidentId: inc.id, linkedBy: 'NEW' }, incident: summary(inc), suggestions: inc.possibleDuplicates }];
  }],
  ['GET', '/reports/mine', (db, { headers }) => {
    const u = auth(headers, ['CITIZEN']);
    return {
      items: db.reports.filter((r) => r.citizenId === u.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((r) => {
        const i = db.incidents.find((x) => x.id === r.incidentId);
        return { ...r, photoUrl: r.photoKey ? photo(db, r.photoKey).url : (i?.photoKeys?.[0] ? photo(db, i.photoKeys[0]).url : null), incident: i && { id: i.id, status: i.status, priorityLevel: i.priorityLevel, priorityScore: i.priorityScore, reportCount: i.reportCount, categoryLabel: i.categoryLabel, updatedAt: i.updatedAt, mergedInto: i.mergedInto } };
      }),
    };
  }],
  ['GET', '/incidents', (db, { headers, query }) => {
    const u = auth(headers, ['OPERATOR', 'ADMIN']);
    let items = db.incidents.filter((i) => i.status !== 'MERGED');
    if (query.mine === 'true') items = items.filter((i) => i.assignedTo === u.id);
    else if (u.role === 'OPERATOR') items = items.filter((i) => canSee(u, i));
    if (query.status) items = items.filter((i) => i.status === query.status);
    items.sort((a, b) => b.priorityScore - a.priorityScore || b.createdAt.localeCompare(a.createdAt));
    return { items: items.map(summary), count: items.length };
  }],
  ['GET', '/incidents/:id', (db, { headers, params }) => {
    const u = auth(headers);
    const i = db.incidents.find((x) => x.id === params.id);
    need(i, 404, 'NOT_FOUND', 'Incident not found');
    const reports = db.reports.filter((r) => r.incidentId === i.id);
    if (u.role === 'CITIZEN') need(reports.some((r) => r.citizenId === u.id), 403, 'FORBIDDEN', 'You can only see incidents you reported');
    else need(canSee(u, i), 403, 'FORBIDDEN', 'This incident is assigned to another operator');
    const keysAll = [...new Set([...(i.photoKeys || []), ...reports.map((r) => r.photoKey)].filter(Boolean))];
    return {
      incident: summary(i),
      reports: reports.map((r) => (u.role === 'CITIZEN' && r.citizenId !== u.id ? { id: r.id, description: r.description, createdAt: r.createdAt, linkedBy: r.linkedBy, mine: false, lat: r.lat, lng: r.lng } : { ...r, mine: r.citizenId === u.id })),
      events: db.events.filter((e) => e.incidentId === i.id).sort((a, b) => a.at.localeCompare(b.at)),
      comments: db.comments.filter((c) => c.incidentId === i.id),
      photos: keysAll.map((k) => photo(db, k)),
      evidence: (i.evidenceKeys || []).map((k) => photo(db, k)),
      duplicateCandidates: u.role === 'CITIZEN' ? [] : (i.possibleDuplicates || []).map((d) => ({ ...db.incidents.find((x) => x.id === d.incidentId), score: d.score, distanceM: d.distanceM })).filter((c) => c.id && c.status !== 'MERGED'),
      allowedNext: nextActions(u, i),
    };
  }],
  ['POST', '/incidents/:id/transitions', (db, { headers, params, body }) => {
    const u = auth(headers, ['OPERATOR', 'ADMIN']);
    const i = db.incidents.find((x) => x.id === params.id);
    need(i, 404, 'NOT_FOUND', 'Incident not found');
    need(canSee(u, i), 403, 'FORBIDDEN', 'This incident is assigned to another operator');
    need(body.to !== 'ASSIGNED', 422, 'USE_ASSIGN', 'Use POST /incidents/{id}/assign to assign an operator');
    checkTransition(i, body.to, u);
    if (body.to === 'RESOLVED' && (!body.note || body.note.trim().length < 5)) throw bad('note', 'Resolution note must be at least 5 characters');
    const from = i.status;
    i.status = body.to; i.updatedAt = now(); i.statusChangedAt = now();
    if (body.to === 'RESOLVED') { i.resolvedAt = now(); i.resolutionNote = body.note; }
    if (body.to === 'CLOSED') i.closedAt = now();
    event(db, i, { kind: 'STATUS_CHANGED', from, to: body.to, by: u.id, byName: u.name, byRole: u.role, note: body.note });
    notify(db, i, `L'incident ${i.id} (${i.categoryLabel}) est ${STATUS_FR[i.status]}.`);
    return { incident: summary(i) };
  }],
  ['POST', '/incidents/:id/assign', (db, { headers, params, body }) => {
    const u = auth(headers, ['OPERATOR', 'ADMIN']);
    const i = db.incidents.find((x) => x.id === params.id);
    need(i, 404, 'NOT_FOUND', 'Incident not found');
    const op = db.users.find((x) => x.id === body.operatorId && x.role === 'OPERATOR');
    need(op, 422, 'NOT_AN_OPERATOR', 'The selected user is not an operator');
    need(i.status !== 'PENDING', 422, 'INVALID_TRANSITION', 'The incident must be REVIEWED before it can be assigned', { from: 'PENDING', expected: 'REVIEWED' });
    need(['REVIEWED', 'ASSIGNED', 'IN_PROGRESS'].includes(i.status), 422, 'INVALID_TRANSITION', `An incident in status ${i.status} cannot be assigned`, { from: i.status });
    if (i.status !== 'REVIEWED') need(u.role === 'ADMIN' || i.assignedTo === u.id, 403, 'FORBIDDEN', 'Only the assigned operator or an admin can reassign');
    const from = i.status;
    const re = !!i.assignedTo;
    if (from === 'REVIEWED') i.status = 'ASSIGNED';
    i.assignedTo = op.id; i.assignedToName = op.name; i.updatedAt = now();
    event(db, i, { kind: re ? 'REASSIGNED' : 'ASSIGNED', from, to: i.status, by: u.id, byName: u.name, details: { operatorId: op.id, operatorName: op.name } });
    if (from === 'REVIEWED') notify(db, i, `L'incident ${i.id} (${i.categoryLabel}) est ${STATUS_FR.ASSIGNED}.`);
    return { incident: summary(i) };
  }],
  ['POST', '/incidents/:id/comments', (db, { headers, params, body }) => {
    const u = auth(headers, ['OPERATOR', 'ADMIN']);
    const i = db.incidents.find((x) => x.id === params.id);
    need(i, 404, 'NOT_FOUND', 'Incident not found');
    if (!body.text || body.text.trim().length < 2) throw bad('text', 'Comment must be at least 2 characters');
    const c = { id: rid('CMT'), incidentId: i.id, text: body.text.trim(), authorId: u.id, authorName: u.name, authorRole: u.role, createdAt: now() };
    db.comments.push(c);
    return [201, { comment: c }];
  }],
  ['POST', '/incidents/:id/merge', (db, { headers, params, body }) => {
    const u = auth(headers, ['OPERATOR', 'ADMIN']);
    const src = db.incidents.find((x) => x.id === params.id);
    const dst = db.incidents.find((x) => x.id === body.intoId);
    need(src && dst, 404, 'NOT_FOUND', 'Incident not found');
    need(['PENDING', 'REVIEWED'].includes(src.status), 422, 'NOT_MERGEABLE', 'Only PENDING or REVIEWED incidents can be merged');
    need(OPEN_STATUSES.includes(dst.status), 422, 'TARGET_CLOSED', 'The target incident is no longer open');
    const moved = db.reports.filter((r) => r.incidentId === src.id);
    moved.forEach((r) => { r.incidentId = dst.id; r.linkedBy = 'OPERATOR'; r.mergedFrom = src.id; });
    dst.reportCount += moved.length; dst.photoKeys.push(...src.photoKeys); src.status = 'MERGED'; src.mergedInto = dst.id; src.reportCount = 0;
    event(db, src, { kind: 'MERGED_INTO', by: u.id, byName: u.name, details: { target: dst.id } });
    event(db, dst, { kind: 'MERGED_FROM', by: u.id, byName: u.name, details: { source: src.id, reports: moved.length } });
    applyPriority(db, dst);
    return { incident: summary(dst), merged: src.id };
  }],
  ['GET', '/admin/stats', (db, { headers, query }) => { auth(headers, ['ADMIN']); return stats(db, query.from, query.to); }],
  ['GET', '/admin/users', (db, { headers, query }) => { auth(headers, ['ADMIN']); return { items: db.users.filter((u) => !query.role || u.role === query.role).map(pub) }; }],
  ['POST', '/admin/operators', (db, { headers, body }) => {
    auth(headers, ['ADMIN']);
    if (!body.name || body.name.length < 2) throw bad('name', 'Name must be at least 2 characters');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email || '')) throw bad('email', 'Email has an invalid format');
    if (!body.password || body.password.length < 8) throw bad('password', 'Password must be at least 8 characters');
    need(!db.users.some((u) => u.email === body.email.toLowerCase()), 409, 'CONFLICT', 'An account with this email already exists', { field: 'email' });
    const u = { id: rid('USR'), role: 'OPERATOR', name: body.name, email: body.email.toLowerCase(), password: body.password, zone: body.zone, active: true, createdAt: now() };
    db.users.push(u);
    return [201, { user: pub(u) }];
  }],
  ['PATCH', '/admin/users/:id', (db, { headers, params, body }) => {
    const me = auth(headers, ['ADMIN']);
    need(!(params.id === me.id && body.active === false), 422, 'SELF_DEACTIVATION', 'You cannot deactivate your own account');
    const u = db.users.find((x) => x.id === params.id);
    need(u, 404, 'NOT_FOUND', 'User not found');
    u.active = !!body.active;
    return { user: pub(u) };
  }],
  ['POST', '/admin/categories', (db, { headers, body }) => {
    auth(headers, ['ADMIN']);
    if (!/^[A-Z0-9_]{2,30}$/.test(body.code || '')) throw bad('code', 'Code has an invalid format');
    if (!body.label || body.label.length < 2) throw bad('label', 'Label must be at least 2 characters');
    if (!(body.weight >= 0 && body.weight <= 1)) throw bad('weight', 'Weight must be between 0 and 1');
    need(!db.categories.some((c) => c.code === body.code), 409, 'CONFLICT', `Category ${body.code} already exists`, { field: 'code' });
    const c = { code: body.code, label: body.label, weight: body.weight, active: true };
    db.categories.push(c);
    return [201, { category: c }];
  }],
  ['PUT', '/admin/categories/:code', (db, { headers, params, body }) => {
    auth(headers, ['ADMIN']);
    const c = db.categories.find((x) => x.code === params.code);
    need(c, 404, 'NOT_FOUND', 'Category not found');
    if (body.weight !== undefined && !(body.weight >= 0 && body.weight <= 1)) throw bad('weight', 'Weight must be between 0 and 1');
    Object.assign(c, Object.fromEntries(Object.entries({ label: body.label, weight: body.weight, active: body.active }).filter(([, v]) => v !== undefined)));
    db.incidents.forEach((i) => { if (i.categoryCode === c.code) { i.categoryLabel = c.label; applyPriority(db, i); } });
    return { category: c };
  }],
].map(([method, pattern, fn]) => {
  const names = [];
  const regex = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, n) => { names.push(n); return '([^/]+)'; })}$`);
  return { method, regex, names, fn };
});

export async function mockFetch(url, { method, headers = {}, body }) {
  await delay();
  const u = new URL(url);
  const path = u.pathname;
  const route = routes.find((r) => r.method === method && r.regex.test(path));
  const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  if (!route) return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: `No route ${method} ${path}` } });
  const m = path.match(route.regex);
  const params = Object.fromEntries(route.names.map((n, i) => [n, decodeURIComponent(m[i + 1])]));
  try {
    const db = getDb();
    const out = route.fn(db, { headers, params, query: Object.fromEntries(u.searchParams), body: body ? JSON.parse(body) : {} });
    saveDb();
    return Array.isArray(out) ? json(out[0], out[1]) : json(200, out);
  } catch (e) {
    const status = e.status || 500;
    return json(status, { error: { code: e.code || 'INTERNAL_ERROR', message: e.message, details: e.details, requestId: `mock-${Date.now().toString(36)}` } });
  }
}

/** Simulates the browser -> S3 upload with progress, then the S3-event validation a moment later. */
export function mockUpload(url, blob, onProgress, signal) {
  const key = url.replace('mock-upload://', '');
  return new Promise((resolve, reject) => {
    let p = 0;
    const timer = setInterval(() => {
      if (signal?.aborted) { clearInterval(timer); reject(new DOMException('Aborted', 'AbortError')); return; }
      p = Math.min(1, p + 0.12 + Math.random() * 0.1);
      onProgress?.(p);
      if (p >= 1) {
        clearInterval(timer);
        const db = getDb();
        const reader = new FileReader();
        reader.onload = () => {
          const entry = db.photos[key] || {};
          // The "S3 event" validates a moment later, like the real photoProcessor Lambda.
          db.photos[key] = { ...entry, status: 'PENDING' };
          setTimeout(() => {
            db.photos[key] = { ...entry, status: 'VALID', url: blob.size < 1_500_000 ? reader.result : photoDataUrl('Photo', 190) };
            if (entry.purpose === 'EVIDENCE') {
              const inc = db.incidents.find((i) => i.id === entry.incidentId);
              if (inc) { inc.evidenceKeys.push(key); db.events.push({ incidentId: inc.id, kind: 'EVIDENCE_ADDED', at: now(), by: entry.ownerId }); }
            }
            saveDb();
          }, 900);
          saveDb();
          resolve();
        };
        reader.readAsDataURL(blob);
      }
    }, 120);
  });
}
