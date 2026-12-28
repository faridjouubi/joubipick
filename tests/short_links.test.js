import test from 'node:test';
import assert from 'node:assert/strict';

import {
  encodeShortIduToken,
  decodeShortIduToken,
  buildCompactShareUrl,
  isLegacyOrPrivateShareHost,
  resolveCanonicalShareBaseUrl,
  buildCleanShareLabel,
  formatDisplayTitle,
  findContestById
} from '../src/domain/shortLinks.js';
import { parseReferralFromUrl } from '../src/domain/referrals.js';

const SAMPLE_IDU = 'IDU-SHA-86910f18558a2875';
const SAMPLE_NODE = 'NODE-a1b2c3d4e5f601';

test('encodeShortIduToken y decodeShortIduToken son reversibles', () => {
  assert.equal(encodeShortIduToken(SAMPLE_IDU), '86910f18558a2875');
  assert.equal(decodeShortIduToken('86910F18558A2875'), SAMPLE_IDU);
  assert.equal(encodeShortIduToken('LEGACY-42'), 'LEGACY-42');
  assert.equal(decodeShortIduToken('LEGACY-42'), 'LEGACY-42');
});

test('buildCompactShareUrl produce enlaces ultracortos (< 70 chars) con referido', () => {
  const photoUrl = buildCompactShareUrl({
    baseUrl: 'https://joubipick.pages.dev/',
    iduId: SAMPLE_IDU,
    refNodeId: SAMPLE_NODE
  });
  assert.equal(photoUrl, 'https://joubipick.pages.dev/?i=86910f18558a2875#r=a1b2c3d4e5f601');
  assert.ok(photoUrl.length < 70);
  assert.equal(parseReferralFromUrl(photoUrl), SAMPLE_NODE);

  const appUrl = buildCompactShareUrl({ refNodeId: SAMPLE_NODE });
  assert.equal(appUrl, 'https://joubipick.pages.dev/#r=a1b2c3d4e5f601');
  assert.ok(appUrl.length < 50);

  const colUrl = buildCompactShareUrl({
    cpIds: [SAMPLE_IDU, 'IDU-SHA-1122334455667788'],
    refNodeId: SAMPLE_NODE
  });
  assert.equal(colUrl, 'https://joubipick.pages.dev/?g=86910f18558a2875,1122334455667788#r=a1b2c3d4e5f601');

  const eventUrl = buildCompactShareUrl({ eventId: 'evt_123', refNodeId: SAMPLE_NODE });
  assert.equal(eventUrl, 'https://joubipick.pages.dev/?e=evt_123#r=a1b2c3d4e5f601');

  assert.equal(buildCompactShareUrl({ intro: true }), 'https://joubipick.pages.dev/?intro=1');
  assert.equal(buildCompactShareUrl({ economy: true }), 'https://joubipick.pages.dev/?eco=1');
  assert.equal(buildCompactShareUrl({ ponder: true }), 'https://joubipick.pages.dev/?6d=1');
  assert.equal(buildCompactShareUrl({ equalizer: true }), 'https://joubipick.pages.dev/?eq=1');
});

test('resolveCanonicalShareBaseUrl fuerza joubipick.pages.dev frente a github.io, localhost y http', () => {
  assert.equal(isLegacyOrPrivateShareHost('faridjouubi.github.io'), true);
  assert.equal(isLegacyOrPrivateShareHost('localhost'), true);
  assert.equal(isLegacyOrPrivateShareHost('127.0.0.1'), true);
  assert.equal(isLegacyOrPrivateShareHost('joubipick.pages.dev'), false);

  assert.equal(
    resolveCanonicalShareBaseUrl({
      savedOrigin: 'https://faridjouubi.github.io/joubipick/',
      locationObj: { origin: 'https://faridjouubi.github.io', pathname: '/joubipick/' }
    }),
    'https://joubipick.pages.dev'
  );
  assert.equal(
    resolveCanonicalShareBaseUrl({
      locationObj: { origin: 'https://localhost', pathname: '/' }
    }),
    'https://joubipick.pages.dev'
  );
  assert.equal(
    resolveCanonicalShareBaseUrl({
      locationObj: { origin: 'http://127.0.0.1:5173', pathname: '/' }
    }),
    'https://joubipick.pages.dev'
  );
  assert.equal(
    resolveCanonicalShareBaseUrl({
      locationObj: { origin: 'https://joubipick.com', pathname: '/app/index.html' }
    }),
    'https://joubipick.com/app'
  );
});

test('buildCleanShareLabel limpia números cortos y nombres crudos de archivo', () => {
  assert.equal(buildCleanShareLabel({ title: '135329', tags: [] }), 'esta fotografía');
  assert.equal(
    buildCleanShareLabel({ title: '135329', tags: ['playa', 'lugar:Venezuela', 'atardecer'] }),
    'playa, atardecer'
  );
  assert.equal(
    buildCleanShareLabel({ title: 'IMG-20260308-WA0125', sourceMetadata: { aiDescription: 'Cocina moderna con luz cálida' } }),
    'Cocina moderna con luz cálida'
  );
  assert.equal(
    buildCleanShareLabel({ title: '2026-03-08_12-30-01', tags: [] }),
    'esta fotografía'
  );
  assert.equal(
    buildCleanShareLabel({ title: 'Atardecer en el Orinoco', tags: ['rio'] }),
    'Atardecer en el Orinoco'
  );
});

test('findContestById resuelve convocatorias desde local, UFI, Atlas y catálogo', () => {
  const local = findContestById('cmp_mxo964ro', {
    localConfigs: [{
      id: 'cmp_mxo964ro',
      kind: 'Concurso',
      title: 'Coca-Cola contigo',
      region: 'Venezuela',
      keywords: 'bebida, familia, verano',
      rules: 'Fotos originales'
    }]
  });
  assert.ok(local);
  assert.equal(local.title, 'Coca-Cola contigo');
  assert.deepEqual(local.keywords, ['bebida', 'familia', 'verano']);
  assert.equal(local.rules, 'Fotos originales');

  const fromGlobal = findContestById('EVT-99', {
    globalUfiEvents: [{
      id: 'evt-99',
      kind: 'Misión',
      title: 'Ríos de Oriente',
      macro: { ciudad: 'Maturín', pais: 'Venezuela', lat: 9.75, lng: -63.18 },
      tags: ['rio', 'agua'],
      description: 'Documentar cauces'
    }]
  });
  assert.ok(fromGlobal);
  assert.equal(fromGlobal.region, 'Maturín');
  assert.deepEqual(fromGlobal.keywords, ['rio', 'agua']);

  const fromCatalog = findContestById('evt-cat-1', {
    catalogEvents: [{ id: 'evt-cat-1', title: 'Catálogo Oficial', kind: 'Evento' }]
  });
  assert.equal(fromCatalog?.title, 'Catálogo Oficial');
  assert.equal(findContestById('no-existe', {}), null);
});

test('formatDisplayTitle oculta nombres numéricos largos y crudos en mosaico/ficha', () => {
  assert.equal(
    formatDisplayTitle({
      title: '1798038358722129347879968502369',
      tags: ['parque', 'cesped', 'arboles', 'extra']
    }),
    'Parque · cesped · arboles'
  );
  assert.equal(
    formatDisplayTitle({
      title: '1798038358722129347879968502369',
      tags: ['lugar:Maturín'],
      sourceMetadata: { aiDescription: 'vista abierta de un parque con césped y árboles' }
    }, { maxLen: 30 }),
    'Vista abierta de un parque co…'
  );
  assert.equal(
    formatDisplayTitle({ title: 'IMG-20260308-WA0125', tags: [] }),
    'Fotografía UFI'
  );
  assert.equal(
    formatDisplayTitle({ title: 'JPEG_20261228_171906_8516314.jpg', tags: ['mano', 'cesped', 'verde'] }),
    'Mano · cesped · verde'
  );
  assert.equal(
    formatDisplayTitle({ title: 'JPEG_20261228_171906_8516314.jpg', tags: [] }),
    'Fotografía UFI'
  );
  assert.equal(
    formatDisplayTitle({ title: 'Amanecer en Canaima', tags: ['rio'] }),
    'Amanecer en Canaima'
  );
});
