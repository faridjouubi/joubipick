import test from 'node:test';
import assert from 'node:assert/strict';

import { parseAiVisionPayload } from '../src/services/aiVision.js';
import {
  normalizeMediaType,
  detectContentOrigin,
  isEligibleForGreenFrame,
  applyQualityValuationAlignment,
  realignStoredUserItem,
  getNonPhotoWarningMeta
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
