import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyCollectionComposition,
  evaluateCollectionEligibility,
  sortPoolForCollectionBuilder,
  computeCollectionEconomics,
  computeNextNegotiationAmount,
  createCommercialCollection,
  submitCollectionOffer,
  respondToCollectionOffer,
  loadCommercialCollections,
  buildActiveCollectionIndex,
  getCollectionNotifications,
  clearCollectionNotifications,
  SEED_GUIDE_COLLECTION_IDS,
  buildSeedGuideCollections,
  syncSeedGuideCollections,
  pruneOrphanCommercialCollections,
  filterExportableUserCollections,
  isCollectionOwnedByNode,
  mergeLocalAndGlobalCollections
} from '../src/services/collectionsEngine.js';
import { SEED_DATA } from '../src/domain/seed.js';
import { EVENTS_CONFIG_KEY } from '../src/services/billboardEngine.js';
import { buildNotificationsAndNewsFeed } from '../src/services/notificationsFeed.js';
import { evaluateFeatureAccess } from '../src/domain/profileAccess.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
}

test('Acceso exclusivo PP para crear/patrocinar CP y CC', () => {
  assert.equal(evaluateFeatureAccess('PI', 'createCollections').allowed, false);
  assert.equal(evaluateFeatureAccess('PE', 'createCollections').allowed, false);
  assert.equal(evaluateFeatureAccess('PP', 'createCollections').allowed, true);
});

test('Clasificación automática CP (propia vs tercero) y CC (multiautor)', () => {
  const ownA = { id: 'UF-1', isUserUpload: true, vfUsd: 10, singularity: 0.4 };
  const ownB = { id: 'UF-2', isUserUpload: true, vfUsd: 20, singularity: 0.6 };
  const extA = { id: 'UF-3', ownerId: 'autor-ana', vfUsd: 15, singularity: 0.8 };
  const extB = { id: 'UF-4', ownerId: 'autor-luis', vfUsd: 25, singularity: 0.8 };

  const cpOwn = classifyCollectionComposition([ownA, ownB], 'self:local');
  assert.equal(cpOwn.kind, 'CP');
  assert.equal(cpOwn.isOwnGalleryOnly, true);
  assert.equal(cpOwn.hasThirdPartyItems, false);

  const cpExt = classifyCollectionComposition([extA], 'self:local');
  assert.equal(cpExt.kind, 'CP');
  assert.equal(cpExt.isOwnGalleryOnly, false);
  assert.equal(cpExt.hasThirdPartyItems, true);

  const cc = classifyCollectionComposition([ownA, extA, extB], 'self:local');
  assert.equal(cc.kind, 'CC');
  assert.equal(cc.hasThirdPartyItems, true);
  assert.equal(cc.ownerKeys.length, 3);
});

test('Regla de UF 100% virgen, exclusividad de 1 colección y repulsión extrema en mosaico sin mutar IDU', () => {
  const virgin1 = { id: 'UF-V1', vfUsd: 12, omega: 0.8, tags: ['perro'] };
  const soldPrev = { id: 'UF-S1', vfUsd: 20, omega: 0.9, hasPriorNonExclusiveSale: true };
  const inCol = { id: 'UF-C1', vfUsd: 15, omega: 0.85 };
  const opondHigh = { id: 'UF-O1', vfUsd: 10, omega: 0.1, dimensions: { opond: 0.7 } };
  const virgin2 = { id: 'UF-V2', vfUsd: 18, omega: 0.75, tags: ['perro'] };

  const activeCols = [{ id: 'CC-PP-EXIST', status: 'active', expiresAtMs: Date.now() + 86400000, iduIds: ['UF-C1'] }];

  assert.equal(evaluateCollectionEligibility(virgin1, activeCols).eligible, true);
  assert.equal(evaluateCollectionEligibility(soldPrev, activeCols).code, 'already_sold');
  assert.equal(evaluateCollectionEligibility(inCol, activeCols).code, 'in_collection');
  assert.equal(evaluateCollectionEligibility(opondHigh, activeCols).code, 'opond_blocked');

  const inputPool = [soldPrev, virgin1, inCol, opondHigh, virgin2];
  const snapshot = JSON.stringify(inputPool);
  const repelled = sortPoolForCollectionBuilder(inputPool, activeCols);

  assert.deepEqual(repelled.map((x) => x.id), ['UF-V1', 'UF-V2', 'UF-S1', 'UF-C1', 'UF-O1']);
  assert.equal(JSON.stringify(inputPool), snapshot);
});

test('Piso protegido gradiente por singularidad promedio (20%–80% en terceros) y libre en galería propia del PP', () => {
  const lowSingThird = [
    { id: 'T1', ownerId: 'a1', vfUsd: 50, singularity: 0 },
    { id: 'T2', ownerId: 'a2', vfUsd: 50, singularity: 0 }
  ];
  const econLow = computeCollectionEconomics(lowSingThird, { licenseType: 'exclusiva', sponsorOwnerKey: 'self:local' });
  assert.equal(econLow.referenceTotalUsd, 100);
  assert.equal(econLow.avgSingularity, 0);
  assert.equal(econLow.floorPct, 0.2);
  assert.equal(econLow.protectedFloorUsd, 20);

  const midSingThird = [
    { id: 'T3', ownerId: 'a1', vfUsd: 50, singularity: 0.5 },
    { id: 'T4', ownerId: 'a2', vfUsd: 50, singularity: 0.5 }
  ];
  const econMid = computeCollectionEconomics(midSingThird, { licenseType: 'exclusiva', sponsorOwnerKey: 'self:local' });
  assert.equal(econMid.floorPct, 0.5);
  assert.equal(econMid.protectedFloorUsd, 50);

  const highSingThird = [
    { id: 'T5', ownerId: 'a1', vfUsd: 50, singularity: 1 },
    { id: 'T6', ownerId: 'a2', vfUsd: 50, singularity: 1 }
  ];
  const econHigh = computeCollectionEconomics(highSingThird, { licenseType: 'exclusiva', sponsorOwnerKey: 'self:local' });
  assert.equal(econHigh.floorPct, 0.8);
  assert.equal(econHigh.protectedFloorUsd, 80);

  const ownHigh = [
    { id: 'P1', isUserUpload: true, vfUsd: 50, singularity: 1 },
    { id: 'P2', isUserUpload: true, vfUsd: 50, singularity: 1 }
  ];
  const econOwn = computeCollectionEconomics(ownHigh, { licenseType: 'exclusiva', sponsorOwnerKey: 'self:local' });
  assert.equal(econOwn.kind, 'CP');
  assert.equal(econOwn.isOwnGalleryOnly, true);
  assert.equal(econOwn.floorPct, 0);
  assert.equal(econOwn.protectedFloorUsd, 0);
});

test('Regateo compuesto +10%/-10%, bloqueo por piso protegido, liquidación proporcional y notificaciones a todos', () => {
  globalThis.localStorage = createMemoryStorage();
  clearCollectionNotifications();

  const stepDown = computeNextNegotiationAmount(100, 'down', { protectedFloorUsd: 80 });
  assert.equal(stepDown.allowed, true);
  assert.equal(stepDown.amountUsd, 90);

  const stepUp = computeNextNegotiationAmount(90, 'up', { protectedFloorUsd: 80 });
  assert.equal(stepUp.allowed, true);
  assert.equal(stepUp.amountUsd, 99); // compuesto exacto sobre el total previo inmediato (90 * 1.10)

  const stepBlocked = computeNextNegotiationAmount(82, 'down', { protectedFloorUsd: 80 });
  assert.equal(stepBlocked.allowed, false);
  assert.equal(stepBlocked.amountUsd, 82);

  const items = [
    { id: 'UF-A1', ownerId: 'autor-maria', vfUsd: 60, singularity: 0.5, tags: ['perro', 'parque'] },
    { id: 'UF-A2', ownerId: 'autor-pedro', vfUsd: 40, singularity: 0.5, tags: ['perro', 'salto'] }
  ];

  const created = createCommercialCollection({
    title: 'Sesión canina parque',
    items,
    sponsorId: 'PP',
    sponsorName: 'CuradorPP',
    sponsorOwnerKey: 'self:local',
    durationDays: 20,
    licenseType: 'exclusiva',
    promoteInBillboard: true,
    curatorFeePct: 10
  });
  assert.equal(created.ok, true);
  assert.equal(created.collection.kind, 'CC');
  assert.ok(created.collection.id.startsWith('CC-CURADO-'));
  assert.equal(created.collection.protectedFloorUsd, 50);

  // Al crear se notifican PP y autores terceros incluidos
  const notifsAfterCreate = getCollectionNotifications();
  assert.ok(notifsAfterCreate.some((n) => n.targetRole === 'PP' && n.collectionId === created.collection.id));
  assert.ok(notifsAfterCreate.some((n) => n.targetRole === 'AUTHORS' && n.authorOwnerKeys.includes('autor-maria') && n.authorOwnerKeys.includes('autor-pedro')));

  // Oferta -10% -> $90.00
  const offer1 = submitCollectionOffer(created.collection.id, { buyerName: 'AgenciaX', direction: 'down' });
  assert.equal(offer1.ok, true);
  assert.equal(offer1.offeredUsd, 90);

  // PP acepta la oferta -> vende en $90 y liquida proporcionalmente (60% María, 40% Pedro)
  const settled = respondToCollectionOffer(created.collection.id, { action: 'accept', sponsorName: 'CuradorPP' });
  assert.equal(settled.ok, true);
  assert.equal(settled.collection.status, 'sold');
  assert.equal(settled.settlement.grossUsd, 90);
  assert.equal(settled.settlement.curatorFeeUsd, 9);
  assert.ok(settled.settlement.protocolCommissionUsd > 0);
  const maria = settled.settlement.authorPayouts.find((p) => p.ownerKey === 'autor-maria');
  const pedro = settled.settlement.authorPayouts.find((p) => p.ownerKey === 'autor-pedro');
  assert.equal(maria.sharePct, 60);
  assert.equal(pedro.sharePct, 40);
  assert.ok(maria.amountUsd > pedro.amountUsd);

  // Feed integrado en notificationsFeed refleja notificaciones de colección
  const feed = buildNotificationsAndNewsFeed({ profile: 'PP', allItems: items });
  assert.ok(feed.notifications.some((n) => n.actionType === 'openCollection' && n.collectionId === created.collection.id));

  // Al venderse, loadCommercialCollections marca sold y libera bloqueo de colección activa
  const reloaded = loadCommercialCollections();
  assert.equal(reloaded[0].status, 'sold');
  assert.equal(buildActiveCollectionIndex(reloaded).size, 0);

  delete globalThis.localStorage;
});

test('buildActiveCollectionIndex indexa UFs de colecciones activas y omite vendidas/expiradas', () => {
  const now = 1_700_000_000_000;
  const cols = [
    {
      id: 'CP-PP-ACT',
      kind: 'CP',
      title: 'Lote activo',
      status: 'active',
      currentPriceUsd: 45,
      referenceTotalUsd: 50,
      expiresAtMs: now + 86400000,
      iduIds: ['UF-1', 'UF-2']
    },
    {
      id: 'CC-PP-SOLD',
      kind: 'CC',
      title: 'Lote vendido',
      status: 'sold',
      currentPriceUsd: 90,
      referenceTotalUsd: 100,
      expiresAtMs: now + 86400000,
      iduIds: ['UF-3']
    },
    {
      id: 'CP-PP-EXP',
      kind: 'CP',
      title: 'Lote vencido',
      status: 'active',
      currentPriceUsd: 20,
      referenceTotalUsd: 20,
      expiresAtMs: now - 1000,
      iduIds: ['UF-4']
    }
  ];
  const idx = buildActiveCollectionIndex(cols, now);
  assert.equal(idx.size, 2);
  assert.equal(idx.get('UF-1').id, 'CP-PP-ACT');
  assert.equal(idx.get('UF-1').kind, 'CP');
  assert.equal(idx.get('UF-2').currentPriceUsd, 45);
  assert.equal(idx.has('UF-3'), false);
  assert.equal(idx.has('UF-4'), false);
});

test('Colecciones guía con 6/8 imágenes semilla, limpieza automática de huérfanos y exclusión en exportación', () => {
  globalThis.localStorage = createMemoryStorage();
  const guides = buildSeedGuideCollections(SEED_DATA);
  assert.equal(guides.length, 2);
  assert.deepEqual(guides.map((g) => g.id), [...SEED_GUIDE_COLLECTION_IDS]);
  assert.ok(guides.every((g) => g.isSeedGuide === true && g.kind === 'CC' && g.iduIds.length === 3));

  // Crea una colección real del usuario con valla y notificación, luego borra sus UFs
  const userColRes = createCommercialCollection({
    title: 'Lote temporal de prueba',
    items: [
      { id: 'UF-USER-1', isUserUpload: true, vfUsd: 10, singularity: 0.4 },
      { id: 'UF-USER-2', isUserUpload: true, vfUsd: 12, singularity: 0.6 }
    ],
    promoteInBillboard: true
  });
  assert.equal(userColRes.ok, true);
  const colId = userColRes.collection.id;

  // Evento ajeno a colecciones debe conservarse tras la poda
  const slidesBefore = JSON.parse(globalThis.localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
  slidesBefore.push({ id: 'evt-manual-keep', kind: 'Evento', title: 'Evento vigente' });
  globalThis.localStorage.setItem(EVENTS_CONFIG_KEY, JSON.stringify(slidesBefore));

  // Poda pasando solo las 8 semillas (las UF del usuario fueron borradas)
  const seedIds = new Set(SEED_DATA.map((s) => s.id));
  const pruneRes = pruneOrphanCommercialCollections(seedIds);
  assert.deepEqual(pruneRes.removedCollectionIds, [colId]);
  assert.equal(pruneRes.removedSlidesCount, 1);
  assert.ok(pruneRes.removedNotifsCount >= 1);

  const synced = syncSeedGuideCollections(SEED_DATA);
  assert.equal(synced.length, 2);
  assert.ok(!synced.some((c) => c.id === colId));

  // El evento manual no relacionado permanece en Valla
  const slidesAfter = JSON.parse(globalThis.localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
  assert.ok(slidesAfter.some((s) => s.id === 'evt-manual-keep'));
  assert.ok(!slidesAfter.some((s) => s.collectionId === colId));

  // filterExportableUserCollections excluye las guías semilla del respaldo del usuario
  assert.deepEqual(filterExportableUserCollections(synced, ['UF-USER-1']), []);

  // Colección histórica "carros (Vendida)" creada sobre semillas también se limpia al reconciliar con seedIds
  const legacyCarrosId = 'CC-PP-CARROS99';
  const prevCols = JSON.parse(globalThis.localStorage.getItem('joubipick_commercial_collections_v1'));
  prevCols.push({
    id: legacyCarrosId,
    kind: 'CC',
    title: 'carros',
    status: 'sold',
    iduIds: [SEED_DATA[0].id, SEED_DATA[2].id]
  });
  globalThis.localStorage.setItem('joubipick_commercial_collections_v1', JSON.stringify(prevCols));

  const pruneSoldSeed = pruneOrphanCommercialCollections(seedIds, { seedIds });
  assert.deepEqual(pruneSoldSeed.removedCollectionIds, [legacyCarrosId]);

  // clearAllNonGuide: true elimina incluso colecciones activas del usuario conservando las 2 guías
  const activeCol2 = createCommercialCollection({
    title: 'Lote activo a limpiar',
    items: [
      { id: 'UF-USER-3', isUserUpload: true, vfUsd: 8, singularity: 0.5 },
      { id: 'UF-USER-4', isUserUpload: true, vfUsd: 9, singularity: 0.5 }
    ]
  });
  assert.equal(activeCol2.ok, true);
  const clearAllRes = pruneOrphanCommercialCollections(new Set([...seedIds, 'UF-USER-3', 'UF-USER-4']), { clearAllNonGuide: true });
  assert.deepEqual(clearAllRes.removedCollectionIds, [activeCol2.collection.id]);
  const finalCols = loadCommercialCollections();
  assert.equal(finalCols.length, 2);
  assert.ok(finalCols.every((c) => c.isSeedGuide === true));

  delete globalThis.localStorage;
});

test('isCollectionOwnedByNode valida propiedad por sponsorNodeId y fallback legacy', () => {
  assert.equal(isCollectionOwnedByNode(null, 'NODE-A'), false);
  assert.equal(isCollectionOwnedByNode({ id: 'CC-G', isSeedGuide: true, sponsorNodeId: 'NODE-A' }, 'NODE-A'), false);
  assert.equal(isCollectionOwnedByNode({ id: 'CP-1', sponsorNodeId: 'NODE-A' }, 'NODE-A'), true);
  assert.equal(isCollectionOwnedByNode({ id: 'CP-1', sponsorNodeId: 'NODE-A' }, 'NODE-B'), false);
  assert.equal(isCollectionOwnedByNode({ id: 'CP-LEG', sponsorOwnerKey: 'self:local', isGlobalUfi: false }, 'NODE-A'), true);
  assert.equal(isCollectionOwnedByNode({ id: 'CP-REM', sponsorOwnerKey: 'self:local', isGlobalUfi: true }, 'NODE-A'), false);
});

test('mergeLocalAndGlobalCollections aísla remotos, elige el más reciente, protege sold y preserva miniaturas', () => {
  const localCols = [
    {
      id: 'CP-OWN-1',
      kind: 'CP',
      title: 'Petroleo y su gente',
      status: 'active',
      sponsorNodeId: 'NODE-JPK1',
      sponsorOwnerKey: 'self:local',
      updatedAtIso: '2026-12-23T10:00:00.000Z',
      currentPriceUsd: 4.56,
      itemSnapshots: [{ id: 'UF-1', title: 'Torre', thumbnailUrl: 'data:image/jpeg;base64,AAA' }],
      negotiation: { pendingOffer: null, rounds: [{ amountUsd: 4.56 }] }
    },
    {
      id: 'CP-SOLD-1',
      kind: 'CP',
      title: 'Lote vendido local',
      status: 'sold',
      sponsorNodeId: 'NODE-JPK1',
      sponsorOwnerKey: 'self:local',
      soldAtIso: '2026-12-23T11:00:00.000Z',
      updatedAtIso: '2026-12-23T11:00:00.000Z',
      currentPriceUsd: 12,
      itemSnapshots: [{ id: 'UF-2', title: 'Sol', thumbnailUrl: 'data:image/jpeg;base64,BBB' }]
    }
  ];

  const globalCols = [
    {
      id: 'CP-OWN-1',
      kind: 'CP',
      title: 'Petroleo y su gente',
      status: 'active',
      sponsorNodeId: 'NODE-JPK1',
      sponsorOwnerKey: 'self:local',
      updatedAtIso: '2026-12-23T12:00:00.000Z',
      currentPriceUsd: 4.10,
      itemSnapshots: [{ id: 'UF-1', title: 'Torre', thumbnailUrl: '' }],
      negotiation: { pendingOffer: { buyerName: 'JPK-2', amountUsd: 4.10 }, rounds: [{ amountUsd: 4.56 }, { amountUsd: 4.10 }] }
    },
    {
      id: 'CP-SOLD-1',
      kind: 'CP',
      title: 'Lote vendido local',
      status: 'active',
      sponsorNodeId: 'NODE-JPK1',
      sponsorOwnerKey: 'self:local',
      updatedAtIso: '2026-12-23T13:00:00.000Z',
      currentPriceUsd: 12,
      itemSnapshots: [{ id: 'UF-2', title: 'Sol', thumbnailUrl: '' }]
    },
    {
      id: 'CC-PEER-9',
      kind: 'CC',
      title: 'Costa remota',
      status: 'active',
      sponsorNodeId: 'NODE-JPK2',
      sponsorOwnerKey: 'self:local',
      updatedAtIso: '2026-12-23T14:00:00.000Z',
      currentPriceUsd: 25,
      itemSnapshots: [{ id: 'UF-9', title: 'Playa', thumbnailUrl: '' }]
    }
  ];

  const res = mergeLocalAndGlobalCollections(localCols, globalCols, 'NODE-JPK1');
  assert.equal(res.addedFromGlobal, 1);
  assert.ok(res.updatedFromGlobal >= 1);

  const ownMerged = res.merged.find((c) => c.id === 'CP-OWN-1');
  assert.equal(ownMerged.currentPriceUsd, 4.10);
  assert.equal(ownMerged.isGlobalUfi, false);
  assert.equal(ownMerged.itemSnapshots[0].thumbnailUrl, 'data:image/jpeg;base64,AAA');

  const soldMerged = res.merged.find((c) => c.id === 'CP-SOLD-1');
  assert.equal(soldMerged.status, 'sold');
  assert.equal(soldMerged.itemSnapshots[0].thumbnailUrl, 'data:image/jpeg;base64,BBB');

  const peerMerged = res.merged.find((c) => c.id === 'CC-PEER-9');
  assert.equal(peerMerged.isGlobalUfi, true);
  assert.equal(peerMerged.sponsorOwnerKey, 'remote:NODE-JPK2');
  assert.equal(isCollectionOwnedByNode(peerMerged, 'NODE-JPK1'), false);
});

test('pruneOrphanCommercialCollections conserva colecciones globales remotas si clearAllNonGuide es false', () => {
  globalThis.localStorage = createMemoryStorage();
  const seed = [
    {
      id: 'CP-REMOTE-KEEP',
      kind: 'CP',
      title: 'Colección remota sin UF local',
      status: 'active',
      isGlobalUfi: true,
      sponsorNodeId: 'NODE-OTHER',
      sponsorOwnerKey: 'remote:NODE-OTHER',
      iduIds: ['UF-NO-EXISTE-AQUI']
    },
    {
      id: 'CP-LOCAL-ORPHAN',
      kind: 'CP',
      title: 'Huérfana local',
      status: 'active',
      isGlobalUfi: false,
      sponsorOwnerKey: 'self:local',
      iduIds: ['UF-BORRADA']
    }
  ];
  globalThis.localStorage.setItem('joubipick_commercial_collections_v1', JSON.stringify(seed));

  const res = pruneOrphanCommercialCollections(new Set(['UF-OTRA']), { clearAllNonGuide: false });
  assert.deepEqual(res.removedCollectionIds, ['CP-LOCAL-ORPHAN']);
  const remaining = loadCommercialCollections();
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, 'CP-REMOTE-KEEP');

  delete globalThis.localStorage;
});
