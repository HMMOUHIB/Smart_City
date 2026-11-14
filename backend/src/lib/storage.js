// Photo storage. On AWS: S3 presigned URLs, so files go from the browser straight to S3
// (never through API Gateway or Lambda). Locally: files on disk, served by local/server.js
// with signed URLs that behave the same way.
import { createHmac } from 'node:crypto';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { config } from './config.js';

let s3;
const s3Client = () => (s3 ||= new S3Client({ region: config.region }));
const isLocal = () => config.storage === 'local';

// ---------- local implementation ----------
const localPath = (key) => {
  const root = resolve(config.localDataDir, 's3');
  const full = resolve(root, key);
  if (!full.startsWith(root)) throw new Error('Invalid key');
  return full;
};
export const localSignature = (method, key, exp) =>
  createHmac('sha256', config.jwtSecret).update(`${method}:${key}:${exp}`).digest('base64url');

const localUrl = (method, key, ttl) => {
  const exp = Math.floor(Date.now() / 1000) + ttl;
  return `${config.localPublicUrl}/_local/s3/${encodeURIComponent(key)}?method=${method}&exp=${exp}&sig=${localSignature(method, key, exp)}`;
};

export async function localWrite(key, buffer) {
  const path = localPath(key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, buffer);
}
export const localRead = (key) => readFile(localPath(key));

// ---------- public API ----------
export async function createUploadUrl(key, contentType) {
  if (isLocal()) return localUrl('PUT', key, config.uploadUrlTtlSeconds);
  return getSignedUrl(s3Client(), new PutObjectCommand({ Bucket: config.photosBucket, Key: key, ContentType: contentType }), {
    expiresIn: config.uploadUrlTtlSeconds,
  });
}

export async function createDownloadUrl(key) {
  if (isLocal()) return localUrl('GET', key, config.downloadUrlTtlSeconds);
  return getSignedUrl(s3Client(), new GetObjectCommand({ Bucket: config.photosBucket, Key: key }), {
    expiresIn: config.downloadUrlTtlSeconds,
  });
}

// Returns { size, head } where head = the first 16 bytes (enough to recognise JPEG/PNG/WebP).
export async function inspectObject(key) {
  if (isLocal()) {
    const path = localPath(key);
    const { size } = await stat(path);
    const head = (await readFile(path)).subarray(0, 16);
    return { size, head };
  }
  const meta = await s3Client().send(new HeadObjectCommand({ Bucket: config.photosBucket, Key: key }));
  const part = await s3Client().send(new GetObjectCommand({ Bucket: config.photosBucket, Key: key, Range: 'bytes=0-15' }));
  const head = Buffer.from(await part.Body.transformToByteArray());
  return { size: meta.ContentLength, head };
}

export async function deleteObject(key) {
  if (isLocal()) {
    await rm(localPath(key), { force: true });
    return;
  }
  await s3Client().send(new DeleteObjectCommand({ Bucket: config.photosBucket, Key: key }));
}

export const localStorageRoot = () => join(resolve(config.localDataDir), 's3');
