import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, ImageOff, ZoomIn, ZoomOut } from 'lucide-react';
import { Dialog, DialogContent } from '../../components/ui/dialog.jsx';
import { Button } from '../../components/ui/button.jsx';
import { cn } from '../../lib/cn.js';
import { tr } from '../../i18n/index.js';

/** Thumbnails + a lightbox: click to zoom (x2.5 where you click), arrows to browse, Escape to close. */
export function PhotoGallery({ photos = [], label = tr('Photo'), large = false }) {
  const [index, setIndex] = useState(null);
  const [zoom, setZoom] = useState(null);
  const visible = photos.filter((p) => p.url);
  const open = index !== null;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'ArrowRight') { setZoom(null); setIndex((i) => (i + 1) % visible.length); }
      if (e.key === 'ArrowLeft') { setZoom(null); setIndex((i) => (i - 1 + visible.length) % visible.length); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, visible.length]);

  if (!photos.length) return null;
  const pending = photos.filter((p) => !p.url);

  return (
    <div>
      <div className={cn('grid gap-2', large ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-3 sm:grid-cols-4')}>
        {visible.map((p, i) => (
          <button key={p.key} type="button" onClick={() => setIndex(i)}
            className={cn('group relative overflow-hidden rounded-md border border-line focus-visible:ring-2 focus-visible:ring-accent', large && i === 0 && 'col-span-2 row-span-2')}>
            <img src={p.url} alt={tr('{label} {i} sur {n}', { label, i: i + 1, n: visible.length })} loading="lazy" className="aspect-[4/3] size-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]" />
            <span className="absolute inset-0 grid place-items-center bg-bg/40 opacity-0 transition-opacity duration-150 group-hover:opacity-100"><ZoomIn className="size-5" aria-hidden="true" /></span>
          </button>
        ))}
        {pending.map((p) => (
          <div key={p.key} className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line-strong p-2 text-center text-xs text-fg-subtle">
            {p.status === 'PENDING' ? <><Clock className="size-4" aria-hidden="true" />{tr('Vérification…')}</> : <><ImageOff className="size-4" aria-hidden="true" />{p.status === 'REJECTED' ? tr('Photo refusée') : tr('Indisponible')}</>}
          </div>
        ))}
      </div>

      <Dialog open={open} onOpenChange={(o) => { if (!o) { setIndex(null); setZoom(null); } }}>
        {open ? (
          <DialogContent title={tr('{label} {i} sur {n}', { label, i: index + 1, n: visible.length })} className="max-w-5xl p-3 sm:p-4">
            <div className="relative overflow-hidden rounded-md bg-bg">
              <button type="button" className="block w-full cursor-zoom-in" aria-label={zoom ? tr('Dézoomer') : tr('Zoomer')}
                onClick={(e) => {
                  if (zoom) { setZoom(null); return; }
                  const r = e.currentTarget.getBoundingClientRect();
                  setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
                }}>
                <img src={visible[index].url} alt={`${label} ${index + 1}`}
                  className={cn('max-h-[75dvh] w-full object-contain transition-transform duration-300 ease-out', zoom && 'cursor-zoom-out')}
                  style={zoom ? { transform: 'scale(2.5)', transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined} />
              </button>
              {visible.length > 1 ? (
                <>
                  <Button variant="secondary" size="icon" className="absolute left-2 top-1/2 -translate-y-1/2" aria-label={tr('Photo précédente')} onClick={() => { setZoom(null); setIndex((index - 1 + visible.length) % visible.length); }}><ChevronLeft /></Button>
                  <Button variant="secondary" size="icon" className="absolute right-2 top-1/2 -translate-y-1/2" aria-label={tr('Photo suivante')} onClick={() => { setZoom(null); setIndex((index + 1) % visible.length); }}><ChevronRight /></Button>
                </>
              ) : null}
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-fg-subtle">{zoom ? <ZoomOut className="size-3.5" aria-hidden="true" /> : <ZoomIn className="size-3.5" aria-hidden="true" />} {zoom ? tr('Cliquez sur la photo pour dézoomer · flèches pour naviguer') : tr('Cliquez sur la photo pour zoomer · flèches pour naviguer')}</p>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
