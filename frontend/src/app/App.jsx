import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LazyMotion, MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';
import { AuthProvider, RequireAuth, homeFor, useAuth } from '../features/auth/AuthProvider.jsx';
import { TooltipProvider } from '../components/ui/misc.jsx';
import { PageLoader } from '../components/PageLoader.jsx';
import { LangProvider } from '../i18n/LangProvider.jsx';


const preload = [() => import('../components/map/HexMap.jsx')];
const page = (load) => { preload.push(load); return lazy(load); };

const AppShell = page(() => import('../components/AppShell.jsx'));
const Landing = page(() => import('../pages/Landing.jsx'));
const Login = page(() => import('../pages/Login.jsx'));
const Register = page(() => import('../pages/Register.jsx'));
const NotFound = page(() => import('../pages/NotFound.jsx'));
const Forbidden = page(() => import('../pages/Forbidden.jsx'));
const ReportWizard = page(() => import('../pages/citizen/ReportWizard.jsx'));
const MyIncidents = page(() => import('../pages/citizen/MyIncidents.jsx'));
const Notifications = page(() => import('../pages/citizen/Notifications.jsx'));
const IncidentPage = page(() => import('../pages/IncidentPage.jsx'));
const Board = page(() => import('../pages/operator/Board.jsx'));
const Dashboard = page(() => import('../pages/admin/Dashboard.jsx'));
const Users = page(() => import('../pages/admin/Users.jsx'));
const Categories = page(() => import('../pages/admin/Categories.jsx'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      // Retry only what can succeed later (network, 5xx); never 4xx.
      retry: (count, error) => (error?.status === 0 || error?.status >= 500) && count < 2,
      refetchOnWindowFocus: true,
    },
  },
  queryCache: new QueryCache(),
  mutationCache: new MutationCache(),
});

function Home() {
  const { user } = useAuth();
  return <Navigate to={homeFor(user?.role)} replace />;
}

const loadMotion = () => import('../lib/motion-features.js').then((m) => m.default);

const CITIZEN = ['CITIZEN'];
const STAFF = ['OPERATOR', 'ADMIN'];
const ADMIN = ['ADMIN'];

export default function App() {
  useEffect(() => {
    const run = () => preload.forEach((load) => load().catch(() => {}));
    const id = window.requestIdleCallback ? window.requestIdleCallback(run) : setTimeout(run, 800);
    return () => (window.cancelIdleCallback ? window.cancelIdleCallback(id) : clearTimeout(id));
  }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <LazyMotion features={loadMotion} strict>
          <MotionConfig reducedMotion="user">
            <TooltipProvider delayDuration={250}>
              <LangProvider>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/" element={<Landing />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/inscription" element={<Register />} />
                  <Route element={<RequireAuth><AppShell /></RequireAuth>}>
                    <Route path="/app" element={<Home />} />
                    <Route path="/signaler" element={<RequireAuth roles={CITIZEN}><ReportWizard /></RequireAuth>} />
                    <Route path="/mes-incidents" element={<RequireAuth roles={CITIZEN}><MyIncidents /></RequireAuth>} />
                    <Route path="/notifications" element={<RequireAuth roles={CITIZEN}><Notifications /></RequireAuth>} />
                    <Route path="/incidents/:id" element={<IncidentPage />} />
                    <Route path="/operations" element={<RequireAuth roles={STAFF}><Board /></RequireAuth>} />
                    <Route path="/admin" element={<RequireAuth roles={ADMIN}><Dashboard /></RequireAuth>} />
                    <Route path="/admin/utilisateurs" element={<RequireAuth roles={ADMIN}><Users /></RequireAuth>} />
                    <Route path="/admin/categories" element={<RequireAuth roles={ADMIN}><Categories /></RequireAuth>} />
                    <Route path="/403" element={<Forbidden />} />
                  </Route>
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
              </LangProvider>
              <Toaster
                theme="light"
                position="top-right"
                closeButton
                toastOptions={{ classNames: { toast: '!bg-panel-solid !border-line !text-fg !shadow-pop !rounded-2xl', description: '!text-fg-muted' } }}
              />
            </TooltipProvider>
          </MotionConfig>
          </LazyMotion>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
