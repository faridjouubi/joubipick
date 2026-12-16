/**
 * Coherencia de origen de medio, calidad de imagen (HD+ / HD / STD / REG),
 * asignación de Marco Verde y valoración económica (Ajustes 1 + 2 + 3).
 */
import { classifyImageQualityTier } from '../services/deviceVault.js';

const VALID_MEDIA_TYPES = new Set([
  'fotografia',
  'ilustracion',
  'grafico',
  'documento',
  'captura',
  'generada_ia'
]);

/**
 * Normaliza `tipo_medio` preservando guion bajo (`generada_ia`).
 * @param {string} raw
 * @returns {string}
 */
export function normalizeMediaType(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (!cleaned) return '';
  if (VALID_MEDIA_TYPES.has(cleaned)) return cleaned;
  if (cleaned === 'ai' || cleaned === 'ia' || cleaned === 'sintetica' || cleaned === 'generada') {
    return 'generada_ia';
  }
  if (cleaned === 'foto' || cleaned === 'photo') return 'fotografia';
  if (cleaned === 'screenshot') return 'captura';
  return '';
}

function extractNormalizedTagSet(tags = []) {
  const out = new Set();
  for (const entry of Array.isArray(tags) ? tags : []) {
    const rawTerm = typeof entry === 'string'
      ? entry
      : (entry?.termino ?? entry?.term ?? entry?.label ?? '');
    const cleaned = String(rawTerm || '')
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    if (!cleaned) continue;
    for (const part of cleaned.split(/[^a-z0-9_]+/)) {
      if (part) out.add(part);
    }
  }
  return out;
}

/**
 * Detecta el origen del medio combinando `sourceMetadata.mediaType` y respaldo en etiquetas atómicas.
 * @param {object|null|undefined} item
 */
export function detectContentOrigin(item = {}) {
  const src = item?.sourceMetadata || {};
  let mediaType = normalizeMediaType(src.mediaType || '');
  const tagSet = extractNormalizedTagSet(item?.tags);
  const hasOwnExifGps = String(item?.geografia?.macro?.source || '') === 'exif_imagen';
  const hasAiMarkers = (tagSet.has('generada') && tagSet.has('ia'))
    || tagSet.has('generada_ia')
    || tagSet.has('midjourney')
    || tagSet.has('dalle')
    || tagSet.has('stablediffusion');

  // Si un análisis previo guardó tipo_medio vacío por normalización o etiqueta genérica, inferir desde etiquetas
  if (!mediaType || (mediaType === 'fotografia' && hasAiMarkers && !hasOwnExifGps)) {
    if (hasAiMarkers) {
      mediaType = 'generada_ia';
    } else if (!mediaType) {
      if ((tagSet.has('captura') || tagSet.has('screenshot')) && !hasOwnExifGps) {
        mediaType = 'captura';
      } else if (
        tagSet.has('ilustracion')
        || tagSet.has('anime')
        || tagSet.has('animacion')
        || tagSet.has('caricatura')
        || tagSet.has('comic')
        || tagSet.has('dibujo')
        || tagSet.has('vector')
        || tagSet.has('render')
      ) {
        mediaType = 'ilustracion';
      } else if (
        tagSet.has('documento')
        || tagSet.has('factura')
        || tagSet.has('recibo')
        || tagSet.has('plano')
        || tagSet.has('diagrama')
        || tagSet.has('esquema')
      ) {
        mediaType = 'documento';
      } else if (tagSet.has('grafico') || tagSet.has('infografia') || tagSet.has('logo')) {
        mediaType = 'grafico';
      } else {
        mediaType = 'fotografia';
      }
    }
  }

  return {
    mediaType,
    isSyntheticOrNonPhoto: mediaType !== 'fotografia',
    isAiGenerated: mediaType === 'generada_ia',
    isCameraVerified: Boolean(src.fromCamera || hasOwnExifGps)
  };
}

/**
 * Regla estricta del Marco Verde en el mosaico (Ajuste 1 + Ajuste 3):
 * Exige Ω >= 0.75, análisis Gemini IA completado, calidad HD o HD+, y ser fotografía real.
 * @param {object|null|undefined} item
 * @returns {boolean}
 */
export function isEligibleForGreenFrame(item = {}) {
  if (!item) return false;
  const src = item.sourceMetadata || {};
  if (Number(item.omega ?? 0) < 0.75) return false;
  if (!src.aiAnalyzedAt) return false;
  const { tier } = classifyImageQualityTier(item);
  if (tier !== 'HD' && tier !== 'HD+') return false;
  const origin = detectContentOrigin(item);
  if (origin.isSyntheticOrNonPhoto) return false;
  return true;
}

/**
 * Aplica alineación congruente entre calidad física (REG/STD/HD/HD+), tipo de medio
 * y cálculo final de dimensiones, Ω, JPK y VF (Ajustes 2 + 3).
 */
export function applyQualityValuationAlignment({
  dimensions = {},
  technicalBreakdown = null,
  technicalCapApplied = false,
  mediaType = '',
  tags = [],
  sourceMetadata = null,
  geografia = null
} = {}) {
  const dims = {
    social: Number(dimensions.social ?? 0),
    tecnica: Number(dimensions.tecnica ?? 0.5),
    artistica: Number(dimensions.artistica ?? 0.5),
    comercial: Number(dimensions.comercial ?? 0),
    cultural: Number(dimensions.cultural ?? 0),
    control: Number(dimensions.control ?? dimensions.opond ?? 0)
  };

  const { tier } = classifyImageQualityTier({
    dimensions: dims,
    technicalBreakdown,
    technicalCapApplied
  });
  const origin = detectContentOrigin({
    sourceMetadata: { ...(sourceMetadata || {}), mediaType: mediaType || sourceMetadata?.mediaType || '' },
    tags,
    geografia
  });

  let alignmentApplied = false;
  if (tier === 'REG' && dims.comercial > 0.40) {
    dims.comercial = 0.40;
    alignmentApplied = true;
  }
  if ((origin.mediaType === 'generada_ia' || origin.mediaType === 'captura') && dims.comercial > 0.45) {
    dims.comercial = 0.45;
    alignmentApplied = true;
  }

  const weightedSum = 0.15 * dims.social
    + 0.25 * dims.tecnica
    + 0.25 * dims.artistica
    + 0.15 * dims.comercial
    + 0.20 * dims.cultural;
  const rawOmega = weightedSum - 2.0 * dims.control;
  let cappedOmega = rawOmega;

  if (dims.tecnica < 0.35 && cappedOmega > 0.50) {
    cappedOmega = 0.50;
  }
  if (tier === 'REG' && cappedOmega > 0.62) {
    cappedOmega = 0.62;
    alignmentApplied = true;
  }
  if ((origin.mediaType === 'generada_ia' || origin.mediaType === 'captura') && cappedOmega > 0.65) {
    cappedOmega = 0.65;
    alignmentApplied = true;
  }

  const omega = Number(Math.max(0, cappedOmega).toFixed(4));
  const jpk = Number((25 * Math.pow(omega, 1.5)).toFixed(2));
  const vfUsd = jpk;

  return {
    dimensions: dims,
    omega,
    jpk,
    vfUsd,
    qualityTier: tier,
    origin,
    alignmentApplied
  };
}

/**
 * Realinea UFs de usuario ya persistidas en bóveda local si presentan desajuste
 * previo entre categoría REG / medio sintético y valoración Ω/VF.
 * @param {object} raw
 * @returns {object}
 */
export function realignStoredUserItem(raw) {
  if (!raw || typeof raw !== 'object' || !raw.isUserUpload || !raw.technicalBreakdown) {
    return raw;
  }
  const aligned = applyQualityValuationAlignment({
    dimensions: raw.dimensions || {},
    technicalBreakdown: raw.technicalBreakdown,
    technicalCapApplied: Boolean(raw.technicalCapApplied),
    mediaType: raw.sourceMetadata?.mediaType || '',
    tags: raw.tags || [],
    sourceMetadata: raw.sourceMetadata || null,
    geografia: raw.geografia || null
  });

  const prevComercial = Number(raw.dimensions?.comercial ?? 0);
  const prevOmega = Number(raw.omega ?? 0);
  const prevMediaType = normalizeMediaType(raw.sourceMetadata?.mediaType || '');
  const needsUpdate = aligned.alignmentApplied
    || aligned.dimensions.comercial !== prevComercial
    || Math.abs(aligned.omega - prevOmega) > 0.0005
    || (!prevMediaType && aligned.origin.isSyntheticOrNonPhoto);

  if (!needsUpdate) return raw;

  const exclusiveLocked = Boolean(raw.exclusiveLocked || raw.hasPriorNonExclusiveSale || raw.exclusiveSold);
  const prevLicenses = raw.licenses || {};

  return {
    ...raw,
    dimensions: aligned.dimensions,
    omega: aligned.omega,
    jpk: aligned.jpk,
    vfUsd: aligned.vfUsd,
    available: aligned.dimensions.control <= 0.5 && aligned.omega > 0,
    licenses: {
      ...prevLicenses,
      total: {
        ...(prevLicenses.total || {}),
        priceUsd: aligned.vfUsd,
        available: prevLicenses.total ? Boolean(prevLicenses.total.available && !exclusiveLocked) : !exclusiveLocked
      },
      parcial: {
        ...(prevLicenses.parcial || {}),
        priceUsd: Number((aligned.vfUsd * 0.09).toFixed(4)),
        available: !raw.exclusiveSold
      },
      contemplativa: {
        ...(prevLicenses.contemplativa || {}),
        priceUsd: Number((aligned.vfUsd * 0.005).toFixed(4)),
        available: !raw.exclusiveSold
      }
    },
    sourceMetadata: {
      ...(raw.sourceMetadata || {}),
      mediaType: prevMediaType || aligned.origin.mediaType
    }
  };
}

const NON_PHOTO_WARNING_SPECS = Object.freeze({
  generada_ia: {
    shortPill: 'IA · No foto',
    label: 'Generada por IA',
    pillBg: '#C2410C',
    pillText: '#FFFFFF',
    bannerBg: '#FFF7ED',
    bannerBorder: '#EA580C',
    bannerText: '#9A3412',
    message: 'Contenido generado por IA · No corresponde a una fotografía de la realidad ni registro óptico de cámara.'
  },
  ilustracion: {
    shortPill: 'Ilustración',
    label: 'Ilustración / Animación',
    pillBg: '#B45309',
    pillText: '#FFFFFF',
    bannerBg: '#FEF3C7',
    bannerBorder: '#D97706',
    bannerText: '#78350F',
    message: 'Contenido no fotográfico (ilustración o animación) · No corresponde a una fotografía de la realidad.'
  },
  captura: {
    shortPill: 'Captura',
    label: 'Captura de pantalla',
    pillBg: '#B45309',
    pillText: '#FFFFFF',
    bannerBg: '#FEF3C7',
    bannerBorder: '#D97706',
    bannerText: '#78350F',
    message: 'Captura de pantalla · No corresponde a una fotografía de la realidad ni captura óptica directa.'
  },
  grafico: {
    shortPill: 'Gráfico',
    label: 'Gráfico / Diseño',
    pillBg: '#B45309',
    pillText: '#FFFFFF',
    bannerBg: '#FEF3C7',
    bannerBorder: '#D97706',
    bannerText: '#78350F',
    message: 'Archivo gráfico o diseño digital · No corresponde a una fotografía de la realidad.'
  },
  documento: {
    shortPill: 'Documento',
    label: 'Documento / Esquema',
    pillBg: '#B45309',
    pillText: '#FFFFFF',
    bannerBg: '#FEF3C7',
    bannerBorder: '#D97706',
    bannerText: '#78350F',
    message: 'Documento o esquema digital · No corresponde a una fotografía escénica de la realidad.'
  }
});

/**
 * Metadatos visuales de advertencia para toda UF que no corresponda a fotografía real.
 * Retorna `null` si el origen es fotografía real.
 * @param {object|null|undefined} item
 */
export function getNonPhotoWarningMeta(item = {}) {
  if (!item) return null;
  const origin = detectContentOrigin(item);
  if (!origin.isSyntheticOrNonPhoto) return null;
  const spec = NON_PHOTO_WARNING_SPECS[origin.mediaType] || NON_PHOTO_WARNING_SPECS.ilustracion;
  return {
    mediaType: origin.mediaType,
    ...spec
  };
}
