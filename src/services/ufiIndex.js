/**
 * Conector del Índice Global UFI (Capa Gratuita Federable) — JoubiPick Fase 3.
 * Transmite y consulta ÚNICAMENTE fichas JSON firmadas (ECDSA P-256) + miniatura
 * optimizada (<= 50 KB WebP) con `geoExact: null`. Jamás envía originales HD.
 */
import { verifyPortableFicha, signNodeActionPayload } from './signedFicha.js';
import { classifyDuplicateOrBurst } from './identity.js';
import { evaluateUfiPublicationEligibility } from '../domain/ufiPrivacyPolicy.js';
import { getPolicyParam } from '../domain/ownerGovernance.js';

const UFI_CFG_KEY = 'joubipick_ufi_node_config_v1';
const MAX_THUMB_DATAURL_CHARS = 75000;
export const DEFAULT_UFI_NODE_URL = 'https://joubipick-ufi-index.centro-integrado-pensamiento.workers.dev';

export function getUfiNodeConfig() {
  const envUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_UFI_INDEX_URL) || '';
  const defaults = {
    nodeUrl: String(envUrl || DEFAULT_UFI_NODE_URL).trim().replace(/\/+$/, ''),
    autoPublish: true,
    mirrorUrls: []
  };
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(UFI_CFG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const storedUrl = String(parsed?.nodeUrl ?? '').trim().replace(/\/+$/, '');
        return {
          ...defaults,
          ...parsed,
          nodeUrl: storedUrl || defaults.nodeUrl,
          autoPublish: parsed?.autoPublish !== undefined ? Boolean(parsed.autoPublish) : defaults.autoPublish,
          mirrorUrls: Array.isArray(parsed?.mirrorUrls) ? parsed.mirrorUrls : []
        };
      }
    }
  } catch {}
  return defaults;
}

export function saveUfiNodeConfig(cfg) {
  const current = getUfiNodeConfig();
  const next = {
    ...current,
    ...cfg,
    nodeUrl: String(cfg?.nodeUrl ?? current.nodeUrl).trim().replace(/\/+$/, ''),
    autoPublish: Boolean(cfg?.autoPublish ?? current.autoPublish),
    mirrorUrls: Array.isArray(cfg?.mirrorUrls) ? cfg.mirrorUrls : current.mirrorUrls
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(UFI_CFG_KEY, JSON.stringify(next));
    }
  } catch {}
  return next;
}

/**
 * Valida antes de enviar o ingerir una ficha UFI que respete privacidad y firma.
 */
export async function validateSignedFichaForUfi(signedFicha) {
  if (!signedFicha || typeof signedFicha !== 'object') {
    return { ok: false, reason: 'ficha_vacia' };
  }
  if (!signedFicha.idu || !signedFicha.nodeId) {
    return { ok: false, reason: 'campos_obligatorios_faltantes' };
  }
  if (signedFicha.geografia?.geoExact !== null && signedFicha.geografia?.geoExact !== undefined) {
    return { ok: false, reason: 'geoExact_no_aislado' };
  }
  if (signedFicha.reservedData?.geoExact !== null && signedFicha.reservedData?.geoExact !== undefined) {
    return { ok: false, reason: 'reservedData_geoExact_no_aislado' };
  }
  if (typeof signedFicha.thumbnailUrl === 'string' && signedFicha.thumbnailUrl.length > MAX_THUMB_DATAURL_CHARS) {
    return { ok: false, reason: 'miniatura_excede_tope_50kb' };
  }
  const sigCheck = await verifyPortableFicha(signedFicha);
  if (!sigCheck.valid) {
    return { ok: false, reason: sigCheck.reason || 'firma_invalida' };
  }
  const elig = evaluateUfiPublicationEligibility(signedFicha, {
    blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi'))
  });
  if (!elig.eligible) {
    return { ok: false, reason: elig.reason };
  }
  return { ok: true, reason: 'ok' };
}

/**
 * Publica una ficha JSON firmada en el nodo UFI configurado.
 */
export async function publishSignedFichaToUfi(signedFicha, nodeUrl = '') {
  const base = String(nodeUrl || getUfiNodeConfig().nodeUrl || '').trim().replace(/\/+$/, '');
  const check = await validateSignedFichaForUfi(signedFicha);
  if (!check.ok) {
    return { success: false, error: check.reason };
  }
  try {
    const res = await fetch(`${base}/api/ufi/fichas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(signedFicha)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { success: false, error: data.error || `http_${res.status}` };
    }
    return data;
  } catch (err) {
    return { success: false, error: err?.message || 'network_error' };
  }
}

/**
 * Publica fichas JSON firmadas en lotes secuenciales (máx. 10 por solicitud)
 * para escribir una sola vez el snapshot KV en el Worker v7 y evitar colisiones 1 write/s.
 * Si el nodo remoto no soporta /batch (404), degrada secuencialmente a POST /api/ufi/fichas.
 */
export async function publishSignedFichasBatchToUfi(signedFichas = [], nodeUrl = '') {
  const base = String(nodeUrl || getUfiNodeConfig().nodeUrl || '').trim().replace(/\/+$/, '');
  const validFichas = [];
  for (const ficha of signedFichas) {
    const check = await validateSignedFichaForUfi(ficha);
    if (check.ok) validFichas.push(ficha);
  }
  const acceptedIds = new Set();
  if (!base || validFichas.length === 0) {
    return { acceptedIds, publishedCount: 0 };
  }

  let batchSupported = true;
  for (let i = 0; i < validFichas.length; i += 10) {
    const chunk = validFichas.slice(i, i + 10);
    if (batchSupported) {
      try {
        const res = await fetch(`${base}/api/ufi/fichas/batch`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fichas: chunk })
        });
        if (res.status === 404) {
          batchSupported = false;
        } else {
          const data = await res.json().catch(() => ({}));
          if (res.ok && data?.success && Array.isArray(data.accepted)) {
            for (const idu of data.accepted) {
              if (idu) acceptedIds.add(idu);
            }
          }
          continue;
        }
      } catch {
        continue;
      }
    }

    for (const ficha of chunk) {
      const r = await publishSignedFichaToUfi(ficha, base);
      if (r?.success && ficha.idu) {
        acceptedIds.add(ficha.idu);
      }
    }
  }

  return { acceptedIds, publishedCount: acceptedIds.size };
}

/**
 * Sincronización unificada v7 (1 sola petición GET sin headers custom → 0 preflights CORS).
 * Envía versiones previas (vf / va) por query param para evitar reenviar y reverificar fichas sin cambios.
 */
export async function fetchGlobalUfiSync(
  nodeUrl = '',
  { limit = 250, viewerNodeId = '', radiusKm, vf = '', va = '' } = {}
) {
  const base = String(nodeUrl || getUfiNodeConfig().nodeUrl || '').trim().replace(/\/+$/, '');
  if (!base) {
    return {
      connected: false,
      feedUnchanged: false,
      atlasUnchanged: false,
      items: [],
      events: [],
      collections: [],
      billboards: [],
      uniqueNodes: 0,
      totalGlobalAd: 0
    };
  }
  const resolvedRadius = radiusKm !== undefined && radiusKm !== null
    ? Math.max(0, Number(radiusKm) || 0)
    : Number(getPolicyParam('peopleLocalShieldRadiusKm') ?? 50);

  const qs = new URLSearchParams({
    limit: String(limit),
    radiusKm: String(resolvedRadius)
  });
  if (viewerNodeId) qs.set('viewerNodeId', String(viewerNodeId));
  if (vf) qs.set('vf', String(vf));
  if (va) qs.set('va', String(va));

  try {
    const res = await fetch(`${base}/api/ufi/sync?${qs.toString()}`);
    if (res.status === 404) {
      const [feedRes, eventsRes, collectionsRes] = await Promise.all([
        fetchGlobalUfiFeed(base, { limit, viewerNodeId, radiusKm: resolvedRadius }),
        fetchGlobalUfiEvents(base),
        fetchGlobalUfiCollections(base)
      ]);
      return {
        connected: Boolean(feedRes.connected),
        nodeVersion: 'legacy-fallback',
        versions: { feed: '', atlas: '' },
        feedUnchanged: false,
        atlasUnchanged: false,
        items: feedRes.items || [],
        atlasPoints: Array.isArray(feedRes.atlasPoints) ? feedRes.atlasPoints : [],
        filteredLocalPeopleCount: Number(feedRes.filteredLocalPeopleCount || 0),
        uniqueNodes: Number(feedRes.uniqueNodes || 0),
        totalGlobalAd: Number(feedRes.totalGlobalAd || 0),
        eventsConnected: Boolean(eventsRes?.connected),
        events: eventsRes?.events || [],
        collectionsConnected: Boolean(collectionsRes?.connected),
        collections: collectionsRes?.collections || [],
        billboardsConnected: false,
        billboards: []
      };
    }
    if (!res.ok) {
      return {
        connected: false,
        feedUnchanged: false,
        atlasUnchanged: false,
        items: [],
        atlasPoints: [],
        events: [],
        collections: [],
        billboards: [],
        uniqueNodes: 0,
        totalGlobalAd: 0
      };
    }
    const data = await res.json().catch(() => null);
    if (!data?.success) {
      return {
        connected: false,
        feedUnchanged: false,
        atlasUnchanged: false,
        items: [],
        atlasPoints: [],
        events: [],
        collections: [],
        billboards: [],
        uniqueNodes: 0,
        totalGlobalAd: 0
      };
    }

    const feed = data.feed || {};
    const atlas = data.atlas || {};
    const feedUnchanged = Boolean(feed.unchanged);
    const atlasUnchanged = Boolean(atlas.unchanged);

    const verified = [];
    if (!feedUnchanged && Array.isArray(feed.items)) {
      for (const ficha of feed.items) {
        const check = await validateSignedFichaForUfi(ficha);
        if (check.ok) {
          verified.push({
            ...ficha,
            id: ficha.idu,
            iduId: ficha.idu,
            ownerId: ficha.nodeId,
            mediaUrl: ficha.mediaUrl || ficha.thumbnailUrl || null,
            isGlobalUfi: true,
            isUserUpload: false
          });
        }
      }
    }

    return {
      connected: true,
      nodeVersion: data.nodeVersion || 'ufi-index-v7',
      versions: {
        feed: String(data.versions?.feed || feed.version || ''),
        atlas: String(data.versions?.atlas || atlas.version || '')
      },
      feedUnchanged,
      atlasUnchanged,
      items: verified,
      atlasPoints: feedUnchanged ? null : (Array.isArray(feed.atlasPoints) ? feed.atlasPoints : []),
      filteredLocalPeopleCount: Number(feed.filteredLocalPeopleCount || 0),
      uniqueNodes: feedUnchanged
        ? 0
        : Number(feed.uniqueNodes || new Set(verified.map((x) => x.nodeId)).size),
      totalGlobalAd: Number(feed.totalGlobalAd || verified.length),
      eventsConnected: true,
      events: atlasUnchanged ? [] : (Array.isArray(atlas.events) ? atlas.events : []),
      collectionsConnected: true,
      collections: atlasUnchanged ? [] : (Array.isArray(atlas.collections) ? atlas.collections : []),
      billboardsConnected: true,
      billboards: atlasUnchanged ? [] : (Array.isArray(atlas.billboards) ? atlas.billboards : [])
    };
  } catch {
    return {
      connected: false,
      feedUnchanged: false,
      atlasUnchanged: false,
      items: [],
      atlasPoints: [],
      events: [],
      collections: [],
      billboards: [],
      uniqueNodes: 0,
      totalGlobalAd: 0
    };
  }
}

/**
 * Consulta el índice global UFI, verifica criptográficamente cada ficha recibida
 * y descarta cualquiera que haya sido alterada o viole `geoExact: null`.
 */
export async function fetchGlobalUfiFeed(nodeUrl = '', { limit = 250, viewerNodeId = '', radiusKm } = {}) {
  const base = String(nodeUrl || getUfiNodeConfig().nodeUrl || '').trim().replace(/\/+$/, '');
  const resolvedRadius = radiusKm !== undefined && radiusKm !== null
    ? Math.max(0, Number(radiusKm) || 0)
    : Number(getPolicyParam('peopleLocalShieldRadiusKm') ?? 50);
  try {
    const qs = new URLSearchParams({ limit: String(limit) });
    if (viewerNodeId) qs.set('viewerNodeId', String(viewerNodeId));
    qs.set('radiusKm', String(resolvedRadius));
    const res = await fetch(`${base}/api/ufi/feed?${qs.toString()}`);
    if (!res.ok) return { connected: false, items: [], uniqueNodes: 0, totalGlobalAd: 0 };
    const data = await res.json();
    if (!data?.success || !Array.isArray(data.items)) {
      return { connected: false, items: [], uniqueNodes: 0, totalGlobalAd: 0 };
    }
    const verified = [];
    for (const ficha of data.items) {
      const check = await validateSignedFichaForUfi(ficha);
      if (check.ok) {
        verified.push({
          ...ficha,
          id: ficha.idu,
          iduId: ficha.idu,
          ownerId: ficha.nodeId,
          mediaUrl: ficha.mediaUrl || ficha.thumbnailUrl || null,
          isGlobalUfi: true,
          isUserUpload: false
        });
      }
    }
    return {
      connected: true,
      items: verified,
      filteredLocalPeopleCount: Number(data.filteredLocalPeopleCount || 0),
      uniqueNodes: Number(data.uniqueNodes || new Set(verified.map((x) => x.nodeId)).size),
      totalGlobalAd: Number(data.totalGlobalAd || verified.length)
    };
  } catch {
    return { connected: false, items: [], uniqueNodes: 0, totalGlobalAd: 0 };
  }
}

/**
 * Fusiona UF locales con UF globales verificadas del índice UFI:
 * - Preserva siempre las UF locales del dispositivo.
 * - Añade UF de otros nodos evitando duplicados exactos y aplicando la regla de
 *   primer registro ante copias externas (`external_copy_conflict`).
 */
export function mergeLocalAndGlobalCatalog(localItems = [], globalItems = []) {
  const merged = [...localItems];
  const existingIndexById = new Map();
  merged.forEach((it, idx) => {
    if (it?.id) existingIndexById.set(it.id, idx);
  });
  const nodes = new Set();
  let addedFromGlobal = 0;
  let updatedFromGlobal = 0;
  let conflictSkipped = 0;

  for (const it of merged) {
    if (it?.nodeId || it?.ownerId) nodes.add(it.nodeId || it.ownerId);
  }

  for (const g of globalItems) {
    const gid = g?.id || g?.idu;
    if (!gid) continue;
    if (g.nodeId || g.ownerId) nodes.add(g.nodeId || g.ownerId);
    if (existingIndexById.has(gid)) {
      const idx = existingIndexById.get(gid);
      const existing = merged[idx];
      const hasEnrichedMeta = Boolean(
        g.technicalBreakdown ||
        g.sourceMetadata?.aiDescription ||
        (Array.isArray(g.sourceMetadata?.aiIndustries) && g.sourceMetadata.aiIndustries.length > 0)
      );
      const hasReferralGain = Boolean(g.referredByNodeId && !existing?.referredByNodeId);
      if (existing && existing.isGlobalUfi && !existing.isUserUpload && (hasEnrichedMeta || hasReferralGain)) {
        const prevEnriched = Boolean(
          existing.technicalBreakdown &&
          (existing.sourceMetadata?.aiDescription || (Array.isArray(existing.sourceMetadata?.aiIndustries) && existing.sourceMetadata.aiIndustries.length > 0))
        );
        if (hasReferralGain || !prevEnriched || Number(g.metaVersion || 0) > Number(existing.metaVersion || 0)) {
          merged[idx] = { ...g, id: gid, iduId: gid, isGlobalUfi: true, isUserUpload: false };
          updatedFromGlobal++;
        }
      }
      continue;
    }

    const dup = classifyDuplicateOrBurst(
      {
        fileHash: g.fileHash,
        perceptualHash: g.perceptualHash,
        ownerId: g.nodeId || g.ownerId || 'global-peer',
        capturedAt: g.issuedAt
      },
      merged
    );
    if (dup.kind === 'identical_copy' || dup.kind === 'external_copy_conflict') {
      conflictSkipped++;
      continue;
    }

    existingIndexById.set(gid, merged.length);
    merged.push({ ...g, id: gid, iduId: gid, isGlobalUfi: true });
    addedFromGlobal++;
  }

  return {
    merged,
    addedFromGlobal,
    updatedFromGlobal,
    conflictSkipped,
    globalNodesCount: nodes.size,
    globalTotalCount: merged.length
  };
}

/**
 * Consulta eventos, concursos, misiones e invitaciones globales activos del Atlas UFI.
 */
export async function fetchGlobalUfiEvents(nodeUrl = '') {
  const base = String(nodeUrl || getUfiNodeConfig().nodeUrl || '').trim().replace(/\/+$/, '');
  if (!base) return { connected: false, events: [] };
  try {
    const res = await fetch(`${base}/api/ufi/events`);
    if (!res.ok) return { connected: false, events: [] };
    const data = await res.json().catch(() => null);
    if (!data?.success || !Array.isArray(data.events)) {
      return { connected: false, events: [] };
    }
    return { connected: true, events: data.events };
  } catch {
    return { connected: false, events: [] };
  }
}

/**
 * Publica un evento, concurso o misión de perfil PE/PP en el índice global UFI (macro ~1.1 km, geoExact: null).
 */
export async function publishUfiEvent(eventPayload, nodeUrl = '') {
  const base = String(nodeUrl || getUfiNodeConfig().nodeUrl || '').trim().replace(/\/+$/, '');
  if (!base) return { success: false, error: 'ufi_node_unconfigured' };
  const role = String(eventPayload?.organizerRole || '').toUpperCase();
  if (role !== 'PE' && role !== 'PP') {
    return { success: false, error: 'profile_pe_or_pp_required' };
  }
  const body = {
    ...eventPayload,
    organizerRole: role,
    geoExact: null,
    macro: {
      ciudad: eventPayload?.macro?.ciudad || eventPayload?.ciudad || '',
      pais: eventPayload?.macro?.pais || eventPayload?.pais || '',
      lat: eventPayload?.macro?.lat ?? eventPayload?.lat ?? null,
      lng: eventPayload?.macro?.lng ?? eventPayload?.lng ?? null
    }
  };
  try {
    const res = await fetch(`${base}/api/ufi/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      return { success: false, error: data?.error || `http_${res.status}` };
    }
    return { success: true, event: data.event };
  } catch (err) {
    return { success: false, error: err?.message || 'network_error' };
  }
}

/**
 * Consulta colecciones comerciales CP/CC globales publicadas en el nodo UFI.
 */
export async function fetchGlobalUfiCollections(nodeUrl = '') {
  const base = String(nodeUrl || getUfiNodeConfig().nodeUrl || '').trim().replace(/\/+$/, '');
  if (!base) return { connected: false, collections: [] };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 10000) : null;
  try {
    const res = await fetch(`${base}/api/ufi/collections`, ctrl ? { signal: ctrl.signal } : undefined);
    if (!res.ok) return { connected: false, collections: [] };
    const data = await res.json().catch(() => null);
    if (!data?.success || !Array.isArray(data.collections)) {
      return { connected: false, collections: [] };
    }
    return {
      connected: true,
      collections: data.collections,
      totalCollections: Number(data.totalCollections ?? data.collections.length),
      nodeVersion: data.nodeVersion || ''
    };
  } catch {
    return { connected: false, collections: [] };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Publica o actualiza una colección comercial CP/CC en el nodo global UFI (sin geoExact).
 */
export async function publishUfiCollection(colPayload, nodeUrl = '') {
  if (!colPayload?.id || colPayload.isSeedGuide) {
    return { success: false, skipped: true };
  }
  const base = String(nodeUrl || getUfiNodeConfig().nodeUrl || '').trim().replace(/\/+$/, '');
  if (!base) return { success: false, error: 'ufi_node_unconfigured' };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 10000) : null;
  try {
    const body = {
      ...colPayload,
      geoExact: null
    };
    const res = await fetch(`${base}/api/ufi/collections`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      ...(ctrl ? { signal: ctrl.signal } : {})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      return { success: false, error: data?.error || `http_${res.status}` };
    }
    return {
      success: true,
      id: data.id || colPayload.id,
      collection: data.collection || colPayload,
      preservedExisting: Boolean(data.preservedExisting)
    };
  } catch (err) {
    return { success: false, error: err?.message || 'network_error' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Solicita el retiro firmado (ECDSA P-256 del nodo propietario) de una o varias fichas
 * del Índice Global UFI y actualiza el snapshot coalescido en una sola escritura KV.
 */
export async function withdrawSignedFichasFromUfi(iduIds = [], nodeUrl = '') {
  const base = String(nodeUrl || getUfiNodeConfig().nodeUrl || '').trim().replace(/\/+$/, '');
  const idus = Array.from(new Set(
    (Array.isArray(iduIds) ? iduIds : [iduIds])
      .map((x) => String(x || '').trim())
      .filter(Boolean)
  )).slice(0, 50);
  if (idus.length === 0 || !base) {
    return { success: false, skipped: true, removed: [], notFound: [], forbidden: [] };
  }
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
  try {
    const signed = await signNodeActionPayload({ action: 'withdraw_fichas', idus });
    const res = await fetch(`${base}/api/ufi/fichas/withdraw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(signed),
      ...(ctrl ? { signal: ctrl.signal } : {})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      return {
        success: false,
        error: data?.error || `http_${res.status}`,
        removed: [],
        notFound: [],
        forbidden: []
      };
    }
    return {
      success: true,
      removed: Array.isArray(data.removed) ? data.removed : [],
      notFound: Array.isArray(data.notFound) ? data.notFound : [],
      forbidden: Array.isArray(data.forbidden) ? data.forbidden : [],
      totalGlobalAd: Number(data.totalGlobalAd ?? 0)
    };
  } catch (err) {
    return {
      success: false,
      error: err?.message || 'network_error',
      removed: [],
      notFound: [],
      forbidden: []
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Publica o actualiza una campaña de valla global (`PATROCINADO` / `Promoción`)
 * firmada criptográficamente (ECDSA P-256) en el nodo índice UFI ($0 KV snapshot).
 */
export async function publishSignedBillboardToUfi(billboardFields = {}, nodeUrl = '') {
  const base = String(nodeUrl || getUfiNodeConfig().nodeUrl || '').trim().replace(/\/+$/, '');
  if (!base) return { success: false, error: 'ufi_node_unconfigured' };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
  try {
    const signed = await signNodeActionPayload({
      action: 'upsert_billboard',
      ...billboardFields,
      geoExact: null
    });
    const res = await fetch(`${base}/api/ufi/billboards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(signed),
      ...(ctrl ? { signal: ctrl.signal } : {})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      return { success: false, error: data?.error || `http_${res.status}` };
    }
    return { success: true, billboard: data.billboard || null };
  } catch (err) {
    return { success: false, error: err?.message || 'network_error' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Cambia el estado (`active`, `paused`, `pending_review`, `retired`) de una valla global
 * mediante solicitud firmada (ECDSA P-256) del nodo propietario.
 */
export async function updateSignedBillboardStatusInUfi({ id, status } = {}, nodeUrl = '') {
  const base = String(nodeUrl || getUfiNodeConfig().nodeUrl || '').trim().replace(/\/+$/, '');
  const cleanId = String(id || '').trim();
  if (!base || !cleanId || !status) return { success: false, error: 'missing_params' };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
  try {
    const signed = await signNodeActionPayload({
      action: 'set_billboard_status',
      id: cleanId,
      status: String(status).trim().toLowerCase()
    });
    const res = await fetch(`${base}/api/ufi/billboards`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(signed),
      ...(ctrl ? { signal: ctrl.signal } : {})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      return { success: false, error: data?.error || `http_${res.status}` };
    }
    return { success: true, billboard: data.billboard || null };
  } catch (err) {
    return { success: false, error: err?.message || 'network_error' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Consulta el historial de cortes diarios CIP (`SNAPSHOT_N`) protegido por firma OWNER/ADMIN.
 */
export async function fetchCipAnalyticsHistoryFromUfi(signedAuth, nodeUrl = '') {
  const base = String(nodeUrl || getUfiNodeConfig().nodeUrl || '').trim().replace(/\/+$/, '');
  if (!base || !signedAuth?.envelope || !signedAuth?.signature) {
    return { success: false, error: 'owner_auth_or_node_missing' };
  }
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 15000) : null;
  try {
    const res = await fetch(`${base}/api/analytics/cip/history`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ envelope: signedAuth.envelope, signature: signedAuth.signature }),
      ...(ctrl ? { signal: ctrl.signal } : {})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      return { success: false, error: data?.error || `http_${res.status}` };
    }
    return {
      success: true,
      snapshots: Array.isArray(data.snapshots) ? data.snapshots : [],
      latest: data.latest || null,
      liveEstimate: data.liveEstimate || null
    };
  } catch (err) {
    return { success: false, error: err?.message || 'network_error' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Sella o refresca el corte diario CIP del día actual en KV (`__analytics_daily_v1__`).
 */
export async function captureCipAnalyticsSnapshotOnUfi(signedAuth, nodeUrl = '') {
  const base = String(nodeUrl || getUfiNodeConfig().nodeUrl || '').trim().replace(/\/+$/, '');
  if (!base || !signedAuth?.envelope || !signedAuth?.signature) {
    return { success: false, error: 'owner_auth_or_node_missing' };
  }
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 15000) : null;
  try {
    const res = await fetch(`${base}/api/analytics/cip/snapshot`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ envelope: signedAuth.envelope, signature: signedAuth.signature }),
      ...(ctrl ? { signal: ctrl.signal } : {})
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.success) {
      return { success: false, error: data?.error || `http_${res.status}` };
    }
    return {
      success: true,
      snapshot: data.snapshot || null,
      totalSnapshots: Number(data.totalSnapshots || 0)
    };
  } catch (err) {
    return { success: false, error: err?.message || 'network_error' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
