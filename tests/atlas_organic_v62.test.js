import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  hashAtlasSeed,
  computeOrganicCellDispersion,
  computeClusterDotRadius,
  mergeAtlasPointsWithCatalog,
  computeZoomProportionalSpread
} from '../src/domain/atlasPolicy.js';

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

test('v62: hashAtlasSeed es determinista y sin signo', () => {
  const h1 = hashAtlasSeed('IDU-SHA-abc123');
  const h2 = hashAtlasSeed('IDU-SHA-abc123');
  const h3 = hashAtlasSeed('IDU-SHA-abc124');
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.ok(h1 >= 0 && h1 <= 0xffffffff);
});

test('v62: computeOrganicCellDispersion mantiene celda de 1 UF exacta y dispersa densas dentro de celda macro', () => {
  const single = computeOrganicCellDispersion([
    { id: 'SOLO-1', lat: 10.48, lng: -66.90, precision: 'macro_coords', color: '#007B83', priority: 0 }
  ]);
  assert.equal(single.points.length, 1);
  assert.equal(single.cells.length, 1);
  assert.equal(single.points[0].dispLat, 10.48);
  assert.equal(single.points[0].dispLng, -66.90);
  assert.equal(single.points[0].cellCount, 1);

  const raw = [];
  for (let i = 0; i < 30; i++) {
    raw.push({ id: `VZ-${i}`, lat: 9.70, lng: -63.60, precision: 'macro_coords', color: '#007B83', priority: 0 });
  }
  for (let i = 0; i < 25; i++) {
    raw.push({ id: `UK-${i}`, lat: 51.50, lng: -0.12, precision: 'macro_coords', color: i === 3 ? '#137333' : '#007B83', priority: i === 3 ? 2 : 0, isFocused: i === 7 });
  }

  const runA = computeOrganicCellDispersion(raw);
  const runB = computeOrganicCellDispersion([...raw].reverse());
  assert.equal(runA.cells.length, 2);
  assert.equal(runA.points.length, 55);

  const ukCell = runA.cells.find((c) => c.key === '51.50,-0.12');
  assert.equal(ukCell.count, 25);
  assert.equal(ukCell.hasFocused, true);
  assert.equal(ukCell.leadPoint.id, 'UK-7');

  // Determinismo independientemente del orden de entrada
  const mapA = new Map(runA.points.map((p) => [p.id, `${p.dispLat.toFixed(7)},${p.dispLng.toFixed(7)}`]));
  for (const pb of runB.points) {
    assert.equal(mapA.get(pb.id), `${pb.dispLat.toFixed(7)},${pb.dispLng.toFixed(7)}`);
  }

  // Sin superposición exacta y estrictamente acotado dentro de la celda macro (<= 0.005° lat, <= 0.65 km)
  const uniqueCoords = new Set(runA.points.map((p) => `${p.dispLat.toFixed(6)},${p.dispLng.toFixed(6)}`));
  assert.equal(uniqueCoords.size, 55);
  for (const p of runA.points) {
    assert.ok(Math.abs(p.dispLat - p.lat) <= 0.005, `dispLat excedió celda macro en ${p.id}`);
    const km = haversineKm(p.lat, p.lng, p.dispLat, p.dispLng);
    assert.ok(km <= 0.65, `distancia ${km.toFixed(3)} km excedió límite macro en ${p.id}`);
  }
});

test('v62: computeClusterDotRadius escala suavemente con log2(count)', () => {
  assert.equal(computeClusterDotRadius(4.2, 1), 4.2);
  const r2 = computeClusterDotRadius(4.2, 2);
  const r16 = computeClusterDotRadius(4.2, 16);
  const r1000 = computeClusterDotRadius(4.2, 1000);
  assert.ok(r2 > 4.2);
  assert.ok(r16 > r2);
  assert.ok(r1000 <= 4.2 + 3.6);
});

test('v62: mergeAtlasPointsWithCatalog deduplica, valida coords y detecta isOwn', () => {
  const mapped = [{ item: { id: 'IDU-1' } }];
  const atlasPoints = [
    { id: 'IDU-1', lat: 10.48, lng: -66.90, nodeId: 'NODE-A' },
    { id: 'IDU-2', lat: 0, lng: 0, nodeId: 'NODE-B' }, // Null Island descartado
    { id: 'IDU-3', lat: 51.501, lng: -0.123, nodeId: 'NODE-ME', isLive: true, label: 'London, UK' },
    { id: 'IDU-4', lat: 10.13, lng: -64.69, nodeId: 'NODE-OTHER', hasExif: true, label: 'Barcelona, VE' }
  ];
  const extras = mergeAtlasPointsWithCatalog(mapped, atlasPoints, { localNodeId: 'NODE-ME' });
  assert.equal(extras.length, 2);
  assert.equal(extras[0].id, 'IDU-3');
  assert.equal(extras[0].isOwn, true);
  assert.equal(extras[0].lat, 51.5);
  assert.equal(extras[0].lng, -0.12);
  assert.equal(extras[1].id, 'IDU-4');
  assert.equal(extras[1].isOwn, false);
  assert.equal(extras[1].isLightweightPoint, true);
});

test('v62: computeZoomProportionalSpread conserva anclaje y dispersión orgánica', () => {
  const spread = computeZoomProportionalSpread(12, 16.0);
  assert.equal(spread.length, 12);
  assert.deepEqual(spread[0], { dx: 0, dy: 0 });
  const unique = new Set(spread.map((o) => `${o.dx},${o.dy}`));
  assert.equal(unique.size, 12);
});

test('v62: worker filterFeedForViewer incluye atlasPoints bajo checkFichaEligibility e isWithinLocalShield sin break en limit', () => {
  const workerSrc = fs.readFileSync(new URL('../workers/ufi-index-worker.js', import.meta.url), 'utf8');
  const start = workerSrc.indexOf('function filterFeedForViewer(');
  assert.ok(start >= 0);
  const block = workerSrc.slice(start, start + 3000);
  assert.match(block, /checkFichaEligibility\(it\)/);
  assert.match(block, /isWithinLocalShield\(origin, viewer, radiusKm\)/);
  assert.match(block, /if \(items\.length < limit\)/);
  assert.doesNotMatch(block, /if \(items\.length >= limit\) break;/);
  assert.match(block, /atlasPoints\.push\(/);
  assert.match(block, /atlasPoints,/);
});
