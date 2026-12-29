import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/ufi-index-worker.js';
import {
  generateNodeKeyPair,
  buildPortableFicha,
  signPortableFicha
} from '../src/services/signedFicha.js';

function createMockKv() {
  const store = new Map();
  const counters = { gets: 0, puts: 0, lists: 0 };
  return {
    counters,
    resetCounters() {
      counters.gets = 0;
      counters.puts = 0;
      counters.lists = 0;
    },
    seed(key, value, metadata = {}) {
      store.set(key, { value: JSON.stringify(value), metadata });
    },
    async get(key, opts) {
      counters.gets++;
      const entry = store.get(key);
      if (!entry) return null;
      return opts?.type === 'json' ? JSON.parse(entry.value) : entry.value;
    },
    async put(key, value, opts) {
      counters.puts++;
      store.set(key, { value: String(value), metadata: opts?.metadata || {} });
    },
    async list({ prefix = '', limit = 1000 } = {}) {
      counters.lists++;
      const keys = [];
      for (const [name, entry] of store.entries()) {
        if (name.startsWith(prefix)) {
          keys.push({ name, metadata: entry.metadata });
          if (keys.length >= limit) break;
        }
      }
      return { keys, list_complete: true, cursor: undefined };
    }
  };
}

function makeRequest(url, { method = 'GET', body = null, cf = {} } = {}) {
  const init = { method };
  if (body !== null) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  const req = new Request(url, init);
  Object.defineProperty(req, 'cf', { value: cf, configurable: true });
  return req;
}

async function makeSignedFicha(node, overrides = {}) {
  const base = buildPortableFicha({
    id: overrides.id || 'IDU-SHA-test000000000001',
    fileHash: overrides.fileHash || 'a'.repeat(64),
    title: overrides.title || 'Flor silvestre',
    omega: 0.72,
    jpk: 12.5,
    vfUsd: 12.5,
    issuedAt: overrides.issuedAt || '2026-12-26T10:00:00.000Z',
    tags: overrides.tags || [{ termino: 'flor', dimension: 'arte', peso: 0.9 }],
    sourceMetadata: overrides.sourceMetadata || {},
    diffusionSettings: overrides.diffusionSettings || { visibilityScope: 'global_out_of_locality' },
    geografia: overrides.geografia || {
      macro: { ciudad: 'Caracas', pais: 'VE', lat: 10.5, lng: -66.9 },
      galleryMacro: { ciudad: 'Caracas', pais: 'VE', lat: 10.5, lng: -66.9 },
      geoExact: null
    }
  }, { nodeId: node.nodeId });
  if (overrides.geografia) {
    base.geografia = { ...base.geografia, ...overrides.geografia, geoExact: null };
  }
  if (overrides.issuedAt) base.issuedAt = overrides.issuedAt;
  if (overrides.tags) base.tags = overrides.tags;
  base.sourceMetadata = { aiAnalyzedAt: '2026-12-26T10:00:00.000Z', ...(base.sourceMetadata || {}), ...(overrides.sourceMetadata || {}) };
  return signPortableFicha(base, node);
}

test('Worker v7: snapshots coalescidos eliminan KV.list(), blindaje local funciona y batch escribe 1 snapshot', async () => {
  const kv = createMockKv();
  const env = { UFI_INDEX: kv };

  const ownerNode = await generateNodeKeyPair();
  const otherNode = await generateNodeKeyPair();

  const flowerFicha = await makeSignedFicha(ownerNode, {
    id: 'IDU-SHA-flor000000000001',
    fileHash: '1'.repeat(64),
    title: 'Flor morada',
    issuedAt: '2026-12-26T12:00:00.000Z',
    tags: [{ termino: 'flor', dimension: 'arte', peso: 0.95 }]
  });
  const peopleCaracasFicha = await makeSignedFicha(ownerNode, {
    id: 'IDU-SHA-pers000000000002',
    fileHash: '2'.repeat(64),
    title: 'Retrato urbano',
    issuedAt: '2026-12-26T11:00:00.000Z',
    sourceMetadata: { containsPeople: true },
    tags: [{ termino: 'persona', dimension: 'social', peso: 0.9 }],
    geografia: {
      macro: { ciudad: 'Caracas', pais: 'VE', lat: 10.5, lng: -66.9 },
      galleryMacro: { ciudad: 'Caracas', pais: 'VE', lat: 10.5, lng: -66.9 },
      geoExact: null
    }
  });

  kv.seed(`ficha:${flowerFicha.idu}`, flowerFicha);
  kv.seed(`ficha:${peopleCaracasFicha.idu}`, peopleCaracasFicha);
  kv.seed('event:evt-1', {
    id: 'evt-1',
    kind: 'Evento',
    title: 'Encuentro Atlas',
    status: 'active',
    paused: false,
    createdAt: '2026-12-26T09:00:00.000Z'
  });
  kv.seed('col:col-1', {
    id: 'col-1',
    kind: 'CP',
    title: 'Flores Caracas',
    status: 'active',
    sponsorNodeId: ownerNode.nodeId,
    updatedAtIso: '2026-12-26T09:30:00.000Z'
  });

  // 1) Health v7
  const hRes = await worker.fetch(makeRequest('https://ufi.test/api/ufi/health'), env);
  const hData = await hRes.json();
  assert.equal(hData.version, 'v7');

  // 2) Primer GET /api/ufi/sync inicializa ambos snapshots (bootstrap único)
  const caracasCf = { city: 'Caracas', latitude: 10.48, longitude: -66.9 };
  const madridCf = { city: 'Madrid', latitude: 40.41, longitude: -3.7 };
  const sync1Res = await worker.fetch(
    makeRequest(`https://ufi.test/api/ufi/sync?limit=250&viewerNodeId=${otherNode.nodeId}&radiusKm=50`, { cf: caracasCf }),
    env
  );
  const sync1 = await sync1Res.json();
  assert.equal(sync1.nodeVersion, 'ufi-index-v7');
  assert.equal(sync1.feed.unchanged, false);
  assert.equal(sync1.atlas.unchanged, false);
  assert.equal(sync1.feed.items.length, 1);
  assert.equal(sync1.feed.items[0].idu, flowerFicha.idu);
  assert.equal(sync1.feed.filteredLocalPeopleCount, 1);
  assert.equal(sync1.atlas.events.length, 1);
  assert.equal(sync1.atlas.collections.length, 1);

  // 3) Segundo GET /api/ufi/sync con vf/va vigentes: 0 lists, 2 gets, sin arrays pesados
  kv.resetCounters();
  const sync2Res = await worker.fetch(
    makeRequest(
      `https://ufi.test/api/ufi/sync?limit=250&viewerNodeId=${otherNode.nodeId}&radiusKm=50&vf=${encodeURIComponent(sync1.versions.feed)}&va=${encodeURIComponent(sync1.versions.atlas)}`,
      { cf: caracasCf }
    ),
    env
  );
  const sync2 = await sync2Res.json();
  assert.equal(kv.counters.lists, 0);
  assert.equal(kv.counters.gets, 2);
  assert.equal(sync2.feed.unchanged, true);
  assert.equal(sync2.atlas.unchanged, true);
  assert.equal(sync2.feed.items, undefined);
  assert.equal(sync2.atlas.collections, undefined);

  // 4) Blindaje local por espectador sobre el snapshot compartido (0 lists)
  kv.resetCounters();
  const ownerSync = await (await worker.fetch(
    makeRequest(`https://ufi.test/api/ufi/sync?limit=250&viewerNodeId=${ownerNode.nodeId}&radiusKm=50`, { cf: caracasCf }),
    env
  )).json();
  assert.equal(kv.counters.lists, 0);
  assert.equal(ownerSync.feed.items.length, 2);

  kv.resetCounters();
  const madridSync = await (await worker.fetch(
    makeRequest(`https://ufi.test/api/ufi/sync?limit=250&viewerNodeId=${otherNode.nodeId}&radiusKm=50`, { cf: madridCf }),
    env
  )).json();
  assert.equal(kv.counters.lists, 0);
  assert.equal(madridSync.feed.items.length, 2);
  assert.equal(madridSync.feed.filteredLocalPeopleCount, 0);

  // 5) POST /api/ufi/fichas/batch publica 2 fichas con 1 sola escritura de snapshot
  const batchA = await makeSignedFicha(otherNode, {
    id: 'IDU-SHA-batch00000000003',
    fileHash: '3'.repeat(64),
    title: 'Café',
    issuedAt: '2026-12-26T13:00:00.000Z',
    tags: [{ termino: 'cafe', dimension: 'uso', peso: 0.9 }]
  });
  const batchB = await makeSignedFicha(otherNode, {
    id: 'IDU-SHA-batch00000000004',
    fileHash: '4'.repeat(64),
    title: 'Montaña',
    issuedAt: '2026-12-26T13:05:00.000Z',
    tags: [{ termino: 'montana', dimension: 'lugar', peso: 0.9 }]
  });
  kv.resetCounters();
  const batchRes = await (await worker.fetch(
    makeRequest('https://ufi.test/api/ufi/fichas/batch', {
      method: 'POST',
      body: { fichas: [batchA, batchB] },
      cf: madridCf
    }),
    env
  )).json();
  assert.equal(batchRes.success, true);
  assert.equal(batchRes.nodeVersion, 'ufi-index-v7');
  assert.deepEqual(batchRes.accepted, [batchA.idu, batchB.idu]);
  assert.equal(batchRes.rejected.length, 0);
  // 1 sola escritura __snapshot_fichas_v1__ para todo el lote (0 escrituras ficha:* individuales)
  assert.equal(kv.counters.puts, 1);
  assert.equal(kv.counters.lists, 0);

  // Reenviar el mismo lote idéntico no consume escrituras KV (idempotencia)
  kv.resetCounters();
  const repeatBatchRes = await (await worker.fetch(
    makeRequest('https://ufi.test/api/ufi/fichas/batch', {
      method: 'POST',
      body: { fichas: [batchA, batchB] },
      cf: madridCf
    }),
    env
  )).json();
  assert.equal(repeatBatchRes.success, true);
  assert.deepEqual(repeatBatchRes.accepted, [batchA.idu, batchB.idu]);
  assert.equal(kv.counters.puts, 0);

  const afterBatch = await (await worker.fetch(
    makeRequest(
      `https://ufi.test/api/ufi/sync?limit=250&viewerNodeId=${otherNode.nodeId}&radiusKm=50&vf=${encodeURIComponent(sync1.versions.feed)}&va=${encodeURIComponent(sync1.versions.atlas)}`,
      { cf: caracasCf }
    ),
    env
  )).json();
  assert.equal(afterBatch.feed.unchanged, false);
  assert.equal(afterBatch.atlas.unchanged, true);
  assert.equal(afterBatch.feed.items.length, 3);

  // 6) POST /api/ufi/collections actualiza atlas; si preservedExisting=true no reescribe snapshot
  kv.resetCounters();
  const colRes = await (await worker.fetch(
    makeRequest('https://ufi.test/api/ufi/collections', {
      method: 'POST',
      body: {
        id: 'col-1',
        kind: 'CP',
        title: 'Flores Caracas Actualizada',
        status: 'active',
        updatedAtIso: '2026-12-26T14:00:00.000Z'
      }
    }),
    env
  )).json();
  assert.equal(colRes.success, true);
  assert.equal(colRes.nodeVersion, 'ufi-index-v7');
  assert.equal(kv.counters.puts, 2); // col:col-1 + __snapshot_atlas_v1__

  kv.resetCounters();
  const staleColRes = await (await worker.fetch(
    makeRequest('https://ufi.test/api/ufi/collections', {
      method: 'POST',
      body: {
        id: 'col-1',
        kind: 'CP',
        title: 'Versión vieja',
        status: 'active',
        updatedAtIso: '2026-12-26T08:00:00.000Z'
      }
    }),
    env
  )).json();
  assert.equal(staleColRes.preservedExisting, true);
  assert.equal(staleColRes.nodeVersion, 'ufi-index-v7');
  assert.equal(kv.counters.puts, 0);
});

test('Worker v7: POST /api/ufi/events acepta concursos globales sin GPS y rechaza (0,0)', async () => {
  const kv = createMockKv();
  const env = { UFI_INDEX: kv };

  const globalRes = await worker.fetch(
    makeRequest('https://ufi.test/api/ufi/events', {
      method: 'POST',
      body: {
        id: 'cmp_global_1',
        kind: 'Concurso',
        title: 'Concurso Global Luz Natural',
        organizerRole: 'PE',
        nodeId: 'NODE-a1b2c3d4e5f601',
        macro: { ciudad: 'Global', pais: '', lat: null, lng: null },
        geoExact: null
      }
    }),
    env
  );
  assert.equal(globalRes.status, 201);
  const globalJson = await globalRes.json();
  assert.equal(globalJson.success, true);
  assert.equal(globalJson.event.macro.lat, null);
  assert.equal(globalJson.event.macro.lng, null);
  assert.equal(globalJson.event.geoExact, null);

  const listJson = await (await worker.fetch(makeRequest('https://ufi.test/api/ufi/events'), env)).json();
  assert.equal(listJson.totalEvents, 1);
  assert.equal(listJson.events[0].id, 'cmp_global_1');

  const syncJson = await (await worker.fetch(makeRequest('https://ufi.test/api/ufi/sync'), env)).json();
  assert.equal(syncJson.atlas.events.length, 1);
  assert.equal(syncJson.atlas.events[0].id, 'cmp_global_1');

  const badCoordRes = await worker.fetch(
    makeRequest('https://ufi.test/api/ufi/events', {
      method: 'POST',
      body: {
        id: 'cmp_bad_00',
        kind: 'Concurso',
        title: 'Coordenada falsa',
        organizerRole: 'PE',
        nodeId: 'NODE-a1b2c3d4e5f601',
        macro: { ciudad: 'Global', pais: '', lat: 0, lng: 0 },
        geoExact: null
      }
    }),
    env
  );
  assert.equal(badCoordRes.status, 400);
  const badJson = await badCoordRes.json();
  assert.equal(badJson.error, 'invalid_macro_coords');
});
