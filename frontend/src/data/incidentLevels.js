// Severity examples per incident type. The report form (types, levels, example photos) and the 3D map
// (marker colours) both read this file. Keys = backend category codes, so the report API stays unchanged.
// Photos: public/images/incidents/<type>/<level>-1.jpg ... -3.jpg (placeholders until real ones are added).

/** Level key -> value sent to the API, and marker colour (the app's success / warning / danger tokens). */
export const LEVEL_META = {
  faible: { severity: 'LOW', color: 'var(--color-success)' },
  moyenne: { severity: 'MEDIUM', color: 'var(--color-warning)' },
  elevee: { severity: 'HIGH', color: 'var(--color-danger)' },
};

export const LEVEL_KEYS = Object.keys(LEVEL_META);
export const levelOfSeverity = (severity) => LEVEL_KEYS.find((k) => LEVEL_META[k].severity === severity);
export const severityColor = (severity) => LEVEL_META[levelOfSeverity(severity)]?.color ?? 'var(--color-fg-subtle)';

const build = (dir, label, [faible, moyenne, elevee]) => ({
  label,
  dir,
  levels: Object.fromEntries(
    LEVEL_KEYS.map((k, i) => [k, {
      description: [faible, moyenne, elevee][i],
      images: [1, 2, 3].map((n) => `/images/incidents/${dir}/${k}-${n}.jpg`),
    }]),
  ),
});

export const INCIDENT_LEVELS = {
  WATER_LEAK: build('water_leak', "Fuite d'eau", [
    "Petite fuite, goutte à goutte, pas d'eau sur la chaussée.",
    'Écoulement continu, flaque sur le trottoir ou la route.',
    'Canalisation éclatée, inondation, route bloquée.',
  ]),
  TRAFFIC: build('traffic', 'Problème de circulation', [
    'Ralentissement ponctuel, la circulation reste fluide.',
    'Embouteillage régulier ou feu tricolore en panne.',
    "Carrefour bloqué, accident ou circulation à l'arrêt.",
  ]),
  ROAD: build('road', 'Chaussée endommagée', [
    'Fissure ou petit nid-de-poule sans risque pour les véhicules.',
    'Nid-de-poule profond ou affaissement : il faut ralentir.',
    'Trou béant ou effondrement : danger pour les véhicules et les piétons.',
  ]),
  INFRASTRUCTURE: build('infrastructure', 'Infrastructure publique endommagée', [
    'Dégât léger : banc, panneau ou barrière abîmé.',
    'Équipement cassé ou instable, usage gêné.',
    'Structure effondrée ou éléments tombés : danger immédiat.',
  ]),
  WASTE: build('waste', 'Collecte des déchets', [
    'Quelques déchets au sol ou poubelle presque pleine.',
    'Poubelle qui déborde ou dépôt sauvage sur le trottoir.',
    'Décharge sauvage, odeurs ou déchets qui bloquent le passage.',
  ]),
  STREETLIGHT: build('streetlight', 'Lampadaire / éclairage public', [
    'Lampadaire qui clignote ou éclaire faiblement.',
    'Lampadaire éteint, la rue est sombre.',
    'Plusieurs lampadaires éteints ou câbles apparents : zone dangereuse la nuit.',
  ]),
};

// Categories an admin adds later have no photos yet: same three levels, text only.
const GENERIC = {
  faible: { description: 'Gênant, sans danger.', images: [] },
  moyenne: { description: 'Gêne réelle au quotidien.', images: [] },
  elevee: { description: 'Danger ou dégâts en cours.', images: [] },
};
export const levelsOf = (code) => INCIDENT_LEVELS[code]?.levels ?? GENERIC;
