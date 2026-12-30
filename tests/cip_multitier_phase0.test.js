import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/ufi-index-worker.js';
import {
  CIP_API_VERSION,
  CIP_LICENSE_SCHEMA,
  buildSponsorLicensePayload,
  signSponsorLicense,
  verifySponsorLicenseDocument,
  canRoleAccessGovernance,
  canRoleSeeMasterCorpus,
  canRoleCaptureSnapshot
} from '../src/domain/cipAccessPolicy.js';
import {
  canonicalStringify,
  computeKeyId
} from '../src/domain/ownerGovernance.js';

function createMockKv(seed = {}) {
  const store = new Map(Object.entries(seed));
  const stats = { listCalls: 0, getCalls: 0, putCalls: 0 };
  return {
    stats,
    store,
    resetStats() {
      stats.listCalls = 0;
      stats.getCalls = 0;
      stats.putCalls = 0;
    },
    async get(key, opts) {
      stats.getCalls++;
      if (!store.has(key)) return null;
      const val = store.get(key);
      if (opts?.type === 'json') return typeof val === 'string' ? JSON.parse(val) : structuredClone(val);
      return typeof val === 'string' ? val : JSON.stringify(val);
    },
    async put(key, val) {
      stats.putCalls++;
      store.set(key, typeof val === 'string' ? val : JSON.stringify(val));
    },
    async delete(key) {
      store.delete(key);
    },
    async list() {
      stats.listCalls++;
      return { keys: [], list_complete: true };
    }
  };
}

function bytesToBase64(bytes) {
  return Buffer.from(bytes).toString('base64');
}

async function generateKeyPairInfo() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const [pubRaw, privRaw] = await Promise.all([
    crypto.subtle.exportKey('jwk', pair.publicKey),
    crypto.subtle.exportKey('jwk', pair.privateKey)
  ]);
  const publicKeyJwk = { kty: 'EC', crv: pubRaw.crv, x: pubRaw.x, y: pubRaw.y };
  const keyId = await computeKeyId(publicKeyJwk);
  return { keyPair: pair, publicKeyJwk, privateKeyJwk: privRaw, keyId };
}

async function signEnvelopeWithKey(keyInfo, payload = {}) {
  const envelope = {
    ...payload,
    signerKeyId: keyInfo.keyId,
    issuedAt: new Date().toISOString()
  };
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    keyInfo.keyPair.privateKey,
    new TextEncoder().encode(canonicalStringify(envelope))
  );
  return { envelope, signature: bytesToBase64(new Uint8Array(sig)) };
}

async function signPolicyDoc(ownerKey, { version = 1, delegates = [] } = {}) {
  const unsigned = {
    schema: 'joubipick-policy-v1',
    version,
    issuedAt: new Date().toISOString(),
    ownerEmail: 'farid.joubi@gmail.com',
    ownerKeyId: ownerKey.keyId,
    params: {
      inactivityDays: 30,
      blockMinorsInUfi: true,
      delegates
    }
  };
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    ownerKey.keyPair.privateKey,
    new TextEncoder().encode(canonicalStringify(unsigned))
  );
  return { ...unsigned, signature: bytesToBase64(new Uint8Array(sig)) };
}

function makeRichSeedFixture() {
  const aiAt = '2026-12-28T10:00:00.000Z';
  const items = [
    // Celda K-anónima: Venezuela | maturin (5 UF, 3 nodos distintos)
    {
      idu: 'IDU-SHA-mat0001',
      title: 'Atardecer avenida',
      nodeId: 'NODE-11111111111111',
      issuedAt: '2026-12-28T10:00:00.000Z',
      omega: 0.72,
      vfUsd: 12.5,
      qualityLabel: 'HD',
      dimensions: { social: 0.2, tecnica: 0.8, artistica: 0.7, comercial: 0.4, cultural: 0.6, control: 0.05 },
      tags: [{ termino: 'atardecer', dimension: 'artistica', peso: 0.9 }],
      sourceMetadata: { aiAnalyzedAt: aiAt, aiIndustries: ['turismo'], aiDescription: 'Foto privada desc' },
      geografia: { macro: { ciudad: 'Maturín', pais: 'Venezuela', lat: 9.74, lng: -63.18, source: 'exif' }, geoExact: null },
      thumbnailUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
    },
    {
      idu: 'IDU-SHA-mat0002',
      title: 'Plaza central',
      nodeId: 'NODE-22222222222222',
      issuedAt: '2026-12-28T10:05:00.000Z',
      omega: 0.68,
      vfUsd: 10,
      qualityLabel: 'HD+',
      dimensions: { social: 0.5, tecnica: 0.7, artistica: 0.6, comercial: 0.3, cultural: 0.8, control: 0.0 },
      tags: [{ termino: 'plaza', dimension: 'cultural', peso: 0.85 }],
      sourceMetadata: { aiAnalyzedAt: aiAt, aiIndustries: ['arquitectura'] },
      geografia: { macro: { ciudad: 'Maturín', pais: 'Venezuela', lat: 9.75, lng: -63.19, source: 'gps_dispositivo' }, geoExact: null },
      thumbnailUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
    },
    {
      idu: 'IDU-SHA-mat0003',
      title: 'Café local',
      nodeId: 'NODE-33333333333333',
      issuedAt: '2026-12-28T10:10:00.000Z',
      omega: 0.64,
      vfUsd: 8.5,
      qualityLabel: 'REG',
      dimensions: { social: 0.6, tecnica: 0.6, artistica: 0.5, comercial: 0.9, cultural: 0.4, control: 0.0 },
      tags: [{ termino: 'cafe', dimension: 'comercial', peso: 0.92 }],
      sourceMetadata: { aiAnalyzedAt: aiAt, aiIndustries: ['gastronomia'] },
      geografia: { macro: { ciudad: 'Maturín', pais: 'Venezuela', lat: 9.73, lng: -63.17, source: 'exif' }, geoExact: null }
    },
    {
      idu: 'IDU-SHA-mat0004',
      title: 'Parque norte',
      nodeId: 'NODE-11111111111111',
      issuedAt: '2026-12-28T10:15:00.000Z',
      omega: 0.58,
      vfUsd: 7,
      qualityLabel: 'HD',
      dimensions: { social: 0.3, tecnica: 0.65, artistica: 0.65, comercial: 0.2, cultural: 0.5, control: 0.0 },
      tags: [{ termino: 'parque', dimension: 'social', peso: 0.8 }],
      sourceMetadata: { aiAnalyzedAt: aiAt },
      geografia: { macro: { ciudad: 'Maturín', pais: 'Venezuela', lat: 9.76, lng: -63.20, source: 'exif' }, geoExact: null }
    },
    {
      idu: 'IDU-SHA-mat0005',
      title: 'Fachada histórica',
      nodeId: 'NODE-22222222222222',
      issuedAt: '2026-12-28T10:20:00.000Z',
      omega: 0.77,
      vfUsd: 15,
      qualityLabel: 'HD',
      dimensions: { social: 0.2, tecnica: 0.75, artistica: 0.8, comercial: 0.5, cultural: 0.9, control: 0.0 },
      tags: [{ termino: 'arquitectura', dimension: 'cultural', peso: 0.95 }],
      sourceMetadata: { aiAnalyzedAt: aiAt },
      geografia: { macro: { ciudad: 'Maturín', pais: 'Venezuela', lat: 9.74, lng: -63.16, source: 'exif' }, geoExact: null }
    },
    // Celda pequeña suprimida por K-anonimato (2 UF, 1 nodo) en Colombia
    {
      idu: 'IDU-SHA-col0001',
      title: 'Calle Bochalema',
      nodeId: 'NODE-44444444444444',
      issuedAt: '2026-12-28T10:25:00.000Z',
      omega: 0.61,
      vfUsd: 6,
      qualityLabel: 'HD',
      dimensions: { social: 0.3, tecnica: 0.6, artistica: 0.5, comercial: 0.2, cultural: 0.4, control: 0.0 },
      tags: [{ termino: 'calle', dimension: 'lugar', peso: 0.75 }],
      sourceMetadata: { aiAnalyzedAt: aiAt },
      geografia: { macro: { ciudad: 'Bochalema', pais: 'Colombia', lat: 7.61, lng: -72.64, source: 'exif' }, geoExact: null }
    },
    {
      idu: 'IDU-SHA-col0002',
      title: 'Montaña Bochalema',
      nodeId: 'NODE-44444444444444',
      issuedAt: '2026-12-28T10:30:00.000Z',
      omega: 0.69,
      vfUsd: 9,
      qualityLabel: 'HD',
      dimensions: { social: 0.2, tecnica: 0.7, artistica: 0.7, comercial: 0.2, cultural: 0.5, control: 0.0 },
      tags: [{ termino: 'montana', dimension: 'lugar', peso: 0.88 }],
      sourceMetadata: { aiAnalyzedAt: aiAt },
      geografia: { macro: { ciudad: 'Bochalema', pais: 'Colombia', lat: 7.62, lng: -72.65, source: 'exif' }, geoExact: null }
    },
    // Otra celda K-anónima fuera de Venezuela (España: 5 UF, 3 nodos) para probar allowedRegions
    ...['1', '2', '3', '4', '5'].map((idx) => ({
      idu: `IDU-SHA-esp000${idx}`,
      title: `Madrid ${idx}`,
      nodeId: `NODE-5555555555555${(Number(idx) % 3) + 1}`,
      issuedAt: `2026-12-28T11:0${idx}:00.000Z`,
      omega: 0.65,
      vfUsd: 11,
      qualityLabel: 'HD',
      dimensions: { social: 0.3, tecnica: 0.7, artistica: 0.6, comercial: 0.4, cultural: 0.7, control: 0.0 },
      tags: [{ termino: 'madrid', dimension: 'lugar', peso: 0.8 }],
      sourceMetadata: { aiAnalyzedAt: aiAt },
      geografia: { macro: { ciudad: 'Madrid', pais: 'España', lat: 40.42, lng: -3.70, source: 'exif' }, geoExact: null }
    })),
    // Sin verificación IA (Fail-Closed en sponsor y master por defecto)
    {
      idu: 'IDU-SHA-unv0001',
      title: 'Sin IA aún',
      nodeId: 'NODE-11111111111111',
      issuedAt: '2026-12-28T12:00:00.000Z',
      omega: 0.55,
      vfUsd: 5,
      qualityLabel: 'HD',
      dimensions: { social: 0.2, tecnica: 0.5, artistica: 0.5, comercial: 0.2, cultural: 0.2, control: 0.0 },
      tags: [{ termino: 'pendiente', dimension: 'general', peso: 0.5 }],
      sourceMetadata: {},
      geografia: { macro: { ciudad: 'Maturín', pais: 'Venezuela', lat: 9.74, lng: -63.18 }, geoExact: null }
    },
    // Bloqueos duros de privacidad/OPOND (nunca salen ni en master ni en sponsor)
    {
      idu: 'IDU-SHA-blk-opond',
      title: 'OPOND alto',
      nodeId: 'NODE-99999999999999',
      omega: 0.5,
      dimensions: { control: 0.85 },
      sourceMetadata: { aiAnalyzedAt: aiAt },
      geografia: { macro: { ciudad: 'Maturín', pais: 'Venezuela' }, geoExact: null }
    },
    {
      idu: 'IDU-SHA-blk-minor',
      title: 'Menor',
      nodeId: 'NODE-99999999999999',
      omega: 0.7,
      sourceMetadata: { aiAnalyzedAt: aiAt, containsMinor: true },
      geografia: { macro: { ciudad: 'Maturín', pais: 'Venezuela' }, geoExact: null }
    },
    {
      idu: 'IDU-SHA-blk-explicit',
      title: 'Explícito',
      nodeId: 'NODE-99999999999999',
      omega: 0.7,
      sourceMetadata: { aiAnalyzedAt: aiAt, isExplicitOrGraphic: true },
      geografia: { macro: { ciudad: 'Maturín', pais: 'Venezuela' }, geoExact: null }
    },
    {
      idu: 'IDU-SHA-blk-doc',
      title: 'Documento sensible',
      nodeId: 'NODE-99999999999999',
      omega: 0.7,
      sourceMetadata: { aiAnalyzedAt: aiAt, isSensitiveDocument: true },
      geografia: { macro: { ciudad: 'Maturín', pais: 'Venezuela' }, geoExact: null }
    }
  ];

  return {
    __snapshot_fichas_v1__: {
      version: 'f-cip-test-1',
      totalGlobalAd: items.length,
      items
    },
    __snapshot_atlas_v1__: {
      version: 'a-cip-test-1',
      events: [{ id: 'ev-1', kind: 'Concurso', title: 'Reto Luz', status: 'active', organizerRole: 'PE', prizeType: 'money', prizeAmountUsd: 50, tags: ['luz'], createdAt: '2026-12-28T09:00:00.000Z', coverImageUrl: 'data:image/jpeg;base64,/9j/==' }],
      collections: [
        { id: 'col-1', kind: 'CP', title: 'Colección Oriente', status: 'active', sponsorNodeId: 'NODE-11111111111111', topKeywords: ['atardecer'], iduIds: ['IDU-SHA-mat0001'], itemSnapshots: [{ id: 'IDU-SHA-mat0001', thumbnailUrl: 'data:image/jpeg;base64,/9j/==' }], createdAtIso: '2026-12-28T09:00:00.000Z' },
        { id: 'col-2', kind: 'CC', title: 'Colección Colectiva', status: 'active', topKeywords: ['cafe'], iduIds: ['IDU-SHA-mat0003'], createdAtIso: '2026-12-28T09:30:00.000Z' }
      ],
      billboards: [{ id: 'bb-1', kind: 'Patrocinado', title: 'Valla Test', region: 'Global', status: 'active', tags: ['cafe'], nodeId: 'NODE-11111111111111', coverImageUrl: 'https://example.com/v.jpg', createdAt: '2026-12-28T09:00:00.000Z' }]
    },
    __analytics_daily_v1__: {
      version: 'cip-daily-v1',
      snapshots: [{
        date: '2026-12-27',
        usersCount: 4,
        ufCount: 10,
        cpCount: 1,
        ccCount: 1,
        eventsCount: 1,
        billboardsCount: 1,
        snapshotFichasBytes: 54321,
        opondBlockedCount: 4,
        payPendingQueueCount: 2,
        geoExact: null
      }]
    },
    'pay:pending_queue': [{ id: 'dep:1', kind: 'deposit', amountUsd: 25 }]
  };
}

test('cipAccessPolicy: firma ECDSA, verificación, alteración, expiración y revocación', async () => {
  const ownerKey = await generateKeyPairInfo();
  const built = buildSponsorLicensePayload({
    subscriptionId: 'SUB-PRO-2026-001',
    orgName: 'Banco Patrocinante C.A.',
    plan: 'SPONSOR_PRO',
    durationDays: 180,
    ownerKeyId: ownerKey.keyId,
    allowedRegions: ['Venezuela', 'venezuela', 'Colombia']
  });
  assert.equal(built.ok, true);
  assert.equal(built.payload.schema, CIP_LICENSE_SCHEMA);
  assert.deepEqual(built.payload.allowedRegions, ['Venezuela', 'Colombia']);

  const signed = await signSponsorLicense(built.payload, ownerKey.privateKeyJwk);
  const okCheck = await verifySponsorLicenseDocument(signed, { ownerPublicKeyJwk: ownerKey.publicKeyJwk });
  assert.equal(okCheck.ok, true);
  assert.equal(okCheck.role, 'SPONSOR_PRO');

  // Alteración de plan -> firma inválida
  const tampered = { ...signed, plan: 'ENTERPRISE' };
  const badSig = await verifySponsorLicenseDocument(tampered, { ownerPublicKeyJwk: ownerKey.publicKeyJwk });
  assert.equal(badSig.ok, false);
  assert.equal(badSig.error, 'invalid_sponsor_license_signature');

  // Expirada
  const expiredCheck = await verifySponsorLicenseDocument(signed, {
    ownerPublicKeyJwk: ownerKey.publicKeyJwk,
    nowMs: Date.parse(signed.expiresAt) + 1000
  });
  assert.equal(expiredCheck.ok, false);
  assert.equal(expiredCheck.error, 'sponsor_license_expired');

  // Revocada
  const revokedCheck = await verifySponsorLicenseDocument(signed, {
    ownerPublicKeyJwk: ownerKey.publicKeyJwk,
    revokedIds: ['SUB-PRO-2026-001']
  });
  assert.equal(revokedCheck.ok, false);
  assert.equal(revokedCheck.error, 'sponsor_license_revoked');

  // Helpers de rol
  assert.equal(canRoleAccessGovernance('OWNER'), true);
  assert.equal(canRoleAccessGovernance('ADMIN'), false);
  assert.equal(canRoleSeeMasterCorpus('AUDITOR'), true);
  assert.equal(canRoleSeeMasterCorpus('SPONSOR_PRO'), false);
  assert.equal(canRoleCaptureSnapshot('ADMIN'), true);
  assert.equal(canRoleCaptureSnapshot('AUDITOR'), false);
});

test('Worker Fase 0: gobernanza /policy/publish + aislamiento multinivel + K-anonimato + revocación + sync v7', async () => {
  const ownerKey = await generateKeyPairInfo();
  const auditorKey = await generateKeyPairInfo();
  const attackerKey = await generateKeyPairInfo();

  const kv = createMockKv(makeRichSeedFixture());
  const env = { UFI_INDEX: kv, __testOwnerPublicKeyJwk: ownerKey.publicKeyJwk };

  // 0) Health expone cipVersion
  const health = await (await worker.fetch(new Request('https://w.test/api/ufi/health'), env)).json();
  assert.equal(health.version, 'v7');
  assert.equal(health.cipVersion, CIP_API_VERSION);

  // Preparar licencias SPONSOR_PRO (Venezuela), ENTERPRISE (global) y expirada
  const proBuilt = buildSponsorLicensePayload({
    subscriptionId: 'SUB-VE-PRO-01',
    orgName: 'Sponsor Oriente',
    plan: 'SPONSOR_PRO',
    durationDays: 90,
    ownerKeyId: ownerKey.keyId,
    allowedRegions: ['Venezuela']
  });
  const proLicense = await signSponsorLicense(proBuilt.payload, ownerKey.privateKeyJwk);

  const entBuilt = buildSponsorLicensePayload({
    subscriptionId: 'SUB-GLB-ENT-01',
    orgName: 'Global Insights',
    plan: 'ENTERPRISE',
    durationDays: 90,
    ownerKeyId: ownerKey.keyId,
    allowedRegions: ['*']
  });
  const entLicense = await signSponsorLicense(entBuilt.payload, ownerKey.privateKeyJwk);

  const expBuilt = buildSponsorLicensePayload({
    subscriptionId: 'SUB-EXP-01',
    orgName: 'Expired Co',
    plan: 'SPONSOR_PRO',
    issuedAt: '2025-01-01T00:00:00.000Z',
    expiresAt: '2025-02-01T00:00:00.000Z',
    ownerKeyId: ownerKey.keyId
  });
  const expLicense = await signSponsorLicense(expBuilt.payload, ownerKey.privateKeyJwk);

  // 1) Publicar política firmada v2 con delegado AUDITOR
  const policyV2 = await signPolicyDoc(ownerKey, {
    version: 2,
    delegates: [{ label: 'Auditor Externo', role: 'AUDITOR', keyId: auditorKey.keyId, publicKeyJwk: auditorKey.publicKeyJwk }]
  });
  const pubBad = await worker.fetch(new Request('https://w.test/api/governance/policy/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ policyDoc: { ...policyV2, version: 3 } })
  }), env);
  assert.equal(pubBad.status, 401);

  const pubSponsor = await worker.fetch(new Request('https://w.test/api/governance/policy/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sponsorLicense: proLicense, policyDoc: policyV2 })
  }), env);
  assert.equal(pubSponsor.status, 403);

  const pubOk = await worker.fetch(new Request('https://w.test/api/governance/policy/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ policyDoc: policyV2 })
  }), env);
  assert.equal(pubOk.status, 200);

  const getPolicy = await (await worker.fetch(new Request('https://w.test/api/ufi/policy'), env)).json();
  assert.equal(getPolicy.success, true);
  assert.equal(getPolicy.version, 2);
  assert.equal(getPolicy.source, 'signed');

  // Rollback v1 -> 409
  const policyV1 = await signPolicyDoc(ownerKey, { version: 1 });
  const rollbackRes = await worker.fetch(new Request('https://w.test/api/governance/policy/publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ policyDoc: policyV1 })
  }), env);
  assert.equal(rollbackRes.status, 409);

  // 2) Sin auth -> 401
  const noAuth = await worker.fetch(new Request('https://w.test/api/analytics/cip/corpus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}'
  }), env);
  assert.equal(noAuth.status, 401);

  // Firma atacante -> 401
  const attackerAuth = await signEnvelopeWithKey(attackerKey, { action: 'cip_corpus' });
  const badRes = await worker.fetch(new Request('https://w.test/api/analytics/cip/corpus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(attackerAuth)
  }), env);
  assert.equal(badRes.status, 401);

  // 3) OWNER -> master completo sin thumbnails ni bloqueados
  const ownerCorpusAuth = await signEnvelopeWithKey(ownerKey, { action: 'cip_corpus' });
  const ownerRes = await (await worker.fetch(new Request('https://w.test/api/analytics/cip/corpus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(ownerCorpusAuth)
  }), env)).json();
  assert.equal(ownerRes.corpusMode, 'master');
  assert.equal(ownerRes.effectiveRole, 'OWNER');
  assert.equal(ownerRes.geoExact, null);
  assert.equal(ownerRes.summary.excludedPrivacyCount, 4);
  assert.equal(ownerRes.summary.unverifiedCount, 1);
  assert.equal(ownerRes.summary.corpusCount, 12);
  assert.equal(ownerRes.summary.payPendingQueueCount, 1);
  assert.equal(ownerRes.governance.policyVersion, 2);
  assert.ok(ownerRes.records.every((r) => !('thumbnailUrl' in r)));
  assert.ok(ownerRes.records.some((r) => r.nodeId === 'NODE-11111111111111'));
  assert.ok(ownerRes.records.every((r) => !r.idu?.includes('blk-')));

  // 4) AUDITOR delegado lee master, pero recibe 403 en snapshot y revoke
  const auditorAuth = await signEnvelopeWithKey(auditorKey, { action: 'cip_corpus' });
  const auditorCorpus = await (await worker.fetch(new Request('https://w.test/api/analytics/cip/corpus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(auditorAuth)
  }), env)).json();
  assert.equal(auditorCorpus.corpusMode, 'master');
  assert.equal(auditorCorpus.effectiveRole, 'AUDITOR');

  const auditorSnap = await worker.fetch(new Request('https://w.test/api/analytics/cip/snapshot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(await signEnvelopeWithKey(auditorKey, { action: 'cip_snapshot' }))
  }), env);
  assert.equal(auditorSnap.status, 403);

  const auditorRevoke = await worker.fetch(new Request('https://w.test/api/analytics/cip/licenses/revoke', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(await signEnvelopeWithKey(auditorKey, { action: 'revoke_sponsor_license', subscriptionId: 'SUB-VE-PRO-01' }))
  }), env);
  assert.equal(auditorRevoke.status, 403);

  // 5) SPONSOR_PRO -> sponsor_kanon blindado, K-anonimato, allowedRegions, sin escalada
  const proCorpus = await (await worker.fetch(new Request('https://w.test/api/analytics/cip/corpus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sponsorLicense: proLicense, previewAs: 'master' })
  }), env)).json();
  assert.equal(proCorpus.corpusMode, 'sponsor_kanon');
  assert.equal(proCorpus.effectiveRole, 'SPONSOR_PRO');
  assert.equal(proCorpus.isPreview, false);
  assert.equal(proCorpus.summary.corpusCount, 5); // Solo Maturín (España filtrada por allowedRegions)
  assert.equal('governance' in proCorpus, false);
  assert.equal('snapshotFichasBytes' in proCorpus.summary, false);
  assert.equal('opondBlockedCount' in proCorpus.summary, false);
  assert.equal('payPendingQueueCount' in proCorpus.summary, false);
  assert.equal('excludedPrivacyCount' in proCorpus.summary, false);
  for (const r of proCorpus.records) {
    assert.equal('nodeId' in r, false);
    assert.equal('idu' in r, false);
    assert.equal('title' in r, false);
    assert.equal('thumbnailUrl' in r, false);
    assert.equal('control' in r.dimensions, false);
    assert.equal(r.geoExact, null);
    assert.equal(r.macro.pais, 'Venezuela');
  }

  // 6) ENTERPRISE -> sponsor_kanon global con K-anonimato (__other__ para Bochalema) e idu citable
  const entCorpus = await (await worker.fetch(new Request('https://w.test/api/analytics/cip/corpus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sponsorLicense: entLicense })
  }), env)).json();
  assert.equal(entCorpus.corpusMode, 'sponsor_kanon');
  assert.equal(entCorpus.effectiveRole, 'ENTERPRISE');
  assert.equal(entCorpus.summary.corpusCount, 10); // Maturín (5) + Madrid (5)
  assert.equal(entCorpus.summary.suppressedCount, 2); // Bochalema (2 UF, 1 nodo)
  assert.ok(entCorpus.macroCells.some((c) => c.cellKey === '__other__' && c.suppressed === true && c.ufCount === 2));
  assert.ok(entCorpus.records.every((r) => Boolean(r.idu) && !('nodeId' in r)));

  // 7) OWNER previewAs SPONSOR_PRO
  const previewRes = await (await worker.fetch(new Request('https://w.test/api/analytics/cip/corpus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...(await signEnvelopeWithKey(ownerKey, { action: 'cip_corpus' })), previewAs: 'SPONSOR_PRO' })
  }), env)).json();
  assert.equal(previewRes.corpusMode, 'sponsor_kanon');
  assert.equal(previewRes.isPreview, true);
  assert.equal(previewRes.effectiveRole, 'SPONSOR_PRO');

  // 8) /history para patrocinante sanea campos internos
  const sponsorHistory = await (await worker.fetch(new Request('https://w.test/api/analytics/cip/history', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sponsorLicense: proLicense })
  }), env)).json();
  assert.equal(sponsorHistory.corpusMode, 'sponsor_kanon');
  assert.equal('snapshotFichasBytes' in sponsorHistory.latest, false);
  assert.equal('opondBlockedCount' in sponsorHistory.latest, false);
  assert.equal('payPendingQueueCount' in sponsorHistory.latest, false);
  assert.equal('billboardsCount' in sponsorHistory.latest, false);
  assert.equal('snapshotFichasBytes' in sponsorHistory.liveEstimate, false);

  // 9) Licencia expirada -> 403
  const expRes = await worker.fetch(new Request('https://w.test/api/analytics/cip/corpus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sponsorLicense: expLicense })
  }), env);
  assert.equal(expRes.status, 403);
  assert.equal((await expRes.json()).error, 'sponsor_license_expired');

  // 10) Patrocinante intenta revocar -> 403
  const spRevoke = await worker.fetch(new Request('https://w.test/api/analytics/cip/licenses/revoke', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sponsorLicense: proLicense, subscriptionId: 'SUB-GLB-ENT-01' })
  }), env);
  assert.equal(spRevoke.status, 403);

  // 11) OWNER revoca SUB-VE-PRO-01 -> corpus/history devuelven 403; luego restaura -> 200
  const revokeOk = await (await worker.fetch(new Request('https://w.test/api/analytics/cip/licenses/revoke', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(await signEnvelopeWithKey(ownerKey, {
      action: 'revoke_sponsor_license',
      subscriptionId: 'SUB-VE-PRO-01',
      reason: 'non_renewal'
    }))
  }), env)).json();
  assert.equal(revokeOk.success, true);
  assert.equal(revokeOk.revokedCount, 1);

  const afterRevokeCorpus = await worker.fetch(new Request('https://w.test/api/analytics/cip/corpus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sponsorLicense: proLicense })
  }), env);
  assert.equal(afterRevokeCorpus.status, 403);
  assert.equal((await afterRevokeCorpus.json()).error, 'sponsor_license_revoked');

  const afterRevokeHistory = await worker.fetch(new Request('https://w.test/api/analytics/cip/history', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sponsorLicense: proLicense })
  }), env);
  assert.equal(afterRevokeHistory.status, 403);

  const restoreOk = await (await worker.fetch(new Request('https://w.test/api/analytics/cip/licenses/revoke', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(await signEnvelopeWithKey(ownerKey, {
      action: 'restore_sponsor_license',
      subscriptionId: 'SUB-VE-PRO-01'
    }))
  }), env)).json();
  assert.equal(restoreOk.success, true);
  assert.equal(restoreOk.revokedCount, 0);

  const afterRestore = await worker.fetch(new Request('https://w.test/api/analytics/cip/corpus', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sponsorLicense: proLicense })
  }), env);
  assert.equal(afterRestore.status, 200);

  // 12) Invariante GET /api/ufi/sync intacto (0 KV.list, 2 KV.get)
  kv.resetStats();
  const syncRes = await worker.fetch(new Request('https://w.test/api/ufi/sync?vf=none&va=none'), env);
  assert.equal(syncRes.status, 200);
  assert.equal(kv.stats.listCalls, 0);
  assert.equal(kv.stats.getCalls, 2);
});
