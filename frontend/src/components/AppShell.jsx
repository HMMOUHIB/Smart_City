import { Suspense, useEffect, useReducer, useState } from 'react';
import { NavLink, useLocation, useNavigate, useOutlet } from 'react-router-dom';
import { AnimatePresence, m as motion, useReducedMotion } from 'motion/react';
import { Search } from 'lucide-react';
import { IconAnnounce, IconBadges, IconBoard, IconCases, IconExit, IconRadar, IconReport, IconSigns } from './icons.jsx';
import { useAuth } from '../features/auth/AuthProvider.jsx';
import { useIncidents, useNotifications } from '../features/incidents/queries.js';
import { IS_MOCK } from '../lib/api.js';
import { ROLE, STATUS } from '../lib/constants.js';
import { cn } from '../lib/cn.js';
import { storage } from '../lib/storage.js';
import { DURATION, EASE_IN, EASE_OUT } from '../lib/motion.js';
import { Button } from './ui/button.jsx';
import { Kbd, Tooltip } from './ui/misc.jsx';
import { CommandDialog, CommandGroup, CommandItem } from './ui/command.jsx';
import { CategoryIcon, IncidentId } from './badges.jsx';
import { Logo } from './Logo.jsx';
import { locale, tr } from '../i18n/index.js';
import { LangSwitch } from '../i18n/LangProvider.jsx';

const NAV = {
  CITIZEN: [
    { to: '/signaler', fr: 'Signaler', icon: IconReport },
    { to: '/mes-incidents', fr: 'Mes incidents', icon: IconCases },
    { to: '/notifications', fr: 'Notifications', icon: IconAnnounce, badge: true },
  ],
  OPERATOR: [
    { to: '/operations', fr: 'Opérations', icon: IconBoard },
  ],
  ADMIN: [
    { to: '/admin', fr: 'Tableau de bord', icon: IconRadar, end: true },
    { to: '/operations', fr: 'Opérations', icon: IconBoard },
    { to: '/admin/utilisateurs', fr: 'Utilisateurs', icon: IconBadges },
    { to: '/admin/categories', fr: 'Catégories', icon: IconSigns },
  ],
};

function useUnread(user) {
  const { data } = useNotifications({ enabled: user?.role === 'CITIZEN' });
  const [, rerender] = useReducer((x) => x + 1, 0);
  useEffect(() => {
    window.addEventListener('sc:notifications-seen', rerender);
    return () => window.removeEventListener('sc:notifications-seen', rerender);
  }, []);
  const seen = storage.get(`sc_seen_${user?.id}`, 0);
  return (data || []).filter((n) => new Date(n.createdAt).getTime() > seen).length;
}

/** Page transition: fade + small rise in, faster fade out. Fade only with reduced motion. */
function AnimatedOutlet() {
  const location = useLocation();
  const outlet = useOutlet();
  const reduce = useReducedMotion();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={location.pathname}
        initial={{ opacity: 0, y: reduce ? 0 : 8 }}
        animate={{ opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASE_OUT } }}
        exit={{ opacity: 0, transition: { duration: DURATION.fast * 0.75, ease: EASE_IN } }}
      >
        <Suspense fallback={null}>{outlet}</Suspense>
      </motion.div>
    </AnimatePresence>
  );
}

function QuickSearch({ open, onOpenChange }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const staff = user.role !== 'CITIZEN';
  const { data: incidents = [] } = useIncidents({}, { enabled: staff && open });
  const go = (to) => { onOpenChange(false); navigate(to); };
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} placeholder={tr('Chercher un incident, une zone, une page…')}>
      <CommandGroup heading={tr('Pages')}>
        {NAV[user.role].map((n) => (
          <CommandItem key={n.to} value={`page ${tr(n.fr)}`} onSelect={() => go(n.to)}><n.icon className="size-4" aria-hidden="true" />{tr(n.fr)}</CommandItem>
        ))}
      </CommandGroup>
      {staff ? (
        <CommandGroup heading={tr('Incidents')}>
          {incidents.slice(0, 60).map((i) => (
            <CommandItem key={i.id} value={`${i.id} ${i.categoryLabel} ${i.zone} ${i.description}`} onSelect={() => go(`/operations?incident=${i.id}`)}>
              <CategoryIcon code={i.categoryCode} className="size-4" />
              <span className="flex-1 truncate">{i.categoryLabel} · {i.zone}</span>
              <span className="text-xs text-fg-subtle">{STATUS[i.status]?.label}</span>
              <IncidentId>{i.id}</IncidentId>
            </CommandItem>
          ))}
        </CommandGroup>
      ) : null}
    </CommandDialog>
  );
}

export default function AppShell() {
  const { user, logout } = useAuth();
  const unread = useUnread(user);
  const [searchOpen, setSearchOpen] = useState(false);
  const items = NAV[user.role].map((n) => ({ ...n, label: tr(n.fr) }));

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearchOpen((o) => !o); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const first = user.name.split(' ')[0];
  const today = new Date().toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });

  // Desktop rail: round icon tiles with a short label under each (super-app style).
  const railLink = (item) => (
    <NavLink key={item.to} to={item.to} end={item.end} className="rail-item relative">
      <span className="rail-item__icon"><item.icon className="size-5" aria-hidden="true" /></span>
      <span className="max-w-full px-1 text-center text-[10.5px] font-semibold leading-tight">{item.label}</span>
      {item.badge && unread > 0 ? (
        <span className="absolute right-2 top-1.5 grid min-w-5 place-items-center rounded-full bg-prio-high px-1 text-[10px] font-bold text-white ring-2 ring-white" aria-label={tr('{n} non lues', { n: unread })}>{unread}</span>
      ) : null}
    </NavLink>
  );

  // Mobile: floating pill at the bottom.
  const mobileLink = (item) => (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.end}
      className={({ isActive }) => cn('relative flex flex-1 flex-col items-center gap-1 rounded-full px-1 py-2 text-[11px] font-semibold transition-colors duration-150', isActive ? 'text-accent' : 'text-fg-subtle')}
    >
      {({ isActive }) => (
        <>
          <span className={cn('grid size-8 place-items-center rounded-full transition-[background,box-shadow] duration-150', isActive && 'bg-[linear-gradient(180deg,#6d5ff8,#5242ef)] text-white shadow-[0_8px_16px_-6px_rgb(82_66_239/0.8)]')}>
            <item.icon className="size-[18px]" aria-hidden="true" />
          </span>
          <span className="truncate">{item.label}</span>
          {item.badge && unread > 0 ? (
            <span className="absolute right-[calc(50%-22px)] top-0.5 grid min-w-5 place-items-center rounded-full bg-prio-high px-1 text-[10px] font-bold text-white ring-2 ring-white" aria-label={tr('{n} non lues', { n: unread })}>{unread}</span>
          ) : null}
        </>
      )}
    </NavLink>
  );

  return (
    <div className="relative min-h-dvh lg:grid lg:grid-cols-[104px_minmax(0,1fr)]">
      {/* Soft survey grid behind every page (no map download until a page needs one) */}
      <div className="app-canvas pointer-events-none fixed inset-0 -z-10" aria-hidden="true" />
      <a href="#main" className="sr-only z-50 rounded-md bg-accent px-3 py-2 text-accent-fg focus:not-sr-only focus:fixed focus:left-3 focus:top-3">{tr('Aller au contenu')}</a>

      {/* desktop rail */}
      <aside className="sticky top-0 hidden h-dvh p-3 lg:block">
        <div className="glass flex h-full flex-col items-center gap-2 rounded-[32px] px-2 py-4">
          <Logo markOnly />
          <nav aria-label={tr('Navigation principale')} className="mt-5 flex flex-col items-center gap-1.5">{items.map(railLink)}</nav>
          <div className="mt-auto flex flex-col items-center gap-2">
            <Tooltip content={tr('Recherche rapide (Ctrl K)')} side="right"><Button variant="frost" size="icon" className="rounded-full" onClick={() => setSearchOpen(true)} aria-label={tr('Rechercher')}><Search /></Button></Tooltip>
            <Tooltip content={tr('Se déconnecter')} side="right"><Button variant="frost" size="icon" className="rounded-full" onClick={logout} aria-label={tr('Se déconnecter')}><IconExit /></Button></Tooltip>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        {/* top bar */}
        <header className="sticky top-0 z-30 px-3 pt-3 sm:px-5 lg:px-6">
          <div className="glass flex items-center gap-3 rounded-full py-2 pl-3 pr-2 sm:pl-5">
            <div className="lg:hidden"><Logo markOnly /></div>
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-[15px] font-semibold leading-tight sm:text-base">{tr('Bonjour, {name}', { name: first })}</p>
              <p className="hidden truncate text-xs capitalize text-fg-subtle sm:block">{today}</p>
            </div>
            {IS_MOCK ? (
              <p className="hidden items-center gap-2 rounded-full bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent xl:flex"><span className="live-dot" style={{ '--c': 'var(--color-accent)' }} aria-hidden="true" />{tr('Mode démo : données fictives, aucune connexion à AWS.')}</p>
            ) : (
              <p className="hidden items-center gap-2 rounded-full bg-white/80 px-3 py-1.5 text-xs font-medium text-fg-muted xl:flex"><span className="live-dot" aria-hidden="true" />{tr('Grand Tunis · en direct')}</p>
            )}
            <LangSwitch />
            <button type="button" className="search-pill hidden h-10 w-64 items-center justify-between gap-2 px-4 text-sm text-fg-subtle hover:text-fg md:flex" onClick={() => setSearchOpen(true)}>
              <span className="flex items-center gap-2"><Search className="size-4" aria-hidden="true" /> {tr('Rechercher')}</span>
              <span className="flex gap-1"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span>
            </button>
            <Button variant="frost" size="icon" className="rounded-full md:hidden" onClick={() => setSearchOpen(true)} aria-label={tr('Rechercher')}><Search /></Button>
            <div className="flex items-center gap-2.5 rounded-full bg-white/80 py-1 pl-1 pr-1 sm:pr-3">
              <div className="grid size-9 place-items-center rounded-full bg-[linear-gradient(135deg,#8a7bff,#4f8ff0)] font-display text-sm font-semibold text-white" aria-hidden="true">{user.name.slice(0, 1)}</div>
              <div className="hidden min-w-0 sm:block">
                <p className="truncate text-sm font-semibold leading-tight">{user.name}</p>
                <p className="text-[11px] leading-tight text-fg-subtle">{ROLE[user.role]}</p>
              </div>
            </div>
            <Button variant="frost" size="icon" className="rounded-full lg:hidden" onClick={logout} aria-label={tr('Se déconnecter')}><IconExit /></Button>
          </div>
          {IS_MOCK ? (
            <p className="mx-auto mt-2 w-fit rounded-full bg-accent-soft px-3 py-1 text-center text-[11px] font-medium text-accent xl:hidden">{tr('Mode démo : données fictives, aucune connexion à AWS.')}</p>
          ) : null}
        </header>
        <main id="main" className="mx-auto w-full max-w-[1440px] px-3 pb-32 pt-6 sm:px-5 lg:px-6 lg:pb-12">
          <AnimatedOutlet />
        </main>
      </div>

      {/* mobile bottom navigation */}
      <nav aria-label={tr('Navigation principale')} className="glass fixed inset-x-3 bottom-[max(env(safe-area-inset-bottom),0.75rem)] z-30 flex rounded-full px-2 py-1 lg:hidden">
        {items.map(mobileLink)}
      </nav>

      <QuickSearch open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
