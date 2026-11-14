import { randomBytes } from 'node:crypto';
import { batchGet, getItem, queryAll, setExpression, transact, updateItem } from '../lib/db.js';
import { nowIso } from '../lib/ids.js';
import { OPEN_STATUSES } from '../domain/stateMachine.js';
import { citizenPk, geoPk, GSI, incidentKey, operatorPk, statusPk } from './keys.js';

const pk = (id) => `INC#${id}`;

// Every status / assignment change writes an EVENT item in the SAME transaction (traceability, cahier §5).
export function eventItem(incidentId, { kind, from, to, by, byName, byRole, note, details, at = nowIso() }) {
  return {
    PK: pk(incidentId),
    SK: `EVENT#${at}#${randomBytes(3).toString('hex')}`,
    type: 'EVENT',
    incidentId, kind, from, to, by, byName, byRole, note, details, at,
  };
}

export function reportItem(incidentId, report) {
  return {
    PK: pk(incidentId),
    SK: `REPORT#${report.createdAt}#${report.id}`,
    type: 'REPORT',
    ...report,
    incidentId,
    GSI1PK: citizenPk(report.citizenId),
    GSI1SK: report.createdAt,
  };
}

export function incidentIndexKeys(incident) {
  return {
    GSI2PK: statusPk(incident.status),
    GSI2SK: incident.createdAt,
    GSI4PK: geoPk(incident.geohash),
    GSI4SK: incident.createdAt,
    ...(incident.assignedTo ? { GSI3PK: operatorPk(incident.assignedTo), GSI3SK: incident.createdAt } : {}),
  };
}

export async function createIncidentWithReport(incident, report, actor) {
  const item = { ...incidentKey(incident.id), type: 'INCIDENT', ...incident, ...incidentIndexKeys(incident) };
  await transact([
    { Put: { Item: item, ConditionExpression: 'attribute_not_exists(PK)' } },
    { Put: { Item: reportItem(incident.id, report) } },
    { Put: { Item: eventItem(incident.id, { kind: 'CREATED', to: incident.status, by: actor.id, byName: actor.name, byRole: actor.role, at: incident.createdAt }) } },
  ]);
  return item;
}

// Attach a citizen's report to an existing open incident (automatic duplicate detection).
export async function linkReport(incident, report, actor, similarity) {
  const descriptions = [...(incident.descriptions || []), report.description].slice(-5);
  const sets = { updatedAt: report.createdAt, lastReportAt: report.createdAt, descriptions };
  const { expression, names, values } = setExpression(sets);
  const photoPart = report.photoKey ? ', #photos = list_append(if_not_exists(#photos, :empty), :photo)' : '';
  await transact([
    {
      Update: {
        Key: incidentKey(incident.id),
        UpdateExpression: `SET ${expression}${photoPart} ADD reportCount :one, version :one`,
        ConditionExpression: 'attribute_exists(PK) AND #status IN (:s0, :s1, :s2, :s3)',
        ExpressionAttributeNames: { ...names, '#status': 'status', ...(report.photoKey ? { '#photos': 'photoKeys' } : {}) },
        ExpressionAttributeValues: {
          ...values, ':one': 1,
          ':s0': OPEN_STATUSES[0], ':s1': OPEN_STATUSES[1], ':s2': OPEN_STATUSES[2], ':s3': OPEN_STATUSES[3],
          ...(report.photoKey ? { ':empty': [], ':photo': [report.photoKey] } : {}),
        },
      },
    },
    { Put: { Item: reportItem(incident.id, report) } },
    { Put: { Item: eventItem(incident.id, { kind: 'REPORT_LINKED', by: actor.id, byName: actor.name, byRole: actor.role, details: { reportId: report.id, similarity }, at: report.createdAt }) } },
  ]);
  return getIncident(incident.id);
}

export const getIncident = (id) => getItem(pk(id), 'META');

export async function getIncidents(ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return [];
  return batchGet(unique.map(incidentKey));
}

// One query returns the incident, its reports, events and comments (they share the partition key).
export async function getIncidentBundle(id) {
  const items = await queryAll({ KeyConditionExpression: 'PK = :pk', ExpressionAttributeValues: { ':pk': pk(id) } });
  const bundle = { incident: null, reports: [], events: [], comments: [] };
  for (const item of items) {
    if (item.SK === 'META') bundle.incident = item;
    else if (item.SK.startsWith('REPORT#')) bundle.reports.push(item);
    else if (item.SK.startsWith('EVENT#')) bundle.events.push(item);
    else if (item.SK.startsWith('COMMENT#')) bundle.comments.push(item);
  }
  return bundle;
}

export const getReports = (incidentId) =>
  queryAll({ KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)', ExpressionAttributeValues: { ':pk': pk(incidentId), ':sk': 'REPORT#' } });

export const listByStatus = (status, max = 500) =>
  queryAll({
    IndexName: GSI.STATUS_ROLE,
    KeyConditionExpression: 'GSI2PK = :pk',
    ExpressionAttributeValues: { ':pk': statusPk(status) },
    ScanIndexForward: false,
  }, max);

export const listByOperator = (operatorId, max = 500) =>
  queryAll({
    IndexName: GSI.OPERATOR,
    KeyConditionExpression: 'GSI3PK = :pk',
    ExpressionAttributeValues: { ':pk': operatorPk(operatorId) },
    ScanIndexForward: false,
  }, max);

export const listReportsByCitizen = (citizenId) =>
  queryAll({
    IndexName: GSI.CITIZEN,
    KeyConditionExpression: 'GSI1PK = :pk',
    ExpressionAttributeValues: { ':pk': citizenPk(citizenId) },
    ScanIndexForward: false,
  }, 200);

// Duplicate candidates: incidents in the 9 geohash cells around the report, created after `sinceIso`.
export async function findNearby(cells, sinceIso) {
  const results = await Promise.all(cells.map((cell) => queryAll({
    IndexName: GSI.GEO,
    KeyConditionExpression: 'GSI4PK = :pk AND GSI4SK >= :since',
    ExpressionAttributeValues: { ':pk': geoPk(cell), ':since': sinceIso },
  }, 200)));
  return results.flat();
}

// Conditional on the current status: two operators clicking at the same time cannot both succeed.
export async function changeStatus(incident, to, actor, { extra = {}, note } = {}) {
  const at = nowIso();
  const { expression, names, values } = setExpression({
    status: to, GSI2PK: statusPk(to), updatedAt: at, statusChangedAt: at, ...extra,
  });
  await transact([
    {
      Update: {
        Key: incidentKey(incident.id),
        UpdateExpression: `SET ${expression} ADD version :one`,
        ConditionExpression: '#cur = :from',
        ExpressionAttributeNames: { ...names, '#cur': 'status' },
        ExpressionAttributeValues: { ...values, ':from': incident.status, ':one': 1 },
      },
    },
    { Put: { Item: eventItem(incident.id, { kind: 'STATUS_CHANGED', from: incident.status, to, by: actor.id, byName: actor.name, byRole: actor.role, note, at }) } },
  ]);
  return getIncident(incident.id);
}

export async function assignOperator(incident, operator, actor, { newStatus } = {}) {
  const at = nowIso();
  const fields = {
    assignedTo: operator.id, assignedToName: operator.name,
    GSI3PK: operatorPk(operator.id), GSI3SK: incident.createdAt,
    updatedAt: at,
    ...(newStatus ? { status: newStatus, GSI2PK: statusPk(newStatus), statusChangedAt: at } : {}),
  };
  const { expression, names, values } = setExpression(fields);
  await transact([
    {
      Update: {
        Key: incidentKey(incident.id),
        UpdateExpression: `SET ${expression} ADD version :one`,
        ConditionExpression: '#cur = :from',
        ExpressionAttributeNames: { ...names, '#cur': 'status' },
        ExpressionAttributeValues: { ...values, ':from': incident.status, ':one': 1 },
      },
    },
    {
      Put: {
        Item: eventItem(incident.id, {
          kind: incident.assignedTo ? 'REASSIGNED' : 'ASSIGNED',
          from: incident.status, to: newStatus || incident.status,
          by: actor.id, byName: actor.name, byRole: actor.role,
          details: { operatorId: operator.id, operatorName: operator.name, previous: incident.assignedTo || null },
          at,
        }),
      },
    },
  ]);
  return getIncident(incident.id);
}

export async function addComment(incidentId, comment) {
  await transact([
    { ConditionCheck: { Key: incidentKey(incidentId), ConditionExpression: 'attribute_exists(PK)' } },
    { Put: { Item: { PK: pk(incidentId), SK: `COMMENT#${comment.createdAt}#${comment.id}`, type: 'COMMENT', incidentId, ...comment } } },
  ]);
  return comment;
}

export async function addEvidence(incidentId, key, ownerId) {
  const at = nowIso();
  await transact([
    {
      Update: {
        Key: incidentKey(incidentId),
        UpdateExpression: 'SET #ev = list_append(if_not_exists(#ev, :empty), :key), updatedAt = :at',
        ConditionExpression: 'attribute_exists(PK)',
        ExpressionAttributeNames: { '#ev': 'evidenceKeys' },
        ExpressionAttributeValues: { ':empty': [], ':key': [key], ':at': at },
      },
    },
    { Put: { Item: eventItem(incidentId, { kind: 'EVIDENCE_ADDED', by: ownerId, details: { key }, at }) } },
  ]);
}

export async function setPriority(id, { score, level, parts }) {
  return updateItem(pk(id), 'META', {
    UpdateExpression: 'SET priorityScore = :s, priorityLevel = :l, priorityParts = :p, priorityAt = :at',
    ConditionExpression: 'attribute_exists(PK)',
    ExpressionAttributeValues: { ':s': score, ':l': level, ':p': parts, ':at': nowIso() },
  });
}

/**
 * Merge `source` into `target`: every report of the source moves to the target (copy + delete),
 * the target's report count grows, and the source becomes MERGED. All in one transaction (max 100 items).
 */
export async function mergeIncidents(source, target, sourceReports, actor) {
  const at = nowIso();
  const moves = sourceReports.flatMap((r) => {
    const { PK, SK, GSI1PK, GSI1SK, type, ...report } = r;
    return [
      { Put: { Item: reportItem(target.id, { ...report, linkedBy: 'OPERATOR', mergedFrom: source.id }) } },
      { Delete: { Key: { PK, SK } } },
    ];
  });
  const photoKeys = [...(target.photoKeys || []), ...(source.photoKeys || [])];
  const descriptions = [...(target.descriptions || []), ...(source.descriptions || [source.description])].slice(-5);
  await transact([
    ...moves,
    {
      Update: {
        Key: incidentKey(source.id),
        UpdateExpression: 'SET #st = :merged, GSI2PK = :gsi, mergedInto = :target, updatedAt = :at, reportCount = :zero ADD version :one',
        ConditionExpression: '#st = :from',
        ExpressionAttributeNames: { '#st': 'status' },
        ExpressionAttributeValues: { ':merged': 'MERGED', ':gsi': statusPk('MERGED'), ':target': target.id, ':at': at, ':zero': 0, ':from': source.status, ':one': 1 },
      },
    },
    {
      Update: {
        Key: incidentKey(target.id),
        UpdateExpression: 'SET updatedAt = :at, photoKeys = :photos, descriptions = :descs ADD reportCount :n, version :one',
        ConditionExpression: '#st = :from',
        ExpressionAttributeNames: { '#st': 'status' },
        ExpressionAttributeValues: { ':at': at, ':photos': photoKeys, ':descs': descriptions, ':n': sourceReports.length, ':one': 1, ':from': target.status },
      },
    },
    { Put: { Item: eventItem(source.id, { kind: 'MERGED_INTO', from: source.status, to: 'MERGED', by: actor.id, byName: actor.name, byRole: actor.role, details: { target: target.id }, at }) } },
    { Put: { Item: eventItem(target.id, { kind: 'MERGED_FROM', by: actor.id, byName: actor.name, byRole: actor.role, details: { source: source.id, reports: sourceReports.length }, at }) } },
  ]);
  return getIncident(target.id);
}
