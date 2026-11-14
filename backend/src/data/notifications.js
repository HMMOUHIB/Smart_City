import { putItem, query } from '../lib/db.js';
import { newId, nowIso } from '../lib/ids.js';

// Notifications are stored in DynamoDB (shown in the app) and logged to CloudWatch.
// Real e-mail/SMS is often blocked in the Learner Lab; the cahier allows logging instead (§9.2).
export async function addNotification(userId, { incidentId, kind, message }) {
  const at = nowIso();
  const id = newId('NTF', 6);
  return putItem({ PK: `USER#${userId}`, SK: `NOTIF#${at}#${id}`, type: 'NOTIFICATION', id, userId, incidentId, kind, message, createdAt: at, read: false });
}

export async function listNotifications(userId, limit = 50) {
  const { items } = await query({
    KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)',
    ExpressionAttributeValues: { ':pk': `USER#${userId}`, ':sk': 'NOTIF#' },
    ScanIndexForward: false,
    Limit: limit,
  });
  return items.map(({ PK, SK, type, ...n }) => n);
}
