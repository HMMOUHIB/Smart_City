// Local development server. It plays the role of API Gateway, S3 and the event sources,
// and calls the SAME Lambda handlers that run on AWS. Nothing in src/ knows it is running locally.
//
//   API Gateway  -> HTTP server below, builds the same proxy event (httpMethod, resource, pathParameters...)
//   S3           -> files in .data/s3, signed URLs, and an ObjectCreated event sent to photoProcessor
//   DDB Streams  -> local/streams.js polls DynamoDB Local's stream and calls notifier
//   EventBridge  -> setInterval calls priorityRefresh
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { loadEnv } from '../scripts/env.js';

loadEnv();
process.env.STORAGE ||= 'local';
process.env.DYNAMODB_ENDPOINT ||= 'http://localhost:8000';
process.env.JWT_SECRET ||= 'local-dev-secret-change-me';
process.env.SERVICE_NAME ||= 'local';
const PORT = Number(process.env.PORT || 3000);
process.env.LOCAL_PUBLIC_URL ||= `http://localhost:${PORT}`;

const { config } = await import('../src/lib/config.js');
const { localRead, localSignature, localWrite } = await import('../src/lib/storage.js');
const apis = {
  auth: await import('../src/handlers/auth.js'),
  incidents: await import('../src/handlers/incidents.js'),
  admin: await import('../src/handlers/admin.js'),
};
const photoProcessor = await import('../src/handlers/photoProcessor.js');
const priorityRefresh = await import('../src/handlers/priorityRefresh.js');
const { startStreamPoller } = await import('./streams.js');
const { createTable } = await import('../scripts/table.js');

// Route table built from the handlers themselves: { method, path, regex, params, fn, module }
const routes = Object.entries(apis).flatMap(([name, mod]) => mod.routes.map((r) => {
  const params = [];
  const regex = new RegExp(`^${r.path.replace(/\{(\w+)\}/g, (_, p) => { params.push(p); return '([^/]+)'; })}$`);
  return { ...r, regex, params, name, handler: mod.handler };
}));

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
};

const readBody = (req) => new Promise((resolve, reject) => {
  const chunks = [];
  let size = 0;
  req.on('data', (c) => {
    size += c.length;
    if (size > 12 * 1024 * 1024) { reject(new Error('Body too large')); req.destroy(); return; }
    chunks.push(c);
  });
  req.on('end', () => resolve(Buffer.concat(chunks)));
  req.on('error', reject);
});

const send = (res, status, headers, body) => { res.writeHead(status, headers); res.end(body); };

async function handleLocalS3(req, res, url) {
  const key = decodeURIComponent(url.pathname.slice('/_local/s3/'.length));
  const method = url.searchParams.get('method');
  const exp = Number(url.searchParams.get('exp'));
  const sig = url.searchParams.get('sig');
  if (method !== req.method || !exp || exp < Date.now() / 1000 || sig !== localSignature(method, key, exp)) {
    return send(res, 403, cors, 'Signature invalid or expired');
  }
  if (req.method === 'PUT') {
    const body = await readBody(req);
    await localWrite(key, body);
    send(res, 200, cors, '');
    // Same shape as a real S3 ObjectCreated notification.
    setTimeout(() => {
      photoProcessor.handler({ Records: [{ eventSource: 'aws:s3', eventName: 'ObjectCreated:Put', s3: { bucket: { name: 'local' }, object: { key: encodeURIComponent(key), size: body.length } } }] })
        .catch((err) => console.error('photoProcessor failed:', err.message));
    }, 150);
    return undefined;
  }
  try {
    const data = await localRead(key);
    const type = key.endsWith('.png') ? 'image/png' : key.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    return send(res, 200, { ...cors, 'Content-Type': type, 'Cache-Control': 'private, max-age=600' }, data);
  } catch {
    return send(res, 404, cors, 'Not found');
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    if (req.method === 'OPTIONS') return send(res, 204, cors, '');
    if (url.pathname.startsWith('/_local/s3/')) return await handleLocalS3(req, res, url);
    if (url.pathname === '/' || url.pathname === '/health') {
      return send(res, 200, { ...cors, 'Content-Type': 'application/json' }, JSON.stringify({ ok: true, table: config.tableName, endpoint: config.dynamoEndpoint }));
    }

    const route = routes.find((r) => r.method === req.method && r.regex.test(url.pathname));
    const pathRoute = route || routes.find((r) => r.regex.test(url.pathname));
    if (!pathRoute) return send(res, 404, { ...cors, 'Content-Type': 'application/json' }, JSON.stringify({ error: { code: 'ROUTE_NOT_FOUND', message: `No route ${req.method} ${url.pathname}` } }));

    const match = url.pathname.match(pathRoute.regex);
    const pathParameters = Object.fromEntries(pathRoute.params.map((p, i) => [p, decodeURIComponent(match[i + 1])]));
    const body = await readBody(req);
    const event = {
      httpMethod: req.method,
      resource: pathRoute.path,
      path: url.pathname,
      pathParameters: Object.keys(pathParameters).length ? pathParameters : null,
      queryStringParameters: url.search ? Object.fromEntries(url.searchParams) : null,
      headers: req.headers,
      body: body.length ? body.toString('utf8') : null,
      isBase64Encoded: false,
      requestContext: { requestId: randomUUID(), stage: 'local' },
    };
    const started = Date.now();
    const result = await pathRoute.handler(event, { awsRequestId: event.requestContext.requestId });
    if (process.env.ACCESS_LOG !== 'off') console.log(`${req.method} ${url.pathname} -> ${result.statusCode} (${Date.now() - started} ms) [${pathRoute.name}]`);
    return send(res, result.statusCode, result.headers, result.body);
  } catch (err) {
    console.error(err);
    return send(res, 500, { ...cors, 'Content-Type': 'application/json' }, JSON.stringify({ error: { code: 'LOCAL_SERVER_ERROR', message: err.message } }));
  }
});

// Make sure the table exists (first run).
try {
  const { created } = await createTable();
  if (created) console.log(`Created table ${config.tableName}. Run "npm run db:seed -- --demo" to add demo data.`);
} catch (err) {
  console.error(`\nCannot reach DynamoDB at ${config.dynamoEndpoint}: ${err.message}`);
  console.error('Start it first:  docker compose up -d   (from the project root)\n');
  process.exit(1);
}

server.listen(PORT, () => {
  console.log(`\nSmart City API (local) on http://localhost:${PORT}`);
  console.log(`DynamoDB: ${config.dynamoEndpoint}  table: ${config.tableName}  storage: ${config.storage}`);
  console.log(`${routes.length} routes from ${Object.keys(apis).length} Lambda handlers\n`);
});

if (process.env.STREAMS !== 'off') startStreamPoller().catch((err) => console.error('Stream poller stopped:', err.message));

// EventBridge "rate(1 hour)" stand-in. Locally every 10 minutes so you can see it work.
const refreshEvery = Number(process.env.PRIORITY_REFRESH_MINUTES || 10) * 60_000;
setInterval(() => priorityRefresh.handler({ source: 'local.schedule' }).catch((e) => console.error('priorityRefresh failed:', e.message)), refreshEvery).unref();
