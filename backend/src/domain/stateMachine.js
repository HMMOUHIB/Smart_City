// Incident lifecycle (cahier §7.1). A pure function: no database, easy to unit test.
// PENDING -> REVIEWED -> ASSIGNED -> IN_PROGRESS -> RESOLVED -> CLOSED, one step at a time, forward only.
import { forbidden, ruleViolation } from '../lib/errors.js';

export const LIFECYCLE = ['PENDING', 'REVIEWED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
// MERGED is not a lifecycle step: it marks a duplicate whose reports were moved into another incident.
export const MERGED = 'MERGED';
export const OPEN_STATUSES = ['PENDING', 'REVIEWED', 'ASSIGNED', 'IN_PROGRESS'];
export const DONE_STATUSES = ['RESOLVED', 'CLOSED'];

export const nextStatus = (status) => {
  const i = LIFECYCLE.indexOf(status);
  return i >= 0 && i < LIFECYCLE.length - 1 ? LIFECYCLE[i + 1] : null;
};

// Who may perform each step.
//  - 'staff'    : any OPERATOR or ADMIN
//  - 'assignee' : the operator the incident is assigned to, or an ADMIN
const WHO = {
  REVIEWED: 'staff',
  ASSIGNED: 'staff',
  IN_PROGRESS: 'assignee',
  RESOLVED: 'assignee',
  CLOSED: 'assignee',
};

/**
 * Throws if `actor` may not move `incident` to `to`. Returns the validated target status.
 * actor = { id, role }, incident = { status, assignedTo }
 */
export function checkTransition(incident, to, actor) {
  const from = incident.status;
  if (!LIFECYCLE.includes(to)) {
    throw ruleViolation('INVALID_STATUS', `Unknown status ${to}`, { allowed: LIFECYCLE });
  }
  if (from === MERGED) {
    throw ruleViolation('INCIDENT_MERGED', 'This incident was merged into another one', { mergedInto: incident.mergedInto });
  }
  const expected = nextStatus(from);
  if (to !== expected) {
    throw ruleViolation('INVALID_TRANSITION', expected
      ? `Cannot go from ${from} to ${to}: the next step is ${expected}`
      : `Incident is ${from}: no further step`, { from, to, expected });
  }
  if (actor.role === 'CITIZEN') throw forbidden('Citizens cannot change the status of an incident');
  if (WHO[to] === 'assignee' && actor.role !== 'ADMIN' && incident.assignedTo !== actor.id) {
    throw forbidden(`Only the assigned operator can move this incident to ${to}`);
  }
  return to;
}
