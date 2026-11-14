// Lambda: categories, users, operators, statistics.
import { clearCategoryCache, getCategory, listCategories, putCategory, updateCategory } from '../data/categories.js';
import { clean } from '../data/keys.js';
import { createUser, getUser, listByRole, publicUser, updateUser } from '../data/users.js';
import { conflict, notFound, ruleViolation } from '../lib/errors.js';
import { createApiHandler, created, ROLES } from '../lib/http.js';
import { bool, EMAIL, num, oneOf, str } from '../lib/validate.js';
import { dashboard, parseRange, publicStats } from '../services/stats.js';
import { ZONES } from '../domain/geo.js';

const ADMIN = ['ADMIN'];

export const routes = [
  {
    method: 'GET', path: '/categories',
    fn: async (req) => {
      const items = (await listCategories()).map(clean).sort((a, b) => b.weight - a.weight);
      return { items: req.user.role === 'ADMIN' ? items : items.filter((c) => c.active !== false) };
    },
  },
  {
    method: 'POST', path: '/admin/categories', roles: ADMIN,
    fn: async (req) => {
      const code = str(req.body, 'code', { min: 2, max: 30, pattern: /^[A-Z0-9_]+$/, label: 'Code (A-Z, 0-9, _)' });
      const label = str(req.body, 'label', { min: 2, max: 80, label: 'Label' });
      const weight = num(req.body, 'weight', { min: 0, max: 1, label: 'Weight' });
      try {
        await putCategory({ code, label, weight }, { onlyIfNew: true });
      } catch (err) {
        if (err.name === 'ConditionalCheckFailedException') throw conflict(`Category ${code} already exists`, { field: 'code' });
        throw err;
      }
      clearCategoryCache();
      return created({ category: clean(await getCategory(code)) });
    },
  },
  {
    method: 'PUT', path: '/admin/categories/{code}', roles: ADMIN,
    fn: async (req) => {
      const fields = {
        label: str(req.body, 'label', { required: false, min: 2, max: 80, label: 'Label' }),
        weight: num(req.body, 'weight', { required: false, min: 0, max: 1, label: 'Weight' }),
        active: bool(req.body, 'active', { required: false, label: 'Active' }),
      };
      if (Object.values(fields).every((v) => v === undefined)) throw ruleViolation('NOTHING_TO_UPDATE', 'Send label, weight or active');
      if (!(await getCategory(req.params.code))) throw notFound('Category');
      const updated = await updateCategory(req.params.code, fields);
      clearCategoryCache();
      return { category: clean(updated) };
    },
  },
  {
    method: 'GET', path: '/admin/users', roles: ADMIN,
    fn: async (req) => {
      const role = oneOf(req.query, 'role', ROLES, { required: false, label: 'role' });
      const lists = await Promise.all((role ? [role] : ROLES).map(listByRole));
      return { items: lists.flat().map(publicUser).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
    },
  },
  {
    method: 'POST', path: '/admin/operators', roles: ADMIN,
    fn: async (req) => {
      const user = await createUser({
        name: str(req.body, 'name', { min: 2, max: 80, label: 'Name' }),
        email: str(req.body, 'email', { max: 120, pattern: EMAIL, label: 'Email' }),
        password: str(req.body, 'password', { min: 8, max: 128, label: 'Password' }),
        phone: str(req.body, 'phone', { required: false, max: 20, label: 'Phone' }),
        zone: oneOf(req.body, 'zone', ZONES.map((z) => z.name), { required: false, label: 'Zone' }),
        role: 'OPERATOR',
      });
      return created({ user: publicUser(user) });
    },
  },
  {
    method: 'PATCH', path: '/admin/users/{id}', roles: ADMIN,
    fn: async (req) => {
      const active = bool(req.body, 'active', { label: 'Active' });
      if (req.params.id === req.user.id && !active) throw ruleViolation('SELF_DEACTIVATION', 'You cannot deactivate your own account');
      if (!(await getUser(req.params.id))) throw notFound('User');
      return { user: publicUser(await updateUser(req.params.id, { active })) };
    },
  },
  {
    method: 'GET', path: '/operators', roles: ['OPERATOR', 'ADMIN'],
    fn: async () => ({
      items: (await listByRole('OPERATOR')).filter((u) => u.active).map((u) => ({ id: u.id, name: u.name, zone: u.zone })),
    }),
  },
  { method: 'GET', path: '/admin/stats', roles: ADMIN, fn: (req) => dashboard(parseRange(req.query)) },
  { method: 'GET', path: '/stats/public', public: true, fn: () => publicStats() },
  { method: 'GET', path: '/zones', public: true, fn: async () => ({ items: ZONES }) },
];

export const handler = createApiHandler(routes);
