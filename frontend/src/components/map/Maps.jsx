// The app's maps, all on MapLibre 3D with OpenFreeMap (see ../Map3D.jsx). Lazy-loaded via ./index.jsx.
// Incident markers take their colour from the severity level (src/data/incidentLevels.js).
import { useEffect, useState } from 'react';
import { STATUS } from '../../lib/constants.js';
import { severityColor } from '../../data/incidentLevels.js';
import { Map3D, Marker3D } from '../Map3D.jsx';
import { tr } from '../../i18n/index.js';

const MINE = 'var(--color-accent)'; // the citizen's own pin
const frameClass = 'rounded-[20px] border border-white/80 shadow-[var(--shadow-glass)]';
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Click the map or drag the pin to choose where the problem is. */
export function LocationPicker({ value, onChange, className = 'h-80' }) {
  return (
    <Map3D
      className={`${frameClass} ${className}`}
      zoom={value ? 16.5 : 12}
      center={value ? [value.lng, value.lat] : undefined}
      fit={value ? [value] : undefined}
      fitMaxZoom={16.5}
      onClick={onChange}
      label={tr('Carte : cliquez pour placer le problème')}
    >
      {value ? <Marker3D lng={value.lng} lat={value.lat} color={MINE} draggable onDragEnd={onChange} title={tr('Position du problème (déplaçable)')} /> : null}
    </Map3D>
  );
}

/** All incidents as markers coloured by severity (success / warning / danger). */
export function IncidentsMap({ incidents, onSelect, selectedId, className = 'h-96' }) {
  const points = incidents.filter((i) => Number.isFinite(i.lat));
  return (
    <Map3D className={`${frameClass} ${className}`} fit={points} fitMaxZoom={14.5} pitch={45} label={tr('Carte des incidents')}>
      {points.map((i) => (
        <Marker3D
          key={i.id}
          lng={i.lng}
          lat={i.lat}
          color={severityColor(i.severity)}
          size={i.id === selectedId ? 26 : 18}
          zIndex={i.id === selectedId ? 5 : i.priorityLevel === 'HIGH' ? 2 : 1}
          onClick={onSelect ? () => onSelect(i) : undefined}
          title={`${i.categoryLabel} · ${STATUS[i.status]?.label} · ${tr('{n} signalement(s)', { n: i.reportCount })}`}
        />
      ))}
    </Map3D>
  );
}

/** Small map for a detail view: the incident and every report around it. */
export function MiniMap({ main, others = [], className = 'h-56' }) {
  return (
    <Map3D
      className={`${frameClass} ${className}`}
      center={[main.lng, main.lat]}
      zoom={16.5}
      scrollZoom={false}
      controls={false}
      fit={others.length ? [main, ...others] : undefined}
      fitMaxZoom={17}
      label={tr("Carte de l'incident")}
    >
      {others.map((p, n) => (
        <Marker3D key={n} lng={p.lng} lat={p.lat} color="var(--color-st-reviewed)" size={12} title={tr('Signalement')} />
      ))}
      <Marker3D lng={main.lng} lat={main.lat} color={severityColor(main.severity)} zIndex={3} title={tr('Incident')} />
    </Map3D>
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
      setAnim({ lat: mine.lat + (target.lat - mine.lat) * e, lng: mine.lng + (target.lng - mine.lng) * e });
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [merging, reduce, mine.lat, mine.lng, target.lat, target.lng]);

  const pos = !merging ? mine : reduce ? target : anim || mine;

  return (
    <Map3D
      className={`${frameClass} ${className}`}
      center={[(mine.lng + target.lng) / 2, (mine.lat + target.lat) / 2]}
      zoom={17}
      interactive={false}
      fit={[mine, target]}
      fitMaxZoom={18}
      fitPadding={60}
      label={tr("Votre signalement et l'incident déjà connu")}
    >
      <Marker3D lng={target.lng} lat={target.lat} color={severityColor(target.priorityLevel)} zIndex={1} title={tr('Incident déjà signalé')} />
      <Marker3D lng={pos.lng} lat={pos.lat} color={MINE} zIndex={2} title={tr('Votre signalement')} />
    </Map3D>
  );
}
