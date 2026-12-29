import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATLAS_KNOWN_HUBS,
  parseValidAtlasCoord,
  resolveAtlasItemCoords,
  partitionAtlasItems,
  buildAtlasCollectionMarkers,
  normalizeAtlasEventRecord,
  mergeAtlasEvents,
  resolveAtlasFrameStyle,
  computeZoomProportionalSpread,
  clusterPointsByScreenGrid,
  resolveAtlasGalleryKey,
  countUniqueGalleries,
  computePresenceDotRadius,
  computeBalancedFocusView
} from '../src/domain/atlasPolicy.js';

test('Atlas: parseValidAtlasCoord rechaza null, vacío, Null Island (0,0) y redondea a 2 decimales', () => {
  assert.equal(parseValidAtlasCoord(null, null), null);
  assert.equal(parseValidAtlasCoord('', ''), null);
  assert.equal(parseValidAtlasCoord(0, 0), null);
  assert.equal(parseValidAtlasCoord(0.0005, -0.0005), null);
  assert.equal(parseValidAtlasCoord(95, -63), null);
  assert.equal(parseValidAtlasCoord(10, -200), null);

  const valid = parseValidAtlasCoord(10.22481, -64.71234);
  assert.deepEqual(valid, { lat: 10.22, lng: -64.71 });
});

test('Atlas: partitionAtlasItems no inventa (0,0) ni Caracas y excluye bloqueadas/menores/SVG', () => {
  const items = [
    {
      id: 'UF-OK-1',
      isUserUpload: true,
      omega: 0.72,
      dimensions: { control: 0 },
      sourceMetadata: { aiAnalyzedAt: '2026-12-28T20:00:00Z' },
      thumbnailUrl: 'data:image/jpeg;base64,ok1',
      geografia: { macro: { ciudad: 'Lechería', pais: 'Venezuela', lat: 10.22, lng: -64.71 } }
    },
    {
      id: 'UF-HUB-2',
      isUserUpload: false,
      omega: 0.65,
      dimensions: { control: 0 },
      sourceMetadata: { aiAnalyzedAt: '2026-12-28T20:00:00Z' },
      thumbnailUrl: 'data:image/jpeg;base64,ok2',
      geografia: { macro: { ciudad: 'Parroquia Maturín', pais: 'Venezuela', lat: null, lng: null } }
    },
    {
      id: 'UF-NO-LOC',
      isUserUpload: true,
      omega: 0.6,
      dimensions: { control: 0 },
      sourceMetadata: { aiAnalyzedAt: '2026-12-28T20:00:00Z' },
      thumbnailUrl: 'data:image/jpeg;base64,ok3',
      geografia: { macro: { ciudad: 'Aldea Desconocida', pais: 'Narnia', lat: null, lng: null } }
    },
    {
      id: 'UF-DOC',
      isUserUpload: true,
      omega: 0.5,
      dimensions: { control: 0.85 },
      sourceMetadata: { isSensitiveDocument: true },
      thumbnailUrl: 'data:image/jpeg;base64,doc',
      geografia: { macro: { ciudad: 'Maturín', lat: 9.75, lng: -63.18 } }
    },
    {
      id: 'UF-MINOR',
      isUserUpload: true,
      omega: 0.6,
      dimensions: { control: 0 },
      sourceMetadata: { containsMinor: true },
      thumbnailUrl: 'data:image/jpeg;base64,minor',
      geografia: { macro: { ciudad: 'Maturín', lat: 9.75, lng: -63.18 } }
    },
    {
      id: 'UF-SVG',
      isUserUpload: true,
      omega: 0.8,
      dimensions: { control: 0 },
      thumbnailUrl: 'data:image/svg+xml;utf8,<svg></svg>',
      geografia: { macro: { ciudad: 'Maturín', lat: 9.75, lng: -63.18 } }
    }
  ];

  assert.equal(resolveAtlasItemCoords(items[2], ATLAS_KNOWN_HUBS), null);
  const part = partitionAtlasItems(items, ATLAS_KNOWN_HUBS);
  assert.equal(part.mapped.length, 2);
  assert.equal(part.ownCount, 1);
  assert.equal(part.ufiCount, 1);
  assert.equal(part.unlocatedCount, 1);
  assert.equal(part.unlocatedItems.length, 1);
  assert.equal(part.unlocatedItems[0].id, 'UF-NO-LOC');
  assert.equal(part.excludedBlockedCount, 3);
  assert.equal(part.mapped[1].base.precision, 'city_hub');
});

test('Atlas: buildAtlasCollectionMarkers genera pines reales solo de colecciones activas con UF ubicadas', () => {
  const catalog = [
    {
      id: 'IDU-1',
      omega: 0.7,
      dimensions: { control: 0 },
      sourceMetadata: { aiAnalyzedAt: '2026-12-28T20:00:00Z' },
      thumbnailUrl: 'data:image/jpeg;base64,a',
      geografia: { macro: { ciudad: 'Lechería', pais: 'Venezuela', lat: 10.22, lng: -64.71 } }
    }
  ];
  const cols = [
    { id: 'CP-ACT', kind: 'CP', status: 'active', title: 'Costa', iduIds: ['IDU-1'], currentPriceUsd: 25 },
    { id: 'CP-SOLD', kind: 'CP', status: 'sold', title: 'Vendida', iduIds: ['IDU-1'] },
    { id: 'CP-REL', kind: 'CC', status: 'released_inactive', title: 'Liberada', iduIds: ['IDU-1'] },
    { id: 'CP-NOLOC', kind: 'CP', status: 'active', title: 'Sin GPS', iduIds: ['NO-EXISTE'] }
  ];
  const markers = buildAtlasCollectionMarkers(cols, catalog, ATLAS_KNOWN_HUBS);
  assert.equal(markers.length, 1);
  assert.equal(markers[0].collectionId, 'CP-ACT');
  assert.equal(markers[0].currentPriceUsd, 25);
  assert.equal(markers[0].macro.lat, 10.22);
});

test('Atlas: mergeAtlasEvents deduplica local + UFI, redondea macro y excluye pausados/cerrados/pagados', () => {
  const localConfigs = [
    { id: 'evt-1', kind: 'Concurso', title: 'Concurso Local', lat: 9.7468, lng: -63.1829, tags: ['agua'] },
    { id: 'evt-paused', kind: 'Evento', title: 'Pausado', paused: true, lat: 9.75, lng: -63.18 },
    { id: 'ad-paid', kind: 'Patrocinado', title: 'Anuncio comercial', lat: 9.75, lng: -63.18 }
  ];
  const globalUfiEvents = [
    { id: 'evt-1', kind: 'Concurso', title: 'Concurso UFI viejo', macro: { lat: 9.75, lng: -63.18 } },
    { id: 'evt-2', kind: 'Misión', title: 'Misión Global', macro: { ciudad: 'Caracas', lat: 10.481, lng: -66.902 } },
    { id: 'evt-3', kind: 'Evento', title: 'Evento sin coords' }
  ];

  const merged = mergeAtlasEvents({ localConfigs, globalUfiEvents });
  assert.equal(merged.allActiveEvents.length, 3);
  assert.equal(merged.mappedEvents.length, 2);
  assert.equal(merged.unmappedEvents.length, 1);

  const e1 = merged.mappedEvents.find((e) => e.id === 'evt-1');
  assert.equal(e1.title, 'Concurso Local');
  assert.equal(e1.macro.lat, 9.75);
  assert.equal(e1.macro.lng, -63.18);
  assert.equal(e1.geoExact, null);

  const norm = normalizeAtlasEventRecord({ title: 'Prueba', organizerRole: 'PI', lat: 0, lng: 0 });
  assert.equal(norm.organizerRole, 'PE');
  assert.equal(norm.macro.lat, null);
  assert.equal(norm.geoExact, null);
});

test('Atlas: resolveAtlasFrameStyle aplica prioridades exactas de marcos del mosaico', () => {
  const base = { id: 'X', isUserUpload: true, omega: 0.8, dimensions: { control: 0 } };
  assert.equal(resolveAtlasFrameStyle(base, { isSelected: true }).color, '#3B82F6');
  assert.equal(resolveAtlasFrameStyle({
    ...base,
    geografia: { macro: { source: 'exif_imagen' } },
    sourceMetadata: { fromCamera: true, capturedTimestampMs: 100000 }
  }, { vaultInstalledMs: 90000 }).color, '#F5B400');
  // Remote UFI photo captured with live camera + GPS keeps yellow frame even if viewer installed app later
  assert.equal(resolveAtlasFrameStyle({
    ...base,
    isUserUpload: false,
    geografia: { macro: { source: 'gps_dispositivo' } },
    sourceMetadata: { sourceChannel: 'camera', exifDateTimeOriginal: '2026-12-26T09:17:21' }
  }, { vaultInstalledMs: Date.parse('2026-12-30T00:00:00Z') }).color, '#F5B400');
  // Gallery IMG_* upload with embedded EXIF GPS stays RED (#EF4444), never yellow
  assert.equal(resolveAtlasFrameStyle({
    ...base,
    isUserUpload: true,
    geografia: { macro: { source: 'exif_imagen' } },
    sourceMetadata: { sourceChannel: 'camera', fromCamera: false }
  }, { vaultInstalledMs: 90000 }).color, '#EF4444');
  assert.equal(resolveAtlasFrameStyle({
    ...base,
    isUserUpload: false,
    geografia: { macro: { source: 'exif_imagen' } },
    sourceMetadata: { sourceChannel: 'camera', fromCamera: false }
  }, { vaultInstalledMs: 90000 }).color, '#EF4444');
  assert.equal(resolveAtlasFrameStyle({
    ...base,
    geografia: { macro: { source: 'exif_imagen' } }
  }).color, '#EF4444');
  assert.equal(resolveAtlasFrameStyle({
    ...base,
    sourceMetadata: { eventId: 'evt-1' }
  }).color, '#A855F7');
  assert.equal(resolveAtlasFrameStyle({
    ...base,
    burstGroupId: 'BURST-1'
  }).color, '#06B6D4');
  assert.equal(resolveAtlasFrameStyle(base).color, '#0B57D0');
  assert.equal(resolveAtlasFrameStyle({ ...base, isUserUpload: false }).color, '#007B83');
});

test('Atlas: computeZoomProportionalSpread y clusterPointsByScreenGrid escalan con el zoom', () => {
  const collapsed = computeZoomProportionalSpread(10, 12.5);
  assert.equal(collapsed.length, 1);
  assert.deepEqual(collapsed[0], { dx: 0, dy: 0 });

  const midSpread = computeZoomProportionalSpread(7, 14.5);
  const fullSpread = computeZoomProportionalSpread(7, 16.5);
  assert.equal(midSpread.length, 7);
  assert.deepEqual(fullSpread[0], { dx: 0, dy: 0 });
  assert.ok(Math.hypot(fullSpread[1].dx, fullSpread[1].dy) > Math.hypot(midSpread[1].dx, midSpread[1].dy));

  const entries = [
    { id: 'A', lat: 10.22, lng: -64.71 },
    { id: 'B', lat: 10.22, lng: -64.71 },
    { id: 'C', lat: 9.75, lng: -63.18 }
  ];
  const merged = clusterPointsByScreenGrid(entries, (e) => ({ x: e.lng * 2, y: e.lat * 2 }), 50);
  assert.equal(merged.length, 1);
  const split = clusterPointsByScreenGrid(entries, (e) => ({ x: e.lng * 200, y: e.lat * 200 }), 50);
  assert.equal(split.length, 2);
});

test('Atlas: resolveAtlasGalleryKey y countUniqueGalleries deduplican UF por galería', () => {
  assert.equal(countUniqueGalleries([]), 0);
  assert.equal(resolveAtlasGalleryKey({ isUserUpload: true }), 'self:local');
  assert.equal(resolveAtlasGalleryKey({ isUserUpload: false }), 'ufi:peer');
  assert.equal(resolveAtlasGalleryKey({ sourceMetadata: { ownerId: '  Owner-A ' }, nodeId: 'NODE-9' }), 'owner-a');
  assert.equal(resolveAtlasGalleryKey({ nodeId: 'NODE-B' }), 'node-b');

  const items = [
    { id: '1', sourceMetadata: { ownerId: 'owner-a' } },
    { id: '2', ownerId: 'OWNER-A' },
    { id: '3', sourceMetadata: { nodeId: 'node-2' } },
    { id: '4', nodeId: 'node-2' },
    { id: '5', isUserUpload: true },
    { id: '6', isUserUpload: true },
    { id: '7', isUserUpload: false }
  ];
  assert.equal(countUniqueGalleries(items), 4);
});

test('Atlas: computePresenceDotRadius escala proporcionalmente entre 2.6 y 5.0 px con clamping', () => {
  assert.deepEqual(computePresenceDotRadius(1.5), { radius: 2.6, strokeWidth: 0.8 });
  assert.deepEqual(computePresenceDotRadius(0.5), { radius: 2.6, strokeWidth: 0.8 });
  assert.deepEqual(computePresenceDotRadius(9.4), { radius: 5, strokeWidth: 1.3 });
  assert.deepEqual(computePresenceDotRadius(12), { radius: 5, strokeWidth: 1.3 });
  const mid = computePresenceDotRadius(6.5);
  assert.ok(mid.radius > 2.6 && mid.radius < 5);
  assert.ok(mid.strokeWidth >= 0.8 && mid.strokeWidth <= 1.3);
});

test('Atlas: resolveAtlasItemCoords usa galleryMacro como respaldo y rechaza (0,0)', () => {
  const fromGalleryCoords = resolveAtlasItemCoords({
    id: 'UF-G1',
    geografia: {
      macro: { lat: null, lng: null, ciudad: '' },
      galleryMacro: { lat: 10.18, lng: -64.69, ciudad: 'Lechería', pais: 'Venezuela' }
    }
  });
  assert.ok(fromGalleryCoords);
  assert.equal(fromGalleryCoords.precision, 'gallery_macro');
  assert.equal(fromGalleryCoords.lat, 10.18);
  assert.equal(fromGalleryCoords.lng, -64.69);

  const fromGalleryHub = resolveAtlasItemCoords({
    id: 'UF-G2',
    geografia: {
      macro: { lat: 0, lng: 0 },
      galleryMacro: { lat: null, lng: null, ciudad: 'Barcelona' }
    }
  });
  assert.ok(fromGalleryHub);
  assert.equal(fromGalleryHub.precision, 'gallery_hub');

  const noCoords = resolveAtlasItemCoords({
    id: 'UF-G3',
    geografia: {
      macro: { lat: 0, lng: 0 },
      galleryMacro: { lat: 0, lng: 0, ciudad: '' }
    }
  });
  assert.equal(noCoords, null);
});

test('Atlas: computeBalancedFocusView centra en el foco y escala zoom según dispersión real', () => {
  assert.equal(computeBalancedFocusView({ lat: 0, lng: 0 }, []), null);

  const single = computeBalancedFocusView({ lat: 10.18, lng: -64.69 }, [{ lat: 10.18, lng: -64.69 }]);
  assert.deepEqual(single.center, [-64.69, 10.18]);
  assert.equal(single.zoom, 9.2);

  const regional = computeBalancedFocusView(
    { lat: 10.18, lng: -64.69 },
    [{ lat: 10.18, lng: -64.69 }, { lat: 9.75, lng: -63.18 }]
  );
  assert.deepEqual(regional.center, [-64.69, 10.18]);
  assert.ok(regional.zoom >= 4.2 && regional.zoom <= 6.2);

  const globalView = computeBalancedFocusView(
    { lat: 10.18, lng: -64.69 },
    [{ lat: 10.18, lng: -64.69 }, { lat: 40.42, lng: -3.70 }]
  );
  assert.deepEqual(globalView.center, [-64.69, 10.18]);
  assert.equal(globalView.zoom, 3.4);
});
