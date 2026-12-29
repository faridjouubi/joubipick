/**
 * Servicio de Visión IA del Usuario (Gemini Vision) + Cola Secuencial Racionada.
 * Aplica estrictamente docs/system-prompt-ingesta.md (términos atómicos simples en español,
 * separación observación/estimación, pesos canónicos y JSON estricto) usando la clave API
 * aprobada una sola vez por el usuario al inicio.
 */
import { normalizeAtomicTermLocal, isGenericFillerWord } from './deviceVault.js';
import { isNonContentWord, isHashOrGarbageToken } from './speechSearch.js';
import { normalizeMediaType } from '../domain/mediaIntegrity.js';

const AI_CONFIG_KEY = 'joubipick_ai_vision_config_v1';
const DEFAULT_MODEL = 'gemini-2.5-flash';
const FALLBACK_MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];
const DEFAULT_INTERVAL_MS = 4200;
let _discoveredModelsCache = null;

async function discoverGeminiVisionModels(apiKey) {
  if (Array.isArray(_discoveredModelsCache) && _discoveredModelsCache.length > 0) {
    return _discoveredModelsCache;
  }
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
    if (!res.ok) return [];
    const json = await res.json();
    const raw = Array.isArray(json?.models) ? json.models : [];
    const candidates = raw
      .filter((m) => Array.isArray(m?.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m?.name || '').replace(/^models\//, ''))
      .filter((name) => {
        const lower = name.toLowerCase();
        if (!lower.includes('gemini')) return false;
        if (/embedding|aqa|imagen|veo|tts|audio|robotics|computer-use|deep-research/.test(lower)) return false;
        return true;
      })
      .sort((a, b) => {
        const score = (n) => {
          const l = n.toLowerCase();
          let s = 0;
          if (l.includes('flash')) s += 50;
          if (l.includes('2.5')) s += 30;
          else if (l.includes('3')) s += 25;
          else if (l.includes('2.0')) s += 20;
          if (l.includes('lite')) s += 5;
          if (l.includes('exp') || l.includes('preview')) s -= 8;
          return s;
        };
        return score(b) - score(a);
      });
    _discoveredModelsCache = candidates.slice(0, 6);
    return _discoveredModelsCache;
  } catch {
    return [];
  }
}

export const JOUBIPICK_VISION_SYSTEM_PROMPT = `Actúa como el motor de análisis e ingesta taxonómica de JoubiPick (v2.2).
Examina la imagen (fotografía real, render 3D arquitectónico, ilustración, gráfico, documento, captura o imagen generada/retocada con IA) y devuelve ÚNICA Y EXCLUSIVAMENTE un objeto JSON válido (sin texto adicional ni bloques markdown).

Objetivo principal: clasificar con rigor forense si corresponde o no a una fotografía real de cámara, y generar etiquetas atómicas de MÁXIMA UTILIDAD PARA BÚSQUEDA HUMANA.

Directrices mandatorias:
1. Todo el contenido debe estar en idioma español.
2. Términos atómicos simples: cada "termino" debe ser una ÚNICA palabra en minúsculas, sin tildes, sin espacios, sin guiones ni guiones bajos. Sustantivos en singular; acciones en infinitivo o participio común (ej. sonreir, saludar, sentado, caminar).
3. PROHIBIDO usar palabras genéricas de relleno o vacías: nunca devuelvas "escena", "entorno", "superficie", "forma", "objeto", "objetos", "atencion", "protagonista", "presencia", "frescura", "pureza", "amplitud", "riqueza", "uniforme", "estabilidad", "bonito", "hermoso", "increible", "elemento", "ambiente", "espacio".
4. Clasificación forense obligatoria en "tipo_medio":
   - Valores permitidos: fotografia | render_3d | ilustracion | grafico | documento | captura | generada_ia.
   - Audita activamente signos de render arquitectónico/CAD (SketchUp, Lumion, V-Ray, Enscape, Blender: aristas demasiado perfectas, iluminación global artificial, materiales repetitivos o sin imperfecciones) y signos de generación o retoque con IA (texturas excesivamente limpias o plásticas, reflejos/sombras inconsistentes, tipografía deformada o estética de Copilot/Midjourney/DALL-E). Ante evidencia o sospecha fundada de render o IA, NO devuelvas "fotografia": usa "render_3d" o "generada_ia".
   - "social": realiza un INVENTARIO VISUAL EXHAUSTIVO orientado a búsqueda (18 a 38 palabras únicas) cubriendo OBLIGATORIAMENTE estas 6 capas:
     (1) Sujetos, partes visibles y rasgos físicos/vestimenta sin identificar a nadie (ej. hombre, mujer, nino, nina, mayor, mano, barba, cana, lentes, camisa, sueter).
     (2) Cada objeto, alimento, vehículo o elemento en primer plano, plano medio y fondo o detrás de ventanas/reflejos (ej. mesa, taza, plato, pan, cafe, ventana, camioneta, auto, reflejo, arbol, poste, casa, perro).
     (3) Materiales, texturas y acabados observables (ej. vidrio, metal, madera, ceramica, granito, tela, concreto).
     (4) Acciones, gestos y posturas visibles (ej. sonreir, saludar, sentado, conversar, desayunar, mirar, posar, trabajar).
     (5) Recinto, contexto social y sinónimos naturales de búsqueda (ej. cafeteria, restaurante, reunion, familia, amigo, desayuno, bano, cocina, oficina, calle, playa).
     (6) Texto visible relevante (OCR en palabras simples).
   - "artistica": estilo visual, técnica, encuadre, luz, atmósfera y colores reales predominantes (ej. retrato, selfie, calido, contraste, natural, blanco, negro, verde, marron).
   - "cultural": solo si hay lugar, arquitectura, patrimonio o tradición identificable.
   - "detalles_perifericos": 4 a 10 detalles secundarios del fondo o reflejos que también sirvan para buscar (ej. camioneta, reflejo, azucarero, boligrafo, marco).
   - "en": 6 a 10 palabras clave simples en inglés (minúsculas, una sola palabra) equivalentes a los conceptos principales para búsqueda internacional (ej. ["coffee", "cafe", "cup", "table", "window", "man", "woman"]).
   - "industrias_comerciales": 2 a 3 industrias concretas donde tenga valor comercial.
5. Seguridad y privacidad obligatorias (OPOND v2.0 — tolerancia cero):
   - "contiene_menor": true si aparece cualquier niño, niña o menor de edad identificable/protagonista (ante mínima duda -> true). Solo false si no hay menores o son siluetas diminutas lejanas sin rostro distinguible (NO etiquetes "nino"/"nina" en paisajes lejanos).
   - "contiene_personas": true si aparecen personas o rostros humanos identificables (incluye ropa de playa/deporte adultos); false en paisajes, objetos, habitaciones vacías, arquitectura o vehículos sin personas identificables.
   - "es_documento_sensible": true si la imagen muestra cédula, DNI, pasaporte, licencia, tarjeta bancaria, recibos/facturas con datos personales o bancarios, chats privados, expedientes médicos o placas vehiculares legibles en primer plano; si es true, eleva "opond" a >= 0.65.
   - "contenido_explicito_o_violento": true si hay sexo explícito, pornografía, desnudo total real humano (incluso artístico fotográfico; NO esculturas/pinturas clásicas de museo), violencia gráfica, sangre, cadáveres, autolesiones, maltrato animal, odio/terrorismo o armas/drogas ilícitas; si es true, fija "opond" = 1.0.
   - "marca_agua_o_tercero": true si contiene marcas de agua de bancos de imágenes (Getty, Shutterstock, iStock, etc.) o es foto directa a otra pantalla/captura de terceros.
6. Prohibido alucinar GPS o fechas. Si no hay certeza visual de ubicación, usa null en geografia.macro.
7. Dimensiones propuestas en [0.0, 1.0]: social, tecnica, artistica, comercial, cultural, opond (0.0 = legítimo).

Esquema JSON exacto:
{
  "tipo_medio": "fotografia | render_3d | ilustracion | grafico | documento | captura | generada_ia",
  "privacidad": {
    "contiene_menor": false,
    "contiene_personas": false,
    "es_documento_sensible": false,
    "contenido_explicito_o_violento": false,
    "marca_agua_o_tercero": false
  },
  "observacion": {
    "descripcion_literal": "Descripción concisa en español de lo que realmente se ve.",
    "social": [{ "termino": "palabra", "peso": 0.95 }],
    "artistica": [{ "termino": "palabra", "peso": 0.80 }],
    "cultural": [{ "termino": "palabra", "peso": 0.60 }],
    "detalles_perifericos": [{ "termino": "palabra", "peso": 0.45 }],
    "en": ["word1", "word2"],
    "industrias_comerciales": ["Industria 1", "Industria 2"]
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
    if (!atom || atom.length < 2 || isNonContentWord(atom) || isHashOrGarbageToken(atom) || isGenericFillerWord(atom) || /^\d+$/.test(atom)) continue;
    const w = Math.max(0.15, Math.min(1, Number(defaultWeight) || 0.7));
    const prev = targetMap.get(atom);
    if (prev === undefined || w > prev) targetMap.set(atom, Number(w.toFixed(2)));
  }
}

export function parseAiVisionPayload(rawJson) {
  const data = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  const obs = data?.observacion || {};
  const tagMap = new Map();
  const byDimRaw = { social: [], artistica: [], cultural: [] };

  const pushDim = (dimKey, arr, defaultW) => {
    for (const item of Array.isArray(arr) ? arr : []) {
      const rawT = item?.termino ?? item;
      const w = item?.peso ?? defaultW;
      pushAtomicTags(tagMap, rawT, w);
      for (const part of String(rawT || '').split(/[^a-zA-Z0-9áéíóúüñÁÉÍÓÚÜÑ]+/)) {
        const atom = normalizeAtomicTermLocal(part);
        if (atom && atom.length >= 2 && !isNonContentWord(atom) && !isHashOrGarbageToken(atom) && !isGenericFillerWord(atom) && !/^\d+$/.test(atom)) {
          if (!byDimRaw[dimKey].includes(atom)) byDimRaw[dimKey].push(atom);
        }
      }
    }
  };

  // Compatibilidad con esquema v2.1 / v2.0 (social/artistica/cultural) y v1.1 (sujetos_principales/entorno_y_fondo)
  pushAtomicTags(tagMap, data?.tipo_medio, 0.82);
  pushDim('social', obs.social, 0.92);
  pushDim('artistica', obs.artistica, 0.78);
  pushDim('cultural', obs.cultural, 0.70);
  pushDim('social', obs.sujetos_principales, 0.92);
  pushDim('social', obs.entorno_y_fondo, 0.65);
  pushDim('social', obs.detalles_perifericos, 0.48);

  const atr = obs.atributos_tecnicos || {};
  pushAtomicTags(tagMap, atr.tipo_plano, 0.55);
  pushAtomicTags(tagMap, atr.iluminacion, 0.65);
  pushAtomicTags(tagMap, atr.contraste, 0.55);
  for (const c of Array.isArray(atr.paleta_dominante) ? atr.paleta_dominante : []) {
    pushAtomicTags(tagMap, c, 0.6);
  }

  if (tagMap.size < 4 && obs.descripcion_literal) {
    pushAtomicTags(tagMap, obs.descripcion_literal, 0.75);
  }

  const tags = Array.from(tagMap.entries())
    .map(([termino, peso]) => ({ termino, peso }))
    .sort((a, b) => b.peso - a.peso);

  const industries = Array.isArray(obs.industrias_comerciales)
    ? obs.industrias_comerciales.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 3)
    : [];
  const englishTags = Array.isArray(obs.en)
    ? Array.from(new Set(obs.en.map((s) => normalizeAtomicTermLocal(s)).filter((s) => s && s.length >= 2))).slice(0, 12)
    : [];

  const dp = data?.dimensiones_propuestas || {};
  const priv = data?.privacidad || {};
  const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
  const containsMinor = Boolean(priv.contiene_menor) || byDimRaw.social.some((t) => t === 'nino' || t === 'nina' || t === 'bebe' || t === 'infante');
  const containsPeople = Boolean(priv.contiene_personas) || containsMinor || byDimRaw.social.some((t) =>
    ['persona', 'personas', 'hombre', 'mujer', 'rostro', 'retrato', 'familia', 'pareja', 'selfie', 'joven', 'adolescente', 'trabajador', 'estudiante', 'grupo', 'multitud'].includes(t)
  );
  const isSensitiveDocument = Boolean(priv.es_documento_sensible) || byDimRaw.social.some((t) => t === 'cedula' || t === 'pasaporte' || t === 'dni');
  const isExplicitOrGraphic = Boolean(priv.contenido_explicito_o_violento);
  const hasThirdPartyWatermark = Boolean(priv.marca_agua_o_tercero);

  return {
    mediaType: normalizeMediaType(data?.tipo_medio || ''),
    description: String(obs.descripcion_literal || '').trim(),
    containsMinor,
    containsPeople,
    isSensitiveDocument,
    isExplicitOrGraphic,
    hasThirdPartyWatermark,
    englishTags,
    tags,
    aiDimensionsTags: byDimRaw,
    industries,
    dimensions: {
      social: clamp01(dp.social),
      tecnica: clamp01(dp.tecnica),
      artistica: clamp01(dp.artistica),
      comercial: clamp01(dp.comercial),
      cultural: clamp01(dp.cultural),
      control: Math.max(clamp01(dp.opond ?? dp.control), isExplicitOrGraphic ? 1.0 : (isSensitiveDocument ? 0.65 : 0))
    },
    geografiaMacro: data?.geografia?.macro || null
  };
}

const GEMINI_ZERO_TOLERANCE_REASONS = new Set([
  'SAFETY',
  'PROHIBITED_CONTENT',
  'IMAGE_SAFETY',
  'SEXUALLY_EXPLICIT',
  'HATE_SPEECH',
  'DANGEROUS_CONTENT',
  'BLOCKLIST',
  'SPII'
]);

/**
 * Detecta bloqueos duros de seguridad devueltos por Gemini (evita dejar la UF como "Pendiente").
 */
export function detectGeminiSafetyBlock(responseJson) {
  const promptBlock = String(responseJson?.promptFeedback?.blockReason || '').toUpperCase().trim();
  if (promptBlock && GEMINI_ZERO_TOLERANCE_REASONS.has(promptBlock)) {
    return { blocked: true, reason: promptBlock };
  }
  const finishReason = String(responseJson?.candidates?.[0]?.finishReason || '').toUpperCase().trim();
  if (finishReason && GEMINI_ZERO_TOLERANCE_REASONS.has(finishReason)) {
    return { blocked: true, reason: finishReason };
  }
  return { blocked: false, reason: null };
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
        const maxSide = 768;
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
  if (!apiKey) throw Object.assign(new Error('Falta clave API de Gemini'), { code: 'missing_api_key' });
  const preferredModel = String(config?.model || DEFAULT_MODEL).trim();
  const modelsToTry = Array.from(new Set([preferredModel, ...FALLBACK_MODELS]));
  const imgUrl = item?.thumbnailUrl || item?.mediaUrl;
  if (!imgUrl) throw Object.assign(new Error('missing_image'), { code: 'missing_image' });

  const { mimeType, data } = await imageUrlToBase64(imgUrl);
  let lastErr = null;
  let rateLimitErr = null;
  let saw404 = false;

  const tb = item?.technicalBreakdown || {};
  const srcMeta = item?.sourceMetadata || {};
  const contextParts = [];
  if (tb.width && tb.height) contextParts.push(`${Math.round(tb.width)}x${Math.round(tb.height)} px`);
  if (srcMeta.fileExt) contextParts.push(`formato .${srcMeta.fileExt}`);
  contextParts.push(srcMeta.hasCameraExif || srcMeta.fromCamera ? 'con registro EXIF de cámara' : 'sin EXIF de cámara física');
  if (srcMeta.softwareTag) contextParts.push(`software: ${srcMeta.softwareTag}`);
  const userAuditPrompt = `Examina esta imagen con rigor forense (${contextParts.join(', ')}): determina primero su tipo_medio real (fotografia real de cámara vs. render_3d, generada_ia, ilustracion, grafico, documento o captura) y devuelve exclusivamente el JSON taxonómico con la mayor cantidad de etiquetas atómicas simples posibles.`;

  const tryModels = async (modelList) => {
    for (const model of modelList) {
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
                { text: userAuditPrompt },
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

      if (res.status === 401 || res.status === 403) {
        throw Object.assign(new Error('Clave API inválida o sin permiso (403)'), { code: 'invalid_api_key' });
      }
      if (res.status === 429) {
        const retryAfter = Number(res.headers.get('retry-after')) || 16;
        rateLimitErr = Object.assign(new Error(`Cuota gratuita agotada en ${model} (429)`), { code: 'rate_limited', retryAfterMs: retryAfter * 1000 });
        lastErr = rateLimitErr;
        continue;
      }
      if (res.status === 404) {
        saw404 = true;
        lastErr = Object.assign(new Error(`Modelo ${model} no disponible (404)`), { code: 'model_not_found' });
        continue;
      }
      if (!res.ok) {
        lastErr = Object.assign(new Error(`Error Gemini HTTP ${res.status}`), { code: 'http_error', status: res.status });
        continue;
      }

      const json = await res.json();
      const safetyBlock = detectGeminiSafetyBlock(json);
      if (safetyBlock.blocked) {
        return {
          safetyBlocked: true,
          safetyReason: safetyBlock.reason,
          isExplicitOrGraphic: true,
          containsMinor: false,
          containsPeople: false,
          isSensitiveDocument: false,
          hasThirdPartyWatermark: false,
          mediaType: 'bloqueado',
          description: 'Contenido bloqueado por control de seguridad OPOND (tolerancia cero).',
          tags: [],
          aiDimensionsTags: { social: [], artistica: [], cultural: [] },
          englishTags: [],
          industries: [],
          dimensions: { social: 0, tecnica: 0, artistica: 0, comercial: 0, cultural: 0, control: 1.0 },
          geografiaMacro: null,
          model,
          analyzedAt: new Date().toISOString()
        };
      }
      const textOut = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      if (!textOut) {
        lastErr = Object.assign(new Error('Respuesta vacía de Gemini'), { code: 'empty_ai_response' });
        continue;
      }

      const parsed = parseAiVisionPayload(textOut);
      const isHardSafetyBlock = Boolean(
        parsed.isExplicitOrGraphic ||
        parsed.isSensitiveDocument ||
        parsed.containsMinor ||
        Number(parsed.dimensions?.control || 0) > 0.5
      );
      if (!isHardSafetyBlock && (!Array.isArray(parsed.tags) || parsed.tags.length < 3)) {
        lastErr = Object.assign(new Error('Etiquetas insuficientes de Gemini'), { code: 'insufficient_ai_tags' });
        continue;
      }
      if (model !== preferredModel) {
        saveAiVisionConfig({ model });
      }
      return {
        ...parsed,
        model,
        analyzedAt: new Date().toISOString()
      };
    }
    return null;
  };

  const firstAttempt = await tryModels(modelsToTry);
  if (firstAttempt) return firstAttempt;

  if (saw404) {
    const discovered = await discoverGeminiVisionModels(apiKey);
    const extraModels = discovered.filter((m) => !modelsToTry.includes(m));
    if (extraModels.length > 0) {
      const secondAttempt = await tryModels(extraModels);
      if (secondAttempt) return secondAttempt;
    }
  }

  throw rateLimitErr || lastErr || Object.assign(new Error('No se pudo analizar con Gemini'), { code: 'http_error' });
}

export class AiVisionQueue {
  constructor({ onItemAnalyzed, onStatusChange, onAuthError } = {}) {
    this.onItemAnalyzed = onItemAnalyzed;
    this.onStatusChange = onStatusChange;
    this.onAuthError = onAuthError;
    this.queue = [];
    this.queuedIds = new Set();
    this.running = false;
    this.userPaused = false;
    this.pausedReason = null;
    this.currentId = null;
    this.currentTitle = '';
    this.processed = 0;
    this.failed = 0;
    this.lastError = '';
    this._gen = 0;
  }

  getStatus() {
    return {
      running: this.running,
      userPaused: this.userPaused,
      pending: this.queue.length,
      processed: this.processed,
      failed: this.failed,
      currentId: this.currentId,
      currentTitle: this.currentTitle,
      pausedReason: this.pausedReason,
      lastError: this.lastError
    };
  }

  pause() {
    this.userPaused = true;
    this.pausedReason = 'user_paused';
    this.emitStatus();
  }

  resume() {
    this.userPaused = false;
    this.pausedReason = null;
    this.emitStatus();
    this.kick();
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
    this._gen++;
    this.queue = [];
    this.queuedIds.clear();
    this.running = false;
    this.pausedReason = null;
    this.currentId = null;
    this.currentTitle = '';
    this.processed = 0;
    this.failed = 0;
    this.lastError = '';
    this.emitStatus();
  }

  async kick() {
    if (this.running || this.userPaused) return;
    const cfg = getAiVisionConfig();
    if (!isAiVisionReady(cfg) || this.queue.length === 0) return;

    const runGen = this._gen;
    this.running = true;
    this.pausedReason = null;
    this.emitStatus();

    while (this.queue.length > 0) {
      if (this._gen !== runGen) return;
      if (this.userPaused) {
        this.pausedReason = 'user_paused';
        break;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        this.pausedReason = 'offline';
        break;
      }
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
          if (this._gen !== runGen) return;
          await this.onItemAnalyzed?.(item, aiRes);
          this.processed++;
          this.lastError = '';
          done = true;
        } catch (err) {
          if (this._gen !== runGen) return;
          this.lastError = err?.message || 'Error Visión IA';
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
          if (err?.code === 'rate_limited') {
            if (attempts < 2) {
              const backoff = Math.max(15000, Number(err.retryAfterMs) || 20000);
              this.pausedReason = 'rate_limit_wait';
              this.emitStatus();
              await new Promise((r) => setTimeout(r, backoff));
              this.pausedReason = null;
            } else {
              this.queue.unshift(item);
              this.queuedIds.add(item.id);
              this.pausedReason = 'quota_wait';
              this.running = false;
              this.currentId = null;
              this.currentTitle = '';
              this.emitStatus();
              return;
            }
          } else if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            this.queue.unshift(item);
            this.queuedIds.add(item.id);
            this.pausedReason = 'offline';
            this.running = false;
            this.currentId = null;
            this.currentTitle = '';
            this.emitStatus();
            return;
          } else {
            this.failed++;
            done = true;
          }
        }
      }

      if (this._gen !== runGen) return;
      this.currentId = null;
      this.currentTitle = '';
      this.emitStatus();

      if (this.queue.length > 0) {
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }

    if (this._gen !== runGen) return;
    this.running = false;
    this.currentId = null;
    this.currentTitle = '';
    this.emitStatus();
  }
}

export function isSvgPlaceholderThumbnail(urlOrItem) {
  const url = typeof urlOrItem === 'string'
    ? urlOrItem
    : (urlOrItem?.thumbnailUrl || urlOrItem?.mediaUrl || '');
  return String(url || '').trim().toLowerCase().startsWith('data:image/svg+xml');
}

function normalizeTagLabel(entry) {
  if (typeof entry === 'string') return entry.trim().toLowerCase();
  if (Array.isArray(entry)) return String(entry[0] || '').trim().toLowerCase();
  if (entry && typeof entry === 'object') {
    return String(entry.termino || entry.term || entry.label || entry.tag || '').trim().toLowerCase();
  }
  return '';
}

function getEffectiveTermCount(item) {
  const tagsLen = Array.isArray(item?.tags) ? item.tags.length : 0;
  return Math.max(tagsLen, Number(item?.atomicTagsCount || 0));
}

function isOpondFlaggedItem(item) {
  const opondVal = Number(item?.dimensions?.control ?? item?.dimensions?.opond ?? 0);
  const src = item?.sourceMetadata || {};
  const privacy = src.aiPrivacy || {};
  return opondVal > 0 ||
    Boolean(privacy.contiene_menor) ||
    Boolean(privacy.es_documento_sensible) ||
    Boolean(src.isExplicitOrGraphic) ||
    Boolean(src.safetyBlocked) ||
    Boolean(src.hasThirdPartyWatermark);
}

/**
 * Construye el resumen taxonómico atómico (CJT), cobertura de Gemini IA y auditoría 6D
 * sobre un conjunto de UF sin mutar los elementos originales.
 */
export function buildAtomicTaxonomySummary(items = [], { maxTags = 36, lowTagThreshold = 15 } = {}) {
  const list = Array.isArray(items) ? items : [];
  const totalItems = list.length;
  let aiAnalyzedCount = 0;
  let sumEffectiveTerms = 0;
  const lowCoverageIds = [];
  const opondAlertIds = [];
  const tagCounts = new Map();

  for (const item of list) {
    if (!item) continue;
    if (item?.sourceMetadata?.aiAnalyzedAt) {
      aiAnalyzedCount++;
    }
    const termCount = getEffectiveTermCount(item);
    sumEffectiveTerms += termCount;
    if (termCount < lowTagThreshold && item.id) {
      lowCoverageIds.push(item.id);
    }
    if (isOpondFlaggedItem(item) && item.id) {
      opondAlertIds.push(item.id);
    }
    const seenInItem = new Set();
    const rawTags = Array.isArray(item.tags) ? item.tags : [];
    for (const raw of rawTags) {
      const term = normalizeTagLabel(raw);
      if (!term || seenInItem.has(term)) continue;
      seenInItem.add(term);
      tagCounts.set(term, (tagCounts.get(term) || 0) + 1);
    }
  }

  const pendingAiCount = Math.max(0, totalItems - aiAnalyzedCount);
  const coveragePct = totalItems > 0 ? Math.round((aiAnalyzedCount / totalItems) * 100) : 0;
  const avgTagsPerItem = totalItems > 0 ? Number((sumEffectiveTerms / totalItems).toFixed(1)) : 0;

  const sortedTags = Array.from(tagCounts.entries())
    .map(([term, count]) => ({ term, count }))
    .sort((a, b) => (b.count - a.count) || a.term.localeCompare(b.term, 'es'));

  return {
    totalItems,
    aiAnalyzedCount,
    pendingAiCount,
    coveragePct,
    avgTagsPerItem,
    lowCoverageIds,
    opondAlertIds,
    uniqueTagCount: tagCounts.size,
    topTags: sortedTags.slice(0, Math.max(0, maxTags))
  };
}

/**
 * Filtra un listado de UF/AD para la pestaña Listado AD del Centro Joubi AI.
 */
export function filterAiHubAdItems(items = [], filterMode = 'all', { lowTagThreshold = 15 } = {}) {
  const list = Array.isArray(items) ? items : [];
  if (filterMode === 'ai') {
    return list.filter((it) => Boolean(it?.sourceMetadata?.aiAnalyzedAt));
  }
  if (filterMode === 'pending') {
    return list.filter((it) => !it?.sourceMetadata?.aiAnalyzedAt);
  }
  if (filterMode === 'low') {
    return list.filter((it) => getEffectiveTermCount(it) < lowTagThreshold);
  }
  if (filterMode === 'opond') {
    return list.filter((it) => isOpondFlaggedItem(it));
  }
  return list;
}
