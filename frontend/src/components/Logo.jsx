import { useId } from 'react';
import { Link } from 'react-router-dom';
import { tr } from '../i18n/index.js';

/** Brand mark: a pin standing on an isometric tile. `markOnly` for the rail and small bars. */
export function Logo({ compact = false, markOnly = false }) {
  // Unique gradient id: a hidden copy of the logo (display: none) must not own the only definition.
  const gid = `logo-${useId().replace(/:/g, '')}`;
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-full" aria-label={tr('Smart City, accueil')}>
      <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true" className="shrink-0">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7a6dfa" /><stop offset="1" stopColor="#4a3ae0" /></linearGradient>
        </defs>
        <rect width="40" height="40" rx="14" fill={`url(#${gid})`} />
        <path d="M8 26.5 20 20.5l12 6-12 6z" fill="#fff" fillOpacity="0.28" />
        <path d="M20 8.5a6.2 6.2 0 0 0-6.2 6.2c0 4.6 6.2 12 6.2 12s6.2-7.4 6.2-12A6.2 6.2 0 0 0 20 8.5z" fill="#fff" />
        <circle cx="20" cy="14.7" r="2.3" fill="#5b4cf5" />
      </svg>
      {!markOnly ? (
        <span className="leading-tight">
          <span className="block font-display text-[16px] font-bold tracking-tight text-fg">Smart City</span>
          {!compact ? <span className="block text-[11px] text-fg-subtle">{tr('Grand Tunis · incidents urbains')}</span> : null}
        </span>
      ) : null}
    </Link>
  );
}
