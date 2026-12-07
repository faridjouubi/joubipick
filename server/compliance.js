import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_MASTER_SCHEMA_PATH = path.resolve(__dirname, '..', 'data', 'joubipick-master-schema-v1.0.0.ndjson');

export const CONTROL_SYMBOL = '&';
export const CONTROL_STATES = Object.freeze([
  'verificado',
  'retirado_anonimizado',
  'cuarentena_judicial'
]);

export const VISIBILITY_SCOPES = Object.freeze([
  'global_out_of_locality',
  'own_locality_only',
  'local_commercial_promo'
]);

export const DEFAULT_CALIBRATION = Object.freeze({
  ruleSetVersion: 'v1.0.0',
  maxAtomicTagsPerIdu: 180,
  dimensionalThresholdsK: {
    social: { symbol: '*', K: 42 },
    tecnica: { symbol: '/', K: 30 },
    artistica: { symbol: '+', K: 24 },
    comercial: { symbol: '$', K: 22 },
    cultural: { symbol: '#', K: 20 }
  },
  atomicSetMatchThreshold: 5
});

export function clamp01(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(1, num));
}

/**
 * Normaliza a término atómico simple:
 * - minúsculas (a-z0-9)
 * - sin tildes / diacríticos
 * - sin guiones bajos (_), guiones (-) ni frases compuestas
 */
export function normalizeAtomicTerm(rawTerm) {
  if (typeof rawTerm !== 'string') return null;
  const trimmed = rawTerm.trim();
  if (!trimmed || /[\s_-]/.test(trimmed)) return null;

  const cleaned = trimmed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (!cleaned || !/^[a-z0-9]+$/.test(cleaned)) return null;
  return cleaned;
}

/**
 * Aplica el tope máximo maxAtomicTagsPerIdu (180 por defecto) a una lista de etiquetas atómicas.
 * En modo strict=true rechaza cuando las etiquetas únicas válidas superan el máximo.
 */
export function enforceMaxAtomicTags(rawTags = [], maxAtomicTagsPerIdu = 180, { strict = false } = {}) {
  const limit = Math.max(1, Number(maxAtomicTagsPerIdu) || 180);
  if (!Array.isArray(rawTags)) {
    return { valid: true, tags: [], rawCount: 0, maxAtomicTagsPerIdu: limit, exceedsLimit: false };
  }

  const map = new Map();
  for (const item of rawTags) {
    const term = typeof item === 'string'
      ? normalizeAtomicTerm(item)
      : normalizeAtomicTerm(item?.termino);
    if (!term) continue;

    const rawWeight = typeof item === 'object' && item !== null && item.peso !== undefined ? item.peso : 0.5;
    const peso = Number(clamp01(rawWeight).toFixed(4));
    const prev = map.get(term);
    if (!prev || peso > prev.peso) {
      map.set(term, { termino: term, peso });
    }
  }

  const uniqueTags = Array.from(map.values());
  const exceedsLimit = uniqueTags.length > limit;

  if (strict && exceedsLimit) {
    return {
      valid: false,
      error: 'max_atomic_tags_exceeded',
      tags: uniqueTags.slice(0, limit),
      rawCount: uniqueTags.length,
      maxAtomicTagsPerIdu: limit,
      exceedsLimit: true
    };
  }

  return {
    valid: true,
    tags: uniqueTags.slice(0, limit),
    rawCount: uniqueTags.length,
    maxAtomicTagsPerIdu: limit,
    exceedsLimit
  };
}

/**
 * Aplana atomicTagsByDimension respetando unicidad y el tope maxAtomicTagsPerIdu (180).
 */
export function collectAtomicTagsByDimension(atomicTagsByDimension = {}, maxAtomicTagsPerIdu = 180, { strict = false } = {}) {
  const dims = ['social', 'tecnica', 'artistica', 'comercial', 'cultural'];
  const uniqueAll = new Set();
  const normalizedByDim = {};

  for (const dim of dims) {
    const list = Array.isArray(atomicTagsByDimension[dim]) ? atomicTagsByDimension[dim] : [];
    const dimSeen = new Set();
    normalizedByDim[dim] = [];
    for (const raw of list) {
      const term = normalizeAtomicTerm(typeof raw === 'string' ? raw : raw?.termino);
      if (!term || dimSeen.has(term)) continue;
      dimSeen.add(term);
      uniqueAll.add(term);
      normalizedByDim[dim].push(term);
    }
  }

  const totalUniqueCount = uniqueAll.size;
  const exceedsLimit = totalUniqueCount > maxAtomicTagsPerIdu;

  if (strict && exceedsLimit) {
    return {
      valid: false,
      error: 'max_atomic_tags_exceeded',
      totalUniqueCount,
      maxAtomicTagsPerIdu,
      exceedsLimit: true,
      atomicTagsByDimension: normalizedByDim,
      uniqueTags: Array.from(uniqueAll).slice(0, maxAtomicTagsPerIdu)
    };
  }

  return {
    valid: !exceedsLimit,
    totalUniqueCount: Math.min(totalUniqueCount, maxAtomicTagsPerIdu),
    rawUniqueCount: totalUniqueCount,
    maxAtomicTagsPerIdu,
    exceedsLimit,
    atomicTagsByDimension: normalizedByDim,
    uniqueTags: Array.from(uniqueAll).slice(0, maxAtomicTagsPerIdu)
  };
}

/**
 * Carga y clasifica el archivo maestro NDJSON v1.0.0.
 */
export function loadMasterSchema(schemaPath = DEFAULT_MASTER_SCHEMA_PATH) {
  const raw = fs.readFileSync(schemaPath, 'utf-8');
  const lines = raw.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const records = lines.map(line => JSON.parse(line));

  const calibrationConfig = records.find(r => r.recordType === 'system_calibration_config') || DEFAULT_CALIBRATION;
  const moderationPolicy = records.find(r => r.recordType === 'compliance_moderation_policy') || null;
  const diffusionProfiles = records.filter(r => r.recordType === 'user_diffusion_profile');
  const researchStudio = records.find(r => r.recordType === 'enterprise_research_studio') || null;
  const collectionsAndSets = records.filter(r => r.recordType === 'collection_and_set');
  const iduRecords = records.filter(r => r.recordType === 'idu_record');

  return {
    ruleSetVersion: calibrationConfig.ruleSetVersion || 'v1.0.0',
    calibrationConfig,
    moderationPolicy,
    diffusionProfiles,
    researchStudio,
    collectionsAndSets,
    iduRecords,
    rawRecords: records
  };
}

/**
 * Calcula POND_i = min(1, n / K) por dimensión (POND*, POND/, POND+, POND$, POND#) usando dimensionalThresholdsK.
 */
export function computeDimensionalScoresFromK(atomicTagsByDimension = {}, calibrationConfig = DEFAULT_CALIBRATION) {
  const thresholds = calibrationConfig.dimensionalThresholdsK || DEFAULT_CALIBRATION.dimensionalThresholdsK;
  const scores = {};

  for (const [dim, cfg] of Object.entries(thresholds)) {
    const list = Array.isArray(atomicTagsByDimension[dim]) ? atomicTagsByDimension[dim] : [];
    const k = Math.max(1, Number(cfg?.K) || 20);
    scores[dim] = Number(Math.min(1, list.length / k).toFixed(2));
  }

  return scores;
}

/**
 * Verifica coincidencia de conjuntos (threshold = 5 etiquetas atómicas)
 * o vínculo explícito por iduId/setId, y aplica la regla de Singularidad
 * independiente del estado de control (&).
 */
export function evaluateSetAndSingularity(uniqueTags = [], existingSets = [], threshold = 5, iduId = null) {
  const tagSet = new Set(uniqueTags);
  let matchedSet = null;
  let maxSharedTokens = [];

  for (const s of existingSets) {
    const shared = (s.sharedAtomicTokens || []).filter(t => tagSet.has(t));
    const explicitMember = iduId && Array.isArray(s.iduIds) && s.iduIds.includes(iduId);
    if (shared.length >= threshold && shared.length > maxSharedTokens.length) {
      matchedSet = s;
      maxSharedTokens = shared;
    } else if (!matchedSet && explicitMember) {
      matchedSet = s;
      maxSharedTokens = s.sharedAtomicTokens || [];
    }
  }

  const belongsToAnySet = matchedSet !== null;
  return {
    belongsToAnySet,
    highSingularityByUnsetStatus: !belongsToAnySet,
    matchedSetId: matchedSet ? matchedSet.setId : null,
    sharedTokenCount: maxSharedTokens.length,
    sharedAtomicTokens: maxSharedTokens
  };
}

/**
 * Crea entrada inmutable de auditoría según stage 3 (immutable_audit_log).
 */
export function createAuditLogEntry({ triggerSource, actionTaken, iduId = null, state = null, ruleSetVersion = 'v1.0.0' }) {
  const timestamp = new Date().toISOString();
  const incidentId = `inc_${crypto.randomUUID()}`;
  const payload = `${incidentId}|${triggerSource}|${actionTaken}|${iduId || ''}|${state || ''}|${timestamp}|${ruleSetVersion}`;
  const auditSignature = crypto.createHash('sha256').update(payload).digest('hex');

  return {
    incidentId,
    triggerSource,
    actionTaken,
    iduId,
    controlState: state,
    timestamp,
    ruleSetVersion,
    auditSignature
  };
}

/**
 * Compuerta previa a la ingesta (stage 1: pre_ingest_gate).
 * Detecta ausencia de consentimiento adulto o actos prohibidos (tolerancia cero).
 */
export function runPreIngestGate(payload = {}, moderationPolicy = null) {
  const prohibitedList = moderationPolicy?.zeroTolerancePolicy?.prohibitedActs || [
    'human_trafficking',
    'child_sexual_exploitation',
    'severe_illegal_acts'
  ];

  const detectedActs = Array.isArray(payload.detectedProhibitedActs)
    ? payload.detectedProhibitedActs.filter(a => prohibitedList.includes(a))
    : [];

  if (payload.safetyClassification && prohibitedList.includes(payload.safetyClassification)) {
    if (!detectedActs.includes(payload.safetyClassification)) {
      detectedActs.push(payload.safetyClassification);
    }
  }

  if (detectedActs.length > 0) {
    const auditLog = createAuditLogEntry({
      triggerSource: 'pre_ingest_gate_ai_safety',
      actionTaken: 'immediate_pre_ingest_block_and_quarantine',
      iduId: payload.iduId || null,
      state: 'cuarentena_judicial'
    });
    return {
      allowed: false,
      controlState: 'cuarentena_judicial',
      reason: 'zero_tolerance_prohibited_act',
      detectedActs,
      commercialMonetizationAllowed: false,
      auditLog
    };
  }

  if (payload.adultLegalConsentConfirmed !== true) {
    return {
      allowed: false,
      controlState: null,
      reason: 'adult_legal_consent_required',
      commercialMonetizationAllowed: false,
      auditLog: createAuditLogEntry({
        triggerSource: 'pre_ingest_gate_consent',
        actionTaken: 'rejected_missing_adult_consent',
        iduId: payload.iduId || null
      })
    };
  }

  return {
    allowed: true,
    controlState: 'verificado',
    reason: null,
    commercialMonetizationAllowed: true,
    auditLog: null
  };
}

/**
 * Aplica uno de los 3 estados canónicos de Control / Integridad (&):
 * - verificado
 * - retirado_anonimizado
 * - cuarentena_judicial
 */
export function applyControlIntegrityState(record, nextState, { triggerSource = 'moderation_pipeline', ruleSetVersion = 'v1.0.0' } = {}) {
  if (!CONTROL_STATES.includes(nextState)) {
    throw new Error(`Estado de control inválido: ${nextState}`);
  }

  const updated = structuredClone(record);
  updated.reservedData = { geoExact: null };
  updated.publicData = updated.publicData || {};
  updated.publicData.control = { symbol: CONTROL_SYMBOL, state: nextState };

  // La singularidad por pertenencia a conjuntos permanece independiente de &
  if (typeof updated.publicData.belongsToAnySet === 'boolean') {
    updated.publicData.highSingularityByUnsetStatus = !updated.publicData.belongsToAnySet;
  }

  if (nextState === 'verificado') {
    updated.binaryPublicAccess = true;
    updated.commercialAnalyticsAccess = true;
    updated.commercialMonetizationAllowed = true;
    updated.available = true;
  } else if (nextState === 'retirado_anonimizado') {
    updated.binaryPublicAccess = false;
    updated.commercialAnalyticsAccess = false;
    updated.commercialMonetizationAllowed = false;
    updated.available = false;
    updated.thumbnailUrl = null;
    updated.mediaUrl = null;
    updated.userId = null;
    updated.authorId = null;
    updated.userIdPurged = true;
    updated.geoExactPurged = true;
    updated.macroStatsAllowedWithKAnonymity = true;
    updated.kAnonymityMinBucket = 5;
  } else if (nextState === 'cuarentena_judicial') {
    updated.binaryPublicAccess = false;
    updated.commercialAnalyticsAccess = false;
    updated.commercialMonetizationAllowed = false;
    updated.available = false;
    updated.thumbnailUrl = null;
    updated.mediaUrl = null;
    updated.quarantineRetention = {
      binaryPublicAccess: false,
      commercialAnalyticsAccess: false,
      evidencePreserved: ['cryptographic_hash', 'timestamp', 'network_session_metadata'],
      allowedRoles: ['AUD', 'judicial_authority'],
      evidenceHash: updated.evidenceHash || crypto.createHash('sha256').update(String(updated.iduId || updated.id || Date.now())).digest('hex'),
      preservedAt: new Date().toISOString()
    };
  }

  const auditLog = createAuditLogEntry({
    triggerSource,
    actionTaken: `control_state_${nextState}`,
    iduId: updated.iduId || updated.id || null,
    state: nextState,
    ruleSetVersion
  });

  return { record: updated, auditLog };
}

/**
 * Sanitiza un registro IDU para salida pública o comercial:
 * - reservedData.geoExact SIEMPRE es null
 * - Si & !== 'verificado', oculta binarios y bloquea disponibilidad comercial
 */
export function sanitizeIduForPublicOutput(record) {
  const controlState = record?.publicData?.control?.state || record?.controlState || 'verificado';
  const isVerified = controlState === 'verificado';
  const belongsToAnySet = typeof record?.publicData?.belongsToAnySet === 'boolean'
    ? record.publicData.belongsToAnySet
    : Boolean(record?.belongsToAnySet);

  return {
    iduId: record.iduId || record.id,
    collectionId: record.collectionId || null,
    setId: record.setId || null,
    ruleSetVersion: record.ruleSetVersion || 'v1.0.0',
    publicData: {
      geoMacro: record.publicData?.geoMacro || record.geografia?.macro || 'pendiente-confirmacion-usuario',
      belongsToAnySet,
      highSingularityByUnsetStatus: !belongsToAnySet,
      control: {
        symbol: CONTROL_SYMBOL,
        state: controlState
      },
      binaryPublicAccess: isVerified,
      atomicTagsCount: record.publicData?.atomicTagsCount ?? record.atomicTagsCount ?? 0,
      atomicTagsByDimension: record.publicData?.atomicTagsByDimension || {},
      scores: record.publicData?.scores || record.dimensions || {}
    },
    reservedData: {
      geoExact: null
    }
  };
}

/**
 * Evalúa si un registro cumple las reglas de visibilidad territorial (diffusionSettings).
 */
export function matchesDiffusionScope(record, viewer = {}) {
  const scope = record.diffusionSettings?.visibilityScope || 'global_out_of_locality';
  const ownerSector = record.diffusionSettings?.ownLocalitySector || record.publicData?.geoMacro?.sector || null;
  const viewerSector = viewer.sector || null;

  if (scope === 'own_locality_only') {
    if (!viewerSector || !ownerSector) return false;
    return viewerSector.toLowerCase() === ownerSector.toLowerCase();
  }
  if (scope === 'local_commercial_promo') {
    if (!viewerSector || !ownerSector) return true;
    return viewerSector.toLowerCase() === ownerSector.toLowerCase();
  }
  return true;
}

/**
 * Ejecuta una consulta en el módulo Enterprise & Research Studio (/enterprise/research-studio).
 * Garantiza exposeGeoExact: false, k-anonimato >= 5, exclusión de cuarentena_judicial y trazabilidad.
 */
export function executeResearchStudioQuery(records = [], params = {}, studioConfig = null) {
  const allowedRoles = studioConfig?.accessRoles || ['PP', 'PE_dataConfirmed', 'ADM', 'AUD', 'PROTOCOLO_JUDICIAL'];
  const role = params.role;

  if (!allowedRoles.includes(role)) {
    return {
      success: false,
      statusCode: 403,
      error: 'Rol no autorizado para Enterprise & Research Studio'
    };
  }

  const preset = params.presetId && studioConfig?.spatialLabPresets
    ? studioConfig.spatialLabPresets.find(p => p.presetId === params.presetId)
    : null;

  if (preset && Array.isArray(preset.accessLevel) && !preset.accessLevel.includes(role)) {
    return {
      success: false,
      statusCode: 403,
      error: `El rol ${role} no tiene acceso al preset ${preset.presetId}`
    };
  }

  const kMin = Math.max(5, Number(params.kAnonymityMinBucket ?? preset?.kAnonymityMinBucket ?? studioConfig?.privacyGuarantees?.kAnonymityMinBucket ?? 5));
  const targetTags = Array.isArray(params.atomicTags)
    ? params.atomicTags
    : (preset?.atomicTags || []);

  // Excluir SIEMPRE cuarentena_judicial de analítica estándar/comercial
  const eligibleRecords = records.filter(r => {
    const st = r.publicData?.control?.state || r.controlState || 'verificado';
    if (st === 'cuarentena_judicial') return false;
    if (st === 'verificado' || st === 'retirado_anonimizado') {
      if (targetTags.length === 0) return true;
      const byDim = r.publicData?.atomicTagsByDimension || {};
      const flat = Object.values(byDim).flat();
      return targetTags.some(t => flat.includes(t));
    }
    return false;
  });

  // Agrupar por zona macro para aplicar k-anonimato (N >= 5)
  const buckets = new Map();
  for (const rec of eligibleRecords) {
    const geo = typeof rec.publicData?.geoMacro === 'string'
      ? rec.publicData.geoMacro
      : (rec.publicData?.geoMacro?.label || rec.publicData?.geoMacro?.sector || 'pendiente-confirmacion-usuario');
    if (!buckets.has(geo)) buckets.set(geo, []);
    buckets.get(geo).push(rec);
  }

  const anonymizedBuckets = [];
  const suppressedBuckets = [];
  for (const [geoMacro, list] of buckets.entries()) {
    if (list.length >= kMin) {
      const avgScores = { social: 0, tecnica: 0, artistica: 0, comercial: 0, cultural: 0 };
      for (const item of list) {
        const sc = item.publicData?.scores || item.dimensions || {};
        for (const k of Object.keys(avgScores)) {
          avgScores[k] += Number(sc[k] || 0);
        }
      }
      for (const k of Object.keys(avgScores)) {
        avgScores[k] = Number((avgScores[k] / list.length).toFixed(4));
      }
      anonymizedBuckets.push({
        geoMacro,
        count: list.length,
        avgDimensionalScores: avgScores
      });
    } else {
      suppressedBuckets.push({ geoMacro, suppressedCount: list.length, reason: 'below_k_anonymity_threshold' });
    }
  }

  const queryId = `qry_${crypto.randomUUID()}`;
  const auditLog = createAuditLogEntry({
    triggerSource: `research_studio:${role}`,
    actionTaken: preset ? `preset_query:${preset.presetId}` : 'research_studio_query',
    ruleSetVersion: studioConfig?.ruleSetVersion || 'v1.0.0'
  });

  return {
    success: true,
    statusCode: 200,
    queryId,
    ruleSetVersion: studioConfig?.ruleSetVersion || 'v1.0.0',
    exposeGeoExact: false,
    reservedData: { geoExact: null },
    kAnonymityMinBucket: kMin,
    numericalTraceability: {
      totalIduEvaluated: eligibleRecords.length,
      kAnonymizedBucketCount: anonymizedBuckets.length,
      suppressedBucketCount: suppressedBuckets.length,
      setsAssociated: Array.from(new Set(eligibleRecords.map(r => r.setId).filter(Boolean)))
    },
    buckets: anonymizedBuckets,
    suppressedBuckets,
    auditLog
  };
}
