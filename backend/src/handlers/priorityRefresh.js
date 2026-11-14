// Lambda triggered every hour by EventBridge - event-driven flow #3.
// Age is part of the priority score, so an open incident must climb over time even if nobody touches it.
import { listByStatus } from '../data/incidents.js';
import { OPEN_STATUSES } from '../domain/stateMachine.js';
import { log, metric } from '../lib/log.js';
import { refreshPriority } from '../services/priority.js';

export async function handler() {
  const started = Date.now();
  const open = (await Promise.all(OPEN_STATUSES.map((s) => listByStatus(s, 5000)))).flat();
  let changed = 0;
  for (const incident of open) {
    const before = incident.priorityLevel;
    const after = await refreshPriority(incident);
    if (after.priorityScore !== incident.priorityScore) changed++;
    if (before && after.priorityLevel !== before) log.info('priority.level_changed', { id: incident.id, from: before, to: after.priorityLevel });
  }
  log.info('priority.refreshed', { open: open.length, changed, ms: Date.now() - started });
  metric('PriorityRefreshed', changed);
  return { open: open.length, changed };
}
