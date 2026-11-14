import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthProvider.jsx';
import { describeError } from '../lib/errors.js';
import { Button } from '../components/ui/button.jsx';
import { Field, Input } from '../components/ui/form.jsx';
import { InlineError } from '../components/states.jsx';
import { AuthLayout } from './AuthLayout.jsx';
import { tr } from '../i18n/index.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const rules = {
  name: (v) => (v.trim().length < 2 ? tr('Indiquez votre nom (2 caractères minimum).') : null),
  email: (v) => (!EMAIL.test(v.trim()) ? tr('Adresse e-mail invalide.') : null),
  password: (v) => (v.length < 8 ? tr('8 caractères minimum.') : null),
};

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' });
  const [touched, setTouched] = useState({});
  const [serverError, setServerError] = useState(null);
  const [busy, setBusy] = useState(false);

  const errors = Object.fromEntries(Object.entries(rules).map(([k, fn]) => [k, fn(form[k])]));
  const serverField = describeError(serverError)?.field;
  const show = (k) => (touched[k] && errors[k]) || (serverField === k ? describeError(serverError).message : null);
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); if (serverField === k) setServerError(null); };
  const blur = (k) => () => setTouched((t) => ({ ...t, [k]: true }));

  const submit = async (e) => {
    e.preventDefault();
    setTouched({ name: true, email: true, password: true });
    if (Object.values(errors).some(Boolean) || busy) return;
    setBusy(true);
    setServerError(null);
    try {
      await register({ name: form.name.trim(), email: form.email.trim(), password: form.password, phone: form.phone.trim() || undefined });
      navigate('/signaler', { replace: true });
    } catch (err) {
      setServerError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={tr('Créer un compte citoyen')} subtitle={tr('Pour signaler un problème et être prévenu à chaque étape de son traitement.')}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Field label={tr('Nom complet')} error={show('name')}><Input autoComplete="name" value={form.name} onChange={set('name')} onBlur={blur('name')} /></Field>
        <Field label={tr('E-mail')} error={show('email')}><Input type="email" autoComplete="email" value={form.email} onChange={set('email')} onBlur={blur('email')} /></Field>
        <Field label={tr('Téléphone')} optional hint={tr('Format : +216 XX XXX XXX')}><Input type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} /></Field>
        <Field label={tr('Mot de passe')} error={show('password')} hint={tr('8 caractères minimum')}><Input type="password" autoComplete="new-password" value={form.password} onChange={set('password')} onBlur={blur('password')} /></Field>
        {serverError && !serverField ? <InlineError error={serverError} /> : null}
        <Button type="submit" size="lg" loading={busy}>{tr('Créer mon compte')}</Button>
      </form>
      <p className="mt-5 text-sm text-fg-muted">{tr('Déjà inscrit ?')} <Link className="font-medium text-accent hover:underline" to="/login">{tr('Se connecter')}</Link></p>
    </AuthLayout>
  );
}
