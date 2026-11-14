// Server state with TanStack Query: one hook per endpoint, consistent keys, cache invalidation.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';
import { catName } from '../../lib/constants.js';

export const keys = {
  categories: ['categories'],
  zones: ['zones'],
  operators: ['operators'],
  myReports: ['reports', 'mine'],
  notifications: ['notifications'],
  incidents: (params = {}) => ['incidents', params],
  incident: (id) => ['incident', id],
  stats: (range = {}) => ['stats', range],
  publicStats: ['stats', 'public'],
  users: (role) => ['users', role || 'all'],
};

const qs = (params) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null)).toString();
  return s ? `?${s}` : '';
};

// Default category names arrive in French from the API: shown in English when the UI is in English (rawLabel keeps the stored text).
const locInc = (i) => (i && i.categoryLabel ? { ...i, categoryLabel: catName(i.categoryLabel) } : i);
export const useCategories = () => useQuery({ queryKey: keys.categories, queryFn: () => api.get('/categories'), select: (d) => d.items.map((c) => ({ ...c, rawLabel: c.label, label: catName(c.label) })), staleTime: 5 * 60_000 });
export const useZones = () => useQuery({ queryKey: keys.zones, queryFn: () => api.get('/zones'), select: (d) => d.items, staleTime: Infinity });
export const useOperators = (enabled = true) => useQuery({ queryKey: keys.operators, queryFn: () => api.get('/operators'), select: (d) => d.items, enabled, staleTime: 60_000 });
export const useMyReports = () => useQuery({ queryKey: keys.myReports, queryFn: () => api.get('/reports/mine'), select: (d) => d.items.map((r) => ({ ...r, incident: locInc(r.incident) })) });
export const useNotifications = (opts = {}) => useQuery({ queryKey: keys.notifications, queryFn: () => api.get('/me/notifications'), select: (d) => d.items, refetchInterval: 30_000, ...opts });
export const useIncidents = (params = {}, opts = {}) => useQuery({ queryKey: keys.incidents(params), queryFn: () => api.get(`/incidents${qs(params)}`), select: (d) => d.items.map(locInc), placeholderData: keepPreviousData, ...opts });
export const useIncident = (id) => useQuery({ queryKey: keys.incident(id), queryFn: () => api.get(`/incidents/${id}`), enabled: !!id, select: (d) => ({ ...d, incident: locInc(d.incident), duplicateCandidates: d.duplicateCandidates?.map(locInc) }) });
export const useStats = (range = {}) => useQuery({ queryKey: keys.stats(range), queryFn: () => api.get(`/admin/stats${qs(range)}`), placeholderData: keepPreviousData, select: (d) => ({ ...d, byCategory: Object.fromEntries(Object.entries(d.byCategory || {}).map(([k, v]) => [catName(k), v])), topOpen: (d.topOpen || []).map(locInc) }) });
export const usePublicStats = () => useQuery({ queryKey: keys.publicStats, queryFn: () => api.get('/stats/public'), staleTime: 60_000, retry: 0 });
export const useUsers = (role) => useQuery({ queryKey: keys.users(role), queryFn: () => api.get(`/admin/users${qs({ role })}`), select: (d) => d.items });

/** Mutations that change an incident refresh its detail and every list. */
function useIncidentMutation(fn, extra = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    ...extra,
    onSettled: (data, error, vars, ctx) => {
      qc.invalidateQueries({ queryKey: ['incidents'] });
      if (vars?.id) qc.invalidateQueries({ queryKey: keys.incident(vars.id) });
      extra.onSettled?.(data, error, vars, ctx);
    },
  });
}

export const useTransition = (extra) => useIncidentMutation(({ id, to, note }) => api.post(`/incidents/${id}/transitions`, { to, note }), extra);
export const useAssign = (extra) => useIncidentMutation(({ id, operatorId }) => api.post(`/incidents/${id}/assign`, { operatorId }), extra);
export const useComment = () => useIncidentMutation(({ id, text }) => api.post(`/incidents/${id}/comments`, { text }));
export const useMerge = () => useIncidentMutation(({ id, intoId }) => api.post(`/incidents/${id}/merge`, { intoId }));

export function useCreateReport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) => api.post('/reports', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.myReports });
      qc.invalidateQueries({ queryKey: keys.notifications });
    },
  });
}
export const usePreview = () => useMutation({ mutationFn: (body) => api.post('/reports/preview', body) });

export function useAdminMutation(fn, invalidate) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => invalidate.forEach((k) => qc.invalidateQueries({ queryKey: k })) });
}
