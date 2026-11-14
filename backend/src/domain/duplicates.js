// Duplicate detection (cahier §7.4). Uses all four criteria the cahier lists:
// geographic distance, category, time, and text similarity of the description.
//
// similarity = 0.40 x distance + 0.25 x category + 0.15 x time + 0.20 x text
//   distance : 1 - d / 300 m (0 beyond 300 m)
//   category : 1 if same category, else 0
//   time     : 1 - hours between the two reports / 72 (0 beyond 3 days)
//   text     : Jaccard similarity of the normalised descriptions
//
// Decision (only if the two points are less than 300 m apart):
//   >= 0.70 and same category -> AUTO  : the report is attached to the existing incident
//   >= 0.50                   -> SUGGEST: a new incident is created, the operator sees the candidate and can merge
//   otherwise                 -> NONE
import { distanceMeters } from './geo.js';
import { hoursSince } from './priority.js';
import { jaccard } from './text.js';

export const DUP_WEIGHTS = { distance: 0.40, category: 0.25, time: 0.15, text: 0.20 };
export const RADIUS_M = 300;
export const TIME_WINDOW_H = 72;
export const AUTO_THRESHOLD = 0.70;
export const SUGGEST_THRESHOLD = 0.50;
// How far back the geo index is searched. Older open incidents still match on place + category + text.
export const SEARCH_DAYS = 14;

/**
 * report   = { lat, lng, categoryCode, description, createdAt }
 * incident = { lat, lng, categoryCode, description, lastReportAt | createdAt }
 */
export function similarity(report, incident) {
  const distanceM = distanceMeters(report.lat, report.lng, incident.lat, incident.lng);
  const reference = incident.lastReportAt || incident.createdAt;
  const gapHours = Math.abs(hoursSince(reference, new Date(report.createdAt).getTime()));
  const parts = {
    distance: Math.max(0, 1 - distanceM / RADIUS_M),
    category: report.categoryCode === incident.categoryCode ? 1 : 0,
    time: Math.max(0, 1 - gapHours / TIME_WINDOW_H),
    // Best match against the incident's recent report descriptions (people describe the same thing differently).
    text: Math.max(0, ...[incident.description, ...(incident.descriptions || [])].filter(Boolean).map((d) => jaccard(report.description, d))),
  };
  const score = Object.entries(DUP_WEIGHTS).reduce((s, [k, w]) => s + w * parts[k], 0);
  return { score: Math.round(score * 1000) / 1000, parts, distanceM: Math.round(distanceM) };
}

export function decide(score, sameCategory, withinRadius = true) {
  if (!withinRadius) return 'NONE'; // beyond 300 m it is another place, whatever the text says
  if (score >= AUTO_THRESHOLD && sameCategory) return 'AUTO';
  if (score >= SUGGEST_THRESHOLD) return 'SUGGEST';
  return 'NONE';
}

// Scores every candidate and returns them best first, with their decision.
export function rankCandidates(report, incidents) {
  return incidents
    .map((incident) => {
      const sim = similarity(report, incident);
      return { incident, ...sim, decision: decide(sim.score, sim.parts.category === 1, sim.parts.distance > 0) };
    })
    .sort((a, b) => b.score - a.score);
}
