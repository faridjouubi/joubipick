/**
 * JoubiPick · Nodo Índice Global UFI (Cloudflare Workers Free Tier + KV)
 * Costo inicial: $0/mes (100k lecturas/día, 1k escrituras/día en capa gratuita).
 *
 * Almacena EXCLUSIVAMENTE fichas JSON firmadas (ECDSA P-256) con `geoExact: null`
 * y miniaturas optimizadas (<= 50 KB). Nunca almacena fotografías originales HD.
 *
 * Despliegue rápido:
 *   1. Crear KV namespace `UFI_INDEX` en Cloudflare Dashboard.
 *   2. Enlazar `UFI_INDEX` a este Worker.
 *   3. Copiar la URL `https://<tu-worker>.workers.dev` en Módulo Comercial -> Nodo UFI.
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
  });
}

function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const PEOPLE_TERMS = new Set([
  'persona', 'personas', 'hombre', 'mujer', 'rostro', 'cara', 'retrato',
  'familia', 'pareja', 'selfie', 'nino', 'nina', 'bebe', 'infante', 'joven',
  'adolescente', 'amigo', 'amigos', 'grupo', 'multitud', 'trabajador',
  'estudiante', 'modelo', 'novia', 'novio', 'madre', 'padre', 'hijo', 'hija',
  'senor', 'senora', 'chico', 'chica', 'manifestacion',
  'nadador', 'nadadora', 'banista', 'banistas', 'turista', 'turistas',
  'adulto', 'adultos', 'gente', 'humano', 'humanos', 'obrero', 'obreros',
  'deportista', 'deportistas', 'invitado', 'invitados', 'companero', 'companeros'
]);

function normLoc(raw) {
  return String(raw || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function normCity(raw) {
  return normLoc(raw)
    .replace(/^(parroquia|municipio|ciudad de|distrito)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseValidCoordPair(lat, lng) {
  if (lat === null || lat === undefined || lat === '') return null;
  if (lng === null || lng === undefined || lng === '') return null;
  const a = Number(lat);
  const o = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(o)) return null;
  if (a < -90 || a > 90 || o < -180 || o > 180) return null;
  // Rechazar Null Island (0, 0) generado por Number(null) === 0
  if (Math.abs(a) < 0.001 && Math.abs(o) < 0.001) return null;
  return { lat: a, lng: o };
}

function roundEventMacroCoord(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

const VALID_EVENT_KINDS = new Set(['Evento', 'Concurso', 'Misión', 'Invitación', 'Investigación']);
const VALID_COLLECTION_KINDS = new Set(['CP', 'CC']);
const VALID_COLLECTION_STATUSES = new Set(['active', 'sold', 'expired', 'released_inactive', 'released_downgrade']);
const MAX_COLLECTION_THUMB_CHARS = 60000;
const COLLECTION_TTL_SECONDS = 60 * 60 * 24 * 180;
const SNAPSHOT_FICHAS_KEY = '__snapshot_fichas_v1__';
const SNAPSHOT_ATLAS_KEY = '__snapshot_atlas_v1__';
const MAX_SNAPSHOT_FICHAS = 500;
const MAX_SNAPSHOT_BYTES = 18000000;
const MAX_BATCH_FICHAS = 25;
const UTF8_ENCODER = new TextEncoder();

function trimFichasForSnapshot(items = []) {
  const byIdu = new Map();
  for (const it of items) {
    if (!it || typeof it !== 'object' || !it.idu) continue;
    const prev = byIdu.get(it.idu);
    if (!prev || String(it.issuedAt || '').localeCompare(String(prev.issuedAt || '')) >= 0) {
      byIdu.set(it.idu, it);
    }
  }
  const sorted = Array.from(byIdu.values())
    .sort((a, b) => String(b.issuedAt || '').localeCompare(String(a.issuedAt || '')))
    .slice(0, MAX_SNAPSHOT_FICHAS);
  while (sorted.length > 0 && UTF8_ENCODER.encode(JSON.stringify(sorted)).length > MAX_SNAPSHOT_BYTES) {
    sorted.pop();
  }
  return sorted;
}

function buildFichaMetadata(ficha, check, request) {
  const issuedAt = ficha.issuedAt || new Date().toISOString();
  const photoCity = normCity(ficha.geografia?.macro?.ciudad || '');
  const photoCoords = parseValidCoordPair(ficha.geografia?.macro?.lat, ficha.geografia?.macro?.lng);
  const photoLat = photoCoords ? roundMacroCoord(photoCoords.lat) : null;
  const photoLng = photoCoords ? roundMacroCoord(photoCoords.lng) : null;

  const galleryCity = normCity(ficha.geografia?.galleryMacro?.ciudad || request.cf?.city || '');
  const galleryCoords =
    parseValidCoordPair(ficha.geografia?.galleryMacro?.lat, ficha.geografia?.galleryMacro?.lng) ||
    parseValidCoordPair(request.cf?.latitude, request.cf?.longitude);
  const galleryLat = galleryCoords ? roundMacroCoord(galleryCoords.lat) : null;
  const galleryLng = galleryCoords ? roundMacroCoord(galleryCoords.lng) : null;

  const originCity = photoCity || galleryCity;
  const originLat = photoLat ?? galleryLat;
  const originLng = photoLng ?? galleryLng;

  return {
    metaVersion: 4,
    nodeId: ficha.nodeId,
    issuedAt,
    containsPeople: Boolean(check.hasPeople),
    visibilityScope: check.scope || 'global_out_of_locality',
    photoCity,
    photoLat,
    photoLng,
    galleryCity,
    galleryLat,
    galleryLng,
    originCity,
    originLat,
    originLng
  };
}

async function loadFichasSnapshot(env) {
  const snap = await env.UFI_INDEX.get(SNAPSHOT_FICHAS_KEY, { type: 'json' });
  if (snap && Array.isArray(snap.items) && typeof snap.version === 'string' && snap.version) {
    return snap;
  }

  const allKeys = [];
  let cursor;
  do {
    const page = await env.UFI_INDEX.list({ prefix: 'ficha:', limit: 1000, cursor });
    if (Array.isArray(page.keys)) allKeys.push(...page.keys);
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor && allKeys.length < 5000);

  allKeys.sort((a, b) => String(b.metadata?.issuedAt || '').localeCompare(String(a.metadata?.issuedAt || '')));
  const rawItems = (await Promise.all(allKeys.slice(0, MAX_SNAPSHOT_FICHAS).map((k) => env.UFI_INDEX.get(k.name, { type: 'json' })))).filter(Boolean);
  const eligible = rawItems.filter((it) => checkFichaEligibility(it).ok);
  const items = trimFichasForSnapshot(eligible);
  const nextSnap = {
    version: `f-${Date.now().toString(36)}-${items.length}`,
    updatedAt: new Date().toISOString(),
    totalGlobalAd: allKeys.length,
    items
  };
  await env.UFI_INDEX.put(SNAPSHOT_FICHAS_KEY, JSON.stringify(nextSnap));
  return nextSnap;
}

async function loadAtlasSnapshot(env) {
  const snap = await env.UFI_INDEX.get(SNAPSHOT_ATLAS_KEY, { type: 'json' });
  if (snap && Array.isArray(snap.events) && Array.isArray(snap.collections) && typeof snap.version === 'string' && snap.version) {
    return snap;
  }

  const eventKeys = [];
  let evCursor;
  do {
    const page = await env.UFI_INDEX.list({ prefix: 'event:', limit: 500, cursor: evCursor });
    if (Array.isArray(page.keys)) eventKeys.push(...page.keys);
    evCursor = page.list_complete ? undefined : page.cursor;
  } while (evCursor && eventKeys.length < 500);
  eventKeys.sort((a, b) => String(b.metadata?.createdAt || '').localeCompare(String(a.metadata?.createdAt || '')));

  const colKeys = [];
  let colCursor;
  do {
    const page = await env.UFI_INDEX.list({ prefix: 'col:', limit: 200, cursor: colCursor });
    if (Array.isArray(page.keys)) colKeys.push(...page.keys);
    colCursor = page.list_complete ? undefined : page.cursor;
  } while (colCursor && colKeys.length < 200);

  const [rawEvents, rawCols] = await Promise.all([
    Promise.all(eventKeys.slice(0, 200).map((k) => env.UFI_INDEX.get(k.name, { type: 'json' }))),
    Promise.all(colKeys.slice(0, 200).map((k) => env.UFI_INDEX.get(k.name, { type: 'json' })))
  ]);

  const events = rawEvents
    .filter((ev) => ev && !ev.paused && ev.status !== 'closed')
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, 200);
  const collections = rawCols
    .filter((c) => c && c.id && VALID_COLLECTION_KINDS.has(c.kind))
    .sort((a, b) => getColTimestampMs(b) - getColTimestampMs(a))
    .slice(0, 200);

  const nextSnap = {
    version: `a-${Date.now().toString(36)}-${events.length}-${collections.length}`,
    updatedAt: new Date().toISOString(),
    events,
    collections
  };
  await env.UFI_INDEX.put(SNAPSHOT_ATLAS_KEY, JSON.stringify(nextSnap));
  return nextSnap;
}

function parseViewerFromRequest(request) {
  const viewerCoords = parseValidCoordPair(request.cf?.latitude, request.cf?.longitude);
  return {
    city: normCity(request.cf?.city || ''),
    lat: viewerCoords?.lat ?? null,
    lng: viewerCoords?.lng ?? null
  };
}

function filterFeedForViewer(fichasSnap, { viewerNodeId = '', viewer, radiusKm = 50, limit = 250 }) {
  const sourceItems = Array.isArray(fichasSnap?.items) ? fichasSnap.items : [];
  let filteredLocalPeopleCount = 0;
  const items = [];

  for (let i = 0; i < sourceItems.length; i++) {
    const it = sourceItems[i];
    const elig = checkFichaEligibility(it);
    if (!elig.ok) continue;
    if (
      elig.hasPeople &&
      elig.scope !== 'local_commercial_promo' &&
      (!viewerNodeId || it.nodeId !== viewerNodeId)
    ) {
      const origin = {
        photoCity: it.geografia?.macro?.ciudad || '',
        photoLat: it.geografia?.macro?.lat,
        photoLng: it.geografia?.macro?.lng,
        galleryCity: it.geografia?.galleryMacro?.ciudad || '',
        galleryLat: it.geografia?.galleryMacro?.lat,
        galleryLng: it.geografia?.galleryMacro?.lng
      };
      if (isWithinLocalShield(origin, viewer, radiusKm)) {
        filteredLocalPeopleCount++;
        continue;
      }
    }
    items.push(it);
    if (items.length >= limit) break;
  }

  const uniqueNodes = new Set(items.map((x) => x.nodeId).filter(Boolean)).size;
  return {
    items,
    filteredLocalPeopleCount,
    totalGlobalAd: Math.max(Number(fichasSnap?.totalGlobalAd || 0), sourceItems.length),
    uniqueNodes
  };
}

function getColTimestampMs(col) {
  const raw = col?.updatedAtIso || col?.soldAtIso || col?.expiredAtIso || col?.releasedAt || col?.createdAtIso || '';
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function sanitizeCollectionThumb(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  if (s.startsWith('data:image/')) return s.length <= MAX_COLLECTION_THUMB_CHARS ? s : '';
  if (/^https?:\/\//i.test(s) && s.length <= 1024) return s;
  return '';
}

function roundMacroCoord(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const p1 = parseValidCoordPair(lat1, lng1);
  const p2 = parseValidCoordPair(lat2, lng2);
  if (!p1 || !p2) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(p2.lat - p1.lat);
  const dLng = toRad(p2.lng - p1.lng);
  const sLat = Math.sin(dLat / 2);
  const sLng = Math.sin(dLng / 2);
  const h = sLat * sLat + Math.cos(toRad(p1.lat)) * Math.cos(toRad(p2.lat)) * sLng * sLng;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

function fichaContainsPeople(ficha) {
  const src = ficha?.sourceMetadata || {};
  if (src.containsPeople === true || src.containsMinor === true) return true;
  if (Array.isArray(ficha?.tags)) {
    for (const t of ficha.tags) {
      const term = normLoc(typeof t === 'string' ? t : t?.termino);
      if (PEOPLE_TERMS.has(term)) return true;
    }
  }
  const soc = ficha?.atomicTagsByDimension?.social;
  if (Array.isArray(soc)) {
    for (const s of soc) {
      if (PEOPLE_TERMS.has(normLoc(s))) return true;
    }
  }
  return false;
}

function checkFichaEligibility(ficha) {
  const src = ficha?.sourceMetadata || {};
  const opond = Number(ficha?.dimensions?.control ?? ficha?.dimensions?.opond ?? ficha?.dimensions?.otra ?? 0);
  const omega = Number(ficha?.omega ?? 0);
  if (src.isSensitiveDocument === true || opond > 0.5) {
    return { ok: false, status: 403, reason: 'blocked_sensitive_or_opond' };
  }
  if (src.containsMinor === true) {
    return { ok: false, status: 403, reason: 'blocked_minor_protection' };
  }
  if (omega <= 0 || ficha?.available === false) {
    return { ok: false, status: 403, reason: 'blocked_not_commercializable' };
  }
  const hasPeople = fichaContainsPeople(ficha);
  const scope = ficha?.diffusionSettings?.visibilityScope || 'global_out_of_locality';
  if (hasPeople && scope === 'private_people_only') {
    return { ok: false, status: 403, reason: 'private_people_preference' };
  }
  return { ok: true, hasPeople, scope };
}

function isWithinLocalShield(origin, viewer, radiusKm) {
  const r = Math.max(0, Number(radiusKm) || 0);
  if (r <= 0) return false;
  const vCity = normCity(viewer?.city || '');
  const candidateOrigins = [
    { city: origin?.photoCity, lat: origin?.photoLat, lng: origin?.photoLng },
    { city: origin?.galleryCity, lat: origin?.galleryLat, lng: origin?.galleryLng },
    { city: origin?.originCity || origin?.city, lat: origin?.originLat ?? origin?.lat, lng: origin?.originLng ?? origin?.lng }
  ];
  for (const cand of candidateOrigins) {
    const oCity = normCity(cand.city || '');
    if (oCity && vCity && oCity === vCity) return true;
    const dist = haversineKm(cand.lat, cand.lng, viewer?.lat, viewer?.lng);
    if (dist !== null && dist <= r) return true;
  }
  return false;
}

async function verifySignedFicha(ficha) {
  if (!ficha || typeof ficha !== 'object') return { ok: false, status: 400, reason: 'ficha_invalida' };
  if (!ficha.idu || !ficha.nodeId) return { ok: false, status: 400, reason: 'campos_faltantes' };
  if (ficha.geografia?.geoExact != null || ficha.reservedData?.geoExact != null) {
    return { ok: false, status: 400, reason: 'geoExact_no_aislado' };
  }
  if (typeof ficha.thumbnailUrl === 'string' && ficha.thumbnailUrl.length > 75000) {
    return { ok: false, status: 400, reason: 'miniatura_excede_50kb' };
  }
  const { fichaHash, signature, publicKeyJwk, ...payload } = ficha;
  if (!fichaHash || !signature || !publicKeyJwk) return { ok: false, status: 400, reason: 'firma_incompleta' };

  const canonical = canonicalStringify(payload);
  if ((await sha256Hex(canonical)) !== fichaHash) return { ok: false, status: 400, reason: 'hash_alterado' };

  try {
    const pubKey = await crypto.subtle.importKey(
      'jwk',
      publicKeyJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pubKey,
      base64ToBytes(signature),
      new TextEncoder().encode(canonical)
    );
    if (!valid) return { ok: false, status: 400, reason: 'firma_invalida' };
    return checkFichaEligibility(ficha);
  } catch {
    return { ok: false, status: 400, reason: 'error_verificacion' };
  }
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/api/ufi/health') {
      return jsonResponse({ success: true, service: 'joubipick-ufi-index', version: 'v7' });
    }

    if (request.method === 'GET' && url.pathname === '/api/ufi/translate') {
      const rawQ = String(url.searchParams.get('q') || '').trim().slice(0, 180);
      if (!rawQ) return jsonResponse({ success: false, error: 'missing_q' }, 400);
      const normKey = rawQ
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const cacheKey = `trans:${normKey}`;
      const cached = await env.UFI_INDEX.get(cacheKey, { type: 'json' });
      if (cached && Array.isArray(cached.es) && cached.es.length > 0) {
        return jsonResponse({ success: true, cached: true, es: cached.es, en: cached.en || [] });
      }

      const cleanTokens = (str) => Array.from(new Set(
        String(str || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 2 && w.length <= 28)
      )).slice(0, 16);

      let translatedText = '';
      if (env.AI && typeof env.AI.run === 'function') {
        try {
          const aiOut = await env.AI.run('@cf/meta/m2m100-1.2b', {
            text: rawQ,
            target_lang: 'spanish'
          });
          translatedText = String(aiOut?.translated_text || '').trim();
        } catch {}
      }
      if (!translatedText) {
        try {
          const mmRes = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(rawQ)}&langpair=autodetect|es`);
          if (mmRes.ok) {
            const mmJson = await mmRes.json();
            const txt = String(mmJson?.responseData?.translatedText || '').trim();
            if (txt && !/MYMEMORY WARNING/i.test(txt)) translatedText = txt;
          }
        } catch {}
      }

      const es = cleanTokens(translatedText);
      if (es.length === 0) return jsonResponse({ success: false, error: 'translation_unavailable' }, 502);
      await env.UFI_INDEX.put(cacheKey, JSON.stringify({ es, en: [] }), { expirationTtl: 60 * 60 * 24 * 30 });
      return jsonResponse({ success: true, cached: false, es, en: [] });
    }

    if (request.method === 'GET' && url.pathname === '/api/ufi/sync') {
      const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 250));
      const viewerNodeId = String(url.searchParams.get('viewerNodeId') || '').trim();
      const rawRadius = url.searchParams.get('radiusKm');
      const radiusKm = rawRadius !== null && rawRadius !== ''
        ? Math.min(500, Math.max(0, Number(rawRadius) || 0))
        : 50;
      const vf = String(url.searchParams.get('vf') || '');
      const va = String(url.searchParams.get('va') || '');
      const viewer = parseViewerFromRequest(request);

      const [fichasSnap, atlasSnap] = await Promise.all([
        loadFichasSnapshot(env),
        loadAtlasSnapshot(env)
      ]);

      const feedVersion = `${fichasSnap.version}|${viewerNodeId || 'anon'}|${viewer.city || ''}|${radiusKm}|${limit}`;
      const atlasVersion = atlasSnap.version;

      let feed;
      if (vf && vf === feedVersion) {
        feed = {
          unchanged: true,
          version: feedVersion,
          totalGlobalAd: Math.max(Number(fichasSnap.totalGlobalAd || 0), fichasSnap.items.length)
        };
      } else {
        const filtered = filterFeedForViewer(fichasSnap, { viewerNodeId, viewer, radiusKm, limit });
        feed = {
          unchanged: false,
          version: feedVersion,
          shieldSummary: {
            radiusKm,
            viewerCity: viewer.city || null
          },
          ...filtered
        };
      }

      let atlas;
      if (va && va === atlasVersion) {
        atlas = {
          unchanged: true,
          version: atlasVersion
        };
      } else {
        atlas = {
          unchanged: false,
          version: atlasVersion,
          totalEvents: atlasSnap.events.length,
          events: atlasSnap.events,
          totalCollections: atlasSnap.collections.length,
          collections: atlasSnap.collections
        };
      }

      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        versions: { feed: feedVersion, atlas: atlasVersion },
        feed,
        atlas
      });
    }

    if (request.method === 'GET' && url.pathname === '/api/ufi/feed') {
      const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 250));
      const viewerNodeId = String(url.searchParams.get('viewerNodeId') || '').trim();
      const rawRadius = url.searchParams.get('radiusKm');
      const radiusKm = rawRadius !== null && rawRadius !== ''
        ? Math.min(500, Math.max(0, Number(rawRadius) || 0))
        : 50;
      const viewer = parseViewerFromRequest(request);
      const fichasSnap = await loadFichasSnapshot(env);
      const filtered = filterFeedForViewer(fichasSnap, { viewerNodeId, viewer, radiusKm, limit });

      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        shieldSummary: {
          radiusKm,
          viewerCity: viewer.city || null
        },
        ...filtered
      });
    }

    if (request.method === 'GET' && url.pathname === '/api/ufi/events') {
      const atlasSnap = await loadAtlasSnapshot(env);
      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        totalEvents: atlasSnap.events.length,
        events: atlasSnap.events
      });
    }

    if (request.method === 'GET' && url.pathname === '/api/ufi/collections') {
      const atlasSnap = await loadAtlasSnapshot(env);
      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        totalCollections: atlasSnap.collections.length,
        collections: atlasSnap.collections
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/ufi/collections') {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') {
        return jsonResponse({ success: false, error: 'invalid_collection_payload' }, 400);
      }
      if (body.geoExact != null) {
        return jsonResponse({ success: false, error: 'PRIVACY_VIOLATION_GEO_EXACT' }, 422);
      }
      if (body.isSeedGuide === true) {
        return jsonResponse({ success: false, error: 'seed_guide_not_publishable' }, 400);
      }
      const rawId = String(body.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      const title = String(body.title || '').trim().slice(0, 120);
      const kind = String(body.kind || '').toUpperCase();
      const status = String(body.status || 'active').trim();
      if (rawId.length < 4 || title.length < 3 || !VALID_COLLECTION_KINDS.has(kind)) {
        return jsonResponse({ success: false, error: 'missing_required_fields' }, 400);
      }
      if (!VALID_COLLECTION_STATUSES.has(status)) {
        return jsonResponse({ success: false, error: 'invalid_collection_status' }, 400);
      }

      const kvKey = `col:${rawId}`;
      const existing = await env.UFI_INDEX.get(kvKey, { type: 'json' });
      const nowIso = new Date().toISOString();
      const incomingUpdatedIso = String(body.updatedAtIso || body.soldAtIso || body.expiredAtIso || body.releasedAt || body.createdAtIso || nowIso);

      if (existing) {
        if (existing.status === 'sold' && status === 'active') {
          return jsonResponse({
            success: true,
            nodeVersion: 'ufi-index-v7',
            preservedExisting: true,
            id: rawId,
            collection: existing
          });
        }
        const existingTs = getColTimestampMs(existing);
        const incomingTs = Date.parse(incomingUpdatedIso) || 0;
        const incomingRounds = Array.isArray(body.negotiation?.rounds) ? body.negotiation.rounds.length : 0;
        const existingRounds = Array.isArray(existing.negotiation?.rounds) ? existing.negotiation.rounds.length : 0;
        if (existingTs > 0 && incomingTs > 0 && (existingTs > incomingTs || (existingTs === incomingTs && existingRounds > incomingRounds))) {
          return jsonResponse({
            success: true,
            nodeVersion: 'ufi-index-v7',
            preservedExisting: true,
            id: rawId,
            collection: existing
          });
        }
      }

      const sponsorNodeId = String(body.sponsorNodeId || existing?.sponsorNodeId || '').trim().slice(0, 80);
      const existingThumbById = new Map();
      if (Array.isArray(existing?.itemSnapshots)) {
        for (const s of existing.itemSnapshots) {
          if (s?.id && s.thumbnailUrl) existingThumbById.set(s.id, sanitizeCollectionThumb(s.thumbnailUrl));
        }
      }

      const itemSnapshots = (Array.isArray(body.itemSnapshots) ? body.itemSnapshots : [])
        .slice(0, 16)
        .map((s, idx) => {
          const sid = String(s?.id || '').trim().slice(0, 80);
          const safeThumb = idx < 4
            ? (sanitizeCollectionThumb(s?.thumbnailUrl) || existingThumbById.get(sid) || '')
            : sanitizeCollectionThumb(s?.thumbnailUrl);
          return {
            id: sid,
            title: String(s?.title || sid).trim().slice(0, 100),
            ownerKey: String(s?.ownerKey || '').trim().slice(0, 80),
            vfUsd: Number.isFinite(Number(s?.vfUsd)) ? Math.max(0, Number(s.vfUsd)) : 0,
            singularity: Number.isFinite(Number(s?.singularity)) ? Math.max(0, Math.min(1, Number(s.singularity))) : 0.5,
            thumbnailUrl: safeThumb
          };
        })
        .filter((s) => s.id);

      const safeRounds = (Array.isArray(body.negotiation?.rounds) ? body.negotiation.rounds : [])
        .slice(-40)
        .map((r) => ({
          actor: String(r?.actor || '').trim().slice(0, 80),
          role: String(r?.role || '').trim().slice(0, 24),
          action: String(r?.action || '').trim().slice(0, 40),
          amountUsd: Number.isFinite(Number(r?.amountUsd)) ? Number(r.amountUsd) : 0,
          atIso: String(r?.atIso || nowIso).slice(0, 40)
        }));

      const rawPending = body.negotiation?.pendingOffer;
      const safePending = rawPending && Number.isFinite(Number(rawPending.amountUsd))
        ? {
            buyerName: String(rawPending.buyerName || 'Comprador UFI').trim().slice(0, 80),
            amountUsd: Number(rawPending.amountUsd),
            direction: rawPending.direction === 'up' ? 'up' : 'down',
            atIso: String(rawPending.atIso || nowIso).slice(0, 40)
          }
        : null;

      const sanitized = {
        id: rawId,
        kind,
        isOwnGalleryOnly: Boolean(body.isOwnGalleryOnly),
        hasThirdPartyItems: Boolean(body.hasThirdPartyItems),
        sponsorId: String(body.sponsorId || 'PP').trim().slice(0, 16),
        sponsorName: String(body.sponsorName || 'Operador PP').trim().slice(0, 80),
        sponsorOwnerKey: String(body.sponsorOwnerKey || 'self:local').trim().slice(0, 80),
        sponsorNodeId,
        title,
        description: String(body.description || '').trim().slice(0, 500),
        licenseType: String(body.licenseType || 'exclusiva').trim().slice(0, 40),
        iduIds: (Array.isArray(body.iduIds) ? body.iduIds : []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 32),
        itemSnapshots,
        authorKeys: (Array.isArray(body.authorKeys) ? body.authorKeys : []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 32),
        topKeywords: (Array.isArray(body.topKeywords) ? body.topKeywords : []).map((x) => normLoc(x)).filter(Boolean).slice(0, 12),
        durationDays: Math.max(1, Math.min(90, Math.round(Number(body.durationDays) || 15))),
        createdAtMs: Number(body.createdAtMs) || Date.now(),
        createdAtIso: String(body.createdAtIso || nowIso).slice(0, 40),
        updatedAtIso: incomingUpdatedIso.slice(0, 40),
        expiresAtMs: Number(body.expiresAtMs) || (Date.now() + 15 * 86400000),
        expiresAtIso: String(body.expiresAtIso || nowIso).slice(0, 40),
        soldAtIso: body.soldAtIso ? String(body.soldAtIso).slice(0, 40) : undefined,
        expiredAtIso: body.expiredAtIso ? String(body.expiredAtIso).slice(0, 40) : undefined,
        releasedAt: body.releasedAt ? String(body.releasedAt).slice(0, 40) : undefined,
        releaseReason: body.releaseReason ? String(body.releaseReason).slice(0, 40) : undefined,
        status,
        referenceTotalUsd: Number.isFinite(Number(body.referenceTotalUsd)) ? Number(body.referenceTotalUsd) : 0,
        currentPriceUsd: Number.isFinite(Number(body.currentPriceUsd)) ? Number(body.currentPriceUsd) : 0,
        avgSingularity: Number.isFinite(Number(body.avgSingularity)) ? Number(body.avgSingularity) : 0.5,
        floorPct: Number.isFinite(Number(body.floorPct)) ? Number(body.floorPct) : 0,
        protectedFloorUsd: Number.isFinite(Number(body.protectedFloorUsd)) ? Number(body.protectedFloorUsd) : 0,
        curatorFeePct: Number.isFinite(Number(body.curatorFeePct)) ? Number(body.curatorFeePct) : 0,
        promoteInBillboard: Boolean(body.promoteInBillboard),
        negotiation: {
          pendingOffer: safePending,
          rounds: safeRounds
        },
        settlement: body.settlement && typeof body.settlement === 'object' ? body.settlement : null,
        geoExact: null
      };

      await env.UFI_INDEX.put(kvKey, JSON.stringify(sanitized), {
        expirationTtl: COLLECTION_TTL_SECONDS,
        metadata: { kind, status, sponsorNodeId, updatedAtIso: sanitized.updatedAtIso }
      });

      const atlasSnap = await loadAtlasSnapshot(env);
      const nextCols = [
        sanitized,
        ...atlasSnap.collections.filter((c) => c && c.id !== rawId)
      ]
        .sort((a, b) => getColTimestampMs(b) - getColTimestampMs(a))
        .slice(0, 200);
      await env.UFI_INDEX.put(SNAPSHOT_ATLAS_KEY, JSON.stringify({
        version: `a-${Date.now().toString(36)}-${atlasSnap.events.length}-${nextCols.length}`,
        updatedAt: new Date().toISOString(),
        events: atlasSnap.events,
        collections: nextCols
      }));

      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        id: rawId,
        collection: sanitized
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/ufi/events') {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') {
        return jsonResponse({ success: false, error: 'invalid_event_payload' }, 400);
      }
      if (body.geoExact != null || body.macro?.geoExact != null) {
        return jsonResponse({ success: false, error: 'geoExact_no_aislado' }, 400);
      }
      const title = String(body.title || '').trim().slice(0, 120);
      const nodeId = String(body.nodeId || '').trim().slice(0, 64);
      const organizerRole = String(body.organizerRole || '').toUpperCase();
      if (title.length < 3 || !nodeId) {
        return jsonResponse({ success: false, error: 'missing_required_fields' }, 400);
      }
      if (organizerRole !== 'PE' && organizerRole !== 'PP') {
        return jsonResponse({ success: false, error: 'profile_pe_or_pp_required' }, 403);
      }
      const rawLat = body.macro?.lat ?? body.lat;
      const rawLng = body.macro?.lng ?? body.lng;
      const hasAnyCoord = !(rawLat === null || rawLat === undefined || rawLat === '') ||
        !(rawLng === null || rawLng === undefined || rawLng === '');
      let lat = null;
      let lng = null;
      if (hasAnyCoord) {
        const validCoords = parseValidCoordPair(rawLat, rawLng);
        if (!validCoords) {
          return jsonResponse({ success: false, error: 'invalid_macro_coords' }, 400);
        }
        lat = roundEventMacroCoord(validCoords.lat);
        lng = roundEventMacroCoord(validCoords.lng);
      }
      const rawKind = String(body.kind || 'Evento').trim();
      const kind = VALID_EVENT_KINDS.has(rawKind) ? rawKind : 'Evento';
      const ciudad = String(body.macro?.ciudad ?? body.ciudad ?? '').trim().slice(0, 64);
      const pais = String(body.macro?.pais ?? body.pais ?? '').trim().slice(0, 64);
      const tags = Array.from(new Set(
        (Array.isArray(body.tags) ? body.tags : String(body.keywords || '').split(/[,;\s]+/))
          .map((t) => normLoc(t))
          .filter((t) => t.length >= 2 && t.length <= 32)
      )).slice(0, 12);
      const id = String(body.id || `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`)
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 64);
      const createdAt = body.createdAt || new Date().toISOString();
      const record = {
        id,
        kind,
        title,
        description: String(body.description || 'Convocatoria instalada en el Atlas Fotográfico JoubiPick.').trim().slice(0, 400),
        reward: String(body.reward || 'Participación abierta en Atlas').trim().slice(0, 120),
        organizerRole,
        organizer: String(body.organizer || `Comunidad ${organizerRole}`).trim().slice(0, 80),
        nodeId,
        tags,
        keywords: tags.join(', '),
        status: 'active',
        paused: false,
        createdAt,
        macro: { ciudad, pais, lat, lng },
        geoExact: null
      };
      await env.UFI_INDEX.put(`event:${id}`, JSON.stringify(record), {
        expirationTtl: 60 * 60 * 24 * 180,
        metadata: { id, kind, organizerRole, nodeId, ciudad, lat, lng, createdAt, status: 'active' }
      });

      const atlasSnap = await loadAtlasSnapshot(env);
      const nextEvents = [
        record,
        ...atlasSnap.events.filter((ev) => ev && ev.id !== id && !ev.paused && ev.status !== 'closed')
      ]
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 200);
      await env.UFI_INDEX.put(SNAPSHOT_ATLAS_KEY, JSON.stringify({
        version: `a-${Date.now().toString(36)}-${nextEvents.length}-${atlasSnap.collections.length}`,
        updatedAt: new Date().toISOString(),
        events: nextEvents,
        collections: atlasSnap.collections
      }));

      return jsonResponse({ success: true, nodeVersion: 'ufi-index-v7', event: record }, 201);
    }

    if (request.method === 'POST' && url.pathname === '/api/ufi/fichas/batch') {
      const body = await request.json().catch(() => null);
      const incoming = Array.isArray(body?.fichas) ? body.fichas : null;
      if (!incoming || incoming.length === 0) {
        return jsonResponse({ success: false, error: 'empty_batch' }, 400);
      }
      if (incoming.length > MAX_BATCH_FICHAS) {
        return jsonResponse({ success: false, error: 'batch_exceeds_limit' }, 400);
      }

      const fichasSnap = await loadFichasSnapshot(env);
      const byIdu = new Map();
      for (const it of fichasSnap.items) {
        if (it?.idu) byIdu.set(it.idu, it);
      }

      const accepted = [];
      const rejected = [];
      let newGlobalCount = 0;

      for (const ficha of incoming) {
        const check = await verifySignedFicha(ficha);
        if (!check.ok) {
          rejected.push({ idu: ficha?.idu || null, error: check.reason, status: check.status || 400 });
          continue;
        }
        let existing = byIdu.get(ficha.idu) || null;
        if (!existing) {
          existing = await env.UFI_INDEX.get(`ficha:${ficha.idu}`, { type: 'json' });
        }
        if (existing && existing.nodeId !== ficha.nodeId) {
          rejected.push({ idu: ficha.idu, error: 'external_copy_conflict', status: 409 });
          continue;
        }
        await env.UFI_INDEX.put(`ficha:${ficha.idu}`, JSON.stringify(ficha), {
          metadata: buildFichaMetadata(ficha, check, request)
        });
        if (!existing) newGlobalCount++;
        byIdu.set(ficha.idu, ficha);
        accepted.push(ficha.idu);
      }

      let version = fichasSnap.version;
      if (accepted.length > 0) {
        const nextItems = trimFichasForSnapshot(Array.from(byIdu.values()));
        const nextTotal = Math.max(Number(fichasSnap.totalGlobalAd || 0) + newGlobalCount, nextItems.length);
        version = `f-${Date.now().toString(36)}-${nextItems.length}-${accepted.length}`;
        await env.UFI_INDEX.put(SNAPSHOT_FICHAS_KEY, JSON.stringify({
          version,
          updatedAt: new Date().toISOString(),
          totalGlobalAd: nextTotal,
          items: nextItems
        }));
      }

      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        accepted,
        rejected,
        version
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/ufi/fichas') {
      const ficha = await request.json().catch(() => null);
      const check = await verifySignedFicha(ficha);
      if (!check.ok) {
        return jsonResponse({ success: false, error: check.reason }, check.status || 400);
      }

      const existing = await env.UFI_INDEX.get(`ficha:${ficha.idu}`, { type: 'json' });
      if (existing && existing.nodeId !== ficha.nodeId) {
        return jsonResponse({ success: false, error: 'external_copy_conflict' }, 409);
      }

      await env.UFI_INDEX.put(`ficha:${ficha.idu}`, JSON.stringify(ficha), {
        metadata: buildFichaMetadata(ficha, check, request)
      });

      const fichasSnap = await loadFichasSnapshot(env);
      const byIdu = new Map();
      for (const it of fichasSnap.items) {
        if (it?.idu) byIdu.set(it.idu, it);
      }
      const wasInSnap = byIdu.has(ficha.idu);
      byIdu.set(ficha.idu, ficha);
      const nextItems = trimFichasForSnapshot(Array.from(byIdu.values()));
      const nextTotal = Math.max(
        Number(fichasSnap.totalGlobalAd || 0) + (!existing && !wasInSnap ? 1 : 0),
        nextItems.length
      );
      await env.UFI_INDEX.put(SNAPSHOT_FICHAS_KEY, JSON.stringify({
        version: `f-${Date.now().toString(36)}-${nextItems.length}`,
        updatedAt: new Date().toISOString(),
        totalGlobalAd: nextTotal,
        items: nextItems
      }));

      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        idu: ficha.idu
      }, 201);
    }

    // Nivel 2: Control centralizado de solicitudes de exportación/importación de data AD
    if (request.method === 'POST' && url.pathname === '/api/ufi/data-requests') {
      const body = await request.json().catch(() => null);
      const action = body?.action === 'import' ? 'import' : 'export';
      const profile = String(body?.profile || 'PE').toUpperCase();
      const actorId = String(body?.actorId || 'anon').slice(0, 64);
      const ufCount = Math.max(0, Number(body?.ufCount) || 0);
      if (profile === 'PI') {
        return jsonResponse({ success: false, decision: 'suspended', reason: 'Solo perfiles PE/PP' }, 403);
      }

      const now = Date.now();
      const DAY_MS = 24 * 60 * 60 * 1000;
      const HOUR_MS = 60 * 60 * 1000;
      const policy = (await env.UFI_INDEX.get('__data_policy__', { type: 'json' })) || {
        exportPolicy: 'authorized',
        importPolicy: 'authorized',
        autoBlockEnabled: true,
        userMax24hBeforeDefer: 2,
        userMax24hBeforeSuspend: 3,
        globalMaxPerHour: 20,
        maxUfPerHour: 500
      };
      const log = (await env.UFI_INDEX.get('__data_master_log__', { type: 'json' })) || [];
      const user24h = log.filter((e) => e.actorId === actorId && now - Number(e.ts || 0) <= DAY_MS);
      const global1h = log.filter((e) => now - Number(e.ts || 0) <= HOUR_MS).length;

      let decision = action === 'export' ? policy.exportPolicy : policy.importPolicy;
      let autoBlocked = false;
      let reason = `Política vigente del servidor (${decision})`;
      if (policy.autoBlockEnabled && decision !== 'suspended') {
        if (global1h >= (policy.globalMaxPerHour || 20) || user24h.length >= (policy.userMax24hBeforeSuspend || 3)) {
          decision = 'suspended';
          autoBlocked = true;
          reason = 'Bloqueo automático por alta frecuencia en el nodo UFI.';
        } else if (user24h.length >= (policy.userMax24hBeforeDefer || 2) && decision === 'authorized') {
          decision = 'deferred_24h';
          autoBlocked = true;
          reason = 'Escalado automático a Diferido (24 h) por frecuencia.';
        }
      }

      const requestId = `REQ-${now.toString(36).toUpperCase()}`;
      const unlockAt = decision === 'deferred_24h' ? now + DAY_MS : null;
      log.unshift({ id: requestId, action, profile, actorId, ufCount, decision, autoBlocked, reason, unlockAt, ts: now });
      await env.UFI_INDEX.put('__data_master_log__', JSON.stringify(log.slice(0, 1000)));
      return jsonResponse({ success: true, requestId, decision, unlockAt, autoBlocked, reason });
    }

    if (url.pathname === '/api/ufi/data-requests/master' || url.pathname === '/api/ufi/data-requests/policy') {
      const adminKey = request.headers.get('X-JoubiPick-Admin-Key') || '';
      if (!env.ADMIN_TOKEN || adminKey !== env.ADMIN_TOKEN) {
        return jsonResponse({ success: false, error: 'admin_auth_required' }, 401);
      }
      if (request.method === 'GET' && url.pathname === '/api/ufi/data-requests/master') {
        const log = (await env.UFI_INDEX.get('__data_master_log__', { type: 'json' })) || [];
        const policy = (await env.UFI_INDEX.get('__data_policy__', { type: 'json' })) || {};
        return jsonResponse({ success: true, totalRequests: log.length, policy, recentEntries: log.slice(0, 50) });
      }
      if (request.method === 'POST' && url.pathname === '/api/ufi/data-requests/policy') {
        const nextPolicy = await request.json().catch(() => null);
        if (!nextPolicy || typeof nextPolicy !== 'object') {
          return jsonResponse({ success: false, error: 'invalid_policy' }, 400);
        }
        await env.UFI_INDEX.put('__data_policy__', JSON.stringify({ ...nextPolicy, updatedAt: new Date().toISOString() }));
        return jsonResponse({ success: true });
      }
    }

    return jsonResponse({ success: false, error: 'not_found' }, 404);
  }
};
