import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { homeFor, useAuth } from '../features/auth/AuthProvider.jsx';
import { Button } from '../components/ui/button.jsx';
import { Field, Input } from '../components/ui/form.jsx';
import { InlineError } from '../components/states.jsx';
import { AuthLayout } from './AuthLayout.jsx';
import { tr } from '../i18n/index.js';

const DEMO = [ // labels translated at render
  { label: 'Citoyen', email: 'citoyen1@smartcity.tn', password: 'Citoyen@2026' },
  { label: 'Opérateur', email: 'alouiamine@smartcity.tn', password: 'Operateur@2026' },
  { label: 'Admin', email: 'hamzaouimouhib@smartcity.tn', password: 'Admin@2026' },
];

// Only follow internal paths after login (no open redirect).
const safeNext = (next) => (next && next.startsWith('/') && !next.startsWith('//') ? next : null);

// Honour ?next only if this role may open it (else a citizen signing in after an admin page lands on 403).
const target = (next, role) => (next && (next.startsWith('/incidents/') || next.startsWith(homeFor(role))) ? next : homeFor(role));

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={target(next, user.role)} replace />;

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const s = await login(form.email.trim(), form.password);
      navigate(target(next, s.user.role), { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={tr('Connexion')} subtitle={next ? tr('Connectez-vous pour continuer là où vous étiez.') : tr('Citoyens, opérateurs et administrateurs.')}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label={tr('E-mail')}>
          <Input type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </Field>
        <Field label={tr('Mot de passe')}>
          <Input type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        {error ? <InlineError error={error} /> : null}
        <Button type="submit" size="lg" loading={busy} disabled={!form.email || !form.password}>{tr('Se connecter')}</Button>
      </form>
      <p className="mt-5 text-sm text-fg-muted">{tr('Pas encore de compte ?')} <Link className="font-medium text-accent hover:underline" to="/inscription">{tr('Créer un compte citoyen')}</Link></p>
      <div className="mt-6 border-t border-line pt-5">
        <p className="mb-2 text-xs font-medium uppercase tracking-wider text-fg-subtle">{tr('Comptes de démonstration')}</p>
        <div className="flex flex-wrap gap-2">
          {DEMO.map((d) => (
            <Button key={d.email} type="button" variant="secondary" size="sm" onClick={() => setForm({ email: d.email, password: d.password })}>{tr(d.label)}</Button>
          ))}
        </div>
      </div>
    </AuthLayout>
  );
}
