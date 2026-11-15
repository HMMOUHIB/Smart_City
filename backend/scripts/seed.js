// npm run db:seed           -> categories + demo accounts
// npm run db:seed -- --demo -> also a few incidents (a duplicate cluster, a resolved one, ...)
// On AWS: TABLE_NAME=<table> AWS_REGION=us-east-1 node scripts/seed.js --aws [--demo]  (uses your lab credentials)
import { loadEnv } from './env.js';
loadEnv();
process.env.METRICS = 'off';
const { config } = await import('../src/lib/config.js');
const { DEFAULT_CATEGORIES, putCategory, clearCategoryCache } = await import('../src/data/categories.js');
const { createUser, findByEmail } = await import('../src/data/users.js');
const { createReport } = await import('../src/services/reports.js');
const { transition, assign } = await import('../src/services/incidents.js');

console.log(`Seeding table ${config.tableName} at ${config.dynamoEndpoint || `AWS ${config.region}`}`);

for (const c of DEFAULT_CATEGORIES) {
  try {
    await putCategory(c, { onlyIfNew: true });
    console.log(`  category ${c.code}`);
  } catch (err) {
    if (err.name !== 'ConditionalCheckFailedException') throw err;
  }
}
clearCategoryCache();

export const ACCOUNTS = [
  { role: 'ADMIN', name: 'Mouhib Hamzaoui', email: 'hamzaouimouhib@smartcity.tn', password: 'Admin@2026' },
  { role: 'OPERATOR', name: 'Amine Aloui', email: 'alouiamine@smartcity.tn', password: 'Operateur@2026', zone: 'Ariana' },
  { role: 'OPERATOR', name: 'Maryem Elmabrouk', email: 'elmabroukmaryem@smartcity.tn', password: 'Operateur@2026', zone: 'Tunis Centre' },
  { role: 'OPERATOR', name: 'Meys Ben Zekri', email: 'benzekrimeys@smartcity.tn', password: 'Operateur@2026', zone: 'La Marsa' },
  { role: 'CITIZEN', name: 'Amira Gharbi', email: 'citoyen1@smartcity.tn', password: 'Citoyen@2026' },
  { role: 'CITIZEN', name: 'Youssef Mansouri', email: 'citoyen2@smartcity.tn', password: 'Citoyen@2026' },
  { role: 'CITIZEN', name: 'Nour Chaabane', email: 'citoyen3@smartcity.tn', password: 'Citoyen@2026' },
  { role: 'CITIZEN', name: 'Hedi Ayari', email: 'citoyen4@smartcity.tn', password: 'Citoyen@2026' },
];

const users = {};
for (const a of ACCOUNTS) {
  let user = await findByEmail(a.email);
  if (!user) {
    user = await createUser(a);
    console.log(`  ${a.role.padEnd(8)} ${a.email} / ${a.password}`);
  }
  users[a.email] = user;
}

if (process.argv.includes('--demo')) {
  const [c1, c2, c3, c4] = ['citoyen1', 'citoyen2', 'citoyen3', 'citoyen4'].map((n) => users[`${n}@smartcity.tn`]);
  const admin = users['hamzaouimouhib@smartcity.tn'];
  const op1 = users['alouiamine@smartcity.tn'];
  const op2 = users['elmabroukmaryem@smartcity.tn'];
  const report = (citizen, body) => createReport(citizen, body);

  // 1) Same broken street light reported 4 times near TEK-UP -> ONE incident with 4 reports.
  const near = (dLat, dLng) => ({ lat: 36.8936 + dLat, lng: 10.1873 + dLng });
  const first = await report(c1, { categoryCode: 'STREETLIGHT', severity: 'LOW', description: "Lampadaire cassé devant l'université, la rue est dans le noir", ...near(0, 0), address: 'Pôle Technologique El Ghazala' });
  await report(c2, { categoryCode: 'STREETLIGHT', severity: 'LOW', description: "Le lampadaire près de l'université ne marche plus", ...near(0.0003, 0.0002) });
  await report(c3, { categoryCode: 'STREETLIGHT', severity: 'MEDIUM', description: "Lampadaire cassé près de l'université, très sombre la nuit", ...near(-0.0002, 0.0004) });
  await report(c4, { categoryCode: 'STREETLIGHT', severity: 'LOW', description: 'Eclairage public en panne, lampadaire cassé', ...near(0.0004, -0.0003) });
  console.log(`  cluster near TEK-UP -> ${first.incident.id} (4 reports expected)`);

  // 2) Big water leak at Les Berges du Lac, reviewed then assigned.
  const leak = await report(c2, { categoryCode: 'WATER_LEAK', severity: 'HIGH', description: "Grosse fuite d'eau sur la chaussée, l'eau coule depuis ce matin", lat: 36.8378, lng: 10.2412, address: 'Rue du Lac Biwa' });
  await transition(admin, leak.incident.id, { to: 'REVIEWED' });
  await assign(admin, leak.incident.id, { operatorId: op1.id });

  // 3) Pothole in Tunis Centre, handled end to end (gives the dashboard a resolution time).
  const pothole = await report(c3, { categoryCode: 'ROAD', severity: 'MEDIUM', description: 'Nid de poule profond au milieu de la voie, dangereux pour les motos', lat: 36.7998, lng: 10.1812, address: 'Avenue Habib Bourguiba' });
  await transition(admin, pothole.incident.id, { to: 'REVIEWED' });
  await assign(admin, pothole.incident.id, { operatorId: op2.id });
  await transition(op2, pothole.incident.id, { to: 'IN_PROGRESS' });
  await transition(op2, pothole.incident.id, { to: 'RESOLVED', note: 'Trou rebouché avec enrobé à froid.' });
  await transition(op2, pothole.incident.id, { to: 'CLOSED' });

  // 4) Two more open incidents in other zones.
  await report(c4, { categoryCode: 'WASTE', severity: 'MEDIUM', description: 'Les poubelles ne sont pas ramassées depuis 4 jours', lat: 36.8785, lng: 10.3240, address: 'La Marsa plage' });
  await report(c1, { categoryCode: 'TRAFFIC', severity: 'HIGH', description: 'Feu de circulation en panne au carrefour, gros embouteillage', lat: 36.8610, lng: 10.1950, address: 'Carrefour Ariana centre' });
  console.log('  demo incidents created');
}
console.log('Done.');
