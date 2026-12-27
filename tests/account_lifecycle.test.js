import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCOUNT_ACTIVITY_KEY,
  ACCOUNT_STATES,
  getAccountActivityState,
  recordUserActivity,
  evaluateAccountInactivity,
  countValidUserUfs,
  evaluateProfileUpgradeEligibility,
  runAccountLifecycleAudit,
  downgradeProfileToPI,
  mergeRestoredActivityState
} from '../src/domain/accountLifecycle.js';
import { saveProfileVerification, getProfileVerificationState } from '../src/domain/profileAccess.js';
import { COLLECTIONS_STORAGE_KEY } from '../src/services/collectionsEngine.js';
import { EVENTS_CONFIG_KEY, buildContextualBillboardSlides } from '../src/services/billboardEngine.js';
import { buildCloudIndexPayload } from '../src/services/cloudDriveSync.js';

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
}

test('Ciclo de vida: evaluateAccountInactivity clasifica activo (<30d), inactivo (30-89d) y en reposo (>=90d)', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const now = Date.UTC(2026, 11, 23, 12, 0, 0);

  const active = evaluateAccountInactivity(new Date(now - 5 * DAY).toISOString(), { nowMs: now });
  assert.equal(active.status, ACCOUNT_STATES.ACTIVE);
  assert.equal(active.shouldReleaseCommitments, false);
  assert.equal(active.balancePreserved, true);

  const inactive = evaluateAccountInactivity(new Date(now - 30 * DAY).toISOString(), { nowMs: now });
  assert.equal(inactive.status, ACCOUNT_STATES.INACTIVE);
  assert.equal(inactive.shouldReleaseCommitments, true);
  assert.equal(inactive.balancePreserved, true);

  const repose = evaluateAccountInactivity(new Date(now - 95 * DAY).toISOString(), { nowMs: now });
  assert.equal(repose.status, ACCOUNT_STATES.REPOSE);
  assert.equal(repose.shouldReleaseCommitments, true);
  assert.equal(repose.balancePreserved, true);

  // Respeta overrides de política firmada
  const custom = evaluateAccountInactivity(new Date(now - 10 * DAY).toISOString(), {
    nowMs: now,
    inactivityDays: 7,
    reposeDays: 14
  });
  assert.equal(custom.status, ACCOUNT_STATES.INACTIVE);
});

test('Ciclo de vida: auditoría libera colecciones/vallas activas preservando guías y saldo JPK, y reactiva al volver', () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const DAY = 24 * 60 * 60 * 1000;
    const now = Date.UTC(2026, 11, 23, 12, 0, 0);
    const oldIso = new Date(now - 40 * DAY).toISOString();

    globalThis.localStorage.setItem(ACCOUNT_ACTIVITY_KEY, JSON.stringify({
      lastActivityAt: oldIso,
      lastAction: 'search',
      status: 'active',
      lastReleaseAt: null
    }));

    globalThis.localStorage.setItem(COLLECTIONS_STORAGE_KEY, JSON.stringify([
      { id: 'COL-USER-1', kind: 'CP', status: 'active', sponsorOwnerKey: 'self:local', iduIds: ['IDU-1', 'IDU-2'] },
      { id: 'COL-GUIDE-1', kind: 'CP', status: 'active', isSeedGuide: true, sponsorOwnerKey: 'self:guide', iduIds: ['SEED-1'] }
    ]));

    globalThis.localStorage.setItem(EVENTS_CONFIG_KEY, JSON.stringify([
      { id: 'EVT-USER-1', kind: 'Concurso', title: 'Concurso Activo', keywords: 'mar' },
      { id: 'EVT-GUIDE-1', kind: 'Evento', isGuideExample: true, title: 'Ejemplo Guía', keywords: 'sol' }
    ]));

    const audit = runAccountLifecycleAudit({ currentProfile: 'PE', balanceJpk: 125.5, nowMs: now });
    assert.equal(audit.evaluation.status, ACCOUNT_STATES.INACTIVE);
    assert.equal(audit.released.releasedCollectionsCount, 1);
    assert.equal(audit.released.freedIduCount, 2);
    assert.equal(audit.released.pausedCampaignsCount, 1);
    assert.equal(audit.released.preservedBalanceJpk, 125.5);

    const colsAfter = JSON.parse(globalThis.localStorage.getItem(COLLECTIONS_STORAGE_KEY));
    assert.equal(colsAfter.find((c) => c.id === 'COL-USER-1').status, 'released_inactive');
    assert.equal(colsAfter.find((c) => c.id === 'COL-GUIDE-1').status, 'active');

    const slides = buildContextualBillboardSlides({
      customConfigs: JSON.parse(globalThis.localStorage.getItem(EVENTS_CONFIG_KEY))
    });
    assert.equal(slides.some((s) => s.id === 'EVT-USER-1'), false);
    assert.equal(slides.some((s) => s.id === 'EVT-GUIDE-1'), true);

    // Segunda auditoría inmediata no duplica liberación
    const audit2 = runAccountLifecycleAudit({ currentProfile: 'PE', balanceJpk: 125.5, nowMs: now + 1000 });
    assert.equal(audit2.released, null);

    // Actividad reactiva la cuenta
    const reactivated = recordUserActivity('upload', now + 5000);
    assert.equal(reactivated.status, ACCOUNT_STATES.ACTIVE);
    assert.ok(reactivated.reactivatedAt);
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('Umbrales de ascenso (50/80 UF válidas): conteo, validación y bypass', () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const items = [
      { id: 'U1', isUserUpload: true, omega: 0.72, dimensions: { control: 0 }, available: true, thumbnailUrl: 'data:image/jpeg;base64,aaa' },
      { id: 'U2', isUserUpload: true, omega: 0.65, dimensions: { control: 0.1 }, sourceMetadata: { containsPeople: true }, thumbnailUrl: 'data:image/jpeg;base64,bbb' },
      { id: 'EXT', isUserUpload: false, omega: 0.9, dimensions: { control: 0 }, thumbnailUrl: 'data:image/jpeg;base64,ccc' },
      { id: 'DER', isUserUpload: true, isDerivative: true, omega: 0.8, dimensions: { control: 0 }, thumbnailUrl: 'data:image/jpeg;base64,ddd' },
      { id: 'DOC', isUserUpload: true, omega: 0.5, dimensions: { control: 0.85 }, sourceMetadata: { isSensitiveDocument: true }, thumbnailUrl: 'data:image/jpeg;base64,eee' },
      { id: 'Z0', isUserUpload: true, omega: 0, dimensions: { control: 0 }, thumbnailUrl: 'data:image/jpeg;base64,fff' },
      { id: 'SVG', isUserUpload: true, omega: 0.8, dimensions: { control: 0 }, thumbnailUrl: 'data:image/svg+xml;utf8,<svg></svg>' }
    ];
    assert.equal(countValidUserUfs(items), 2);

    assert.equal(evaluateProfileUpgradeEligibility({ targetProfile: 'PE', validUfCount: 49, activeReferralsCount: 3 }).allowed, false);
    assert.equal(evaluateProfileUpgradeEligibility({ targetProfile: 'PE', validUfCount: 49, activeReferralsCount: 3 }).missingUfCount, 1);
    assert.equal(evaluateProfileUpgradeEligibility({ targetProfile: 'PE', validUfCount: 50, activeReferralsCount: 2 }).allowed, false);
    assert.equal(evaluateProfileUpgradeEligibility({ targetProfile: 'PE', validUfCount: 50, activeReferralsCount: 2 }).missingReferralsCount, 1);
    assert.equal(evaluateProfileUpgradeEligibility({ targetProfile: 'PE', validUfCount: 50, activeReferralsCount: 3 }).allowed, true);
    assert.equal(evaluateProfileUpgradeEligibility({ targetProfile: 'PP', validUfCount: 79, currentProfile: 'PE' }).allowed, false);
    assert.equal(evaluateProfileUpgradeEligibility({ targetProfile: 'PP', validUfCount: 80, currentProfile: 'PE' }).allowed, true);
    assert.equal(evaluateProfileUpgradeEligibility({ targetProfile: 'PP', validUfCount: 80, activeReferralsCount: 2, currentProfile: 'PI' }).allowed, false);
    assert.equal(evaluateProfileUpgradeEligibility({ targetProfile: 'PP', validUfCount: 80, activeReferralsCount: 3, currentProfile: 'PI' }).allowed, true);
    assert.equal(evaluateProfileUpgradeEligibility({ targetProfile: 'PP', validUfCount: 2, activeReferralsCount: 0, bypassThresholds: true }).allowed, true);

    const blocked = saveProfileVerification({
      targetProfile: 'PE',
      displayName: 'Farid',
      contact: 'farid@joubipick.org',
      validUfCount: 12,
      activeReferralsCount: 1
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.eligibility.requiredUfCount, 50);
    assert.equal(blocked.eligibility.requiredReferralsCount, 3);

    const blockedOnlyRefs = saveProfileVerification({
      targetProfile: 'PE',
      displayName: 'Farid',
      contact: 'farid@joubipick.org',
      validUfCount: 50,
      activeReferralsCount: 2
    });
    assert.equal(blockedOnlyRefs.ok, false);
    assert.equal(blockedOnlyRefs.eligibility.ufMet, true);
    assert.equal(blockedOnlyRefs.eligibility.referralsMet, false);
    assert.match(blockedOnlyRefs.error, /3 invitados activos/);

    const ok = saveProfileVerification({
      targetProfile: 'PE',
      displayName: 'Farid',
      contact: 'farid@joubipick.org',
      validUfCount: 50,
      activeReferralsCount: 3
    });
    assert.equal(ok.ok, true);
    assert.equal(getProfileVerificationState().verifiedLevel, 'PE');

    const okBypass = saveProfileVerification({
      targetProfile: 'PP',
      displayName: 'Farid',
      contact: 'farid@joubipick.org',
      validUfCount: 10,
      activeReferralsCount: 0,
      bypassThresholds: true
    });
    assert.equal(okBypass.ok, true);
    assert.equal(getProfileVerificationState().verifiedLevel, 'PP');
  } finally {
    globalThis.localStorage = prevStorage;
  }
});

test('Regreso ordenado a PI y respaldo accountActivity en índice de continuidad', () => {
  const prevStorage = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    saveProfileVerification({ targetProfile: 'PP', displayName: 'Elena', contact: 'elena@example.com' });
    globalThis.localStorage.setItem(COLLECTIONS_STORAGE_KEY, JSON.stringify([
      { id: 'COL-P1', kind: 'CC', status: 'active', sponsorOwnerKey: 'self:local', iduIds: ['A', 'B', 'C'] }
    ]));
    globalThis.localStorage.setItem(EVENTS_CONFIG_KEY, JSON.stringify([
      { id: 'EVT-P1', kind: 'Patrocinado', title: 'Valla de prueba' }
    ]));

    const res = downgradeProfileToPI({ currentProfile: 'PP', balanceJpk: 42.75 });
    assert.equal(res.ok, true);
    assert.equal(res.newProfile, 'PI');
    assert.equal(res.releasedCollectionsCount, 1);
    assert.equal(res.freedIduCount, 3);
    assert.equal(res.pausedCampaignsCount, 1);
    assert.equal(res.preservedBalanceJpk, 42.75);

    const ver = getProfileVerificationState();
    assert.equal(ver.verifiedLevel, 'PI');
    assert.equal(ver.displayName, 'Elena');
    assert.equal(ver.contact, 'elena@example.com');

    const cols = JSON.parse(globalThis.localStorage.getItem(COLLECTIONS_STORAGE_KEY));
    assert.equal(cols[0].status, 'released_downgrade');

    const act = getAccountActivityState();
    const payload = buildCloudIndexPayload({ items: [], accountActivity: act });
    assert.equal(payload.accountActivity.downgradedFrom, 'PP');

    const futureIso = new Date(Date.now() + 60000).toISOString();
    const merged = mergeRestoredActivityState({ lastActivityAt: futureIso, lastAction: 'mobile_sync' });
    assert.equal(merged.lastActivityAt, futureIso);
    assert.equal(merged.lastAction, 'mobile_sync');
  } finally {
    globalThis.localStorage = prevStorage;
  }
});
