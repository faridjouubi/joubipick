/**
 * Conector del Índice Global UFI (Capa Gratuita Federable) — JoubiPick Fase 3.
 * Transmite y consulta ÚNICAMENTE fichas JSON firmadas (ECDSA P-256) + miniatura
 * optimizada (<= 50 KB WebP) con `geoExact: null`. Jamás envía originales HD.
 */
import { verifyPortableFicha } from './signedFicha.js';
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
      if (existing && existing.isGlobalUfi && !existing.isUserUpload && hasEnrichedMeta) {
        const prevEnriched = Boolean(
          existing.technicalBreakdown &&
          (existing.sourceMetadata?.aiDescription || (Array.isArray(existing.sourceMetadata?.aiIndustries) && existing.sourceMetadata.aiIndustries.length > 0))
        );
        if (!prevEnriched || Number(g.metaVersion || 0) > Number(existing.metaVersion || 0)) {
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
      lat: eventPayload?.macro?.lat ?? eventPayload?.lat,
      lng: eventPayload?.macro?.lng ?? eventPayload?.lng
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
