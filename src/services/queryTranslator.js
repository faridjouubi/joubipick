/**
 * Traductor universal de consultas de búsqueda a costo $0 para el UFI.
 * Mantiene el índice global en idioma canónico (español + inglés auxiliar) y traduce
 * únicamente las 1–8 palabras de la búsqueda del usuario cuando provienen de cualquier
 * otro idioma del mundo (rumano, alemán, árabe, japonés, ruso, portugués, francés, etc.).
 *
 * Cadena de resolución (con caché local persistente):
 *   1. Caché local (`localStorage`) -> <1 ms, $0, funciona offline.
 *   2. Clave Gemini propia del usuario (si está activa) -> ~35 tokens solo texto, $0 para JoubiPick.
 *   3. Endpoint compartido `/api/ufi/translate` del nodo UFI (si está configurado).
 *   4. Fallback abierto gratuito (MyMemory autodetect -> es) para visitantes sin clave (PI).
 */
import { getAiVisionConfig, isAiVisionReady } from './aiVision.js';
import { getUfiNodeConfig } from './ufiIndex.js';

const CACHE_KEY = 'joubipick_query_trans_cache_v1';
const MAX_CACHE_ENTRIES = 300;
const inflight = new Map();

export function normalizeQueryKey(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeCanonicalTokens(list = []) {
  const arr = Array.isArray(list)
    ? list
    : String(list || '').split(/[\s,;|/]+/);
  const out = [];
  const seen = new Set();
  for (const raw of arr) {
    const clean = String(raw || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .trim();
    if (!clean || clean.length < 2 || clean.length > 28) continue;
    if (/^(el|la|los|las|un|una|unos|unas|de|del|al|en|con|por|para|y|o|the|and|of|in|to|a|an)$/.test(clean)) {
      continue;
    }
    if (!seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out.slice(0, 16);
}

function loadCache() {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

function saveCache(cacheObj) {
  try {
    if (typeof localStorage === 'undefined') return;
    const keys = Object.keys(cacheObj);
    if (keys.length > MAX_CACHE_ENTRIES) {
      const trimKeys = keys.slice(0, keys.length - MAX_CACHE_ENTRIES);
      for (const k of trimKeys) delete cacheObj[k];
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(cacheObj));
  } catch {}
}

export function getCachedQueryTranslation(rawQuery) {
  const key = normalizeQueryKey(rawQuery);
  if (!key) return null;
  const cache = loadCache();
  const entry = cache[key];
  if (!entry || !Array.isArray(entry.es)) return null;
  return entry;
}

export function cacheQueryTranslation(rawQuery, payload) {
  const key = normalizeQueryKey(rawQuery);
  if (!key) return null;
  const es = sanitizeCanonicalTokens(payload?.es || []);
  const en = sanitizeCanonicalTokens(payload?.en || []);
  if (es.length === 0 && en.length === 0) return null;
  const entry = {
    es,
    en,
    source: payload?.source || 'cache',
    ts: Date.now()
  };
  const cache = loadCache();
  cache[key] = entry;
  saveCache(cache);
  return entry;
}

export function parseTranslationJsonResponse(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return { es: [], en: [] };
  const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  const jsonSlice = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  try {
    const parsed = JSON.parse(jsonSlice);
    return {
      es: sanitizeCanonicalTokens(parsed.es || parsed.espanol || parsed.tokens || []),
      en: sanitizeCanonicalTokens(parsed.en || parsed.english || [])
    };
  } catch {
    return { es: sanitizeCanonicalTokens(cleaned), en: [] };
  }
}

async function translateViaUserGemini(rawQuery) {
  const cfg = getAiVisionConfig();
  if (!isAiVisionReady(cfg)) return null;
  const model = String(cfg.model || 'gemini-2.5-flash').trim();
  const apiKey = String(cfg.apiKey || '').trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const prompt = `Traduce estos términos de búsqueda fotográfica desde cualquier idioma del mundo a palabras atómicas simples en español (minúsculas, sin tildes, singular) y su equivalente simple en inglés. Devuelve SOLO JSON válido {"es":[...],"en":[...]}.\nEntrada: ${rawQuery}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 120,
        responseMimeType: 'application/json'
      }
    })
  });
  if (!res.ok) return null;
  const data = await res.json();
  const textOut = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const parsed = parseTranslationJsonResponse(textOut);
  if (parsed.es.length === 0 && parsed.en.length === 0) return null;
  return { ...parsed, source: 'gemini_usuario' };
}

async function translateViaUfiNode(rawQuery) {
  const cfg = getUfiNodeConfig();
  const base = String(cfg?.nodeUrl || '').trim().replace(/\/+$/, '');
  if (!base) return null;
  const res = await fetch(`${base}/api/ufi/translate?q=${encodeURIComponent(rawQuery)}`);
  if (!res.ok) return null;
  const data = await res.json();
  if (!data?.success) return null;
  const es = sanitizeCanonicalTokens(data.es || data.tokens || []);
  const en = sanitizeCanonicalTokens(data.en || []);
  if (es.length === 0 && en.length === 0) return null;
  return { es, en, source: 'nodo_ufi' };
}

async function translateViaOpenMyMemory(rawQuery) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(rawQuery)}&langpair=autodetect|es`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const data = await res.json();
  const translated = String(data?.responseData?.translatedText || '').trim();
  if (!translated || /MYMEMORY WARNING/i.test(translated)) return null;
  const es = sanitizeCanonicalTokens(translated);
  if (es.length === 0) return null;
  return { es, en: [], source: 'mymemory_gratis' };
}

/**
 * Traduce una consulta en cualquier idioma hacia tokens canónicos en español (+ inglés).
 * Nunca lanza excepciones: si está offline o falla, retorna null silenciosamente.
 */
export async function translateQueryUniversal(rawQuery) {
  const trimmed = String(rawQuery || '').trim();
  const key = normalizeQueryKey(trimmed);
  if (!key || key.length < 2) return null;

  const cached = getCachedQueryTranslation(trimmed);
  if (cached) return cached;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  if (inflight.has(key)) return inflight.get(key);

  const task = (async () => {
    try {
      const viaGemini = await translateViaUserGemini(trimmed).catch(() => null);
      if (viaGemini) return cacheQueryTranslation(trimmed, viaGemini);

      const viaNode = await translateViaUfiNode(trimmed).catch(() => null);
      if (viaNode) return cacheQueryTranslation(trimmed, viaNode);

      const viaOpen = await translateViaOpenMyMemory(trimmed).catch(() => null);
      if (viaOpen) return cacheQueryTranslation(trimmed, viaOpen);

      return null;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, task);
  return task;
}
