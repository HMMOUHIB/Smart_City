// One place that decides which photo an incident shows (card thumbnail and detail page).
// Its own uploaded photos win; otherwise the example photos of ITS type and ITS severity level
// (src/data/incidentLevels.js), never another level or type.
import { INCIDENT_LEVELS, levelOfSeverity } from '../data/incidentLevels.js';
import { tr } from '../i18n/index.js';

// Mock/demo photos are generated SVG placeholders; real uploads are never SVG.
export const isRealPhoto = (url) => Boolean(url) && !url.startsWith('data:image/svg');

const stableIndex = (id) => [...String(id)].reduce((n, ch) => n + ch.charCodeAt(0), 0);

const NIVEAU = { LOW: 'niveau faible', MEDIUM: 'niveau moyen', HIGH: 'niveau élevé' };

/** incident: { id, categoryCode, severity: LOW|MEDIUM|HIGH, photoUrls?: string[] } -> photo paths, main photo first. */
export function getIncidentPhotos({ id, categoryCode, severity, photoUrls = [] }) {
  const own = photoUrls.filter(isRealPhoto);
  if (own.length) return own;
  const images = INCIDENT_LEVELS[categoryCode]?.levels[levelOfSeverity(severity)]?.images ?? [];
  const first = images.length ? stableIndex(id) % images.length : 0;
  return [...images.slice(first), ...images.slice(0, first)];
}

export const getIncidentMainPhoto = (incident) => getIncidentPhotos(incident)[0];

/** "Photo – Chaussée endommagée – niveau élevé" */
export const incidentPhotoAlt = (severity, typeLabel) => `${tr('Photo')} – ${typeLabel} – ${tr(NIVEAU[severity] ?? '')}`.replace(/ – $/, '');
