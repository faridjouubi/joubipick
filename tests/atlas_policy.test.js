import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ATLAS_KNOWN_HUBS,
  parseValidAtlasCoord,
  resolveAtlasItemCoords,
  partitionAtlasItems,
  buildAtlasCollectionMarkers,
  normalizeAtlasEventRecord,
  mergeAtlasEvents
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
      thumbnailUrl: 'data:image/jpeg;base64,ok1',
      geografia: { macro: { ciudad: 'Lechería', pais: 'Venezuela', lat: 10.22, lng: -64.71 } }
    },
    {
      id: 'UF-HUB-2',
      isUserUpload: false,
      omega: 0.65,
      dimensions: { control: 0 },
      thumbnailUrl: 'data:image/jpeg;base64,ok2',
      geografia: { macro: { ciudad: 'Parroquia Maturín', pais: 'Venezuela', lat: null, lng: null } }
    },
    {
      id: 'UF-NO-LOC',
      isUserUpload: true,
      omega: 0.6,
      dimensions: { control: 0 },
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
  assert.equal(part.excludedBlockedCount, 3);
  assert.equal(part.mapped[1].base.precision, 'city_hub');
});

test('Atlas: buildAtlasCollectionMarkers genera pines reales solo de colecciones activas con UF ubicadas', () => {
  const catalog = [
    {
      id: 'IDU-1',
      omega: 0.7,
      dimensions: { control: 0 },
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
