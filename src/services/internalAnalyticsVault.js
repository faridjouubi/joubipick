/**
 * Bóveda aislada de Analítica Interna JoubiPick.
 *
 * REGLA ESTRICTA DE PRIVACIDAD POR DISEÑO:
 * - Extrae y conserva localmente (o para analítica interna autorizada de JoubiPick)
 *   coordenadas exactas y telemetría temporal de cámara cuando el archivo o captura las provee.
 * - NUNCA se renderiza ni se muestra en ningún componente visual de la app (`src/ui/*`).
 * - NUNCA se incrusta en `IDU.reservedData.geoExact`, fichas portables ECDSA ni enlaces compartidos.
 */

export const INTERNAL_ANALYTICS_STORAGE_KEY = 'joubipick_internal_analytics_geo_v1';
const memoryFallbackStore = new Map();

function readStoreMap() {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(INTERNAL_ANALYTICS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed;
        }
      }
    }
  } catch {
    // fallback en memoria
  }
  const out = {};
  for (const [k, v] of memoryFallbackStore.entries()) out[k] = v;
  return out;
}

function writeStoreMap(mapObj) {
  for (const [k, v] of Object.entries(mapObj)) {
    memoryFallbackStore.set(k, v);
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(INTERNAL_ANALYTICS_STORAGE_KEY, JSON.stringify(mapObj));
    }
  } catch {
    // cuota agotada o entorno Node sin localStorage
  }
}

function sanitizeExactGeo(rawGeo) {
  if (!rawGeo || typeof rawGeo !== 'object') return null;
  const lat = Number(rawGeo.lat);
  const lng = Number(rawGeo.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
    return null;
  }
  const alt = rawGeo.altitudeMeters !== undefined && rawGeo.altitudeMeters !== null
    ? Number(rawGeo.altitudeMeters)
    : null;
  const acc = rawGeo.accuracyMeters !== undefined && rawGeo.accuracyMeters !== null
    ? Number(rawGeo.accuracyMeters)
    : null;
  return {
    lat,
    lng,
    altitudeMeters: Number.isFinite(alt) ? Number(alt.toFixed(2)) : null,
    accuracyMeters: Number.isFinite(acc) ? Number(acc.toFixed(1)) : null,
    source: String(rawGeo.source || 'exif_imagen')
  };
}

/**
 * Registra telemetría analítica interna aislada para una UF (no expuesta en la UI).
 */
export function recordInternalAnalyticsTelemetry({
  iduId = '',
  exactGeo = null,
  exifDateTimeOriginal = null,
  exifTimeZoneOffset = null,
  dateOrigin = '',
  cameraMake = '',
  cameraModel = '',
  fileExt = ''
} = {}) {
  const id = String(iduId || '').trim();
  if (!id) return null;
  const cleanGeo = sanitizeExactGeo(exactGeo);
  const cleanDate = exifDateTimeOriginal ? String(exifDateTimeOriginal).trim() : null;
  if (!cleanGeo && !cleanDate && !cameraMake && !cameraModel) return null;

  const store = readStoreMap();
  const prev = store[id] || {};
  const record = {
    iduId: id,
    exactGeo: cleanGeo || prev.exactGeo || null,
    exifDateTimeOriginal: cleanDate || prev.exifDateTimeOriginal || null,
    exifTimeZoneOffset: exifTimeZoneOffset ? String(exifTimeZoneOffset).trim() : (prev.exifTimeZoneOffset || null),
    dateOrigin: dateOrigin || prev.dateOrigin || 'unknown',
    cameraMake: String(cameraMake || prev.cameraMake || '').trim(),
    cameraModel: String(cameraModel || prev.cameraModel || '').trim(),
    fileExt: String(fileExt || prev.fileExt || '').trim(),
    recordedAt: new Date().toISOString()
  };
  store[id] = record;
  writeStoreMap(store);
  return record;
}

/**
 * Lectura programática interna por IDU (solo para analítica de JoubiPick).
 * @param {string} iduId
 */
export function getInternalAnalyticsRecord(iduId) {
  const id = String(iduId || '').trim();
  if (!id) return null;
  const store = readStoreMap();
  return store[id] || null;
}

/**
 * Retorna todos los registros de analítica interna.
 * @returns {Array<object>}
 */
export function getAllInternalAnalyticsRecords() {
  const store = readStoreMap();
  return Object.values(store);
}

/**
 * Elimina un registro interno de analítica.
 * @param {string} iduId
 */
export function purgeInternalAnalyticsRecord(iduId) {
  const id = String(iduId || '').trim();
  if (!id) return;
  memoryFallbackStore.delete(id);
  const store = readStoreMap();
  if (store[id]) {
    delete store[id];
    writeStoreMap(store);
  }
}

/**
 * Limpia toda la bóveda interna de analítica.
 */
export function clearInternalAnalyticsVault() {
  memoryFallbackStore.clear();
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(INTERNAL_ANALYTICS_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}
