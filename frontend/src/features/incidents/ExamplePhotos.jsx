// Detail-page photos when the incident has no upload: big example photo (opens the lightbox), the
// others as thumbnails that swap it. Same grid as PhotoGallery. A missing file falls back to `fallback`.
import { useState } from 'react';
import { cn } from '../../lib/cn.js';
import { ImageModal } from './ImageModal.jsx';
import { PhotoGallery } from './PhotoGallery.jsx';
import { tr } from '../../i18n/index.js';

export function ExamplePhotos({ photos, alt, caption, fallback = [], large = false }) {
  const [main, setMain] = useState(photos[0]);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  if (failed) return <PhotoGallery photos={fallback} large={large} label={tr('Photo du signalement')} />;
  const others = photos.filter((p) => p !== main);
  const tile = 'relative overflow-hidden rounded-md border border-line focus-visible:ring-2 focus-visible:ring-accent';
  return (
    <div className={cn('grid gap-2', large ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-3 sm:grid-cols-4')}>
      <button type="button" onClick={() => setOpen(true)} title={tr('Agrandir la photo')} className={cn(tile, 'text-left', large && 'col-span-2 row-span-2')}>
        <img src={main} alt={alt} loading="lazy" onError={() => setFailed(true)} className="aspect-[4/3] size-full object-cover" />
        {caption ? <span className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/60 to-transparent px-3 pb-2 pt-8 text-sm text-white">{caption}</span> : null}
      </button>
      {others.map((p) => (
        <button key={p} type="button" onClick={() => setMain(p)} className={tile}>
          <img src={p} alt={alt} loading="lazy" className="aspect-[4/3] size-full object-cover" />
        </button>
      ))}
      <ImageModal image={open ? { src: main, alt } : null} onClose={() => setOpen(false)} />
    </div>
  );
}
