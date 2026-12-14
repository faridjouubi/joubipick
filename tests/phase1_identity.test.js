import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFileHash,
  deriveDeterministicIdu,
  computePerceptualHashFromRgba,
  hammingDistanceHex64,
  classifyDuplicateOrBurst,
  selectBurstRepresentative,
  applyBurstCollapseForMosaic
} from '../src/services/identity.js';

test('Fase 1: IDU determinístico derivado de H_orig (SHA-256)', async () => {
  const bytesA = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80]);
  const bytesSame = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80]);
  const bytesDiff = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 81]);

  const h1 = await computeFileHash(bytesA);
  const h2 = await computeFileHash(bytesSame);
  const h3 = await computeFileHash(bytesDiff);

  assert.equal(h1.length, 64);
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);

  const idu1 = deriveDeterministicIdu(h1);
  const idu2 = deriveDeterministicIdu(h2);
  const idu3 = deriveDeterministicIdu(h3);

  assert.match(idu1, /^IDU-SHA-[0-9a-f]{16}$/);
  assert.equal(idu1, idu2);
  assert.notEqual(idu1, idu3);
});

test('Fase 1: Huella perceptual dHash 64-bit y distancia de Hamming', () => {
  const rgba = new Uint8ClampedArray(9 * 8 * 4);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 9; x++) {
      const v = x * 28;
      const idx = (y * 9 + x) * 4;
      rgba[idx] = v;
      rgba[idx + 1] = v;
      rgba[idx + 2] = v;
      rgba[idx + 3] = 255;
    }
  }
  const h = computePerceptualHashFromRgba(rgba, 9, 8);
  assert.equal(h.length, 16);
  assert.equal(hammingDistanceHex64(h, h), 0);
  assert.equal(hammingDistanceHex64('0000000000000000', '000000000000000f'), 4);
  assert.equal(hammingDistanceHex64('0000000000000000', '00000000000000ff'), 8);
});

test('Fase 1: Clasificación de copias idénticas, derivadas, conflicto externo y ráfagas', () => {
  const existing = [
    {
      id: 'IDU-SHA-aaaaaaaaaaaaaaaa',
      ownerId: 'autor-1',
      fileHash: 'a'.repeat(64),
      perceptualHash: '0000000000000000',
      capturedAt: '2026-01-10T10:00:00Z'
    }
  ];

  // 1. Copia idéntica (mismos bytes, mismo autor)
  const c1 = classifyDuplicateOrBurst(
    { ownerId: 'autor-1', fileHash: 'a'.repeat(64), perceptualHash: '0000000000000000' },
    existing
  );
  assert.equal(c1.kind, 'identical_copy');

  // 2. Derivada recomprimida del mismo autor (hamming = 4 <= 5)
  const c2 = classifyDuplicateOrBurst(
    { ownerId: 'autor-1', fileHash: 'b'.repeat(64), perceptualHash: '000000000000000f' },
    existing
  );
  assert.equal(c2.kind, 'recompressed_derivative');

  // 3. Conflicto de copia de otro autor (hamming = 4 <= 5)
  const c3 = classifyDuplicateOrBurst(
    { ownerId: 'autor-2', fileHash: 'c'.repeat(64), perceptualHash: '000000000000000f' },
    existing
  );
  assert.equal(c3.kind, 'external_copy_conflict');

  // 4. Ráfaga del mismo autor (hamming = 8, dentro de 6..12 y misma ventana temporal)
  const c4 = classifyDuplicateOrBurst(
    { ownerId: 'autor-1', fileHash: 'd'.repeat(64), perceptualHash: '00000000000000ff', capturedAt: '2026-01-10T10:00:04Z' },
    existing
  );
  assert.equal(c4.kind, 'burst_series');
});

test('Fase 1: Regla fija de representante de ráfaga y colapso en mosaico', () => {
  const burstMembers = [
    { id: 'IDU-SHA-0000000000000002', burstGroupId: 'BURST-1', dimensions: { tecnica: 0.82 }, capturedAt: '2026-01-10T10:00:02Z' },
    { id: 'IDU-SHA-0000000000000001', burstGroupId: 'BURST-1', dimensions: { tecnica: 0.82 }, capturedAt: '2026-01-10T10:00:01Z' },
    { id: 'IDU-SHA-0000000000000003', burstGroupId: 'BURST-1', dimensions: { tecnica: 0.91 }, capturedAt: '2026-01-10T10:00:05Z' }
  ];

  // Gana mayor puntuación técnica (0.91)
  const rep1 = selectBurstRepresentative(burstMembers);
  assert.equal(rep1.id, 'IDU-SHA-0000000000000003');

  // Si la representante se vende en exclusiva, asume la siguiente (empate 0.82 -> gana más antigua)
  burstMembers[2].exclusiveSold = true;
  const rep2 = selectBurstRepresentative(burstMembers);
  assert.equal(rep2.id, 'IDU-SHA-0000000000000001');

  // Colapso para mosaico: 1 sola representante + excluye derivadas
  const catalog = [
    ...burstMembers,
    { id: 'IDU-SHA-deriv', isDerivative: true, dimensions: { tecnica: 0.99 } },
    { id: 'IDU-SHA-solo', dimensions: { tecnica: 0.70 } }
  ];
  const mosaic = applyBurstCollapseForMosaic(catalog);
  assert.equal(mosaic.length, 2);
  assert.equal(mosaic[0].id, 'IDU-SHA-0000000000000001');
  assert.equal(mosaic[0]._burstCount, 3);
  assert.equal(mosaic[1].id, 'IDU-SHA-solo');
});
