// 3D map for the app's incident maps: MapLibre GL JS + OpenFreeMap "liberty" (OpenStreetMap data, no API key).
// <Map3D> hosts the map, <Marker3D> adds a maplibregl.Marker (with a Popup) to it.
// Lazy-loaded through ./map/index.jsx, so pages without a map never download MapLibre.
// (The admin heat map keeps its own engine in ./map/CityMap.jsx: deck.gl needs it.)
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibregl from 'maplibre-gl';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { cn } from '../lib/cn.js';
import { TUNIS_CENTER, webglSupported } from './map/context.js';
import { tr } from '../i18n/index.js';

const MapContext = createContext(null);
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function boundsOf(points) {
  const b = new maplibregl.LngLatBounds();
  points.forEach((p) => b.extend([p.lng, p.lat]));
  return b;
}

/** <Map3D> - interactive 3D map. center: [lng, lat]. fit: [{lat,lng}] to frame (flies there). */
export function Map3D({
  center = TUNIS_CENTER, zoom = 12, pitch = 60, bearing = -20,
  interactive = true, scrollZoom = true, controls = interactive,
  fit, fitMaxZoom = 15.5, fitPadding = 48, onClick, label = tr('Carte 3D du Grand Tunis'), className, children,
}) {
  const hostRef = useRef(null);
  const [map, setMap] = useState(null);
  const supported = webglSupported();
  const onClickRef = useRef(onClick);
  useEffect(() => { onClickRef.current = onClick; });

  // Create the map once; the camera props are initial values only, later moves use `fit`.
  useEffect(() => {
    if (!supported) return undefined;
    const instance = new maplibregl.Map({
      container: hostRef.current,
      style: 'https://tiles.openfreemap.org/styles/liberty',
      center, zoom, pitch, bearing, interactive, maxPitch: 70,
      attributionControl: { compact: false }, // OpenStreetMap / OpenMapTiles credit stays visible
    });
    if (!scrollZoom) instance.scrollZoom.disable();
    if (controls) instance.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    instance.on('error', () => {}); // tile errors are expected offline; the map keeps working
    instance.on('click', (e) => !e.originalEvent.target.closest('.maplibregl-marker') && onClickRef.current?.({ lat: +e.lngLat.lat.toFixed(6), lng: +e.lngLat.lng.toFixed(6) }));
    instance.on('load', () => setMap(instance));
    return () => { setMap(null); instance.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial values only
  }, []);

  const fitKey = fit?.map((p) => `${p.lat},${p.lng}`).join('|');
  useEffect(() => {
    if (!map || !fit?.length) return;
    const animate = !reduceMotion();
    if (fit.length === 1) map.easeTo({ center: [fit[0].lng, fit[0].lat], zoom: Math.max(map.getZoom(), fitMaxZoom), animate, duration: 700 });
    else map.fitBounds(boundsOf(fit), { padding: fitPadding, maxZoom: fitMaxZoom, animate, duration: 700, pitch: map.getPitch(), bearing: map.getBearing() });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fitKey captures the points
  }, [map, fitKey, fitMaxZoom, fitPadding]);

  return (
    <div className={cn('city-map relative overflow-hidden bg-[#eef0f9]', className)}>
      {/* Inline position: maplibre-gl.css sets .maplibregl-map { position: relative }, unlayered, which beats Tailwind utilities */}
      <div ref={hostRef} style={{ position: 'absolute', inset: 0 }} role="region" aria-label={label} />
      {!supported ? (
        <div className="city-grid absolute inset-0 grid place-items-center p-4 text-center text-sm text-fg-subtle">
          {tr('Votre navigateur ne peut pas afficher la carte 3D (WebGL désactivé).')}
        </div>
      ) : null}
      <MapContext.Provider value={map}>{map ? children : null}</MapContext.Provider>
    </div>
  );
}

/**
 * Round marker coloured by `color` (any CSS colour, e.g. var(--color-danger)). Clicking it opens a Popup with
 * `title` and calls `onClick`. `draggable` + `onDragEnd` let the citizen move their own pin.
 */
export function Marker3D({ lng, lat, color = 'var(--color-accent)', size = 18, title, zIndex, onClick, draggable = false, onDragEnd }) {
  const map = useContext(MapContext);
  const ref = useRef(null);
  const handlers = useRef({ onClick, onDragEnd });
  useEffect(() => { handlers.current = { onClick, onDragEnd }; });

  useEffect(() => {
    if (!map) return undefined;
    const el = document.createElement('div');
    el.style.cssText = `width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2px solid #fff;box-shadow:0 2px 8px rgb(0 0 0 / .35);cursor:pointer;${zIndex === undefined ? '' : `z-index:${zIndex};`}`;
    el.setAttribute('role', 'button');
    el.tabIndex = 0;
    if (title) el.setAttribute('aria-label', title);
    el.addEventListener('click', (e) => handlers.current.onClick?.(e)); // the map's own click handler toggles the Popup
    const marker = new maplibregl.Marker({ element: el, draggable }).setLngLat([lng, lat]).addTo(map);
    if (title) marker.setPopup(new maplibregl.Popup({ offset: size / 2 + 4 }).setText(title)); // setText: never HTML
    marker.on('dragend', () => { const p = marker.getLngLat(); handlers.current.onDragEnd?.({ lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) }); });
    ref.current = marker;
    return () => { marker.remove(); ref.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- position is updated below without re-creating
  }, [map, color, size, title, zIndex, draggable]);

  useEffect(() => { ref.current?.setLngLat([lng, lat]); }, [lng, lat, map, color, size, title, zIndex, draggable]);
  return null;
}
