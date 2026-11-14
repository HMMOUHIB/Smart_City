// Automatic priority score (cahier §7.2). Documented in docs/algorithms.md.
//
// score = 100 x ( 0.35 x category + 0.30 x severity + 0.20 x reports + 0.15 x age )
//   category : weight of the category, 0..1, editable by the admin (water leak 1.0, street light 0.4...)
//   severity : LOW 0.2, MEDIUM 0.55, HIGH 1.0
//   reports  : log(1+n) / log(1+20), capped at 1 -> 1 report = 0.23, 14 reports = 0.89, 20+ = 1
//   age      : hours since creation / 72, capped at 1 -> an old open incident climbs slowly
// level    : < 40 LOW, < 70 MEDIUM, >= 70 HIGH
export const WEIGHTS = { category: 0.35, severity: 0.30, reports: 0.20, age: 0.15 };
export const SEVERITY = { LOW: 0.2, MEDIUM: 0.55, HIGH: 1.0 };
export const SEVERITIES = Object.keys(SEVERITY);
export const LEVELS = ['LOW', 'MEDIUM', 'HIGH'];
const REPORTS_CAP = 20;
const AGE_CAP_HOURS = 72;

const clamp01 = (x) => Math.max(0, Math.min(1, x));

export function computePriority({ categoryWeight, severity, reportCount, ageHours }) {
  const parts = {
    category: clamp01(Number(categoryWeight ?? 0.5)),
    severity: SEVERITY[severity] ?? SEVERITY.MEDIUM,
    reports: clamp01(Math.log(1 + Math.max(1, reportCount || 1)) / Math.log(1 + REPORTS_CAP)),
    age: clamp01(Math.max(0, ageHours || 0) / AGE_CAP_HOURS),
  };
  const raw = Object.entries(WEIGHTS).reduce((sum, [k, w]) => sum + w * parts[k], 0);
  const score = Math.round(raw * 100);
  const level = score >= 70 ? 'HIGH' : score >= 40 ? 'MEDIUM' : 'LOW';
  return { score, level, parts };
}

export const hoursSince = (iso, now = Date.now()) => (now - new Date(iso).getTime()) / 3_600_000;
