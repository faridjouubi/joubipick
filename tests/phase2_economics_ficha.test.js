import test from 'node:test';
import assert from 'node:assert/strict';
import { computeValuation } from '../server/economics.js';
import { IDU } from '../src/domain/idu.js';
import {
  PORTABLE_FICHA_METADATA_VERSION,
  generateNodeKeyPair,
  buildPortableFicha,
  signPortableFicha,
  verifyPortableFicha
} from '../src/services/signedFicha.js';

test('Fase 2: Paridad 1 JPK = 1 USDT/USDC y Comercial Compartida al 9%', () => {
  const val = computeValuation({
    dimensions: { social: 0.8, tecnica: 0.9, artistica: 0.85, comercial: 0.5, cultural: 0.9, control: 0.05 },
    clusterKc: 1,
    totalImages: 0,
    users: 0
  });

  assert.equal(val.jpkToUsdt, 1.0);
  assert.equal(val.jpk, val.vfUsd);
  assert.ok(Math.abs(val.vfUsd - 15.0355) < 0.01);
  assert.ok(Math.abs(val.licenses.parcial.priceUsd - val.vfUsd * 0.09) < 0.001);
  assert.ok(Math.abs(val.licenses.contemplativa.priceUsd - val.vfUsd * 0.005) < 0.001);
  assert.equal(val.exclusiveLocked, false);
  assert.equal(val.licenses.total.available, true);
});

test('Fase 2: Bloqueo automático de licencia exclusiva tras venta previa no exclusiva', () => {
  const val = computeValuation({
    dimensions: { social: 0.8, tecnica: 0.9, artistica: 0.85, comercial: 0.5, cultural: 0.9, control: 0.0 },
    hasPriorNonExclusiveSale: true
  });

  assert.equal(val.exclusiveLocked, true);
  assert.equal(val.licenses.total.available, false);
  assert.equal(val.licenses.parcial.available, true);
  assert.equal(val.licenses.contemplativa.available, true);
  assert.equal(val.available, true);
});

test('Fase 2: Ficha JSON portable firmada (ECDSA P-256) y detección de alteraciones', async () => {
  const identity = await generateNodeKeyPair();
  assert.match(identity.nodeId, /^NODE-[0-9a-f]{14}$/);

  const ficha = buildPortableFicha({
    id: 'IDU-SHA-0123456789abcdef',
    fileHash: 'a'.repeat(64),
    perceptualHash: '0011223344556677',
    title: 'Paisaje Andino',
    omega: 0.78,
    jpk: 17.22,
    vfUsd: 17.22,
    tags: [{ termino: 'montana', peso: 0.92 }],
    geografia: { macro: { pais: 'Venezuela', ciudad: 'Mérida' }, geoExact: { lat: 8.6, lng: -71.1 } }
  }, { nodeId: identity.nodeId, version: 1 });

  // Privacidad forzada en ficha portable
  assert.equal(ficha.geografia.geoExact, null);
  assert.equal(ficha.reservedData.geoExact, null);
  assert.equal(ficha.licenses.parcial.phi, 0.09);

  const signed = await signPortableFicha(ficha, identity);
  const okRes = await verifyPortableFicha(signed);
  assert.equal(okRes.valid, true);

  // Alterar 1 solo campo invalida la firma
  const tampered = { ...signed, vfUsd: 999.99 };
  const badRes = await verifyPortableFicha(tampered);
  assert.equal(badRes.valid, false);
  assert.equal(badRes.reason, 'hash_alterado');
});

test('Fase 2: Ficha portable enriquecida (v2) preserva técnica/IA/fecha y aísla geoExact', async () => {
  const identity = await generateNodeKeyPair();
  const ficha = buildPortableFicha({
    id: 'IDU-SHA-fedcba9876543210',
    fileHash: 'b'.repeat(64),
    title: 'Plataforma en campo',
    omega: 0.72,
    jpk: 12.5,
    vfUsd: 12.5,
    technicalBreakdown: { width: 1032, height: 581, megapixels: 0.6, fileSizeBytes: 58368, nitidez: 65, rangoDinamico: 96, resolucion: 25, limpieza: 85 },
    sourceMetadata: {
      capturedOrIngestedDate: '2026-06-24',
      aiDescription: 'Vista aérea de plataforma en terreno rojizo.',
      aiIndustries: ['periodismo', 'política'],
      mediaType: 'foto_real',
      forensicSignals: ['exif_present'],
      secretLocalPath: 'C:/Users/Privado/foto.jpg'
    },
    geografia: { macro: { pais: 'Venezuela' }, geoExact: { lat: 9.7, lng: -63.1 } }
  }, { nodeId: identity.nodeId, version: 1 });

  assert.equal(ficha.metaVersion, PORTABLE_FICHA_METADATA_VERSION);
  assert.equal(ficha.technicalBreakdown.width, 1032);
  assert.equal(ficha.sourceMetadata.capturedOrIngestedDate, '2026-06-24');
  assert.deepEqual(ficha.sourceMetadata.aiIndustries, ['periodismo', 'política']);
  assert.equal(ficha.sourceMetadata.aiDescription, 'Vista aérea de plataforma en terreno rojizo.');
  assert.equal(ficha.sourceMetadata.mediaType, 'foto_real');
  assert.equal('secretLocalPath' in ficha.sourceMetadata, false);
  assert.equal(ficha.geografia.geoExact, null);
  assert.equal(ficha.reservedData.geoExact, null);

  const signed = await signPortableFicha(ficha, identity);
  assert.equal((await verifyPortableFicha(signed)).valid, true);

  const verticalFicha = buildPortableFicha({
    id: 'IDU-SHA-0011223344556677',
    fileHash: 'c'.repeat(64),
    title: 'Documento vertical',
    aspect: 0.72,
    baseW: 122,
    baseH: 170,
    technicalBreakdown: { width: 720, height: 1000, megapixels: 0.72 }
  }, { nodeId: identity.nodeId, version: 1 });
  assert.equal(verticalFicha.aspect, 0.72);
  assert.equal(verticalFicha.baseW, 122);
  assert.equal(verticalFicha.baseH, 170);

  const iduFromTb = new IDU({ id: 'IDU-V-1', technicalBreakdown: { width: 720, height: 1000 } });
  assert.ok(iduFromTb.baseW < iduFromTb.baseH);
  const iduFromAspect = new IDU({ id: 'IDU-V-2', aspect: 0.72 });
  assert.ok(iduFromAspect.baseW < iduFromAspect.baseH);
});
