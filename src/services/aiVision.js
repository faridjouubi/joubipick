/**
 * Servicio de Visión IA del Usuario (Gemini Vision) + Cola Secuencial Racionada.
 * Aplica estrictamente docs/system-prompt-ingesta.md (términos atómicos simples en español,
 * separación observación/estimación, pesos canónicos y JSON estricto) usando la clave API
 * aprobada una sola vez por el usuario al inicio.
 */
import { normalizeAtomicTermLocal } from './deviceVault.js';
import { isNonContentWord, isHashOrGarbageToken } from './speechSearch.js';

const AI_CONFIG_KEY = 'joubipick_ai_vision_config_v1';
const DEFAULT_MODEL = 'gemini-2.5-flash';
const DEFAULT_INTERVAL_MS = 4200;

export const JOUBIPICK_VISION_SYSTEM_PROMPT = `Actúa como el motor de análisis e ingesta taxonómica de JoubiPick (v1.1).
Examina la fotografía real y devuelve ÚNICA Y EXCLUSIVAMENTE un objeto JSON válido (sin texto adicional ni bloques markdown).

Directrices mandatorias:
1. Todo el contenido debe estar en idioma español.
2. Términos atómicos simples: cada etiqueta en "termino" debe ser una ÚNICA palabra en minúsculas, sin tildes, sin espacios, sin guiones ni guiones bajos. Sustantivos en singular y verbos en infinitivo. Sin adjetivos vacíos (bonito, hermoso, increíble).
3. Observación literal y exhaustiva: identifica sujetos principales (hombre, mujer, persona, arbol, vehiculo, etc.), rasgos visibles (lentes, barba, camisa, sombrero, cabello), objetos secundarios (hamaca, reflejo, ramas, hojas, cielo, mesa, vaso), acciones y entorno.
4. Prohibido alucinar metadatos GPS o fechas. Si no hay certeza visual de ubicación, usa null en geografia.macro.
5. Pesos [0.0 - 1.0]: Primarias (1.0 - 0.8), Secundarias (0.7 - 0.5), Periféricas (0.4 - 0.2).
6. Dimensiones propuestas en [0.0, 1.0]: social, tecnica, artistica, comercial, cultural, opond (0.0 = legítimo).

Esquema JSON exacto:
{
  "observacion": {
    "descripcion_literal": "Descripción concisa en español de los elementos visibles.",
    "sujetos_principales": [{ "termino": "palabra", "peso": 0.95 }],
    "entorno_y_fondo": [{ "termino": "palabra", "peso": 0.65 }],
    "detalles_perifericos": [{ "termino": "palabra", "peso": 0.35 }],
    "atributos_tecnicos": {
      "tipo_plano": "detalle | primer | medio | americano | general | panoramico",
      "iluminacion": "natural | artificial | difusa | directa | contraluz | nocturna",
      "contraste": "bajo | medio | alto",
      "paleta_dominante": ["color1", "color2"]
    }
  },
  "dimensiones_propuestas": {
    "social": 0.0,
    "tecnica": 0.0,
    "artistica": 0.0,
    "comercial": 0.0,
    "cultural": 0.0,
    "opond": 0.0
  },
  "geografia": {
    "macro": { "pais": null, "region": null, "ciudad": null, "sector": null },
    "es_espacio_publico": true
  }
}`;

export function getAiVisionConfig() {
  const defaults = {
    enabled: false,
    approvedOnce: false,
    provider: 'gemini',
    model: DEFAULT_MODEL,
    apiKey: '',
    minIntervalMs: DEFAULT_INTERVAL_MS
  };
  try {
    const raw = localStorage.getItem(AI_CONFIG_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      ...defaults,
      ...parsed,
      minIntervalMs: Math.max(1500, Number(parsed?.minIntervalMs) || DEFAULT_INTERVAL_MS)
    };
  } catch {
    return defaults;
  }
}

export function saveAiVisionConfig(patch = {}) {
  const next = { ...getAiVisionConfig(), ...patch };
  try {
    localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(next));
  } catch {
    // localStorage no disponible
  }
  return next;
}

export function isAiVisionReady(cfg = getAiVisionConfig()) {
  return Boolean(cfg?.enabled && cfg?.approvedOnce && String(cfg?.apiKey || '').trim().length >= 10);
}

function pushAtomicTags(targetMap, rawTerm, defaultWeight) {
  for (const part of String(rawTerm || '').split(/[^a-zA-Z0-9áéíóúüñÁÉÍÓÚÜÑ]+/)) {
    const atom = normalizeAtomicTermLocal(part);
    if (!atom || atom.length < 2 || isNonContentWord(atom) || isHashOrGarbageToken(atom) || /^\d+$/.test(atom)) continue;
    const w = Math.max(0.15, Math.min(1, Number(defaultWeight) || 0.7));
    const prev = targetMap.get(atom);
    if (prev === undefined || w > prev) targetMap.set(atom, Number(w.toFixed(2)));
  }
}

export function parseAiVisionPayload(rawJson) {
  const data = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  const obs = data?.observacion || {};
  const tagMap = new Map();

  for (const item of Array.isArray(obs.sujetos_principales) ? obs.sujetos_principales : []) {
    pushAtomicTags(tagMap, item?.termino ?? item, item?.peso ?? 0.9);
  }
  for (const item of Array.isArray(obs.entorno_y_fondo) ? obs.entorno_y_fondo : []) {
    pushAtomicTags(tagMap, item?.termino ?? item, item?.peso ?? 0.65);
  }
  for (const item of Array.isArray(obs.detalles_perifericos) ? obs.detalles_perifericos : []) {
    pushAtomicTags(tagMap, item?.termino ?? item, item?.peso ?? 0.35);
  }

  const atr = obs.atributos_tecnicos || {};
  pushAtomicTags(tagMap, atr.tipo_plano, 0.55);
  pushAtomicTags(tagMap, atr.iluminacion, 0.65);
  pushAtomicTags(tagMap, atr.contraste, 0.55);
  for (const c of Array.isArray(atr.paleta_dominante) ? atr.paleta_dominante : []) {
    pushAtomicTags(tagMap, c, 0.6);
  }

  // Respaldo: extraer sustantivos/adjetivos clave desde la descripción literal si faltaron arrays
  if (tagMap.size < 4 && obs.descripcion_literal) {
    pushAtomicTags(tagMap, obs.descripcion_literal, 0.75);
  }

  const tags = Array.from(tagMap.entries())
    .map(([termino, peso]) => ({ termino, peso }))
    .sort((a, b) => b.peso - a.peso);

  const dp = data?.dimensiones_propuestas || {};
  const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

  return {
    description: String(obs.descripcion_literal || '').trim(),
    tags,
    dimensions: {
      social: clamp01(dp.social),
      tecnica: clamp01(dp.tecnica),
      artistica: clamp01(dp.artistica),
      comercial: clamp01(dp.comercial),
      cultural: clamp01(dp.cultural),
      control: clamp01(dp.opond ?? dp.control)
    },
    geografiaMacro: data?.geografia?.macro || null
  };
}

async function imageUrlToBase64(imageUrl) {
  const src = String(imageUrl || '');
  const dataMatch = src.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (dataMatch) {
    return { mimeType: dataMatch[1], data: dataMatch[2] };
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxSide = 640;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || maxSide) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || maxSide) * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        const jpeg = c.toDataURL('image/jpeg', 0.82);
        resolve({ mimeType: 'image/jpeg', data: jpeg.split(',')[1] });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('image_load_failed'));
    img.src = src;
  });
}

export async function analyzeImageWithUserAI(item, config = getAiVisionConfig()) {
  const apiKey = String(config?.apiKey || '').trim();
  if (!apiKey) throw Object.assign(new Error('missing_api_key'), { code: 'missing_api_key' });
  const model = String(config?.model || DEFAULT_MODEL).trim();
  const imgUrl = item?.thumbnailUrl || item?.mediaUrl;
  if (!imgUrl) throw Object.assign(new Error('missing_image'), { code: 'missing_image' });

  const { mimeType, data } = await imageUrlToBase64(imgUrl);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: JOUBIPICK_VISION_SYSTEM_PROMPT }] },
      contents: [
        {
          role: 'user',
          parts: [
            { text: 'Analiza esta fotografía y devuelve exclusivamente el JSON taxonómico con la mayor cantidad de etiquetas atómicas simples posibles.' },
            { inline_data: { mime_type: mimeType, data } }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: 'application/json'
      }
    })
  });

  if (res.status === 429) {
    const retryAfter = Number(res.headers.get('retry-after')) || 16;
    throw Object.assign(new Error('rate_limited'), { code: 'rate_limited', retryAfterMs: retryAfter * 1000 });
  }
  if (res.status === 401 || res.status === 403) {
    throw Object.assign(new Error('invalid_api_key'), { code: 'invalid_api_key' });
  }
  if (!res.ok) {
    throw Object.assign(new Error(`ai_http_${res.status}`), { code: 'http_error', status: res.status });
  }

  const json = await res.json();
  const textOut = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!textOut) throw Object.assign(new Error('empty_ai_response'), { code: 'empty_ai_response' });

  const parsed = parseAiVisionPayload(textOut);
  return {
    ...parsed,
    model,
    analyzedAt: new Date().toISOString()
  };
}

export class AiVisionQueue {
  constructor({ onItemAnalyzed, onStatusChange, onAuthError } = {}) {
    this.onItemAnalyzed = onItemAnalyzed;
    this.onStatusChange = onStatusChange;
    this.onAuthError = onAuthError;
    this.queue = [];
    this.queuedIds = new Set();
    this.running = false;
    this.pausedReason = null;
    this.currentId = null;
    this.currentTitle = '';
    this.processed = 0;
    this.failed = 0;
  }

  getStatus() {
    return {
      running: this.running,
      pending: this.queue.length,
      processed: this.processed,
      failed: this.failed,
      currentId: this.currentId,
      currentTitle: this.currentTitle,
      pausedReason: this.pausedReason
    };
  }

  emitStatus() {
    this.onStatusChange?.(this.getStatus());
  }

  enqueue(items = [], { priorityFirst = false } = {}) {
    const list = Array.isArray(items) ? items : [items];
    let added = 0;
    for (const item of list) {
      if (!item?.id) continue;
      if (this.queuedIds.has(item.id)) {
        if (priorityFirst) {
          const idx = this.queue.findIndex((x) => x.id === item.id);
          if (idx > 0) {
            const [moved] = this.queue.splice(idx, 1);
            this.queue.unshift(moved);
          }
        }
        continue;
      }
      this.queuedIds.add(item.id);
      if (priorityFirst) this.queue.unshift(item);
      else this.queue.push(item);
      added++;
    }
    if (added > 0 || (priorityFirst && this.queue.length > 0)) {
      this.pausedReason = null;
      this.emitStatus();
      this.kick();
    }
    return added;
  }

  clear() {
    this.queue = [];
    this.queuedIds.clear();
    this.currentId = null;
    this.currentTitle = '';
    this.emitStatus();
  }

  async kick() {
    if (this.running) return;
    const cfg = getAiVisionConfig();
    if (!isAiVisionReady(cfg) || this.queue.length === 0) return;

    this.running = true;
    this.pausedReason = null;
    this.emitStatus();

    while (this.queue.length > 0) {
      const liveCfg = getAiVisionConfig();
      if (!isAiVisionReady(liveCfg)) {
        this.pausedReason = 'not_configured';
        break;
      }

      const item = this.queue.shift();
      this.queuedIds.delete(item.id);
      this.currentId = item.id;
      this.currentTitle = item.title || item.id;
      this.emitStatus();

      let waitMs = liveCfg.minIntervalMs || DEFAULT_INTERVAL_MS;
      let attempts = 0;
      let done = false;

      while (!done && attempts < 2) {
        attempts++;
        try {
          const aiRes = await analyzeImageWithUserAI(item, liveCfg);
          await this.onItemAnalyzed?.(item, aiRes);
          this.processed++;
          done = true;
        } catch (err) {
          if (err?.code === 'invalid_api_key') {
            this.queue.unshift(item);
            this.queuedIds.add(item.id);
            this.pausedReason = 'invalid_api_key';
            this.onAuthError?.();
            this.running = false;
            this.currentId = null;
            this.currentTitle = '';
            this.emitStatus();
            return;
          }
          if (err?.code === 'rate_limited' && attempts < 2) {
            const backoff = Math.max(12000, Number(err.retryAfterMs) || 16000);
            this.pausedReason = 'rate_limit_wait';
            this.emitStatus();
            await new Promise((r) => setTimeout(r, backoff));
            this.pausedReason = null;
          } else {
            this.failed++;
            done = true;
          }
        }
      }

      this.currentId = null;
      this.currentTitle = '';
      this.emitStatus();

      if (this.queue.length > 0) {
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }

    this.running = false;
    this.currentId = null;
    this.currentTitle = '';
    this.emitStatus();
  }
}
