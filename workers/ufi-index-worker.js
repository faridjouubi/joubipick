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

    if (request.method === 'GET' && url.pathname === '/api/ufi/feed') {
      const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 250));
      const allKeys = [];
      let cursor;
      do {
        const page = await env.UFI_INDEX.list({ prefix: 'ficha:', limit: 1000, cursor });
        if (Array.isArray(page.keys)) allKeys.push(...page.keys);
        cursor = page.list_complete ? undefined : page.cursor;
      } while (cursor && allKeys.length < 5000);

      allKeys.sort((a, b) => String(b.metadata?.issuedAt || '').localeCompare(String(a.metadata?.issuedAt || '')));
      const slice = allKeys.slice(0, limit);
      const items = (await Promise.all(slice.map((k) => env.UFI_INDEX.get(k.name, { type: 'json' })))).filter(Boolean);
      const uniqueNodes = new Set(items.map((x) => x.nodeId).filter(Boolean)).size;
      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v2',
        totalGlobalAd: allKeys.length,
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

      const issuedAt = ficha.issuedAt || new Date().toISOString();
      await env.UFI_INDEX.put(`ficha:${ficha.idu}`, JSON.stringify(ficha), {
        metadata: { nodeId: ficha.nodeId, issuedAt }
      });
      return jsonResponse({
        success: true,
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
