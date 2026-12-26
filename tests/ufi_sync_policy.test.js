import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_HOME_SYNC_COOLDOWN_MS,
  shouldRunUfiSync,
  resolveSyncVersionParams
} from '../src/domain/ufiSyncPolicy.js';

test('ufiSyncPolicy: bloquea ejecuciones concurrentes (in-flight)', () => {
  assert.deepEqual(
    shouldRunUfiSync({ trigger: 'manual', inFlight: true, force: true }),
    { run: false, reason: 'in_flight' }
  );
  assert.deepEqual(
    shouldRunUfiSync({ trigger: 'home', inFlight: true }),
    { run: false, reason: 'in_flight' }
  );
});

test('ufiSyncPolicy: aplica enfriamiento de 20s únicamente al trigger home', () => {
  const t0 = 1_000_000;
  assert.equal(MIN_HOME_SYNC_COOLDOWN_MS, 20000);
  assert.deepEqual(
    shouldRunUfiSync({ trigger: 'home', nowMs: t0 + 5000, lastSyncAtMs: t0 }),
    { run: false, reason: 'cooldown' }
  );
  assert.deepEqual(
    shouldRunUfiSync({ trigger: 'home', nowMs: t0 + 20000, lastSyncAtMs: t0 }),
    { run: true, reason: 'home' }
  );
  assert.deepEqual(
    shouldRunUfiSync({ trigger: 'manual', nowMs: t0 + 1000, lastSyncAtMs: t0 }),
    { run: true, reason: 'manual' }
  );
  assert.deepEqual(
    shouldRunUfiSync({ trigger: 'home', nowMs: t0 + 1000, lastSyncAtMs: t0, force: true }),
    { run: true, reason: 'forced' }
  );
  assert.deepEqual(
    shouldRunUfiSync({ trigger: 'home', nowMs: t0, lastSyncAtMs: 0 }),
    { run: true, reason: 'home' }
  );
});

test('ufiSyncPolicy: conserva vf/va solo si el contexto coincide e invalida selectivamente', () => {
  const prev = {
    nodeUrl: 'https://ufi.example',
    viewerNodeId: 'NODE-a',
    radiusKm: 50,
    limit: 250,
    vf: 'f-1|NODE-a|caracas|50|250',
    va: 'a-1'
  };
  assert.deepEqual(
    resolveSyncVersionParams(prev, {
      nodeUrl: 'https://ufi.example',
      viewerNodeId: 'NODE-a',
      radiusKm: 50,
      limit: 250
    }),
    { vf: prev.vf, va: prev.va }
  );
  assert.deepEqual(
    resolveSyncVersionParams(prev, {
      nodeUrl: 'https://ufi.example',
      viewerNodeId: 'NODE-a',
      radiusKm: 50,
      limit: 250,
      invalidateFeed: true
    }),
    { vf: '', va: prev.va }
  );
  assert.deepEqual(
    resolveSyncVersionParams(prev, {
      nodeUrl: 'https://ufi.example',
      viewerNodeId: 'NODE-a',
      radiusKm: 50,
      limit: 250,
      invalidateAtlas: true
    }),
    { vf: prev.vf, va: '' }
  );
  assert.deepEqual(
    resolveSyncVersionParams(prev, {
      nodeUrl: 'https://ufi.example',
      viewerNodeId: 'NODE-b',
      radiusKm: 50,
      limit: 250
    }),
    { vf: '', va: '' }
  );
  assert.deepEqual(
    resolveSyncVersionParams(prev, {
      nodeUrl: 'https://ufi.example',
      viewerNodeId: 'NODE-a',
      radiusKm: 100,
      limit: 250
    }),
    { vf: '', va: '' }
  );
  assert.deepEqual(
    resolveSyncVersionParams(prev, {
      nodeUrl: 'https://other.example',
      viewerNodeId: 'NODE-a',
      radiusKm: 50,
      limit: 250
    }),
    { vf: '', va: '' }
  );
});
