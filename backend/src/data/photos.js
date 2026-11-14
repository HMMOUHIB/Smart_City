import { batchGet, getItem, putItem, setExpression, updateItem } from '../lib/db.js';
import { nowIso } from '../lib/ids.js';
import { photoKey } from './keys.js';

// A PHOTO item is written when the upload URL is issued (status PENDING), BEFORE the file exists.
// The S3 event Lambda then marks it VALID or REJECTED. This avoids any race between upload and report.
export const createPendingPhoto = ({ key, ownerId, purpose, incidentId, contentType }) =>
  putItem({ ...photoKey(key), type: 'PHOTO', key, ownerId, purpose, incidentId, contentType, status: 'PENDING', createdAt: nowIso() });

export const getPhoto = (key) => getItem(photoKey(key).PK, 'META');

export async function setPhotoResult(key, fields) {
  const { expression, names, values } = setExpression({ ...fields, checkedAt: nowIso() });
  return updateItem(photoKey(key).PK, 'META', {
    UpdateExpression: `SET ${expression}`,
    ConditionExpression: 'attribute_exists(PK)',
    ExpressionAttributeNames: names,
    ExpressionAttributeValues: values,
  });
}

export async function getPhotos(keys) {
  const unique = [...new Set(keys.filter(Boolean))];
  if (!unique.length) return [];
  return batchGet(unique.map(photoKey));
}
