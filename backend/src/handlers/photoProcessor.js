// Lambda triggered by S3 (ObjectCreated) - event-driven flow #1.
// Nobody calls this function: uploading a photo is enough. It checks the real file type (magic bytes,
// not the file name) and the size; a bad file is deleted and its PHOTO item marked REJECTED.
import { addEvidence } from '../data/incidents.js';
import { getPhoto, setPhotoResult } from '../data/photos.js';
import { config } from '../lib/config.js';
import { log, metric } from '../lib/log.js';
import { deleteObject, inspectObject } from '../lib/storage.js';

const SIGNATURES = [
  { type: 'image/jpeg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: 'image/png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { type: 'image/webp', test: (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' },
];

export const detectImageType = (head) => SIGNATURES.find((s) => s.test(head))?.type || null;

async function processKey(key) {
  const photo = await getPhoto(key);
  if (!photo) {
    // An object nobody asked to upload: remove it.
    log.warn('photo.unknown_object_deleted', { key });
    await deleteObject(key);
    return;
  }
  const { size, head } = await inspectObject(key);
  const detected = detectImageType(head);
  let reason = null;
  if (size > config.maxPhotoBytes) reason = `File too large (${Math.round(size / 1024)} KB, max ${config.maxPhotoBytes / 1024 / 1024} MB)`;
  else if (!detected) reason = 'The file is not a JPEG, PNG or WebP image';
  else if (detected !== photo.contentType) reason = `Declared ${photo.contentType} but the file is ${detected}`;

  if (reason) {
    await deleteObject(key);
    await setPhotoResult(key, { status: 'REJECTED', reason, size });
    log.warn('photo.rejected', { key, reason, size });
    metric('PhotosRejected');
    return;
  }
  await setPhotoResult(key, { status: 'VALID', size, detectedType: detected });
  if (photo.purpose === 'EVIDENCE' && photo.incidentId) await addEvidence(photo.incidentId, key, photo.ownerId);
  log.info('photo.validated', { key, size, type: detected, purpose: photo.purpose });
  metric('PhotosValidated');
}

export async function handler(event) {
  for (const record of event.Records || []) {
    // S3 URL-encodes the key in events (spaces become '+').
    const key = decodeURIComponent(record.s3.object.key.replace(/\+/g, ' '));
    try {
      await processKey(key);
    } catch (err) {
      log.error('photo.processing_failed', { key, error: err.message, stack: err.stack });
      metric('PhotoProcessingErrors');
      throw err; // let Lambda retry (S3 async invocation retries twice)
    }
  }
  return { processed: (event.Records || []).length };
}
