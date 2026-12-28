import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/ufi-index-worker.js';
import {
  isBillboardLatticeSlot,
  validateBillboardLinkUrl,
  computeBillboardExpiresAtIso,
  isBillboardActiveAt,
  selectVisibleBillboardAssignments,
  mergeLocalAndGlobalBillboards
} from '../src/domain/billboardPolicy.js';
import { buildContextualBillboardSlides } from '../src/services/billboardEngine.js';
import {
  generateNodeKeyPair,
  signNodeActionPayload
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

test('billboardPolicy v56: cadencia 6x5, validación HTTPS, expiración y asignación 1/2 vallas', () => {
  assert.equal(isBillboardLatticeSlot(0, 0), false);
  assert.equal(isBillboardLatticeSlot(2, 1), true);
  assert.equal(isBillboardLatticeSlot(-4, -4), true);
  assert.equal(isBillboardLatticeSlot(3, 2), false);

  assert.equal(validateBillboardLinkUrl('').ok, true);
  assert.equal(validateBillboardLinkUrl('', { allowEmpty: false }).ok, false);
  assert.equal(validateBillboardLinkUrl('https://tienda.example.com/oferta').ok, true);
  assert.equal(validateBillboardLinkUrl('http://insecure.example.com').ok, false);
  assert.equal(validateBillboardLinkUrl('https://localhost:3000/test').ok, false);
  assert.equal(validateBillboardLinkUrl('https://127.0.0.1/test').ok, false);
  assert.equal(validateBillboardLinkUrl('javascript:alert(1)').ok, false);

  const nowMs = Date.parse('2026-12-28T00:00:00.000Z');
  const expIso = computeBillboardExpiresAtIso(15, nowMs);
  assert.equal(isBillboardActiveAt({ status: 'active', expiresAt: expIso }, nowMs), true);
  assert.equal(isBillboardActiveAt({ status: 'active', expiresAt: '2026-12-27T00:00:00.000Z' }, nowMs), false);
  assert.equal(isBillboardActiveAt({ status: 'paused', expiresAt: expIso }, nowMs), false);
  assert.equal(isBillboardActiveAt({ status: 'active', paused: true, expiresAt: expIso }, nowMs), false);

  const makeEntries = () => [
    { item: { id: 'a', isCommercialSlot: true }, sx: 100, sy: 100, dist: 200 },
    { item: { id: 'b', isCommercialSlot: true }, sx: 180, sy: 300, dist: 40 },
    { item: { id: 'c', isCommercialSlot: true }, sx: 999, sy: 100, dist: 10 }
  ];
  const slides = [{ id: 's0' }, { id: 's1' }, { id: 's2' }];

  const e1 = makeEntries();
  const w1 = selectVisibleBillboardAssignments(e1, { width: 400, height: 800, maxVisible: 1, slides, activeIndex: 0 });
  assert.equal(w1.length, 1);
  assert.equal(w1[0].entry.item.id, 'b');
  assert.equal(w1[0].slide.id, 's0');
  assert.equal(e1[0].item.isCommercialSlot, false);
  assert.equal(e1[2].item.isCommercialSlot, false);

  const e2 = makeEntries();
  const w2 = selectVisibleBillboardAssignments(e2, { width: 400, height: 800, maxVisible: 2, slides, activeIndex: 1 });
  assert.equal(w2.length, 2);
  assert.equal(w2[0].slide.id, 's1');
  assert.equal(w2[1].slide.id, 's2');
  assert.equal(e2[0].item.billboardSlide.id, 's2');
  assert.equal(e2[1].item.billboardSlide.id, 's1');
});

test('billboardPolicy v56: mergeLocalAndGlobalBillboards prioriza servidor y excluye retired', () => {
  const merged = mergeLocalAndGlobalBillboards(
    [
      { id: 'bb_1', kind: 'Patrocinado', title: 'Local viejo', status: 'active', updatedAt: '2026-12-28T01:00:00.000Z' },
      { id: 'bb_2', kind: 'Promoción', title: 'Retirado en server', status: 'active', updatedAt: '2026-12-28T01:00:00.000Z' },
      { id: 'evt_1', kind: 'Concurso', title: 'No debe entrar', status: 'active' }
    ],
    [
      { id: 'bb_1', kind: 'Patrocinado', title: 'Global nuevo', status: 'paused', updatedAt: '2026-12-28T02:00:00.000Z' },
      { id: 'bb_2', kind: 'Promoción', title: 'Retirado', status: 'retired', updatedAt: '2026-12-28T02:00:00.000Z' }
    ]
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].id, 'bb_1');
  assert.equal(merged[0].title, 'Global nuevo');
  assert.equal(merged[0].status, 'paused');
  assert.equal(merged[0].isGlobalUfi, true);
});

test('billboardEngine v56: deduplica, conserva coverImageUrl, integra colecciones y novedades y excluye vencidas/cerradas', () => {
  const nowMs = Date.parse('2026-12-28T12:00:00.000Z');
  const slides = buildContextualBillboardSlides({
    nowMs,
    globalBillboards: [
      { id: 'bb_live', kind: 'Patrocinado', title: 'Óptica Solar', status: 'active', linkUrl: 'https://optica.example.com', keywords: 'sol, playa', expiresAt: '2027-01-10T00:00:00.000Z', coverImageUrl: 'https://cdn.example.com/optica.webp' },
      { id: 'bb_exp', kind: 'Patrocinado', title: 'Vencida', status: 'active', expiresAt: '2026-12-01T00:00:00.000Z' }
    ],
    customConfigs: [
      { id: 'bb_live', kind: 'Patrocinado', title: 'Duplicada local', status: 'active' },
      { id: 'bb_local_only', kind: 'Promoción', title: 'Café Andino', status: 'active', keywords: 'cafe', linkUrl: 'https://cafe.example.com' },
      { id: 'evt_shared', kind: 'Concurso', title: 'Concurso Luz', status: 'active', coverImageUrl: 'https://cdn.example.com/luz.webp' },
      { id: 'valla_col_1', collectionId: 'col_1', kind: 'Patrocinado', title: 'Duplicada colección', status: 'active' }
    ],
    atlasEvents: [
      { id: 'evt_shared', kind: 'Concurso', title: 'Concurso Luz (Atlas)', status: 'active', coverImageUrl: 'https://cdn.example.com/luz.webp' },
      { id: 'evt_closed', kind: 'Concurso', title: 'Cerrado', status: 'closed' },
      { id: 'evt_atlas_2', kind: 'Investigación', title: 'Humedales 2026', status: 'active', coverImageUrl: 'https://cdn.example.com/humedal.webp', prizeType: 'non_money', keywords: 'agua, rio' }
    ],
    promotedCollections: [
      { id: 'col_1', kind: 'CC', title: 'Serie Costera', status: 'active', promoteInBillboard: true, iduIds: ['1', '2'], currentPriceUsd: 18.5, topKeywords: ['mar'], itemSnapshots: [{ thumbnailUrl: 'https://cdn.example.com/mar.webp' }] }
    ],
    publicNews: [
      { id: 'news_1', title: 'Nueva Guía Atlas', scope: 'Pública', actionType: 'openCatalog', isExample: false },
      { id: 'news_ex', title: 'Ejemplo viejo', scope: 'Ejemplo', actionType: 'openCatalog', isExample: true }
    ],
    activeTags: ['sol', 'mar']
  });

  const ids = slides.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, 'No debe haber IDs duplicados');
  assert.ok(ids.includes('bb_live'));
  assert.ok(!ids.includes('bb_exp'));
  assert.ok(!ids.includes('evt_closed'));
  assert.ok(ids.includes('valla_col_1'));
  assert.ok(ids.includes('news_1'));
  assert.ok(!ids.includes('news_ex'));

  const atlasSlide = slides.find((s) => s.id === 'evt_atlas_2');
  assert.ok(atlasSlide);
  assert.equal(atlasSlide.coverImageUrl, 'https://cdn.example.com/humedal.webp');
  assert.equal(atlasSlide.imageUrl, 'https://cdn.example.com/humedal.webp');
  const colSlide = slides.find((s) => s.id === 'valla_col_1');
  assert.equal(colSlide.action, 'openCollection');
  assert.equal(colSlide.kind, 'COLECCIÓN CC');
});

test('Worker v56: POST/GET /api/ufi/billboards firmado ECDSA, 0 KV.list(), preserva snapshot con events/collections', async () => {
  const kv = createMockKv();
  const env = { UFI_INDEX: kv };

  const ppNode = await generateNodeKeyPair();
  const otherNode = await generateNodeKeyPair();

  const origRandomValues = globalThis.crypto.getRandomValues.bind(globalThis.crypto);
  assert.ok(origRandomValues);

  // Sembrar snapshot atlas previo SIN campo billboards (retrocompatibilidad con prod)
  kv.seed('__snapshot_atlas_v1__', {
    version: 'a-legacy-1-1',
    updatedAt: '2026-12-27T00:00:00.000Z',
    events: [{ id: 'evt-old', kind: 'Evento', title: 'Previo', status: 'active', createdAt: '2026-12-27T00:00:00.000Z' }],
    collections: [{ id: 'col-old', kind: 'CP', title: 'Col Previa', status: 'active', updatedAtIso: '2026-12-27T00:00:00.000Z' }]
  });
  kv.seed('__snapshot_fichas_v1__', {
    version: 'f-legacy-0',
    updatedAt: '2026-12-27T00:00:00.000Z',
    totalGlobalAd: 0,
    items: []
  });

  // 1) Sin firma -> 401
  const noAuth = await worker.fetch(
    makeRequest('https://ufi.test/api/ufi/billboards', { method: 'POST', body: { title: 'Test' } }),
    env
  );
  assert.equal(noAuth.status, 401);

  // Helper para firmar con un nodo específico (sin depender de IndexedDB en Node)
  const signWithNode = async (node, payload) => {
    const issuedAt = new Date().toISOString();
    const full = { ...payload, nodeId: node.nodeId, issuedAt };
    const canonical = (v) => {
      if (v === null || typeof v !== 'object') return JSON.stringify(v);
      if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
      const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
      return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
    };
    const privKey = await crypto.subtle.importKey(
      'jwk',
      node.privateKeyJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign']
    );
    const sigBuf = await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      privKey,
      new TextEncoder().encode(canonical(full))
    );
    const signature = Buffer.from(new Uint8Array(sigBuf)).toString('base64');
    return { payload: full, signature, publicKeyJwk: node.publicKeyJwk };
  };

  // 2) Rol no PP -> 403
  const peSigned = await signWithNode(ppNode, {
    action: 'upsert_billboard',
    organizerRole: 'PE',
    kind: 'Patrocinado',
    title: 'Intento PE',
    linkUrl: 'https://example.com'
  });
  const peRes = await worker.fetch(
    makeRequest('https://ufi.test/api/ufi/billboards', { method: 'POST', body: peSigned }),
    env
  );
  assert.equal(peRes.status, 403);

  // 3) Enlace http:// inseguro -> 400
  const badUrlSigned = await signWithNode(ppNode, {
    action: 'upsert_billboard',
    organizerRole: 'PP',
    kind: 'Patrocinado',
    title: 'Enlace HTTP',
    linkUrl: 'http://inseguro.example.com'
  });
  const badUrlRes = await worker.fetch(
    makeRequest('https://ufi.test/api/ufi/billboards', { method: 'POST', body: badUrlSigned }),
    env
  );
  assert.equal(badUrlRes.status, 400);

  // 4) Creación válida por PP -> 201
  const createSigned = await signWithNode(ppNode, {
    action: 'upsert_billboard',
    id: 'bb_solar',
    organizerRole: 'PP',
    kind: 'Patrocinado',
    title: 'Óptica Solar Caracas',
    linkUrl: 'https://optica.example.com/promo',
    keywords: 'sol, playa, lentes',
    durationDays: 30,
    geoExact: null
  });
  const createRes = await worker.fetch(
    makeRequest('https://ufi.test/api/ufi/billboards', { method: 'POST', body: createSigned }),
    env
  );
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.success, true);
  assert.equal(created.billboard.id, 'bb_solar');
  assert.equal(created.billboard.status, 'active');

  // 5) GET /api/ufi/sync mantiene 0 KV.list() y 2 KV.get()
  kv.resetCounters();
  const syncRes = await worker.fetch(makeRequest('https://ufi.test/api/ufi/sync?limit=250'), env);
  const syncJson = await syncRes.json();
  assert.equal(kv.counters.lists, 0);
  assert.equal(kv.counters.gets, 2);
  assert.equal(syncJson.atlas.billboards.length, 1);
  assert.equal(syncJson.atlas.events.length, 1);
  assert.equal(syncJson.atlas.collections.length, 1);

  // 6) POST /api/ufi/events NO borra billboards del snapshot
  const evRes = await worker.fetch(
    makeRequest('https://ufi.test/api/ufi/events', {
      method: 'POST',
      body: {
        id: 'evt-new',
        kind: 'Concurso',
        title: 'Concurso Nuevo',
        nodeId: ppNode.nodeId,
        organizerRole: 'PE',
        geoExact: null
      }
    }),
    env
  );
  assert.equal(evRes.status, 201);
  const afterEvList = await (await worker.fetch(makeRequest('https://ufi.test/api/ufi/billboards'), env)).json();
  assert.equal(afterEvList.totalBillboards, 1);
  assert.equal(afterEvList.billboards[0].id, 'bb_solar');

  // 7) Otro nodo no puede pausar/retirar la valla -> 403
  const hijackSigned = await signWithNode(otherNode, {
    action: 'set_billboard_status',
    id: 'bb_solar',
    status: 'paused'
  });
  const hijackRes = await worker.fetch(
    makeRequest('https://ufi.test/api/ufi/billboards', { method: 'POST', body: hijackSigned }),
    env
  );
  assert.equal(hijackRes.status, 403);

  // 8) Nodo propietario pausa y luego retira -> 200 y sale del snapshot
  const pauseSigned = await signWithNode(ppNode, {
    action: 'set_billboard_status',
    id: 'bb_solar',
    status: 'paused'
  });
  const pauseRes = await worker.fetch(
    makeRequest('https://ufi.test/api/ufi/billboards', { method: 'POST', body: pauseSigned }),
    env
  );
  assert.equal(pauseRes.status, 200);
  assert.equal((await pauseRes.json()).billboard.status, 'paused');

  const retireSigned = await signWithNode(ppNode, {
    action: 'set_billboard_status',
    id: 'bb_solar',
    status: 'retired'
  });
  const retireRes = await worker.fetch(
    makeRequest('https://ufi.test/api/ufi/billboards', { method: 'POST', body: retireSigned }),
    env
  );
  assert.equal(retireRes.status, 200);
  const afterRetire = await (await worker.fetch(makeRequest('https://ufi.test/api/ufi/billboards'), env)).json();
  assert.equal(afterRetire.totalBillboards, 0);

  // Referencia para asegurar import limpio
  assert.equal(typeof signNodeActionPayload, 'function');
});
