// Upload through the presigned URL with real progress (fetch cannot report upload progress, XHR can).
import { api, ApiError, IS_MOCK } from './api.js';

export function putWithProgress(url, blob, headers, onProgress, signal) {
  if (IS_MOCK) return import('../mocks/adapter.js').then((m) => m.mockUpload(url, blob, onProgress, signal));
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    Object.entries(headers || {}).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress?.(e.loaded / e.total); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError({ status: xhr.status, code: 'UPLOAD_FAILED', message: `Upload failed (${xhr.status})` })));
    xhr.onerror = () => reject(new ApiError({ status: 0, code: 'NETWORK', message: 'Upload failed' }));
    xhr.onabort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(blob);
  });
}

/** Ask for a slot, then PUT the file. Returns the S3 key to send with the report. */
export async function uploadPhoto(blob, { purpose, incidentId, onProgress, signal }) {
  const slot = await api.post('/uploads', { purpose, contentType: blob.type, incidentId });
  if (blob.size > slot.maxBytes) throw new ApiError({ status: 400, code: 'TOO_LARGE', message: 'File too large', details: { field: 'photoKey' } });
  await putWithProgress(slot.uploadUrl, blob, slot.headers, onProgress, signal);
  return slot.key;
}
