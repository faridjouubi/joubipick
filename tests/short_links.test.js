import test from 'node:test';
import assert from 'node:assert/strict';

import {
  encodeShortIduToken,
  decodeShortIduToken,
  buildCompactShareUrl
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
