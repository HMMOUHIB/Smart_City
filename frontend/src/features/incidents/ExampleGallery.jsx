// Three example photos: a row on desktop, a horizontal scroll on mobile. Click one to enlarge it.
import { useState } from 'react';
import { tr } from '../../i18n/index.js';

function Photo({ src, alt, color, onOpen }) {
  const [failed, setFailed] = useState(false);
  // Missing file: tinted card in the level colour instead of a broken-image icon.
  if (failed) return <div role="img" aria-label={alt} className="aspect-[3/2] w-full rounded-md border border-line" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)` }} />;
  return (
    <button type="button" onClick={() => onOpen({ src, alt })} title={tr('Agrandir la photo')} className="block w-full overflow-hidden rounded-md border border-line transition-colors hover:border-line-strong">
      <span className="block aspect-[3/2] w-full">
        <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" />
      </span>
    </button>
  );
}

export function ExampleGallery({ images, typeLabel, levelLabel, color = 'var(--color-fg-subtle)', onOpen }) {
  return (
    <ul className="mt-3 flex snap-x gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:overflow-visible">
      {images.map((src, i) => {
        const alt = `${tr('Exemple')} ${typeLabel.toLowerCase()} – ${tr('niveau')} ${levelLabel.toLowerCase()} ${i + 1}`;
        return (
          <li key={src} className="w-40 shrink-0 snap-start sm:w-auto">
            <Photo src={src} alt={alt} color={color} onOpen={onOpen} />
          </li>
        );
      })}
    </ul>
  );
}
