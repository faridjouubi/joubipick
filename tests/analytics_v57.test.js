import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DATA_DICTIONARY_VERSION,
  OPOND_RULE_VERSION,
  WEIGHTS_HASH,
  CANONICAL_ENTITIES,
  getCanonicalEntity
} from '../src/domain/dataDictionary.js';
import {
  ANALYTICS_OTHER_REGION_KEY,
  filterSafeAnalyticsUniverse,
  aggregateMacroGeography,
  computeGrowthRates,
  computePickUfiAnalytics,
  buildCipSystemAnalytics,
  buildVerifiableAnalyticsExport,
  sanitizeCsvCell
} from '../src/domain/analyticsEngine.js';
import worker from '../workers/ufi-index-worker.js';

function createMockKv(seed = {}) {
  const store = new Map(Object.entries(seed));
  const stats = { listCalls: 0, getCalls: 0, putCalls: 0 };
  return {
    stats,
    store,
    async get(key, opts) {
      stats.getCalls++;
      if (!store.has(key)) return null;
      const val = store.get(key);
      if (opts?.type === 'json') return typeof val === 'string' ? JSON.parse(val) : structuredClone(val);
      return typeof val === 'string' ? val : JSON.stringify(val);
    },
    async put(key, val) {
      stats.putCalls++;
      store.set(key, typeof val === 'string' ? val : JSON.stringify(val));
    },
    async delete(key) {
      store.delete(key);
    },
    async list() {
      stats.listCalls++;
      return { keys: [], list_complete: true };
    }
  };
}

function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(',')}]`;
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}

function bytesToBase64(bytes) {
  return Buffer.from(bytes).toString('base64');
}

async function makeSignedOwnerEnvelope(actionPayload) {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const pubJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const publicKeyJwk = { kty: 'EC', crv: pubJwk.crv, x: pubJwk.x, y: pubJwk.y };
  const envelope = { ...actionPayload, issuedAt: new Date().toISOString() };
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    pair.privateKey,
    new TextEncoder().encode(canonicalStringify(envelope))
  );
  return { publicKeyJwk, body: { envelope, signature: bytesToBase64(new Uint8Array(sig)) } };
}

test('dataDictionary: CP es Colección Personal y CC es Colección Colectiva', () => {
  assert.equal(DATA_DICTIONARY_VERSION, 'jp-dict-v1.0');
  assert.equal(OPOND_RULE_VERSION, 'opond-v1.0');
  assert.match(WEIGHTS_HASH, /^w6d-[0-9a-f]{8}$/);
  assert.equal(CANONICAL_ENTITIES.CP.name.es, 'Colección Personal');
  assert.equal(CANONICAL_ENTITIES.CC.name.es, 'Colección Colectiva');
  assert.equal(getCanonicalEntity('CP', 'en').name, 'Personal Collection');
  assert.equal(getCanonicalEntity('CC', 'pt').name, 'Coleção Coletiva');
});

test('analyticsEngine: excluye sensibles/OPOND>0.50/menores y aplica k>=5, >=3 nodos', () => {
  const items = [
    { id: '1', nodeId: 'A', city: 'Caracas', tags: ['playa'], dimensions: { opond: 0.1 } },
    { id: '2', nodeId: 'B', city: 'Caracas', tags: ['playa'], dimensions: { opond: 0.2 } },
    { id: '3', nodeId: 'C', city: 'Caracas', tags: ['playa'], dimensions: { opond: 0.0 } },
    { id: '4', nodeId: 'A', city: 'Caracas', tags: ['mar'], dimensions: { opond: 0.0 } },
    { id: '5', nodeId: 'B', city: 'Caracas', tags: ['mar'], dimensions: { opond: 0.0 } },
    { id: '6', nodeId: 'X', city: 'Pequena', tags: ['sol'], dimensions: { opond: 0.0 } },
    { id: '7', nodeId: 'X', city: 'Pequena', tags: ['sol'], dimensions: { opond: 0.0 } },
    { id: '8', nodeId: 'Z', city: 'Caracas', tags: ['doc'], sourceMetadata: { isSensitiveDocument: true } },
    { id: '9', nodeId: 'Z', city: 'Caracas', tags: ['kid'], sourceMetadata: { containsMinor: true } },
    { id: '10', nodeId: 'Z', city: 'Caracas', tags: ['high'], opondScore: 0.72 }
  ];

  const filtered = filterSafeAnalyticsUniverse(items);
  assert.equal(filtered.geoExact, null);
  assert.equal(filtered.safe.length, 7);
  assert.equal(filtered.excludedCount, 3);

  const geo = aggregateMacroGeography(filtered.safe);
  assert.equal(geo.geoExact, null);
  const caracas = geo.cells.find((c) => c.regionKey === 'Caracas');
  const other = geo.cells.find((c) => c.regionKey === ANALYTICS_OTHER_REGION_KEY);
  assert.ok(caracas && caracas.ufCount === 5 && caracas.uniqueNodesCount === 3);
  assert.ok(other && other.ufCount === 2 && other.suppressed === true && other.suppressedCellsCount === 1);
});

test('analyticsEngine: TC_disc/TC_log y pick-UFI en 2 ejes no anulan términos globales', () => {
  const g = computeGrowthRates(12, 10, 1);
  assert.equal(g.tcDisc, 0.2);
  assert.ok(Math.abs(g.tcLog - Math.log(13 / 11)) < 1e-4);

  const uniformItems = [
    { id: '1', nodeId: 'A', city: 'R1', tags: ['global'] },
    { id: '2', nodeId: 'B', city: 'R1', tags: ['global'] },
    { id: '3', nodeId: 'C', city: 'R1', tags: ['global'] },
    { id: '4', nodeId: 'A', city: 'R1', tags: ['global'] },
    { id: '5', nodeId: 'B', city: 'R1', tags: ['global'] },
    { id: '6', nodeId: 'A', city: 'R2', tags: ['global'] },
    { id: '7', nodeId: 'B', city: 'R2', tags: ['global'] },
    { id: '8', nodeId: 'C', city: 'R2', tags: ['global'] },
    { id: '9', nodeId: 'A', city: 'R2', tags: ['global'] },
    { id: '10', nodeId: 'B', city: 'R2', tags: ['global'] }
  ];
  const pick = computePickUfiAnalytics(uniformItems);
  const globalTerm = pick.find((r) => r.term === 'global');
  assert.ok(globalTerm);
  assert.equal(globalTerm.globalPrevalence, 1);
  assert.equal(globalTerm.territorialConcentration, 0, 'Un término distribuido uniformemente debe tener concentración 0 sin anular su prevalencia');
});

test('analyticsEngine: exportación verificable JSON/CSV con manifestHash y CSV anti-inyección', async () => {
  assert.equal(sanitizeCsvCell('=CMD|calc'), `"'=CMD|calc"`);
  const report = buildCipSystemAnalytics({
    allItems: [{ id: '1', nodeId: 'A', city: 'R1', tags: ['cafe'] }],
    collections: [{ id: 'c1', kind: 'CP' }, { id: 'c2', kind: 'CC' }],
    horizonDays: 30
  });
  const jsonExp = await buildVerifiableAnalyticsExport(report, { format: 'json' });
  const csvExp = await buildVerifiableAnalyticsExport(report, { format: 'csv' });
  assert.match(jsonExp.manifestHash, /^[0-9a-f]{64}$/);
  assert.equal(jsonExp.manifestHash.length, 64);
  assert.ok(csvExp.content.includes('cp_personal'));
  assert.ok(csvExp.content.includes('cc_collective'));
  assert.ok(csvExp.content.includes('manifest_hash'));
});

test('Worker CIP: auth OWNER requerida, scheduled idempotente y sync v7 intacto (0 list, 2 get)', async () => {
  const { publicKeyJwk, body } = await makeSignedOwnerEnvelope({ action: 'cip_snapshot' });
  const kv = createMockKv({
    __snapshot_fichas_v1__: {
      version: 'f-1',
      items: [
        { id: '1', nodeId: 'NODE-1', city: 'Lima', tags: ['mar'], qualityLabel: 'HD' },
        { id: '2', nodeId: 'NODE-2', city: 'Lima', tags: ['mar'], opondScore: 0.88 }
      ]
    },
    __snapshot_atlas_v1__: {
      version: 'a-1',
      events: [{ id: 'ev1' }],
      collections: [{ id: 'c1', kind: 'CP' }, { id: 'c2', kind: 'CC' }],
      billboards: []
    }
  });
  const env = { UFI_INDEX: kv, __testOwnerPublicKeyJwk: publicKeyJwk };

  // 1) Sin firma -> 401
  const unauthRes = await worker.fetch(new Request('https://w.test/api/analytics/cip/history', { method: 'POST', body: '{}' }), env);
  assert.equal(unauthRes.status, 401);

  // 2) Sellar corte con firma OWNER -> 200 y guarda __analytics_daily_v1__
  const snapRes = await worker.fetch(new Request('https://w.test/api/analytics/cip/snapshot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }), env);
  assert.equal(snapRes.status, 200);
  const snapJson = await snapRes.json();
  assert.equal(snapJson.success, true);
  assert.equal(snapJson.snapshot.ufCount, 1);
  assert.equal(snapJson.snapshot.opondBlockedCount, 1);
  assert.equal(snapJson.snapshot.cpCount, 1);
  assert.equal(snapJson.snapshot.ccCount, 1);
  assert.equal(snapJson.snapshot.weightsHash, WEIGHTS_HASH);
  assert.equal(snapJson.snapshot.geoExact, null);
  assert.match(snapJson.snapshot.manifestHash, /^[0-9a-f]{64}$/);

  // 3) scheduled() no sobreescribe un día ya sellado
  const putsBefore = kv.stats.putCalls;
  await worker.scheduled({}, env, { waitUntil: (p) => p });
  assert.equal(kv.stats.putCalls, putsBefore, 'scheduled() debe ser idempotente si el corte de hoy ya existe');

  // 4) GET /api/ufi/sync mantiene invariante v7: 0 KV.list(), 2 KV.get()
  kv.stats.listCalls = 0;
  kv.stats.getCalls = 0;
  const syncRes = await worker.fetch(new Request('https://w.test/api/ufi/sync?vf=none&va=none'), env);
  assert.equal(syncRes.status, 200);
  assert.equal(kv.stats.listCalls, 0);
  assert.equal(kv.stats.getCalls, 2);
});

test('Hardening CSP y cero clases .ad- en los nuevos módulos de analítica', () => {
  const headers = fs.readFileSync('public/_headers', 'utf8');
  assert.ok(headers.includes('Content-Security-Policy:'));
  assert.ok(headers.includes('X-Content-Type-Options: nosniff'));
  const css = fs.readFileSync('src/ui/modals.css', 'utf8');
  assert.equal(/\.ad-[a-zA-Z0-9_-]+/.test(css), false, 'modals.css no debe contener clases .ad-*');
  assert.ok(css.includes('.jp-analytics-modal'));
});
