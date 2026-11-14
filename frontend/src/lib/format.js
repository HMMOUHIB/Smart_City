import { getLang, locale, tr } from '../i18n/index.js';

// Formatters follow the current language (created once per language).
const cache = {};
const fmt = () => {
  const l = getLang();
  if (!cache[l]) {
    cache[l] = {
      dtf: new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }),
      df: new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short' }),
      rtf: new Intl.RelativeTimeFormat(l, { numeric: 'auto' }),
    };
  }
  return cache[l];
};

export const dateTime = (iso) => (iso ? fmt().dtf.format(new Date(iso)) : '—');
export const shortDate = (iso) => (iso ? fmt().df.format(new Date(iso)) : '—');

export function timeAgo(iso) {
  if (!iso) return '';
  const s = (new Date(iso).getTime() - Date.now()) / 1000;
  const abs = Math.abs(s);
  if (abs < 60) return tr("à l'instant");
  if (abs < 3600) return fmt().rtf.format(Math.round(s / 60), 'minute');
  if (abs < 86400) return fmt().rtf.format(Math.round(s / 3600), 'hour');
  return fmt().rtf.format(Math.round(s / 86400), 'day');
}

export const hours = (h) => {
  if (h === null || h === undefined) return '—';
  if (h < 1) return `${Math.round(h * 60)} min`;
  if (h < 48) return `${Math.round(h * 10) / 10} h`;
  return `${Math.round(h / 24)} ${tr('j')}`;
};

export const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;
export const meters = (m) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);
