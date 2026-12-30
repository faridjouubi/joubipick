/**
 * Ciclo de vida de cuenta, actividad, inactividad (30/90 días) y umbrales de ascenso (50/80 UF)
 * JoubiPick — Centro Integrado de Pensamiento · C.I.P.
 *
 * - Registra la última actividad real del usuario (localStorage + respaldo en /JoubiPick/indice_ad_idu.json).
 * - Al superar `inactivityDays` (30 d por defecto) pasa a `Inactivo`; al superar `reposeDays` (90 d) pasa a `En reposo`.
 * - Libera de forma ordenada colecciones CP/CC activas y pausa concursos/vallas activas,
 *   preservando SIEMPRE intacto el saldo JPK del usuario y sus UF locales.
 * - Regula el paso PI -> PE (50 UF válidas) y PE -> PP (80 UF válidas), ambos configurables
 *   por la política firmada del propietario (`ownerGovernance.js`).
 */

import { t } from '../i18n/index.js';
import { getPolicyParam } from './ownerGovernance.js';
import { releaseCommercialCollectionsBySponsor } from '../services/collectionsEngine.js';
import { pauseSponsoredEventsAndBillboards } from '../services/billboardEngine.js';

export const ACCOUNT_ACTIVITY_KEY = 'joubipick_account_activity_v1';
const PROFILE_VERIFY_STORAGE_KEY = 'joubipick_profile_verification_v1';
const DAY_MS = 24 * 60 * 60 * 1000;

export const ACCOUNT_STATES = Object.freeze({
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  REPOSE: 'repose'
});

export const ACCOUNT_STATE_LABELS = Object.freeze({
  get active() { return t('cfg.state.active'); },
  get inactive() { return t('cfg.state.inactive'); },
  get repose() { return t('cfg.state.repose'); }
});

function readStorageJson(key, fallback) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeStorageJson(key, value) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function parseMs(val) {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const parsed = Date.parse(String(val));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function getAccountActivityState(nowMs = Date.now()) {
  const stored = readStorageJson(ACCOUNT_ACTIVITY_KEY, null);
  if (stored && typeof stored === 'object' && stored.lastActivityAt) {
    return {
      lastActivityAt: stored.lastActivityAt,
      lastAction: String(stored.lastAction || 'interaction'),
      status: ACCOUNT_STATE_LABELS[stored.status] ? stored.status : ACCOUNT_STATES.ACTIVE,
      lastReleaseAt: stored.lastReleaseAt || null,
      releasedSummary: stored.releasedSummary || null,
      downgradedFrom: stored.downgradedFrom || null,
      downgradedAt: stored.downgradedAt || null,
      reactivatedAt: stored.reactivatedAt || null
    };
  }
  const initial = {
    lastActivityAt: new Date(nowMs).toISOString(),
    lastAction: 'init',
    status: ACCOUNT_STATES.ACTIVE,
    lastReleaseAt: null,
    releasedSummary: null,
    downgradedFrom: null,
    downgradedAt: null,
    reactivatedAt: null
  };
  writeStorageJson(ACCOUNT_ACTIVITY_KEY, initial);
  return initial;
}

export function saveAccountActivityState(state) {
  if (!state || typeof state !== 'object') return null;
  writeStorageJson(ACCOUNT_ACTIVITY_KEY, state);
  return state;
}

export function mergeRestoredActivityState(restored, nowMs = Date.now()) {
  const local = getAccountActivityState(nowMs);
  if (!restored || typeof restored !== 'object') return local;
  const localMs = parseMs(local.lastActivityAt);
  const restoredMs = parseMs(restored.lastActivityAt);
  const useRestoredTime = restoredMs > localMs;
  const next = {
    ...local,
    lastActivityAt: useRestoredTime ? new Date(restoredMs).toISOString() : local.lastActivityAt,
    lastAction: useRestoredTime ? String(restored.lastAction || local.lastAction) : local.lastAction,
    lastReleaseAt: parseMs(restored.lastReleaseAt) > parseMs(local.lastReleaseAt)
      ? restored.lastReleaseAt
      : local.lastReleaseAt,
    releasedSummary: parseMs(restored.lastReleaseAt) > parseMs(local.lastReleaseAt)
      ? (restored.releasedSummary || local.releasedSummary)
      : local.releasedSummary
  };
  writeStorageJson(ACCOUNT_ACTIVITY_KEY, next);
  return next;
}

export function recordUserActivity(action = 'interaction', nowMs = Date.now()) {
  const current = getAccountActivityState(nowMs);
  const wasInactive = current.status === ACCOUNT_STATES.INACTIVE || current.status === ACCOUNT_STATES.REPOSE;
  const next = {
    ...current,
    lastActivityAt: new Date(nowMs).toISOString(),
    lastAction: String(action || 'interaction').slice(0, 64),
    status: ACCOUNT_STATES.ACTIVE,
    reactivatedAt: wasInactive ? new Date(nowMs).toISOString() : current.reactivatedAt
  };
  writeStorageJson(ACCOUNT_ACTIVITY_KEY, next);
  return next;
}

export function evaluateAccountInactivity(
  lastActivityAt,
  { nowMs = Date.now(), inactivityDays, reposeDays } = {}
) {
  const inact = Math.max(1, Number(inactivityDays ?? getPolicyParam('inactivityDays') ?? 30) || 30);
  const repRaw = Math.max(1, Number(reposeDays ?? getPolicyParam('reposeDays') ?? 90) || 90);
  const effectiveReposeDays = Math.max(inact + 1, repRaw);

  const lastMs = parseMs(lastActivityAt) || nowMs;
  const elapsedMs = Math.max(0, nowMs - lastMs);
  const daysInactive = Math.floor(elapsedMs / DAY_MS);

  let status = ACCOUNT_STATES.ACTIVE;
  if (daysInactive >= effectiveReposeDays) {
    status = ACCOUNT_STATES.REPOSE;
  } else if (daysInactive >= inact) {
    status = ACCOUNT_STATES.INACTIVE;
  }

  return {
    status,
    label: ACCOUNT_STATE_LABELS[status],
    daysInactive,
    daysUntilInactive: Math.max(0, inact - daysInactive),
    daysUntilRepose: Math.max(0, effectiveReposeDays - daysInactive),
    inactivityDays: inact,
    reposeDays: effectiveReposeDays,
    shouldReleaseCommitments: status !== ACCOUNT_STATES.ACTIVE,
    balancePreserved: true
  };
}

export function isValidUserUfForTier(item) {
  if (!item || !item.isUserUpload || item.isDerivative) return false;
  const thumb = String(item.thumbnailUrl || item.mediaUrl || '');
  if (/^data:image\/svg\+xml/i.test(thumb)) return false;
  if (item.sourceMetadata?.unreadableFormat) return false;
  const opond = Number(item.dimensions?.control ?? item.dimensions?.opond ?? item.dimensions?.otra ?? 0);
  if (opond > 0.5) return false;
  if (item.sourceMetadata?.isSensitiveDocument === true) return false;
  if (Number(item.omega ?? 0) <= 0) return false;
  if (item.available === false) return false;
  return true;
}

export function countValidUserUfs(items = []) {
  let count = 0;
  for (const it of Array.isArray(items) ? items : []) {
    if (isValidUserUfForTier(it)) count++;
  }
  return count;
}

export function evaluateProfileUpgradeEligibility({
  targetProfile = 'PE',
  validUfCount = 0,
  activeReferralsCount = 0,
  currentProfile = 'PI',
  policy = null,
  bypassThresholds = false
} = {}) {
  const norm = String(targetProfile || 'PE').toUpperCase();
  const curNorm = String(currentProfile || 'PI').toUpperCase();
  const safeCount = Math.max(0, Math.floor(Number(validUfCount) || 0));
  const safeRefs = Math.max(0, Math.floor(Number(activeReferralsCount) || 0));
  if (norm === 'PI') {
    return {
      targetProfile: 'PI',
      validUfCount: safeCount,
      requiredUfCount: 0,
      missingUfCount: 0,
      progressPct: 100,
      activeReferralsCount: safeRefs,
      requiredReferralsCount: 0,
      referralMinValidUf: 0,
      missingReferralsCount: 0,
      referralsProgressPct: 100,
      ufMet: true,
      referralsMet: true,
      allowed: true,
      bypassed: false
    };
  }
  const required = norm === 'PP'
    ? Math.max(0, Number(policy?.minValidUfPP ?? getPolicyParam('minValidUfPP') ?? 80) || 0)
    : Math.max(0, Number(policy?.minValidUfPE ?? getPolicyParam('minValidUfPE') ?? 50) || 0);
  const referralMinValidUf = Math.max(
    0,
    Math.floor(Number(policy?.referralMinValidUf ?? getPolicyParam('referralMinValidUf') ?? 5) || 0)
  );
  const needsReferralGate = (norm === 'PE') || (norm === 'PP' && curNorm !== 'PE' && curNorm !== 'PP');
  const requiredReferralsCount = needsReferralGate
    ? Math.max(0, Math.floor(Number(policy?.referralsRequiredPE ?? getPolicyParam('referralsRequiredPE') ?? 3) || 0))
    : 0;

  const missing = Math.max(0, required - safeCount);
  const progressPct = required <= 0 ? 100 : Math.min(100, Math.round((safeCount / required) * 100));
  const ufMet = safeCount >= required;

  const missingReferralsCount = Math.max(0, requiredReferralsCount - safeRefs);
  const referralsProgressPct = requiredReferralsCount <= 0
    ? 100
    : Math.min(100, Math.round((safeRefs / requiredReferralsCount) * 100));
  const referralsMet = safeRefs >= requiredReferralsCount;

  const met = ufMet && referralsMet;
  return {
    targetProfile: norm === 'PP' ? 'PP' : 'PE',
    validUfCount: safeCount,
    requiredUfCount: required,
    missingUfCount: missing,
    progressPct,
    activeReferralsCount: safeRefs,
    requiredReferralsCount,
    referralMinValidUf,
    missingReferralsCount,
    referralsProgressPct,
    ufMet,
    referralsMet,
    allowed: Boolean(bypassThresholds || met),
    bypassed: Boolean(bypassThresholds && !met)
  };
}

export function runAccountLifecycleAudit({
  currentProfile = 'PI',
  balanceJpk = 0,
  nowMs = Date.now(),
  policy = null
} = {}) {
  const state = getAccountActivityState(nowMs);
  const evaluation = evaluateAccountInactivity(state.lastActivityAt, {
    nowMs,
    inactivityDays: policy?.inactivityDays,
    reposeDays: policy?.reposeDays
  });

  const lastActivityMs = parseMs(state.lastActivityAt);
  const lastReleaseMs = parseMs(state.lastReleaseAt);
  const needsRelease = evaluation.shouldReleaseCommitments && lastReleaseMs < lastActivityMs;

  let released = null;
  let stateChanged = state.status !== evaluation.status;

  const nextState = {
    ...state,
    status: evaluation.status
  };

  if (needsRelease) {
    const reason = evaluation.status === ACCOUNT_STATES.REPOSE ? 'repose_90d' : 'inactivity_30d';
    const colRes = releaseCommercialCollectionsBySponsor({ sponsorOwnerKey: 'self:local', reason, nowMs });
    const billRes = pauseSponsoredEventsAndBillboards({ reason, nowMs });
    released = {
      reason,
      previousProfile: currentProfile,
      releasedCollectionsCount: colRes.releasedCount,
      freedIduCount: colRes.freedIduCount,
      pausedCampaignsCount: billRes.pausedCount,
      preservedBalanceJpk: Number(balanceJpk) || 0
    };
    nextState.lastReleaseAt = new Date(nowMs).toISOString();
    nextState.releasedSummary = released;
    stateChanged = true;
  }

  if (stateChanged) {
    writeStorageJson(ACCOUNT_ACTIVITY_KEY, nextState);
  }

  return {
    audited: true,
    stateChanged,
    evaluation,
    released,
    state: nextState
  };
}

export function downgradeProfileToPI({
  currentProfile = 'PE',
  balanceJpk = 0,
  nowMs = Date.now()
} = {}) {
  const prev = String(currentProfile || 'PE').toUpperCase();
  const colRes = releaseCommercialCollectionsBySponsor({
    sponsorOwnerKey: 'self:local',
    reason: 'downgrade_to_pi',
    nowMs
  });
  const billRes = pauseSponsoredEventsAndBillboards({
    reason: 'downgrade_to_pi',
    nowMs
  });

  const existingVerify = readStorageJson(PROFILE_VERIFY_STORAGE_KEY, null);
  const nowIso = new Date(nowMs).toISOString();
  const updatedVerify = {
    verifiedLevel: 'PI',
    previousVerifiedLevel: prev,
    displayName: String(existingVerify?.displayName || '').trim(),
    contact: String(existingVerify?.contact || '').trim(),
    verifiedAt: existingVerify?.verifiedAt || null,
    downgradedAt: nowIso
  };
  writeStorageJson(PROFILE_VERIFY_STORAGE_KEY, updatedVerify);

  const curActivity = getAccountActivityState(nowMs);
  const preservedBalanceJpk = Number(balanceJpk) || 0;
  const releasedSummary = {
    reason: 'downgrade_to_pi',
    previousProfile: prev,
    releasedCollectionsCount: colRes.releasedCount,
    freedIduCount: colRes.freedIduCount,
    pausedCampaignsCount: billRes.pausedCount,
    preservedBalanceJpk
  };
  writeStorageJson(ACCOUNT_ACTIVITY_KEY, {
    ...curActivity,
    lastActivityAt: nowIso,
    lastAction: 'downgrade_to_pi',
    status: ACCOUNT_STATES.ACTIVE,
    downgradedFrom: prev,
    downgradedAt: nowIso,
    lastReleaseAt: nowIso,
    releasedSummary
  });

  return {
    ok: true,
    previousProfile: prev,
    newProfile: 'PI',
    releasedCollectionsCount: colRes.releasedCount,
    freedIduCount: colRes.freedIduCount,
    pausedCampaignsCount: billRes.pausedCount,
    preservedBalanceJpk
  };
}
