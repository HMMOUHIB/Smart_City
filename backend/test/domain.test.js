// Unit tests for the business rules (no database needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkTransition, LIFECYCLE, nextStatus } from '../src/domain/stateMachine.js';
import { computePriority } from '../src/domain/priority.js';
import { decide, rankCandidates, similarity } from '../src/domain/duplicates.js';
import { distanceMeters, geohashEncode, geohashWithNeighbors, zoneOf } from '../src/domain/geo.js';
import { jaccard, tokens } from '../src/domain/text.js';

const op = { id: 'USR-OP1', role: 'OPERATOR' };
const otherOp = { id: 'USR-OP2', role: 'OPERATOR' };
const admin = { id: 'USR-ADM', role: 'ADMIN' };
const citizen = { id: 'USR-CIT', role: 'CITIZEN' };

test('lifecycle: every step goes to the next one only', () => {
  assert.deepEqual(LIFECYCLE, ['PENDING', 'REVIEWED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']);
  for (let i = 0; i < LIFECYCLE.length - 1; i++) assert.equal(nextStatus(LIFECYCLE[i]), LIFECYCLE[i + 1]);
  assert.equal(nextStatus('CLOSED'), null);
});

test('lifecycle: PENDING -> CLOSED is rejected with 422 (cahier §5)', () => {
  assert.throws(() => checkTransition({ status: 'PENDING' }, 'CLOSED', admin), (e) => e.status === 422 && e.code === 'INVALID_TRANSITION');
  assert.throws(() => checkTransition({ status: 'REVIEWED' }, 'IN_PROGRESS', admin), (e) => e.status === 422);
  assert.throws(() => checkTransition({ status: 'IN_PROGRESS' }, 'ASSIGNED', admin), (e) => e.status === 422, 'no going back');
});

test('lifecycle: who may act', () => {
  assert.equal(checkTransition({ status: 'PENDING' }, 'REVIEWED', op), 'REVIEWED');
  assert.throws(() => checkTransition({ status: 'PENDING' }, 'REVIEWED', citizen), (e) => e.status === 403);
  const assigned = { status: 'ASSIGNED', assignedTo: op.id };
  assert.equal(checkTransition(assigned, 'IN_PROGRESS', op), 'IN_PROGRESS');
  assert.throws(() => checkTransition(assigned, 'IN_PROGRESS', otherOp), (e) => e.status === 403);
  assert.equal(checkTransition(assigned, 'IN_PROGRESS', admin), 'IN_PROGRESS');
  assert.throws(() => checkTransition({ status: 'MERGED' }, 'REVIEWED', admin), (e) => e.code === 'INCIDENT_MERGED');
});

test('priority: the two examples of the cahier (§7.2)', () => {
  // Broken street light, low severity, reported once, 2 hours ago -> LOW
  const low = computePriority({ categoryWeight: 0.4, severity: 'LOW', reportCount: 1, ageHours: 2 });
  assert.equal(low.level, 'LOW');
  // Water leak, high severity, reported 14 times, 8 hours ago -> HIGH
  const high = computePriority({ categoryWeight: 1.0, severity: 'HIGH', reportCount: 14, ageHours: 8 });
  assert.equal(high.level, 'HIGH');
  assert.ok(high.score > low.score + 40, `${high.score} vs ${low.score}`);
});

test('priority: more reports and more age always raise the score', () => {
  const base = { categoryWeight: 0.7, severity: 'MEDIUM', reportCount: 1, ageHours: 1 };
  const s = (x) => computePriority({ ...base, ...x }).score;
  assert.ok(s({ reportCount: 5 }) > s({}));
  assert.ok(s({ ageHours: 48 }) > s({}));
  assert.ok(s({ severity: 'HIGH' }) > s({}));
  assert.ok(s({ reportCount: 1000, ageHours: 1e6, severity: 'HIGH', categoryWeight: 1 }) <= 100);
});

test('geo: distance, geohash neighbours, zones', () => {
  const d = distanceMeters(36.8936, 10.1873, 36.8945, 10.1873);
  assert.ok(d > 95 && d < 105, `about 100 m, got ${d}`);
  const cell = geohashEncode(36.8936, 10.1873, 6);
  const cells = geohashWithNeighbors(cell);
  assert.equal(cells.length, 9);
  assert.ok(cells.includes(cell));
  // A point 300 m away in any direction must fall in one of the 9 cells.
  for (const [dLat, dLng] of [[0.0027, 0], [-0.0027, 0], [0, 0.0034], [0, -0.0034], [0.002, 0.0025]]) {
    assert.ok(cells.includes(geohashEncode(36.8936 + dLat, 10.1873 + dLng, 6)));
  }
  assert.equal(zoneOf(36.8008, 10.18), 'Tunis Centre');
  assert.equal(zoneOf(35.8, 10.6), 'Hors Grand Tunis');
});

test('text: accents, plurals and stop words are ignored', () => {
  assert.ok(tokens('Lampadaires cassés près de l’université').has('lampadair'));
  assert.ok(jaccard('Lampadaire cassé près de l’université', 'lampadaires casses universite') > 0.9);
  assert.ok(jaccard('fuite d eau', 'feu de circulation en panne') < 0.1);
});

const now = new Date().toISOString();
const hoursAgo = (h) => new Date(Date.now() - h * 3_600_000).toISOString();
const streetlight = {
  id: 'INC-1', categoryCode: 'STREETLIGHT', lat: 36.8936, lng: 10.1873,
  description: "Lampadaire cassé devant l'université", createdAt: hoursAgo(3),
};

test('duplicates: the cahier example - 20 reports of the same street light become one incident (§7.4)', () => {
  const texts = ["Lampadaire cassé près de l'université", 'lampadaire en panne devant la fac', "l'éclairage ne marche plus, lampadaire cassé", 'Lampadaire université cassé'];
  for (let i = 0; i < 20; i++) {
    const report = {
      categoryCode: 'STREETLIGHT',
      lat: 36.8936 + ((i % 5) - 2) * 0.0002, lng: 10.1873 + ((i % 3) - 1) * 0.0002,
      description: texts[i % texts.length], createdAt: now,
    };
    const { score, parts } = similarity(report, streetlight);
    assert.equal(decide(score, parts.category === 1), 'AUTO', `report ${i} scored ${score}`);
  }
});

test('duplicates: different category nearby is never auto-linked', () => {
  const report = { categoryCode: 'WASTE', lat: 36.8936, lng: 10.1873, description: "Lampadaire cassé devant l'université", createdAt: now };
  const { score, parts } = similarity(report, streetlight);
  assert.notEqual(decide(score, parts.category === 1), 'AUTO');
});

test('duplicates: same category far away is not a duplicate', () => {
  const report = { categoryCode: 'STREETLIGHT', lat: 36.80, lng: 10.18, description: "Lampadaire cassé devant l'université", createdAt: now };
  assert.equal(similarity(report, streetlight).parts.distance, 0);
  assert.equal(rankCandidates(report, [streetlight])[0].decision, 'NONE');
});

test('duplicates: a medium match is only suggested to the operator', () => {
  const report = { categoryCode: 'STREETLIGHT', lat: 36.8952, lng: 10.1873, description: 'Lampadaire penché, risque de chute', createdAt: hoursAgo(-40) };
  const best = rankCandidates(report, [streetlight])[0];
  assert.equal(best.decision, 'SUGGEST', `score ${best.score}`);
});
