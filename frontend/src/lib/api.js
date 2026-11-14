// The single API client. Request interceptors add the token; response interceptors turn every
// failure into an ApiError and broadcast 401s so the app can send the user to /login and back.
import { storage } from './storage.js';

export const IS_MOCK = import.meta.env.MODE === 'mock';
export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:3000').replace(/\/$/, '');
const SESSION_KEY = 'sc_session';

export class ApiError extends Error {
  constructor({ status, code, message, details, requestId }) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details || {};
    this.requestId = requestId;
  }
}

export const session = {
  get: () => storage.get(SESSION_KEY),
  set: (value) => storage.set(SESSION_KEY, value),
};

const requestInterceptors = [
  (req) => {
    const s = session.get();
    if (s?.token) req.headers.Authorization = `Bearer ${s.token}`;
    return req;
  },
];

const responseInterceptors = [
  (error) => {
    if (error.status === 401 && session.get()) window.dispatchEvent(new CustomEvent('sc:unauthorized'));
    return error;
  },
];

let transport = null;
async function getTransport() {
  if (transport) return transport;
  if (IS_MOCK) {
    const { mockFetch } = await import('../mocks/adapter.js');
    transport = mockFetch;
  } else {
    transport = (url, init) => fetch(url, init);
  }
  return transport;
}

async function request(method, path, body) {
  let req = { method, url: `${API_URL}${path}`, path, headers: {}, body };
  if (body !== undefined) req.headers['Content-Type'] = 'application/json';
  for (const fn of requestInterceptors) req = fn(req);

  let res;
  try {
    const send = await getTransport();
    res = await send(req.url, { method, headers: req.headers, body: body === undefined ? undefined : JSON.stringify(body), path });
  } catch {
    throw responseInterceptors.reduce((e, fn) => fn(e), new ApiError({ status: 0, code: 'NETWORK', message: 'Network error' }));
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const e = data?.error || {};
    const error = new ApiError({ status: res.status, code: e.code || `HTTP_${res.status}`, message: e.message || res.statusText, details: e.details, requestId: e.requestId });
    throw responseInterceptors.reduce((acc, fn) => fn(acc), error);
  }
  return data;
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body = {}) => request('POST', path, body),
  put: (path, body = {}) => request('PUT', path, body),
  patch: (path, body = {}) => request('PATCH', path, body),
};
