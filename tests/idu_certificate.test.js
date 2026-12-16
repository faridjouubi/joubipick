import test from 'node:test';
import assert from 'node:assert/strict';

import { generateNodeKeyPair } from '../src/services/signedFicha.js';
import {
  CIP_DEVELOPED_BY,
  issueSignedIduCertificate,
  verifySignedCertificateBundle
} from '../src/services/iduCertificate.js';
import { evaluateFeatureAccess } from '../src/domain/profileAccess.js';

test('P1: issueSignedIduCertificate emite y verifica firma ECDSA P-256 con geoExact: null y pie C.I.P.', async () => {
  const nodeIdentity = await generateNodeKeyPair();
  const sampleItem = {
    id: 'IDU-SHA-CERT0001',
    title: 'Foto prueba certificado',
    omega: 0.81,
    jpk: 18.22,
    vfUsd: 18.22,
    fileHash: 'abcdef1234567890abcdef1234567890',
    dimensions: { social: 0.82, tecnica: 0.82, artistica: 0.84, comercial: 0.76, cultural: 0.8, control: 0 },
    technicalBreakdown: { width: 4000, height: 3000, megapixels: 12.0, nitidez: 82, fileSizeBytes: 3400000, antiCheatCapped: false },
    geografia: { macro: { ciudad: 'Lechería', region: 'Anzoátegui', pais: 'Venezuela' }, geoExact: { lat: 10.221, lng: -64.712 } },
    sourceMetadata: { mediaType: 'fotografia', aiAnalyzedAt: '2026-12-16T15:00:00Z' }
  };

  const cert = await issueSignedIduCertificate(sampleItem, {
    issuerProfile: 'PP',
    issuerName: 'Farid',
    nodeIdentity
  });

  assert.equal(cert.verified, true);
  assert.ok(cert.certificateId.startsWith('CERT-'));
  assert.equal(cert.developedBy, CIP_DEVELOPED_BY);
  assert.equal(cert.qualityTier.tier, 'HD+');
  assert.equal(cert.warningMeta, null);
  assert.equal(cert.signedFicha.geografia.geoExact, null);
  assert.equal(cert.signedFicha.reservedData.geoExact, null);

  const checkOk = await verifySignedCertificateBundle(JSON.stringify({ signedFicha: cert.signedFicha }));
  assert.equal(checkOk.valid, true);
  assert.equal(checkOk.idu, 'IDU-SHA-CERT0001');

  // Alteración de valor económico debe invalidar la firma ECDSA
  const tampered = structuredClone(cert.signedFicha);
  tampered.vfUsd = 999.99;
  const checkTampered = await verifySignedCertificateBundle(tampered);
  assert.equal(checkTampered.valid, false);

  // Exposición de geoExact debe ser rechazada
  const leaked = structuredClone(cert.signedFicha);
  leaked.reservedData.geoExact = { lat: 10.221, lng: -64.712 };
  const checkLeaked = await verifySignedCertificateBundle(leaked);
  assert.equal(checkLeaked.valid, false);
  assert.equal(checkLeaked.reason, 'geoExact_no_aislado');
});

test('P1: permisos de Certificados IDU exclusivos para perfil PP o Auditor', () => {
  assert.equal(evaluateFeatureAccess('PI', 'iduCertificates', { governanceRole: 'USER' }).allowed, false);
  assert.equal(evaluateFeatureAccess('PE', 'iduCertificates', { governanceRole: 'USER' }).allowed, false);
  assert.equal(evaluateFeatureAccess('PP', 'iduCertificates', { governanceRole: 'USER' }).allowed, true);
  assert.equal(evaluateFeatureAccess('PI', 'iduCertificates', { governanceRole: 'AUDITOR' }).allowed, true);
});
