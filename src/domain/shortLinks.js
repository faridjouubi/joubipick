/**
 * Enlaces compartidos ultracortos — JoubiPick ($0 costo, sin Base64 gigante).
 *
 * - Foto:      https://joubipick.pages.dev/?i=<16hex>#r=<14hex> (~64 chars)
 * - Colección: https://joubipick.pages.dev/?g=<16hex,...>#r=<14hex>
 * - Evento:    https://joubipick.pages.dev/?e=<id>#r=<14hex>
 * - App:       https://joubipick.pages.dev/#r=<14hex> (~46 chars)
 */

import { PUBLIC_APP_BASE_URL, toShortRefCode } from './referrals.js';
import { isWhatsAppOrDownloadedFilename } from './atlasPolicy.js';

const IDU_SHA_RE = /^IDU-SHA-([0-9a-f]{16})$/i;
const SHORT_HEX16_RE = /^[0-9a-f]{16}$/i;
const RAW_MEDIA_PREFIX_RE = /^(IMG|DSC|DSCN|PXL|MVIMG|VID|PHOTO|IMAGE|PIC|CAM|DCIM|Screenshot|JPEG|JPG|PNG|WEBP|HEIC|CAPTURE)[-_.\s]*\d/i;

export function isLegacyOrPrivateShareHost(hostname) {
  const h = String(hostname || '').trim().toLowerCase();
  if (!h) return true;
  if (h === 'github.io' || h.endsWith('.github.io')) return true;
  if (h === 'localhost' || h === '::1' || h === '[::1]') return true;
  if (h.startsWith('127.') || h.startsWith('10.') || h.startsWith('192.168.')) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  return false;
}

function acceptPublicHttpsOrigin(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  try {
    const u = new URL(val);
    if (u.protocol !== 'https:' || u.port) return '';
    if (isLegacyOrPrivateShareHost(u.hostname)) return '';
    let path = String(u.pathname || '/');
    const cutIdx = path.search(/\/(idu|cp)(\/|$)/i);
    if (cutIdx >= 0) path = path.slice(0, cutIdx + 1);
    if (path.endsWith('/index.html')) path = path.slice(0, -'index.html'.length) || '/';
    path = path.replace(/\/+$/, '');
    return `${u.origin}${path}`;
  } catch {
    return '';
  }
}

export function resolveCanonicalShareBaseUrl({
  savedOrigin = '',
  envOrigin = '',
  locationObj = null,
  fallbackBaseUrl = PUBLIC_APP_BASE_URL
} = {}) {
  const fromSaved = acceptPublicHttpsOrigin(savedOrigin);
  if (fromSaved) return fromSaved;
  const fromEnv = acceptPublicHttpsOrigin(envOrigin);
  if (fromEnv) return fromEnv;
  if (locationObj && locationObj.origin) {
    const locCandidate = `${locationObj.origin}${locationObj.pathname || '/'}`;
    const fromLoc = acceptPublicHttpsOrigin(locCandidate);
    if (fromLoc) return fromLoc;
  }
  return String(fallbackBaseUrl || PUBLIC_APP_BASE_URL).trim().replace(/\/+$/, '');
}

function isRawMediaFilename(rawTitle) {
  const clean = String(rawTitle || '').trim();
  return !clean ||
    /^\d{3,}$/.test(clean) ||
    /^[\d\s._-]{4,}$/.test(clean) ||
    isWhatsAppOrDownloadedFilename(clean) ||
    RAW_MEDIA_PREFIX_RE.test(clean);
}

function extractCleanTagsList(item, limit = 3) {
  return Array.isArray(item?.tags)
    ? item.tags
      .map((t) => (typeof t === 'string' ? t : t?.termino))
      .filter((t) => {
        if (!t) return false;
        const low = String(t).toLowerCase();
        return !low.startsWith('lugar:') &&
          !low.startsWith('zona:') &&
          !low.startsWith('pais:') &&
          !low.startsWith('ciudad:') &&
          !low.startsWith('tipo:');
      })
      .slice(0, limit)
    : [];
}

function capitalizeFirst(str) {
  const s = String(str || '').trim();
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function truncateText(str, maxLen = 40) {
  const s = String(str || '').trim();
  if (!maxLen || s.length <= maxLen) return s;
  return `${s.slice(0, Math.max(1, maxLen - 1)).trim()}…`;
}

export function formatDisplayTitle(item, { fallback = 'Fotografía UFI', maxLen = 40 } = {}) {
  const rawTitle = String(item?.title || '').trim();
  if (!isRawMediaFilename(rawTitle)) return rawTitle;
  const topTags = extractCleanTagsList(item, 3);
  if (topTags.length > 0) {
    return truncateText(capitalizeFirst(topTags.join(' · ')), maxLen);
  }
  const desc = String(item?.sourceMetadata?.aiDescription || '').trim();
  if (desc) {
    return truncateText(capitalizeFirst(desc), maxLen);
  }
  return fallback;
}

export function buildCleanShareLabel(item) {
  const rawTitle = String(item?.title || '').trim();
  if (!isRawMediaFilename(rawTitle)) return rawTitle;
  const topTags = extractCleanTagsList(item, 3);
  if (topTags.length > 0) return topTags.join(', ');
  const desc = String(item?.sourceMetadata?.aiDescription || '').trim();
  if (desc) return truncateText(desc, 48);
  return 'esta fotografía';
}

function normalizeKeywordsArray(raw) {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || '').trim()).filter(Boolean);
  }
  const str = String(raw || '').trim();
  if (!str) return [];
  return str.split(/[,;]+/).map((x) => x.trim()).filter(Boolean);
}

export function normalizeContestSlideForModal(ev) {
  if (!ev || typeof ev !== 'object') return null;
  const keywords = normalizeKeywordsArray(ev.keywords ?? ev.tags);
  const macro = ev.macro && typeof ev.macro === 'object' ? ev.macro : null;
  const region = String(ev.region || macro?.ciudad || macro?.pais || 'Global').trim() || 'Global';
  return {
    id: String(ev.id || '').trim(),
    kind: String(ev.kind || 'Concurso').trim() || 'Concurso',
    title: String(ev.title || 'Convocatoria JoubiPick').trim() || 'Convocatoria JoubiPick',
    subtitle: String(ev.subtitle || ev.reward || '').trim(),
    sponsorName: String(ev.sponsorName || ev.organizer || 'Comunidad JoubiPick').trim() || 'Comunidad JoubiPick',
    region,
    access: String(ev.access || 'Abierta').trim() || 'Abierta',
    rules: String(ev.rules || ev.description || '').trim(),
    coverImageUrl: String(ev.coverImageUrl || ev.imageUrl || '').trim(),
    imageUrl: String(ev.imageUrl || ev.coverImageUrl || '').trim(),
    coverSourceIdu: ev.coverSourceIdu || null,
    prizeType: String(ev.prizeType || 'non_money').toLowerCase() === 'money' ? 'money' : 'non_money',
    prizeAmountUsd: Number(ev.prizeAmountUsd || 0),
    escrowId: ev.escrowId || null,
    escrowStatus: ev.escrowStatus || null,
    status: String(ev.status || 'active'),
    winnerNodeId: ev.winnerNodeId || null,
    winnerIdu: ev.winnerIdu || null,
    closedAt: ev.closedAt || null,
    nodeId: String(ev.nodeId || '').trim(),
    isExample: Boolean(ev.isExample || ev.isGuideExample),
    isCustom: Boolean(ev.isCustom),
    keywords,
    macro,
    isGlobalUfi: Boolean(ev.isGlobalUfi),
    publishedToUfiAt: ev.publishedToUfiAt || null
  };
}

export function findContestById(
  eventId,
  { localConfigs = [], globalUfiEvents = [], atlasEvents = [], catalogEvents = [] } = {}
) {
  const target = String(eventId || '').trim().toLowerCase();
  if (!target) return null;
  const sources = [localConfigs, globalUfiEvents, atlasEvents, catalogEvents];
  for (const list of sources) {
    if (!Array.isArray(list)) continue;
    const hit = list.find((ev) => ev && String(ev.id || '').trim().toLowerCase() === target);
    if (hit) return normalizeContestSlideForModal(hit);
  }
  return null;
}

export function encodeShortIduToken(iduId) {
  const clean = String(iduId || '').trim();
  if (!clean) return '';
  const m = IDU_SHA_RE.exec(clean);
  if (m) return m[1].toLowerCase();
  return clean;
}

export function decodeShortIduToken(token) {
  const clean = String(token || '').trim();
  if (!clean) return '';
  if (SHORT_HEX16_RE.test(clean)) return `IDU-SHA-${clean.toLowerCase()}`;
  return clean;
}

export function buildCompactShareUrl({
  baseUrl = 'https://joubipick.pages.dev',
  iduId = null,
  cpIds = null,
  eventId = null,
  intro = false,
  economy = false,
  ponder = false,
  equalizer = false,
  refNodeId = null
} = {}) {
  const base = String(baseUrl || 'https://joubipick.pages.dev').trim().replace(/\/+$/, '');
  const shortRef = toShortRefCode(refNodeId);
  const hashSuffix = shortRef ? `#r=${shortRef}` : '';

  if (iduId) {
    return `${base}/?i=${encodeURIComponent(encodeShortIduToken(iduId))}${hashSuffix}`;
  }
  if (cpIds) {
    const rawList = Array.isArray(cpIds) ? cpIds : String(cpIds).split(',');
    const compactList = rawList
      .map((x) => encodeShortIduToken(x))
      .filter(Boolean)
      .slice(0, 12);
    if (compactList.length > 0) {
      return `${base}/?g=${compactList.map(encodeURIComponent).join(',')}${hashSuffix}`;
    }
  }
  if (eventId) {
    return `${base}/?e=${encodeURIComponent(String(eventId).trim())}${hashSuffix}`;
  }
  if (intro) return `${base}/?intro=1${hashSuffix}`;
  if (economy) return `${base}/?eco=1${hashSuffix}`;
  if (ponder) return `${base}/?6d=1${hashSuffix}`;
  if (equalizer) return `${base}/?eq=1${hashSuffix}`;
  return `${base}/${hashSuffix}`;
}
