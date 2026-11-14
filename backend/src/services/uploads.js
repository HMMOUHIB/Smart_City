// Step 1 of a photo upload: the API returns a short-lived URL; the browser PUTs the file straight to S3.
// Step 2 happens without any API call: S3 fires an event and photoProcessor validates the file.
import { createPendingPhoto } from '../data/photos.js';
import { getIncident } from '../data/incidents.js';
import { forbidden, notFound, ruleViolation } from '../lib/errors.js';
import { newId } from '../lib/ids.js';
import { config } from '../lib/config.js';
import { createUploadUrl } from '../lib/storage.js';
import { oneOf, str } from '../lib/validate.js';

export const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export async function createUpload(user, body) {
  const purpose = oneOf(body, 'purpose', ['REPORT', 'EVIDENCE'], { label: 'Purpose' });
  const contentType = oneOf(body, 'contentType', Object.keys(IMAGE_TYPES), { label: 'File type' });
  let incidentId;

  if (purpose === 'REPORT' && user.role !== 'CITIZEN') throw forbidden('Only citizens attach photos to reports');
  if (purpose === 'EVIDENCE') {
    if (user.role === 'CITIZEN') throw forbidden('Only operators upload resolution evidence');
    incidentId = str(body, 'incidentId', { max: 40, label: 'Incident' });
    const incident = await getIncident(incidentId);
    if (!incident) throw notFound('Incident');
    if (user.role !== 'ADMIN' && incident.assignedTo !== user.id) throw forbidden('Only the assigned operator can add evidence');
    if (!['IN_PROGRESS', 'RESOLVED'].includes(incident.status)) {
      throw ruleViolation('EVIDENCE_NOT_ALLOWED', 'Evidence can be added while the incident is IN_PROGRESS or RESOLVED');
    }
  }

  const key = `photos/${purpose.toLowerCase()}/${user.id}/${newId('IMG', 10)}.${IMAGE_TYPES[contentType]}`;
  await createPendingPhoto({ key, ownerId: user.id, purpose, incidentId, contentType });
  const uploadUrl = await createUploadUrl(key, contentType);
  return {
    status: 201,
    body: { key, uploadUrl, method: 'PUT', headers: { 'Content-Type': contentType }, expiresIn: config.uploadUrlTtlSeconds, maxBytes: config.maxPhotoBytes },
  };
}
