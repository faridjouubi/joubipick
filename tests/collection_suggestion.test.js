import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSuggestedCollectionTitle,
  evaluateSearchCollectionSuggestion
} from '../src/domain/collectionSuggestion.js';

function makeUf(id, eligible = true) {
  return {
    id,
    title: id,
    thumbnailUrl: 'data:image/webp;base64,AAA',
    _elig: eligible
  };
}

const mockEligibility = (it) => ({ eligible: Boolean(it._elig) });

test('formatSuggestedCollectionTitle capitaliza y recorta con respaldo a selectedTerms', () => {
  assert.equal(formatSuggestedCollectionTitle('petroleo', []), 'Petroleo');
  assert.equal(formatSuggestedCollectionTitle('', ['cocina', 'gas', 'hogar']), 'Cocina gas');
  assert.equal(formatSuggestedCollectionTitle('', []), 'Colección temática');
});

test('evaluateSearchCollectionSuggestion bloquea PI, exige >=3 elegibles y aplica descarte por búsqueda', () => {
  const mixed = [makeUf('U1', true), makeUf('U2', true), makeUf('U3', false), makeUf('U4', false)];

  // PI nunca ve sugerencia
  assert.equal(
    evaluateSearchCollectionSuggestion({
      query: 'petroleo',
      matchedItems: [makeUf('A'), makeUf('B'), makeUf('C')],
      userProfile: 'PI',
      evaluateEligibility: mockEligibility
    }),
    null
  );

  // Solo 2 elegibles (< 3) -> null aunque haya 4 coincidencias totales
  assert.equal(
    evaluateSearchCollectionSuggestion({
      query: 'guiso',
      matchedItems: mixed,
      userProfile: 'PP',
      evaluateEligibility: mockEligibility
    }),
    null
  );

  // 15 elegibles -> PP recibe builder con tope de 12 preseleccionadas
  const many = Array.from({ length: 15 }, (_, i) => makeUf(`UF-${i + 1}`, true));
  const ppRes = evaluateSearchCollectionSuggestion({
    query: 'petroleo',
    matchedItems: many,
    userProfile: 'PP',
    evaluateEligibility: mockEligibility
  });
  assert.ok(ppRes);
  assert.equal(ppRes.mode, 'builder');
  assert.equal(ppRes.actionText, 'Armar colección');
  assert.equal(ppRes.suggestedTitle, 'Petroleo');
  assert.equal(ppRes.totalEligibleCount, 15);
  assert.equal(ppRes.preselectedIds.length, 12);

  // PE recibe upgrade_hint
  const peRes = evaluateSearchCollectionSuggestion({
    query: 'petroleo',
    matchedItems: many.slice(0, 4),
    userProfile: 'PE',
    evaluateEligibility: mockEligibility
  });
  assert.ok(peRes);
  assert.equal(peRes.mode, 'upgrade_hint');
  assert.equal(peRes.actionText, 'Crear en PP');
  assert.equal(peRes.totalEligibleCount, 4);

  // Descartada para 'petroleo', pero vuelve a aparecer para 'playa'
  assert.equal(
    evaluateSearchCollectionSuggestion({
      query: 'Petróleo',
      matchedItems: many.slice(0, 3),
      userProfile: 'PP',
      dismissedKey: 'petroleo',
      evaluateEligibility: mockEligibility
    }),
    null
  );
  assert.ok(
    evaluateSearchCollectionSuggestion({
      query: 'playa',
      matchedItems: many.slice(0, 3),
      userProfile: 'PP',
      dismissedKey: 'petroleo',
      evaluateEligibility: mockEligibility
    })
  );
});
