/**
 * Resolvedor soberano de Ubicación Relativa (geoMacro) para JoubiPick.
 * Fuentes en orden de prioridad:
 *   1. Metadatos EXIF GPS de la imagen original (solo JPEG APP1, leído localmente)
 *   2. Geolocalización del dispositivo (navigator.geolocation)
 *   3. Ubicación seleccionada en el mapa de entrada (si existe)
 *   4. Zona horaria / configuración regional del dispositivo (fallback macro)
 *
 * Política estricta de privacidad:
 *   Las coordenadas se redondean de inmediato a cuadrícula macro (~1.1 km, 2 decimales).
 *   Nunca se expone ni almacena geoExact.
 */
import { isNonContentWord, isHashOrGarbageToken } from './speechSearch.js';

const TIMEZONE_FALLBACKS = {
  'America/Caracas': { pais: 'Venezuela', region: 'Capital', ciudad: 'Caracas', lat: 10.48, lng: -66.90 },
  'America/Bogota': { pais: 'Colombia', region: 'Cundinamarca', ciudad: 'Bogotá', lat: 4.71, lng: -74.07 },
  'America/Santiago': { pais: 'Chile', region: 'Metropolitana', ciudad: 'Santiago', lat: -33.45, lng: -70.67 },
  'America/Mexico_City': { pais: 'México', region: 'CDMX', ciudad: 'Ciudad de México', lat: 19.43, lng: -99.13 },
  'America/Lima': { pais: 'Perú', region: 'Lima', ciudad: 'Lima', lat: -12.05, lng: -77.04 },
  'America/Argentina/Buenos_Aires': { pais: 'Argentina', region: 'Buenos Aires', ciudad: 'Buenos Aires', lat: -34.60, lng: -58.38 },
  'Europe/Madrid': { pais: 'España', region: 'Madrid', ciudad: 'Madrid', lat: 40.42, lng: -3.70 },
  'America/New_York': { pais: 'Estados Unidos', region: 'Nueva York', ciudad: 'Nueva York', lat: 40.71, lng: -74.01 }
};

function roundMacroCoord(val) {
  const n = Number(val);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

function normalizeAtomicGeoWord(word) {
  return String(word || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim();
}

/**
 * Extrae términos atómicos simples de una ubicación relativa para búsqueda y POND# Cultural.
 */
export function extractGeoAtomicTerms(macro = {}) {
  const fields = [macro.sector, macro.ciudad, macro.region, macro.pais].filter(Boolean);
  const seen = new Set();
  const terms = [];
  for (const field of fields) {
    const clean = normalizeAtomicGeoWord(field);
    for (const part of clean.split(/\s+/)) {
      if (part.length >= 2 && !isNonContentWord(part) && !isHashOrGarbageToken(part) && !seen.has(part)) {
        seen.add(part);
        terms.push(part);
      }
    }
  }
  return terms;
}

function readExifRational(view, offset, littleEndian) {
  const num = view.getUint32(offset, littleEndian);
  const den = view.getUint32(offset + 4, littleEndian);
  return den ? num / den : 0;
}

function dmsToDecimal(d, m, s, ref) {
  const dec = d + m / 60 + s / 3600;
  if (!Number.isFinite(dec)) return null;
  return (ref === 'S' || ref === 'W') ? -dec : dec;
}

const GEO_CACHE_KEY = 'joubipick_cached_macro_coords_v1';
let lastDeviceGeoCoords = null;

function loadCachedDeviceCoords() {
  if (lastDeviceGeoCoords) return lastDeviceGeoCoords;
  try {
    const raw = sessionStorage.getItem(GEO_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && Number.isFinite(parsed.lat) && Number.isFinite(parsed.lng)) {
      lastDeviceGeoCoords = parsed;
      return parsed;
    }
  } catch {}
  return null;
}

function saveCachedDeviceCoords(lat, lng) {
  const mLat = roundMacroCoord(lat);
  const mLng = roundMacroCoord(lng);
  if (mLat === null || mLng === null) return;
  lastDeviceGeoCoords = { lat: mLat, lng: mLng, cachedAt: Date.now() };
  try {
    sessionStorage.setItem(GEO_CACHE_KEY, JSON.stringify(lastDeviceGeoCoords));
  } catch {}
}

export async function getGeolocationStatus() {
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return { status: 'insecure_http', isSecureContext: false };
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { status: 'unsupported', isSecureContext: true };
  }
  try {
    if (navigator.permissions?.query) {
      const res = await navigator.permissions.query({ name: 'geolocation' });
      return { status: res.state || 'prompt', isSecureContext: true };
    }
  } catch {}
  return { status: 'prompt', isSecureContext: true };
}

/**
 * Lee coordenadas GPS desde cabecera JPEG EXIF (APP1) sin librerías externas.
 * Recorre todos los segmentos APP hasta SOS (0xFFDA) para no abortar ante bloques XMP previos.
 */
export async function extractExifGpsFromFile(file) {
  if (!file || typeof file.slice !== 'function') return null;
  try {
    const buf = await file.slice(0, 262144).arrayBuffer();
    const view = new DataView(buf);
    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xFFD8) return null;

    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xFFDA || marker === 0xFFD9) break;
      if ((marker & 0xFF00) !== 0xFF00) break;

      const segLen = view.getUint16(offset, false);
      if (segLen < 2 || offset + segLen > view.byteLength) break;

      if (marker === 0xFFE1 && segLen >= 10) {
        const header = String.fromCharCode(
          view.getUint8(offset + 2),
          view.getUint8(offset + 3),
          view.getUint8(offset + 4),
          view.getUint8(offset + 5)
        );
        if (header !== 'Exif') {
          offset += segLen;
          continue;
        }
        const tiffStart = offset + 8;
        const endianMark = view.getUint16(tiffStart, false);
        const little = endianMark === 0x4949;
        const firstIfdOffset = view.getUint32(tiffStart + 4, little);
        const ifd0 = tiffStart + firstIfdOffset;
        if (ifd0 + 2 >= view.byteLength) return null;

        const entries = view.getUint16(ifd0, little);
        let gpsIfdOffset = null;
        for (let i = 0; i < entries; i++) {
          const entryOff = ifd0 + 2 + i * 12;
          if (entryOff + 12 > view.byteLength) break;
          if (view.getUint16(entryOff, little) === 0x8825) {
            gpsIfdOffset = tiffStart + view.getUint32(entryOff + 8, little);
            break;
          }
        }
        if (!gpsIfdOffset || gpsIfdOffset + 2 >= view.byteLength) return null;

        const gpsEntries = view.getUint16(gpsIfdOffset, little);
        let latRef = 'N';
        let lngRef = 'E';
        let latArr = null;
        let lngArr = null;
        let altRef = 0;
        let altitudeMeters = null;

        for (let i = 0; i < gpsEntries; i++) {
          const eOff = gpsIfdOffset + 2 + i * 12;
          if (eOff + 12 > view.byteLength) break;
          const tag = view.getUint16(eOff, little);
          if (tag === 1) {
            latRef = String.fromCharCode(view.getUint8(eOff + 8));
          } else if (tag === 3) {
            lngRef = String.fromCharCode(view.getUint8(eOff + 8));
          } else if (tag === 5) {
            altRef = view.getUint8(eOff + 8);
          } else if (tag === 6) {
            const altOff = tiffStart + view.getUint32(eOff + 8, little);
            if (altOff + 8 <= view.byteLength) {
              const rawAlt = readExifRational(view, altOff, little);
              if (Number.isFinite(rawAlt)) {
                altitudeMeters = Number((altRef === 1 ? -rawAlt : rawAlt).toFixed(2));
              }
            }
          } else if (tag === 2 || tag === 4) {
            const valOff = tiffStart + view.getUint32(eOff + 8, little);
            if (valOff + 24 <= view.byteLength) {
              const d = readExifRational(view, valOff, little);
              const m = readExifRational(view, valOff + 8, little);
              const s = readExifRational(view, valOff + 16, little);
              if (tag === 2) latArr = [d, m, s];
              else lngArr = [d, m, s];
            }
          }
        }

        if (latArr && lngArr) {
          const lat = dmsToDecimal(latArr[0], latArr[1], latArr[2], latRef);
          const lng = dmsToDecimal(lngArr[0], lngArr[1], lngArr[2], lngRef);
          if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
            return { lat, lng, altitudeMeters, source: 'exif_imagen' };
          }
        }
        return null;
      }
      offset += segLen;
    }
  } catch {
    return null;
  }
  return null;
}

export function requestDeviceLocationAuthorization() {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      resolve({ status: 'insecure_http', coords: null });
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ status: 'unsupported', coords: null });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos?.coords?.latitude;
        const lng = pos?.coords?.longitude;
        const accuracyMeters = Number.isFinite(pos?.coords?.accuracy) ? Number(pos.coords.accuracy.toFixed(1)) : null;
        const altitudeMeters = Number.isFinite(pos?.coords?.altitude) ? Number(pos.coords.altitude.toFixed(2)) : null;
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          saveCachedDeviceCoords(lat, lng);
          resolve({ status: 'granted', coords: { lat, lng, accuracyMeters, altitudeMeters, source: 'gps_dispositivo' } });
        } else {
          resolve({ status: 'unavailable', coords: null });
        }
      },
      (err) => {
        const denied = err?.code === 1;
        resolve({ status: denied ? 'denied' : 'unavailable', coords: null });
      },
      { enableHighAccuracy: false, timeout: 4500, maximumAge: 300000 }
    );
  });
}

async function getDeviceCoordinates({ allowPrompt = false } = {}) {
  const cached = loadCachedDeviceCoords();
  if (cached) return { lat: cached.lat, lng: cached.lng, source: 'gps_dispositivo' };

  const cap = await getGeolocationStatus();
  if (!cap.isSecureContext || cap.status === 'unsupported' || cap.status === 'denied') return null;
  if (cap.status === 'prompt' && !allowPrompt) return null;

  const res = await requestDeviceLocationAuthorization();
  return res.coords;
}

async function reverseMacroGeocode(lat, lng) {
  const mLat = roundMacroCoord(lat);
  const mLng = roundMacroCoord(lng);
  if (mLat === null || mLng === null) return null;

  try {
    const res = await fetch(`https://photon.komoot.io/reverse?lon=${mLng}&lat=${mLat}`);
    if (res.ok) {
      const data = await res.json();
      const p = data.features?.[0]?.properties;
      if (p) {
        return {
          pais: p.country || null,
          region: p.state || p.county || null,
          ciudad: p.city || p.town || p.village || p.locality || null,
          sector: p.district || p.suburb || null,
          lat: mLat,
          lng: mLng
        };
      }
    }
  } catch {}

  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${mLat}&lon=${mLng}`);
    if (res.ok) {
      const data = await res.json();
      const a = data.address || {};
      return {
        pais: a.country || null,
        region: a.state || a.region || null,
        ciudad: a.city || a.town || a.village || a.municipality || null,
        sector: a.suburb || a.neighbourhood || null,
        lat: mLat,
        lng: mLng
      };
    }
  } catch {}

  return { pais: null, region: null, ciudad: `Zona ${mLat}, ${mLng}`, sector: null, lat: mLat, lng: mLng };
}

export function inferTimezoneMacro() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (TIMEZONE_FALLBACKS[tz]) {
      return { ...TIMEZONE_FALLBACKS[tz], sector: null, source: 'zona_dispositivo' };
    }
    const parts = tz.split('/');
    const cityGuess = parts[parts.length - 1]?.replace(/_/g, ' ') || 'Zona Macro';
    return { pais: null, region: parts[0] || null, ciudad: cityGuess, sector: null, lat: null, lng: null, source: 'zona_dispositivo' };
  } catch {
    return { pais: null, region: null, ciudad: 'Zona Macro', sector: null, lat: null, lng: null, source: 'zona_dispositivo' };
  }
}

/**
 * Resuelve la ubicación relativa (geoMacro) combinando EXIF de imagen, GPS del dispositivo,
 * selección de mapa o zona horaria del dispositivo. Nunca almacena ni devuelve geoExact.
 */
export async function resolveRelativeLocation({
  file = null,
  manualLocation = null,
  locationAuthorized = true,
  allowPrompt = false,
  allowDeviceGpsFallback = false
} = {}) {
  if (locationAuthorized) {
    const exifGps = file ? await extractExifGpsFromFile(file) : null;
    if (exifGps) {
      const macro = await reverseMacroGeocode(exifGps.lat, exifGps.lng);
      return {
        macro: { ...macro, source: 'exif_imagen' },
        es_espacio_publico: true,
        _exactForInternalAnalytics: {
          lat: exifGps.lat,
          lng: exifGps.lng,
          altitudeMeters: exifGps.altitudeMeters ?? null,
          accuracyMeters: null,
          source: 'exif_imagen'
        }
      };
    }

    if (allowDeviceGpsFallback) {
      const devGps = await getDeviceCoordinates({ allowPrompt });
      if (devGps) {
        const macro = await reverseMacroGeocode(devGps.lat, devGps.lng);
        return {
          macro: { ...macro, source: 'gps_dispositivo' },
          es_espacio_publico: true,
          _exactForInternalAnalytics: {
            lat: devGps.lat,
            lng: devGps.lng,
            altitudeMeters: devGps.altitudeMeters ?? null,
            accuracyMeters: devGps.accuracyMeters ?? null,
            source: 'gps_dispositivo'
          }
        };
      }
    }
  }

  // Solo aceptar ubicación manual explícita (`manualLocation`), jamás el filtro de exploración (`selectedLocation`)
  if (manualLocation && (manualLocation.city || manualLocation.country || manualLocation.sector)) {
    return {
      macro: {
        pais: manualLocation.country || null,
        region: manualLocation.region || null,
        ciudad: manualLocation.city || manualLocation.name || null,
        sector: manualLocation.sector || null,
        lat: roundMacroCoord(manualLocation.lat),
        lng: roundMacroCoord(manualLocation.lng),
        source: 'mapa_usuario'
      },
      es_espacio_publico: true
    };
  }

  // Archivos sin EXIF propio (p. ej. IA, capturas o descargas): no heredan GPS del dispositivo
  if (!allowDeviceGpsFallback) {
    return {
      macro: {
        pais: null,
        region: null,
        ciudad: null,
        sector: null,
        lat: null,
        lng: null,
        source: 'sin_gps_propio'
      },
      es_espacio_publico: true
    };
  }

  const tzMacro = inferTimezoneMacro();
  return {
    macro: {
      pais: tzMacro.pais,
      region: tzMacro.region,
      ciudad: tzMacro.ciudad,
      sector: tzMacro.sector,
      lat: tzMacro.lat,
      lng: tzMacro.lng,
      source: tzMacro.source
    },
    es_espacio_publico: true
  };
}
