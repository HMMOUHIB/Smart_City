// Lambda: reports, incidents, lifecycle, uploads.
import { createApiHandler, created } from '../lib/http.js';
import { createReport, myReports, previewReport } from '../services/reports.js';
import { assign, comment, getIncidentDetail, listIncidents, merge, transition } from '../services/incidents.js';
import { createUpload } from '../services/uploads.js';

const STAFF = ['OPERATOR', 'ADMIN'];

export const routes = [
  { method: 'POST', path: '/uploads', fn: (req) => createUpload(req.user, req.body) },
  { method: 'POST', path: '/reports', roles: ['CITIZEN'], fn: async (req) => created(await createReport(req.user, req.body)) },
  { method: 'POST', path: '/reports/preview', roles: ['CITIZEN'], fn: (req) => previewReport(req.body) },
  { method: 'GET', path: '/reports/mine', roles: ['CITIZEN'], fn: async (req) => ({ items: await myReports(req.user) }) },
  { method: 'GET', path: '/incidents', roles: STAFF, fn: (req) => listIncidents(req.user, req.query) },
  { method: 'GET', path: '/incidents/{id}', fn: (req) => getIncidentDetail(req.user, req.params.id) },
  { method: 'POST', path: '/incidents/{id}/transitions', roles: STAFF, fn: (req) => transition(req.user, req.params.id, req.body) },
  { method: 'POST', path: '/incidents/{id}/assign', roles: STAFF, fn: (req) => assign(req.user, req.params.id, req.body) },
  { method: 'POST', path: '/incidents/{id}/comments', roles: STAFF, fn: (req) => comment(req.user, req.params.id, req.body) },
  { method: 'POST', path: '/incidents/{id}/merge', roles: STAFF, fn: (req) => merge(req.user, req.params.id, req.body) },
];

export const handler = createApiHandler(routes);
