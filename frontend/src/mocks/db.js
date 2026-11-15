// Mock database for `npm run dev:mock`: realistic, deterministic demo data (same every time).
// State lives in sessionStorage so a refresh keeps your changes; close the tab to reset.
import { computePriority, hoursSince } from '../../../backend/src/domain/priority.js';
import { LIFECYCLE } from '../../../backend/src/domain/stateMachine.js';
import { ZONES, zoneOf } from '../../../backend/src/domain/geo.js';

const KEY = 'sc_mock_db_v4';

export const CATEGORIES = [
  { code: 'WATER_LEAK', label: "Fuite d'eau", weight: 1.0, active: true },
  { code: 'TRAFFIC', label: 'Problème de circulation', weight: 0.8, active: true },
  { code: 'ROAD', label: 'Chaussée endommagée', weight: 0.7, active: true },
  { code: 'INFRASTRUCTURE', label: 'Infrastructure publique endommagée', weight: 0.6, active: true },
  { code: 'WASTE', label: 'Collecte des déchets', weight: 0.5, active: true },
  { code: 'STREETLIGHT', label: 'Lampadaire / éclairage public', weight: 0.4, active: true },
];

const TEXTS = {
  WATER_LEAK: ["Fuite d'eau importante sur le trottoir", "Canalisation cassée, l'eau coule depuis ce matin", "Fuite d'eau devant l'immeuble, la rue est inondée"],
  TRAFFIC: ['Feu de circulation en panne au carrefour', 'Panneau stop arraché', 'Feu rouge bloqué, gros embouteillage'],
  ROAD: ['Nid de poule profond au milieu de la voie', 'Chaussée affaissée, dangereuse pour les motos', 'Trou dangereux devant l’école'],
  INFRASTRUCTURE: ['Banc public cassé dans le jardin', "Grille d'égout manquante, risque de chute", 'Abribus vandalisé, vitres cassées'],
  WASTE: ['Poubelles pleines non ramassées depuis 4 jours', 'Dépôt sauvage de déchets', 'Conteneur à ordures débordant'],
  STREETLIGHT: ["Lampadaire cassé devant l'université", 'Rue entièrement dans le noir', 'Éclairage public en panne'],
};
const VIRTUAL = ['Mehdi K.', 'Sarra B.', 'Ons T.', 'Walid H.', 'Rim J.', 'Anis M.', 'Ines Z.', 'Fares D.', 'Yasmine L.', 'Bilel S.', 'Hela C.', 'Omar F.'];
const ADDRESSES = ['Avenue Habib Bourguiba', 'Rue de Marseille', 'Avenue de la Liberté', 'Rue du Lac Biwa', 'Avenue Taïeb Mhiri', 'Boulevard du 7 Novembre', 'Rue Ibn Khaldoun', 'Avenue Hédi Nouira', 'Rue de Palestine', 'Avenue de Carthage'];

export const USERS = [
  { id: 'USR-ADMIN001', role: 'ADMIN', name: 'Mouhib Hamzaoui', email: 'hamzaouimouhib@smartcity.tn', password: 'Admin@2026' },
  { id: 'USR-OPER0001', role: 'OPERATOR', name: 'Amine Aloui', email: 'alouiamine@smartcity.tn', password: 'Operateur@2026', zone: 'Ariana' },
  { id: 'USR-OPER0002', role: 'OPERATOR', name: 'Maryem Elmabrouk', email: 'elmabroukmaryem@smartcity.tn', password: 'Operateur@2026', zone: 'Tunis Centre' },
  { id: 'USR-OPER0003', role: 'OPERATOR', name: 'Meys Ben Zekri', email: 'benzekrimeys@smartcity.tn', password: 'Operateur@2026', zone: 'La Marsa' },
  { id: 'USR-CITI0001', role: 'CITIZEN', name: 'Amira Gharbi', email: 'citoyen1@smartcity.tn', password: 'Citoyen@2026' },
  { id: 'USR-CITI0002', role: 'CITIZEN', name: 'Youssef Mansouri', email: 'citoyen2@smartcity.tn', password: 'Citoyen@2026' },
  { id: 'USR-CITI0003', role: 'CITIZEN', name: 'Nour Chaabane', email: 'citoyen3@smartcity.tn', password: 'Citoyen@2026' },
  { id: 'USR-CITI0004', role: 'CITIZEN', name: 'Hedi Ayari', email: 'citoyen4@smartcity.tn', password: 'Citoyen@2026' },
];

// Small deterministic PRNG (mulberry32).
function rng(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const photoDataUrl = (label, hue) => `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},75%,93%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},65%,82%)"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/><g fill="none" stroke="hsl(${hue},55%,50%)" stroke-opacity=".28" stroke-width="2">${Array.from({ length: 8 }, (_, i) => `<path d="M0 ${80 + i * 70} Q400 ${40 + i * 70} 800 ${100 + i * 70}"/>`).join('')}</g><text x="40" y="560" font-family="sans-serif" font-size="28" fill="#131836" fill-opacity=".72">${label}</text></svg>`,
)}`;

function priority(db, inc, now = Date.now()) {
  const weight = db.categories.find((c) => c.code === inc.categoryCode)?.weight;
  return computePriority({ categoryWeight: weight, severity: inc.severity, reportCount: inc.reportCount, ageHours: hoursSince(inc.createdAt, now) });
}
export function applyPriority(db, inc) {
  const p = priority(db, inc);
  inc.priorityScore = p.score;
  inc.priorityLevel = p.level;
  inc.priorityParts = p.parts;
  return inc;
}

function seed() {
  const r = rng(2026);
  const pick = (arr) => arr[Math.floor(r() * arr.length)];
  const db = { categories: structuredClone(CATEGORIES), users: USERS.map((u) => ({ ...u, active: true, createdAt: '2026-09-15T08:00:00.000Z' })), incidents: [], reports: [], events: [], comments: [], photos: {}, notifications: [], seq: 1 };
  const citizens = db.users.filter((u) => u.role === 'CITIZEN');
  const operators = db.users.filter((u) => u.role === 'OPERATOR');
  const now = Date.now();
  const weights = [0.24, 0.12, 0.14, 0.14, 0.12, 0.24]; // share of incidents per lifecycle step

  for (let n = 0; n < 46; n++) {
    const cat = pick(db.categories);
    const zone = pick(ZONES);
    const lat = +(zone.lat + (r() - 0.5) * 0.03).toFixed(6);
    const lng = +(zone.lng + (r() - 0.5) * 0.03).toFixed(6);
    const ageH = 2 + r() * 24 * 21;
    const createdAt = new Date(now - ageH * 3_600_000).toISOString();
    let x = r(); let step = 0;
    while (step < 5 && x > weights[step]) { x -= weights[step]; step++; }
    const status = LIFECYCLE[step];
    const reporter = pick(citizens);
    const id = `INC-${String(7000 + n * 37).padStart(4, '0')}${'ABCDEFGHJK'[n % 10]}${'MNPQRSTUVW'[(n * 7) % 10]}${'XYZ23456'[n % 8]}`;
    const desc = pick(TEXTS[cat.code]);
    const reportCount = 1 + Math.floor(r() ** 2.4 * 14);
    const op = step >= 2 ? pick(operators) : null;
    const inc = {
      id, categoryCode: cat.code, categoryLabel: cat.label, severity: pick(['LOW', 'MEDIUM', 'MEDIUM', 'HIGH']),
      description: desc, address: pick(ADDRESSES), lat, lng, zone: zoneOf(lat, lng), status, reportCount,
      reporterId: reporter.id, assignedTo: op?.id, assignedToName: op?.name, photoKeys: [], evidenceKeys: [],
      possibleDuplicates: [], createdAt, updatedAt: createdAt, statusChangedAt: createdAt,
    };
    // reports
    const others = citizens.filter((c) => c.id !== reporter.id);
    const extraReal = r() < 0.25 ? pick(others) : null;
    for (let k = 0; k < reportCount; k++) {
      // First report = a demo citizen; the rest mostly from other (virtual) residents.
      const c = k === 0 ? reporter : k === 1 && extraReal ? extraReal : { id: `USR-VIRT${String(Math.floor(r() * 90)).padStart(4, '0')}`, name: pick(VIRTUAL) };
      const at = new Date(new Date(createdAt).getTime() + k * r() * 3_600_000 * 6).toISOString();
      const photoKey = k === 0 && r() > 0.35 ? `mock/${id}-${k}.svg` : undefined;
      if (photoKey) { db.photos[photoKey] = { status: 'VALID', url: photoDataUrl(`${cat.label} · ${inc.zone}`, Math.floor(r() * 360)) }; inc.photoKeys.push(photoKey); }
      db.reports.push({ id: `RPT-${id.slice(4)}${k}`, incidentId: id, citizenId: c.id, citizenName: c.name, categoryCode: cat.code, severity: inc.severity, description: k === 0 ? desc : pick(TEXTS[cat.code]), lat: +(lat + (r() - 0.5) * 0.0015).toFixed(6), lng: +(lng + (r() - 0.5) * 0.0015).toFixed(6), photoKey, createdAt: at, linkedBy: k === 0 ? 'NEW' : 'AUTO', similarity: k === 0 ? undefined : { score: +(0.72 + r() * 0.24).toFixed(2), distanceM: Math.round(r() * 120) } });
    }
    // history
    db.events.push({ incidentId: id, kind: 'CREATED', to: 'PENDING', by: reporter.id, byName: reporter.name, at: createdAt });
    let t = new Date(createdAt).getTime();
    for (let s = 1; s <= step; s++) {
      t += (1 + r() * 20) * 3_600_000;
      const at = new Date(Math.min(t, now - 60_000)).toISOString();
      const to = LIFECYCLE[s];
      if (to === 'ASSIGNED') db.events.push({ incidentId: id, kind: 'ASSIGNED', from: 'REVIEWED', to, by: 'USR-ADMIN001', byName: 'Mouhib Hamzaoui', details: { operatorId: op.id, operatorName: op.name }, at });
      else db.events.push({ incidentId: id, kind: 'STATUS_CHANGED', from: LIFECYCLE[s - 1], to, by: s <= 1 ? 'USR-OPER0001' : op.id, byName: s <= 1 ? 'Amine Aloui' : op.name, at, note: to === 'RESOLVED' ? 'Réparation effectuée, vérifiée sur place.' : undefined });
      if (to === 'RESOLVED') { inc.resolvedAt = at; inc.resolutionNote = 'Réparation effectuée, vérifiée sur place.'; }
      if (to === 'CLOSED') inc.closedAt = at;
      inc.updatedAt = at;
      inc.statusChangedAt = at;
    }
    if (step >= 3 && r() > 0.4) db.comments.push({ id: `CMT-${id.slice(4)}`, incidentId: id, text: pick(['Équipe envoyée sur place.', 'Pièce commandée, intervention prévue demain.', 'Zone sécurisée en attendant la réparation.']), authorId: op.id, authorName: op.name, authorRole: 'OPERATOR', createdAt: inc.updatedAt });
    applyPriority(db, inc);
    db.incidents.push(inc);
  }

  // A visible duplicate cluster near the university (TEK-UP, El Ghazala) for the demo.
  const uni = { lat: 36.8936, lng: 10.1873 };
  const cluster = {
    id: 'INC-UNIV0001', categoryCode: 'STREETLIGHT', categoryLabel: 'Lampadaire / éclairage public', severity: 'MEDIUM',
    description: "Lampadaire cassé devant l'université, la rue est dans le noir", address: 'Pôle Technologique El Ghazala', ...uni, zone: zoneOf(uni.lat, uni.lng),
    status: 'PENDING', reportCount: 6, reporterId: 'USR-CITI0002', photoKeys: ['mock/univ.svg'], evidenceKeys: [], possibleDuplicates: [],
    createdAt: new Date(now - 9 * 3_600_000).toISOString(), updatedAt: new Date(now - 3_600_000).toISOString(), statusChangedAt: new Date(now - 9 * 3_600_000).toISOString(),
  };
  db.photos['mock/univ.svg'] = { status: 'VALID', url: photoDataUrl("Lampadaire · Pôle El Ghazala", 200) };
  applyPriority(db, cluster);
  db.incidents.push(cluster);
  for (let k = 0; k < 6; k++) {
    const c = citizens[(k + 1) % citizens.length];
    db.reports.push({ id: `RPT-UNIV${k}`, incidentId: cluster.id, citizenId: c.id, citizenName: c.name, categoryCode: 'STREETLIGHT', severity: 'MEDIUM', description: ["Lampadaire cassé devant l'université", 'Le lampadaire devant la fac ne marche plus', 'Rue très sombre près de l’université'][k % 3], lat: uni.lat + (k - 3) * 0.0002, lng: uni.lng + (k % 2) * 0.0003, createdAt: new Date(now - (9 - k) * 3_600_000).toISOString(), linkedBy: k ? 'AUTO' : 'NEW', similarity: k ? { score: 0.86, distanceM: 30 + k * 8 } : undefined, photoKey: k ? undefined : 'mock/univ.svg' });
  }
  db.events.push({ incidentId: cluster.id, kind: 'CREATED', to: 'PENDING', by: 'USR-CITI0002', byName: 'Youssef Mansouri', at: cluster.createdAt });

  // A suggested duplicate for the operator board.
  const twin = db.incidents.find((i) => i.status === 'PENDING' && i.id !== cluster.id);
  const other = db.incidents.find((i) => i.status === 'REVIEWED');
  if (twin && other) twin.possibleDuplicates = [{ incidentId: other.id, score: 0.58, distanceM: 140 }];

  // Notifications for the first citizen.
  for (const inc of db.incidents.filter((i) => db.reports.some((rp) => rp.incidentId === i.id && rp.citizenId === 'USR-CITI0001')).slice(0, 5)) {
    db.notifications.push({ id: `NTF-${inc.id.slice(4)}`, userId: 'USR-CITI0001', incidentId: inc.id, kind: inc.status, message: `L'incident ${inc.id} (${inc.categoryLabel}) est ${({ PENDING: 'bien reçu', REVIEWED: 'examiné', ASSIGNED: 'confié à un opérateur', IN_PROGRESS: 'en cours de traitement', RESOLVED: 'résolu', CLOSED: 'clôturé' })[inc.status]}.`, createdAt: inc.updatedAt });
  }
  return db;
}

let db;
export function getDb() {
  if (db) return db;
  try {
    const saved = sessionStorage.getItem(KEY);
    db = saved ? JSON.parse(saved) : seed();
  } catch {
    db = seed();
  }
  return db;
}
export function saveDb() {
  try { sessionStorage.setItem(KEY, JSON.stringify(db)); } catch { /* full or blocked: memory only */ }
}
