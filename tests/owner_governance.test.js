import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OWNER_EMAIL,
  OWNER_PUBLIC_KEY_JWK,
  computeKeyId,
  generateGovernanceKeyFile,
  unlockGovernanceWithKeyFile,
  getGovernanceSession,
  lockGovernanceSession,
  signPlatformPolicy,
  verifyPlatformPolicy,
  applySignedPolicy,
  getActivePolicy,
  loadPlatformPolicy,
  __resetGovernanceStateForTests
} from '../src/domain/ownerGovernance.js';
import { getGovernanceRole, evaluateFeatureAccess, canEditGovernancePolicy } from '../src/domain/profileAccess.js';

function withMockStorage(fn) {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  __resetGovernanceStateForTests();
  return Promise.resolve().then(fn).finally(() => {
    lockGovernanceSession();
    __resetGovernanceStateForTests();
    delete globalThis.localStorage;
  });
}

test('Propietario: su llave abre sesión OWNER con gobierno total; otras llaves son rechazadas', async () => {
  await withMockStorage(async () => {
    const owner = await generateGovernanceKeyFile({ kind: 'owner' });
    assert.equal(owner.email, OWNER_EMAIL);
    assert.match(owner.keyId, /^KEY-[0-9a-f]{14}$/);

    const other = await generateGovernanceKeyFile({ kind: 'owner' });
    const bad = await unlockGovernanceWithKeyFile(other, { ownerPublicKeyJwk: owner.publicKeyJwk });
    assert.equal(bad.ok, false);
    assert.equal(getGovernanceSession(), null);

    const mixed = { ...owner, privateKeyJwk: other.privateKeyJwk };
    const mix = await unlockGovernanceWithKeyFile(mixed, { ownerPublicKeyJwk: owner.publicKeyJwk });
    assert.equal(mix.ok, false);

    const ok = await unlockGovernanceWithKeyFile(owner, { ownerPublicKeyJwk: owner.publicKeyJwk });
    assert.equal(ok.ok, true);
    assert.equal(ok.role, 'OWNER');
    assert.equal(getGovernanceRole(), 'OWNER');
    assert.equal(canEditGovernancePolicy(), true);
    const acc = evaluateFeatureAccess('PI', 'masterDataControl');
    assert.equal(acc.allowed, true);
    assert.equal(acc.readOnly, false);
  });
});

test('Política firmada: solo el propietario firma, se detecta alteración y se impide retroceso de versión', async () => {
  await withMockStorage(async () => {
    const owner = await generateGovernanceKeyFile({ kind: 'owner' });
    const opts = { ownerPublicKeyJwk: owner.publicKeyJwk };

    const noSession = await signPlatformPolicy({ minValidUfPE: 50 }, { version: 1 });
    assert.equal(noSession.ok, false);

    await unlockGovernanceWithKeyFile(owner, opts);
    const v2 = await signPlatformPolicy({ minValidUfPE: 50, minValidUfPP: 80, inactivityDays: 30 }, { version: 2 });
    assert.equal(v2.ok, true);
    assert.equal((await verifyPlatformPolicy(v2.doc, owner.publicKeyJwk)).ok, true);

    const tampered = { ...v2.doc, params: { ...v2.doc.params, minValidUfPE: 1 } };
    assert.equal((await verifyPlatformPolicy(tampered, owner.publicKeyJwk)).ok, false);

    const intruder = await generateGovernanceKeyFile({ kind: 'owner' });
    assert.equal((await verifyPlatformPolicy(v2.doc, intruder.publicKeyJwk)).ok, false);

    assert.equal((await applySignedPolicy(v2.doc, opts)).ok, true);
    assert.equal(getActivePolicy().version, 2);
    assert.equal(getActivePolicy().params.minValidUfPP, 80);

    const v1 = await signPlatformPolicy({ minValidUfPE: 5 }, { version: 1 });
    const rollback = await applySignedPolicy(v1.doc, opts);
    assert.equal(rollback.ok, false);
    assert.equal(getActivePolicy().params.minValidUfPE, 50);
  });
});

test('Delegados: solo las llaves incluidas por el propietario en la política firmada obtienen su rol', async () => {
  await withMockStorage(async () => {
    const owner = await generateGovernanceKeyFile({ kind: 'owner' });
    const delegate = await generateGovernanceKeyFile({ kind: 'delegate', label: 'Ana' });
    const opts = { ownerPublicKeyJwk: owner.publicKeyJwk };

    const before = await unlockGovernanceWithKeyFile(delegate, opts);
    assert.equal(before.ok, false);

    await unlockGovernanceWithKeyFile(owner, opts);
    const signed = await signPlatformPolicy(
      { delegates: [{ label: 'Ana', role: 'ADMIN', keyId: delegate.keyId, publicKeyJwk: delegate.publicKeyJwk }] },
      { version: 1 }
    );
    await applySignedPolicy(signed.doc, opts);
    lockGovernanceSession();

    const after = await unlockGovernanceWithKeyFile(delegate, opts);
    assert.equal(after.ok, true);
    assert.equal(after.role, 'ADMIN');
    assert.equal(getGovernanceRole(), 'ADMIN');
  });
});

test('loadPlatformPolicy tolera ausencia de policy.json y aplica una versión publicada válida', async () => {
  await withMockStorage(async () => {
    const owner = await generateGovernanceKeyFile({ kind: 'owner' });
    const opts = { ownerPublicKeyJwk: owner.publicKeyJwk };

    const notFound = await loadPlatformPolicy({ ...opts, fetchImpl: async () => ({ ok: false, status: 404 }) });
    assert.equal(notFound.source, 'default');
    assert.equal(notFound.params.minValidUfPE, 50);

    await unlockGovernanceWithKeyFile(owner, opts);
    const signed = await signPlatformPolicy({ minValidUfPE: 60 }, { version: 3 });
    lockGovernanceSession();

    const loaded = await loadPlatformPolicy({ ...opts, fetchImpl: async () => ({ ok: true, json: async () => signed.doc }) });
    assert.equal(loaded.source, 'signed');
    assert.equal(loaded.version, 3);
    assert.equal(loaded.params.minValidUfPE, 60);
  });
});

test('Llave pública registrada del propietario: coincide con KEY-c82569283d6dc2 y rechaza llaves ajenas', async () => {
  await withMockStorage(async () => {
    assert.ok(OWNER_PUBLIC_KEY_JWK);
    assert.equal(OWNER_PUBLIC_KEY_JWK.kty, 'EC');
    assert.equal(OWNER_PUBLIC_KEY_JWK.crv, 'P-256');
    assert.equal('d' in OWNER_PUBLIC_KEY_JWK, false);
    assert.equal(await computeKeyId(OWNER_PUBLIC_KEY_JWK), 'KEY-c82569283d6dc2');

    const randomKey = await generateGovernanceKeyFile({ kind: 'owner' });
    const rejected = await unlockGovernanceWithKeyFile(randomKey);
    assert.equal(rejected.ok, false);
    assert.equal(getGovernanceSession(), null);
  });
});
