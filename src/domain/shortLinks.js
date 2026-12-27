/**
 * Enlaces compartidos ultracortos — JoubiPick ($0 costo, sin Base64 gigante).
 *
 * - Foto:      https://joubipick.pages.dev/?i=<16hex>#r=<14hex> (~64 chars)
 * - Colección: https://joubipick.pages.dev/?g=<16hex,...>#r=<14hex>
 * - Evento:    https://joubipick.pages.dev/?e=<id>#r=<14hex>
 * - App:       https://joubipick.pages.dev/#r=<14hex> (~46 chars)
 */

import { toShortRefCode } from './referrals.js';

const IDU_SHA_RE = /^IDU-SHA-([0-9a-f]{16})$/i;
const SHORT_HEX16_RE = /^[0-9a-f]{16}$/i;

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
