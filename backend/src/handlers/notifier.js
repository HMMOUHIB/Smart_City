// Lambda triggered by the DynamoDB Stream of the table - event-driven flow #2.
// The API never sends notifications itself: it just writes the incident. Every status change appears
// in the stream, and this function notifies every citizen who reported the incident (cahier §4.5).
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { getReports } from '../data/incidents.js';
import { addNotification } from '../data/notifications.js';
import { log, metric } from '../lib/log.js';

export const STATUS_MESSAGES = {
  REVIEWED: 'a été examiné par nos services.',
  ASSIGNED: 'a été confié à un opérateur.',
  IN_PROGRESS: 'est en cours de traitement.',
  RESOLVED: 'est résolu.',
  CLOSED: 'est clôturé. Merci pour votre signalement !',
  MERGED: 'a été regroupé avec un autre signalement du même problème.',
};

async function notify(userIds, payload) {
  for (const userId of new Set(userIds)) {
    await addNotification(userId, payload);
    // "Sent" = logged: real e-mail/SMS is blocked in the Learner Lab (cahier §9.2).
    log.info('notification.sent', { channel: 'LOG', userId, ...payload });
    metric('NotificationsSent');
  }
}

export async function processRecord(record) {
  const newImage = record.dynamodb?.NewImage ? unmarshall(record.dynamodb.NewImage) : null;
  const oldImage = record.dynamodb?.OldImage ? unmarshall(record.dynamodb.OldImage) : null;
  const item = newImage || oldImage;
  if (!item?.PK?.startsWith('INC#')) return;

  // New incident -> confirm to the reporter.
  if (record.eventName === 'INSERT' && item.SK === 'META') {
    await notify([item.reporterId], { incidentId: item.id, kind: 'CREATED', message: `Votre signalement ${item.id} (${item.categoryLabel}) a bien été reçu.` });
    return;
  }
  // Report attached automatically to an existing incident -> tell that citizen.
  if (record.eventName === 'INSERT' && item.SK.startsWith('REPORT#') && ['AUTO', 'CITIZEN'].includes(item.linkedBy)) {
    await notify([item.citizenId], {
      incidentId: item.incidentId, kind: 'LINKED',
      message: `Votre signalement correspond à l'incident ${item.incidentId} déjà signalé. Vous suivrez son traitement.`,
    });
    return;
  }
  // Status change -> every citizen who reported this incident.
  if (record.eventName === 'MODIFY' && item.SK === 'META' && oldImage?.status !== newImage?.status) {
    const reports = newImage.status === 'MERGED' ? await getReports(newImage.mergedInto) : await getReports(newImage.id);
    const citizens = newImage.status === 'MERGED'
      ? reports.filter((r) => r.mergedFrom === newImage.id).map((r) => r.citizenId)
      : reports.map((r) => r.citizenId);
    const id = newImage.status === 'MERGED' ? newImage.mergedInto : newImage.id;
    await notify(citizens, {
      incidentId: id, kind: newImage.status,
      message: `L'incident ${id} (${newImage.categoryLabel}) ${STATUS_MESSAGES[newImage.status] || `est maintenant ${newImage.status}.`}`,
    });
  }
}

export async function handler(event) {
  const failures = [];
  for (const record of event.Records || []) {
    try {
      await processRecord(record);
    } catch (err) {
      log.error('notifier.record_failed', { error: err.message, eventID: record.eventID });
      failures.push({ itemIdentifier: record.dynamodb?.SequenceNumber });
    }
  }
  // Partial batch response: only failed records are retried (FunctionResponseTypes: ReportBatchItemFailures).
  return { batchItemFailures: failures };
}
