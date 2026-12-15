import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GOVERNANCE_ROLES,
  setGovernanceRole,
  setupAuditorPrivateKey,
  unlockAuditorEditMode,
  lockAuditorEditMode,
  isAuditorEditUnlocked,
  canEditGovernancePolicy,
  evaluateFeatureAccess
} from '../src/domain/profileAccess.js';
import {
  TRANSFER_POLICIES,
  saveDataTransferPolicy,
  requestDataTransferAuthorization,
  getMasterDataCounter,
  getTransferButtonState,
  resolveDataTransferRequest
} from '../src/services/dataTransferControl.js';

function withMockStorage(fn) {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  };
  return Promise.resolve().then(fn).finally(() => {
    delete globalThis.localStorage;
  });
}

test('Auditor (figura máxima): acceso total en modo lectura y paso a edición con clave privada SHA-256', async () => {
  await withMockStorage(async () => {
    setGovernanceRole(GOVERNANCE_ROLES.AUDITOR);
    const acc = evaluateFeatureAccess('PI', 'masterDataControl', { governanceRole: 'AUDITOR' });
    assert.equal(acc.allowed, true);
    assert.equal(acc.readOnly, true);
    assert.equal(canEditGovernancePolicy('AUDITOR'), false);

    const setup = await setupAuditorPrivateKey('miClaveSecreta2026');
    assert.equal(setup.ok, true);
    assert.equal(isAuditorEditUnlocked(), true);
    assert.equal(canEditGovernancePolicy('AUDITOR'), true);

    lockAuditorEditMode();
    assert.equal(isAuditorEditUnlocked(), false);

    const bad = await unlockAuditorEditMode('claveErronea');
    assert.equal(bad.ok, false);
    assert.equal(isAuditorEditUnlocked(), false);

    const good = await unlockAuditorEditMode('miClaveSecreta2026');
    assert.equal(good.ok, true);
    assert.equal(isAuditorEditUnlocked(), true);
  });
});

test('Solicitudes AD: políticas independientes (Autorizado / Diferido 24h / Suspendido) y liberación tras 24h', async () => {
  await withMockStorage(async () => {
    saveDataTransferPolicy({
      exportPolicy: TRANSFER_POLICIES.DEFERRED_24H,
      importPolicy: TRANSFER_POLICIES.SUSPENDED,
      autoBlockEnabled: false
    });

    const t0 = 1_700_000_000_000;
    const imp = await requestDataTransferAuthorization({ action: 'import', profile: 'PE', actorId: 'PE:Ana', ufCount: 10, nowMs: t0 });
    assert.equal(imp.ok, false);
    assert.equal(imp.decision, TRANSFER_POLICIES.SUSPENDED);

    const exp1 = await requestDataTransferAuthorization({ action: 'export', profile: 'PE', actorId: 'PE:Ana', ufCount: 10, nowMs: t0 });
    assert.equal(exp1.ok, false);
    assert.equal(exp1.decision, TRANSFER_POLICIES.DEFERRED_24H);

    // Antes de 24 h sigue diferida
    const expMid = await requestDataTransferAuthorization({ action: 'export', profile: 'PE', actorId: 'PE:Ana', ufCount: 10, nowMs: t0 + 3_600_000 });
    assert.equal(expMid.ok, false);
    assert.equal(expMid.decision, TRANSFER_POLICIES.DEFERRED_24H);

    // Pasadas 24 h se autoriza automáticamente
    const expDone = await requestDataTransferAuthorization({ action: 'export', profile: 'PE', actorId: 'PE:Ana', ufCount: 10, nowMs: t0 + 25 * 3_600_000 });
    assert.equal(expDone.ok, true);
    assert.equal(expDone.decision, TRANSFER_POLICIES.AUTHORIZED);
  });
});

test('Contador Maestro y bloqueo automático por alta frecuencia', async () => {
  await withMockStorage(async () => {
    saveDataTransferPolicy({
      exportPolicy: TRANSFER_POLICIES.AUTHORIZED,
      importPolicy: TRANSFER_POLICIES.AUTHORIZED,
      autoBlockEnabled: true,
      userMax24hBeforeDefer: 2,
      userMax24hBeforeSuspend: 3
    });

    const t0 = 1_700_000_000_000;
    const r1 = await requestDataTransferAuthorization({ action: 'export', profile: 'PP', actorId: 'PP:Luis', ufCount: 20, nowMs: t0 });
    const r2 = await requestDataTransferAuthorization({ action: 'export', profile: 'PP', actorId: 'PP:Luis', ufCount: 20, nowMs: t0 + 1000 });
    const r3 = await requestDataTransferAuthorization({ action: 'export', profile: 'PP', actorId: 'PP:Luis', ufCount: 20, nowMs: t0 + 2000 });
    const r4 = await requestDataTransferAuthorization({ action: 'import', profile: 'PP', actorId: 'PP:Luis', ufCount: 20, nowMs: t0 + 3000 });

    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);
    assert.equal(r3.ok, false);
    assert.equal(r3.decision, TRANSFER_POLICIES.DEFERRED_24H);
    assert.equal(r3.autoBlocked, true);
    assert.equal(r4.ok, false);
    assert.equal(r4.decision, TRANSFER_POLICIES.SUSPENDED);
    assert.equal(r4.autoBlocked, true);

    const counter = getMasterDataCounter(t0 + 4000);
    assert.equal(counter.totalRequests, 4);
    assert.equal(counter.autoBlockedCount, 2);
    assert.equal(counter.totalUfVolume, 80);
  });
});

test('Botón Exportar/Importar cambia a "Por autorizar" en diferido/suspendido y vuelve al resolver', async () => {
  await withMockStorage(async () => {
    saveDataTransferPolicy({
      exportPolicy: TRANSFER_POLICIES.DEFERRED_24H,
      importPolicy: TRANSFER_POLICIES.SUSPENDED,
      autoBlockEnabled: false
    });

    const t0 = 1_700_000_000_000;
    assert.equal(getTransferButtonState('export', 'PE:Ana', t0).state, 'ready');
    assert.equal(getTransferButtonState('import', 'PE:Ana', t0).state, 'ready');

    const expReq = await requestDataTransferAuthorization({ action: 'export', profile: 'PE', actorId: 'PE:Ana', ufCount: 10, nowMs: t0 });
    assert.equal(expReq.ok, false);
    assert.equal(getTransferButtonState('export', 'PE:Ana', t0 + 1000).state, 'pending_auth');

    // Al autorizar el Administrador, vuelve a "Exportar" y el siguiente clic se ejecuta
    resolveDataTransferRequest(expReq.requestId, 'authorized', t0 + 2000);
    assert.equal(getTransferButtonState('export', 'PE:Ana', t0 + 2500).state, 'ready');
    const expAfter = await requestDataTransferAuthorization({ action: 'export', profile: 'PE', actorId: 'PE:Ana', ufCount: 10, nowMs: t0 + 3000 });
    assert.equal(expAfter.ok, true);

    // En suspendido cambia a "Por autorizar" y al denegar vuelve a "Importar"
    const impReq = await requestDataTransferAuthorization({ action: 'import', profile: 'PE', actorId: 'PE:Ana', ufCount: 10, nowMs: t0 + 4000 });
    assert.equal(impReq.ok, false);
    assert.equal(getTransferButtonState('import', 'PE:Ana', t0 + 4500).state, 'pending_auth');

    resolveDataTransferRequest(impReq.requestId, 'denied', t0 + 5000);
    assert.equal(getTransferButtonState('import', 'PE:Ana', t0 + 5500).state, 'ready');
  });
});
