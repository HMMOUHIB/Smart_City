import { categoryMap } from '../data/categories.js';
import { setPriority } from '../data/incidents.js';
import { computePriority, hoursSince } from '../domain/priority.js';

export async function priorityFor(incident, now = Date.now()) {
  const categories = await categoryMap();
  return computePriority({
    categoryWeight: categories[incident.categoryCode]?.weight,
    severity: incident.severity,
    reportCount: incident.reportCount,
    ageHours: hoursSince(incident.createdAt, now),
  });
}

// Recompute and store. Returns the incident with its new priority fields.
export async function refreshPriority(incident, now = Date.now()) {
  const p = await priorityFor(incident, now);
  if (incident.priorityScore === p.score && incident.priorityLevel === p.level) return incident;
  const updated = await setPriority(incident.id, p);
  return updated || incident;
}
