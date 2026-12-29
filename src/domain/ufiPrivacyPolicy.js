/**
 * Política unificada de privacidad y elegibilidad UFI — Centro Integrado de Pensamiento · C.I.P.
 * - Documentos sensibles, OPOND > 0.50, Ω <= 0 y menores identificables: SOLO visibles
 *   para el propietario en su galería local; jamás se publican ni aceptan en el UFI de terceros.
 * - Fotos con personas adultas (`global_out_of_locality` por defecto): ocultas a terceros de la
 *   misma ciudad o dentro del radio configurado (50 km macro por defecto); visibles libremente
 *   para usuarios fuera de esa localidad.
 */

export const DIFFUSION_SCOPE_STORAGE_KEY = 'joubipick_diffusion_scope_v1';
export const DEFAULT_PEOPLE_SHIELD_RADIUS_KM = 50;

export const DIFFUSION_SCOPES = Object.freeze({
  GLOBAL_OUT_OF_LOCALITY: 'global_out_of_locality',
  LOCAL_COMMERCIAL: 'local_commercial_promo',
  PRIVATE_PEOPLE_ONLY: 'private_people_only'
});

const VALID_SCOPES = new Set(Object.values(DIFFUSION_SCOPES));

export const PEOPLE_ATOMIC_TERMS = new Set([
  'persona', 'personas', 'hombre', 'mujer', 'rostro', 'cara', 'retrato',
  'familia', 'pareja', 'selfie', 'nino', 'nina', 'bebe', 'infante', 'joven',
  'adolescente', 'amigo', 'amigos', 'grupo', 'multitud', 'trabajador',
  'estudiante', 'modelo', 'novia', 'novio', 'madre', 'padre', 'hijo', 'hija',
  'senor', 'senora', 'chico', 'chica', 'manifestacion',
  'nadador', 'nadadora', 'banista', 'banistas', 'turista', 'turistas',
  'adulto', 'adultos', 'gente', 'humano', 'humanos', 'obrero', 'obreros',
  'deportista', 'deportistas', 'invitado', 'invitados', 'companero', 'companeros'
]);

function normalizeToken(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function normalizeCityName(raw) {
  return normalizeToken(raw)
    .replace(/^(parroquia|municipio|ciudad de|distrito)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseValidCoordPair(lat, lng) {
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

export function getUserDiffusionScope() {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = String(localStorage.getItem(DIFFUSION_SCOPE_STORAGE_KEY) || '').trim();
      if (VALID_SCOPES.has(raw)) return raw;
    }
  } catch {}
  return DIFFUSION_SCOPES.GLOBAL_OUT_OF_LOCALITY;
}

export function setUserDiffusionScope(scope) {
  const next = VALID_SCOPES.has(scope) ? scope : DIFFUSION_SCOPES.GLOBAL_OUT_OF_LOCALITY;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DIFFUSION_SCOPE_STORAGE_KEY, next);
    }
  } catch {}
  return next;
}

export function detectContainsPeople(item = {}) {
  const src = item?.sourceMetadata || {};
  if (src.containsPeople === true || src.containsMinor === true) return true;

  const tags = Array.isArray(item?.tags) ? item.tags : [];
  for (const t of tags) {
    const term = normalizeToken(typeof t === 'string' ? t : t?.termino);
    if (PEOPLE_ATOMIC_TERMS.has(term)) return true;
  }

  const socialTags = item?.atomicTagsByDimension?.social;
  if (Array.isArray(socialTags)) {
    for (const s of socialTags) {
      if (PEOPLE_ATOMIC_TERMS.has(normalizeToken(s))) return true;
    }
  }
  return false;
}

export function hasCompletedAiSafetyCheck(item = {}) {
  const aiAt = String(item?.sourceMetadata?.aiAnalyzedAt || '').trim();
  return aiAt.length >= 8;
}

export function evaluateUfiPublicationEligibility(
  item = {},
  {
    blockMinorsInUfi = true,
    shieldRadiusKm = DEFAULT_PEOPLE_SHIELD_RADIUS_KM,
    userDiffusionScope,
    requireAiVerification = true
  } = {}
) {
  const src = item?.sourceMetadata || {};
  const dims = item?.dimensions || {};
  const opond = Number(dims.control ?? dims.opond ?? dims.otra ?? 0);
  const omega = Number(item?.omega ?? 0);
  const isSensitiveDoc = Boolean(src.isSensitiveDocument);
  const isExplicitOrGraphic = Boolean(src.isExplicitOrGraphic || src.safetyBlocked);
  const hasThirdPartyWatermark = Boolean(src.hasThirdPartyWatermark);
  const hasGeoExactLeak = item?.geografia?.geoExact != null || item?.reservedData?.geoExact != null;
  const aiVerified = hasCompletedAiSafetyCheck(item);
  const containsMinor = Boolean(src.containsMinor);
  const containsPeople = detectContainsPeople(item);
  const itemScope = item?.diffusionSettings?.visibilityScope;
  const visibilityScope = VALID_SCOPES.has(userDiffusionScope)
    ? userDiffusionScope
    : (VALID_SCOPES.has(itemScope) ? itemScope : DIFFUSION_SCOPES.GLOBAL_OUT_OF_LOCALITY);
  const radius = Math.max(0, Number(shieldRadiusKm ?? DEFAULT_PEOPLE_SHIELD_RADIUS_KM) || 0);

  const base = { containsPeople, containsMinor, isSensitiveDoc, isExplicitOrGraphic, hasThirdPartyWatermark, aiVerified, visibilityScope };

  if (hasGeoExactLeak) {
    return {
      ...base,
      eligible: false,
      reason: 'blocked_geo_exact_leak',
      badgeLabel: 'Bloqueada (geoExact)',
      tone: 'blocked',
      bannerBg: '#FCE8E6',
      bannerBorder: '#D93025',
      bannerText: '#8C1D18',
      message: 'Ubicación exacta detectada; bloqueada por privacidad.',
      technicalMessage: 'Invariante geoExact: null violada; jamás se expone ni publica al UFI.'
    };
  }

  if (isExplicitOrGraphic || isSensitiveDoc || opond > 0.5) {
    return {
      ...base,
      eligible: false,
      reason: 'blocked_sensitive_or_opond',
      badgeLabel: isExplicitOrGraphic
        ? 'Bloqueada (tolerancia cero)'
        : (isSensitiveDoc ? 'Foto privada (documento)' : 'Foto privada (bloqueada)'),
      tone: 'blocked',
      bannerBg: '#FCE8E6',
      bannerBorder: '#D93025',
      bannerText: '#8C1D18',
      message: isExplicitOrGraphic
        ? 'Contenido no permitido en JoubiPick (tolerancia cero OPOND).'
        : (isSensitiveDoc
          ? 'Solo tú puedes ver esta foto; nunca se muestra a otras personas.'
          : 'Guardada solo en tu galería privada; no se muestra a terceros.'),
      technicalMessage: isExplicitOrGraphic
        ? 'Bloqueada por política de tolerancia cero OPOND (contenido explícito, violento o rechazado por filtro de seguridad). Nunca se expone ni se comercializa en el UFI.'
        : (isSensitiveDoc
          ? 'Documento sensible o PII detectado (OPOND > 0.50). Visible solo en tu galería para tu revisión: nunca se expone ni es aceptada por terceros en el UFI.'
          : 'UF bloqueada por control OPOND (> 0.50). Visible solo en tu galería: no se expone ni es aceptada por terceros en el UFI.')
    };
  }

  if (blockMinorsInUfi && containsMinor) {
    return {
      ...base,
      eligible: false,
      reason: 'blocked_minor_protection',
      badgeLabel: 'Foto privada (menores)',
      tone: 'minor',
      bannerBg: '#FCE8E6',
      bannerBorder: '#D93025',
      bannerText: '#8C1D18',
      message: 'Guardada solo para ti por seguridad; nunca se muestra ni se vende a otros.',
      technicalMessage: 'Resguardada exclusivamente en tu galería personal por protección absoluta de menores identificables (sin opción ni autorización de publicación). No se expone ni se comercializa en el UFI de terceros.'
    };
  }

  if (hasThirdPartyWatermark) {
    return {
      ...base,
      eligible: false,
      reason: 'blocked_third_party_rights',
      badgeLabel: 'Solo en Mis fotos (derechos)',
      tone: 'local',
      bannerBg: '#FEF7E0',
      bannerBorder: '#D97706',
      bannerText: '#5F4300',
      message: 'Detectamos marca de agua o captura de terceros; permanece solo en Mis fotos.',
      technicalMessage: 'Excluida del UFI público por posible marca de agua de banco de imágenes o captura de terceros (derechos de autor).'
    };
  }

  if (omega <= 0 || item?.available === false) {
    return {
      ...base,
      eligible: false,
      reason: 'blocked_not_commercializable',
      badgeLabel: 'Solo en tu galería',
      tone: 'local',
      bannerBg: '#FEF7E0',
      bannerBorder: '#D97706',
      bannerText: '#5F4300',
      message: 'Esta foto se conserva solo en tu galería y no se publica en el catálogo general.',
      technicalMessage: 'No comercializable (Ω = 0.00). Permanece solo en tu galería local y no se publica en el UFI de terceros.'
    };
  }

  if (requireAiVerification && !aiVerified) {
    return {
      ...base,
      eligible: false,
      reason: 'pending_ai_safety_check',
      badgeLabel: 'Solo en Mis fotos (sin analizar)',
      tone: 'pending',
      bannerBg: '#FEF7E0',
      bannerBorder: '#D97706',
      bannerText: '#5F4300',
      message: 'Visible solo en Mis fotos hasta completar el análisis de privacidad (Visión IA).',
      technicalMessage: 'Pendiente de verificación visual OPOND (Visión IA): permanece solo en Mis fotos y no ingresa al UFI ni al Atlas hasta confirmar que está libre de menores, contenido explícito o documentos sensibles.'
    };
  }

  if (containsPeople && visibilityScope === DIFFUSION_SCOPES.PRIVATE_PEOPLE_ONLY) {
    return {
      ...base,
      eligible: false,
      reason: 'private_people_preference',
      badgeLabel: 'Solo en tu galería (personas)',
      tone: 'local',
      bannerBg: '#FEF7E0',
      bannerBorder: '#D97706',
      bannerText: '#5F4300',
      message: 'Por tu ajuste de privacidad, esta foto con personas solo la ves tú.',
      technicalMessage: 'Por tu preferencia de privacidad, esta UF con personas permanece solo en tu galería y no se envía al UFI.'
    };
  }

  if (containsPeople && visibilityScope !== DIFFUSION_SCOPES.LOCAL_COMMERCIAL) {
    return {
      ...base,
      eligible: true,
      reason: 'ok_out_of_locality',
      badgeLabel: radius > 0 ? 'Protegida en tu ciudad' : 'Visible para todos',
      tone: 'shield',
      bannerBg: '#E8F0FE',
      bannerBorder: '#0B57D0',
      bannerText: '#041E49',
      message: radius > 0
        ? 'Quienes están cerca de ti o del lugar de la foto no la ven; personas en otras ciudades sí.'
        : 'Visible libremente en toda la comunidad.',
      technicalMessage: radius > 0
        ? `Escudo de proximidad doble activo (${radius} km): oculta en el servidor a terceros cercanos a la ubicación de la foto o a tu galería de origen. Visible libremente fuera de esas localidades.`
        : 'Visible libremente en todo el UFI (escudo de proximidad configurado en 0 km).'
    };
  }

  return {
    ...base,
    eligible: true,
    reason: 'ok_global',
    badgeLabel: 'Visible para todos',
    tone: 'ok',
    bannerBg: '#E6F4EA',
    bannerBorder: '#137333',
    bannerText: '#0D652D',
    message: containsPeople
      ? 'Visible en tu ciudad y en todo el mundo según tu ajuste.'
      : 'Apta y visible para toda la comunidad (tu dirección exacta nunca se comparte).',
    technicalMessage: containsPeople
      ? 'Difusión local habilitada por el autor (eventos/comercio): visible en todo el UFI.'
      : 'Apta y visible libremente en todo el UFI (geoExact: null).'
  };
}

export function isItemEligibleForUfiMosaic(item = {}, opts = {}) {
  return Boolean(evaluateUfiPublicationEligibility(item, { requireAiVerification: true, ...opts }).eligible);
}

export function haversineDistanceKm(lat1, lng1, lat2, lng2) {
  const p1 = parseValidCoordPair(lat1, lng1);
  const p2 = parseValidCoordPair(lat2, lng2);
  if (!p1 || !p2) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(p2.lat - p1.lat);
  const dLng = toRad(p2.lng - p1.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(toRad(p1.lat)) * Math.cos(toRad(p2.lat)) * sinLng * sinLng;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

export function isViewerWithinLocalShield(
  origin = {},
  viewer = {},
  radiusKm = DEFAULT_PEOPLE_SHIELD_RADIUS_KM
) {
  const r = Math.max(0, Number(radiusKm) || 0);
  if (r <= 0) return false;
  const vCity = normalizeCityName(viewer?.viewerCity || viewer?.city || '');
  const vLat = viewer?.viewerLat ?? viewer?.lat;
  const vLng = viewer?.viewerLng ?? viewer?.lng;

  const candidateOrigins = [
    { city: origin?.photoCity, lat: origin?.photoLat, lng: origin?.photoLng },
    { city: origin?.galleryCity, lat: origin?.galleryLat, lng: origin?.galleryLng },
    { city: origin?.originCity || origin?.city, lat: origin?.originLat ?? origin?.lat, lng: origin?.originLng ?? origin?.lng }
  ];

  for (const cand of candidateOrigins) {
    const oCity = normalizeCityName(cand.city || '');
    if (oCity && vCity && oCity === vCity) return true;
    const dist = haversineDistanceKm(cand.lat, cand.lng, vLat, vLng);
    if (dist !== null && dist <= r) return true;
  }
  return false;
}
