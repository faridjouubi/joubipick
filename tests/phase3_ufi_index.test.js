import test from 'node:test';
import assert from 'node:assert/strict';
import { createSovereignServer } from '../server/index.js';
import { generateNodeKeyPair, buildPortableFicha, signPortableFicha } from '../src/services/signedFicha.js';
import {
  DEFAULT_UFI_NODE_URL,
  getUfiNodeConfig,
  validateSignedFichaForUfi,
  publishSignedFichaToUfi,
  fetchGlobalUfiFeed,
  mergeLocalAndGlobalCatalog
} from '../src/services/ufiIndex.js';

test('Fase 3: Configuración UFI por defecto usa Nodo Cloudflare activo y respeta autoPublish explícito', () => {
  const prevStorage = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  };
  try {
    const defCfg = getUfiNodeConfig();
    assert.equal(defCfg.nodeUrl, DEFAULT_UFI_NODE_URL);
    assert.equal(defCfg.autoPublish, true);

    store.set('joubipick_ufi_node_config_v1', JSON.stringify({ nodeUrl: '', autoPublish: false }));
    const overrideCfg = getUfiNodeConfig();
    assert.equal(overrideCfg.nodeUrl, DEFAULT_UFI_NODE_URL);
    assert.equal(overrideCfg.autoPublish, false);
  } finally {
    if (prevStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevStorage;
  }
});

test('Fase 3: Fusión multiusuario UFI y rechazo de copias externas (primer registro prevalece)', () => {
  const localUserA = [
    {
      id: 'IDU-SHA-1111111111111111',
      nodeId: 'NODE-aaaa1111111111',
      ownerId: 'NODE-aaaa1111111111',
      fileHash: '1'.repeat(64),
      perceptualHash: '0000000000000000',
      title: 'Foto original A'
    }
  ];

  const globalFeed = [
    // Foto legítima de Usuario B
    {
      id: 'IDU-SHA-2222222222222222',
      idu: 'IDU-SHA-2222222222222222',
      nodeId: 'NODE-bbbb2222222222',
      fileHash: '2'.repeat(64),
      perceptualHash: 'ffffffffffffffff',
      title: 'Foto original B'
    },
    // Intento de copia recomprimida de Usuario B sobre foto de Usuario A (hamming = 4 <= 5)
    {
      id: 'IDU-SHA-3333333333333333',
      idu: 'IDU-SHA-3333333333333333',
      nodeId: 'NODE-bbbb2222222222',
      fileHash: '3'.repeat(64),
      perceptualHash: '000000000000000f',
      title: 'Copia externa'
    }
  ];

  const res = mergeLocalAndGlobalCatalog(localUserA, globalFeed);
  assert.equal(res.addedFromGlobal, 1);
  assert.equal(res.conflictSkipped, 1);
  assert.equal(res.globalNodesCount, 2);
  assert.equal(res.merged.length, 2);
  assert.equal(res.merged[1].id, 'IDU-SHA-2222222222222222');
});

test('Fase 3: Rechazo de fichas manipuladas o con geoExact expuesto', async () => {
  const nodeA = await generateNodeKeyPair();
  const base = buildPortableFicha({
    id: 'IDU-SHA-aaaa0000aaaa0000',
    fileHash: 'a'.repeat(64),
    title: 'Prueba privacidad',
    omega: 0.7,
    jpk: 14.64,
    vfUsd: 14.64,
    sourceMetadata: { aiAnalyzedAt: '2026-12-28T20:00:00.000Z' }
  }, { nodeId: nodeA.nodeId });
  const signed = await signPortableFicha(base, nodeA);

  const ok = await validateSignedFichaForUfi(signed);
  assert.equal(ok.ok, true);

  const altered = { ...signed, vfUsd: 999 };
  const badSig = await validateSignedFichaForUfi(altered);
  assert.equal(badSig.ok, false);

  const leakedGeo = { ...signed, geografia: { macro: {}, geoExact: { lat: 10.1, lng: -66.9 } } };
  const badGeo = await validateSignedFichaForUfi(leakedGeo);
  assert.equal(badGeo.ok, false);
  assert.equal(badGeo.reason, 'geoExact_no_aislado');
});

test('Fase 3: Ciclo HTTP federado completo (/api/ufi/fichas + /api/ufi/feed) entre 2 nodos distintos', async () => {
  const { server } = createSovereignServer(undefined, { persistGallery: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const nodeA = await generateNodeKeyPair();
    const nodeB = await generateNodeKeyPair();

    const fichaA = await signPortableFicha(
      buildPortableFicha({
        id: 'IDU-SHA-1010101010101010',
        fileHash: '4'.repeat(64),
        perceptualHash: '1111222233334444',
        title: 'Captura Nodo A',
        omega: 0.72,
        jpk: 15.27,
        vfUsd: 15.27,
        sourceMetadata: { aiAnalyzedAt: '2026-12-28T20:00:00.000Z' }
      }, { nodeId: nodeA.nodeId }),
      nodeA
    );

    const fichaB = await signPortableFicha(
      buildPortableFicha({
        id: 'IDU-SHA-2020202020202020',
        fileHash: '5'.repeat(64),
        perceptualHash: 'aaaabbbbccccdddd',
        title: 'Captura Nodo B',
        omega: 0.81,
        jpk: 18.22,
        vfUsd: 18.22,
        sourceMetadata: { aiAnalyzedAt: '2026-12-28T20:00:00.000Z' }
      }, { nodeId: nodeB.nodeId }),
      nodeB
    );

    const pubA = await publishSignedFichaToUfi(fichaA, baseUrl);
    assert.equal(pubA.success, true);

    const pubB = await publishSignedFichaToUfi(fichaB, baseUrl);
    assert.equal(pubB.success, true);

    // Intento de Node B de sobrescribir el IDU de Node A -> rechazado 409
    const hijack = await signPortableFicha(
      buildPortableFicha({ id: 'IDU-SHA-1010101010101010', title: 'Hijack', omega: 0.65, sourceMetadata: { aiAnalyzedAt: '2026-12-28T20:00:00.000Z' } }, { nodeId: nodeB.nodeId }),
      nodeB
    );
    const pubHijack = await publishSignedFichaToUfi(hijack, baseUrl);
    assert.equal(pubHijack.success, false);
    assert.equal(pubHijack.error, 'external_copy_conflict');

    // Feed global verificado devuelve ambas UF de los 2 nodos
    const feed = await fetchGlobalUfiFeed(baseUrl);
    assert.equal(feed.connected, true);
    assert.equal(feed.uniqueNodes, 2);
    assert.equal(feed.items.length, 2);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
