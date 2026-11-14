// Admin dashboard (cahier §7.3): totals, open, resolved, mean resolution time,
// and the split by category, zone, priority and status. Built from the STATUS index (no table scan).
import { listByStatus } from '../data/incidents.js';
import { DONE_STATUSES, LIFECYCLE, OPEN_STATUSES } from '../domain/stateMachine.js';
import { badRequest } from '../lib/errors.js';
import { hotspots } from '../domain/hotspots.js';

const countBy = (items, key) => items.reduce((acc, i) => {
  const k = (typeof key === 'function' ? key(i) : i[key]) || 'N/A';
  acc[k] = (acc[k] || 0) + 1;
  return acc;
}, {});

const DAY = 86_400_000;

// Optional date range on the creation date: from / to as YYYY-MM-DD or full ISO dates.
export function parseRange(query = {}) {
  const parse = (field, endOfDay) => {
    const raw = query[field];
    if (!raw) return null;
    const value = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z` : raw;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) throw badRequest(`${field} must be a date (YYYY-MM-DD)`, { field });
    return d;
  };
  const from = parse('from', false);
  const to = parse('to', true);
  if (from && to && from > to) throw badRequest('from must be before to', { field: 'from' });
  return { from, to };
}

export async function dashboard({ from = null, to = null, points = false } = {}) {
  const perStatus = (await Promise.all(LIFECYCLE.map(async (s) => [s, await listByStatus(s, 5000)])))
    .map(([s, items]) => [s, items.filter((i) => (!from || new Date(i.createdAt) >= from) && (!to || new Date(i.createdAt) <= to))]);
  const all = perStatus.flatMap(([, items]) => items);
  const open = all.filter((i) => OPEN_STATUSES.includes(i.status));
  const done = all.filter((i) => DONE_STATUSES.includes(i.status));

  const resolutionHours = done
    .filter((i) => i.resolvedAt)
    .map((i) => (new Date(i.resolvedAt) - new Date(i.createdAt)) / 3_600_000);
  const avg = resolutionHours.length ? resolutionHours.reduce((a, b) => a + b, 0) / resolutionHours.length : null;

  // Incidents created per day over the range (default: last 14 days, at most 92 days shown).
  const end = to ? Math.min(to.getTime(), Date.now()) : Date.now();
  const start = Math.max(from ? from.getTime() : end - 13 * DAY, end - 91 * DAY);
  const days = [];
  for (let t = start; t <= end + 1; t += DAY) days.push(new Date(t).toISOString().slice(0, 10));
  if (days.at(-1) !== new Date(end).toISOString().slice(0, 10)) days.push(new Date(end).toISOString().slice(0, 10));
  const perDay = countBy(all, (i) => i.createdAt.slice(0, 10));

  return {
    generatedAt: new Date().toISOString(),
    range: { from: from?.toISOString() || null, to: to?.toISOString() || null },
    total: all.length,
    open: open.length,
    resolved: done.length,
    reports: all.reduce((s, i) => s + (i.reportCount || 0), 0),
    avgResolutionHours: avg === null ? null : Math.round(avg * 10) / 10,
    byStatus: Object.fromEntries(perStatus.map(([s, items]) => [s, items.length])),
    byCategory: countBy(all, 'categoryLabel'),
    byZone: countBy(all, 'zone'),
    byPriority: countBy(open, 'priorityLevel'),
    perDay: days.map((day) => ({ day, count: perDay[day] || 0 })),
    topOpen: open.sort((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0)).slice(0, 5)
      .map((i) => ({ id: i.id, categoryLabel: i.categoryLabel, zone: i.zone, priorityScore: i.priorityScore, priorityLevel: i.priorityLevel, reportCount: i.reportCount, status: i.status })),
    ...(points ? { hotspots: hotspots(open) } : {}),
  };
}

// Figures for the public landing page. No personal data; cached 60 s per Lambda container.
let publicCache = { at: 0, value: null };
export async function publicStats() {
  if (publicCache.value && Date.now() - publicCache.at < 60_000) return publicCache.value;
  const d = await dashboard({ points: true });
  const value = {
    total: d.total, open: d.open, resolved: d.resolved, reports: d.reports,
    avgResolutionHours: d.avgResolutionHours, zones: Object.keys(d.byZone).length, generatedAt: d.generatedAt,
    hotspots: d.hotspots,
  };
  publicCache = { at: Date.now(), value };
  return value;
}
