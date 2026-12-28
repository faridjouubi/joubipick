/**
 * Motor puro del Centro de Analítica de Datos JoubiPick (v57).
 *
 * - 100 % funciones puras deterministas (sin DOM, sin red, sin polling).
 * - Privacidad por diseño: `geoExact: null` en todo resultado, exclusión estricta
 *   de UF ajenas sensibles / OPOND > 0.50 / menores, y K-anonimato (k >= 5 UF y >= 3 nodos).
 * - Dos planos separados:
 *     A) Analítica de Usuario (`PI`/`PE`/`PP`): portafolio, Radar Ω y rendimiento comercial.
 *     B) Centro de Datos CIP (`OWNER`/`ADMIN`/`AUDITOR`): series N, TC_disc/TC_log,
 *        CP/CC reconciliados, pick-UFI en 2 ejes, semáforo $0 y exportación verificable.
 */
import {
  DATA_DICTIONARY_VERSION,
  OPOND_RULE_VERSION,
  WEIGHTS_HASH,
  ANALYTICS_K_MIN_UF,
  ANALYTICS_K_MIN_NODES,
  OPOND_BLOCK_THRESHOLD,
  DATA_PROVENANCE_TAGS,
  sha256Hex
} from './dataDictionary.js';
import { getPolicyParam } from './ownerGovernance.js';
import { evaluateProfileUpgradeEligibility } from './accountLifecycle.js';
import { isSecurityOrPrivacyBlockedUf } from './photoRemovalPolicy.js';

export const ANALYTICS_OTHER_REGION_KEY = '__other__';
export const SNAPSHOT_CAP_BYTES = 18_000_000;
export const D1_MIGRATION_UF_LOW = 2000;
export const D1_MIGRATION_UF_HIGH = 4000;
export const D1_MIGRATION_NODES_LOW = 15;
export const D1_MIGRATION_NODES_HIGH = 50;

const NOISE_TAGS = new Set([
  'img', 'jpg', 'jpeg', 'png', 'webp', 'wa', 'whatsapp', 'photo', 'foto', 'image',
  'imagen', 'camera', 'camara', 'gps', 'exif', 'hd', 'reg', 'ufi', 'idu', 'sin',
  'con', 'del', 'las', 'los', 'una', 'uno', 'para', 'por', 'the', 'and', 'with'
]);

export function normalizeTagToken(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, ' ')
    .trim();
}

function getItemNodeKey(it) {
  return String(it?.nodeId || it?.ownerNodeId || it?.ownerId || it?.authorId || it?.author || '').trim();
}

function isOwnItem(it, ownNodeId) {
  if (!it) return false;
  if (it.isUserUpload === true) return true;
  if (ownNodeId && getItemNodeKey(it) === String(ownNodeId).trim()) return true;
  return false;
}

export function isItemRestrictedByPrivacy(it, { blockMinorsInUfi = true } = {}) {
  if (!it || typeof it !== 'object') return true;
  if (isSecurityOrPrivacyBlockedUf(it, { blockMinorsInUfi })) return true;
  const opondScore = Number(
    it.opondScore ??
    it.dimensions?.opond ??
    it.sourceMetadata?.opondScore ??
    it.technicalBreakdown?.opond ??
    0
  );
  if (Number.isFinite(opondScore) && opondScore > OPOND_BLOCK_THRESHOLD) return true;
  if (it.sourceMetadata?.isSensitiveDocument === true || it.isSensitiveDocument === true) return true;
  if (blockMinorsInUfi && (it.sourceMetadata?.containsMinor === true || it.containsMinor === true)) return true;
  return false;
}

/**
 * Cortafuegos de privacidad para agregaciones del ecosistema:
 * excluye toda UF restringida/sensible/menor y jamás retiene `geoExact`.
 */
export function filterSafeAnalyticsUniverse(items = [], { blockMinorsInUfi = true } = {}) {
  const safe = [];
  let excludedCount = 0;
  for (const it of Array.isArray(items) ? items : []) {
    if (!it || typeof it !== 'object') continue;
    if (isItemRestrictedByPrivacy(it, { blockMinorsInUfi })) {
      excludedCount++;
      continue;
    }
    safe.push(it);
  }
  return { safe, excludedCount, geoExact: null };
}

/**
 * Clasificación exacta de marcos en paridad con reglas v40:
 * yellow (cámara en vivo + GPS), red (galería EXIF/GPS), green (colección/guía), white (estándar).
 */
export function classifyAnalyticsFrame(it) {
  if (!it || typeof it !== 'object') return 'white';
  const kind = String(it.kind || it.type || '').toLowerCase();
  if (it.isCollection || it.isGuide || kind === 'collection' || kind === 'coleccion' || it.frameColor === 'green') {
    return 'green';
  }
  const src = it.sourceMetadata || {};
  const fromCamera = src.fromCamera === true || it.fromCamera === true;
  const hasGps = Boolean(
    src.hasGps === true ||
    src.geoOrigin === 'gps_dispositivo' ||
    src.geoOrigin === 'exif_gps' ||
    src.gpsPostInstall === true ||
    it.geoVerified === true ||
    (it.frameColor === 'yellow' && fromCamera) ||
    it.frameColor === 'red'
  );
  const nameRaw = String(src.originalFilename || it.fileName || it.title || '');
  const looksDownloadedOrWa = /(-wa\d+|whatsapp|screenshot|captura)/i.test(nameRaw);
  if (fromCamera && !looksDownloadedOrWa && hasGps) return 'yellow';
  if (hasGps) return 'red';
  return 'white';
}

/**
 * Clasifica la calidad de imagen: `HD+`, `HD` o `REG`.
 */
export function classifyAnalyticsQuality(it) {
  const raw = String(it?.qualityLabel || it?.sourceMetadata?.qualityLabel || it?.quality || '').trim().toUpperCase();
  if (raw === 'HD+' || raw === 'HDPLUS' || raw === '4K') return 'HD+';
  if (raw === 'HD') return 'HD';
  if (raw === 'REG' || raw === 'STANDARD' || raw === 'LOW') return 'REG';
  const w = Number(it?.sourceMetadata?.width || it?.width || 0);
  const h = Number(it?.sourceMetadata?.height || it?.height || 0);
  const maxDim = Math.max(w, h);
  if (maxDim >= 2400) return 'HD+';
  if (maxDim >= 1200) return 'HD';
  return 'REG';
}

export function extractMacroRegionKey(it) {
  const src = it?.sourceMetadata || {};
  const raw = String(
    src.macroRegion ||
    it?.macroRegion ||
    src.city ||
    it?.city ||
    src.country ||
    it?.country ||
    ''
  ).trim();
  if (!raw) return 'Sin región';
  return raw.slice(0, 42);
}

export function extractItemTags(it) {
  const pool = [];
  const pushMany = (arr) => {
    if (!Array.isArray(arr)) return;
    for (const v of arr) {
      const clean = normalizeTagToken(v);
      if (clean && clean.length >= 2 && clean.length <= 28 && !NOISE_TAGS.has(clean) && !/^\d+$/.test(clean)) {
        pool.push(clean);
      }
    }
  };
  pushMany(it?.tags);
  pushMany(it?.sourceMetadata?.aiTags);
  pushMany(it?.sourceMetadata?.tags);
  pushMany(it?.keywords);
  return Array.from(new Set(pool));
}

function getItemOmega(it) {
  const val = Number(it?.omega ?? it?.singularity ?? it?.sourceMetadata?.omega ?? 0);
  return Number.isFinite(val) ? val : 0;
}

/**
 * Agregación macro-regional con supresión K-anonimato estricta (`geoExact: null`).
 * Toda celda con `ufCount < minUf` o `uniqueNodes < minNodes` se agrupa en `__other__`.
 */
export function aggregateMacroGeography(
  safeItems = [],
  { minUf = ANALYTICS_K_MIN_UF, minNodes = ANALYTICS_K_MIN_NODES } = {}
) {
  const byRegion = new Map();
  for (const it of Array.isArray(safeItems) ? safeItems : []) {
    const key = extractMacroRegionKey(it);
    let bucket = byRegion.get(key);
    if (!bucket) {
      bucket = { regionKey: key, ufCount: 0, nodes: new Set() };
      byRegion.set(key, bucket);
    }
    bucket.ufCount++;
    const nk = getItemNodeKey(it);
    if (nk) bucket.nodes.add(nk);
  }

  const total = Math.max(1, (Array.isArray(safeItems) ? safeItems.length : 0));
  const kept = [];
  let suppressedCellsCount = 0;
  let suppressedUfCount = 0;

  for (const b of byRegion.values()) {
    const distinctNodes = b.nodes.size > 0 ? b.nodes.size : 0;
    const passesK = b.ufCount >= minUf && distinctNodes >= minNodes;
    if (passesK) {
      kept.push({
        regionKey: b.regionKey,
        ufCount: b.ufCount,
        uniqueNodesCount: distinctNodes,
        sharePct: Number(((b.ufCount / total) * 100).toFixed(1)),
        suppressed: false
      });
    } else {
      suppressedCellsCount++;
      suppressedUfCount += b.ufCount;
    }
  }

  kept.sort((a, b) => b.ufCount - a.ufCount || a.regionKey.localeCompare(b.regionKey));
  if (suppressedUfCount > 0) {
    kept.push({
      regionKey: ANALYTICS_OTHER_REGION_KEY,
      ufCount: suppressedUfCount,
      uniqueNodesCount: null,
      sharePct: Number(((suppressedUfCount / total) * 100).toFixed(1)),
      suppressed: true,
      suppressedCellsCount
    });
  }

  return {
    geoExact: null,
    kThresholdUf: minUf,
    kThresholdNodes: minNodes,
    totalUf: Array.isArray(safeItems) ? safeItems.length : 0,
    suppressedCellsCount,
    cells: kept
  };
}

/**
 * Doble tasa de crecimiento según especificación científica CIP:
 * `tcDisc` (discreta) y `tcLog` (logarítmica amortiguada para bases pequeñas).
 */
export function computeGrowthRates(current, previous, delta = 1) {
  const xCur = Math.max(0, Number(current) || 0);
  const xPrev = Math.max(0, Number(previous) || 0);
  const d = Math.max(0.0001, Number(delta) || 1);
  const tcDisc = (xCur - xPrev) / Math.max(xPrev, 1);
  const tcLog = Math.log((xCur + d) / (xPrev + d));
  return {
    tcDisc: Number(tcDisc.toFixed(4)),
    tcLog: Number(tcLog.toFixed(4)),
    deltaAbs: xCur - xPrev
  };
}

/**
 * Analítica `pick-UFI` corregida en 2 ejes independientes:
 *   1) `globalPrevalence`: w(τ) / Σ w (NO se multiplica por 1 - H_g/ln|G|, evitando anular globales).
 *   2) `territorialConcentration`: |G| > 1 ? 1 - H_g / ln(|G|) : 0.
 *   3) `topRegionLq`: máximo Índice de Localización sobre macro-celdas con k >= 5.
 */
export function computePickUfiAnalytics(
  safeItems = [],
  { topN = 20, minUf = ANALYTICS_K_MIN_UF, minNodes = ANALYTICS_K_MIN_NODES } = {}
) {
  const items = Array.isArray(safeItems) ? safeItems : [];
  if (items.length === 0) return [];

  const regionTotals = new Map();
  const regionNodes = new Map();
  const tagCounts = new Map();
  const tagRegions = new Map();
  let totalTagOccurrences = 0;

  for (const it of items) {
    const reg = extractMacroRegionKey(it);
    regionTotals.set(reg, (regionTotals.get(reg) || 0) + 1);
    if (!regionNodes.has(reg)) regionNodes.set(reg, new Set());
    const nk = getItemNodeKey(it);
    if (nk) regionNodes.get(reg).add(nk);

    const tags = extractItemTags(it);
    for (const tag of tags) {
      totalTagOccurrences++;
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
      if (!tagRegions.has(tag)) tagRegions.set(tag, new Map());
      const rm = tagRegions.get(tag);
      rm.set(reg, (rm.get(reg) || 0) + 1);
    }
  }

  const allRegionsCount = regionTotals.size;
  const maxEntropy = allRegionsCount > 1 ? Math.log(allRegionsCount) : 0;
  const safeCells = new Set();
  for (const [reg, cnt] of regionTotals.entries()) {
    const nodesCnt = regionNodes.get(reg)?.size || 0;
    if (cnt >= minUf && nodesCnt >= minNodes) safeCells.add(reg);
  }
  const totalItems = Math.max(1, items.length);
  const denomOccurrences = Math.max(1, totalTagOccurrences);

  const rows = [];
  for (const [term, count] of tagCounts.entries()) {
    const regMap = tagRegions.get(term);
    let entropy = 0;
    if (maxEntropy > 0) {
      for (const rc of regMap.values()) {
        const p = rc / count;
        if (p > 0) entropy -= p * Math.log(p);
      }
    }
    const concentration = maxEntropy > 0
      ? Math.max(0, Math.min(1, 1 - entropy / maxEntropy))
      : 0;
    const prevalence = count / denomOccurrences;

    let topRegionLq = null;
    let topRegionKey = null;
    const globalShare = count / totalItems;
    if (globalShare > 0) {
      for (const [reg, rc] of regMap.entries()) {
        if (!safeCells.has(reg)) continue;
        const cG = regionTotals.get(reg) || 1;
        const lq = (rc / cG) / globalShare;
        if (topRegionLq === null || lq > topRegionLq) {
          topRegionLq = lq;
          topRegionKey = reg;
        }
      }
    }

    const opportunityLevel = prevalence < 0.025
      ? 'high'
      : (prevalence < 0.07 ? 'medium' : 'stable');

    rows.push({
      term,
      count,
      globalPrevalence: Number(prevalence.toFixed(4)),
      globalPrevalencePct: Number((prevalence * 100).toFixed(2)),
      geographicEntropyHg: Number(entropy.toFixed(4)),
      territorialConcentration: Number(concentration.toFixed(4)),
      territorialConcentrationPct: Number((concentration * 100).toFixed(1)),
      topRegionLq: topRegionLq !== null ? Number(topRegionLq.toFixed(2)) : null,
      topRegionKey: topRegionKey || null,
      opportunityLevel
    });
  }

  rows.sort((a, b) => b.count - a.count || a.term.localeCompare(b.term));
  return rows.slice(0, topN);
}

/**
 * Plano A · Pestaña 1: Mi Portafolio (100 % privado del usuario actual).
 */
export function buildUserPortfolioAnalytics({
  allItems = [],
  ownNodeId = '',
  userProfile = 'PI',
  referralProgress = null,
  policyParams = null,
  blockedRemovableCount = 0
} = {}) {
  const ownItems = (Array.isArray(allItems) ? allItems : []).filter((it) => isOwnItem(it, ownNodeId));
  const blockMinors = Boolean(policyParams?.blockMinorsInUfi ?? getPolicyParam('blockMinorsInUfi') ?? true);

  const byFrame = { yellow: 0, red: 0, white: 0, green: 0 };
  const byQuality = { 'HD+': 0, HD: 0, REG: 0 };
  let omegaSum = 0;
  let validUfCount = 0;
  let regUpgradeCandidates = 0;

  for (const it of ownItems) {
    const restricted = isItemRestrictedByPrivacy(it, { blockMinorsInUfi: blockMinors });
    const frame = classifyAnalyticsFrame(it);
    const quality = classifyAnalyticsQuality(it);
    byFrame[frame] = (byFrame[frame] || 0) + 1;
    byQuality[quality] = (byQuality[quality] || 0) + 1;
    omegaSum += getItemOmega(it);
    if (!restricted) validUfCount++;
    if (quality === 'REG' && !restricted) regUpgradeCandidates++;
  }

  const totalOwn = ownItems.length;
  const avgOmega = totalOwn > 0 ? Number((omegaSum / totalOwn).toFixed(2)) : 0;
  const liveVerifiedPct = totalOwn > 0 ? Number(((byFrame.yellow / totalOwn) * 100).toFixed(1)) : 0;

  const activeRefs = Number(referralProgress?.activeCount || 0);
  const nextTier = userProfile === 'PI' ? 'PE' : 'PP';
  const tierElig = evaluateProfileUpgradeEligibility({
    targetProfile: nextTier,
    validUfCount,
    activeReferralsCount: activeRefs,
    currentProfile: userProfile
  });

  return {
    provenance: DATA_PROVENANCE_TAGS.LIVE,
    geoExact: null,
    totalOwn,
    validUfCount,
    avgOmega,
    liveVerifiedPct,
    byFrame,
    byQuality,
    regUpgradeCandidates,
    blockedRemovableCount: Math.max(0, Number(blockedRemovableCount) || 0),
    tierProgress: {
      currentProfile: userProfile,
      targetProfile: userProfile === 'PP' ? 'PP' : nextTier,
      isMaxTier: userProfile === 'PP',
      requiredUf: Number(tierElig.requiredUfCount || 0),
      validUfCount,
      ufProgressPct: userProfile === 'PP' ? 100 : Number(tierElig.progressPct || 0),
      requiredReferrals: Number(tierElig.requiredReferralsCount || 0),
      activeReferrals: activeRefs,
      referralMinValidUf: Number(tierElig.referralMinValidUf || 0),
      referralsProgressPct: userProfile === 'PP' ? 100 : Number(tierElig.referralsProgressPct || 0)
    }
  };
}

/**
 * Plano A · Pestaña 2: Radar de Oportunidad Ω (sin exponer conteos bajos crudos).
 */
export function buildOpportunityRadarAnalytics({
  allItems = [],
  ownNodeId = '',
  events = [],
  blockMinorsInUfi = true
} = {}) {
  const { safe, excludedCount } = filterSafeAnalyticsUniverse(allItems, { blockMinorsInUfi });
  const ownTags = new Set();
  for (const it of safe) {
    if (isOwnItem(it, ownNodeId)) {
      for (const tag of extractItemTags(it)) ownTags.add(tag);
    }
  }

  const pickRows = computePickUfiAnalytics(safe, { topN: 30 });
  const gaps = [...pickRows]
    .sort((a, b) => a.globalPrevalence - b.globalPrevalence || a.term.localeCompare(b.term))
    .slice(0, 8)
    .map((r) => ({
      term: r.term,
      opportunityLevel: r.opportunityLevel,
      concentrationPct: r.territorialConcentrationPct
    }));

  const compatibleContests = [];
  for (const ev of Array.isArray(events) ? events : []) {
    if (!ev || ev.closed || ev.status === 'closed' || ev.paused) continue;
    const kwList = []
      .concat(Array.isArray(ev.keywords) ? ev.keywords : [])
      .concat(Array.isArray(ev.tags) ? ev.tags : [])
      .map(normalizeTagToken)
      .filter(Boolean);
    const hits = kwList.filter((kw) => ownTags.has(kw));
    if (hits.length > 0) {
      compatibleContests.push({
        id: ev.id || '',
        title: String(ev.title || ev.name || 'Convocatoria').slice(0, 64),
        hits: hits.length,
        matchedTerms: Array.from(new Set(hits)).slice(0, 4)
      });
    }
  }
  compatibleContests.sort((a, b) => b.hits - a.hits);

  return {
    provenance: DATA_PROVENANCE_TAGS.LIVE,
    geoExact: null,
    excludedPrivacyCount: excludedCount,
    gaps,
    compatibleContests: compatibleContests.slice(0, 6),
    macroGeo: aggregateMacroGeography(safe)
  };
}

/**
 * Plano A · Pestaña 3: Comercial y Campañas (`PE`/`PP`).
 */
export function buildCommercialAnalytics({
  userProfile = 'PI',
  ownNodeId = '',
  billboards = [],
  billboardMetrics = {},
  events = [],
  collections = [],
  payAccount = null,
  nowMs = Date.now()
} = {}) {
  const isCommercialEnabled = userProfile === 'PE' || userProfile === 'PP';
  const myBillboards = [];
  for (const bb of Array.isArray(billboards) ? billboards : []) {
    if (!bb || !bb.id) continue;
    if (ownNodeId && bb.ownerNodeId && String(bb.ownerNodeId) !== String(ownNodeId)) continue;
    const m = billboardMetrics?.[bb.id] || { impressions: 0, clicks: 0 };
    const impressions = Math.max(0, Number(m.impressions) || 0);
    const clicks = Math.max(0, Number(m.clicks) || 0);
    const ctr = impressions > 0 ? Number(((clicks / impressions) * 100).toFixed(1)) : 0;
    const expMs = bb.expiresAt ? Date.parse(String(bb.expiresAt)) : NaN;
    const daysLeft = Number.isFinite(expMs) ? Math.max(0, Math.ceil((expMs - nowMs) / 86400000)) : null;
    myBillboards.push({
      id: bb.id,
      title: String(bb.title || bb.headline || 'Valla').slice(0, 48),
      status: String(bb.status || 'active'),
      impressions,
      clicks,
      ctr,
      daysLeft
    });
  }

  const myContests = [];
  for (const ev of Array.isArray(events) ? events : []) {
    if (!ev || !ev.id) continue;
    if (ownNodeId && ev.organizerNodeId && String(ev.organizerNodeId) !== String(ownNodeId)) continue;
    myContests.push({
      id: ev.id,
      title: String(ev.title || ev.name || 'Convocatoria').slice(0, 48),
      status: ev.closed || ev.status === 'closed' ? 'closed' : 'active',
      entriesCount: Number(ev.entriesCount || (Array.isArray(ev.entries) ? ev.entries.length : 0)),
      escrowUsd: Number(ev.prizeEscrowUsd || ev.escrowUsd || 0)
    });
  }

  let cpCount = 0;
  let ccCount = 0;
  for (const c of Array.isArray(collections) ? collections : []) {
    if (!c) continue;
    const kind = String(c.kind || '').toUpperCase();
    if (kind === 'CC') ccCount++;
    else if (kind === 'CP') cpCount++;
  }

  return {
    provenance: DATA_PROVENANCE_TAGS.LOCAL,
    geoExact: null,
    isCommercialEnabled,
    billboards: myBillboards,
    contests: myContests,
    collectionsSummary: { cpCount, ccCount, total: cpCount + ccCount },
    balance: {
      ppBalanceUsd: Number(payAccount?.ppBalanceUsd || 0),
      withdrawableUsd: Number(payAccount?.withdrawableUsd || 0),
      lockedEscrowUsd: Number(payAccount?.escrowLockedUsd || payAccount?.lockedEscrowUsd || 0)
    }
  };
}

/**
 * Plano B: Centro de Datos CIP (exclusivo `OWNER / ADMIN / AUDITOR`).
 */
export function buildCipSystemAnalytics({
  allItems = [],
  events = [],
  collections = [],
  billboards = [],
  dailySnapshots = [],
  horizonDays = 30,
  snapshotBytesEstimate = 0,
  paySummary = null,
  blockMinorsInUfi = true
} = {}) {
  const { safe, excludedCount } = filterSafeAnalyticsUniverse(allItems, { blockMinorsInUfi });
  const nodesSet = new Set();
  const byFrame = { yellow: 0, red: 0, white: 0, green: 0 };
  const byQuality = { 'HD+': 0, HD: 0, REG: 0 };
  let lastEventMs = 0;

  for (const it of safe) {
    const nk = getItemNodeKey(it);
    if (nk) nodesSet.add(nk);
    const frame = classifyAnalyticsFrame(it);
    const quality = classifyAnalyticsQuality(it);
    byFrame[frame] = (byFrame[frame] || 0) + 1;
    byQuality[quality] = (byQuality[quality] || 0) + 1;
    const ts = Date.parse(String(it.updatedAt || it.issuedAt || it.createdAt || ''));
    if (Number.isFinite(ts) && ts > lastEventMs) lastEventMs = ts;
  }

  let cpCount = 0;
  let ccCount = 0;
  for (const c of Array.isArray(collections) ? collections : []) {
    const kind = String(c?.kind || '').toUpperCase();
    if (kind === 'CC') ccCount++;
    else if (kind === 'CP') cpCount++;
  }

  const windowN = [7, 30, 90, 365].includes(Number(horizonDays)) ? Number(horizonDays) : 30;
  const sortedSnaps = (Array.isArray(dailySnapshots) ? [...dailySnapshots] : [])
    .filter((s) => s && s.date)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .slice(-windowN);

  const baseline = sortedSnaps.length > 0 ? sortedSnaps[0] : null;
  const uNow = nodesSet.size;
  const fNow = safe.length;

  const tcUsers = computeGrowthRates(uNow, baseline?.usersCount ?? uNow);
  const tcUf = computeGrowthRates(fNow, baseline?.ufCount ?? fNow);
  const tcCp = computeGrowthRates(cpCount, baseline?.cpCount ?? cpCount);
  const tcCc = computeGrowthRates(ccCount, baseline?.ccCount ?? ccCount);

  const bytesUsed = Math.max(0, Number(snapshotBytesEstimate) || 0);
  const bytesRatio = bytesUsed / SNAPSHOT_CAP_BYTES;
  let scaleLevel = 'ok';
  if (bytesRatio >= 0.8 || fNow >= D1_MIGRATION_UF_HIGH || uNow >= D1_MIGRATION_NODES_HIGH) {
    scaleLevel = 'critical';
  } else if (bytesRatio >= 0.5 || fNow >= D1_MIGRATION_UF_LOW || uNow >= D1_MIGRATION_NODES_LOW) {
    scaleLevel = 'warn';
  }

  const pickUfi = computePickUfiAnalytics(safe, { topN: 15 });
  const macroGeo = aggregateMacroGeography(safe);

  return {
    provenance: sortedSnaps.length > 0 ? DATA_PROVENANCE_TAGS.SNAPSHOT_N : DATA_PROVENANCE_TAGS.LIVE,
    metadata: {
      windowN,
      lastEventTime: lastEventMs > 0 ? new Date(lastEventMs).toISOString() : null,
      weightsHash: WEIGHTS_HASH,
      opondRuleVersion: OPOND_RULE_VERSION,
      dictionaryVersion: DATA_DICTIONARY_VERSION,
      geoExact: null,
      kThresholdUf: ANALYTICS_K_MIN_UF,
      kThresholdNodes: ANALYTICS_K_MIN_NODES
    },
    totals: {
      usersCount: uNow,
      ufCount: fNow,
      cpCount,
      ccCount,
      eventsCount: Array.isArray(events) ? events.length : 0,
      billboardsCount: Array.isArray(billboards) ? billboards.length : 0
    },
    growth: {
      users: tcUsers,
      uf: tcUf,
      cp: tcCp,
      cc: tcCc
    },
    byFrame,
    byQuality,
    scaleMonitor: {
      snapshotBytesUsed: bytesUsed,
      snapshotBytesCap: SNAPSHOT_CAP_BYTES,
      snapshotMbUsed: Number((bytesUsed / 1_000_000).toFixed(2)),
      snapshotMbCap: Number((SNAPSHOT_CAP_BYTES / 1_000_000).toFixed(0)),
      ratioPct: Number(Math.min(100, bytesRatio * 100).toFixed(1)),
      level: scaleLevel
    },
    series: sortedSnaps,
    pickUfi,
    macroGeo,
    opondSummary: {
      opondRuleVersion: OPOND_RULE_VERSION,
      excludedCount,
      payPendingQueueCount: Number(paySummary?.pendingQueueCount || 0)
    }
  };
}

/**
 * Neutraliza caracteres de fórmula en celdas CSV para prevenir CSV Injection en Excel/Sheets.
 */
export function sanitizeCsvCell(val) {
  const raw = val === null || val === undefined ? '' : String(val);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

/**
 * Construye exportación verificable JSON y CSV con `manifestHash` SHA-256.
 */
export async function buildVerifiableAnalyticsExport(cipReport, { format = 'json' } = {}) {
  const generatedAt = new Date().toISOString();
  const payload = {
    schema: 'joubipick-cip-analytics-export-v1',
    generatedAt,
    dictionaryVersion: cipReport?.metadata?.dictionaryVersion || DATA_DICTIONARY_VERSION,
    opondRuleVersion: cipReport?.metadata?.opondRuleVersion || OPOND_RULE_VERSION,
    weightsHash: cipReport?.metadata?.weightsHash || WEIGHTS_HASH,
    geoExact: null,
    windowN: cipReport?.metadata?.windowN || 30,
    totals: cipReport?.totals || {},
    growth: cipReport?.growth || {},
    scaleMonitor: cipReport?.scaleMonitor || {},
    pickUfi: cipReport?.pickUfi || [],
    macroGeo: cipReport?.macroGeo || { cells: [] },
    opondSummary: cipReport?.opondSummary || {},
    series: cipReport?.series || []
  };

  const canonicalJson = JSON.stringify(payload, null, 2);
  const manifestHash = await sha256Hex(canonicalJson);

  if (format === 'csv') {
    const lines = [
      [
        'manifest_hash',
        'generated_at',
        'dictionary_version',
        'opond_rule_version',
        'weights_hash',
        'geo_exact',
        'section',
        'key',
        'metric_a',
        'metric_b',
        'metric_c'
      ].map(sanitizeCsvCell).join(',')
    ];
    const pushRow = (section, key, a = '', b = '', c = '') => {
      lines.push([
        manifestHash,
        generatedAt,
        payload.dictionaryVersion,
        payload.opondRuleVersion,
        payload.weightsHash,
        'null',
        section,
        key,
        a,
        b,
        c
      ].map(sanitizeCsvCell).join(','));
    };

    pushRow('totals', 'users_U_t', payload.totals.usersCount ?? 0, payload.growth.users?.tcDisc ?? 0, payload.growth.users?.tcLog ?? 0);
    pushRow('totals', 'uf_F_t', payload.totals.ufCount ?? 0, payload.growth.uf?.tcDisc ?? 0, payload.growth.uf?.tcLog ?? 0);
    pushRow('totals', 'cp_personal', payload.totals.cpCount ?? 0, payload.growth.cp?.tcDisc ?? 0, payload.growth.cp?.tcLog ?? 0);
    pushRow('totals', 'cc_collective', payload.totals.ccCount ?? 0, payload.growth.cc?.tcDisc ?? 0, payload.growth.cc?.tcLog ?? 0);
    pushRow('opond', 'excluded_count', payload.opondSummary.excludedCount ?? 0, payload.opondSummary.payPendingQueueCount ?? 0, payload.opondRuleVersion);

    for (const r of payload.pickUfi) {
      pushRow('pick_ufi', r.term, r.globalPrevalencePct, r.territorialConcentrationPct, r.topRegionLq ?? '');
    }
    for (const cell of payload.macroGeo.cells || []) {
      pushRow('macro_geo', cell.regionKey, cell.ufCount, cell.sharePct, cell.suppressed ? 'suppressed' : 'k_ok');
    }
    for (const s of payload.series) {
      pushRow('series_daily', s.date, s.ufCount ?? 0, s.usersCount ?? 0, s.manifestHash || '');
    }

    return {
      format: 'csv',
      filename: `joubipick-cip-analytics-${generatedAt.slice(0, 10)}.csv`,
      mimeType: 'text/csv;charset=utf-8',
      manifestHash,
      content: lines.join('\n')
    };
  }

  const finalObj = { ...payload, manifestHash };
  return {
    format: 'json',
    filename: `joubipick-cip-analytics-${generatedAt.slice(0, 10)}.json`,
    mimeType: 'application/json;charset=utf-8',
    manifestHash,
    content: JSON.stringify(finalObj, null, 2)
  };
}
