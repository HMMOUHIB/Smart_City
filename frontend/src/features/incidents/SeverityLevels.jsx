// The three levels of one incident type, each with its rule of thumb and example photos.
import { useState } from 'react';
import { Check } from 'lucide-react';
import { LEVEL_KEYS, LEVEL_META, levelsOf } from '../../data/incidentLevels.js';
import { SEVERITY } from '../../lib/constants.js';
import { cn } from '../../lib/cn.js';
import { tr } from '../../i18n/index.js';
import { ExampleGallery } from './ExampleGallery.jsx';
import { ImageModal } from './ImageModal.jsx';

/** value / onChange use the API severity (LOW | MEDIUM | HIGH). */
export function SeverityLevels({ code, typeLabel, value, onChange }) {
  const [image, setImage] = useState(null);
  const levels = levelsOf(code);
  return (
    <div className="flex flex-col gap-3">
      {LEVEL_KEYS.map((key) => {
        const { severity, color } = LEVEL_META[key];
        const label = SEVERITY[severity].label;
        const on = value === severity;
        return (
          <div key={key} className={cn('rounded-lg border p-3 transition-[border-color,background,box-shadow] duration-150', on ? 'border-accent bg-accent-soft shadow-glow' : 'border-line bg-panel')}>
            <button type="button" aria-pressed={on} onClick={() => onChange(severity)} className="flex w-full items-start gap-3 rounded-md text-left">
              <span className="mt-1.5 size-3 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{label}</span>
                <span className="block text-sm text-fg-muted">{tr(levels[key].description)}</span>
              </span>
              {on ? <Check className="size-4 shrink-0 text-accent" aria-hidden="true" /> : null}
            </button>
            {levels[key].images.length ? <ExampleGallery images={levels[key].images} color={color} typeLabel={typeLabel} levelLabel={label} onOpen={setImage} /> : null}
          </div>
        );
      })}
      <ImageModal image={image} onClose={() => setImage(null)} />
    </div>
  );
}
