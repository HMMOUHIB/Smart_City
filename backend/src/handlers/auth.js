// Lambda: authentication and the current user's own data.
import { listNotifications } from '../data/notifications.js';
import { createUser, findByEmail, getUser, publicUser } from '../data/users.js';
import { signToken, verifyPassword } from '../lib/auth.js';
import { forbidden, notFound, unauthorized } from '../lib/errors.js';
import { createApiHandler, created } from '../lib/http.js';
import { log, metric } from '../lib/log.js';
import { EMAIL, str } from '../lib/validate.js';

const session = (user) => ({ token: signToken({ sub: user.id, role: user.role, name: user.name }), user: publicUser(user) });

export const routes = [
  {
    method: 'POST', path: '/auth/register', public: true,
    // Self-registration always creates a CITIZEN. Operators are created by an admin.
    fn: async (req) => {
      const user = await createUser({
        name: str(req.body, 'name', { min: 2, max: 80, label: 'Name' }),
        email: str(req.body, 'email', { max: 120, pattern: EMAIL, label: 'Email' }),
        password: str(req.body, 'password', { min: 8, max: 128, label: 'Password' }),
        phone: str(req.body, 'phone', { required: false, max: 20, label: 'Phone' }),
        role: 'CITIZEN',
      });
      metric('UsersRegistered');
      return created(session(user));
    },
  },
  {
    method: 'POST', path: '/auth/login', public: true,
    fn: async (req) => {
      const email = str(req.body, 'email', { max: 120, label: 'Email' });
      const password = str(req.body, 'password', { max: 128, label: 'Password' });
      const user = await findByEmail(email);
      if (!user || !verifyPassword(password, user.passwordHash)) {
        log.warn('auth.login_failed', { email });
        metric('LoginFailures');
        throw unauthorized('Wrong email or password');
      }
      if (!user.active) throw forbidden('This account is deactivated. Contact the administrator.');
      return session(user);
    },
  },
  {
    method: 'GET', path: '/me',
    fn: async (req) => {
      const user = await getUser(req.user.id);
      if (!user) throw notFound('User');
      if (!user.active) throw forbidden('This account is deactivated');
      return { user: publicUser(user) };
    },
  },
  {
    method: 'GET', path: '/me/notifications',
    fn: async (req) => ({ items: await listNotifications(req.user.id) }),
  },
];

export const handler = createApiHandler(routes);
