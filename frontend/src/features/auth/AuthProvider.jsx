import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, session } from '../../lib/api.js';
import { tr } from '../../i18n/index.js';

const AuthContext = createContext(null);

// eslint-disable-next-line react-refresh/only-export-components -- tiny helper shared by the routes
export const homeFor = (role) => ({ CITIZEN: '/mes-incidents', OPERATOR: '/operations', ADMIN: '/admin' }[role] || '/login');

export function AuthProvider({ children }) {
  const [current, setCurrent] = useState(session.get);
  const navigate = useNavigate();
  const location = useLocation();
  const qc = useQueryClient();
  const where = useRef(location);
  useEffect(() => { where.current = location; }, [location]);

  const apply = useCallback((value) => { session.set(value); setCurrent(value); qc.clear(); }, [qc]);
  const login = useCallback(async (email, password) => { const s = await api.post('/auth/login', { email, password }); apply(s); return s; }, [apply]);
  const register = useCallback(async (data) => { const s = await api.post('/auth/register', data); apply(s); return s; }, [apply]);
  const logout = useCallback(() => { apply(null); navigate('/'); }, [apply, navigate]);

  // 401 anywhere -> back to login, then back to the page the user was on.
  useEffect(() => {
    const onUnauthorized = () => {
      if (!session.get()) return;
      apply(null);
      const { pathname, search } = where.current;
      toast.error(tr('Session expirée'), { description: tr('Reconnectez-vous pour continuer.') });
      navigate(`/login?next=${encodeURIComponent(pathname + search)}`, { replace: true });
    };
    window.addEventListener('sc:unauthorized', onUnauthorized);
    return () => window.removeEventListener('sc:unauthorized', onUnauthorized);
  }, [apply, navigate]);

  const value = useMemo(() => ({ user: current?.user || null, login, register, logout }), [current, login, register, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- hook lives with its provider
export const useAuth = () => useContext(AuthContext);

/** Route guard. The UI hides what a role cannot do; the Lambda functions enforce it. */
export function RequireAuth({ roles, children }) {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/403" replace state={{ from: location.pathname }} />;
  return children;
}
