import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSemanticAssociativeSequence, organizeDirectionalPool } from '../src/domain/filters.js';
import { buildPortableFicha } from '../src/services/signedFicha.js';

function makeItem(id, tags, { omega = 0.6, city = 'Lecheria', region = 'Anzoategui' } = {}) {
  return {
    id,
    title: id,
    omega,
    thumbnailUrl: `https://example.com/${id}.jpg`,
    tags: tags.map(([termino, peso]) => ({ termino, peso })),
    geografia: { macro: { pais: 'Venezuela', region, ciudad: city } }
  };
}

test('organizeDirectionalPool keeps all locked search matches strictly in inner prefix slots', () => {
  const pool = [
    makeItem('flor-0', [['flor', 0.98], ['planta', 0.9], ['rosa', 0.8]]),
    makeItem('flor-1', [['flor', 0.92], ['jardin', 0.88]]),
    makeItem('flor-2', [['flor', 0.86], ['petalo', 0.84]]),
    makeItem('flor-3', [['flor', 0.82], ['hoja', 0.8]])
  ];
  for (let i = 0; i < 40; i++) {
    pool.push(makeItem(`other-${i}`, [['puerta', 0.9], ['madera', 0.85], ['vertical', 0.86], ['nitida', 0.86]]));
  }

  const ordered = organizeDirectionalPool(pool, { lockedPrefixCount: 4 });
  assert.equal(ordered[0].id, 'flor-0');
  const firstFourIds = new Set(ordered.slice(0, 4).map((it) => it.id));
  assert.deepEqual(firstFourIds, new Set(['flor-0', 'flor-1', 'flor-2', 'flor-3']));
});

test('buildSemanticAssociativeSequence clusters botanical neighbors ahead of noise-only matches', () => {
  const purpleFlower = makeItem('purple-flor', [
    ['flor', 0.98], ['planta', 0.95], ['hoja', 0.92], ['petalo', 0.9], ['jardin', 0.85],
    ['vertical', 0.86], ['nitida', 0.86], ['fotografia', 0.82], ['natural', 0.85]
  ]);
  const plantPhoto = makeItem('plant-1', [
    ['planta', 0.95], ['hoja', 0.92], ['jardin', 0.9], ['arbol', 0.88], ['botanica', 0.85]
  ], { city: 'Caracas', region: 'Distrito Capital' });
  const gardenPhoto = makeItem('garden-1', [
    ['jardin', 0.94], ['cesped', 0.9], ['parque', 0.88], ['vegetacion', 0.86], ['hoja', 0.8]
  ], { city: 'Valencia', region: 'Carabobo' });
  const selfieNoise = makeItem('selfie-noise', [
    ['persona', 0.98], ['retrato', 0.95], ['vertical', 0.86], ['nitida', 0.86],
    ['fotografia', 0.82], ['natural', 0.85], ['venezuela', 0.78], ['lecheria', 0.78]
  ]);
  const roomNoise = makeItem('room-noise', [
    ['cocina', 0.98], ['gabinete', 0.95], ['vertical', 0.86], ['nitida', 0.86],
    ['fotografia', 0.82], ['natural', 0.85], ['venezuela', 0.78], ['lecheria', 0.78]
  ]);

  const seq = buildSemanticAssociativeSequence(
    [purpleFlower],
    [purpleFlower, selfieNoise, roomNoise, plantPhoto, gardenPhoto]
  );

  assert.equal(seq[0].id, 'purple-flor');
  const firstThree = new Set(seq.slice(0, 3).map((it) => it.id));
  assert.deepEqual(firstThree, new Set(['purple-flor', 'plant-1', 'garden-1']));
});

test('buildPortableFicha preserves fromCamera, isPostInstallCapture and capturedTimestampMs', () => {
  const item = {
    id: 'IDU-CAM-1',
    title: 'Flor camara',
    omega: 0.55,
    available: true,
    vfUsd: 9.73,
    sourceMetadata: {
      sourceChannel: 'camera',
      fromCamera: true,
      isPostInstallCapture: true,
      capturedTimestampMs: 1798290999000,
      exifDateTimeOriginal: '2026-12-26T09:17:21'
    },
    geografia: { macro: { pais: 'Venezuela', source: 'gps_dispositivo', lat: 9.92, lng: -63.15 }, geoExact: null }
  };
  const ficha = buildPortableFicha(item, { nodeId: 'NODE-TEST' });
  assert.equal(ficha.sourceMetadata.fromCamera, true);
  assert.equal(ficha.sourceMetadata.isPostInstallCapture, true);
  assert.equal(ficha.sourceMetadata.capturedTimestampMs, 1798290999000);
  assert.equal(ficha.sourceMetadata.sourceChannel, 'camera');
  assert.equal(ficha.geografia.geoExact, null);

  // Gallery upload whose filename pattern yields sourceChannel='camera' must NOT become fromCamera=true
  const galleryFicha = buildPortableFicha({
    ...item,
    id: 'IDU-GAL-1',
    sourceMetadata: { sourceChannel: 'camera', fromCamera: false },
    geografia: { macro: { pais: 'Venezuela', source: 'exif_imagen', lat: 10.19, lng: -64.69 }, geoExact: null }
  }, { nodeId: 'NODE-TEST' });
  assert.equal(galleryFicha.sourceMetadata.fromCamera, undefined);
  assert.equal(galleryFicha.sourceMetadata.isPostInstallCapture, undefined);
});
