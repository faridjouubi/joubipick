import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyImageQualityTier, formatImageDimensionsLine } from '../src/services/deviceVault.js';

test('Clasificación de calidad en 4 categorías (HD+ / HD / STD / REG) con doble candado', () => {
  const hdPlus = classifyImageQualityTier({
    dimensions: { tecnica: 0.86 },
    technicalBreakdown: { megapixels: 12.2, nitidez: 82, width: 4032, height: 3024, fileSizeBytes: 3_500_000 }
  });
  assert.equal(hdPlus.tier, 'HD+');

  const hd = classifyImageQualityTier({
    dimensions: { tecnica: 0.75 },
    technicalBreakdown: { megapixels: 6.0, nitidez: 70, width: 3000, height: 2000 }
  });
  assert.equal(hd.tier, 'HD');

  const std = classifyImageQualityTier({
    dimensions: { tecnica: 0.62 },
    technicalBreakdown: { megapixels: 1.5, nitidez: 60, width: 1440, height: 1080 }
  });
  assert.equal(std.tier, 'STD');

  // Doble candado: aunque tenga 16 MP, si la técnica es < 0.50 (borrosa/quemada) cae a REG
  const blurryLarge = classifyImageQualityTier({
    dimensions: { tecnica: 0.42 },
    technicalBreakdown: { megapixels: 16.0, nitidez: 25, width: 4608, height: 3456 }
  });
  assert.equal(blurryLarge.tier, 'REG');

  const small = classifyImageQualityTier({
    dimensions: { tecnica: 0.78 },
    technicalBreakdown: { megapixels: 0.4, nitidez: 80, width: 800, height: 500 }
  });
  assert.equal(small.tier, 'REG');
});

test('Formato legible de dimensiones reales y peso de archivo', () => {
  const line = formatImageDimensionsLine({ width: 4032, height: 3024, megapixels: 12.19, fileSizeBytes: 3_565_158 });
  assert.equal(line, '4032 × 3024 px · 12.19 MP · 3.40 MB');

  const lineKb = formatImageDimensionsLine({ width: 1280, height: 960, megapixels: 1.23, fileSizeBytes: 245_760 });
  assert.equal(lineKb, '1280 × 960 px · 1.23 MP · 240 KB');
});
