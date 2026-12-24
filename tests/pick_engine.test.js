import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PICK_DIMENSIONS,
  buildPickTermCatalog,
  extractFocalItemTerms,
  filterAndSortPickTerms,
  formatHumanFocalLabel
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

test('extractFocalItemTerms ordena por especificidad (discriminantes antes que comodines y >=85%)', () => {
  const focal = {
    id: 'F1',
    tags: ['anzoategui', 'lecheria', 'fotografia', 'vestido', 'flores', 'unico'],
    atomicTagsByDimension: {
      social: ['vestido'],
      cultural: ['lecheria', 'anzoategui']
    }
  };
  const counts = new Map([
    ['anzoategui', 21],
    ['lecheria', 21],
    ['fotografia', 18],
    ['vestido', 7],
    ['flores', 5],
    ['unico', 1]
  ]);
  const res = extractFocalItemTerms(focal, counts, { totalUfs: 21 });
  const order = res.map((r) => r.term);
  // vestido (7/21) y flores (5/21) deben salir antes que unico (1/21), fotografia y anzoategui/lecheria (21/21)
  assert.ok(order.indexOf('vestido') < order.indexOf('unico'));
  assert.ok(order.indexOf('flores') < order.indexOf('unico'));
  assert.ok(order.indexOf('unico') < order.indexOf('fotografia'));
  assert.ok(order.indexOf('unico') < order.indexOf('anzoategui'));
  assert.ok(order.indexOf('unico') < order.indexOf('lecheria'));
  assert.equal(res.find((r) => r.term === 'vestido').dims.includes('social'), true);
  assert.equal(res.find((r) => r.term === 'anzoategui').isGeneric, true);
  assert.deepEqual(extractFocalItemTerms(null, counts), []);
});

test('formatHumanFocalLabel limpia timestamps y códigos WhatsApp, preservando títulos humanos', () => {
  assert.equal(
    formatHumanFocalLabel({ title: 'Chevrolet C10 1976' }, []),
    'Chevrolet C10 1976'
  );
  assert.equal(
    formatHumanFocalLabel({
      title: 'WhatsApp Image 2023-05-12',
      sourceMetadata: { aiDescription: 'Primer plano de un arco de flores blancas en evento' }
    }, []),
    'Arco de flores blancas en evento'
  );
  assert.equal(
    formatHumanFocalLabel({ title: '1798037657966' }, [
      { term: 'anzoategui', isGeneric: true },
      { term: 'edificio', isGeneric: false },
      { term: 'iglesia', isGeneric: false }
    ]),
    'Edificio · Iglesia'
  );
});

test('filterAndSortPickTerms ordena Relevantes, Populares (Top 40), A–Z, 5D y filtra sin acentos', () => {
  const entries = Array.from({ length: 50 }, (_, i) => ({
    term: i === 0 ? 'petróleo' : `termino${String(i).padStart(2, '0')}`,
    count: 50 - i,
    dims: i % 2 === 0 ? ['funcional'] : ['cultural'],
    isGeneric: false
  }));
  entries.push({ term: '2026', count: 100, dims: ['cultural'], isGeneric: false });
  entries.push({ term: 'fotografia', count: 120, dims: ['artistico'], isGeneric: true });

  // Populares por defecto trunca a 40 y envía comodines al final
  const pop = filterAndSortPickTerms(entries, { mode: 'popular', popularLimit: 40 });
  assert.equal(pop.visible.length, 40);
  assert.equal(pop.totalMatching, 52);
  assert.equal(pop.truncated, true);
  assert.equal(pop.visible[0].term, '2026');
  assert.equal(pop.visible[1].term, 'petróleo');

  // Expanded muestra todos con comodín al final
  const popAll = filterAndSortPickTerms(entries, { mode: 'popular', popularLimit: 40, expanded: true });
  assert.equal(popAll.visible.length, 52);
  assert.equal(popAll.truncated, false);
  assert.equal(popAll.visible[popAll.visible.length - 1].term, 'fotografia');

  // A–Z coloca números al final
  const az = filterAndSortPickTerms(entries, { mode: 'az' });
  assert.equal(az.visible[0].term, 'fotografia');
  assert.equal(az.visible[az.visible.length - 1].term, '2026');

  // Relevantes y 5D
  const rel = filterAndSortPickTerms(entries, { mode: 'relevant', totalUfs: 120 });
  assert.equal(rel.visible[rel.visible.length - 1].term, 'fotografia');

  const dim = filterAndSortPickTerms(entries, {
    mode: '5d',
    dimension: 'cultural',
    selectedTerms: new Set(['petróleo'])
  });
  assert.ok(dim.visible.some((e) => e.term === 'petróleo'));
  assert.ok(dim.visible.every((e) => e.term === 'petróleo' || e.dims.includes('cultural')));

  // Filtro instantáneo sin acentos ni mayúsculas
  const qRes = filterAndSortPickTerms(entries, { mode: 'relevant', filterText: 'PETRO' });
  assert.deepEqual(qRes.visible.map((e) => e.term), ['petróleo']);
});
