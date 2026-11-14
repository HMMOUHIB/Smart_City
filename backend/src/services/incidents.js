// Incident handling for operators and admins: list, detail, lifecycle, assignment, comments, merge.
import {
  addComment, assignOperator, changeStatus, getIncident, getIncidentBundle, getIncidents, getReports,
  listByOperator, listByStatus, mergeIncidents,
} from '../data/incidents.js';
import { clean } from '../data/keys.js';
import { getPhotos } from '../data/photos.js';
import { getUser } from '../data/users.js';
import { checkTransition, LIFECYCLE, MERGED, OPEN_STATUSES } from '../domain/stateMachine.js';
import { forbidden, notFound, ruleViolation } from '../lib/errors.js';
import { newId, nowIso } from '../lib/ids.js';
import { metric } from '../lib/log.js';
import { createDownloadUrl } from '../lib/storage.js';
import { oneOf, str } from '../lib/validate.js';
import { refreshPriority } from './priority.js';

const ASSIGNABLE = ['PENDING', 'REVIEWED'];

// Access rule (cahier §3): citizen = incidents they reported; operator = assigned to them or still assignable; admin = all.
export function operatorCanSee(user, incident) {
  if (user.role === 'ADMIN') return true;
  if (user.role === 'OPERATOR') return incident.assignedTo === user.id || ASSIGNABLE.includes(incident.status);
  return false;
}

async function loadVisible(user, id) {
  const bundle = await getIncidentBundle(id);
  if (!bundle.incident) throw notFound('Incident');
  if (user.role === 'CITIZEN') {
    if (!bundle.reports.some((r) => r.citizenId === user.id)) throw forbidden('You can only see incidents you reported');
  } else if (!operatorCanSee(user, bundle.incident)) {
    throw forbidden('This incident is assigned to another operator');
  }
  return bundle;
}

const summary = (i) => ({
  id: i.id, status: i.status, categoryCode: i.categoryCode, categoryLabel: i.categoryLabel, severity: i.severity,
  description: i.description, address: i.address, lat: i.lat, lng: i.lng, zone: i.zone,
  reportCount: i.reportCount, priorityScore: i.priorityScore, priorityLevel: i.priorityLevel,
  assignedTo: i.assignedTo, assignedToName: i.assignedToName, possibleDuplicates: i.possibleDuplicates || [],
  createdAt: i.createdAt, updatedAt: i.updatedAt,
});

const byPriority = (a, b) => (b.priorityScore ?? 0) - (a.priorityScore ?? 0) || b.createdAt.localeCompare(a.createdAt);

export async function listIncidents(user, query) {
  const status = oneOf(query, 'status', [...LIFECYCLE, MERGED], { required: false, label: 'status' });
  const mine = query.mine === 'true';
  let items;
  if (mine) {
    items = await listByOperator(user.id);
    if (status) items = items.filter((i) => i.status === status);
  } else if (status) {
    if (user.role === 'OPERATOR' && !ASSIGNABLE.includes(status)) {
      // Operators only see their own incidents beyond the assignable states.
      items = (await listByOperator(user.id)).filter((i) => i.status === status);
    } else {
      items = await listByStatus(status);
    }
  } else if (user.role === 'ADMIN') {
    items = (await Promise.all(LIFECYCLE.map((s) => listByStatus(s)))).flat();
  } else {
    // Operator default view: everything assignable + everything assigned to me.
    const [pending, reviewed, own] = await Promise.all([listByStatus('PENDING'), listByStatus('REVIEWED'), listByOperator(user.id)]);
    const map = new Map([...pending, ...reviewed, ...own].map((i) => [i.id, i]));
    items = [...map.values()];
  }
  return { items: items.map(summary).sort(byPriority), count: items.length };
}

async function withUrls(keys) {
  const photos = await getPhotos(keys);
  const byKey = Object.fromEntries(photos.map((p) => [p.key, p]));
  return Promise.all(keys.filter(Boolean).map(async (key) => {
    const p = byKey[key];
    const status = p?.status || 'MISSING';
    return { key, status, reason: p?.reason, url: status === 'VALID' ? await createDownloadUrl(key) : null };
  }));
}

export async function getIncidentDetail(user, id) {
  const { incident, reports, events, comments } = await loadVisible(user, id);
  const isCitizen = user.role === 'CITIZEN';
  const allPhotoKeys = [...new Set([...(incident.photoKeys || []), ...reports.map((r) => r.photoKey)].filter(Boolean))];

  const candidates = !isCitizen && incident.possibleDuplicates?.length
    ? (await getIncidents(incident.possibleDuplicates.map((d) => d.incidentId))).map((c) => ({
      ...summary(c),
      score: incident.possibleDuplicates.find((d) => d.incidentId === c.id)?.score,
      distanceM: incident.possibleDuplicates.find((d) => d.incidentId === c.id)?.distanceM,
    }))
    : [];

  return {
    incident: { ...summary(incident), priorityParts: incident.priorityParts, mergedInto: incident.mergedInto, resolutionNote: incident.resolutionNote, resolvedAt: incident.resolvedAt, closedAt: incident.closedAt },
    // Citizens see other people's reports without their identity.
    reports: reports.map(clean).map((r) => (isCitizen && r.citizenId !== user.id
      ? { id: r.id, description: r.description, createdAt: r.createdAt, linkedBy: r.linkedBy, mine: false }
      : { ...r, mine: r.citizenId === user.id })).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    events: events.map(clean).sort((a, b) => a.at.localeCompare(b.at)),
    comments: comments.map(clean).sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    photos: await withUrls(allPhotoKeys),
    evidence: await withUrls(incident.evidenceKeys || []),
    duplicateCandidates: candidates.filter((c) => c.status !== MERGED),
    allowedNext: nextActions(user, incident),
  };
}

// What the UI may offer. The server re-checks everything anyway.
export function nextActions(user, incident) {
  if (user.role === 'CITIZEN' || incident.status === MERGED) return [];
  const actions = [];
  const isAssignee = user.role === 'ADMIN' || incident.assignedTo === user.id;
  switch (incident.status) {
    case 'PENDING': actions.push('REVIEWED', 'MERGE'); break;
    case 'REVIEWED': actions.push('ASSIGN', 'MERGE'); break;
    case 'ASSIGNED': if (isAssignee) actions.push('IN_PROGRESS', 'REASSIGN'); break;
    case 'IN_PROGRESS': if (isAssignee) actions.push('RESOLVED', 'EVIDENCE', 'REASSIGN'); break;
    case 'RESOLVED': if (isAssignee) actions.push('CLOSED', 'EVIDENCE'); break;
    default: break;
  }
  if (isAssignee || ASSIGNABLE.includes(incident.status)) actions.push('COMMENT');
  return actions;
}

export async function transition(user, id, body) {
  const incident = await getIncident(id);
  if (!incident) throw notFound('Incident');
  if (!operatorCanSee(user, incident)) throw forbidden('This incident is assigned to another operator');
  const to = str(body, 'to', { max: 20, label: 'Target status' });
  if (to === 'ASSIGNED') throw ruleViolation('USE_ASSIGN', 'Use POST /incidents/{id}/assign to assign an operator');
  try {
    checkTransition(incident, to, user);
  } catch (err) {
    metric('TransitionsRejected');
    throw err;
  }
  const note = str(body, 'note', { required: to === 'RESOLVED', min: 5, max: 1000, label: 'Resolution note' });
  const extra = {};
  if (to === 'RESOLVED') Object.assign(extra, { resolvedAt: nowIso(), resolutionNote: note });
  if (to === 'CLOSED') extra.closedAt = nowIso();
  const updated = await changeStatus(incident, to, user, { extra, note });
  metric('StatusChanges');
  return { incident: summary(updated) };
}

export async function assign(user, id, body) {
  const incident = await getIncident(id);
  if (!incident) throw notFound('Incident');
  const operatorId = str(body, 'operatorId', { max: 40, label: 'Operator' });
  const operator = await getUser(operatorId);
  if (!operator || operator.role !== 'OPERATOR') throw ruleViolation('NOT_AN_OPERATOR', 'The selected user is not an operator');
  if (!operator.active) throw ruleViolation('OPERATOR_INACTIVE', 'This operator account is deactivated');

  if (incident.status === 'REVIEWED') {
    const updated = await assignOperator(incident, operator, user, { newStatus: 'ASSIGNED' });
    metric('StatusChanges');
    return { incident: summary(updated) };
  }
  if (['ASSIGNED', 'IN_PROGRESS'].includes(incident.status)) {
    if (user.role !== 'ADMIN' && incident.assignedTo !== user.id) throw forbidden('Only the assigned operator or an admin can reassign');
    if (incident.assignedTo === operator.id) throw ruleViolation('ALREADY_ASSIGNED', 'The incident is already assigned to this operator');
    const updated = await assignOperator(incident, operator, user);
    return { incident: summary(updated) };
  }
  metric('TransitionsRejected');
  throw ruleViolation('INVALID_TRANSITION', incident.status === 'PENDING'
    ? 'The incident must be REVIEWED before it can be assigned'
    : `An incident in status ${incident.status} cannot be assigned`, { from: incident.status, expected: 'REVIEWED' });
}

export async function comment(user, id, body) {
  const incident = await getIncident(id);
  if (!incident) throw notFound('Incident');
  if (!operatorCanSee(user, incident)) throw forbidden('This incident is assigned to another operator');
  if (incident.status === MERGED) throw ruleViolation('INCIDENT_MERGED', 'Comment on the incident it was merged into');
  const text = str(body, 'text', { min: 2, max: 1000, label: 'Comment' });
  const c = { id: newId('CMT', 6), text, authorId: user.id, authorName: user.name, authorRole: user.role, createdAt: nowIso() };
  await addComment(id, c);
  return { status: 201, body: { comment: c } };
}

// Operator confirms that `id` is a duplicate of `intoId`.
export async function merge(user, id, body) {
  const intoId = str(body, 'intoId', { max: 40, label: 'Target incident' });
  if (intoId === id) throw ruleViolation('SAME_INCIDENT', 'An incident cannot be merged into itself');
  const [source, target] = await Promise.all([getIncident(id), getIncident(intoId)]);
  if (!source) throw notFound('Incident');
  if (!target) throw notFound('Target incident');
  if (!ASSIGNABLE.includes(source.status)) throw ruleViolation('NOT_MERGEABLE', 'Only PENDING or REVIEWED incidents can be merged');
  if (!OPEN_STATUSES.includes(target.status)) throw ruleViolation('TARGET_CLOSED', 'The target incident is no longer open');
  if (!operatorCanSee(user, target) && user.role !== 'ADMIN') throw forbidden('The target incident is assigned to another operator');
  const reports = await getReports(source.id);
  if (reports.length > 45) throw ruleViolation('TOO_MANY_REPORTS', 'Too many reports to merge in one transaction');
  const updated = await mergeIncidents(source, target, reports, user);
  const refreshed = await refreshPriority(updated);
  metric('IncidentsMerged');
  return { incident: summary(refreshed), merged: source.id };
}
