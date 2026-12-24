import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PICK_DIMENSIONS,
  buildPickTermCatalog,
  extractFocalItemTerms,
  filterAndSortPickTerms
} from '../src/domain/pickEngine.js';

test('PICK_DIMENSIONS define Todas + 5 dimensiones POND en lenguaje sencillo', () => {
  assert.deepEqual(
    PICK_DIMENSIONS.map((d) => d.id),
    ['all', 'social', 'artistico', 'funcional', 'economico', 'cultural']
  );
});

test('buildPickTermCatalog deduplica por UF, conserva selectedTerms y mapea dimensiones 5D', () => {
  const items = [
    {
      id: 'U1',
      tags: ['petroleo', 'petroleo', 'lecheria', 'de'],
      atomicTagsByDimension: {
        funcional: ['taladro'],
        cultural: ['lecheria']
      },
      geografia: { macro: { ciudad: 'lecheria' } }
    },
    {
      id: 'U1', // duplicada
      tags: ['petroleo']
    },
    {
      id: 'U2',
      tags: ['petroleo', 'persona'],
      atomicTagsByDimension: {
        social: ['persona'],
        funcional: ['taladro']
      }
    }
  ];

  const cat = buildPickTermCatalog({
    sourceItems: items,
    selectedTerms: new Set(['fantasma']),
    isIgnored: (t) => t === 'de'
  });

  assert.equal(cat.totalUfs, 2);
  assert.equal(cat.termCounts.get('petroleo'), 2);
  assert.equal(cat.termCounts.get('taladro'), 2);
  assert.equal(cat.termCounts.get('lecheria'), 1);
  assert.equal(cat.termCounts.get('persona'), 1);
  assert.equal(cat.termCounts.get('de'), undefined);
  assert.equal(cat.termCounts.get('fantasma'), 0);
  assert.ok(cat.termDims.get('persona').has('social'));
  assert.ok(cat.termDims.get('lecheria').has('cultural'));
  assert.ok(cat.termDims.get('taladro').has('funcional'));
});

test('extractFocalItemTerms extrae solo etiquetas del foco con conteo real global', () => {
  const focal = {
    id: 'F1',
    tags: ['guiso', 'sarten', 'la'],
    atomicTagsByDimension: { funcional: ['estufa'] }
  };
  const counts = new Map([
    ['guiso', 1],
    ['sarten', 4],
    ['estufa', 2],
    ['otro', 99]
  ]);
  const res = extractFocalItemTerms(focal, counts, { isIgnored: (t) => t === 'la' });
  assert.deepEqual(
    res.map((r) => [r.term, r.count]),
    [
      ['sarten', 4],
      ['estufa', 2],
      ['guiso', 1]
    ]
  );
  assert.deepEqual(extractFocalItemTerms(null, counts), []);
});

test('filterAndSortPickTerms ordena Populares (Top 40 expandible), A–Z, 5D y filtra sin acentos', () => {
  const entries = Array.from({ length: 50 }, (_, i) => ({
    term: i === 0 ? 'petróleo' : `termino${String(i).padStart(2, '0')}`,
    count: 50 - i,
    dims: i % 2 === 0 ? ['funcional'] : ['cultural']
  }));
  entries.push({ term: '2026', count: 100, dims: ['cultural'] });

  // Populares por defecto trunca a 40
  const pop = filterAndSortPickTerms(entries, { mode: 'popular', popularLimit: 40 });
  assert.equal(pop.visible.length, 40);
  assert.equal(pop.totalMatching, 51);
  assert.equal(pop.truncated, true);
  assert.equal(pop.visible[0].term, '2026');
  assert.equal(pop.visible[1].term, 'petróleo');

  // Expanded muestra todos
  const popAll = filterAndSortPickTerms(entries, { mode: 'popular', popularLimit: 40, expanded: true });
  assert.equal(popAll.visible.length, 51);
  assert.equal(popAll.truncated, false);

  // A–Z coloca números al final
  const az = filterAndSortPickTerms(entries, { mode: 'az' });
  assert.equal(az.visible[0].term, 'petróleo');
  assert.equal(az.visible[az.visible.length - 1].term, '2026');

  // 5D filtra por dimensión conservando selectedTerms
  const dim = filterAndSortPickTerms(entries, {
    mode: '5d',
    dimension: 'cultural',
    selectedTerms: new Set(['petróleo'])
  });
  assert.ok(dim.visible.some((e) => e.term === 'petróleo'));
  assert.ok(dim.visible.every((e) => e.term === 'petróleo' || e.dims.includes('cultural')));

  // Filtro instantáneo sin acentos ni mayúsculas
  const qRes = filterAndSortPickTerms(entries, { mode: 'popular', filterText: 'PETRO' });
  assert.deepEqual(qRes.visible.map((e) => e.term), ['petróleo']);
});
