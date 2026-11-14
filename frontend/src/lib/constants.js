import { IconUnknown } from '../components/icons.jsx';
import { CATEGORY_GLYPH } from '../components/categoryGlyphs.js';
import { tr, translated } from '../i18n/index.js';

export const LIFECYCLE = ['PENDING', 'REVIEWED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];
export const OPEN_STATUSES = ['PENDING', 'REVIEWED', 'ASSIGNED', 'IN_PROGRESS'];

// `token` = CSS variable from index.css, so badges, markers and charts always agree.
// Labels are getters (translated on read), see i18n/index.js.
export const STATUS = {
  PENDING: translated({ token: '--color-st-pending', text: 'text-st-pending', bg: 'bg-st-pending' }, { label: 'Signalé', short: 'Signalé' }),
  REVIEWED: translated({ token: '--color-st-reviewed', text: 'text-st-reviewed', bg: 'bg-st-reviewed' }, { label: 'Examiné', short: 'Examiné' }),
  ASSIGNED: translated({ token: '--color-st-assigned', text: 'text-st-assigned', bg: 'bg-st-assigned' }, { label: 'Assigné', short: 'Assigné' }),
  IN_PROGRESS: translated({ token: '--color-st-progress', text: 'text-st-progress', bg: 'bg-st-progress' }, { label: 'En cours', short: 'En cours' }),
  RESOLVED: translated({ token: '--color-st-resolved', text: 'text-st-resolved', bg: 'bg-st-resolved' }, { label: 'Résolu', short: 'Résolu' }),
  CLOSED: translated({ token: '--color-st-closed', text: 'text-st-closed', bg: 'bg-st-closed' }, { label: 'Clôturé', short: 'Clôturé' }),
  MERGED: translated({ token: '--color-st-closed', text: 'text-st-closed', bg: 'bg-st-closed' }, { label: 'Fusionné', short: 'Fusionné' }),
};

export const PRIORITY = {
  HIGH: translated({ token: '--color-prio-high', text: 'text-prio-high', bg: 'bg-prio-high', rank: 3 }, { label: 'Haute' }),
  MEDIUM: translated({ token: '--color-prio-medium', text: 'text-prio-medium', bg: 'bg-prio-medium', rank: 2 }, { label: 'Moyenne' }),
  LOW: translated({ token: '--color-prio-low', text: 'text-prio-low', bg: 'bg-prio-low', rank: 1 }, { label: 'Basse' }),
};

export const SEVERITY = {
  LOW: translated({}, { label: 'Faible', hint: 'Gênant, sans danger' }),
  MEDIUM: translated({}, { label: 'Moyenne', hint: 'Gêne réelle au quotidien' }),
  HIGH: translated({}, { label: 'Élevée', hint: 'Danger ou dégâts en cours' }),
};

export const ROLE = translated({}, { CITIZEN: 'Citoyen', OPERATOR: 'Opérateur', ADMIN: 'Administrateur' });
// Plural, for the role filter tabs.
export const ROLES = translated({}, { CITIZEN: 'Citoyens', OPERATOR: 'Opérateurs', ADMIN: 'Administrateurs' });

// Hand-drawn street objects (components/icons.jsx), not a generic icon pack.
export const CATEGORY_ICON = CATEGORY_GLYPH;
export const categoryIcon = (code) => CATEGORY_ICON[code] || IconUnknown;

// What the operator does to reach each status (Kanban drop / buttons).
export const ACTION_LABEL = translated({}, {
  REVIEWED: 'Marquer comme examiné',
  ASSIGNED: 'Assigner',
  IN_PROGRESS: 'Démarrer le traitement',
  RESOLVED: 'Marquer comme résolu',
  CLOSED: 'Clôturer',
});

export const EVENT_LABEL = translated({}, {
  CREATED: 'Signalement reçu',
  REPORT_LINKED: 'Nouveau signalement rattaché',
  STATUS_CHANGED: 'Statut modifié',
  ASSIGNED: 'Confié à un opérateur',
  REASSIGNED: 'Réassigné',
  EVIDENCE_ADDED: 'Preuve de résolution ajoutée',
  MERGED_INTO: 'Fusionné dans un autre incident',
  MERGED_FROM: 'Doublon fusionné',
});

/** Default category names (data from the API) shown in English when the label was not renamed. */
export const catName = (label) => tr(label || '');

export const TUNIS = [36.835, 10.195]; // [lat, lng]

export const cssVar = (token) => (typeof window === 'undefined'
  ? '#22d3ee'
  : getComputedStyle(document.documentElement).getPropertyValue(token).trim() || '#22d3ee');

// Colour follows the category, never its rank (a filter must not repaint survivors).
export const CATEGORY_COLOR = {
  WATER_LEAK: '--color-cat-1',
  TRAFFIC: '--color-cat-2',
  ROAD: '--color-cat-3',
  INFRASTRUCTURE: '--color-cat-4',
  WASTE: '--color-cat-5',
  STREETLIGHT: '--color-cat-6',
};
export const categoryColor = (code) => `var(${CATEGORY_COLOR[code] || '--color-cat-other'})`;
