import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BILLBOARD_FREQ_SEC,
  DEFAULT_MAX_VISIBLE_BILLBOARDS,
  buildContextualBillboardSlides,
  evaluateDestinationTrust,
  buildContestComparativeRanking,
  recordBillboardImpression,
  recordBillboardClick,
  formatMetricsReport,
  encodeSharedEventHash,
  decodeSharedEventHash
} from '../src/services/billboardEngine.js';

test('Valla comercial: valores por defecto (5 s, 1 valla) y rotación contextual 2:1:1 con etiqueta PATROCINADO', () => {
  assert.equal(DEFAULT_BILLBOARD_FREQ_SEC, 5);
  assert.equal(DEFAULT_MAX_VISIBLE_BILLBOARDS, 1);

  const slides = buildContextualBillboardSlides({
    customConfigs: [
      { id: 'c_auto', kind: 'Comercial', title: 'Repuestos 4x4', keywords: 'camioneta, auto', linkUrl: 'https://tienda4x4.example.com' },
      { id: 'c_cafe', kind: 'Patrocinado', title: 'Tostadores Andinos', keywords: 'cafe, taza, cafeteria', linkUrl: 'https://cafe.example.com' },
      { id: 'c_agua', kind: 'Concurso', title: 'Agua y Lagos 2026', keywords: 'agua, lago, represa', rules: 'Solo fotos propias.' }
    ],
    activeTags: ['cafe', 'taza']
  });

  // La campaña contextual de café debe subir al primer lugar y etiquetarse PATROCINADO
  assert.equal(slides[0].id, 'c_cafe');
  assert.equal(slides[0].kind, 'PATROCINADO');
  assert.equal(slides[0].action, 'previewExternal');
  // Proporción 2 patrocinados : 1 concurso : 1 difusión
  assert.equal(slides[1].kind, 'PATROCINADO');
  assert.equal(slides[2].kind, 'Concurso');
  assert.equal(slides[3].kind, 'JOUBIPICK');
});

test('Valla comercial: verificación de confiabilidad de destino y atribución UTM limpia', () => {
  const safe = evaluateDestinationTrust('https://cafe.example.com/tienda', 'c_cafe');
  assert.equal(safe.valid, true);
  assert.equal(safe.isHttps, true);
  assert.equal(safe.host, 'cafe.example.com');
  assert.equal(safe.warnings.length, 0);
  assert.ok(safe.safeUrl.includes('utm_source=joubipick'));
  assert.ok(safe.safeUrl.includes('utm_medium=valla'));

  const insecure = evaluateDestinationTrust('http://bit.ly/demo', 'demo');
  assert.equal(insecure.isHttps, false);
  assert.ok(insecure.warnings.length >= 2);
});

test('Valla comercial: evaluación comparativa de fichas para patrocinante y reporte anónimo', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  };

  recordBillboardImpression('c_cafe');
  recordBillboardImpression('c_cafe');
  recordBillboardClick('c_cafe');
  const report = formatMetricsReport([{ id: 'c_cafe', kind: 'PATROCINADO', title: 'Tostadores Andinos' }]);
  assert.ok(report.includes('Impresiones: 2'));
  assert.ok(report.includes('Clics: 1'));
  assert.ok(report.includes('CTR: 50.0%'));

  const ranking = buildContestComparativeRanking(
    { id: 'c_agua', keywords: ['lago', 'represa'] },
    [
      { id: 'IDU-1', title: 'Lago Azul', omega: 0.71, tags: [{ termino: 'lago' }], dimensions: { social: 0.6, tecnica: 0.8, artistica: 0.7, cultural: 0.5 }, sourceMetadata: { aiAnalyzedAt: '2026-01-01' } },
      { id: 'IDU-2', title: 'Represa Mayor', omega: 0.88, tags: [{ termino: 'lago' }, { termino: 'represa' }], dimensions: { social: 0.8, tecnica: 0.9, artistica: 0.85, cultural: 0.7 }, sourceMetadata: { aiAnalyzedAt: '2026-01-01' } },
      { id: 'IDU-3', title: 'Oficina', omega: 0.95, tags: [{ termino: 'escritorio' }], dimensions: {} }
    ]
  );
  assert.equal(ranking.length, 2);
  assert.equal(ranking[0].id, 'IDU-2');
  assert.equal(ranking[1].id, 'IDU-1');

  delete globalThis.localStorage;
});

test('Valla comercial: enlace corto #ev= para compartir Eventos, Concursos y Misiones', () => {
  const hash = encodeSharedEventHash({
    id: 'ev_agua_2026',
    kind: 'Concurso',
    title: 'Agua y Lagos 2026',
    subtitle: 'Premio 50 JPK',
    sponsorName: 'Universidad Andina',
    region: 'Venezuela',
    rules: 'Solo fotos propias verificadas.',
    keywords: ['agua', 'lago', 'represa']
  });
  assert.ok(hash.startsWith('ev='));
  assert.ok(hash.length < 400);

  const decoded = decodeSharedEventHash(`#${hash}`);
  assert.equal(decoded.id, 'ev_agua_2026');
  assert.equal(decoded.kind, 'Concurso');
  assert.equal(decoded.title, 'Agua y Lagos 2026');
  assert.deepEqual(decoded.keywords, ['agua', 'lago', 'represa']);
});
