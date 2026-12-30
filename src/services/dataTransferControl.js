/**
 * Control de Solicitudes Autorizadas de Exportación e Importación de Data AD (propiedad de JoubiPick).
 * - Solo perfiles PE y PP pueden solicitar exportar o importar paquetes .json de análisis AD.
 * - El Administrador (y el Auditor en modo edición con clave privada) configuran la respuesta:
 *     - 'authorized'   : autoriza de inmediato
 *     - 'deferred_24h' : pospone autorización 24 horas
 *     - 'suspended'    : paraliza autorización
 * - Contador Maestro exclusivo de Administrador y Auditor (en modo lectura o edición).
 * - Bloqueos automáticos por alta frecuencia (por usuario y globales).
 * - Preparado para Nivel 2: sincroniza con `/api/ufi/data-requests` cuando hay un nodo UFI activo.
 */
import { getUfiNodeConfig } from './ufiIndex.js';
import { t } from '../i18n/index.js';

const POLICY_KEY = 'joubipick_data_transfer_policy_v1';
const LOG_KEY = 'joubipick_data_transfer_master_log_v1';
const MAX_LOG_ENTRIES = 500;
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export const TRANSFER_POLICIES = Object.freeze({
  AUTHORIZED: 'authorized',
  DEFERRED_24H: 'deferred_24h',
  SUSPENDED: 'suspended'
});

export const POLICY_LABELS = Object.freeze({
  get authorized() { return t('gov.dtPolAuth'); },
  get deferred_24h() { return t('gov.dtPolDefer'); },
  get suspended() { return t('gov.dtPolSusp'); },
  get denied() { return t('gov.dtPolDenied'); }
});

const DEFAULT_POLICY = Object.freeze({
  exportPolicy: TRANSFER_POLICIES.AUTHORIZED,
  importPolicy: TRANSFER_POLICIES.AUTHORIZED,
  autoBlockEnabled: true,
  userMax24hBeforeDefer: 2,
  userMax24hBeforeSuspend: 3,
  globalMaxPerHour: 20,
  maxUfPerHour: 500,
  updatedAt: null
});

export function getDataTransferPolicy() {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_POLICY };
    const raw = JSON.parse(localStorage.getItem(POLICY_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return { ...DEFAULT_POLICY, ...raw };
    }
  } catch {}
  return { ...DEFAULT_POLICY };
}

export function saveDataTransferPolicy(patch = {}) {
  const cur = getDataTransferPolicy();
  const validValues = new Set(Object.values(TRANSFER_POLICIES));
  const next = {
    ...cur,
    exportPolicy: validValues.has(patch.exportPolicy) ? patch.exportPolicy : cur.exportPolicy,
    importPolicy: validValues.has(patch.importPolicy) ? patch.importPolicy : cur.importPolicy,
    autoBlockEnabled: typeof patch.autoBlockEnabled === 'boolean' ? patch.autoBlockEnabled : cur.autoBlockEnabled,
    userMax24hBeforeDefer: Number.isFinite(Number(patch.userMax24hBeforeDefer))
      ? Math.max(1, Math.min(20, Number(patch.userMax24hBeforeDefer)))
      : cur.userMax24hBeforeDefer,
    userMax24hBeforeSuspend: Number.isFinite(Number(patch.userMax24hBeforeSuspend))
      ? Math.max(2, Math.min(50, Number(patch.userMax24hBeforeSuspend)))
      : cur.userMax24hBeforeSuspend,
    globalMaxPerHour: Number.isFinite(Number(patch.globalMaxPerHour))
      ? Math.max(5, Math.min(500, Number(patch.globalMaxPerHour)))
      : cur.globalMaxPerHour,
    maxUfPerHour: Number.isFinite(Number(patch.maxUfPerHour))
      ? Math.max(50, Math.min(50000, Number(patch.maxUfPerHour)))
      : cur.maxUfPerHour,
    updatedAt: new Date().toISOString()
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(POLICY_KEY, JSON.stringify(next));
    }
  } catch {}
  return next;
}

function loadMasterLog() {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveMasterLog(entries) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LOG_KEY, JSON.stringify(entries.slice(0, MAX_LOG_ENTRIES)));
  } catch {}
}

export function getMasterDataCounter(nowMs = Date.now()) {
  const log = loadMasterLog();
  const policy = getDataTransferPolicy();
  const stats = {
    totalRequests: log.length,
    totalExports: 0,
    totalImports: 0,
    authorizedCount: 0,
    deferredCount: 0,
    suspendedCount: 0,
    autoBlockedCount: 0,
    totalUfVolume: 0,
    lastHourRequests: 0,
    last24hRequests: 0,
    lastHourUf: 0,
    policy,
    recentEntries: log.slice(0, 25)
  };

  for (const e of log) {
    const ts = Number(e.ts || 0);
    const uf = Number(e.ufCount || 0);
    if (e.action === 'export') stats.totalExports++;
    else stats.totalImports++;
    if (e.decision === TRANSFER_POLICIES.AUTHORIZED) stats.authorizedCount++;
    else if (e.decision === TRANSFER_POLICIES.DEFERRED_24H) stats.deferredCount++;
    else if (e.decision === TRANSFER_POLICIES.SUSPENDED) stats.suspendedCount++;
    if (e.autoBlocked) stats.autoBlockedCount++;
    stats.totalUfVolume += uf;
    if (nowMs - ts <= HOUR_MS) {
      stats.lastHourRequests++;
      stats.lastHourUf += uf;
    }
    if (nowMs - ts <= DAY_MS) {
      stats.last24hRequests++;
    }
  }
  return stats;
}

export function formatRemainingTime(unlockAtMs, nowMs = Date.now()) {
  const diff = Math.max(0, Number(unlockAtMs || 0) - nowMs);
  const hrs = Math.floor(diff / HOUR_MS);
  const mins = Math.ceil((diff % HOUR_MS) / 60000);
  if (hrs <= 0) return `${Math.max(1, mins)} min`;
  return `${hrs} h ${mins} min`;
}

/**
 * Evalúa y registra una solicitud de exportación o importación de data AD.
 * Si existe un nodo UFI remoto configurado (Nivel 2), intenta primero autorización firmada en el Worker.
 */
export async function requestDataTransferAuthorization({
  action = 'export',
  profile = 'PE',
  actorId = 'local_actor',
  ufCount = 0,
  nowMs = Date.now()
} = {}) {
  const cleanAction = action === 'import' ? 'import' : 'export';
  const cleanProfile = String(profile || 'PE').toUpperCase();
  const cleanActor = String(actorId || 'local_actor');
  const cleanUf = Math.max(0, Number(ufCount) || 0);

  if (cleanProfile === 'PI') {
    return {
      ok: false,
      decision: TRANSFER_POLICIES.SUSPENDED,
      reason: 'Solo perfiles verificados PE o PP pueden solicitar exportación/importación de análisis AD.'
    };
  }

  // Nivel 2: si hay nodo UFI remoto configurado, consultar autorización central inalterable
  const ufiCfg = getUfiNodeConfig();
  if (ufiCfg?.nodeUrl && typeof fetch === 'function') {
    try {
      const base = String(ufiCfg.nodeUrl).replace(/\/+$/, '');
      const res = await fetch(`${base}/api/ufi/data-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: cleanAction, profile: cleanProfile, actorId: cleanActor, ufCount: cleanUf })
      });
      if (res.ok) {
        const remote = await res.json();
        if (remote?.success) {
          return {
            ok: remote.decision === TRANSFER_POLICIES.AUTHORIZED,
            requestId: remote.requestId,
            decision: remote.decision,
            unlockAt: remote.unlockAt || null,
            autoBlocked: Boolean(remote.autoBlocked),
            reason: remote.reason || '',
            source: 'ufi_worker_v2'
          };
        }
      }
    } catch {}
  }

  // Nivel 1: evaluación local + registro en Contador Maestro
  const policy = getDataTransferPolicy();
  const log = loadMasterLog();

  // Revisar si el Administrador ya autorizó manualmente una solicitud previa lista para usar
  const adminApproved = log.find(
    (e) => e.actorId === cleanActor &&
      e.action === cleanAction &&
      e.decision === TRANSFER_POLICIES.AUTHORIZED &&
      e.resolvedByAdmin &&
      !e.claimed
  );
  if (adminApproved) {
    adminApproved.claimed = true;
    adminApproved.claimedAt = nowMs;
    saveMasterLog(log);
    return {
      ok: true,
      requestId: adminApproved.id,
      decision: TRANSFER_POLICIES.AUTHORIZED,
      reason: 'Solicitud autorizada por el Administrador.',
      source: 'admin_approved'
    };
  }

  // Revisar si el usuario ya tenía una solicitud DIFERIDA para esta acción cuyo plazo de 24h ya venció
  const readyDeferred = log.find(
    (e) => e.actorId === cleanActor &&
      e.action === cleanAction &&
      e.decision === TRANSFER_POLICIES.DEFERRED_24H &&
      !e.claimed &&
      Number(e.unlockAt || 0) <= nowMs
  );
  if (readyDeferred) {
    readyDeferred.claimed = true;
    readyDeferred.claimedAt = nowMs;
    readyDeferred.decision = TRANSFER_POLICIES.AUTHORIZED;
    saveMasterLog(log);
    return {
      ok: true,
      requestId: readyDeferred.id,
      decision: TRANSFER_POLICIES.AUTHORIZED,
      reason: 'Plazo diferido de 24 h cumplido: solicitud autorizada.',
      source: 'deferred_unlocked'
    };
  }

  // Revisar si ya tiene una solicitud DIFERIDA aún en espera
  const pendingDeferred = log.find(
    (e) => e.actorId === cleanActor &&
      e.action === cleanAction &&
      e.decision === TRANSFER_POLICIES.DEFERRED_24H &&
      !e.claimed &&
      Number(e.unlockAt || 0) > nowMs
  );
  if (pendingDeferred) {
    return {
      ok: false,
      requestId: pendingDeferred.id,
      decision: TRANSFER_POLICIES.DEFERRED_24H,
      unlockAt: pendingDeferred.unlockAt,
      reason: `Solicitud ${pendingDeferred.id} por autorizar (diferida): se habilita en ${formatRemainingTime(pendingDeferred.unlockAt, nowMs)}.`,
      source: 'deferred_waiting'
    };
  }

  // Revisar si ya tiene una solicitud SUSPENDIDA pendiente de resolución (evita duplicados)
  const pendingSuspended = log.find(
    (e) => e.actorId === cleanActor &&
      e.action === cleanAction &&
      e.decision === TRANSFER_POLICIES.SUSPENDED &&
      !e.claimed &&
      !e.resolvedAt
  );
  if (pendingSuspended) {
    return {
      ok: false,
      requestId: pendingSuspended.id,
      decision: TRANSFER_POLICIES.SUSPENDED,
      unlockAt: null,
      autoBlocked: Boolean(pendingSuspended.autoBlocked),
      reason: `Solicitud ${pendingSuspended.id} por autorizar (suspendida): pendiente de decisión del Administrador.`,
      source: 'suspended_waiting'
    };
  }

  const user24h = log.filter((e) => e.actorId === cleanActor && nowMs - Number(e.ts || 0) <= DAY_MS);
  const user1hUf = log
    .filter((e) => e.actorId === cleanActor && nowMs - Number(e.ts || 0) <= HOUR_MS)
    .reduce((acc, e) => acc + Number(e.ufCount || 0), 0);
  const global1h = log.filter((e) => nowMs - Number(e.ts || 0) <= HOUR_MS).length;

  let decision = cleanAction === 'export' ? policy.exportPolicy : policy.importPolicy;
  let autoBlocked = false;
  let reason = `Política vigente del Administrador (${POLICY_LABELS[decision] || decision}).`;

  if (policy.autoBlockEnabled && decision !== TRANSFER_POLICIES.SUSPENDED) {
    if (global1h >= policy.globalMaxPerHour) {
      decision = TRANSFER_POLICIES.SUSPENDED;
      autoBlocked = true;
      reason = `Bloqueo automático preventivo: pico global de solicitudes (${global1h}/h).`;
    } else if (user24h.length >= policy.userMax24hBeforeSuspend || (user1hUf + cleanUf) > policy.maxUfPerHour) {
      decision = TRANSFER_POLICIES.SUSPENDED;
      autoBlocked = true;
      reason = 'Bloqueo automático por alta frecuencia de solicitudes en 24 h. Pendiente de revisión del Administrador.';
    } else if (user24h.length >= policy.userMax24hBeforeDefer && decision === TRANSFER_POLICIES.AUTHORIZED) {
      decision = TRANSFER_POLICIES.DEFERRED_24H;
      autoBlocked = true;
      reason = 'Frecuencia elevada detectada: solicitud escalada automáticamente a Diferido (24 h).';
    }
  }

  const requestId = `REQ-${nowMs.toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
  const unlockAt = decision === TRANSFER_POLICIES.DEFERRED_24H ? nowMs + DAY_MS : null;

  log.unshift({
    id: requestId,
    action: cleanAction,
    profile: cleanProfile,
    actorId: cleanActor,
    ufCount: cleanUf,
    decision,
    autoBlocked,
    reason,
    unlockAt,
    claimed: decision === TRANSFER_POLICIES.AUTHORIZED,
    ts: nowMs,
    createdAt: new Date(nowMs).toISOString()
  });
  saveMasterLog(log);

  return {
    ok: decision === TRANSFER_POLICIES.AUTHORIZED,
    requestId,
    decision,
    unlockAt,
    autoBlocked,
    reason,
    source: 'local_v1'
  };
}

/**
 * Devuelve el estado visual del botón Exportar/Importar para un actor y acción:
 *  - 'ready'        → muestra el botón normal ("Exportar" / "Importar")
 *  - 'pending_auth' → muestra "Por autorizar" (solicitud diferida aún en espera o suspendida sin resolver)
 */
export function getTransferButtonState(action = 'export', actorId = 'local_actor', nowMs = Date.now()) {
  const cleanAction = action === 'import' ? 'import' : 'export';
  const cleanActor = String(actorId || 'local_actor');
  const log = loadMasterLog();

  const pendingDeferred = log.find(
    (e) => e.actorId === cleanActor &&
      e.action === cleanAction &&
      e.decision === TRANSFER_POLICIES.DEFERRED_24H &&
      !e.claimed &&
      Number(e.unlockAt || 0) > nowMs
  );
  if (pendingDeferred) {
    return {
      state: 'pending_auth',
      requestId: pendingDeferred.id,
      decision: TRANSFER_POLICIES.DEFERRED_24H,
      unlockAt: pendingDeferred.unlockAt,
      remaining: formatRemainingTime(pendingDeferred.unlockAt, nowMs)
    };
  }

  const pendingSuspended = log.find(
    (e) => e.actorId === cleanActor &&
      e.action === cleanAction &&
      e.decision === TRANSFER_POLICIES.SUSPENDED &&
      !e.claimed &&
      !e.resolvedAt
  );
  if (pendingSuspended) {
    return {
      state: 'pending_auth',
      requestId: pendingSuspended.id,
      decision: TRANSFER_POLICIES.SUSPENDED,
      unlockAt: null,
      remaining: null
    };
  }

  return { state: 'ready', requestId: null, decision: null, unlockAt: null, remaining: null };
}

/**
 * Permite al Administrador (o Auditor en modo edición) autorizar o denegar
 * una solicitud pendiente, devolviendo el botón del usuario a Exportar / Importar.
 */
export function resolveDataTransferRequest(requestId, resolution = 'authorized', nowMs = Date.now()) {
  const log = loadMasterLog();
  const entry = log.find((e) => e.id === requestId);
  if (!entry) return { ok: false, error: 'Solicitud no encontrada.' };

  if (resolution === 'authorized') {
    entry.decision = TRANSFER_POLICIES.AUTHORIZED;
    entry.resolvedByAdmin = true;
    entry.resolvedAt = nowMs;
    entry.claimed = false;
    entry.unlockAt = null;
    entry.reason = 'Autorizada por el Administrador.';
  } else {
    entry.decision = 'denied';
    entry.resolvedByAdmin = true;
    entry.resolvedAt = nowMs;
    entry.claimed = true;
    entry.unlockAt = null;
    entry.reason = 'Denegada por el Administrador.';
  }
  saveMasterLog(log);
  return { ok: true, entry };
}
