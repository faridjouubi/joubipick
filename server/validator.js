import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CONTROL_SYMBOL,
  CONTROL_STATES,
  DEFAULT_CALIBRATION,
  clamp01,
  normalizeAtomicTerm,
  enforceMaxAtomicTags,
  collectAtomicTagsByDimension,
  loadMasterSchema,
  computeDimensionalScoresFromK,
  evaluateSetAndSingularity,
  createAuditLogEntry,
  runPreIngestGate,
  applyControlIntegrityState,
  sanitizeIduForPublicOutput,
  matchesDiffusionScope,
  executeResearchStudioQuery
} from './compliance.js';

export {
  CONTROL_SYMBOL,
  CONTROL_STATES,
  DEFAULT_CALIBRATION,
  clamp01,
  normalizeAtomicTerm,
  enforceMaxAtomicTags,
  collectAtomicTagsByDimension,
  loadMasterSchema,
  computeDimensionalScoresFromK,
  evaluateSetAndSingularity,
  createAuditLogEntry,
  runPreIngestGate,
  applyControlIntegrityState,
  sanitizeIduForPublicOutput,
  matchesDiffusionScope,
  executeResearchStudioQuery
} from './compliance.js';

import { computeCommission, computeValuation, round4 } from './economics.js';

export {
  computePond,
  computeOmega,
  computeBaseJpk,
  computeExcellenceGate,
  computeSingularity,
  computeMarketScale,
  computeUniverseDynamics,
  computeJpk,
  computePhotoValueUsd,
  computeCommission,
  computeLicenseTiers,
  computeValuation
} from './economics.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_CONFIG_PATH = path.join(__dirname, 'config', 'economics.json');

export function loadEconomicsConfig(customPath = DEFAULT_CONFIG_PATH) {
  const raw = fs.readFileSync(customPath, 'utf-8');
  return JSON.parse(raw);
}

/**
 * Normaliza etiquetas ponderadas aplicando el tope maxAtomicTagsPerIdu (180 por defecto).
 */
export function normalizeWeightedTags(rawTags = [], maxAtomicTagsPerIdu = DEFAULT_CALIBRATION.maxAtomicTagsPerIdu) {
  return enforceMaxAtomicTags(rawTags, maxAtomicTagsPerIdu).tags;
}

/**
 * Sanitiza geografía: NUNCA expone coordenadas exactas ni datos sensibles.
 * Mantiene reservedData.geoExact = null y conserva solo ubicación macro.
 */
export function sanitizePublicGeography(rawGeo = {}) {
  const macro = rawGeo?.macro && typeof rawGeo.macro === 'object' ? rawGeo.macro : {};
  const cleanPart = (val) => (typeof val === 'string' && val.trim().length > 0 ? val.trim() : null);
  const roundMacro = (val) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
  };
  const lat = roundMacro(macro.lat);
  const lng = roundMacro(macro.lng);

  return {
    macro: {
      pais: cleanPart(macro.pais),
      region: cleanPart(macro.region),
      ciudad: cleanPart(macro.ciudad),
      sector: cleanPart(macro.sector),
      ...(lat !== null && lng !== null ? { lat, lng } : {}),
      ...(cleanPart(macro.source) ? { source: cleanPart(macro.source) } : {})
    },
    es_espacio_publico: Boolean(rawGeo?.es_espacio_publico),
    reservedData: { geoExact: null }
  };
}

/**
 * Calcula Omega (Ω) y determina disponibilidad según la 6ta dimensión (& control:
 * verificado | retirado_anonimizado | cuarentena_judicial, o umbral numérico).
 */
export function evaluateDimensions(rawDims = {}, normalizedTags = [], config, options = {}) {
  const weights = config.dimensions.weights;
  const lambda = Number(config.dimensions.controlPenaltyLambda ?? 2.0);
  const blockThreshold = Number(config.dimensions.controlBlockThreshold ?? 0.5);
  const minTechForGrowth = Number(config.dimensions.minTechnicalForGrowth ?? 0.35);
  const antiCheatOmegaCap = Number(config.dimensions.antiCheatOmegaCap ?? 0.5);
  const maxTags = Number(options.maxAtomicTagsPerIdu ?? DEFAULT_CALIBRATION.maxAtomicTagsPerIdu);
  const controlState = options.controlState || 'verificado';

  if (!CONTROL_STATES.includes(controlState)) {
    throw new Error(`Estado de control inválido: ${controlState}`);
  }

  const d = {
    social: clamp01(rawDims.social),
    tecnica: clamp01(rawDims.tecnica),
    artistica: clamp01(rawDims.artistica),
    comercial: clamp01(rawDims.comercial),
    cultural: clamp01(rawDims.cultural),
    control: clamp01(rawDims.control ?? rawDims.opond ?? rawDims.otra)
  };

  const weightedSum =
    (weights.social ?? 0.15) * d.social +
    (weights.tecnica ?? 0.25) * d.tecnica +
    (weights.artistica ?? 0.25) * d.artistica +
    (weights.comercial ?? 0.15) * d.comercial +
    (weights.cultural ?? 0.20) * d.cultural;

  const rawOmega = weightedSum - lambda * d.control;
  const technicalCapApplied = d.tecnica < minTechForGrowth && rawOmega > antiCheatOmegaCap;
  const cappedOmega = d.tecnica < minTechForGrowth ? Math.min(rawOmega, antiCheatOmegaCap) : rawOmega;
  const omega = Number(Math.max(0, cappedOmega).toFixed(6));

  const cappedTags = Array.isArray(normalizedTags) ? normalizedTags.slice(0, maxTags) : [];
  const isUncategorizable = cappedTags.length === 0;
  const exceedsMaxAtomicTags = Array.isArray(normalizedTags) && normalizedTags.length > maxTags;
  const isControlStateBlocked = controlState !== 'verificado';
  const isBlocked = isControlStateBlocked || d.control > blockThreshold || isUncategorizable || exceedsMaxAtomicTags || omega <= 0;

  let blockedReason = null;
  if (isBlocked) {
    if (controlState === 'cuarentena_judicial') blockedReason = 'cuarentena_judicial';
    else if (controlState === 'retirado_anonimizado') blockedReason = 'retirado_anonimizado';
    else if (exceedsMaxAtomicTags) blockedReason = 'max_atomic_tags_exceeded';
    else if (isUncategorizable) blockedReason = 'sin_etiquetas_validas';
    else if (d.control > blockThreshold) blockedReason = 'control_umbral_excedido';
    else blockedReason = 'puntaje_insuficiente';
  }

  return {
    dimensions: d,
    omega,
    technicalCapApplied,
    control: { symbol: CONTROL_SYMBOL, state: controlState },
    available: !isBlocked,
    blockedReason
  };
}

/**
 * Comisión dinámica de la transacción. Delega en el núcleo económico
 * (tramos marginales, sin reparto fijo 85/15).
 * Devuelve montos brutos/netos sin exponer porcentajes en la UI.
 */
export function computeDynamicSettlement(grossAmountUsd, activeUsers = 1, config) {
  const gross = Math.max(0, Number(grossAmountUsd) || 0);
  const fee = computeCommission(gross, config);

  return {
    grossAmountUsd: round4(gross),
    netAuthorAmountUsd: round4(gross - fee),
    _internalFeeUsd: fee
  };
}

/**
 * Precios por licencia calculados soberanamente en servidor.
 * Entrada: Ω, Kc (similares), usuarios activos y archivos publicados.
 * Salida: JPK, VF en USDT y los tres niveles de licencia con su comisión.
 */
export function computeLicensePrices(
  { omega, available, clusterKc = 1, activeUsers = 1, totalImages = 0 },
  config
) {
  if (!available || !(Number(omega) > 0)) {
    return {
      available: false,
      licenses: {
        contemplativa: null,
        parcial: null,
        total: null
      }
    };
  }

  const valuation = computeValuation(
    {
      omega: Number(omega),
      clusterKc,
      users: activeUsers,
      images: totalImages
    },
    config
  );

  return {
    available: true,
    baseJpk: valuation.baseJpk,
    baseVfUsd: valuation.baseVfUsd,
    growthFactor: valuation.growthFactor,
    dilutionFactor: valuation.dilutionFactor,
    jpk: valuation.jpk,
    vfUsd: valuation.vfUsd,
    singularity: valuation.singularity,
    marketScale: valuation.marketScale,
    licenses: valuation.licenses
  };
}
