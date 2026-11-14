import { createContext, useContext } from 'react';

export const TUNIS_CENTER = [10.1815, 36.8065]; // [lng, lat]
export const MapContext = createContext(null);
export const useCityMap = () => useContext(MapContext);

/** WebGL available? (MapLibre needs it; without it we show a static fallback.) */
export function webglSupported() {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/** Marker element attributes, kept outside the component (it mutates a DOM node). */
export function applyMarkerAttrs(el, { className, zIndex, title, clickable }) {
  // Add our classes next to MapLibre's own (.maplibregl-marker positions the element): never overwrite className.
  (el.dataset.cls || '').split(' ').filter(Boolean).forEach((c) => el.classList.remove(c));
  className.split(' ').filter(Boolean).forEach((c) => el.classList.add(c));
  el.dataset.cls = className;
  el.style.zIndex = zIndex === undefined ? '' : String(zIndex);
  if (title) { el.title = title; el.setAttribute('aria-label', title); }
  if (clickable) { el.setAttribute('role', 'button'); el.tabIndex = 0; } else { el.removeAttribute('role'); el.removeAttribute('tabindex'); }
}
