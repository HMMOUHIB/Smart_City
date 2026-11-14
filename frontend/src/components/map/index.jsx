// Lazy entry points: MapLibre (~230 KB gzipped) is downloaded only when a map is on screen.
import { lazy, Suspense } from 'react';
import { Skeleton } from '../ui/misc.jsx';

const load = () => import('./Maps.jsx');
const LazyLocationPicker = lazy(() => load().then((m) => ({ default: m.LocationPicker })));
const LazyIncidentsMap = lazy(() => load().then((m) => ({ default: m.IncidentsMap })));
const LazyMiniMap = lazy(() => load().then((m) => ({ default: m.MiniMap })));
const LazyMergeMap = lazy(() => load().then((m) => ({ default: m.MergeMap })));
const LazyCityBackdrop = lazy(() => load().then((m) => ({ default: m.CityBackdrop })));

const fallback = (className) => <Skeleton className={`${className} rounded-lg`} />;

export const LocationPicker = (p) => <Suspense fallback={fallback(p.className || 'h-80')}><LazyLocationPicker {...p} /></Suspense>;
export const IncidentsMap = (p) => <Suspense fallback={fallback(p.className || 'h-96')}><LazyIncidentsMap {...p} /></Suspense>;
export const MiniMap = (p) => <Suspense fallback={fallback(p.className || 'h-56')}><LazyMiniMap {...p} /></Suspense>;
export const MergeMap = (p) => <Suspense fallback={fallback(p.className || 'h-56')}><LazyMergeMap {...p} /></Suspense>;

/**
 * Full-bleed interactive city behind a page. While MapLibre downloads, a CSS street grid holds the place,
 * so the page text paints immediately.
 */
export const CityBackdrop = ({ className = '', ...p }) => (
  <Suspense fallback={<div className={`city-grid ${className}`} aria-hidden="true" />}>
    <LazyCityBackdrop className={className} {...p} />
  </Suspense>
);
