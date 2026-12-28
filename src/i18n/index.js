/**
 * Núcleo ligero i18n trilingüe (`ES / EN / PT`) — JoubiPick ($0, 0 dependencias).
 *
 * - Detección automática desde `navigator.language` (`pt* -> pt`, `en* -> en`, resto `es`).
 * - Persistencia en `localStorage` (`joubipick_lang_v1`).
 * - Fallback garantizado a `es` para no mostrar jamás claves crudas al usuario.
 */
import es from './es.js';
import en from './en.js';
import pt from './pt.js';

export const APP_LANG_STORAGE_KEY = 'joubipick_lang_v1';
export const SUPPORTED_LANGS = Object.freeze(['es', 'en', 'pt']);

const DICTIONARIES = Object.freeze({ es, en, pt });
const INTL_LOCALES = Object.freeze({
  es: 'es',
  en: 'en-US',
  pt: 'pt-BR'
});

let _activeLang = 'es';
const _listeners = new Set();

export function normalizeLangCode(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean.startsWith('pt')) return 'pt';
  if (clean.startsWith('en')) return 'en';
  return 'es';
}

function syncDocumentLang(lang) {
  try {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.setAttribute('lang', lang);
    }
  } catch {}
}

export function detectInitialLang() {
  try {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(APP_LANG_STORAGE_KEY);
      if (saved && SUPPORTED_LANGS.includes(saved)) {
        _activeLang = saved;
        syncDocumentLang(_activeLang);
        return _activeLang;
      }
    }
  } catch {}
  try {
    if (typeof navigator !== 'undefined') {
      const navLang = (Array.isArray(navigator.languages) && navigator.languages[0]) || navigator.language || 'es';
      _activeLang = normalizeLangCode(navLang);
      syncDocumentLang(_activeLang);
      return _activeLang;
    }
  } catch {}
  _activeLang = 'es';
  syncDocumentLang(_activeLang);
  return _activeLang;
}

export function getLang() {
  return _activeLang;
}

export function setLang(lang) {
  const next = normalizeLangCode(lang);
  _activeLang = next;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(APP_LANG_STORAGE_KEY, next);
    }
  } catch {}
  syncDocumentLang(next);
  for (const fn of _listeners) {
    try { fn(next); } catch {}
  }
  return next;
}

export function subscribeLangChange(listener) {
  if (typeof listener !== 'function') return () => {};
  _listeners.add(listener);
  return () => _listeners.delete(listener);
}

export function t(key, vars = {}, langOverride = null) {
  const lang = langOverride ? normalizeLangCode(langOverride) : _activeLang;
  const dict = DICTIONARIES[lang] || DICTIONARIES.es;
  let template = Object.prototype.hasOwnProperty.call(dict, key)
    ? dict[key]
    : (Object.prototype.hasOwnProperty.call(DICTIONARIES.es, key) ? DICTIONARIES.es[key] : key);
  if (vars && typeof vars === 'object') {
    for (const [k, v] of Object.entries(vars)) {
      template = String(template).replaceAll(`{${k}}`, v === null || v === undefined ? '' : String(v));
    }
  }
  return template;
}

export function formatNumber(value, opts = {}, langOverride = null) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  const lang = langOverride ? normalizeLangCode(langOverride) : _activeLang;
  try {
    return new Intl.NumberFormat(INTL_LOCALES[lang] || 'es', opts).format(num);
  } catch {
    return String(num);
  }
}

export function formatPercent(value, decimals = 1, langOverride = null) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0%';
  return `${formatNumber(num, { minimumFractionDigits: decimals, maximumFractionDigits: decimals }, langOverride)}%`;
}

export function formatDate(isoOrMs, opts = { day: '2-digit', month: 'short', year: 'numeric' }, langOverride = null) {
  if (!isoOrMs) return '—';
  const d = isoOrMs instanceof Date ? isoOrMs : new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return '—';
  const lang = langOverride ? normalizeLangCode(langOverride) : _activeLang;
  try {
    return new Intl.DateTimeFormat(INTL_LOCALES[lang] || 'es', opts).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

export function getDictionaryKeys(lang) {
  const dict = DICTIONARIES[normalizeLangCode(lang)] || {};
  return Object.keys(dict);
}

export function getRawDictionary(lang) {
  return DICTIONARIES[normalizeLangCode(lang)] || DICTIONARIES.es;
}

/**
 * Devuelve el locale BCP-47 adecuado para reconocimiento de voz (`SpeechRecognition`).
 */
export function getSpeechLocale(lang = null) {
  const code = lang ? normalizeLangCode(lang) : _activeLang;
  if (code === 'en') return 'en-US';
  if (code === 'pt') return 'pt-BR';
  return 'es-ES';
}

/**
 * Aplica traducciones en caliente sobre los atributos declarativos `data-i18n*`.
 */
export function applyDomI18n(root = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  try {
    root.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key);
    });
    root.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const key = el.getAttribute('data-i18n-aria');
      if (key) el.setAttribute('aria-label', t(key));
    });
    root.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', t(key));
    });
    root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', t(key));
    });
  } catch {}
}
