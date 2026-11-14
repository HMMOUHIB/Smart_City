// Tiny router shared by every API Lambda.
// API Gateway (REST, proxy integration) sends: httpMethod, resource ("/incidents/{id}"), pathParameters, body...
// Each route declares who may call it; the token is checked HERE, on the server, not in the browser.
import { randomUUID } from 'node:crypto';
import { config } from './config.js';
import { AppError, badRequest, forbidden, unauthorized } from './errors.js';
import { verifyToken } from './auth.js';
import { log, metric, setLogContext } from './log.js';

export const ROLES = ['CITIZEN', 'OPERATOR', 'ADMIN'];

const corsHeaders = () => ({
  'Access-Control-Allow-Origin': config.corsOrigin,
  'Access-Control-Allow-Headers': 'Content-Type,Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
});

export const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', ...corsHeaders() },
  body: body === undefined ? '' : JSON.stringify(body),
});

// Handlers return either a plain object (200) or { status, body }.
export const created = (body) => ({ status: 201, body });

class Request {
  constructor(event) {
    this.event = event;
    this.params = event.pathParameters || {};
    this.query = event.queryStringParameters || {};
    this.headers = Object.fromEntries(Object.entries(event.headers || {}).map(([k, v]) => [k.toLowerCase(), v]));
    this.user = null;
    this._body = undefined;
  }

  get body() {
    if (this._body !== undefined) return this._body;
    const raw = this.event.isBase64Encoded ? Buffer.from(this.event.body || '', 'base64').toString('utf8') : this.event.body;
    if (!raw) return (this._body = {});
    try {
      const parsed = JSON.parse(raw);
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object');
      return (this._body = parsed);
    } catch {
      throw badRequest('Request body must be a JSON object');
    }
  }

  requireRole(...roles) {
    if (!this.user) throw unauthorized();
    if (!roles.includes(this.user.role)) throw forbidden(`This action requires role ${roles.join(' or ')}`);
    return this.user;
  }
}

function authenticate(req) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) throw unauthorized('Missing Authorization: Bearer <token> header');
  return verifyToken(match[1]);
}

// Turn known AWS SDK errors into meaningful HTTP codes instead of a generic 500.
function fromAwsError(err) {
  if (err?.name === 'ConditionalCheckFailedException') {
    return new AppError(409, 'CONFLICT', 'The resource was changed by someone else. Reload and try again.');
  }
  if (err?.name === 'TransactionCanceledException') {
    const reasons = (err.CancellationReasons || []).map((r) => r?.Code).filter((c) => c && c !== 'None');
    return new AppError(409, 'CONFLICT', 'The resource was changed by someone else. Reload and try again.', { reasons });
  }
  if (['ProvisionedThroughputExceededException', 'ThrottlingException', 'RequestLimitExceeded'].includes(err?.name)) {
    return new AppError(503, 'BUSY', 'The service is busy, please retry in a moment.');
  }
  if (['ResourceNotFoundException', 'NoSuchBucket', 'AccessDeniedException'].includes(err?.name)) {
    return new AppError(502, 'DEPENDENCY_ERROR', 'A cloud dependency is unavailable.');
  }
  return null;
}

/**
 * routes: [{ method: 'GET', path: '/incidents/{id}', roles?: [...], public?: true, fn: async (req) => ... }]
 */
export function createApiHandler(routes) {
  return async (event, context = {}) => {
    const requestId = context.awsRequestId || event.requestContext?.requestId || randomUUID();
    const started = Date.now();
    setLogContext({ requestId, method: event.httpMethod, resource: event.resource });

    if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers: corsHeaders(), body: '' };

    const route = routes.find((r) => r.method === event.httpMethod && r.path === event.resource);
    if (!route) return json(404, { error: { code: 'ROUTE_NOT_FOUND', message: `No route ${event.httpMethod} ${event.resource}`, requestId } });

    const req = new Request(event);
    try {
      if (!route.public) {
        req.user = authenticate(req);
        setLogContext({ requestId, method: event.httpMethod, resource: event.resource, userId: req.user.id, role: req.user.role });
        if (route.roles) req.requireRole(...route.roles);
      }
      const result = await route.fn(req);
      const isWrapped = result && typeof result === 'object' && 'status' in result && 'body' in result && Object.keys(result).length === 2;
      const status = isWrapped ? result.status : 200;
      log.info('request.ok', { status, ms: Date.now() - started });
      return json(status, isWrapped ? result.body : result);
    } catch (err) {
      const appErr = err instanceof AppError ? err : fromAwsError(err);
      if (appErr) {
        const level = appErr.status >= 500 ? 'error' : 'warn';
        log[level]('request.failed', { status: appErr.status, code: appErr.code, error: appErr.message, details: appErr.details, ms: Date.now() - started });
        metric(appErr.status >= 500 ? 'ServerErrors' : 'ClientErrors');
        return json(appErr.status, { error: { code: appErr.code, message: appErr.message, details: appErr.details, requestId } });
      }
      log.error('request.crashed', { error: err?.message, name: err?.name, stack: err?.stack, ms: Date.now() - started });
      metric('ServerErrors');
      return json(500, { error: { code: 'INTERNAL_ERROR', message: 'Unexpected error. Quote this requestId when reporting it.', requestId } });
    }
  };
}
