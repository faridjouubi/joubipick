/**
 * Política pura de Concursos, Eventos, Misiones e Investigaciones (JoubiPick v52).
 * - Sin dependencias de DOM ni localStorage.
 * - Imagen gancho/ejemplo <= 45 KB (data URL comprimida) o URL https:// opcional,
 *   con respaldo automático seguro del mosaico (sin documentos sensibles, menores ni OPOND > 0.50).
 * - Carrusel de tarjeta única (1/N) y reglas de cierre con liberación o reembolso de escrow.
 */

import { t } from '../i18n/index.js';

export const CONTEST_COVER_MAX_BYTES = 45 * 1024;
export const NODE_ID_REGEX = /^NODE-[a-f0-9]{14}$/;

const SAFE_DATA_IMAGE_RE = /^data:image\/(?:jpeg|jpg|webp|png);base64,([A-Za-z0-9+/=]+)$/i;

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function parseKeywords(raw) {
  const src = Array.isArray(raw) ? raw.join(',') : String(raw || '');
  return Array.from(new Set(
    src
      .split(/[,;\s]+/)
      .map((w) => normalizeText(w).replace(/[^a-z0-9]/g, ''))
      .filter((w) => w.length >= 2)
  ));
}

export function getContestKindAccent(kind = '') {
  const k = String(kind || '').trim().toLowerCase();
  if (k === 'concurso') return '#EA8600';
  if (k === 'misión' || k === 'mision') return '#137333';
  if (k === 'investigación' || k === 'investigacion') return '#7C3AED';
  return '#0B57D0';
}

export function estimateDataUrlBytes(dataUrl = '') {
  const clean = String(dataUrl || '').trim();
  const m = SAFE_DATA_IMAGE_RE.exec(clean);
  if (!m) return 0;
  const b64 = m[1];
  let padding = 0;
  if (b64.endsWith('==')) padding = 2;
  else if (b64.endsWith('=')) padding = 1;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

export function sanitizeContestCoverImage(rawUrl, { maxBytes = CONTEST_COVER_MAX_BYTES } = {}) {
  const clean = String(rawUrl || '').trim();
  if (!clean) {
    return { ok: true, kind: 'none', url: '', bytes: 0 };
  }
  if (/^data:image\//i.test(clean)) {
    const m = SAFE_DATA_IMAGE_RE.exec(clean);
    if (!m) {
      return { ok: false, reason: 'invalid_cover_url' };
    }
    const bytes = estimateDataUrlBytes(clean);
    if (bytes <= 0) {
      return { ok: false, reason: 'invalid_cover_url' };
    }
    if (bytes > maxBytes) {
      return { ok: false, reason: 'cover_exceeds_45kb', bytes, maxBytes };
    }
    return { ok: true, kind: 'data_url', url: clean, bytes };
  }
  try {
    const u = new URL(clean);
    if (u.protocol !== 'https:' || clean.length > 600) {
      return { ok: false, reason: 'invalid_cover_url' };
    }
    return { ok: true, kind: 'https_url', url: clean, bytes: 0 };
  } catch {
    return { ok: false, reason: 'invalid_cover_url' };
  }
}

export function isSafeCoverCandidateItem(item) {
  if (!item || typeof item !== 'object') return false;
  const thumb = String(item.thumbnailUrl || item.mediaUrl || '').trim();
  if (!thumb || /^data:image\/svg\+xml/i.test(thumb)) return false;
  const src = item.sourceMetadata || {};
  if (src.unreadableFormat === true) return false;
  if (src.isSensitiveDocument === true) return false;
  if (src.containsMinor === true) return false;
  const opond = Number(item.dimensions?.control ?? item.dimensions?.opond ?? item.dimensions?.otra ?? 0);
  if (opond > 0.5) return false;
  if (Number(item.omega ?? 0) <= 0) return false;
  if (item.available === false) return false;
  return true;
}

export function resolveContestCover(contest = {}, catalog = []) {
  const rawCandidate = String(contest?.coverImageUrl || contest?.imageUrl || '').trim();
  if (rawCandidate) {
    const checked = sanitizeContestCoverImage(rawCandidate);
    if (checked.ok && checked.kind !== 'none') {
      return {
        url: checked.url,
        source: checked.kind === 'data_url' ? 'own_uf' : 'external_url',
        matchedItemId: contest?.coverSourceIdu || null,
        accent: getContestKindAccent(contest?.kind)
      };
    }
  }

  const contestId = String(contest?.id || '').trim();
  const kws = new Set(parseKeywords(contest?.keywords ?? contest?.tags ?? ''));
  const list = Array.isArray(catalog) ? catalog : [];

  let bestDirect = null;
  let bestKeyword = null;
  let bestKeywordScore = 0;

  for (const item of list) {
    if (!isSafeCoverCandidateItem(item)) continue;
    const src = item.sourceMetadata || {};
    const omega = Number(item.omega ?? 0);
    const isDirect = Boolean(contestId && (src.eventId === contestId || item.eventId === contestId));
    if (isDirect) {
      if (!bestDirect || omega > Number(bestDirect.omega ?? 0)) {
        bestDirect = item;
      }
      continue;
    }
    if (kws.size > 0) {
      const itemTerms = new Set(
        (Array.isArray(item.tags) ? item.tags : [])
          .map((t) => normalizeText(typeof t === 'string' ? t : t?.termino))
          .filter(Boolean)
      );
      const titleTokens = parseKeywords(item.title || '');
      for (const tok of titleTokens) itemTerms.add(tok);
      let hits = 0;
      for (const kw of kws) {
        if (itemTerms.has(kw)) hits++;
      }
      if (hits > 0) {
        const score = hits * 10 + omega;
        if (score > bestKeywordScore) {
          bestKeywordScore = score;
          bestKeyword = item;
        }
      }
    }
  }

  const chosen = bestDirect || bestKeyword;
  if (chosen) {
    return {
      url: String(chosen.thumbnailUrl || chosen.mediaUrl || ''),
      source: 'auto_mosaic',
      matchedItemId: chosen.id || null,
      accent: getContestKindAccent(contest?.kind)
    };
  }

  return {
    url: '',
    source: 'solid_fallback',
    accent: getContestKindAccent(contest?.kind),
    matchedItemId: null
  };
}

export function clampCarouselIndex(index, total) {
  const n = Math.floor(Number(total) || 0);
  if (n <= 0) return 0;
  const i = Math.floor(Number(index) || 0);
  if (i < 0) return 0;
  if (i >= n) return n - 1;
  return i;
}

export function stepCarouselIndex(current, delta, total) {
  const n = Math.floor(Number(total) || 0);
  if (n <= 0) return 0;
  const cur = clampCarouselIndex(current, n);
  const d = Math.floor(Number(delta) || 0);
  return ((cur + d) % n + n) % n;
}

export function formatShortNodeId(nodeId = '') {
  const clean = String(nodeId || '').trim();
  if (!clean) return '';
  if (clean.length <= 14) return clean;
  return `${clean.slice(0, 9)}…${clean.slice(-4)}`;
}

export function formatContestPrizeSummary(contest = {}) {
  const status = String(contest?.status || 'active').toLowerCase();
  if (status === 'closed') {
    const shortWinner = formatShortNodeId(contest?.winnerNodeId || '');
    if (contest?.escrowStatus === 'refunded') return t('cr.prizeClosedRefunded');
    if (shortWinner) return t('cr.prizeClosedWinner', { winner: shortWinner });
    return t('cr.prizeClosed');
  }
  if (contest?.isExample || contest?.isGuideExample) {
    return t('cr.prizeGuideExample');
  }
  const prizeType = String(contest?.prizeType || 'non_money').toLowerCase();
  const amountUsd = Number(contest?.prizeAmountUsd || 0);
  if (prizeType === 'money' && amountUsd > 0) {
    if (contest?.escrowStatus === 'released') return t('cr.prizeEscrowReleased', { usd: amountUsd.toFixed(2) });
    if (contest?.escrowStatus === 'refunded') return t('cr.prizeEscrowRefunded', { usd: amountUsd.toFixed(2) });
    return t('cr.prizeEscrowHeld', { usd: amountUsd.toFixed(2) });
  }
  const rawReward = String(contest?.reward || contest?.subtitle || '').trim();
  return rawReward || t('cr.prizeNonMoney');
}

export function isContestOrganizer(contest = {}, actorNodeId = '') {
  if (!contest || typeof contest !== 'object') return false;
  if (contest.isExample || contest.isGuideExample) return false;
  if (contest.isCustom === true) return true;
  const owner = String(contest.nodeId || '').trim();
  const actor = String(actorNodeId || '').trim();
  if (!owner || owner === 'NODE-local') return true;
  return Boolean(actor && owner === actor);
}

export function evaluateContestCloseAction({
  contest = {},
  actorNodeId = '',
  winnerNodeId = '',
  winnerIdu = '',
  mode = 'award'
} = {}) {
  if (!contest || typeof contest !== 'object') {
    return { ok: false, error: 'contest_not_found' };
  }
  if (String(contest.status || '').toLowerCase() === 'closed') {
    return { ok: false, error: 'already_closed' };
  }
  if (!isContestOrganizer(contest, actorNodeId)) {
    return { ok: false, error: 'forbidden_not_organizer' };
  }

  const hasActiveEscrow =
    String(contest.prizeType || '').toLowerCase() === 'money' &&
    Boolean(String(contest.escrowId || '').trim()) &&
    contest.escrowStatus !== 'released' &&
    contest.escrowStatus !== 'refunded';

  if (mode === 'cancel_refund') {
    if (hasActiveEscrow) {
      return {
        ok: true,
        action: 'refund_escrow',
        escrowId: String(contest.escrowId).trim(),
        winnerNodeId: '',
        winnerIdu: ''
      };
    }
    return {
      ok: true,
      action: 'close_cancelled',
      escrowId: null,
      winnerNodeId: '',
      winnerIdu: ''
    };
  }

  const cleanWinnerNode = String(winnerNodeId || '').trim();
  const cleanWinnerIdu = String(winnerIdu || '').trim();

  if (hasActiveEscrow) {
    if (!NODE_ID_REGEX.test(cleanWinnerNode)) {
      return { ok: false, error: 'invalid_winner_node_id' };
    }
    return {
      ok: true,
      action: 'release_escrow',
      escrowId: String(contest.escrowId).trim(),
      winnerNodeId: cleanWinnerNode,
      winnerIdu: cleanWinnerIdu
    };
  }

  if (!cleanWinnerNode && !cleanWinnerIdu) {
    return { ok: false, error: 'winner_required' };
  }

  return {
    ok: true,
    action: 'close_non_money',
    escrowId: null,
    winnerNodeId: cleanWinnerNode,
    winnerIdu: cleanWinnerIdu
  };
}

function matchesContestKeyword(term = '', kw = '') {
  if (!term || !kw) return false;
  return (
    term === kw ||
    term === `${kw}s` ||
    term === `${kw}es` ||
    kw === `${term}s` ||
    kw === `${term}es`
  );
}

export function filterItemsForContestMosaic(contest = {}, catalog = []) {
  const contestId = String(contest?.id || '').trim();
  const keywords = parseKeywords(contest?.keywords ?? contest?.tags ?? '');
  const list = Array.isArray(catalog) ? catalog : [];
  const seen = new Set();
  const direct = [];
  const byKeyword = [];

  for (const item of list) {
    if (!item?.id || seen.has(item.id)) continue;
    const src = item.sourceMetadata || {};
    const isDirect = Boolean(contestId && (src.eventId === contestId || item.eventId === contestId));
    if (isDirect) {
      seen.add(item.id);
      direct.push(item);
      continue;
    }
    if (keywords.length === 0) continue;

    const tagWeightMap = new Map();
    for (const rawTag of (Array.isArray(item.tags) ? item.tags : [])) {
      const term = normalizeText(typeof rawTag === 'string' ? rawTag : rawTag?.termino);
      if (!term) continue;
      const peso = typeof rawTag === 'object' && Number.isFinite(Number(rawTag?.peso))
        ? Math.max(0.1, Number(rawTag.peso))
        : 1;
      const prev = tagWeightMap.get(term) || 0;
      if (peso > prev) tagWeightMap.set(term, peso);
    }
    const titleTokens = parseKeywords(item.title || '');

    let tagHits = 0;
    let tagWeightSum = 0;
    for (const kw of keywords) {
      let bestWeight = 0;
      for (const [term, peso] of tagWeightMap.entries()) {
        if (matchesContestKeyword(term, kw) && peso > bestWeight) {
          bestWeight = peso;
        }
      }
      if (bestWeight === 0) {
        for (const tok of titleTokens) {
          if (matchesContestKeyword(tok, kw)) {
            bestWeight = 0.5;
            break;
          }
        }
      }
      if (bestWeight > 0) {
        tagHits++;
        tagWeightSum += bestWeight;
      }
    }

    if (tagHits > 0) {
      seen.add(item.id);
      byKeyword.push({
        item,
        tagHits,
        tagWeightSum,
        omega: Number(item.omega) || 0
      });
    }
  }

  direct.sort((a, b) => (Number(b.omega) || 0) - (Number(a.omega) || 0));
  byKeyword.sort((a, b) => {
    if (b.tagHits !== a.tagHits) return b.tagHits - a.tagHits;
    if (Math.abs(b.tagWeightSum - a.tagWeightSum) > 1e-6) return b.tagWeightSum - a.tagWeightSum;
    return b.omega - a.omega;
  });
  return [...direct, ...byKeyword.map((entry) => entry.item)];
}
