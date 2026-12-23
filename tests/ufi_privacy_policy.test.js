import test from 'node:test';
import assert from 'node:assert/strict';
import { IDU } from '../src/domain/idu.js';
import {
  DIFFUSION_SCOPES,
  detectContainsPeople,
  evaluateUfiPublicationEligibility,
  isViewerWithinLocalShield
} from '../src/domain/ufiPrivacyPolicy.js';
import { generateNodeKeyPair, buildPortableFicha, signPortableFicha } from '../src/services/signedFicha.js';
import { validateSignedFichaForUfi } from '../src/services/ufiIndex.js';

test('Política UFI: bloquea documentos sensibles, OPOND > 0.50, menores y Ω = 0', () => {
  const docItem = {
    id: 'IDU-DOC',
    omega: 0,
    dimensions: { control: 0.85 },
    sourceMetadata: { isSensitiveDocument: true }
  };
  const docRes = evaluateUfiPublicationEligibility(docItem);
  assert.equal(docRes.eligible, false);
  assert.equal(docRes.reason, 'blocked_sensitive_or_opond');

  const opondItem = { id: 'IDU-OPOND', omega: 0.4, dimensions: { control: 0.6 } };
  assert.equal(evaluateUfiPublicationEligibility(opondItem).reason, 'blocked_sensitive_or_opond');

  const minorItem = { id: 'IDU-MINOR', omega: 0.6, dimensions: { control: 0.1 }, sourceMetadata: { containsMinor: true } };
  const minorRes = evaluateUfiPublicationEligibility(minorItem, { blockMinorsInUfi: true });
  assert.equal(minorRes.eligible, false);
  assert.equal(minorRes.reason, 'blocked_minor_protection');

  const zeroOmega = { id: 'IDU-ZERO', omega: 0, dimensions: { control: 0.2 } };
  assert.equal(evaluateUfiPublicationEligibility(zeroOmega).reason, 'blocked_not_commercializable');
});

test('Política UFI: detecta personas y aplica escudo local (50 km) o preferencia privada', () => {
  const peopleItem = {
    id: 'IDU-PEOPLE',
    omega: 0.72,
    dimensions: { control: 0.0 },
    tags: [{ termino: 'retrato', peso: 0.9 }, { termino: 'mujer', peso: 0.85 }]
  };
  assert.equal(detectContainsPeople(peopleItem), true);

  const shieldRes = evaluateUfiPublicationEligibility(peopleItem, { shieldRadiusKm: 50 });
  assert.equal(shieldRes.eligible, true);
  assert.equal(shieldRes.reason, 'ok_out_of_locality');

  const localRes = evaluateUfiPublicationEligibility(peopleItem, {
    userDiffusionScope: DIFFUSION_SCOPES.LOCAL_COMMERCIAL
  });
  assert.equal(localRes.eligible, true);
  assert.equal(localRes.reason, 'ok_global');

  const privRes = evaluateUfiPublicationEligibility(peopleItem, {
    userDiffusionScope: DIFFUSION_SCOPES.PRIVATE_PEOPLE_ONLY
  });
  assert.equal(privRes.eligible, false);
  assert.equal(privRes.reason, 'private_people_preference');

  const landscape = { id: 'IDU-LAND', omega: 0.8, dimensions: { control: 0 }, tags: [{ termino: 'montana', peso: 0.9 }] };
  assert.equal(detectContainsPeople(landscape), false);
  assert.equal(evaluateUfiPublicationEligibility(landscape).reason, 'ok_global');
});

test('Escudo de proximidad local (50 km): misma ciudad y cercanía vs otra región', () => {
  const origin = { originCity: 'Maturín', originLat: 9.74, originLng: -63.18 };
  assert.equal(isViewerWithinLocalShield(origin, { viewerCity: 'maturin', viewerLat: 9.8, viewerLng: -63.2 }, 50), true);
  assert.equal(isViewerWithinLocalShield(origin, { viewerCity: 'Caripito', viewerLat: 9.89, viewerLng: -63.05 }, 50), true);
  assert.equal(isViewerWithinLocalShield(origin, { viewerCity: 'Caracas', viewerLat: 10.48, viewerLng: -66.9 }, 50), false);
  assert.equal(isViewerWithinLocalShield(origin, { viewerCity: 'Maturín', viewerLat: 9.74, viewerLng: -63.18 }, 0), false);
});

test('Terceros nunca aceptan fichas firmadas bloqueadas e IDU fuerza available=false', async () => {
  const node = await generateNodeKeyPair();
  const blockedFicha = buildPortableFicha({
    id: 'IDU-SHA-blockeddoc000001',
    fileHash: 'd'.repeat(64),
    title: 'Documento privado',
    omega: 0,
    dimensions: { control: 0.85 },
    sourceMetadata: { isSensitiveDocument: true }
  }, { nodeId: node.nodeId });
  assert.equal(blockedFicha.available, false);

  const signedBlocked = await signPortableFicha(blockedFicha, node);
  const check = await validateSignedFichaForUfi(signedBlocked);
  assert.equal(check.ok, false);
  assert.equal(check.reason, 'blocked_sensitive_or_opond');

  const iduDoc = new IDU({ id: 'IDU-T-1', available: true, omega: 0.5, dimensions: { control: 0.85 } });
  assert.equal(iduDoc.available, false);
  const iduZero = new IDU({ id: 'IDU-T-2', available: true, omega: 0, dimensions: { control: 0.1 } });
  assert.equal(iduZero.available, false);
});
