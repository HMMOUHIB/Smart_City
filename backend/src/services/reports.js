// A citizen's report. Either it starts a new incident, or duplicate detection attaches it to an existing one.
import { categoryMap } from '../data/categories.js';
import { createIncidentWithReport, findNearby, linkReport, listReportsByCitizen, getIncidents } from '../data/incidents.js';
import { clean } from '../data/keys.js';
import { getPhoto, getPhotos } from '../data/photos.js';
import { createDownloadUrl } from '../lib/storage.js';
import { rankCandidates, SEARCH_DAYS } from '../domain/duplicates.js';
import { geohashEncode, geohashWithNeighbors, zoneOf } from '../domain/geo.js';
import { SEVERITIES } from '../domain/priority.js';
import { OPEN_STATUSES } from '../domain/stateMachine.js';
import { badRequest, forbidden, ruleViolation } from '../lib/errors.js';
import { newId, nowIso } from '../lib/ids.js';
import { log, metric } from '../lib/log.js';
import { num, oneOf, str } from '../lib/validate.js';
import { refreshPriority } from './priority.js';

// Open incidents near the point (9 geohash cells), scored best first.
async function rankNearby(report) {
  const cell = geohashEncode(report.lat, report.lng, 6);
  const since = new Date(Date.now() - SEARCH_DAYS * 86_400_000).toISOString();
  const nearby = (await findNearby(geohashWithNeighbors(cell), since)).filter((i) => OPEN_STATUSES.includes(i.status));
  return rankCandidates(report, nearby);
}

// Dry run of duplicate detection, BEFORE the citizen submits: nothing is written.
// The UI uses it to ask "N people already reported this. Join their report?"
export async function previewReport(body) {
  const categories = await categoryMap();
  const input = {
    categoryCode: oneOf(body, 'categoryCode', Object.keys(categories), { label: 'Category' }),
    lat: num(body, 'lat', { min: -90, max: 90, label: 'Latitude' }),
    lng: num(body, 'lng', { min: -180, max: 180, label: 'Longitude' }),
    description: str(body, 'description', { required: false, max: 600, label: 'Description' }) || '',
    createdAt: nowIso(),
  };
  const ranked = (await rankNearby(input)).filter((r) => r.decision !== 'NONE');
  return {
    matches: ranked.slice(0, 3).map((r) => ({
      incidentId: r.incident.id,
      decision: r.decision,
      score: r.score,
      distanceM: r.distanceM,
      parts: r.parts,
      categoryCode: r.incident.categoryCode,
      categoryLabel: r.incident.categoryLabel,
      description: r.incident.description,
      status: r.incident.status,
      reportCount: r.incident.reportCount,
      priorityLevel: r.incident.priorityLevel,
      lat: r.incident.lat,
      lng: r.incident.lng,
      createdAt: r.incident.createdAt,
    })),
  };
}

export async function createReport(user, body) {
  const categories = await categoryMap();
  const activeCodes = Object.values(categories).filter((c) => c.active !== false).map((c) => c.code);
  const input = {
    categoryCode: oneOf(body, 'categoryCode', activeCodes, { label: 'Category' }),
    severity: oneOf(body, 'severity', SEVERITIES, { label: 'Severity' }),
    description: str(body, 'description', { min: 10, max: 600, label: 'Description' }),
    lat: num(body, 'lat', { min: -90, max: 90, label: 'Latitude' }),
    lng: num(body, 'lng', { min: -180, max: 180, label: 'Longitude' }),
    address: str(body, 'address', { required: false, max: 200, label: 'Address' }),
    photoKey: str(body, 'photoKey', { required: false, max: 300, label: 'Photo' }),
    // Optional: the citizen's answer to the duplicate question (POST /reports/preview).
    choice: oneOf(body, 'choice', ['join', 'new'], { required: false, label: 'Choice' }),
  };
  if (input.choice === 'join') input.joinIncidentId = str(body, 'joinIncidentId', { max: 40, label: 'Incident to join' });

  if (input.photoKey) {
    const photo = await getPhoto(input.photoKey);
    if (!photo || photo.purpose !== 'REPORT') throw badRequest('Unknown photo, upload it first with POST /uploads', { field: 'photoKey' });
    if (photo.ownerId !== user.id) throw forbidden('This photo belongs to another user');
    if (photo.status === 'REJECTED') throw badRequest(`The photo was rejected: ${photo.reason}`, { field: 'photoKey' });
  }

  const createdAt = nowIso();
  const report = {
    id: newId('RPT'),
    citizenId: user.id,
    citizenName: user.name,
    categoryCode: input.categoryCode,
    severity: input.severity,
    description: input.description,
    lat: input.lat,
    lng: input.lng,
    address: input.address,
    photoKey: input.photoKey,
    createdAt,
  };

  async function link(match, linkedBy) {
    const similarity = { score: match.score, parts: match.parts, distanceM: match.distanceM };
    let incident = await linkReport(match.incident, { ...report, linkedBy, similarity }, user, similarity);
    incident = await refreshPriority(incident);
    metric('DuplicatesLinked');
    return { outcome: 'LINKED', report: { ...report, incidentId: incident.id, linkedBy }, incident: clean(incident), similarity };
  }

  // ---- duplicate detection: only incidents around this point, created in the last SEARCH_DAYS ----
  const ranked = await rankNearby(report);
  const best = ranked[0];
  log.info('duplicates.checked', { candidates: ranked.length, choice: input.choice, best: best && { id: best.incident.id, score: best.score, decision: best.decision } });

  // The citizen chose to join an incident shown by POST /reports/preview.
  if (input.choice === 'join') {
    const target = ranked.find((r) => r.incident.id === input.joinIncidentId && r.decision !== 'NONE');
    if (!target) throw ruleViolation('NOT_A_DUPLICATE', 'This incident is not a nearby open match any more. Send it as a new report.', { field: 'joinIncidentId' });
    return link(target, 'CITIZEN');
  }
  // Default behaviour: a strong match is attached automatically.
  if (!input.choice && best?.decision === 'AUTO') return link(best, 'AUTO');

  // New incident. Strong or medium matches stay visible to the operator, who can merge.
  const suggestions = ranked.filter((r) => r.decision !== 'NONE').slice(0, 3)
    .map((r) => ({ incidentId: r.incident.id, score: r.score, distanceM: r.distanceM }));

  const category = categories[input.categoryCode];
  const incident = {
    id: newId('INC'),
    categoryCode: input.categoryCode,
    categoryLabel: category.label,
    severity: input.severity,
    description: input.description,
    descriptions: [input.description],
    address: input.address,
    lat: input.lat,
    lng: input.lng,
    geohash: geohashEncode(input.lat, input.lng, 6),
    zone: zoneOf(input.lat, input.lng),
    status: 'PENDING',
    reportCount: 1,
    reporterId: user.id,
    photoKeys: input.photoKey ? [input.photoKey] : [],
    evidenceKeys: [],
    possibleDuplicates: suggestions,
    createdAt,
    updatedAt: createdAt,
    statusChangedAt: createdAt,
    lastReportAt: createdAt,
    version: 1,
  };
  await createIncidentWithReport(incident, { ...report, linkedBy: 'NEW' }, user);
  const saved = await refreshPriority({ ...incident, priorityScore: null });
  metric('IncidentsCreated');
  if (suggestions.length) metric('DuplicatesSuggested');
  return { outcome: 'CREATED', report: { ...report, incidentId: incident.id, linkedBy: 'NEW' }, incident: clean(saved), suggestions };
}

// "My reports": each report with the current status of the incident it belongs to and a thumbnail.
export async function myReports(user) {
  const reports = await listReportsByCitizen(user.id);
  const incidents = await getIncidents(reports.map((r) => r.incidentId));
  const byId = Object.fromEntries(incidents.map((i) => [i.id, i]));
  const thumbKey = (r) => r.photoKey || byId[r.incidentId]?.photoKeys?.[0];
  const photos = Object.fromEntries((await getPhotos(reports.map(thumbKey))).map((p) => [p.key, p]));
  return Promise.all(reports.map(async (r) => {
    const inc = byId[r.incidentId];
    const key = thumbKey(r);
    return {
      ...clean(r),
      photoUrl: key && photos[key]?.status === 'VALID' ? await createDownloadUrl(key) : null,
      incident: inc && {
        id: inc.id, status: inc.status, priorityLevel: inc.priorityLevel, priorityScore: inc.priorityScore, reportCount: inc.reportCount,
        categoryLabel: inc.categoryLabel, updatedAt: inc.updatedAt, mergedInto: inc.mergedInto,
      },
    };
  }));
}
