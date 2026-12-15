import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAtomicTaxonomySummary,
  filterAiHubAdItems,
  isSvgPlaceholderThumbnail
} from '../src/services/aiVision.js';

const SAMPLE_ITEMS = [
  {
    id: 'IDU-1',
    tags: [['cafe', 0.95], ['mesa', 0.9], ['Cafe', 0.8], 'madera', { term: 'taza' }],
    atomicTagsCount: 24,
    dimensions: { social: 0.8, tecnica: 0.85, artistica: 0.7, comercial: 0.75, cultural: 0.4, control: 0 },
    sourceMetadata: { aiAnalyzedAt: '2026-12-10T10:00:00Z' }
  },
  {
    id: 'IDU-2',
    tags: ['cafe', 'calle', 'auto'],
    atomicTagsCount: 8,
    dimensions: { social: 0.6, tecnica: 0.5, artistica: 0.5, comercial: 0.4, cultural: 0.3, opond: 0.35 },
    sourceMetadata: { aiPrivacy: { contiene_menor: false, es_documento_sensible: false } }
  },
  {
    id: 'IDU-3',
    tags: ['nino', 'parque', 'arbol'],
    atomicTagsCount: 16,
    dimensions: { social: 0.7, tecnica: 0.7, artistica: 0.6, comercial: 0.2, cultural: 0.5, control: 0 },
    sourceMetadata: {
      aiAnalyzedAt: '2026-12-11T12:00:00Z',
      aiPrivacy: { contiene_menor: true, es_documento_sensible: false }
    }
  }
];

test('buildAtomicTaxonomySummary calcula cobertura IA, nube deduplicada y auditoría <15 / OPOND', () => {
  const summary = buildAtomicTaxonomySummary(SAMPLE_ITEMS, { maxTags: 10, lowTagThreshold: 15 });
  assert.equal(summary.totalItems, 3);
  assert.equal(summary.aiAnalyzedCount, 2);
  assert.equal(summary.pendingAiCount, 1);
  assert.equal(summary.coveragePct, 67);
  assert.equal(summary.avgTagsPerItem, 16);
  assert.deepEqual(summary.lowCoverageIds, ['IDU-2']);
  assert.deepEqual(summary.opondAlertIds, ['IDU-2', 'IDU-3']);
  assert.equal(summary.uniqueTagCount, 9);
  assert.equal(summary.topTags[0].term, 'cafe');
  assert.equal(summary.topTags[0].count, 2);
});

test('filterAiHubAdItems filtra correctamente por todos los estados del Centro Joubi AI', () => {
  assert.equal(filterAiHubAdItems(SAMPLE_ITEMS, 'all').length, 3);
  assert.deepEqual(filterAiHubAdItems(SAMPLE_ITEMS, 'ai').map((x) => x.id), ['IDU-1', 'IDU-3']);
  assert.deepEqual(filterAiHubAdItems(SAMPLE_ITEMS, 'pending').map((x) => x.id), ['IDU-2']);
  assert.deepEqual(filterAiHubAdItems(SAMPLE_ITEMS, 'low').map((x) => x.id), ['IDU-2']);
  assert.deepEqual(filterAiHubAdItems(SAMPLE_ITEMS, 'opond').map((x) => x.id), ['IDU-2', 'IDU-3']);
});

test('buildAtomicTaxonomySummary reconoce tags en español { termino, peso } y isSvgPlaceholderThumbnail detecta SVG', () => {
  const vaultItems = [
    {
      id: 'UF-ES-1',
      tags: [{ termino: 'cocina', peso: 0.9 }, { termino: 'horno', peso: 0.85 }, { termino: 'granito', peso: 0.8 }],
      thumbnailUrl: 'data:image/webp;base64,AAAA',
      dimensions: { control: 0 }
    },
    {
      id: 'UF-ES-2',
      tags: [{ termino: 'cocina', peso: 0.92 }, { termino: 'madera', peso: 0.8 }],
      thumbnailUrl: 'data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C/svg%3E',
      dimensions: { control: 0 }
    }
  ];

  const sum = buildAtomicTaxonomySummary(vaultItems);
  assert.equal(sum.uniqueTagCount, 4);
  assert.equal(sum.topTags[0].term, 'cocina');
  assert.equal(sum.topTags[0].count, 2);

  assert.equal(isSvgPlaceholderThumbnail(vaultItems[0]), false);
  assert.equal(isSvgPlaceholderThumbnail(vaultItems[1]), true);
  assert.equal(isSvgPlaceholderThumbnail('https://example.com/a.jpg'), false);
});
