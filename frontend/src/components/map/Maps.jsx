// The app's maps, all on the same 3D "Porcelaine" basemap (see CityMap.jsx). Lazy-loaded via ./index.jsx.
import { useEffect, useState } from 'react';
import { PRIORITY, STATUS } from '../../lib/constants.js';
import { IconUnknown, IconReport } from '../icons.jsx';
import { CATEGORY_GLYPH } from '../categoryGlyphs.js';
import { CityMap, MapMarker } from './CityMap.jsx';
import { tr } from '../../i18n/index.js';

const prioColor = (level) => `var(${PRIORITY[level]?.token || '--color-fg-subtle'})`;
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A glowing dot that pulses when `pulse` (high priority). */
export function Beacon({ color, size = 12, pulse = false, ring = false }) {
  return (
    <span className={`beacon${pulse ? ' beacon--pulse' : ''}${ring ? ' beacon--ring' : ''}`} style={{ '--c': color, '--s': `${size}px` }} aria-hidden="true" />
  );
}

/** Street-sign pin: a plate with the category drawing, on a short post. */
export function SignPin({ category, color = 'var(--color-accent)', selected = false, lift = false }) {
  const Glyph = CATEGORY_GLYPH[category] || IconUnknown;
  return (
    <span className={`sign-pin${selected ? ' sign-pin--selected' : ''}${lift ? ' sign-pin--lift' : ''}`} style={{ '--c': color }} aria-hidden="true">
      <span className="sign-pin__plate"><Glyph size={16} strokeWidth={1.8} /></span>
      <span className="sign-pin__post" />
      <span className="sign-pin__foot" />
    </span>
  );
}

/** The citizen's own pin (draggable in the report wizard). */
function MyPin({ dragging }) {
  return (
    <span className={`sign-pin sign-pin--mine${dragging ? ' sign-pin--lift' : ''}`} style={{ '--c': 'var(--color-accent)' }} aria-hidden="true">
      <span className="sign-pin__plate"><IconReport size={17} strokeWidth={1.8} /></span>
      <span className="sign-pin__post" />
      <span className="sign-pin__foot" />
    </span>
  );
}

/** Click the map or drag the pin to choose where the problem is. */
export function LocationPicker({ value, onChange, className = 'h-80' }) {
  return (
    <CityMap
      className={`rounded-[20px] border border-white/80 shadow-[var(--shadow-glass)] ${className}`}
      zoom={value ? 16.5 : 12}
      pitch={value ? 55 : 35}
      center={value ? [value.lng, value.lat] : undefined}
      fit={value ? [value] : undefined}
      fitMaxZoom={16.5}
      onClick={onChange}
      label={tr('Carte : cliquez pour placer le problème')}
    >
      {value ? (
        <MapMarker lng={value.lng} lat={value.lat} anchor="bottom" draggable onDragEnd={onChange} title={tr('Position du problème (déplaçable)')}>
          <MyPin />
        </MapMarker>
      ) : null}
    </CityMap>
  );
}

const OPEN = (i) => !['RESOLVED', 'CLOSED', 'MERGED'].includes(i.status);

/** All incidents as street-sign pins (category drawing, priority colour); HIGH ones pulse. */
export function IncidentsMap({ incidents, onSelect, selectedId, className = 'h-96' }) {
  const points = incidents.filter((i) => Number.isFinite(i.lat));
  return (
    <CityMap className={`rounded-[20px] border border-white/80 shadow-[var(--shadow-glass)] ${className}`} fit={points} fitMaxZoom={14.5} pitch={45} label={tr('Carte des incidents')}>
      {points.map((i) => (
        <MapMarker
          key={i.id}
          lng={i.lng}
          lat={i.lat}
          anchor="bottom"
          zIndex={i.id === selectedId ? 5 : i.priorityLevel === 'HIGH' ? 2 : 1}
          onClick={onSelect ? () => onSelect(i) : undefined}
          title={`${i.categoryLabel} · ${STATUS[i.status]?.label} · ${tr('{n} signalement(s)', { n: i.reportCount })}`}
        >
          <SignPin category={i.categoryCode} color={prioColor(i.priorityLevel)} selected={i.id === selectedId} />
          {i.priorityLevel === 'HIGH' && OPEN(i) ? <Beacon color={prioColor('HIGH')} size={10} pulse /> : null}
        </MapMarker>
      ))}
    </CityMap>
  );
}

/** Small map for a detail view: the incident and every report around it. */
export function MiniMap({ main, others = [], className = 'h-56' }) {
  return (
    <CityMap
      className={`rounded-[20px] border border-white/80 shadow-[var(--shadow-glass)] ${className}`}
      center={[main.lng, main.lat]}
      zoom={16.5}
      pitch={55}
      scrollZoom={false}
      controls={false}
      fit={others.length ? [main, ...others] : undefined}
      fitMaxZoom={17}
      label={tr("Carte de l'incident")}
    >
      {others.map((p, n) => (
        <MapMarker key={n} lng={p.lng} lat={p.lat} title={tr('Signalement')}><Beacon color="var(--color-st-reviewed)" size={9} /></MapMarker>
      ))}
      <MapMarker lng={main.lng} lat={main.lat} anchor="bottom" title={tr('Incident')} zIndex={3}>
        <SignPin category={main.categoryCode} color={prioColor(main.priorityLevel)} selected />
      </MapMarker>
    </CityMap>
  );
}

/** The duplicate moment: the citizen's pin glides into the existing incident. */
export function MergeMap({ mine, target, merging, className = 'h-56' }) {
  const [anim, setAnim] = useState(null);
  const reduce = reduceMotion();

  useEffect(() => {
    if (!merging || reduce) return undefined;
    const start = performance.now();
    let raf;
    const step = (now) => {
      const t = Math.min(1, (now - start) / 750);
      const e = 1 - (1 - t) ** 3;
      setAnim({ lat: mine.lat + (target.lat - mine.lat) * e, lng: mine.lng + (target.lng - mine.lng) * e, o: 1 - e * 0.85 });
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [merging, reduce, mine.lat, mine.lng, target.lat, target.lng]);

  const pos = !merging ? { ...mine, o: 1 } : reduce ? { ...target, o: 0 } : anim || { ...mine, o: 1 };

  return (
    <CityMap
      className={`rounded-[20px] border border-white/80 shadow-[var(--shadow-glass)] ${className}`}
      center={[(mine.lng + target.lng) / 2, (mine.lat + target.lat) / 2]}
      zoom={17}
      pitch={50}
      interactive={false}
      fit={[mine, target]}
      fitMaxZoom={18}
      fitPadding={60}
      label={tr("Votre signalement et l'incident déjà connu")}
    >
      <MapMarker lng={target.lng} lat={target.lat} anchor="bottom" title={tr('Incident déjà signalé')} zIndex={1}>
        <SignPin category={target.categoryCode} color={prioColor(target.priorityLevel)} selected />
        <Beacon color={prioColor(target.priorityLevel)} size={12} pulse />
      </MapMarker>
      <MapMarker lng={pos.lng} lat={pos.lat} anchor="bottom" title={tr('Votre signalement')} zIndex={2}>
        <span style={{ opacity: pos.o, display: 'block' }}><MyPin dragging={merging} /></span>
      </MapMarker>
    </CityMap>
  );
}

/** Background map: slow orbit over the city with the open incidents as beacons. */
export function CityBackdrop({ hotspots = [], interactive = true, orbit = true, className = '', view = 'center' }) {
  const VIEWS = {
    center: { center: [10.1815, 36.8005], zoom: 14.6, pitch: 62, bearing: -28 },
    lake: { center: [10.235, 36.825], zoom: 12.6, pitch: 58, bearing: 24 },
    wide: { center: [10.19, 36.83], zoom: 11.6, pitch: 50, bearing: -12 },
  };
  return (
    <CityMap {...VIEWS[view]} interactive={interactive} scrollZoom={false} controls={false} orbit={orbit} quiet className={className} label={tr('Carte animée du Grand Tunis')}>
      {hotspots.map((h, n) => (
        <MapMarker key={n} lng={h.lng} lat={h.lat}>
          <Beacon color={prioColor(h.priorityLevel)} size={h.priorityLevel === 'HIGH' ? 11 : 8} pulse={h.priorityLevel === 'HIGH'} />
        </MapMarker>
      ))}
    </CityMap>
  );
}
