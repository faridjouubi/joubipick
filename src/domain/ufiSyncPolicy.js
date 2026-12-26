/**
 * Política pura de sincronización UFI orientada a maximizar la capa gratuita ($0/mes).
 * - Sin polling periódico en segundo plano.
 * - Bloqueo de concurrencia (in-flight).
 * - Enfriamiento mínimo (20 s) al pulsar Inicio (⌂) / logo JoubiPick.
 * - Invalidación selectiva de versiones de snapshot (vf / va).
 */

export const MIN_HOME_SYNC_COOLDOWN_MS = 20000;

export function shouldRunUfiSync({
  trigger = 'manual',
  nowMs = Date.now(),
  lastSyncAtMs = 0,
  inFlight = false,
  force = false,
  cooldownMs = MIN_HOME_SYNC_COOLDOWN_MS
} = {}) {
  if (inFlight) {
    return { run: false, reason: 'in_flight' };
  }
  const safeNow = Number(nowMs) || 0;
  const safeLast = Number(lastSyncAtMs) || 0;
  const safeCooldown = Math.max(0, Number(cooldownMs) || 0);
  if (!force && trigger === 'home' && safeLast > 0 && (safeNow - safeLast) < safeCooldown) {
    return { run: false, reason: 'cooldown' };
  }
  return { run: true, reason: force ? 'forced' : trigger };
}

export function resolveSyncVersionParams(
  prevState,
  {
    nodeUrl = '',
    viewerNodeId = '',
    radiusKm = 50,
    limit = 250,
    invalidateFeed = false,
    invalidateAtlas = false
  } = {}
) {
  if (!prevState || typeof prevState !== 'object') {
    return { vf: '', va: '' };
  }
  const sameContext =
    String(prevState.nodeUrl || '') === String(nodeUrl || '') &&
    String(prevState.viewerNodeId || '') === String(viewerNodeId || '') &&
    Number(prevState.radiusKm) === Number(radiusKm) &&
    Number(prevState.limit) === Number(limit);
  if (!sameContext) {
    return { vf: '', va: '' };
  }
  return {
    vf: invalidateFeed ? '' : String(prevState.vf || ''),
    va: invalidateAtlas ? '' : String(prevState.va || '')
  };
}
