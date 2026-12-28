import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTEST_COVER_MAX_BYTES,
  estimateDataUrlBytes,
  sanitizeContestCoverImage,
  resolveContestCover,
  clampCarouselIndex,
  stepCarouselIndex,
  formatContestPrizeSummary,
  evaluateContestCloseAction,
  filterItemsForContestMosaic
} from '../src/domain/contestPolicy.js';
import { evaluateSearchCollectionSuggestion } from '../src/domain/collectionSuggestion.js';
import { loadAllCatalogEvents, buildNotificationsAndNewsFeed } from '../src/services/notificationsFeed.js';
import { buildContestComparativeRanking } from '../src/services/billboardEngine.js';
import { normalizeAtlasEventRecord } from '../src/domain/atlasPolicy.js';
import { buildPortableFicha } from '../src/services/signedFicha.js';

function withMockStorage(fn) {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  try {
    return fn();
  } finally {
    delete globalThis.localStorage;
  }
}

test('contestPolicy v52: valida imagen gancho <= 45 KB y rechaza URLs inseguras o pesadas', () => {
  const smallPayload = Buffer.alloc(1024, 1).toString('base64');
  const smallUrl = `data:image/webp;base64,${smallPayload}`;
  assert.equal(estimateDataUrlBytes(smallUrl), 1024);
  const okData = sanitizeContestCoverImage(smallUrl);
  assert.equal(okData.ok, true);
  assert.equal(okData.kind, 'data_url');
  assert.equal(okData.bytes, 1024);

  const bigPayload = Buffer.alloc(CONTEST_COVER_MAX_BYTES + 2048, 2).toString('base64');
  const bigUrl = `data:image/jpeg;base64,${bigPayload}`;
  const tooBig = sanitizeContestCoverImage(bigUrl);
  assert.equal(tooBig.ok, false);
  assert.equal(tooBig.reason, 'cover_exceeds_45kb');

  const okHttps = sanitizeContestCoverImage('https://example.com/portada.jpg');
  assert.equal(okHttps.ok, true);
  assert.equal(okHttps.kind, 'https_url');

  assert.equal(sanitizeContestCoverImage('javascript:alert(1)').ok, false);
  assert.equal(sanitizeContestCoverImage('http://insecure.example.com/a.jpg').ok, false);
  assert.equal(sanitizeContestCoverImage('data:image/svg+xml;base64,PHN2Zz4=').ok, false);
  assert.equal(sanitizeContestCoverImage('').kind, 'none');
});

test('contestPolicy v52: prioridad de imagen gancho y privacidad estricta en respaldo automático', () => {
  const smallUrl = `data:image/webp;base64,${Buffer.alloc(128, 3).toString('base64')}`;
  const catalog = [
    {
      id: 'IDU-sens',
      title: 'Doc lago',
      thumbnailUrl: 'data:image/jpeg;base64,AAAA',
      omega: 0.99,
      tags: [{ termino: 'lago' }],
      sourceMetadata: { isSensitiveDocument: true }
    },
    {
      id: 'IDU-minor',
      title: 'Menor lago',
      thumbnailUrl: 'data:image/jpeg;base64,BBBB',
      omega: 0.98,
      tags: [{ termino: 'lago' }],
      sourceMetadata: { containsMinor: true }
    },
    {
      id: 'IDU-opond',
      title: 'Alta opond lago',
      thumbnailUrl: 'data:image/jpeg;base64,CCCC',
      omega: 0.97,
      dimensions: { opond: 0.8 },
      tags: [{ termino: 'lago' }]
    },
    {
      id: 'IDU-safe',
      title: 'Lago seguro',
      thumbnailUrl: 'data:image/jpeg;base64,DDDD',
      omega: 0.65,
      dimensions: { opond: 0.1 },
      tags: [{ termino: 'lago' }]
    }
  ];

  // 1. Propia UF
  const own = resolveContestCover({ id: 'c1', coverImageUrl: smallUrl, coverSourceIdu: 'IDU-own' }, catalog);
  assert.equal(own.source, 'own_uf');
  assert.equal(own.matchedItemId, 'IDU-own');

  // 2. URL externa
  const ext = resolveContestCover({ id: 'c2', coverImageUrl: 'https://cdn.example.com/ok.webp' }, catalog);
  assert.equal(ext.source, 'external_url');

  // 3. Respaldo automático seguro (ignora sensible, menor y opond > 0.5)
  const auto = resolveContestCover({ id: 'c3', keywords: 'lago' }, catalog);
  assert.equal(auto.source, 'auto_mosaic');
  assert.equal(auto.matchedItemId, 'IDU-safe');

  // 4. Fallback sólido MD3
  const solid = resolveContestCover({ id: 'c4', kind: 'Misión', keywords: 'volcan' }, catalog);
  assert.equal(solid.source, 'solid_fallback');
  assert.equal(solid.url, '');
  assert.equal(solid.accent, '#137333');
});

test('contestPolicy v52: carrusel 1/N seguro y circular', () => {
  assert.equal(clampCarouselIndex(5, 0), 0);
  assert.equal(clampCarouselIndex(-1, 4), 0);
  assert.equal(clampCarouselIndex(9, 4), 3);
  assert.equal(stepCarouselIndex(0, -1, 4), 3);
  assert.equal(stepCarouselIndex(3, 1, 4), 0);
  assert.equal(stepCarouselIndex(0, 1, 1), 0);
  assert.equal(stepCarouselIndex(0, 1, 0), 0);
});

test('notificationsFeed v52: ejemplos guía sin premios ficticios JPK ni plazos falsos', () => {
  withMockStorage(() => {
    const events = loadAllCatalogEvents([]);
    const examples = events.filter((e) => e.isExample);
    assert.ok(examples.length >= 4);
    for (const ev of examples) {
      const blob = `${ev.title} ${ev.description} ${ev.reward} ${ev.deadline}`;
      assert.ok(!/500 JPK|150 JPK|JPK\/USDT|\+\s*JPK|Cierra en \d+ d/i.test(blob), `Premio o plazo ficticio detectado en ${ev.id}: ${blob}`);
      assert.equal(ev.prizeType, 'non_money');
      assert.equal(formatContestPrizeSummary(ev), 'Ejemplo guía · Reconocimiento comunitario');
    }

    const feed = buildNotificationsAndNewsFeed({ profile: 'PE' });
    for (const n of feed.notifications.filter((x) => x.isExample)) {
      const txt = `${n.title} ${n.body}`;
      assert.ok(!/150 JPK|500 JPK|Quedan 5 d/i.test(txt), `Aviso guía con texto ficticio: ${txt}`);
    }
  });
});

test('buildContestComparativeRanking v52: prioriza participantes directos, admite CSV y expone ownerNodeId/thumbnailUrl', () => {
  const ranking = buildContestComparativeRanking(
    { id: 'cmp_1', keywords: 'cafe, taza' },
    [
      { id: 'IDU-A', title: 'Taza de cafe', omega: 0.9, nodeId: 'NODE-11111111111111', thumbnailUrl: 'data:image/jpeg;base64,AAA', tags: [{ termino: 'cafe' }, { termino: 'taza' }] },
      { id: 'IDU-B', title: 'Mi participacion', omega: 0.4, nodeId: 'NODE-22222222222222', thumbnailUrl: 'data:image/jpeg;base64,BBB', tags: [], sourceMetadata: { eventId: 'cmp_1' } }
    ]
  );
  assert.equal(ranking.length, 2);
  assert.equal(ranking[0].id, 'IDU-B');
  assert.equal(ranking[0].directParticipant, true);
  assert.equal(ranking[0].ownerNodeId, 'NODE-22222222222222');
  assert.equal(ranking[0].thumbnailUrl, 'data:image/jpeg;base64,BBB');
  assert.equal(ranking[1].id, 'IDU-A');
  assert.equal(ranking[1].ownerNodeId, 'NODE-11111111111111');
});

test('contestPolicy v52: cierre con liberación/reembolso de escrow y guardias de seguridad', () => {
  const orgNode = 'NODE-aaaaaaaaaaaaaa';
  const winNode = 'NODE-bbbbbbbbbbbbbb';
  const otherNode = 'NODE-cccccccccccccc';

  const moneyContest = {
    id: 'cmp_money',
    nodeId: orgNode,
    prizeType: 'money',
    prizeAmountUsd: 25,
    escrowId: 'esc-123',
    escrowStatus: 'held',
    status: 'active'
  };

  assert.equal(
    evaluateContestCloseAction({ contest: moneyContest, actorNodeId: otherNode, winnerNodeId: winNode }).error,
    'forbidden_not_organizer'
  );
  assert.equal(
    evaluateContestCloseAction({ contest: moneyContest, actorNodeId: orgNode, winnerNodeId: 'INVALID' }).error,
    'invalid_winner_node_id'
  );
  const rel = evaluateContestCloseAction({ contest: moneyContest, actorNodeId: orgNode, winnerNodeId: winNode, winnerIdu: 'IDU-1' });
  assert.equal(rel.ok, true);
  assert.equal(rel.action, 'release_escrow');
  assert.equal(rel.escrowId, 'esc-123');
  assert.equal(rel.winnerNodeId, winNode);

  const ref = evaluateContestCloseAction({ contest: moneyContest, actorNodeId: orgNode, mode: 'cancel_refund' });
  assert.equal(ref.ok, true);
  assert.equal(ref.action, 'refund_escrow');

  assert.equal(
    evaluateContestCloseAction({ contest: { ...moneyContest, status: 'closed' }, actorNodeId: orgNode, winnerNodeId: winNode }).error,
    'already_closed'
  );

  const nonMoney = { id: 'cmp_free', nodeId: orgNode, prizeType: 'non_money', status: 'active' };
  const closeFree = evaluateContestCloseAction({ contest: nonMoney, actorNodeId: orgNode, winnerNodeId: winNode });
  assert.equal(closeFree.ok, true);
  assert.equal(closeFree.action, 'close_non_money');
});

test('atlasPolicy y signedFicha v52: conservan metadatos de convocatoria y eventId con geoExact: null', () => {
  const norm = normalizeAtlasEventRecord({
    id: 'cmp_norm_1',
    kind: 'Concurso',
    title: 'Luz Urbana',
    organizerRole: 'PE',
    nodeId: 'NODE-aaaaaaaaaaaaaa',
    prizeType: 'money',
    prizeAmountUsd: 15,
    escrowId: 'esc-99',
    escrowStatus: 'held',
    coverImageUrl: 'https://example.com/cover.webp',
    status: 'closed',
    winnerNodeId: 'NODE-bbbbbbbbbbbbbb',
    geoExact: { lat: 10.1, lng: -66.9 }
  });
  assert.equal(norm.geoExact, null);
  assert.equal(norm.prizeType, 'money');
  assert.equal(norm.prizeAmountUsd, 15);
  assert.equal(norm.escrowId, 'esc-99');
  assert.equal(norm.escrowStatus, 'held');
  assert.equal(norm.coverImageUrl, 'https://example.com/cover.webp');
  assert.equal(norm.status, 'closed');
  assert.equal(norm.winnerNodeId, 'NODE-bbbbbbbbbbbbbb');

  const ficha = buildPortableFicha({
    id: 'IDU-test-ev',
    title: 'Mi foto concurso',
    omega: 0.72,
    dimensions: { social: 0.7 },
    sourceMetadata: { eventId: 'cmp_norm_1', sourceChannel: 'camera' }
  }, { nodeId: 'NODE-bbbbbbbbbbbbbb' });
  assert.equal(ficha.sourceMetadata?.eventId, 'cmp_norm_1');
  assert.equal(ficha.geografia?.geoExact, null);
  assert.equal(ficha.reservedData?.geoExact, null);
});

test('filterItemsForContestMosaic v53/v54: prioriza participantes directos, coincidencias/peso, singular-plural seguro y evita falso positivo', () => {
  const contest = { id: 'cmp_agua', keywords: 'agua, rio, lago, costa' };
  const catalog = [
    { id: 'IDU-direct', title: 'Sin tag exacto', omega: 0.3, tags: [], sourceMetadata: { eventId: 'cmp_agua' } },
    { id: 'IDU-portrait', title: 'Selfie mar', omega: 0.99, tags: [{ termino: 'agua', peso: 0.4 }] },
    { id: 'IDU-lake', title: 'Lago y rio', omega: 0.65, tags: [{ termino: 'lagos', peso: 0.9 }, { termino: 'agua', peso: 0.8 }, { termino: 'rio', peso: 0.9 }] },
    { id: 'IDU-false-1', title: 'Aguacate fresco', omega: 0.95, tags: [{ termino: 'aguacate', peso: 1 }] },
    { id: 'IDU-false-2', title: 'Vista de costado', omega: 0.95, tags: [{ termino: 'costado', peso: 1 }] }
  ];
  const hits = filterItemsForContestMosaic(contest, catalog);
  assert.deepEqual(hits.map((x) => x.id), ['IDU-direct', 'IDU-lake', 'IDU-portrait']);

  const none = filterItemsForContestMosaic({ id: 'cmp_none', keywords: 'volcan' }, catalog);
  assert.equal(none.length, 0);

  const sug = evaluateSearchCollectionSuggestion({
    query: 'hueco',
    matchedItems: none,
    userProfile: 'PE'
  });
  assert.equal(sug, null);
});
