// Admin heat map: deck.gl hexagons over the 3D "Porcelaine" basemap (MapLibre + MapboxOverlay, own canvas kept in sync).
// Sequential encoding: one hue (violet), pale -> deep, and height = number of incidents.
import { useEffect, useMemo, useRef, useState } from 'react';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { ScatterplotLayer } from '@deck.gl/layers';
import { HexagonLayer } from '@deck.gl/aggregation-layers';
import { CityMap } from './CityMap.jsx';
import { tr } from '../../i18n/index.js';

const RAMP = [[214, 210, 255], [178, 168, 255], [140, 124, 250], [109, 94, 248], [82, 66, 239], [56, 36, 196]];
const HIGH = [224, 62, 71];

export default function HexMap({ incidents, className = 'h-[460px]' }) {
  const [hover, setHover] = useState(null);
  const overlayRef = useRef(null);
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const data = useMemo(() => incidents.filter((i) => Number.isFinite(i.lat)), [incidents]);

  const layers = useMemo(() => [
    new HexagonLayer({
      id: 'hex',
      data,
      getPosition: (d) => [d.lng, d.lat],
      radius: 600,
      elevationScale: 5,
      extruded: true,
      coverage: 0.86,
      opacity: 0.9,
      colorRange: RAMP,
      upperPercentile: 100,
      pickable: true,
      transitions: reduce ? undefined : { elevationScale: { duration: 600 } },
      material: { ambient: 0.6, diffuse: 0.5, shininess: 20 },
    }),
    new ScatterplotLayer({
      id: 'high',
      data: data.filter((d) => d.priorityLevel === 'HIGH' && d.status !== 'CLOSED'),
      getPosition: (d) => [d.lng, d.lat, 30],
      getRadius: 70,
      radiusMinPixels: 3,
      getFillColor: HIGH,
      stroked: true,
      getLineColor: [255, 255, 255],
      lineWidthMinPixels: 1,
      pickable: true,
    }),
  ], [data, reduce]);

  useEffect(() => { overlayRef.current?.setProps({ layers }); }, [layers]);

  const onReady = (map) => {
    const overlay = new MapboxOverlay({ interleaved: false, layers, onHover: (info) => setHover(info.object ? info : null) });
    map.addControl(overlay);
    overlayRef.current = overlay;
  };

  return (
    <div className={`relative ${className}`} role="img" aria-label={tr('Carte de densité de {n} incidents par zone', { n: data.length })}>
      <CityMap className="absolute inset-0 rounded-lg border border-line" center={[10.2, 36.845]} zoom={10.9} pitch={45} bearing={-10} onReady={onReady} label={tr('Carte de densité des incidents')} />
      {hover ? (
        <div className="pointer-events-none absolute z-10 rounded-[12px] border border-line bg-panel-solid px-2.5 py-1.5 text-xs shadow-pop" style={{ left: hover.x + 12, top: hover.y + 12 }}>
          {hover.layer.id === 'hex'
            ? <><p className="font-semibold text-fg">{tr('{n} incident(s)', { n: hover.object.count ?? hover.object.points?.length })}</p><p className="text-fg-subtle">{tr('dans cet hexagone (~1 km)')}</p></>
            : <><p className="font-semibold text-fg">{hover.object.categoryLabel}</p><p className="text-fg-subtle">{tr('Priorité haute')} · {hover.object.zone}</p></>}
        </div>
      ) : null}
      <div className="glass pointer-events-none absolute bottom-3 left-3 rounded-[14px] px-3 py-2 text-[11px] text-fg-muted">
        <p className="mb-1 font-semibold text-fg">{tr("Densité d'incidents")}</p>
        <div className="flex items-center gap-1.5">
          <span>{tr('faible')}</span>
          <span className="h-2 w-24 rounded-full" style={{ background: `linear-gradient(90deg, ${RAMP.map((c) => `rgb(${c.join(',')})`).join(',')})` }} aria-hidden="true" />
          <span>{tr('forte')}</span>
        </div>
        <p className="mt-1 flex items-center gap-1.5"><span className="size-2 rounded-full bg-prio-high" aria-hidden="true" />{tr('priorité haute ouverte')}</p>
      </div>
    </div>
  );
}
