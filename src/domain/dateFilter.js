/**
 * Lógica pura de filtrado cronológico por fecha/plazo (Opción A estricta),
 * seguimiento de evolución (Avance de obra / Clínico / Ambiental) y ordenación temporal.
 */

import { t } from '../i18n/index.js';

export const DEFAULT_DATE_FILTER = Object.freeze({
  mode: 'all', // 'all' | 'today' | '7d' | '30d' | '90d' | 'year' | 'range'
  from: '',
  to: '',
  order: 'newest' // 'newest' | 'oldest'
});

export const DATE_PRESET_OPTIONS = Object.freeze([
  { id: 'all', get label() { return t('date.all'); } },
  { id: 'today', get label() { return t('date.today'); } },
  { id: '7d', get label() { return t('date.7d'); } },
  { id: '30d', get label() { return t('date.30d'); } },
  { id: '90d', get label() { return t('date.90d'); } },
  { id: 'year', get label() { return t('date.year'); } }
]);

const VALID_MODES = new Set(['all', 'today', '7d', '30d', '90d', 'year', 'range']);
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Formatea una fecha a YYYY-MM-DD en hora local.
 * @param {Date} dateObj
 * @returns {string}
 */
export function toLocalDateKey(dateObj = new Date()) {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysLocal(dateObj, deltaDays) {
  const d = new Date(dateObj.getTime());
  d.setDate(d.getDate() + deltaDays);
  return d;
}

/**
 * Normaliza un objeto de filtro de fecha garantizando consistencia de rango.
 * @param {object|null|undefined} raw
 */
export function normalizeDateFilter(raw = {}) {
  const mode = VALID_MODES.has(raw?.mode) ? raw.mode : 'all';
  let from = DATE_KEY_RE.test(String(raw?.from || '').trim()) ? String(raw.from).trim() : '';
  let to = DATE_KEY_RE.test(String(raw?.to || '').trim()) ? String(raw.to).trim() : '';
  const order = raw?.order === 'oldest' ? 'oldest' : 'newest';

  if (mode === 'range' && from && to && from > to) {
    const tmp = from;
    from = to;
    to = tmp;
  }
  return {
    mode: mode === 'range' && !from && !to ? 'all' : mode,
    from: mode === 'range' ? from : '',
    to: mode === 'range' ? to : '',
    order
  };
}

/**
 * Indica si existe un filtro cronológico distinto del predeterminado "Todo".
 * @param {object|null|undefined} filter
 * @returns {boolean}
 */
export function isDateFilterActive(filter) {
  const norm = normalizeDateFilter(filter);
  if (norm.mode === 'all') return false;
  if (norm.mode === 'range') return Boolean(norm.from || norm.to);
  return true;
}

/**
 * Resuelve los límites [fromDate, toDate] en formato YYYY-MM-DD.
 * @param {object|null|undefined} filter
 * @param {Date} now
 * @returns {{ fromDate: string|null, toDate: string|null }}
 */
export function resolveDateFilterBounds(filter, now = new Date()) {
  const norm = normalizeDateFilter(filter);
  const todayKey = toLocalDateKey(now);

  if (norm.mode === 'all') return { fromDate: null, toDate: null };
  if (norm.mode === 'today') return { fromDate: todayKey, toDate: todayKey };
  if (norm.mode === '7d') return { fromDate: toLocalDateKey(addDaysLocal(now, -6)), toDate: todayKey };
  if (norm.mode === '30d') return { fromDate: toLocalDateKey(addDaysLocal(now, -29)), toDate: todayKey };
  if (norm.mode === '90d') return { fromDate: toLocalDateKey(addDaysLocal(now, -89)), toDate: todayKey };
  if (norm.mode === 'year') {
    const yearStart = `${now.getFullYear()}-01-01`;
    return { fromDate: yearStart, toDate: todayKey };
  }
  return {
    fromDate: norm.from || null,
    toDate: norm.to || null
  };
}

/**
 * Extrae la fecha canónica YYYY-MM-DD de una UF.
 * @param {object|null|undefined} item
 * @returns {string}
 */
export function extractItemDateKey(item) {
  const src = item?.sourceMetadata || {};
  const rawExif = String(src.exifDateTimeOriginal || '').trim();
  const exifMatch = rawExif.match(/^(\d{4}-\d{2}-\d{2})/);
  if (exifMatch) return exifMatch[1];

  const capStr = String(src.capturedOrIngestedDate || item?.capturedAt || '').trim();
  const capMatch = capStr.match(/^(\d{4}-\d{2}-\d{2})/);
  if (capMatch) return capMatch[1];

  const ts = Number(src.capturedTimestampMs || 0);
  if (Number.isFinite(ts) && ts > 0) {
    return toLocalDateKey(new Date(ts));
  }
  return '';
}

/**
 * Extrae timestamp numérico en ms para ordenación cronológica precisa.
 * @param {object|null|undefined} item
 * @returns {number}
 */
export function extractItemTimestampMs(item) {
  const src = item?.sourceMetadata || {};
  const rawExif = String(src.exifDateTimeOriginal || '').trim();
  if (rawExif) {
    const parsed = Date.parse(rawExif);
    if (Number.isFinite(parsed)) return parsed;
  }
  const ts = Number(src.capturedTimestampMs || 0);
  if (Number.isFinite(ts) && ts > 0) return ts;

  const dateKey = extractItemDateKey(item);
  if (dateKey) {
    const parsed = Date.parse(`${dateKey}T12:00:00Z`);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

/**
 * Opción A estricta: solo pasan las UF cuya fecha cae dentro del plazo [fromDate, toDate].
 * @param {object} item
 * @param {object} filter
 * @param {Date} now
 * @returns {boolean}
 */
export function matchesDateFilter(item, filter, now = new Date()) {
  if (!isDateFilterActive(filter)) return true;
  const dateKey = extractItemDateKey(item);
  if (!dateKey) return false;
  const { fromDate, toDate } = resolveDateFilterBounds(filter, now);
  if (fromDate && dateKey < fromDate) return false;
  if (toDate && dateKey > toDate) return false;
  return true;
}

/**
 * Ordena UFs cronológicamente ('newest' o 'oldest').
 * @param {Array} items
 * @param {'newest'|'oldest'} order
 * @returns {Array}
 */
export function sortItemsByDate(items = [], order = 'newest') {
  const list = Array.isArray(items) ? [...items] : [];
  const asc = order === 'oldest';
  list.sort((a, b) => {
    const ta = extractItemTimestampMs(a);
    const tb = extractItemTimestampMs(b);
    if (ta !== tb) return asc ? (ta - tb) : (tb - ta);
    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });
  return list;
}

/**
 * Genera etiqueta compacta del filtro cronológico activo.
 * @param {object} filter
 * @returns {string}
 */
export function formatDateFilterSummary(filter) {
  const norm = normalizeDateFilter(filter);
  if (norm.mode === 'all') return t('date.all');
  if (norm.mode === 'today') return t('date.today');
  if (norm.mode === '7d') return t('date.last7d');
  if (norm.mode === '30d') return t('date.last30d');
  if (norm.mode === '90d') return t('date.last90d');
  if (norm.mode === 'year') return t('date.year');
  if (norm.from && norm.to) {
    return norm.from === norm.to ? norm.from : `${norm.from} → ${norm.to}`;
  }
  if (norm.from) return t('date.from', { date: norm.from });
  if (norm.to) return t('date.to', { date: norm.to });
  return t('date.all');
}
