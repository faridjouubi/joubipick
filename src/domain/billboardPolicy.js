/**
 * Política pura de Vallas JoubiPick (v56 · Opción B).
 * Sin dependencias de DOM ni red; reutilizable en cliente, pruebas y Worker.
 */

export const BILLBOARD_GRID_STEP_ROW = 6;
export const BILLBOARD_GRID_OFFSET_ROW = 2;
export const BILLBOARD_GRID_STEP_COL = 5;
export const BILLBOARD_GRID_OFFSET_COL = 1;
export const BILLBOARD_DEFAULT_DURATION_DAYS = 15;
export const BILLBOARD_MAX_DURATION_DAYS = 90;
export const BILLBOARD_MAX_SNAPSHOT = 60;
export const BILLBOARD_VALID_STATUSES = ['active', 'paused', 'pending_review', 'retired', 'expired'];
export const BILLBOARD_PAID_KINDS = new Set(['Patrocinado', 'Promoción', 'Comercial']);

/**
 * Determina si una celda de la malla del mosaico es candidata a valla.
 * Cadencia 6x5 (1 cada 30 tiles), garantizando que (0, 0) nunca sea valla.
 */
export function isBillboardLatticeSlot(row, col) {
  const r = ((Number(row) % BILLBOARD_GRID_STEP_ROW) + BILLBOARD_GRID_STEP_ROW) % BILLBOARD_GRID_STEP_ROW;
  const c = ((Number(col) % BILLBOARD_GRID_STEP_COL) + BILLBOARD_GRID_STEP_COL) % BILLBOARD_GRID_STEP_COL;
  return r === BILLBOARD_GRID_OFFSET_ROW && c === BILLBOARD_GRID_OFFSET_COL;
}

/**
 * Valida una URL de destino externa para vallas patrocinadas.
 * Exige https://, longitud <= 600 y bloquea hosts locales/loopback.
 */
export function validateBillboardLinkUrl(rawUrl, { allowEmpty = true } = {}) {
  const clean = String(rawUrl || '').trim();
  if (!clean) {
    return {
      ok: Boolean(allowEmpty),
      url: '',
      host: '',
      error: allowEmpty ? null : 'missing_link_url'
    };
  }
  if (clean.length > 600) {
    return { ok: false, url: '', host: '', error: 'link_url_too_long' };
  }
  let parsed;
  try {
    parsed = new URL(clean);
  } catch {
    return { ok: false, url: '', host: '', error: 'invalid_link_url' };
  }
  if (parsed.protocol !== 'https:') {
    return { ok: false, url: '', host: '', error: 'link_url_https_required' };
  }
  const host = String(parsed.hostname || '').toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.startsWith('127.')
  ) {
    return { ok: false, url: '', host, error: 'link_url_host_blocked' };
  }
  return { ok: true, url: parsed.toString(), host: host.replace(/^www\./, ''), error: null };
}

/**
 * Calcula la fecha ISO de expiración de una campaña (acotada entre 1 y 90 días).
 */
export function computeBillboardExpiresAtIso(durationDays = BILLBOARD_DEFAULT_DURATION_DAYS, nowMs = Date.now()) {
  const days = Math.max(1, Math.min(BILLBOARD_MAX_DURATION_DAYS, Math.round(Number(durationDays) || BILLBOARD_DEFAULT_DURATION_DAYS)));
  const baseMs = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();
  return new Date(baseMs + days * 86400000).toISOString();
}

/**
 * Determina si una campaña de valla está activa y vigente en `nowMs`.
 */
export function isBillboardActiveAt(campaign, nowMs = Date.now()) {
  if (!campaign || typeof campaign !== 'object') return false;
  if (campaign.paused === true || campaign.active === false) return false;
  if (campaign.status !== undefined && campaign.status !== null && String(campaign.status).trim() !== '') {
    if (String(campaign.status).trim().toLowerCase() !== 'active') return false;
  }
  if (campaign.expiresAt) {
    const expMs = Date.parse(String(campaign.expiresAt));
    if (Number.isFinite(expMs) && expMs <= nowMs) return false;
  }
  return true;
}

/**
 * Selecciona de forma determinista las vallas visibles en pantalla (1 ó 2).
 * Compartido entre render() y handleTap() para garantizar paridad exacta.
 */
export function selectVisibleBillboardAssignments(entries = [], {
  width = 0,
  height = 0,
  maxVisible = 1,
  slides = [],
  activeIndex = 0
} = {}) {
  const safeMax = maxVisible === 2 ? 2 : 1;
  const safeSlides = Array.isArray(slides) ? slides : [];
  const safeIndex = Math.max(0, Math.floor(Number(activeIndex) || 0));

  const candidates = [];
  for (const entry of (Array.isArray(entries) ? entries : [])) {
    if (!entry?.item?.isCommercialSlot) continue;
    const inside = entry.sx >= 0 && entry.sx <= width && entry.sy >= 0 && entry.sy <= height;
    if (inside) {
      candidates.push(entry);
    } else {
      entry.item.isCommercialSlot = false;
      entry.item.billboardSlide = null;
      entry.billboardSlotIndex = -1;
    }
  }

  candidates.sort((a, b) => (Number(a.dist) || 0) - (Number(b.dist) || 0));

  const winners = [];
  for (let i = 0; i < candidates.length; i++) {
    const entry = candidates[i];
    if (i < safeMax && safeSlides.length > 0) {
      const slide = safeSlides[(safeIndex + i) % safeSlides.length];
      entry.item.isCommercialSlot = true;
      entry.item.billboardSlide = slide;
      entry.billboardSlotIndex = i;
      winners.push({ entry, slide, slotIndex: i });
    } else {
      entry.item.isCommercialSlot = false;
      entry.item.billboardSlide = null;
      entry.billboardSlotIndex = -1;
    }
  }

  return winners;
}

/**
 * Fusiona campañas pagas locales (`Patrocinado`/`Promoción`/`Comercial`) con globales por `id`.
 * Si una campaña existe globalmente, prevalece la versión con `updatedAt` más reciente
 * (si el servidor la marcó `retired`, no se devuelve como activa).
 */
export function mergeLocalAndGlobalBillboards(localConfigs = [], globalBillboards = []) {
  const byId = new Map();

  const getTs = (obj) => {
    const raw = obj?.updatedAt || obj?.publishedToUfiAt || obj?.createdAt || '';
    const ms = Date.parse(String(raw));
    return Number.isFinite(ms) ? ms : 0;
  };

  for (const loc of (Array.isArray(localConfigs) ? localConfigs : [])) {
    if (!loc || !BILLBOARD_PAID_KINDS.has(String(loc.kind || ''))) continue;
    const key = String(loc.id || '').trim().toLowerCase();
    if (!key) continue;
    byId.set(key, { ...loc, isGlobalUfi: Boolean(loc.isGlobalUfi) });
  }

  for (const glob of (Array.isArray(globalBillboards) ? globalBillboards : [])) {
    if (!glob || !glob.id) continue;
    const key = String(glob.id).trim().toLowerCase();
    const prev = byId.get(key);
    const normalizedGlob = { ...glob, isGlobalUfi: true };
    if (!prev || getTs(normalizedGlob) >= getTs(prev)) {
      byId.set(key, normalizedGlob);
    }
  }

  const out = [];
  for (const item of byId.values()) {
    if (String(item.status || '').toLowerCase() === 'retired') continue;
    out.push(item);
  }
  out.sort((a, b) => getTs(b) - getTs(a));
  return out;
}
