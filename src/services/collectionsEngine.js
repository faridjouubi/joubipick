/**
 * Motor de Colecciones Comerciales CP y CC para perfil Profesional (PP).
 * - CP: todas las UF pertenecen a una sola galería (propia del PP o de un único autor externo).
 * - CC: UF provenientes de 2 o más galerías distintas.
 * - Solo admite UF 100% vírgenes (0 ventas de licencia previas) y libres de otra colección activa.
 * - Piso protegido gradiente según singularidad promedio S̄: 20% (baja) hasta 80% (alta) para terceros;
 *   sin piso protegido cuando todas las UF son propiedad de la galería del PP.
 * - Regateo compuesto +10% / -10% siempre aplicado al total previo inmediato.
 */

import { EVENTS_CONFIG_KEY } from './billboardEngine.js';
import { t } from '../i18n/index.js';

export const COLLECTIONS_STORAGE_KEY = 'joubipick_commercial_collections_v1';
export const COLLECTION_NOTIFS_KEY = 'joubipick_collection_notifications_v1';

export const COLLECTION_LICENSE_FACTORS = Object.freeze({
  recreativa: 0.005,
  compartida: 0.09,
  exclusiva: 1.0
});

export const COLLECTION_LICENSE_LABELS = Object.freeze({
  get recreativa() { return t('cols.licRec'); },
  get compartida() { return t('cols.licShared'); },
  get exclusiva() { return t('cols.licExcl'); }
});

export const MAX_THIRD_PARTY_COLLECTION_DAYS = 30;
export const MAX_OWN_COLLECTION_DAYS = 180;

const COMMISSION_BRACKETS = Object.freeze([
  { upToUsd: 5, rate: 0.15 },
  { upToUsd: 25, rate: 0.1 },
  { upToUsd: 100, rate: 0.07 },
  { upToUsd: 1000, rate: 0.05 },
  { upToUsd: null, rate: 0.03 }
]);

function clamp01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function round4(value) {
  return Math.round((Number(value) + Number.EPSILON) * 1e4) / 1e4;
}

function readJsonStorage(key, fallback) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function shortHash8(seedText) {
  let h1 = 0x811c9dc5;
  const s = String(seedText || '');
  for (let i = 0; i < s.length; i++) {
    h1 ^= s.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  const partA = (h1 >>> 0).toString(16).padStart(8, '0').slice(0, 5).toUpperCase();
  const partB = Math.floor((Math.random() * 0xfff) + 0x100).toString(16).toUpperCase().slice(0, 3);
  return `${partA}${partB}`.slice(0, 8);
}

/** Identifica de manera normalizada la galería/autor propietario de una UF. */
export function resolveItemOwnerKey(item) {
  if (item?.isUserUpload && !item?.ownerId) {
    return 'self:local';
  }
  const raw = item?.ownerId || item?.authorId || item?.sourceMetadata?.nodeId || item?.author || 'author:ufi';
  return String(raw).trim().toLowerCase() || 'author:ufi';
}

/** Obtiene la singularidad normalizada [0, 1] de una UF sin mutarla. */
export function resolveItemSingularity(item) {
  const direct = Number(item?.singularity);
  if (Number.isFinite(direct)) return clamp01(direct);
  const kc = Number(item?.clusterKc);
  if (Number.isFinite(kc) && kc >= 1) {
    return round4(clamp01(1 / (1 + (kc - 1) / 10)));
  }
  return 0.5;
}

/** Obtiene el VF (Valor Fotográfico base en USD/USDT) de referencia de una UF. */
export function resolveItemVfUsd(item) {
  const raw = Number(item?.vfUsd ?? item?.priceUSDT ?? item?.jpk ?? 5);
  return Number.isFinite(raw) && raw > 0 ? round2(raw) : 5;
}

/** Verifica que la UF sea 100% virgen (sin ninguna venta de licencia previa). */
export function isItemVirgin(item) {
  if (!item) return false;
  if (item.exclusiveSold) return false;
  if (item.hasPriorNonExclusiveSale) return false;
  if (item.hasAnyLicenseSale) return false;
  if (Number(item.salesCount || 0) > 0) return false;
  if (Array.isArray(item.licenseSales) && item.licenseSales.length > 0) return false;
  return true;
}

/**
 * Busca la colección activa que reserva actualmente a `itemId` (si existe).
 */
export function findActiveCollectionForItem(itemId, collections = null, nowMs = Date.now()) {
  const targetId = String(itemId || '').trim();
  if (!targetId) return null;
  const list = Array.isArray(collections) ? collections : loadCommercialCollections(nowMs);
  for (const col of list) {
    if (!col || col.status !== 'active') continue;
    if (Number(col.expiresAtMs || 0) > 0 && Number(col.expiresAtMs) <= nowMs) continue;
    if (Array.isArray(col.iduIds) && col.iduIds.includes(targetId)) {
      return col;
    }
  }
  return null;
}

/**
 * Construye un índice rápido itemId -> resumen de colección activa (CP/CC)
 * para mostrar sellos en el mosaico y en Listado AD.
 */
export function buildActiveCollectionIndex(collections = null, nowMs = Date.now()) {
  const map = new Map();
  const list = Array.isArray(collections) ? collections : loadCommercialCollections(nowMs);
  for (const col of list) {
    if (!col || col.status !== 'active') continue;
    if (Number(col.expiresAtMs || 0) > 0 && Number(col.expiresAtMs) <= nowMs) continue;
    const summary = {
      id: col.id,
      kind: col.kind,
      title: col.title || col.id,
      currentPriceUsd: Number(col.currentPriceUsd || col.referenceTotalUsd || 0),
      referenceTotalUsd: Number(col.referenceTotalUsd || 0),
      status: col.status
    };
    for (const iduId of (Array.isArray(col.iduIds) ? col.iduIds : [])) {
      if (iduId && !map.has(iduId)) {
        map.set(iduId, summary);
      }
    }
  }
  return map;
}

/**
 * Evalúa si una UF es elegible para formar parte de una nueva colección CP o CC.
 */
export function evaluateCollectionEligibility(item, activeCollections = [], nowMs = Date.now()) {
  if (!item || !item.id) {
    return { eligible: false, code: 'invalid', reason: t('cols.eligInvalid') };
  }
  if (!isItemVirgin(item)) {
    return {
      eligible: false,
      code: 'already_sold',
      reason: t('cols.eligSold')
    };
  }
  const activeCol = findActiveCollectionForItem(item.id, activeCollections, nowMs);
  if (activeCol) {
    return {
      eligible: false,
      code: 'in_collection',
      collectionId: activeCol.id,
      reason: t('cols.eligInCol', { id: activeCol.id })
    };
  }
  const dims = item.dimensions || item.publicData?.scores || {};
  const opondVal = Number(dims.control ?? dims.opond ?? 0);
  const privacy = item.sourceMetadata?.aiPrivacy || {};
  if (
    opondVal > 0.50 ||
    item.status === 'cuarentena_judicial' ||
    Boolean(privacy.contiene_menor) ||
    Boolean(privacy.es_documento_sensible)
  ) {
    return {
      eligible: false,
      code: 'opond_blocked',
      reason: t('cols.eligOpond')
    };
  }
  return { eligible: true, code: 'eligible', reason: '' };
}

/**
 * Reordena el pool para el modo constructor de colecciones:
 * coloca primero todas las UF elegibles (vírgenes y libres) manteniendo su orden relativo,
 * y expulsa al final (periferia extrema del mosaico espiral) todas las no elegibles.
 * Jamás muta el array ni los objetos originales.
 */
export function sortPoolForCollectionBuilder(items = [], activeCollections = [], nowMs = Date.now()) {
  if (!Array.isArray(items) || items.length <= 1) return Array.isArray(items) ? [...items] : [];
  const eligible = [];
  const ineligible = [];
  for (const item of items) {
    if (evaluateCollectionEligibility(item, activeCollections, nowMs).eligible) {
      eligible.push(item);
    } else {
      ineligible.push(item);
    }
  }
  return [...eligible, ...ineligible];
}

/**
 * Clasifica automáticamente si un conjunto es CP (1 sola galería) o CC (2+ galerías).
 */
export function classifyCollectionComposition(items = [], sponsorOwnerKey = 'self:local') {
  const normSponsor = String(sponsorOwnerKey || 'self:local').trim().toLowerCase();
  const ownerSet = new Set();
  for (const it of Array.isArray(items) ? items : []) {
    if (!it) continue;
    ownerSet.add(resolveItemOwnerKey(it));
  }
  const ownerKeys = Array.from(ownerSet);
  if (ownerKeys.length <= 1) {
    const onlyOwner = ownerKeys[0] || normSponsor;
    const isOwnGalleryOnly = onlyOwner === normSponsor;
    return {
      kind: 'CP',
      ownerKeys,
      isOwnGalleryOnly,
      hasThirdPartyItems: !isOwnGalleryOnly
    };
  }
  return {
    kind: 'CC',
    ownerKeys,
    isOwnGalleryOnly: false,
    hasThirdPartyItems: true
  };
}

/** Comisión dinámica marginal por tramos (alineada con server/economics.js). */
export function computeMarginalProtocolCommission(amountUsd) {
  const amount = Math.max(0, Number(amountUsd) || 0);
  if (amount === 0) return 0;
  let fee = 0;
  let lower = 0;
  for (const b of COMMISSION_BRACKETS) {
    const upper = b.upToUsd == null ? Infinity : Number(b.upToUsd);
    const span = Math.min(amount, upper) - lower;
    if (span > 0) fee += span * Number(b.rate);
    lower = upper;
    if (amount <= upper) break;
  }
  const bounded = Math.min(amount * 0.5, Math.max(0.01, fee));
  return round4(bounded);
}

/**
 * Calcula valor referencial, singularidad promedio, piso protegido gradiente (20%–80%)
 * y la función de liquidación proporcional por autor.
 */
export function computeCollectionEconomics(
  items = [],
  { licenseType = 'exclusiva', sponsorOwnerKey = 'self:local', curatorFeePct = 0 } = {}
) {
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  const factor = COLLECTION_LICENSE_FACTORS[licenseType] ?? COLLECTION_LICENSE_FACTORS.exclusiva;
  const composition = classifyCollectionComposition(list, sponsorOwnerKey);

  let sumVfRef = 0;
  let sumSingularity = 0;
  const ownerSums = new Map();
  const ownerCounts = new Map();

  for (const it of list) {
    const itemRef = resolveItemVfUsd(it) * factor;
    sumVfRef += itemRef;
    sumSingularity += resolveItemSingularity(it);
    const owner = resolveItemOwnerKey(it);
    ownerSums.set(owner, (ownerSums.get(owner) || 0) + itemRef);
    ownerCounts.set(owner, (ownerCounts.get(owner) || 0) + 1);
  }

  const count = list.length;
  const referenceTotalUsd = count > 0 ? Math.max(0.01, round2(sumVfRef)) : 0;
  const avgSingularity = count > 0 ? round4(clamp01(sumSingularity / count)) : 0;
  const floorPct = composition.hasThirdPartyItems ? round4(0.20 + 0.60 * avgSingularity) : 0;
  const protectedFloorUsd = composition.hasThirdPartyItems ? round2(referenceTotalUsd * floorPct) : 0;
  const effectiveCuratorPct = composition.hasThirdPartyItems
    ? Math.min(15, Math.max(0, Number(curatorFeePct) || 0))
    : 0;

  const computeSettlement = (finalPriceUsd) => {
    const grossUsd = round2(Math.max(0.01, Number(finalPriceUsd) || referenceTotalUsd));
    const protocolCommissionUsd = round2(computeMarginalProtocolCommission(grossUsd));
    const curatorFeeUsd = composition.hasThirdPartyItems
      ? round2(grossUsd * (effectiveCuratorPct / 100))
      : 0;
    const authorsNetUsd = round2(Math.max(0, grossUsd - protocolCommissionUsd - curatorFeeUsd));
    const totalShareBase = sumVfRef > 0 ? sumVfRef : 1;

    const authorPayouts = Array.from(ownerSums.entries()).map(([ownerKey, ownerSum]) => {
      const shareRatio = ownerSum / totalShareBase;
      return {
        ownerKey,
        itemCount: ownerCounts.get(ownerKey) || 0,
        sharePct: round2(shareRatio * 100),
        amountUsd: round2(authorsNetUsd * shareRatio)
      };
    });

    return {
      grossUsd,
      protocolCommissionUsd,
      curatorFeePct: effectiveCuratorPct,
      curatorFeeUsd,
      authorsNetUsd,
      authorPayouts
    };
  };

  return {
    ...composition,
    count,
    licenseType,
    licenseFactor: factor,
    referenceTotalUsd,
    avgSingularity,
    floorPct,
    protectedFloorUsd,
    curatorFeePct: effectiveCuratorPct,
    computeSettlement,
    previewSettlement: computeSettlement(referenceTotalUsd)
  };
}

/**
 * Aplica +10% ('up') o -10% ('down') siempre sobre el total previo inmediato,
 * respetando el piso protegido cuando existen UF de terceros.
 */
export function computeNextNegotiationAmount(currentAmountUsd, direction = 'down', { protectedFloorUsd = 0 } = {}) {
  const prev = round2(Math.max(0.01, Number(currentAmountUsd) || 0.01));
  const multiplier = direction === 'up' ? 1.1 : 0.9;
  const rawNext = round2(prev * multiplier);
  const floor = Math.max(0, Number(protectedFloorUsd) || 0);

  if (direction === 'down' && floor > 0 && rawNext < floor) {
    return {
      allowed: false,
      amountUsd: prev,
      attemptedUsd: rawNext,
      protectedFloorUsd: round2(floor),
      reason: t('cols.floorBlocked', { usd: round2(floor).toFixed(2) })
    };
  }

  return {
    allowed: true,
    amountUsd: Math.max(0.01, rawNext),
    attemptedUsd: rawNext,
    protectedFloorUsd: round2(floor),
    reason: ''
  };
}

function appendCollectionNotifications(entries = []) {
  if (!Array.isArray(entries) || entries.length === 0) return;
  const existing = readJsonStorage(COLLECTION_NOTIFS_KEY, []);
  const list = Array.isArray(existing) ? existing : [];
  const next = [...entries, ...list].slice(0, 60);
  writeJsonStorage(COLLECTION_NOTIFS_KEY, next);
}

/** Devuelve las notificaciones de colecciones CP/CC para todos los actores relacionados. */
export function getCollectionNotifications() {
  const raw = readJsonStorage(COLLECTION_NOTIFS_KEY, []);
  return Array.isArray(raw) ? raw : [];
}

/** Limpia las notificaciones de colecciones (uso en pruebas o mantenimiento). */
export function clearCollectionNotifications() {
  writeJsonStorage(COLLECTION_NOTIFS_KEY, []);
}

function buildActorListText(authorKeys = [], sponsorOwnerKey = 'self:local') {
  const thirdParties = authorKeys.filter((k) => k !== sponsorOwnerKey);
  if (thirdParties.length === 0) return t('cols.ownGalleryPp');
  return t('cols.thirdPartyAuthors', { count: thirdParties.length });
}

export function removeCollectionBillboardSlide(collectionId) {
  try {
    if (typeof localStorage === 'undefined' || !collectionId) return;
    const raw = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
    if (!Array.isArray(raw)) return;
    const targetId = String(collectionId);
    const vallaId = `valla_${targetId}`;
    const next = raw.filter((c) => c && c.collectionId !== targetId && c.id !== vallaId);
    if (next.length !== raw.length) {
      localStorage.setItem(EVENTS_CONFIG_KEY, JSON.stringify(next));
    }
  } catch {}
}

function registerCollectionBillboardSlide(collection, firstThumbUrl = '') {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
    const list = Array.isArray(raw) ? raw.filter((c) => c && c.collectionId !== collection.id) : [];
    const kindLabel = collection.kind === 'CC' ? t('cols.kindCcLabel') : t('cols.kindCpLabel');
    list.unshift({
      id: `valla_${collection.id}`,
      collectionId: collection.id,
      kind: 'Patrocinado',
      title: collection.title,
      reward: `${collection.iduIds.length} UF · $${Number(collection.currentPriceUsd).toFixed(2)} USD`,
      region: collection.kind === 'CC' ? t('cols.regionCc') : t('cols.regionCp'),
      keywords: (collection.topKeywords || []).join(', '),
      rules: t('cols.slideRules', { kind: kindLabel, sponsor: collection.sponsorName }),
      sponsorName: collection.sponsorName,
      imageUrl: firstThumbUrl || '',
      active: true
    });
    localStorage.setItem(EVENTS_CONFIG_KEY, JSON.stringify(list.slice(0, 30)));
  } catch {}
}

let _activeCountRaw = undefined;
let _activeCountVal = 0;
let _activeCountNextExpiryMs = Infinity;

function invalidateActiveCollectionsCountCache() {
  _activeCountRaw = undefined;
  _activeCountVal = 0;
  _activeCountNextExpiryMs = Infinity;
}

function saveAllCollections(list) {
  const safeList = Array.isArray(list) ? list : [];
  invalidateActiveCollectionsCountCache();
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(COLLECTIONS_STORAGE_KEY, JSON.stringify(safeList));
  } catch {
    try {
      // Si se alcanza el límite de 5 MB en localStorage por miniaturas inline, se conservan los metadatos y se enlazan miniaturas desde la bóveda activa.
      const compact = safeList.map((col) => ({
        ...col,
        itemSnapshots: (col?.itemSnapshots || []).map((s) => ({
          ...s,
          thumbnailUrl: String(s?.thumbnailUrl || '').startsWith('data:') ? '' : (s?.thumbnailUrl || '')
        }))
      }));
      localStorage.setItem(COLLECTIONS_STORAGE_KEY, JSON.stringify(compact));
    } catch {}
  }
}

/**
 * Devuelve el número de colecciones activas sin ejecutar JSON.parse cuando el
 * contenido serializado en localStorage no cambió y ninguna colección venció.
 */
export function getActiveCollectionsCount(nowMs = Date.now()) {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const raw = localStorage.getItem(COLLECTIONS_STORAGE_KEY);
    if (raw === _activeCountRaw && nowMs < _activeCountNextExpiryMs) {
      return _activeCountVal;
    }
    const list = loadCommercialCollections(nowMs);
    let count = 0;
    let nextExpiryMs = Infinity;
    for (const c of list) {
      if (c && c.status === 'active') {
        count++;
        const exp = Number(c.expiresAtMs || 0);
        if (exp > nowMs && exp < nextExpiryMs) nextExpiryMs = exp;
      }
    }
    _activeCountRaw = localStorage.getItem(COLLECTIONS_STORAGE_KEY);
    _activeCountVal = count;
    _activeCountNextExpiryMs = nextExpiryMs;
    return count;
  } catch {
    return 0;
  }
}

/** Carga todas las colecciones comerciales y caduca automáticamente las vencidas. */
export function loadCommercialCollections(nowMs = Date.now()) {
  const raw = readJsonStorage(COLLECTIONS_STORAGE_KEY, []);
  const list = Array.isArray(raw) ? raw : [];
  let changed = false;
  const expiredNotifs = [];

  for (const col of list) {
    if (col && col.status === 'active' && Number(col.expiresAtMs || 0) > 0 && Number(col.expiresAtMs) <= nowMs) {
      col.status = 'expired';
      col.expiredAtIso = new Date(nowMs).toISOString();
      col.updatedAtIso = col.expiredAtIso;
      removeCollectionBillboardSlide(col.id);
      changed = true;
      expiredNotifs.push({
        id: `col-exp-${col.id}-${nowMs}`,
        collectionId: col.id,
        targetRole: 'all_related',
        authorOwnerKeys: col.authorKeys || [],
        category: `Vencimiento · ${col.kind} (${col.id})`,
        title: `Plazo vencido: ${col.title}`,
        body: `Se liberaron las ${col.iduIds?.length || 0} UF de la colección al vencer el plazo fijado por el PP.`,
        accent: '#EA8600',
        icon: 'alert',
        createdAtIso: new Date(nowMs).toISOString()
      });
    }
  }

  if (changed) {
    saveAllCollections(list);
    appendCollectionNotifications(expiredNotifs);
  }
  return list;
}

/**
 * Crea y publica una colección CP o CC desde el gestor PP, reserva sus UF vírgenes
 * y emite notificaciones para el PP y los autores relacionados.
 */
export function createCommercialCollection(
  {
    title,
    description = '',
    items = [],
    sponsorId = 'PP',
    sponsorName = 'Operador PP',
    sponsorOwnerKey = 'self:local',
    sponsorNodeId = '',
    durationDays = 15,
    licenseType = 'exclusiva',
    initialPriceUsd = null,
    promoteInBillboard = false,
    curatorFeePct = 0
  } = {},
  nowMs = Date.now()
) {
  const cleanTitle = String(title || '').trim();
  if (cleanTitle.length < 3) {
    return { ok: false, error: 'Ingresa un título descriptivo (mínimo 3 caracteres).' };
  }
  const list = Array.isArray(items) ? items.filter(Boolean) : [];
  if (list.length < 2) {
    return { ok: false, error: 'Selecciona al menos 2 UF vírgenes para crear una colección.' };
  }

  const currentCollections = loadCommercialCollections(nowMs);
  for (const it of list) {
    const elig = evaluateCollectionEligibility(it, currentCollections, nowMs);
    if (!elig.eligible) {
      return { ok: false, error: `${it.title || it.id}: ${elig.reason}` };
    }
  }

  const econ = computeCollectionEconomics(list, { licenseType, sponsorOwnerKey, curatorFeePct });
  const maxDays = econ.hasThirdPartyItems ? MAX_THIRD_PARTY_COLLECTION_DAYS : MAX_OWN_COLLECTION_DAYS;
  const clampedDays = Math.max(1, Math.min(maxDays, Math.round(Number(durationDays) || 15)));
  const startPrice = initialPriceUsd != null && Number.isFinite(Number(initialPriceUsd))
    ? round2(Math.max(0.01, Number(initialPriceUsd)))
    : econ.referenceTotalUsd;

  if (econ.hasThirdPartyItems && startPrice < econ.protectedFloorUsd) {
    return {
      ok: false,
      error: `El precio inicial no puede ser inferior al piso protegido ($${econ.protectedFloorUsd.toFixed(2)} USD).`
    };
  }

  const sponsorSlug = String(sponsorName || sponsorId || 'PP')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6) || 'PP';
  const id = `${econ.kind}-${sponsorSlug}-${shortHash8(`${cleanTitle}:${nowMs}:${list.length}`)}`;

  const kwCounts = new Map();
  for (const it of list) {
    for (const raw of Array.isArray(it.tags) ? it.tags : []) {
      const t = (typeof raw === 'string' ? raw : raw?.termino || raw?.term || '').trim().toLowerCase();
      if (t) kwCounts.set(t, (kwCounts.get(t) || 0) + 1);
    }
  }
  const topKeywords = Array.from(kwCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([t]) => t);

  const collection = {
    id,
    kind: econ.kind,
    isOwnGalleryOnly: econ.isOwnGalleryOnly,
    hasThirdPartyItems: econ.hasThirdPartyItems,
    sponsorId,
    sponsorName,
    sponsorOwnerKey,
    sponsorNodeId: String(sponsorNodeId || '').trim(),
    title: cleanTitle,
    description: String(description || '').trim(),
    licenseType,
    iduIds: list.map((it) => it.id),
    itemSnapshots: list.map((it, idx) => {
      const thumb = it.thumbnailUrl || it.mediaUrl || '';
      const safeThumb = idx < 4 && (!String(thumb).startsWith('data:') || String(thumb).length <= 36000) ? thumb : '';
      return {
        id: it.id,
        title: it.title || it.id,
        ownerKey: resolveItemOwnerKey(it),
        vfUsd: resolveItemVfUsd(it),
        singularity: resolveItemSingularity(it),
        thumbnailUrl: safeThumb
      };
    }),
    authorKeys: econ.ownerKeys,
    topKeywords,
    durationDays: clampedDays,
    createdAtMs: nowMs,
    createdAtIso: new Date(nowMs).toISOString(),
    updatedAtIso: new Date(nowMs).toISOString(),
    expiresAtMs: nowMs + clampedDays * 86400000,
    expiresAtIso: new Date(nowMs + clampedDays * 86400000).toISOString(),
    status: 'active',
    referenceTotalUsd: econ.referenceTotalUsd,
    currentPriceUsd: startPrice,
    avgSingularity: econ.avgSingularity,
    floorPct: econ.floorPct,
    protectedFloorUsd: econ.protectedFloorUsd,
    curatorFeePct: econ.curatorFeePct,
    promoteInBillboard: Boolean(promoteInBillboard),
    negotiation: {
      pendingOffer: null,
      rounds: [
        {
          actor: sponsorName,
          role: 'PP',
          action: 'publicacion',
          amountUsd: startPrice,
          atIso: new Date(nowMs).toISOString()
        }
      ]
    },
    settlement: null
  };

  const nextList = [collection, ...currentCollections];
  saveAllCollections(nextList);

  if (collection.promoteInBillboard) {
    const firstThumb = collection.itemSnapshots.find((s) => s.thumbnailUrl)?.thumbnailUrl || '';
    registerCollectionBillboardSlide(collection, firstThumb);
  }

  const nowIso = new Date(nowMs).toISOString();
  const floorLabel = collection.hasThirdPartyItems
    ? `piso protegido ${Math.round(collection.floorPct * 100)}% ($${collection.protectedFloorUsd.toFixed(2)} USD)`
    : 'libre oferta sin piso (galería propia)';
  const notifEntries = [
    {
      id: `col-new-pp-${id}`,
      collectionId: id,
      targetRole: 'PP',
      authorOwnerKeys: collection.authorKeys,
      category: `${collection.kind} creada (${id})`,
      title: `Publicaste «${collection.title}» (${collection.iduIds.length} UF)`,
      body: `Valor ref. $${collection.referenceTotalUsd.toFixed(2)} USD · Plazo ${clampedDays} días · ${floorLabel}.`,
      accent: '#0B57D0',
      icon: 'layers',
      createdAtIso: nowIso
    }
  ];

  const thirdPartyOwners = collection.authorKeys.filter((k) => k !== sponsorOwnerKey);
  if (thirdPartyOwners.length > 0) {
    notifEntries.push({
      id: `col-new-authors-${id}`,
      collectionId: id,
      targetRole: 'AUTHORS',
      authorOwnerKeys: thirdPartyOwners,
      category: `Inclusión en ${collection.kind} · ${id}`,
      title: `UF incluidas en colección estratégica «${collection.title}»`,
      body: `Patrocinada por ${sponsorName} (${clampedDays} días, ${buildActorListText(collection.authorKeys, sponsorOwnerKey)}). Piso protegido por singularidad: ${Math.round(collection.floorPct * 100)}% ($${collection.protectedFloorUsd.toFixed(2)} USD).`,
      accent: '#007B83',
      icon: 'users',
      createdAtIso: nowIso
    });
  }

  appendCollectionNotifications(notifEntries);
  return { ok: true, collection };
}

/** Envía una oferta de compra sobre el conjunto usando -10% o +10% sobre el total previo inmediato. */
export function submitCollectionOffer(
  collectionId,
  { buyerName = 'Comprador UFI', direction = 'down', customAmountUsd = null } = {},
  nowMs = Date.now()
) {
  const list = loadCommercialCollections(nowMs);
  const idx = list.findIndex((c) => c?.id === collectionId);
  if (idx === -1) return { ok: false, error: 'Colección no encontrada.' };
  const col = list[idx];
  if (col.status !== 'active') {
    return { ok: false, error: `Esta colección ya no está activa (${col.status}).` };
  }

  const baseAmount = col.negotiation?.pendingOffer?.amountUsd || col.currentPriceUsd || col.referenceTotalUsd;
  let nextAmount = baseAmount;
  if (customAmountUsd != null && Number.isFinite(Number(customAmountUsd))) {
    nextAmount = round2(Math.max(0.01, Number(customAmountUsd)));
    if (col.hasThirdPartyItems && nextAmount < col.protectedFloorUsd) {
      return {
        ok: false,
        error: `Bloqueado por piso protegido ($${col.protectedFloorUsd.toFixed(2)} USD según singularidad).`
      };
    }
  } else {
    const step = computeNextNegotiationAmount(baseAmount, direction, {
      protectedFloorUsd: col.hasThirdPartyItems ? col.protectedFloorUsd : 0
    });
    if (!step.allowed) return { ok: false, error: step.reason };
    nextAmount = step.amountUsd;
  }

  const nowIso = new Date(nowMs).toISOString();
  col.updatedAtIso = nowIso;
  col.currentPriceUsd = nextAmount;
  col.negotiation = col.negotiation || { pendingOffer: null, rounds: [] };
  col.negotiation.pendingOffer = {
    buyerName: String(buyerName || 'Comprador UFI').trim(),
    amountUsd: nextAmount,
    direction,
    atIso: nowIso
  };
  col.negotiation.rounds.push({
    actor: col.negotiation.pendingOffer.buyerName,
    role: 'COMPRADOR',
    action: direction === 'up' ? 'oferta_+10%' : 'oferta_-10%',
    amountUsd: nextAmount,
    atIso: nowIso
  });

  list[idx] = col;
  saveAllCollections(list);

  appendCollectionNotifications([
    {
      id: `col-offer-${col.id}-${nowMs}`,
      collectionId: col.id,
      targetRole: 'all_related',
      authorOwnerKeys: col.authorKeys || [],
      category: `Oferta en ${col.kind} · ${col.id}`,
      title: `Nueva oferta de $${nextAmount.toFixed(2)} USD por «${col.title}»`,
      body: `${col.negotiation.pendingOffer.buyerName} ofertó sobre el total previo ($${Number(baseAmount).toFixed(2)}). El PP puede aceptar, rechazar o contraofertar ±10%.`,
      accent: '#EA8600',
      icon: 'market',
      createdAtIso: nowIso
    }
  ]);

  return { ok: true, collection: col, offeredUsd: nextAmount };
}

/** Respuesta del PP frente a una oferta: aceptar, rechazar, contraofertar +10%/-10% o restaurar referencia. */
export function respondToCollectionOffer(
  collectionId,
  { action = 'accept', sponsorName = 'Operador PP' } = {},
  nowMs = Date.now()
) {
  const list = loadCommercialCollections(nowMs);
  const idx = list.findIndex((c) => c?.id === collectionId);
  if (idx === -1) return { ok: false, error: 'Colección no encontrada.' };
  const col = list[idx];
  if (col.status !== 'active') {
    return { ok: false, error: `Esta colección ya no está activa (${col.status}).` };
  }

  const nowIso = new Date(nowMs).toISOString();
  col.negotiation = col.negotiation || { pendingOffer: null, rounds: [] };
  const activeOffer = col.negotiation.pendingOffer;

  if (action === 'accept') {
    const finalPrice = activeOffer?.amountUsd || col.currentPriceUsd;
    const buyer = activeOffer?.buyerName || 'Comprador UFI';
    return completeCollectionSale(collectionId, { buyerName: buyer, finalPriceUsd: finalPrice }, nowMs);
  }

  if (action === 'reject') {
    col.updatedAtIso = nowIso;
    col.negotiation.pendingOffer = null;
    col.negotiation.rounds.push({
      actor: sponsorName,
      role: 'PP',
      action: 'rechazo',
      amountUsd: col.currentPriceUsd,
      atIso: nowIso
    });
    list[idx] = col;
    saveAllCollections(list);
    appendCollectionNotifications([
      {
        id: `col-rej-${col.id}-${nowMs}`,
        collectionId: col.id,
        targetRole: 'all_related',
        authorOwnerKeys: col.authorKeys || [],
        category: `Respuesta PP · ${col.id}`,
        title: `Oferta rechazada en «${col.title}»`,
        body: `El patrocinante ${sponsorName} rechazó la oferta; el conjunto sigue vigente en $${col.currentPriceUsd.toFixed(2)} USD.`,
        accent: '#D93025',
        icon: 'alert',
        createdAtIso: nowIso
      }
    ]);
    return { ok: true, collection: col };
  }

  if (action === 'reset_ref') {
    col.updatedAtIso = nowIso;
    col.currentPriceUsd = col.referenceTotalUsd;
    col.negotiation.pendingOffer = null;
    col.negotiation.rounds.push({
      actor: sponsorName,
      role: 'PP',
      action: 'restaurar_ref',
      amountUsd: col.referenceTotalUsd,
      atIso: nowIso
    });
    list[idx] = col;
    saveAllCollections(list);
    return { ok: true, collection: col };
  }

  const dir = action === 'counter_up' ? 'up' : 'down';
  const prevAmount = activeOffer?.amountUsd || col.currentPriceUsd;
  const step = computeNextNegotiationAmount(prevAmount, dir, {
    protectedFloorUsd: col.hasThirdPartyItems ? col.protectedFloorUsd : 0
  });
  if (!step.allowed) return { ok: false, error: step.reason };

  col.updatedAtIso = nowIso;
  col.currentPriceUsd = step.amountUsd;
  col.negotiation.pendingOffer = null;
  col.negotiation.rounds.push({
    actor: sponsorName,
    role: 'PP',
    action: dir === 'up' ? 'contraoferta_+10%' : 'contraoferta_-10%',
    amountUsd: step.amountUsd,
    atIso: nowIso
  });
  list[idx] = col;
  saveAllCollections(list);

  appendCollectionNotifications([
    {
      id: `col-counter-${col.id}-${nowMs}`,
      collectionId: col.id,
      targetRole: 'all_related',
      authorOwnerKeys: col.authorKeys || [],
      category: `Contraoferta PP · ${col.id}`,
      title: `Contraoferta de $${step.amountUsd.toFixed(2)} USD en «${col.title}»`,
      body: `${sponsorName} ajustó ${dir === 'up' ? '+10%' : '-10%'} sobre el monto previo ($${Number(prevAmount).toFixed(2)} USD).`,
      accent: '#0B57D0',
      icon: 'market',
      createdAtIso: nowIso
    }
  ]);

  return { ok: true, collection: col };
}

/** Completa la venta de una colección CP/CC, calcula reparto y notifica a todos los participantes. */
export function completeCollectionSale(
  collectionId,
  { buyerName = 'Comprador UFI', finalPriceUsd = null } = {},
  nowMs = Date.now()
) {
  const list = loadCommercialCollections(nowMs);
  const idx = list.findIndex((c) => c?.id === collectionId);
  if (idx === -1) return { ok: false, error: 'Colección no encontrada.' };
  const col = list[idx];
  if (col.status !== 'active') {
    return { ok: false, error: `Esta colección ya no está activa (${col.status}).` };
  }

  const agreedPrice = round2(Math.max(0.01, Number(finalPriceUsd ?? col.currentPriceUsd ?? col.referenceTotalUsd)));
  if (col.hasThirdPartyItems && agreedPrice < col.protectedFloorUsd) {
    return {
      ok: false,
      error: `El cierre ($${agreedPrice.toFixed(2)}) viola el piso protegido ($${col.protectedFloorUsd.toFixed(2)} USD).`
    };
  }

  const fakeItemsForSettlement = (col.itemSnapshots || []).map((s) => ({
    id: s.id,
    ownerId: s.ownerKey,
    vfUsd: s.vfUsd,
    singularity: s.singularity
  }));
  const econ = computeCollectionEconomics(fakeItemsForSettlement, {
    licenseType: col.licenseType,
    sponsorOwnerKey: col.sponsorOwnerKey,
    curatorFeePct: col.curatorFeePct
  });
  const settlement = econ.computeSettlement(agreedPrice);
  const nowIso = new Date(nowMs).toISOString();

  col.status = 'sold';
  col.soldAtIso = nowIso;
  col.updatedAtIso = nowIso;
  col.currentPriceUsd = agreedPrice;
  col.negotiation = col.negotiation || { pendingOffer: null, rounds: [] };
  col.negotiation.pendingOffer = null;
  col.negotiation.rounds.push({
    actor: String(buyerName || 'Comprador UFI').trim(),
    role: 'CIERRE',
    action: 'venta_cerrada',
    amountUsd: agreedPrice,
    atIso: nowIso
  });
  col.settlement = {
    buyerName: String(buyerName || 'Comprador UFI').trim(),
    ...settlement,
    settledAtIso: nowIso
  };

  list[idx] = col;
  saveAllCollections(list);

  const payoutsSummary = settlement.authorPayouts
    .map((p) => `${p.ownerKey === col.sponsorOwnerKey ? 'PP' : p.ownerKey}: $${p.amountUsd.toFixed(2)} (${p.sharePct}%)`)
    .join(' · ');

  appendCollectionNotifications([
    {
      id: `col-sold-${col.id}-${nowMs}`,
      collectionId: col.id,
      targetRole: 'all_related',
      authorOwnerKeys: col.authorKeys || [],
      category: `Venta cerrada · ${col.kind} (${col.id})`,
      title: `Conjunto «${col.title}» vendido por $${agreedPrice.toFixed(2)} USD`,
      body: `Comisión protocolo: $${settlement.protocolCommissionUsd.toFixed(2)} · Neto autores: $${settlement.authorsNetUsd.toFixed(2)} (${payoutsSummary}).`,
      accent: '#137333',
      icon: 'check',
      createdAtIso: nowIso
    }
  ]);

  return { ok: true, collection: col, settlement: col.settlement };
}

export const SEED_GUIDE_COLLECTION_IDS = Object.freeze(['CC-GUIA-CLASICOS', 'CC-GUIA-LOGISTICA']);

const SEED_GUIDE_SPECS = Object.freeze([
  {
    id: 'CC-GUIA-CLASICOS',
    title: 'Clásicos sobre Ruedas · Guía CC',
    description: 'Ejemplo guía de Colección Colectiva (CC) multiautor con piso protegido gradiente y regateo ±10%.',
    iduIds: ['idu-c10-1976', 'idu-charger-marron', 'idu-sedan-verde'],
    promoteInBillboard: true
  },
  {
    id: 'CC-GUIA-LOGISTICA',
    title: 'Infraestructura y Logística · Guía CC',
    description: 'Ejemplo guía de conjunto comercial en Valla UFI con negociación libre oferta y demanda.',
    iduIds: ['idu-camion-blanco', 'idu-grua-puerto', 'idu-remolque-azul'],
    promoteInBillboard: true
  }
]);

/**
 * Construye las 2 colecciones guía CC usando 6 de las 8 UF semilla (dejando 2 libres para práctica y eventos).
 */
export function buildSeedGuideCollections(catalogItems = [], nowMs = Date.now()) {
  const byId = new Map();
  for (const it of Array.isArray(catalogItems) ? catalogItems : []) {
    if (it?.id && !byId.has(it.id)) byId.set(it.id, it);
  }

  const built = [];
  for (const spec of SEED_GUIDE_SPECS) {
    const groupItems = spec.iduIds.map((id) => byId.get(id)).filter(Boolean);
    if (groupItems.length < spec.iduIds.length) continue;

    const econ = computeCollectionEconomics(groupItems, {
      licenseType: 'exclusiva',
      sponsorOwnerKey: 'self:guide',
      curatorFeePct: 0
    });
    const kwCounts = new Map();
    for (const it of groupItems) {
      for (const raw of Array.isArray(it.tags) ? it.tags : []) {
        const t = (typeof raw === 'string' ? raw : raw?.termino || raw?.term || '').trim().toLowerCase();
        if (t) kwCounts.set(t, (kwCounts.get(t) || 0) + 1);
      }
    }
    const topKeywords = Array.from(kwCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([t]) => t);

    built.push({
      id: spec.id,
      isSeedGuide: true,
      kind: econ.kind,
      isOwnGalleryOnly: false,
      hasThirdPartyItems: econ.hasThirdPartyItems,
      sponsorId: 'GUIDE',
      sponsorName: 'Guía JoubiPick · C.I.P.',
      sponsorOwnerKey: 'self:guide',
      title: spec.title,
      description: spec.description,
      licenseType: 'exclusiva',
      iduIds: groupItems.map((it) => it.id),
      itemSnapshots: groupItems.map((it) => ({
        id: it.id,
        title: it.title || it.id,
        ownerKey: resolveItemOwnerKey(it),
        vfUsd: resolveItemVfUsd(it),
        singularity: resolveItemSingularity(it),
        thumbnailUrl: it.thumbnailUrl || it.mediaUrl || ''
      })),
      authorKeys: econ.ownerKeys,
      topKeywords,
      durationDays: 30,
      createdAtMs: nowMs,
      createdAtIso: new Date(nowMs).toISOString(),
      expiresAtMs: nowMs + 30 * 86400000,
      expiresAtIso: new Date(nowMs + 30 * 86400000).toISOString(),
      status: 'active',
      referenceTotalUsd: econ.referenceTotalUsd,
      currentPriceUsd: econ.referenceTotalUsd,
      avgSingularity: econ.avgSingularity,
      floorPct: econ.floorPct,
      protectedFloorUsd: econ.protectedFloorUsd,
      curatorFeePct: 0,
      promoteInBillboard: Boolean(spec.promoteInBillboard),
      negotiation: {
        pendingOffer: null,
        rounds: [
          {
            actor: 'Guía JoubiPick · C.I.P.',
            role: 'GUÍA',
            action: 'publicacion_guia',
            amountUsd: econ.referenceTotalUsd,
            atIso: new Date(nowMs).toISOString()
          }
        ]
      },
      settlement: null
    });
  }
  return built;
}

function removeBillboardSlidesForCollectionIds(colIdSet) {
  if (!colIdSet || colIdSet.size === 0 || typeof localStorage === 'undefined') return 0;
  try {
    const raw = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
    if (!Array.isArray(raw) || raw.length === 0) return 0;
    const next = raw.filter((c) => {
      if (!c) return false;
      if (c.collectionId && colIdSet.has(c.collectionId)) return false;
      const slideId = String(c.id || '');
      if (slideId.startsWith('valla_') && colIdSet.has(slideId.slice(6))) return false;
      return true;
    });
    const removed = raw.length - next.length;
    if (removed > 0) {
      localStorage.setItem(EVENTS_CONFIG_KEY, JSON.stringify(next));
    }
    return removed;
  } catch {
    return 0;
  }
}

function removeNotificationsForCollectionIds(colIdSet) {
  if (!colIdSet || colIdSet.size === 0) return 0;
  const raw = readJsonStorage(COLLECTION_NOTIFS_KEY, []);
  if (!Array.isArray(raw) || raw.length === 0) return 0;
  const next = raw.filter((n) => !n || !colIdSet.has(n.collectionId));
  const removed = raw.length - next.length;
  if (removed > 0) {
    writeJsonStorage(COLLECTION_NOTIFS_KEY, next);
  }
  return removed;
}

/**
 * Sincroniza las colecciones guía (con las imágenes semilla disponibles en el catálogo)
 * preservando las colecciones propias del usuario y retirando guías cuyas UF no estén cargadas.
 */
export function syncSeedGuideCollections(catalogItems = [], nowMs = Date.now()) {
  const validIds = new Set((Array.isArray(catalogItems) ? catalogItems : []).map((it) => it?.id).filter(Boolean));
  const current = loadCommercialCollections(nowMs);
  const generated = buildSeedGuideCollections(catalogItems, nowMs);
  const generatedById = new Map(generated.map((g) => [g.id, g]));

  let changed = false;
  const next = [];
  const removedGuideIds = new Set();

  for (const col of current) {
    if (!col?.id) continue;
    if (col.isSeedGuide) {
      const hasAllSeedUfs = Array.isArray(col.iduIds) && col.iduIds.every((id) => validIds.has(id));
      if (!hasAllSeedUfs || !generatedById.has(col.id)) {
        removedGuideIds.add(col.id);
        changed = true;
        continue;
      }
    }
    next.push(col);
  }

  for (const guide of generated) {
    if (!next.some((c) => c.id === guide.id)) {
      next.push(guide);
      changed = true;
    }
  }

  if (removedGuideIds.size > 0) {
    removeBillboardSlidesForCollectionIds(removedGuideIds);
    removeNotificationsForCollectionIds(removedGuideIds);
  }
  if (changed) {
    saveAllCollections(next);
  }
  return next;
}

/**
 * Elimina automáticamente colecciones no-guía cuyas UF fueron borradas (huérfanas),
 * junto con sus slides en la Valla y sus notificaciones asociadas.
 */
export function pruneOrphanCommercialCollections(validIduIds = [], { clearAllNonGuide = false, seedIds = [] } = {}) {
  const validSet = validIduIds instanceof Set ? validIduIds : new Set(Array.from(validIduIds || []).filter(Boolean));
  const seedSet = seedIds instanceof Set ? seedIds : new Set(Array.from(seedIds || []).filter(Boolean));
  const current = readJsonStorage(COLLECTIONS_STORAGE_KEY, []);
  const list = Array.isArray(current) ? current : [];
  const kept = [];
  const removedIds = new Set();

  for (const col of list) {
    if (!col?.id) continue;
    if (col.isSeedGuide) {
      kept.push(col);
      continue;
    }
    if (col.isGlobalUfi && !clearAllNonGuide) {
      kept.push(col);
      continue;
    }
    if (clearAllNonGuide) {
      removedIds.add(col.id);
      continue;
    }
    const colIds = Array.isArray(col.iduIds) ? col.iduIds : [];
    const stillHasAnyUf = colIds.some((id) => validSet.has(id));
    const isSoldOrExpiredSeedDemo =
      col.status !== 'active' &&
      seedSet.size > 0 &&
      colIds.length > 0 &&
      colIds.every((id) => seedSet.has(id));
    if (stillHasAnyUf && !isSoldOrExpiredSeedDemo) {
      kept.push(col);
    } else {
      removedIds.add(col.id);
    }
  }

  if (removedIds.size > 0) {
    saveAllCollections(kept);
  }
  const removedSlidesCount = removeBillboardSlidesForCollectionIds(removedIds);
  const removedNotifsCount = removeNotificationsForCollectionIds(removedIds);

  return {
    removedCollectionIds: Array.from(removedIds),
    removedSlidesCount,
    removedNotifsCount,
    remainingCount: kept.length
  };
}

/**
 * Filtra colecciones exportables al respaldo de usuario (excluye guías semilla y huérfanas).
 */
export function filterExportableUserCollections(collections = [], validUserIduIds = []) {
  const userSet = validUserIduIds instanceof Set ? validUserIduIds : new Set(Array.from(validUserIduIds || []).filter(Boolean));
  return (Array.isArray(collections) ? collections : []).filter((col) => {
    if (!col?.id || col.isSeedGuide || col.isGlobalUfi) return false;
    const ids = Array.isArray(col.iduIds) ? col.iduIds : [];
    return ids.some((id) => userSet.has(id));
  });
}

/**
 * Libera de forma ordenada las colecciones CP/CC activas patrocinadas por un usuario
 * (inactividad 30/90 días o regreso voluntario a perfil PI), liberando sus UF.
 */
export function releaseCommercialCollectionsBySponsor({
  sponsorOwnerKey = 'self:local',
  reason = 'inactivity',
  nowMs = Date.now()
} = {}) {
  const normSponsor = String(sponsorOwnerKey || 'self:local').trim().toLowerCase();
  const current = readJsonStorage(COLLECTIONS_STORAGE_KEY, []);
  const list = Array.isArray(current) ? current : [];
  const nextStatus = reason === 'downgrade_to_pi' ? 'released_downgrade' : 'released_inactive';
  const nowIso = new Date(nowMs).toISOString();
  const releasedIds = [];
  let freedIduCount = 0;

  const updated = list.map((col) => {
    if (!col || col.status !== 'active') return col;
    if (col.isSeedGuide || col.isGuideExample) return col;
    const colSponsor = String(col.sponsorOwnerKey || 'self:local').trim().toLowerCase();
    const matchesSponsor = !colSponsor || colSponsor === normSponsor || (normSponsor === 'self:local' && colSponsor === 'self:local');
    if (!matchesSponsor) return col;
    releasedIds.push(col.id);
    freedIduCount += Array.isArray(col.iduIds) ? col.iduIds.length : 0;
    return {
      ...col,
      status: nextStatus,
      releasedAt: nowIso,
      updatedAtIso: nowIso,
      releaseReason: reason
    };
  });

  if (releasedIds.length > 0) {
    saveAllCollections(updated);
    removeBillboardSlidesForCollectionIds(new Set(releasedIds));
  }

  return {
    releasedCount: releasedIds.length,
    freedIduCount,
    releasedIds
  };
}

/**
 * Determina si una colección comercial pertenece al nodo local actual.
 * Evita confundir colecciones de otros patrocinantes PP con colecciones propias.
 */
export function isCollectionOwnedByNode(col, localNodeId = '') {
  if (!col || col.isSeedGuide) return false;
  const colNode = String(col.sponsorNodeId || '').trim();
  const me = String(localNodeId || '').trim();
  if (colNode && me) return colNode === me;
  return Boolean(!col.isGlobalUfi && String(col.sponsorOwnerKey || '') === 'self:local');
}

function getCollectionTimestampMs(col) {
  const raw = col?.updatedAtIso || col?.soldAtIso || col?.expiredAtIso || col?.releasedAt || col?.createdAtIso || '';
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function mergeSnapshotsPreservingThumbs(primaryCol, fallbackCol) {
  const primarySnaps = Array.isArray(primaryCol?.itemSnapshots) ? primaryCol.itemSnapshots : [];
  const fallbackSnaps = Array.isArray(fallbackCol?.itemSnapshots) ? fallbackCol.itemSnapshots : [];
  if (fallbackSnaps.length === 0) return primarySnaps;
  const thumbById = new Map();
  for (const s of fallbackSnaps) {
    if (s?.id && s.thumbnailUrl) thumbById.set(s.id, s.thumbnailUrl);
  }
  if (thumbById.size === 0) return primarySnaps;
  return primarySnaps.map((s) => (
    s && !s.thumbnailUrl && thumbById.has(s.id)
      ? { ...s, thumbnailUrl: thumbById.get(s.id) }
      : s
  ));
}

function pickNewerCollection(a, b) {
  if (a?.status === 'sold' && b?.status === 'active') {
    return { winner: a, loser: b, winnerIsSecond: false };
  }
  if (b?.status === 'sold' && a?.status === 'active') {
    return { winner: b, loser: a, winnerIsSecond: true };
  }
  const tsA = getCollectionTimestampMs(a);
  const tsB = getCollectionTimestampMs(b);
  if (tsB > tsA) return { winner: b, loser: a, winnerIsSecond: true };
  if (tsA > tsB) return { winner: a, loser: b, winnerIsSecond: false };
  const roundsA = Array.isArray(a?.negotiation?.rounds) ? a.negotiation.rounds.length : 0;
  const roundsB = Array.isArray(b?.negotiation?.rounds) ? b.negotiation.rounds.length : 0;
  if (roundsB > roundsA) return { winner: b, loser: a, winnerIsSecond: true };
  return { winner: a, loser: b, winnerIsSecond: false };
}

/**
 * Fusiona de forma pura las colecciones locales con las del índice global UFI.
 * Protege el estado `sold`, elige la versión más reciente y aísla `sponsorOwnerKey` remoto.
 */
export function mergeLocalAndGlobalCollections(localCols = [], globalCols = [], localNodeId = '') {
  const byId = new Map();
  for (const col of (Array.isArray(localCols) ? localCols : [])) {
    if (!col?.id) continue;
    byId.set(col.id, col);
  }

  let addedFromGlobal = 0;
  let updatedFromGlobal = 0;

  for (const rawRemote of (Array.isArray(globalCols) ? globalCols : [])) {
    if (!rawRemote?.id || rawRemote.isSeedGuide) continue;
    const ownedByMe = isCollectionOwnedByNode(rawRemote, localNodeId);
    const normalizedSponsorOwnerKey =
      !ownedByMe && String(rawRemote.sponsorOwnerKey || '') === 'self:local'
        ? `remote:${rawRemote.sponsorNodeId || rawRemote.id}`
        : (rawRemote.sponsorOwnerKey || (ownedByMe ? 'self:local' : `remote:${rawRemote.sponsorNodeId || rawRemote.id}`));

    const normalizedRemote = {
      ...rawRemote,
      sponsorOwnerKey: normalizedSponsorOwnerKey,
      isGlobalUfi: !ownedByMe
    };

    const existing = byId.get(rawRemote.id);
    if (!existing) {
      byId.set(rawRemote.id, normalizedRemote);
      addedFromGlobal++;
      continue;
    }

    const { winner, loser, winnerIsSecond } = pickNewerCollection(existing, normalizedRemote);
    const mergedItemSnapshots = mergeSnapshotsPreservingThumbs(winner, loser);
    const nextIsGlobal = Boolean(existing.isGlobalUfi) && !ownedByMe;
    const nextSponsorOwnerKey = ownedByMe
      ? (existing.sponsorOwnerKey || 'self:local')
      : (normalizedRemote.sponsorOwnerKey || existing.sponsorOwnerKey);
    const nextSponsorNodeId = winner.sponsorNodeId || loser.sponsorNodeId || '';

    const candidate = {
      ...winner,
      sponsorNodeId: nextSponsorNodeId,
      sponsorOwnerKey: nextSponsorOwnerKey,
      isGlobalUfi: nextIsGlobal,
      itemSnapshots: mergedItemSnapshots
    };

    const changed =
      winnerIsSecond ||
      Boolean(existing.isGlobalUfi) !== nextIsGlobal ||
      existing.sponsorNodeId !== candidate.sponsorNodeId ||
      JSON.stringify(existing.itemSnapshots || []) !== JSON.stringify(mergedItemSnapshots);

    byId.set(rawRemote.id, candidate);
    if (changed) updatedFromGlobal++;
  }

  const merged = Array.from(byId.values()).sort(
    (a, b) => getCollectionTimestampMs(b) - getCollectionTimestampMs(a)
  );
  return { merged, addedFromGlobal, updatedFromGlobal };
}

/**
 * Persiste colecciones fusionadas y sincroniza slides de valla para colecciones remotas activas promocionadas.
 */
export function saveMergedCollections(list = []) {
  const safeList = Array.isArray(list) ? list : [];
  saveAllCollections(safeList);
  for (const col of safeList) {
    if (!col?.id || col.isSeedGuide) continue;
    if (col.status === 'active' && col.promoteInBillboard) {
      const firstThumb = (col.itemSnapshots || []).find((s) => s?.thumbnailUrl)?.thumbnailUrl || '';
      registerCollectionBillboardSlide(col, firstThumb);
    } else {
      removeCollectionBillboardSlide(col.id);
    }
  }
  return safeList;
}
