// MapLibre GL engine for every map of the app: one custom vector style ("Porcelaine": light 3D buildings,
// violet main roads), markers rendered by React through portals, and a graceful offline state.
// Lazy-loaded through ./index.jsx, so pages without a map never download MapLibre.
// AWS stores coordinates only; the basemap comes from OpenFreeMap (OpenStreetMap data), no API key.
import 'maplibre-gl/dist/maplibre-gl.css';
import maplibregl from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../lib/cn.js';
import style from './porcelaine.json';
import { MapContext, TUNIS_CENTER, applyMarkerAttrs, useCityMap, webglSupported } from './context.js';
import { tr } from '../../i18n/index.js';


const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function boundsOf(points) {
  const b = new maplibregl.LngLatBounds();
  points.forEach((p) => b.extend([p.lng, p.lat]));
  return b;
}

/**
 * <CityMap> - interactive 3D map of Grand Tunis.
 * fit: [{lat,lng}] to frame; orbit: slow camera rotation (paused while the user drags, off with reduced motion).
 */
export function CityMap({
  center = TUNIS_CENTER, zoom = 12, pitch = 50, bearing = -18,
  interactive = true, scrollZoom = true, controls = interactive, orbit = false,
  fit, fitMaxZoom = 15.5, fitPadding = 48,
  onClick, onReady, label = tr('Carte du Grand Tunis'), quiet = false, className, children,
}) {
  const containerRef = useRef(null);
  const [map, setMap] = useState(null);
  const [status, setStatus] = useState(() => (webglSupported() ? 'loading' : 'unsupported')); // loading | ready | offline | unsupported
  const onClickRef = useRef(onClick);
  const onReadyRef = useRef(onReady);
  useEffect(() => { onClickRef.current = onClick; onReadyRef.current = onReady; });

  // Create the map once.
  useEffect(() => {
    if (status === 'unsupported') return undefined;
    let instance;
    try {
      instance = new maplibregl.Map({
        container: containerRef.current,
        style,
        center, zoom, pitch, bearing,
        interactive,
        maxPitch: 70,
        attributionControl: { compact: true },
        fadeDuration: prefersReducedMotion() ? 0 : 300,
        cooperativeGestures: false,
      });
    } catch {
      queueMicrotask(() => setStatus('unsupported')); // WebGL context refused
      return undefined;
    }
    if (!scrollZoom) instance.scrollZoom.disable();
    if (controls) instance.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');

    let tilesSeen = false;
    instance.on('data', (e) => { if (e.dataType === 'source' && e.tile) tilesSeen = true; });
    const offlineTimer = setTimeout(() => { if (!tilesSeen) setStatus((s) => (s === 'ready' ? 'offline' : s)); }, 9000);
    instance.on('error', () => {}); // tile errors are expected offline; the map keeps working without them
    instance.on('click', (e) => onClickRef.current?.({ lat: +e.lngLat.lat.toFixed(6), lng: +e.lngLat.lng.toFixed(6) }));
    instance.on('load', () => {
      setStatus((s) => (s === 'loading' ? 'ready' : s));
      setMap(instance);
      onReadyRef.current?.(instance);
    });
    return () => { clearTimeout(offlineTimer); instance.remove(); };
    // The camera props are initial values only (like defaultValue); later moves use `fit`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Frame a set of points.
  const fitKey = fit?.map((p) => `${p.lat},${p.lng}`).join('|');
  useEffect(() => {
    if (!map || !fit?.length) return;
    const animate = !prefersReducedMotion();
    if (fit.length === 1) map.easeTo({ center: [fit[0].lng, fit[0].lat], zoom: Math.max(map.getZoom(), fitMaxZoom), animate, duration: 700 });
    else map.fitBounds(boundsOf(fit), { padding: fitPadding, maxZoom: fitMaxZoom, animate, duration: 700, pitch: map.getPitch(), bearing: map.getBearing() });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fitKey captures the points
  }, [map, fitKey, fitMaxZoom, fitPadding]);

  // Slow orbit for background maps; pauses on interaction, resumes after 8 s.
  useEffect(() => {
    if (!map || !orbit || prefersReducedMotion()) return undefined;
    let raf; let last = performance.now(); let pausedUntil = 0;
    const pause = () => { pausedUntil = performance.now() + 8000; };
    const tick = (now) => {
      const dt = now - last; last = now;
      if (now > pausedUntil && !map.isMoving() && document.visibilityState === 'visible') map.setBearing(map.getBearing() + dt * 0.0025);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    ['mousedown', 'touchstart', 'wheel', 'keydown'].forEach((ev) => map.getCanvasContainer().addEventListener(ev, pause, { passive: true }));
    return () => {
      cancelAnimationFrame(raf);
      ['mousedown', 'touchstart', 'wheel', 'keydown'].forEach((ev) => map.getCanvasContainer().removeEventListener(ev, pause));
    };
  }, [map, orbit]);

  return (
    <div className={cn('city-map relative overflow-hidden bg-[#eef0f9]', className)}>
      {/* Inline position: maplibre-gl.css sets .maplibregl-map { position: relative }, unlayered, which beats Tailwind utilities */}
      <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} role="region" aria-label={label} />
      {status === 'unsupported' ? (
        <div className="city-grid absolute inset-0 grid place-items-center p-4 text-center text-sm text-fg-subtle">
          {tr('Votre navigateur ne peut pas afficher la carte 3D (WebGL désactivé).')}
        </div>
      ) : null}
      {status === 'offline' && !quiet ? (
        <p className="pointer-events-none absolute left-3 top-3 z-[2] rounded-full border border-line bg-white/85 px-2.5 py-1 text-[11px] text-fg-subtle">
          {tr('Fond de carte hors ligne : les positions restent exactes.')}
        </p>
      ) : null}
      <MapContext.Provider value={map}>{map ? children : null}</MapContext.Provider>
    </div>
  );
}

/**
 * React-rendered marker. `children` is the marker's look; it is portalled into the MapLibre element,
 * so it keeps React state, context and event handlers.
 */
export function MapMarker({ lng, lat, anchor = 'center', draggable = false, onDragEnd, onClick, title, className, children, zIndex }) {
  const map = useCityMap();
  const [el] = useState(() => document.createElement('div'));
  const markerRef = useRef(null);
  const handlers = useRef({ onDragEnd, onClick });
  useEffect(() => { handlers.current = { onDragEnd, onClick }; });

  useEffect(() => {
    if (!map) return undefined;
    const marker = new maplibregl.Marker({ element: el, anchor, draggable }).setLngLat([lng, lat]).addTo(map);
    marker.on('dragend', () => { const p = marker.getLngLat(); handlers.current.onDragEnd?.({ lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) }); });
    markerRef.current = marker;
    return () => { marker.remove(); markerRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- position updated below without re-creating
  }, [map, el, anchor, draggable]);

  useEffect(() => { markerRef.current?.setLngLat([lng, lat]); }, [lng, lat]);

  useEffect(() => {
    applyMarkerAttrs(el, { className: cn('city-marker', className), zIndex, title, clickable: Boolean(onClick) });
    const click = (e) => { e.stopPropagation(); handlers.current.onClick?.(e); };
    const key = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handlers.current.onClick?.(e); } };
    el.addEventListener('click', click);
    el.addEventListener('keydown', key);
    return () => { el.removeEventListener('click', click); el.removeEventListener('keydown', key); };
  }, [el, className, title, zIndex, onClick]);

  return createPortal(children, el);
}
