import { Fragment, createContext, useCallback, useContext, useMemo, useState } from 'react';
import { getLang, setLangValue } from './index.js';
import { cn } from '../lib/cn.js';

const LangContext = createContext({ lang: 'fr', setLang: () => {} });

/** Holds the language; changing it remounts the screens below (server cache and session are kept above). */
export function LangProvider({ children }) {
  const [lang, setState] = useState(getLang);
  const setLang = useCallback((l) => { setLangValue(l); setState(l); }, []);
  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <LangContext.Provider value={value}><Fragment key={lang}>{children}</Fragment></LangContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components -- hook shared with the switch
export const useLang = () => useContext(LangContext);

/** FR | EN pill switch. */
export function LangSwitch({ className }) {
  const { lang, setLang } = useLang();
  return (
    <div role="radiogroup" aria-label={lang === 'en' ? 'Language' : 'Langue'} className={cn('inline-flex rounded-full border border-line bg-white/80 p-0.5 text-xs font-semibold', className)}>
      {['fr', 'en'].map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={lang === l}
          lang={l}
          aria-label={l === 'fr' ? 'Français' : 'English'}
          onClick={() => setLang(l)}
          className={cn('rounded-full px-2.5 py-1 uppercase transition-[background,color] duration-150', lang === l ? 'bg-[linear-gradient(180deg,#6d5ff8,#5242ef)] text-white shadow-[0_6px_14px_-6px_rgb(82_66_239/0.8)]' : 'text-fg-subtle hover:text-fg')}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
