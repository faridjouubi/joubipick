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

async function verifySignedFicha(ficha) {
  if (!ficha || typeof ficha !== 'object') return { ok: false, reason: 'ficha_invalida' };
  if (!ficha.idu || !ficha.nodeId) return { ok: false, reason: 'campos_faltantes' };
  if (ficha.geografia?.geoExact != null || ficha.reservedData?.geoExact != null) {
    return { ok: false, reason: 'geoExact_no_aislado' };
  }
  if (typeof ficha.thumbnailUrl === 'string' && ficha.thumbnailUrl.length > 75000) {
    return { ok: false, reason: 'miniatura_excede_50kb' };
  }
  const { fichaHash, signature, publicKeyJwk, ...payload } = ficha;
  if (!fichaHash || !signature || !publicKeyJwk) return { ok: false, reason: 'firma_incompleta' };

  const canonical = canonicalStringify(payload);
  if ((await sha256Hex(canonical)) !== fichaHash) return { ok: false, reason: 'hash_alterado' };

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
    return valid ? { ok: true } : { ok: false, reason: 'firma_invalida' };
  } catch {
    return { ok: false, reason: 'error_verificacion' };
  }
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/api/ufi/health') {
      return jsonResponse({ success: true, service: 'joubipick-ufi-index', version: 'v1' });
    }

    if (request.method === 'GET' && url.pathname === '/api/ufi/feed') {
      const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 250));
      const rawIndex = await env.UFI_INDEX.get('__manifest__', { type: 'json' });
      const manifest = Array.isArray(rawIndex) ? rawIndex : [];
      const slice = manifest.slice(0, limit);
      const items = (await Promise.all(slice.map((id) => env.UFI_INDEX.get(`ficha:${id}`, { type: 'json' })))).filter(Boolean);
      const uniqueNodes = new Set(items.map((x) => x.nodeId).filter(Boolean)).size;
      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v1',
        totalGlobalAd: manifest.length,
        uniqueNodes,
        items
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/ufi/fichas') {
      const ficha = await request.json().catch(() => null);
      const check = await verifySignedFicha(ficha);
      if (!check.ok) {
        return jsonResponse({ success: false, error: check.reason }, 400);
      }

      const existing = await env.UFI_INDEX.get(`ficha:${ficha.idu}`, { type: 'json' });
      if (existing && existing.nodeId !== ficha.nodeId) {
        return jsonResponse({ success: false, error: 'external_copy_conflict' }, 409);
      }

      await env.UFI_INDEX.put(`ficha:${ficha.idu}`, JSON.stringify(ficha));
      const rawIndex = await env.UFI_INDEX.get('__manifest__', { type: 'json' });
      const manifest = Array.isArray(rawIndex) ? rawIndex : [];
      if (!manifest.includes(ficha.idu)) {
        manifest.unshift(ficha.idu);
        await env.UFI_INDEX.put('__manifest__', JSON.stringify(manifest.slice(0, 5000)));
      }
      return jsonResponse({
        success: true,
        idu: ficha.idu,
        totalGlobalAd: manifest.length
      }, 201);
    }

    return jsonResponse({ success: false, error: 'not_found' }, 404);
  }
};
