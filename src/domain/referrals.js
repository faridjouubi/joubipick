/**
 * Sistema de referidos `#ref=` y evaluación de invitados activos para ascenso a PE.
 * JoubiPick — Centro Integrado de Pensamiento · C.I.P.
 *
 * - Captura no invasiva de `#ref=NODE-<14 hex>` (con fallback `?ref=`) y limpieza de URL.
 * - Persistencia first-touch inmutable en `localStorage` y bloqueo estricto de autorreferidos.
 * - Evaluación pura sobre fichas UFI verificadas (cero endpoints ni lecturas KV adicionales).
 */

import { getPolicyParam } from './ownerGovernance.js';

export const REFERRAL_ATTRIBUTION_KEY = 'joubipick_referral_attribution_v1';
export const PUBLIC_APP_BASE_URL = 'https://joubipick.pages.dev/';

const NODE_ID_RE = /^NODE-([0-9a-f]{14})$/i;
const SHORT_REF_HEX_RE = /^([0-9a-f]{14})$/i;

function readStorageJson(key) {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeStorageJson(key, value) {
  try {
    if (typeof localStorage === 'undefined') return;
    if (value === null) {
      if (typeof localStorage.removeItem === 'function') localStorage.removeItem(key);
      else localStorage.setItem(key, 'null');
      return;
    }
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function normalizeNodeId(raw) {
  const clean = String(raw || '').trim();
  const match = NODE_ID_RE.exec(clean);
  if (!match) return null;
  return `NODE-${match[1].toLowerCase()}`;
}

export function toShortRefCode(nodeId) {
  const norm = normalizeNodeId(nodeId);
  if (!norm) return null;
  return norm.slice(5);
}

export function normalizeRefToken(raw) {
  const normFull = normalizeNodeId(raw);
  if (normFull) return normFull;
  const clean = String(raw || '').trim();
  const match = SHORT_REF_HEX_RE.exec(clean);
  if (!match) return null;
  return `NODE-${match[1].toLowerCase()}`;
}

function isRefKey(key) {
  const k = String(key || '').trim().toLowerCase();
  return k === 'ref' || k === 'r';
}

function extractRefFromSegment(segment) {
  const raw = String(segment || '').replace(/^[?#]+/, '').trim();
  if (!raw) return null;
  if (/^(?:ref|r)=/i.test(raw) && !raw.includes('&')) {
    const val = raw.slice(raw.indexOf('=') + 1);
    try {
      return normalizeRefToken(decodeURIComponent(val));
    } catch {
      return normalizeRefToken(val);
    }
  }
  const parts = raw.split('&');
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (!isRefKey(part.slice(0, eq))) continue;
    const val = part.slice(eq + 1);
    try {
      return normalizeRefToken(decodeURIComponent(val));
    } catch {
      return normalizeRefToken(val);
    }
  }
  return null;
}

export function parseReferralFromUrl(urlOrHash) {
  const input = String(urlOrHash || '').trim();
  if (!input) return null;

  const hashIdx = input.indexOf('#');
  if (hashIdx >= 0) {
    const fromHash = extractRefFromSegment(input.slice(hashIdx + 1));
    if (fromHash) return fromHash;
  }

  const withoutHash = hashIdx >= 0 ? input.slice(0, hashIdx) : input;
  const queryIdx = withoutHash.indexOf('?');
  if (queryIdx >= 0) {
    const fromQuery = extractRefFromSegment(withoutHash.slice(queryIdx + 1));
    if (fromQuery) return fromQuery;
  }

  if (hashIdx < 0 && queryIdx < 0 && /(?:^|&)(?:ref|r)=/i.test(input)) {
    return extractRefFromSegment(input);
  }
  return null;
}

export function stripReferralFromHash(hashStr) {
  const raw = String(hashStr || '').replace(/^#+/, '');
  if (!raw) return '';
  const kept = raw
    .split('&')
    .filter((part) => {
      if (!part) return false;
      const eq = part.indexOf('=');
      return !isRefKey(eq >= 0 ? part.slice(0, eq) : part);
    });
  return kept.length > 0 ? `#${kept.join('&')}` : '';
}

function stripReferralFromSearch(searchStr) {
  const raw = String(searchStr || '').replace(/^\?+/, '');
  if (!raw) return '';
  const kept = raw
    .split('&')
    .filter((part) => {
      if (!part) return false;
      const eq = part.indexOf('=');
      return !isRefKey(eq >= 0 ? part.slice(0, eq) : part);
    });
  return kept.length > 0 ? `?${kept.join('&')}` : '';
}

export function getReferralAttribution() {
  const stored = readStorageJson(REFERRAL_ATTRIBUTION_KEY);
  const referrerNodeId = normalizeNodeId(stored?.referrerNodeId);
  if (!referrerNodeId) return null;
  return {
    referrerNodeId,
    capturedAt: stored?.capturedAt || null,
    source: String(stored?.source || 'hash')
  };
}

export function getStoredReferrerNodeId(ownNodeId = null) {
  const attr = getReferralAttribution();
  if (!attr) return null;
  const own = normalizeNodeId(ownNodeId);
  if (own && attr.referrerNodeId === own) return null;
  return attr.referrerNodeId;
}

export function saveReferralAttribution(
  referrerNodeId,
  { ownNodeId = null, source = 'hash', capturedAt = new Date().toISOString() } = {}
) {
  const normRef = normalizeNodeId(referrerNodeId);
  if (!normRef) {
    return { ok: false, reason: 'invalid_node_id' };
  }
  const normOwn = normalizeNodeId(ownNodeId);
  if (normOwn && normRef === normOwn) {
    return { ok: false, reason: 'self_referral' };
  }

  const existing = getReferralAttribution();
  if (existing && existing.referrerNodeId && (!normOwn || existing.referrerNodeId !== normOwn)) {
    return { ok: true, preservedExisting: true, attribution: existing };
  }

  const attribution = {
    referrerNodeId: normRef,
    capturedAt: String(capturedAt || new Date().toISOString()),
    source: String(source || 'hash').slice(0, 32)
  };
  writeStorageJson(REFERRAL_ATTRIBUTION_KEY, attribution);
  return { ok: true, preservedExisting: false, attribution };
}

export function reconcileReferralAttributionWithOwnNode(ownNodeId) {
  const normOwn = normalizeNodeId(ownNodeId);
  if (!normOwn) return { cleared: false, attribution: getReferralAttribution() };
  const existing = getReferralAttribution();
  if (existing && existing.referrerNodeId === normOwn) {
    writeStorageJson(REFERRAL_ATTRIBUTION_KEY, null);
    return { cleared: true, attribution: null };
  }
  return { cleared: false, attribution: existing };
}

export function mergeRestoredReferralAttribution(restored, ownNodeId = null) {
  const existing = getReferralAttribution();
  const normOwn = normalizeNodeId(ownNodeId);
  if (existing && (!normOwn || existing.referrerNodeId !== normOwn)) {
    return existing;
  }
  const normRestored = normalizeNodeId(restored?.referrerNodeId);
  if (!normRestored || (normOwn && normRestored === normOwn)) {
    return null;
  }
  const res = saveReferralAttribution(normRestored, {
    ownNodeId: normOwn,
    source: String(restored?.source || 'continuity_backup'),
    capturedAt: restored?.capturedAt || new Date().toISOString()
  });
  return res.ok ? res.attribution : null;
}

export function captureReferralFromLocation(
  loc = globalThis.location,
  historyObj = globalThis.history,
  { ownNodeId = null } = {}
) {
  if (!loc) return { captured: false, attribution: getReferralAttribution() };
  const hashStr = String(loc.hash || '');
  const searchStr = String(loc.search || '');
  const hrefStr = String(loc.href || '');
  const refFromHash = parseReferralFromUrl(hashStr);
  const refFromSearch = !refFromHash ? parseReferralFromUrl(searchStr) : null;
  const refNodeId = refFromHash || refFromSearch || parseReferralFromUrl(hrefStr);

  if (!refNodeId) {
    return { captured: false, attribution: getReferralAttribution() };
  }

  const source = refFromHash ? 'hash' : (refFromSearch ? 'query' : 'url');
  const saveRes = saveReferralAttribution(refNodeId, { ownNodeId, source });

  if (historyObj && typeof historyObj.replaceState === 'function') {
    const cleanHash = stripReferralFromHash(hashStr);
    const cleanSearch = stripReferralFromSearch(searchStr);
    if (cleanHash !== hashStr || cleanSearch !== searchStr) {
      const pathname = String(loc.pathname || '/');
      try {
        historyObj.replaceState(historyObj.state || null, '', `${pathname}${cleanSearch}${cleanHash}`);
      } catch {}
    }
  }

  return {
    captured: Boolean(saveRes.ok && !saveRes.preservedExisting),
    ok: saveRes.ok,
    reason: saveRes.reason || null,
    preservedExisting: Boolean(saveRes.preservedExisting),
    attribution: saveRes.attribution || getReferralAttribution()
  };
}

export function buildReferralShareUrl(
  ownNodeId,
  { locationObj = globalThis.location, fallbackBaseUrl = PUBLIC_APP_BASE_URL } = {}
) {
  const normFallback = String(fallbackBaseUrl || PUBLIC_APP_BASE_URL).trim() || PUBLIC_APP_BASE_URL;
  const shortCode = toShortRefCode(ownNodeId);
  if (!shortCode) return normFallback;

  let base = normFallback;
  if (locationObj && locationObj.protocol === 'https:') {
    const hostname = String(locationObj.hostname || '').trim();
    const isLocalHost = !hostname || /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(hostname);
    const isLegacyHost = /(?:^|\.)github\.io$/i.test(hostname);
    if (!isLocalHost && !isLegacyHost && locationObj.origin) {
      const pathname = String(locationObj.pathname || '/');
      base = `${locationObj.origin}${pathname}`;
    }
  }
  return `${base}#r=${shortCode}`;
}

export function buildReferralInviteMessage(ownNodeId, options = {}) {
  const url = buildReferralShareUrl(ownNodeId, options);
  return {
    url,
    title: 'Invitación pionera a JoubiPick',
    text: 'Únete a JoubiPick en esta etapa pionera: tus fotografías originales tienen mayor oportunidad de singularidad (Ω) y permanecen siempre bajo tu custodia. Entra desde mi enlace:'
  };
}

export function isValidUfiItemForReferral(item) {
  if (!item || typeof item !== 'object') return false;
  if (item.isDerivative) return false;
  if (item.available === false) return false;
  if (Number(item.omega ?? 0) <= 0) return false;
  const opond = Number(item.dimensions?.control ?? item.dimensions?.opond ?? item.dimensions?.otra ?? 0);
  if (opond > 0.5) return false;
  const src = item.sourceMetadata || {};
  if (src.isSensitiveDocument === true || src.containsMinor === true || src.unreadableFormat) return false;
  const thumb = String(item.thumbnailUrl || item.mediaUrl || '');
  if (/^data:image\/svg\+xml/i.test(thumb)) return false;
  return true;
}

export function evaluateReferralProgress(catalogItems = [], ownNodeId = '', policy = null) {
  const requiredReferrals = Math.max(
    0,
    Math.floor(Number(policy?.referralsRequiredPE ?? getPolicyParam('referralsRequiredPE') ?? 3) || 0)
  );
  const minValidUfPerInvitee = Math.max(
    0,
    Math.floor(Number(policy?.referralMinValidUf ?? getPolicyParam('referralMinValidUf') ?? 5) || 0)
  );
  const own = normalizeNodeId(ownNodeId);

  const byAuthor = new Map();
  const globalSeenHashes = new Set();

  if (own && Array.isArray(catalogItems)) {
    for (const it of catalogItems) {
      if (!isValidUfiItemForReferral(it)) continue;
      const ref = normalizeNodeId(it?.referredByNodeId);
      const author = normalizeNodeId(it?.nodeId || it?.ownerId);
      if (!ref || ref !== own) continue;
      if (!author || author === own) continue;

      const idKey = String(it?.idu || it?.id || '').trim();
      const rawHash = String(it?.fileHash || it?.sourceMetadata?.fileHash || '').trim().toLowerCase();
      if (!idKey && !rawHash) continue;
      if (rawHash && globalSeenHashes.has(rawHash)) continue;

      let bucket = byAuthor.get(author);
      if (!bucket) {
        bucket = { author, seenIds: new Set(), count: 0 };
        byAuthor.set(author, bucket);
      }
      if (idKey && bucket.seenIds.has(idKey)) continue;

      if (idKey) bucket.seenIds.add(idKey);
      if (rawHash) globalSeenHashes.add(rawHash);
      bucket.count++;
    }
  }

  const sortedBuckets = Array.from(byAuthor.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.author.localeCompare(b.author);
  });

  const invitees = sortedBuckets.map((entry, idx) => ({
    label: `Invitado ${idx + 1}`,
    nodeIdShort: `${entry.author.slice(0, 11)}…`,
    validUfCount: entry.count,
    requiredUfCount: minValidUfPerInvitee,
    active: entry.count >= minValidUfPerInvitee,
    missingUfCount: Math.max(0, minValidUfPerInvitee - entry.count)
  }));

  const activeCount = invitees.filter((x) => x.active).length;
  const totalInvitedNodes = invitees.length;
  const missingActiveCount = Math.max(0, requiredReferrals - activeCount);
  const progressPct = requiredReferrals <= 0
    ? 100
    : Math.min(100, Math.round((activeCount / requiredReferrals) * 100));

  return {
    ownNodeId: own,
    requiredReferrals,
    minValidUfPerInvitee,
    activeCount,
    totalInvitedNodes,
    missingActiveCount,
    progressPct,
    met: activeCount >= requiredReferrals,
    invitees
  };
}
