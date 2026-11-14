// Tiny i18n: French is the source language (the strings in the code), English comes from en.js,
// keyed by the French text. tr('Bonjour, {name}', { name }) -> 'Hello, {name}' in English.
// The language lives in one module variable; LangProvider remounts the screens when it changes,
// so every tr() call (and every label getter in lib/constants.js) is evaluated again.
import { storage } from '../lib/storage.js';
import EN from './en.js';

export const LANGS = { fr: 'Français', en: 'English' };
let lang = storage.get('sc_lang', null) === 'en' ? 'en' : 'fr';
if (typeof document !== 'undefined') document.documentElement.lang = lang;

export const getLang = () => lang;
export const locale = () => (lang === 'en' ? 'en-GB' : 'fr-FR');

export function setLangValue(next) {
  lang = next === 'en' ? 'en' : 'fr';
  storage.set('sc_lang', lang);
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

export function tr(fr, vars) {
  let s = lang === 'en' ? (EN[fr] ?? fr) : fr;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] === undefined || vars[k] === null ? '' : String(vars[k])));
  return s;
}

/** Object whose properties are translated on read: L({ a: 'Signalé' }).a -> 'Reported' in English. */
export function translated(base, labels) {
  const o = { ...base };
  Object.entries(labels).forEach(([k, v]) => Object.defineProperty(o, k, { get: () => tr(v), enumerable: true }));
  return o;
}
