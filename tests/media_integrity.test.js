import test from 'node:test';
import assert from 'node:assert/strict';

import { parseAiVisionPayload } from '../src/services/aiVision.js';
import {
  normalizeMediaType,
  detectContentOrigin,
  isEligibleForGreenFrame,
  applyQualityValuationAlignment,
  realignStoredUserItem,
  getNonPhotoWarningMeta,
  inspectImageBinaryForensics,
  detectFilenameOriginHint,
  isCanonicalAiResolution
} from '../src/domain/mediaIntegrity.js';

test('normalizeMediaType y parseAiVisionPayload preservan generada_ia con guion bajo', () => {
  assert.equal(normalizeMediaType('generada_ia'), 'generada_ia');
  assert.equal(normalizeMediaType('Generada IA'), 'generada_ia');
  assert.equal(normalizeMediaType('fotografía'), 'fotografia');

  const parsed = parseAiVisionPayload({
    tipo_medio: 'generada_ia',
    privacidad: { contiene_menor: false, es_documento_sensible: false },
    observacion: {
      descripcion_literal: 'Mujer estilo anime frente a máquina roja.',
      social: [{ termino: 'mujer', peso: 0.9 }],
      artistica: [{ termino: 'rojo', peso: 0.9 }],
      cultural: [{ termino: 'futurista', peso: 0.7 }]
    },
    dimensiones_propuestas: {
      social: 0.8, tecnica: 0.7, artistica: 0.9, comercial: 0.7, cultural: 0.7, opond: 0
    }
  });
  assert.equal(parsed.mediaType, 'generada_ia');
});

test('Caso busqueda (REG + anime/generada_ia): sin Marco Verde y valoración acotada', () => {
  const busquedaItem = {
    id: 'IDU-SHA-fd3125b20731e67c',
    isUserUpload: true,
    omega: 0.76,
    jpk: 16.51,
    vfUsd: 16.51,
    dimensions: { social: 0.79, tecnica: 0.68, artistica: 0.93, comercial: 0.61, cultural: 0.73, control: 0 },
    technicalBreakdown: { megapixels: 0.84, nitidez: 70, width: 1247, height: 675, antiCheatCapped: false },
    tags: [
      { termino: 'mujer', peso: 0.95 },
      { termino: 'animacion', peso: 0.9 },
      { termino: 'anime', peso: 0.9 },
      { termino: 'generada', peso: 0.82 },
      { termino: 'ia', peso: 0.82 }
    ],
    sourceMetadata: {
      aiAnalyzedAt: '2026-12-16T12:00:00Z',
      mediaType: '' // simula UF guardada antes de corregir normalizeAtomicTermLocal
    }
  };

  const origin = detectContentOrigin(busquedaItem);
  assert.equal(origin.mediaType, 'generada_ia');
  assert.equal(origin.isSyntheticOrNonPhoto, true);
  assert.equal(isEligibleForGreenFrame(busquedaItem), false);

  const aligned = applyQualityValuationAlignment(busquedaItem);
  assert.equal(aligned.qualityTier, 'REG');
  assert.ok(aligned.dimensions.comercial <= 0.40);
  assert.ok(aligned.omega <= 0.62);
  assert.ok(aligned.vfUsd <= 12.21);
  assert.equal(aligned.alignmentApplied, true);

  const migrated = realignStoredUserItem(busquedaItem);
  assert.ok(migrated.omega <= 0.62);
  assert.ok(migrated.vfUsd <= 12.21);
  assert.equal(migrated.sourceMetadata.mediaType, 'generada_ia');
  assert.equal(isEligibleForGreenFrame(migrated), false);
});

test('Marco Verde estricto: acepta fotografía real HD/HD+ con IA y rechaza STD, REG o generada_ia HD+', () => {
  const realHdPhoto = {
    id: 'IDU-REAL-HD',
    omega: 0.78,
    dimensions: { social: 0.8, tecnica: 0.76, artistica: 0.82, comercial: 0.74, cultural: 0.78, control: 0 },
    technicalBreakdown: { megapixels: 8.5, nitidez: 74, antiCheatCapped: false },
    tags: [{ termino: 'calle', peso: 0.9 }],
    sourceMetadata: { aiAnalyzedAt: '2026-12-16T12:00:00Z', mediaType: 'fotografia' }
  };
  assert.equal(isEligibleForGreenFrame(realHdPhoto), true);

  const stdPhoto = {
    ...realHdPhoto,
    id: 'IDU-REAL-STD',
    technicalBreakdown: { megapixels: 2.0, nitidez: 74, antiCheatCapped: false }
  };
  assert.equal(isEligibleForGreenFrame(stdPhoto), false);

  const hdPlusAiImage = {
    ...realHdPhoto,
    id: 'IDU-AI-HDPLUS',
    technicalBreakdown: { megapixels: 16.0, nitidez: 85, antiCheatCapped: false },
    dimensions: { ...realHdPhoto.dimensions, tecnica: 0.84 },
    sourceMetadata: { aiAnalyzedAt: '2026-12-16T12:00:00Z', mediaType: 'generada_ia' }
  };
  assert.equal(isEligibleForGreenFrame(hdPlusAiImage), false);
});

test('getNonPhotoWarningMeta genera pastilla de alerta para todo contenido no fotografico y null para foto real', () => {
  assert.equal(getNonPhotoWarningMeta({ sourceMetadata: { mediaType: 'fotografia' } }), null);

  const aiWarn = getNonPhotoWarningMeta({
    tags: [{ termino: 'anime', peso: 0.9 }, { termino: 'generada', peso: 0.8 }, { termino: 'ia', peso: 0.8 }]
  });
  assert.equal(aiWarn?.mediaType, 'generada_ia');
  assert.equal(aiWarn?.shortPill, 'IA · No foto');
  assert.equal(aiWarn?.pillBg, '#C2410C');

  const expectedTypes = [
    ['ilustracion', 'Ilustración'],
    ['captura', 'Captura'],
    ['grafico', 'Gráfico'],
    ['documento', 'Documento']
  ];
  for (const [mediaType, shortPill] of expectedTypes) {
    const warn = getNonPhotoWarningMeta({ sourceMetadata: { mediaType } });
    assert.equal(warn?.mediaType, mediaType);
    assert.equal(warn?.shortPill, shortPill);
    assert.equal(warn?.pillBg, '#B45309');
    assert.ok(warn?.message.length > 20);
  }
});

test('Capas 1+2+3: corrige Copilot_20260429_181518.png (1536x1024), detecta SketchUp render_3d y parsea render_3d en IA', () => {
  const copilotItem = {
    id: 'IDU-SHA-0d15bde6780d40a8',
    title: 'Copilot_20260429_181518',
    isUserUpload: true,
    omega: 0.6305,
    jpk: 12.52,
    vfUsd: 12.52,
    dimensions: { social: 0.77, tecnica: 0.75, artistica: 0.70, comercial: 0.79, cultural: 0.17, control: 0 },
    technicalBreakdown: { width: 1536, height: 1024, megapixels: 1.57, nitidez: 73, antiCheatCapped: false },
    tags: [{ termino: 'cocina', peso: 0.98 }, { termino: 'fotografia', peso: 0.82 }],
    sourceMetadata: {
      originalFilename: 'Copilot_20260429_181518.png',
      sourceChannel: 'device',
      aiAnalyzedAt: '2026-12-16T13:50:00Z',
      mediaType: 'fotografia'
    }
  };

  const origin = detectContentOrigin(copilotItem);
  assert.equal(origin.mediaType, 'generada_ia');
  assert.equal(origin.detectionSource, 'filename_forensics');
  assert.equal(getNonPhotoWarningMeta(copilotItem)?.shortPill, 'IA · No foto');

  const realigned = realignStoredUserItem(copilotItem);
  assert.ok(realigned.dimensions.comercial <= 0.45);
  assert.ok(realigned.omega <= 0.65);
  assert.equal(realigned.sourceMetadata.mediaType, 'generada_ia');

  // PNG anónimo con resolución canónica IA exacta 1536x1024
  assert.equal(isCanonicalAiResolution(1536, 1024), true);
  assert.equal(isCanonicalAiResolution(4000, 3000), false);
  const anonPngOrigin = detectContentOrigin({
    technicalBreakdown: { width: 1536, height: 1024 },
    sourceMetadata: { originalFilename: 'archivo_final.png', mediaType: 'fotografia' }
  });
  assert.equal(anonPngOrigin.mediaType, 'generada_ia');
  assert.equal(anonPngOrigin.detectionSource, 'canonical_ai_resolution');

  // Archivo SketchUp / Render 3D
  assert.equal(detectFilenameOriginHint('cocina_sketchup_v2.png')?.mediaType, 'render_3d');
  const sketchupWarn = getNonPhotoWarningMeta({ sourceMetadata: { originalFilename: 'cocina_sketchup_v2.png' } });
  assert.equal(sketchupWarn?.shortPill, 'Render · 3D');
  assert.equal(sketchupWarn?.pillBg, '#B45309');

  const parsedRender = parseAiVisionPayload({
    tipo_medio: 'render_3d',
    observacion: { descripcion_literal: 'Cocina arquitectónica renderizada en 3D.', social: [{ termino: 'cocina', peso: 0.9 }] },
    dimensiones_propuestas: { social: 0.7, tecnica: 0.7, artistica: 0.7, comercial: 0.6, cultural: 0.2, opond: 0 }
  });
  assert.equal(parsedRender.mediaType, 'render_3d');
});

function buildTestPngWithChunks(chunks) {
  const parts = [Uint8Array.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])];
  for (const { type, data } of chunks) {
    const payload = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    const header = new Uint8Array(8);
    new DataView(header.buffer).setUint32(0, payload.length, false);
    for (let i = 0; i < 4; i++) header[4 + i] = type.charCodeAt(i);
    const crc = new Uint8Array(4);
    parts.push(header, payload, crc);
  }
  const totalLen = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of parts) {
    out.set(p, pos);
    pos += p.length;
  }
  return out;
}

function buildTestJpegWithCameraExif(makeStr, modelStr) {
  const tiff = new Uint8Array(128);
  const tv = new DataView(tiff.buffer);
  // Big-endian TIFF "MM", magic 0x002A, IFD0 at 8
  tv.setUint16(0, 0x4D4D, false);
  tv.setUint16(2, 0x002A, false);
  tv.setUint32(4, 8, false);
  // IFD0: 2 entries (0x010F Make, 0x0110 Model)
  tv.setUint16(8, 2, false);
  const makeBytes = new TextEncoder().encode(`${makeStr}\0`);
  const modelBytes = new TextEncoder().encode(`${modelStr}\0`);
  const makeOff = 8 + 2 + 2 * 12 + 4;
  const modelOff = makeOff + makeBytes.length;

  // Entry 0: 0x010F Make, ASCII (2)
  tv.setUint16(10, 0x010F, false);
  tv.setUint16(12, 2, false);
  tv.setUint32(14, makeBytes.length, false);
  tv.setUint32(18, makeOff, false);

  // Entry 1: 0x0110 Model, ASCII (2)
  tv.setUint16(22, 0x0110, false);
  tv.setUint16(24, 2, false);
  tv.setUint32(26, modelBytes.length, false);
  tv.setUint32(30, modelOff, false);

  tiff.set(makeBytes, makeOff);
  tiff.set(modelBytes, modelOff);

  const app1Payload = new Uint8Array(6 + tiff.length);
  app1Payload.set(new TextEncoder().encode('Exif\0\0'), 0);
  app1Payload.set(tiff, 6);

  const jpeg = new Uint8Array(2 + 4 + app1Payload.length + 2);
  const jv = new DataView(jpeg.buffer);
  jv.setUint16(0, 0xFFD8, false);
  jv.setUint16(2, 0xFFE1, false);
  jv.setUint16(4, app1Payload.length + 2, false);
  jpeg.set(app1Payload, 6);
  jv.setUint16(jpeg.length - 2, 0xFFD9, false);
  return jpeg;
}

test('Capa 2 binaria: detecta C2PA / Microsoft Copilot en PNG y reconoce cámara EXIF física en JPEG', () => {
  const aiPng = buildTestPngWithChunks([
    { type: 'IHDR', data: new Uint8Array(13) },
    { type: 'tEXt', data: 'Software\0Microsoft Copilot' },
    { type: 'c2pa', data: 'trainedAlgorithmicMedia' },
    { type: 'IEND', data: new Uint8Array(0) }
  ]);
  const resAi = inspectImageBinaryForensics(aiPng, 'cocina_sin_prefijo.png');
  assert.equal(resAi.hasC2pa, true);
  assert.equal(resAi.forensicOrigin, 'generada_ia');
  assert.equal(resAi.hasCameraExif, false);

  const realJpeg = buildTestJpegWithCameraExif('Samsung', 'SM-S918B');
  const resCam = inspectImageBinaryForensics(realJpeg, '20260410_092217.jpg');
  assert.equal(resCam.hasCameraExif, true);
  assert.equal(resCam.cameraMake, 'Samsung');
  assert.equal(resCam.cameraModel, 'SM-S918B');
  assert.equal(resCam.forensicOrigin, '');
});
