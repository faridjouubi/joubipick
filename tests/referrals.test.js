import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PUBLIC_APP_BASE_URL,
  REFERRAL_ATTRIBUTION_KEY,
  normalizeNodeId,
  parseReferralFromUrl,
  stripReferralFromHash,
  getReferralAttribution,
  getStoredReferrerNodeId,
  saveReferralAttribution,
  captureReferralFromLocation,
  reconcileReferralAttributionWithOwnNode,
  mergeRestoredReferralAttribution,
  buildReferralShareUrl,
  buildReferralInviteMessage,
  evaluateReferralProgress
} from '../src/domain/referrals.js';
import {
  generateNodeKeyPair,
  buildPortableFicha,
  signPortableFicha,
  verifyPortableFicha
} from '../src/services/signedFicha.js';
import { IDU } from '../src/domain/idu.js';
import { evaluateProfileUpgradeEligibility } from '../src/domain/accountLifecycle.js';
import { saveProfileVerification } from '../src/domain/profileAccess.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); }
  };
}

const SPONSOR = 'NODE-a1b2c3d4e5f601';
const INV1 = 'NODE-11111111111111';
const INV2 = 'NODE-22222222222222';
const INV3 = 'NODE-33333333333333';
const INV4 = 'NODE-44444444444444';

function makeUf(id, nodeId, referredByNodeId, overrides = {}) {
  return {
    id,
    idu: id,
    nodeId,
    referredByNodeId,
    fileHash: `hash-${id}`,
    omega: 0.72,
    available: true,
    dimensions: { control: 0 },
    thumbnailUrl: 'data:image/jpeg;base64,abc',
    ...overrides
  };
}

test('normalizeNodeId, parseReferralFromUrl y stripReferralFromHash', () => {
  assert.equal(normalizeNodeId('NODE-A1B2C3D4E5F601'), SPONSOR);
  assert.equal(normalizeNodeId('NODE-invalid'), null);
  assert.equal(normalizeNodeId('NODE-1234'), null);

  assert.equal(parseReferralFromUrl(`#ref=${SPONSOR.toUpperCase()}`), SPONSOR);
  assert.equal(parseReferralFromUrl(`#r=${SPONSOR.slice(5).toUpperCase()}`), SPONSOR);
  assert.equal(parseReferralFromUrl(`https://joubipick.pages.dev/#foo=1&ref=${SPONSOR}&bar=2`), SPONSOR);
  assert.equal(parseReferralFromUrl(`https://joubipick.pages.dev/?i=86910f18558a2875#r=${SPONSOR.slice(5)}`), SPONSOR);
  assert.equal(parseReferralFromUrl(`https://joubipick.pages.dev/?ref=${SPONSOR}`), SPONSOR);
  assert.equal(parseReferralFromUrl(`https://joubipick.pages.dev/?r=${SPONSOR.slice(5)}`), SPONSOR);
  assert.equal(parseReferralFromUrl('#ref=bad-id'), null);

  assert.equal(stripReferralFromHash(`#ref=${SPONSOR}`), '');
  assert.equal(stripReferralFromHash(`#r=${SPONSOR.slice(5)}`), '');
  assert.equal(stripReferralFromHash(`#foo=1&ref=${SPONSOR}&bar=2`), '#foo=1&bar=2');
  assert.equal(stripReferralFromHash('#event=abc'), '#event=abc');
});

test('Atribución first-touch, bloqueo de autorreferido y purga tardía', () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const selfRes = saveReferralAttribution(SPONSOR, { ownNodeId: SPONSOR });
    assert.equal(selfRes.ok, false);
    assert.equal(selfRes.reason, 'self_referral');
    assert.equal(getReferralAttribution(), null);

    let replacedUrl = null;
    const fakeLoc = {
      href: `https://joubipick.pages.dev/joubipick/#foo=1&ref=${INV1}`,
      hash: `#foo=1&ref=${INV1}`,
      search: '',
      pathname: '/joubipick/'
    };
    const fakeHistory = {
      state: null,
      replaceState(_st, _title, url) { replacedUrl = url; }
    };
    const cap = captureReferralFromLocation(fakeLoc, fakeHistory);
    assert.equal(cap.captured, true);
    assert.equal(cap.attribution.referrerNodeId, INV1);
    assert.equal(replacedUrl, '/joubipick/#foo=1');

    // First-touch: un segundo #ref= no sobrescribe
    const second = saveReferralAttribution(INV2);
    assert.equal(second.ok, true);
    assert.equal(second.preservedExisting, true);
    assert.equal(getStoredReferrerNodeId(SPONSOR), INV1);

    // Respaldo no sobrescribe atribución válida local
    const mergedExisting = mergeRestoredReferralAttribution({ referrerNodeId: INV3, source: 'continuity_backup' }, SPONSOR);
    assert.equal(mergedExisting.referrerNodeId, INV1);

    // Si el nodo propio coincide con el guardado tardíamente, se elimina
    const rec = reconcileReferralAttributionWithOwnNode(INV1);
    assert.equal(rec.cleared, true);
    assert.equal(getReferralAttribution(), null);

    // Con almacenamiento vacío, sí restaura desde continuidad (rechazando autorreferido)
    assert.equal(mergeRestoredReferralAttribution({ referrerNodeId: SPONSOR }, SPONSOR), null);
    const mergedFresh = mergeRestoredReferralAttribution({ referrerNodeId: INV2, source: 'continuity_backup' }, SPONSOR);
    assert.equal(mergedFresh.referrerNodeId, INV2);
    assert.ok(globalThis.localStorage.getItem(REFERRAL_ATTRIBUTION_KEY));
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('buildReferralShareUrl y narrativa pionera sin contadores públicos', () => {
  const shortRef = SPONSOR.slice(5);
  const apkUrl = buildReferralShareUrl(SPONSOR, {
    locationObj: { protocol: 'https:', hostname: 'localhost', origin: 'https://localhost', pathname: '/' }
  });
  assert.equal(apkUrl, `${PUBLIC_APP_BASE_URL}#r=${shortRef}`);

  const devUrl = buildReferralShareUrl(SPONSOR, {
    locationObj: { protocol: 'http:', hostname: '127.0.0.1', origin: 'http://127.0.0.1:5173', pathname: '/' }
  });
  assert.equal(devUrl, `${PUBLIC_APP_BASE_URL}#r=${shortRef}`);

  const legacyGithubUrl = buildReferralShareUrl(SPONSOR, {
    locationObj: {
      protocol: 'https:',
      hostname: 'faridjouubi.github.io',
      origin: 'https://faridjouubi.github.io',
      pathname: '/joubipick/'
    }
  });
  assert.equal(legacyGithubUrl, `${PUBLIC_APP_BASE_URL}#r=${shortRef}`);

  const liveUrl = buildReferralShareUrl(SPONSOR, {
    locationObj: {
      protocol: 'https:',
      hostname: 'joubipick.org',
      origin: 'https://joubipick.org',
      pathname: '/app/'
    }
  });
  assert.equal(liveUrl, `https://joubipick.org/app/#r=${shortRef}`);

  const invite = buildReferralInviteMessage(SPONSOR, { locationObj: null });
  assert.equal(invite.url, `${PUBLIC_APP_BASE_URL}#r=${shortRef}`);
  assert.match(invite.text, /pionera/i);
  assert.match(invite.text, /singularidad/i);
  assert.doesNotMatch(invite.text, /\d+\s*(usuarios|fotos)/i);
});

test('evaluateReferralProgress deduplica, filtra inválidas y evalúa 3x5 UF', () => {
  const items = [
    // Invitado 1: 5 válidas + 1 derivada + 1 duplicado idu + 1 documento sensible + 1 menor + 1 omega 0 + 1 svg
    ...Array.from({ length: 5 }, (_, i) => makeUf(`A${i}`, INV1, SPONSOR)),
    makeUf('A-DER', INV1, SPONSOR, { isDerivative: true }),
    makeUf('A0', INV1, SPONSOR),
    makeUf('A-DOC', INV1, SPONSOR, { dimensions: { control: 0.8 }, sourceMetadata: { isSensitiveDocument: true } }),
    makeUf('A-MIN', INV1, SPONSOR, { sourceMetadata: { containsMinor: true } }),
    makeUf('A-Z0', INV1, SPONSOR, { omega: 0 }),
    makeUf('A-SVG', INV1, SPONSOR, { thumbnailUrl: 'data:image/svg+xml;utf8,<svg/>' }),
    // Invitado 2: 5 válidas + 1 copia con mismo fileHash que Invitado 1 (no cuenta)
    ...Array.from({ length: 5 }, (_, i) => makeUf(`B${i}`, INV2, SPONSOR)),
    makeUf('B-DUPHASH', INV2, SPONSOR, { fileHash: 'hash-A0' }),
    // Invitado 3: solo 4 válidas (no activo todavía)
    ...Array.from({ length: 4 }, (_, i) => makeUf(`C${i}`, INV3, SPONSOR)),
    // Autorreferido (nunca cuenta)
    ...Array.from({ length: 6 }, (_, i) => makeUf(`SELF${i}`, SPONSOR, SPONSOR)),
    // Referido por otro nodo (no cuenta)
    ...Array.from({ length: 6 }, (_, i) => makeUf(`OTH${i}`, INV4, INV1))
  ];

  const progress = evaluateReferralProgress(items, SPONSOR);
  assert.equal(progress.requiredReferrals, 3);
  assert.equal(progress.minValidUfPerInvitee, 5);
  assert.equal(progress.activeCount, 2);
  assert.equal(progress.totalInvitedNodes, 3);
  assert.equal(progress.missingActiveCount, 1);
  assert.equal(progress.met, false);
  assert.equal(progress.progressPct, 67);
  assert.equal(progress.invitees[0].label, 'Invitado 1');
  assert.equal(progress.invitees[0].active, true);
  assert.equal(progress.invitees[2].validUfCount, 4);
  assert.equal(progress.invitees[2].active, false);

  // Al añadir la 5ta UF válida del Invitado 3 se cumple 3/3
  const progressMet = evaluateReferralProgress([...items, makeUf('C4', INV3, SPONSOR)], SPONSOR);
  assert.equal(progressMet.activeCount, 3);
  assert.equal(progressMet.met, true);
  assert.equal(progressMet.missingActiveCount, 0);

  // Respeta política personalizada
  const custom = evaluateReferralProgress(items, SPONSOR, { referralsRequiredPE: 2, referralMinValidUf: 4 });
  assert.equal(custom.activeCount, 3);
  assert.equal(custom.met, true);
});

test('Firma ECDSA P-256 de referredByNodeId y preservación en IDU', async () => {
  const sponsorNode = await generateNodeKeyPair();
  const inviteeNode = await generateNodeKeyPair();

  const ficha = buildPortableFicha(
    {
      id: 'IDU-SHA-0102030405060708',
      title: 'Amanecer pionero',
      omega: 0.78,
      fileHash: '0102030405060708abcdef',
      dimensions: { control: 0 },
      thumbnailUrl: 'data:image/jpeg;base64,xyz'
    },
    { nodeId: inviteeNode.nodeId, referredByNodeId: sponsorNode.nodeId }
  );
  assert.equal(ficha.referredByNodeId, sponsorNode.nodeId);

  const signed = await signPortableFicha(ficha, inviteeNode);
  const checkOk = await verifyPortableFicha(signed);
  assert.equal(checkOk.valid, true);

  const tampered = { ...signed, referredByNodeId: INV4 };
  const checkBad = await verifyPortableFicha(tampered);
  assert.equal(checkBad.valid, false);
  assert.equal(checkBad.reason, 'hash_alterado');

  // IDU conserva nodeId, ownerId, fileHash y referredByNodeId
  const idu = new IDU({ ...signed, id: signed.idu });
  assert.equal(idu.nodeId, inviteeNode.nodeId);
  assert.equal(idu.ownerId, inviteeNode.nodeId);
  assert.equal(idu.fileHash, '0102030405060708abcdef');
  assert.equal(idu.referredByNodeId, sponsorNode.nodeId);

  // Nunca permite autofirmarse como padrino
  const selfFicha = buildPortableFicha(
    { id: 'IDU-SELF', omega: 0.7, dimensions: { control: 0 } },
    { nodeId: sponsorNode.nodeId, referredByNodeId: sponsorNode.nodeId }
  );
  assert.equal('referredByNodeId' in selfFicha, false);
});

test('Elegibilidad PE/PP combina UF y referidos según perfil actual', () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const piToPe = evaluateProfileUpgradeEligibility({ targetProfile: 'PE', validUfCount: 55, activeReferralsCount: 2, currentProfile: 'PI' });
    assert.equal(piToPe.ufMet, true);
    assert.equal(piToPe.referralsMet, false);
    assert.equal(piToPe.allowed, false);

    const piToPpDirect = evaluateProfileUpgradeEligibility({ targetProfile: 'PP', validUfCount: 85, activeReferralsCount: 2, currentProfile: 'PI' });
    assert.equal(piToPpDirect.requiredReferralsCount, 3);
    assert.equal(piToPpDirect.allowed, false);

    const peToPp = evaluateProfileUpgradeEligibility({ targetProfile: 'PP', validUfCount: 85, activeReferralsCount: 0, currentProfile: 'PE' });
    assert.equal(peToPp.requiredReferralsCount, 0);
    assert.equal(peToPp.allowed, true);

    const blockedSave = saveProfileVerification({
      targetProfile: 'PP',
      displayName: 'Pionero',
      contact: 'pionero@example.com',
      validUfCount: 85,
      activeReferralsCount: 1,
      currentProfile: 'PI'
    });
    assert.equal(blockedSave.ok, false);
    assert.match(blockedSave.error, /invitados activos/);
  } finally {
    globalThis.localStorage = prevStorage;
  }
});
