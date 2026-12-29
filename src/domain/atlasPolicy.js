/**
 * Política pura del Atlas Fotográfico JoubiPick (sin DOM ni Leaflet).
 * - Rechaza coordenadas nulas, vacías, fuera de rango y Null Island (0, 0).
 * - Nunca inventa una ubicación en Caracas ni en el océano: UF sin ubicación macro real
 *   se contabilizan en `unlocatedCount` y no se dibujan como pines falsos.
 * - Excluye documentos sensibles, menores identificables, OPOND > 0.50, Ω <= 0 y SVG placeholders.
 * - Redondea coordenadas de eventos a cuadrícula macro (2 decimales, ~1.1 km, geoExact: null).
 */

import { isEligibleForGreenFrame } from './mediaIntegrity.js';
import { sanitizeContestCoverImage } from './contestPolicy.js';

export const ATLAS_KNOWN_HUBS = Object.freeze([
  { city: 'Caracas', region: 'Capital', country: 'Venezuela', lat: 10.48, lng: -66.9 },
  { city: 'Maturín', region: 'Monagas', country: 'Venezuela', lat: 9.75, lng: -63.18 },
  { city: 'Punta de Mata', region: 'Monagas', country: 'Venezuela', lat: 9.69, lng: -63.61 },
  { city: 'Lechería', region: 'Anzoátegui', country: 'Venezuela', lat: 10.19, lng: -64.7 },
  { city: 'Barcelona', region: 'Anzoátegui', country: 'Venezuela', lat: 10.13, lng: -64.69 },
  { city: 'Puerto La Cruz', region: 'Anzoátegui', country: 'Venezuela', lat: 10.21, lng: -64.63 },
  { city: 'Cumaná', region: 'Sucre', country: 'Venezuela', lat: 10.45, lng: -64.18 },
  { city: 'Ciudad Guayana', region: 'Bolívar', country: 'Venezuela', lat: 8.35, lng: -62.64 },
  { city: 'Puerto Ordaz', region: 'Bolívar', country: 'Venezuela', lat: 8.3, lng: -62.74 },
  { city: 'Ciudad Bolívar', region: 'Bolívar', country: 'Venezuela', lat: 8.12, lng: -63.54 },
  { city: 'Valencia', region: 'Carabobo', country: 'Venezuela', lat: 10.16, lng: -68.01 },
  { city: 'Maracay', region: 'Aragua', country: 'Venezuela', lat: 10.25, lng: -67.6 },
  { city: 'Barquisimeto', region: 'Lara', country: 'Venezuela', lat: 10.06, lng: -69.34 },
  { city: 'Maracaibo', region: 'Zulia', country: 'Venezuela', lat: 10.64, lng: -71.61 },
  { city: 'San Cristóbal', region: 'Táchira', country: 'Venezuela', lat: 7.77, lng: -72.23 },
  { city: 'Coro', region: 'Falcón', country: 'Venezuela', lat: 11.4, lng: -69.67 },
  { city: 'Mérida', region: 'Los Andes', country: 'Venezuela', lat: 8.59, lng: -71.16 },
  { city: 'Bogotá', region: 'Cundinamarca', country: 'Colombia', lat: 4.71, lng: -74.07 },
  { city: 'Lima', region: 'Lima', country: 'Perú', lat: -12.05, lng: -77.04 },
  { city: 'Santiago', region: 'Metropolitana', country: 'Chile', lat: -33.45, lng: -70.67 },
  { city: 'Buenos Aires', region: 'Buenos Aires', country: 'Argentina', lat: -34.6, lng: -58.38 },
  { city: 'Ciudad de México', region: 'CDMX', country: 'México', lat: 19.43, lng: -99.13 },
  { city: 'Madrid', region: 'Madrid', country: 'España', lat: 40.42, lng: -3.7 },
  { city: 'Barstow', region: 'California', country: 'Estados Unidos', lat: 34.9, lng: -117.02 },
  { city: 'Austin', region: 'Texas', country: 'Estados Unidos', lat: 30.27, lng: -97.74 },
  { city: 'Inverness', region: 'Escocia', country: 'Reino Unido', lat: 57.48, lng: -4.22 }
]);

const VALID_EVENT_KINDS = new Set(['Evento', 'Concurso', 'Misión', 'Invitación', 'Investigación']);

export function normalizeAtlasText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function normalizeAtlasCity(value) {
  return normalizeAtlasText(value)
    .replace(/^(parroquia|municipio|ciudad de|distrito)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseValidAtlasCoord(lat, lng) {
  if (lat === null || lat === undefined || lat === '') return null;
  if (lng === null || lng === undefined || lng === '') return null;
  const a = Number(lat);
  const o = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(o)) return null;
  if (a < -90 || a > 90 || o < -180 || o > 180) return null;
  if (Math.abs(a) < 0.001 && Math.abs(o) < 0.001) return null;
  return {
    lat: Math.round(a * 100) / 100,
    lng: Math.round(o * 100) / 100
  };
}

export function isItemEligibleForAtlas(item) {
  if (!item || typeof item !== 'object') return false;
  const thumb = String(item.thumbnailUrl || item.mediaUrl || '');
  if (!thumb || /^data:image\/svg\+xml/i.test(thumb)) return false;
  const src = item.sourceMetadata || {};
  if (src.unreadableFormat) return false;
  if (src.isSensitiveDocument === true) return false;
  if (src.isExplicitOrGraphic === true || src.safetyBlocked === true) return false;
  if (src.hasThirdPartyWatermark === true) return false;
  if (src.containsMinor === true) return false;
  if (!String(src.aiAnalyzedAt || '').trim()) return false;
  const opond = Number(item.dimensions?.control ?? item.dimensions?.opond ?? item.dimensions?.otra ?? 0);
  if (opond > 0.5) return false;
  if (Number(item.omega ?? 0) <= 0) return false;
  if (item.available === false) return false;
  return true;
}

export function resolveAtlasItemCoords(item, knownHubs = ATLAS_KNOWN_HUBS) {
  const m = item?.geografia?.macro || {};
  const direct = parseValidAtlasCoord(m.lat, m.lng);
  if (direct) {
    return {
      lat: direct.lat,
      lng: direct.lng,
      label: [m.ciudad, m.region, m.pais].filter(Boolean).join(', ') || `${direct.lat}, ${direct.lng}`,
      precision: 'macro_coords'
    };
  }
  const cityNorm = normalizeAtlasCity(m.ciudad);
  if (cityNorm && Array.isArray(knownHubs)) {
    const byCity = knownHubs.find((h) => normalizeAtlasCity(h.city) === cityNorm);
    if (byCity) {
      return {
        lat: byCity.lat,
        lng: byCity.lng,
        label: [byCity.city, byCity.country].filter(Boolean).join(', '),
        precision: 'city_hub'
      };
    }
  }
  const gm = item?.geografia?.galleryMacro || {};
  const gmDirect = parseValidAtlasCoord(gm.lat, gm.lng);
  if (gmDirect) {
    return {
      lat: gmDirect.lat,
      lng: gmDirect.lng,
      label: [gm.ciudad, gm.region, gm.pais].filter(Boolean).join(', ') || `${gmDirect.lat}, ${gmDirect.lng}`,
      precision: 'gallery_macro'
    };
  }
  const gmCityNorm = normalizeAtlasCity(gm.ciudad);
  if (gmCityNorm && Array.isArray(knownHubs)) {
    const byGmCity = knownHubs.find((h) => normalizeAtlasCity(h.city) === gmCityNorm);
    if (byGmCity) {
      return {
        lat: byGmCity.lat,
        lng: byGmCity.lng,
        label: [byGmCity.city, byGmCity.country].filter(Boolean).join(', '),
        precision: 'gallery_hub'
      };
    }
  }
  return null;
}

/**
 * Calcula centro y zoom balanceados para mantener el Foco Central centrado y resaltado
 * mientras siguen siendo visibles las demás ubicaciones del mosaico en el mapa.
 */
export function computeBalancedFocusView(focusedCoord, allMappedCoords = []) {
  const f = parseValidAtlasCoord(focusedCoord?.lat, focusedCoord?.lng);
  if (!f) return null;
  const dists = [];
  for (const raw of Array.isArray(allMappedCoords) ? allMappedCoords : []) {
    const p = parseValidAtlasCoord(raw?.lat, raw?.lng);
    if (!p) continue;
    const d = Math.hypot(p.lng - f.lng, p.lat - f.lat);
    if (d >= 0.005) dists.push(d);
  }
  let zoom = 9.2;
  if (dists.length > 0) {
    dists.sort((a, b) => a - b);
    const spread = dists.length <= 3
      ? dists[dists.length - 1]
      : dists[Math.min(dists.length - 1, Math.floor(dists.length * 0.75))];
    if (spread < 0.02) {
      zoom = 9.2;
    } else if (spread < 1.5) {
      zoom = Math.max(6.2, Math.min(8.5, 8.6 - spread * 1.6));
    } else if (spread < 15) {
      zoom = Math.max(4.2, Math.min(6.0, 6.2 - (spread - 1.5) * 0.14));
    } else {
      zoom = 3.4;
    }
  }
  return {
    center: [f.lng, f.lat],
    zoom: Math.round(zoom * 10) / 10
  };
}

export function partitionAtlasItems(items = [], knownHubs = ATLAS_KNOWN_HUBS) {
  const mapped = [];
  const unlocatedItems = [];
  let unlocatedCount = 0;
  let excludedBlockedCount = 0;
  let ownCount = 0;
  let ufiCount = 0;

  for (const item of Array.isArray(items) ? items : []) {
    if (!isItemEligibleForAtlas(item)) {
      excludedBlockedCount++;
      continue;
    }
    const base = resolveAtlasItemCoords(item, knownHubs);
    if (!base) {
      unlocatedCount++;
      unlocatedItems.push(item);
      continue;
    }
    mapped.push({ item, base });
    if (item.isUserUpload) ownCount++;
    else ufiCount++;
  }

  return { mapped, unlocatedItems, unlocatedCount, excludedBlockedCount, ownCount, ufiCount };
}

export function buildAtlasCollectionMarkers(commercialCollections = [], catalogItems = [], knownHubs = ATLAS_KNOWN_HUBS) {
  const byId = new Map();
  for (const it of Array.isArray(catalogItems) ? catalogItems : []) {
    if (it?.id) byId.set(it.id, it);
  }
  const out = [];
  for (const col of Array.isArray(commercialCollections) ? commercialCollections : []) {
    if (!col || col.status !== 'active') continue;
    let coords = null;
    let ciudad = col.macro?.ciudad || '';
    let pais = col.macro?.pais || '';
    const directMacro = parseValidAtlasCoord(col.macro?.lat, col.macro?.lng);
    if (directMacro) {
      coords = directMacro;
    } else {
      for (const iduId of (Array.isArray(col.iduIds) ? col.iduIds : [])) {
        const member = byId.get(iduId);
        if (!member || !isItemEligibleForAtlas(member)) continue;
        const resolved = resolveAtlasItemCoords(member, knownHubs);
        if (resolved) {
          coords = { lat: resolved.lat, lng: resolved.lng };
          ciudad = member.geografia?.macro?.ciudad || resolved.label;
          pais = member.geografia?.macro?.pais || '';
          break;
        }
      }
    }
    if (!coords) continue;

    out.push({
      id: col.id,
      collectionId: col.id,
      isCommercialCollection: true,
      kind: col.kind === 'CC' ? 'CC' : 'CP',
      title: col.title || col.id,
      description: col.description || 'Colección comercial UFI activa',
      curatorName: col.sponsorName || 'Patrocinante PP',
      curatorRole: 'PP',
      iduIds: Array.isArray(col.iduIds) ? col.iduIds : [],
      currentPriceUsd: Number(col.currentPriceUsd || col.referenceTotalUsd || 0),
      tags: Array.isArray(col.tags) ? col.tags : [],
      macro: { ciudad, pais, lat: coords.lat, lng: coords.lng }
    });
  }
  return out;
}

export function normalizeAtlasEventRecord(raw = {}, { nowMs = Date.now() } = {}) {
  const lat = raw.macro?.lat ?? raw.lat;
  const lng = raw.macro?.lng ?? raw.lng;
  const coords = parseValidAtlasCoord(lat, lng);
  const rawKind = String(raw.kind || 'Evento').trim();
  const kind = VALID_EVENT_KINDS.has(rawKind) ? rawKind : 'Evento';
  const tagsSource = Array.isArray(raw.tags)
    ? raw.tags
    : String(raw.keywords || '').split(/[,;\s]+/);
  const tags = Array.from(new Set(
    tagsSource
      .map((t) => normalizeAtlasText(t))
      .filter((t) => t.length >= 2 && t.length <= 32)
  )).slice(0, 12);

  const ciudad = String(raw.macro?.ciudad ?? raw.ciudad ?? '').trim().slice(0, 64);
  const pais = String(raw.macro?.pais ?? raw.pais ?? '').trim().slice(0, 64);
  const organizerRole = String(raw.organizerRole || 'PE').toUpperCase() === 'PP' ? 'PP' : 'PE';
  const id = String(raw.id || `evt-${nowMs.toString(36)}-${Math.random().toString(36).slice(2, 6)}`).slice(0, 64);

  const prizeType = String(raw.prizeType || 'non_money').toLowerCase() === 'money' ? 'money' : 'non_money';
  const rawPrizeAmt = Number(raw.prizeAmountUsd || 0);
  const prizeAmountUsd = prizeType === 'money' && Number.isFinite(rawPrizeAmt) && rawPrizeAmt > 0
    ? Math.round(rawPrizeAmt * 100) / 100
    : 0;
  const coverChecked = sanitizeContestCoverImage(raw.coverImageUrl || raw.imageUrl || '');
  const coverImageUrl = coverChecked.ok ? coverChecked.url : '';
  const winnerNodeRaw = String(raw.winnerNodeId || '').trim();
  const winnerNodeId = /^NODE-[a-f0-9]{14}$/.test(winnerNodeRaw) ? winnerNodeRaw : null;

  return {
    id,
    kind,
    title: String(raw.title || '').trim().slice(0, 120),
    description: String(raw.description || 'Convocatoria instalada en el Atlas Fotográfico JoubiPick.').trim().slice(0, 400),
    rules: String(raw.rules || raw.description || '').trim().slice(0, 600),
    access: String(raw.access || 'Abierta') === 'Cerrada' ? 'Cerrada' : 'Abierta',
    reward: String(raw.reward || 'Participación abierta en Atlas').trim().slice(0, 120),
    prizeType,
    prizeAmountUsd,
    escrowId: raw.escrowId ? String(raw.escrowId).trim().slice(0, 64) : null,
    escrowStatus: ['held', 'released', 'refunded'].includes(String(raw.escrowStatus || ''))
      ? String(raw.escrowStatus)
      : null,
    coverImageUrl,
    coverSourceIdu: raw.coverSourceIdu ? String(raw.coverSourceIdu).trim().slice(0, 80) : null,
    organizerRole,
    organizer: String(raw.organizer || `Comunidad ${organizerRole}`).trim().slice(0, 80),
    nodeId: String(raw.nodeId || 'NODE-local').slice(0, 64),
    tags,
    keywords: tags.join(', '),
    status: String(raw.status || 'active') === 'closed' ? 'closed' : String(raw.status || 'active'),
    winnerNodeId,
    winnerIdu: raw.winnerIdu ? String(raw.winnerIdu).trim().slice(0, 80) : null,
    closedAt: raw.closedAt ? String(raw.closedAt).slice(0, 40) : null,
    paused: Boolean(raw.paused),
    isGuideExample: Boolean(raw.isGuideExample || raw.isExample),
    createdAt: raw.createdAt || new Date(nowMs).toISOString(),
    macro: {
      ciudad,
      pais,
      lat: coords ? coords.lat : null,
      lng: coords ? coords.lng : null
    },
    geoExact: null
  };
}

function isEventInactive(raw) {
  if (!raw || typeof raw !== 'object') return true;
  if (raw.paused === true) return true;
  const st = String(raw.status || '').toLowerCase();
  return st === 'paused_inactive' || st === 'paused_downgrade' || st === 'closed';
}

export function mergeAtlasEvents({ localConfigs = [], globalUfiEvents = [], guideEvents = [] } = {}) {
  const byId = new Map();
  const sources = [
    ...(Array.isArray(guideEvents) ? guideEvents : []),
    ...(Array.isArray(globalUfiEvents) ? globalUfiEvents : []),
    ...(Array.isArray(localConfigs) ? localConfigs : [])
  ];

  for (const raw of sources) {
    if (isEventInactive(raw)) continue;
    const rawKind = String(raw.kind || '');
    if (rawKind === 'Patrocinado' || rawKind === 'Comercial' || rawKind === 'Promoción') continue;
    if (!raw.title && !raw.id) continue;
    const norm = normalizeAtlasEventRecord(raw);
    if (!norm.title) continue;
    byId.set(norm.id, norm);
  }

  const allActiveEvents = Array.from(byId.values())
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  const mappedEvents = [];
  const unmappedEvents = [];
  for (const ev of allActiveEvents) {
    if (parseValidAtlasCoord(ev.macro?.lat, ev.macro?.lng)) mappedEvents.push(ev);
    else unmappedEvents.push(ev);
  }

  return { mappedEvents, unmappedEvents, allActiveEvents };
}

/**
 * Resuelve el marco de color del Atlas idéntico al mosaico (`canvas.js`):
 * 1. Azul (#3B82F6): UF seleccionada / foco actual
 * 2. Amarillo (#F5B400): captura con cámara en vivo post-instalación + GPS
 * 3. Rojo (#EF4444): GPS propio EXIF incrustado en el archivo
 * 4. Púrpura (#A855F7): participante de Evento / Concurso / Misión
 * 5. Verde (#22C55E): alta valoración + análisis IA + calidad HD/HD+ real
 * 6. Cian (#06B6D4): representante de ráfaga
 * 7. Base: Azul JoubiPick (#0B57D0) propias / Turquesa (#007B83) terceros UFI
 */
const DOWNLOADED_OR_WA_FILENAME_RE = /(?:[-_]WA\d{3,}|^whatsapp|^screenshot|^captura|^fb_img_|^received_\d+|^img_\d{8}_wa)/i;

export function isWhatsAppOrDownloadedFilename(name = '') {
  const clean = String(name || '').trim();
  if (!clean) return false;
  return DOWNLOADED_OR_WA_FILENAME_RE.test(clean);
}

export function isLiveCameraGpsPostInstall(item = {}, vaultInstalledMs = 0) {
  const src = item?.sourceMetadata || {};
  if (isWhatsAppOrDownloadedFilename(src.originalFilename || item?.title || '')) {
    return false;
  }
  const macro = item?.geografia?.macro || {};
  const geoSrc = String(macro.source || '');
  const isExplicitLiveCamera = src.fromCamera === true;
  const isLegacyUfiLiveCamera = !item?.isUserUpload && src.sourceChannel === 'camera' && geoSrc === 'gps_dispositivo';
  const hasLiveCameraGps =
    (isExplicitLiveCamera && (geoSrc === 'exif_imagen' || geoSrc === 'gps_dispositivo')) ||
    isLegacyUfiLiveCamera;
  if (!hasLiveCameraGps) return false;
  if (!item?.isUserUpload || src.isPostInstallCapture === true) return true;
  const capturedMs =
    Number(src.capturedTimestampMs) ||
    Date.parse(String(src.exifDateTimeOriginal || '')) ||
    Date.parse(String(src.capturedOrIngestedDate || '')) ||
    0;
  if (vaultInstalledMs <= 0) return true;
  return capturedMs > 0 && capturedMs >= (vaultInstalledMs - 60000);
}

export function resolveAtlasFrameStyle(item = {}, { isSelected = false, vaultInstalledMs = 0 } = {}) {
  if (isSelected) return { color: '#3B82F6', kind: 'selected', priority: 6 };
  const src = item?.sourceMetadata || {};
  const macro = item?.geografia?.macro || {};
  const geoSrc = String(macro.source || '');
  const hasOwnExifGps = geoSrc === 'exif_imagen';

  if (isLiveCameraGpsPostInstall(item, vaultInstalledMs)) {
    return { color: '#F5B400', kind: 'live_camera', priority: 5 };
  }
  if (hasOwnExifGps) {
    return { color: '#EF4444', kind: 'exif_gps', priority: 4 };
  }
  if (src.eventId || item?.eventId) {
    return { color: '#A855F7', kind: 'event', priority: 3 };
  }
  if (isEligibleForGreenFrame(item)) {
    return { color: '#22C55E', kind: 'green_hd', priority: 2 };
  }
  if ((item?._burstCount || 0) > 1 || Boolean(item?.burstGroupId || src.burstGroupId)) {
    return { color: '#06B6D4', kind: 'burst', priority: 1 };
  }
  return item?.isUserUpload
    ? { color: '#0B57D0', kind: 'own', priority: 0 }
    : { color: '#007B83', kind: 'ufi', priority: 0 };
}

/**
 * Calcula desplazamientos concéntricos en píxeles de pantalla proporcionales al zoom:
 * - zoom < minUnfoldZoom: colapsado en (0, 0).
 * - zoom >= minUnfoldZoom: despliega en anillos alrededor del punto real (índice 0 en (0, 0)),
 *   sin desplazar el anclaje geográfico hacia el mar ni alterar `geoExact`.
 */
export function computeZoomProportionalSpread(
  count,
  zoom,
  { minUnfoldZoom = 14.2, maxItems = 24 } = {}
) {
  const n = Math.min(Math.max(0, Math.floor(Number(count) || 0)), maxItems);
  if (n <= 0) return [];
  if (n === 1 || Number(zoom) < minUnfoldZoom) {
    return [{ dx: 0, dy: 0 }];
  }

  const GOLDEN_ANGLE = 2.399963229728653;
  const progress = Math.min(1, Math.max(0, (Number(zoom) - minUnfoldZoom) / 2.3));
  const baseR = 46 + 14 * progress;
  const offsets = [{ dx: 0, dy: 0 }];
  for (let i = 1; i < n; i++) {
    const r = baseR * Math.sqrt(i);
    const angle = i * GOLDEN_ANGLE;
    offsets.push({
      dx: Math.round(Math.cos(angle) * r * 10) / 10,
      dy: Math.round(Math.sin(angle) * r * 10) / 10
    });
  }
  return offsets;
}

/**
 * Agrupa puntos geográficos por celda de pantalla (`cellPx`) para unificar tanto UF
 * como Eventos/Concursos/Misiones en zoom out y separarlos progresivamente en zoom in.
 */
export function clusterPointsByScreenGrid(entries = [], projectFn, cellPx = 42) {
  const size = Math.max(8, Number(cellPx) || 42);
  const buckets = new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry) continue;
    const pt = projectFn(entry);
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
    const key = `${Math.floor(pt.x / size)}_${Math.floor(pt.y / size)}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { lat: entry.lat, lng: entry.lng, label: entry.label || '', entries: [] };
      buckets.set(key, bucket);
    }
    bucket.entries.push(entry);
  }
  return Array.from(buckets.values());
}

/**
 * Resuelve la clave normalizada de galería propietaria de una UF para contar
 * cuántas galerías únicas (`N G`) están representadas en un cúmulo del Atlas.
 */
export function resolveAtlasGalleryKey(item) {
  const src = item?.sourceMetadata || {};
  const raw =
    src.ownerId ||
    item?.ownerId ||
    src.nodeId ||
    item?.nodeId ||
    item?.galleryId ||
    (item?.isUserUpload ? 'self:local' : 'ufi:peer');
  return String(raw).trim().toLowerCase();
}

export function countUniqueGalleries(items = []) {
  const keys = new Set();
  for (const item of Array.isArray(items) ? items : []) {
    if (!item) continue;
    keys.add(resolveAtlasGalleryKey(item));
  }
  return keys.size;
}

/**
 * Calcula radio y grosor de borde (px CSS) para los puntos diminutos de presencia
 * (Niveles 1 y 2, zoom < 9.5) sin números, creciendo proporcionalmente al zoom.
 */
export function computePresenceDotRadius(zoom) {
  const z = Number.isFinite(Number(zoom)) ? Number(zoom) : 1.5;
  const t = Math.min(1, Math.max(0, (z - 1.5) / (9.4 - 1.5)));
  return {
    radius: Math.round((2.6 + t * 2.4) * 10) / 10,
    strokeWidth: Math.round((0.8 + t * 0.5) * 10) / 10
  };
}

/**
 * Determina si el Atlas debe renderizar miniaturas fotográficas o solo puntos limpios.
 */
export function shouldRenderAtlasThumbnails({ mode = 'atlas', hideThumbnails = false } = {}) {
  return mode === 'atlas' && !hideThumbnails;
}

/**
 * Calcula radio y halo blanco (px CSS) para puntos de presencia en Atlas.
 * En modo `dotsOnly`, mantiene legibilidad alta en todos los niveles de zoom (1.5 -> 18).
 */
export function computePresenceDotStyle(zoom, { dotsOnly = false } = {}) {
  const base = computePresenceDotRadius(zoom);
  if (dotsOnly) {
    return {
      radius: Math.max(5.5, Math.round((base.radius + 2.2) * 10) / 10),
      strokeWidth: Math.max(2, Math.round((base.strokeWidth + 0.5) * 10) / 10)
    };
  }
  return {
    radius: Math.max(4.2, base.radius),
    strokeWidth: Math.max(1.6, base.strokeWidth)
  };
}

/**
 * Decide la acción del botón Visión Global en 2 tiempos:
 *   1er toque -> encuadrar todas las UF visibles (`fit_all`).
 *   2do toque consecutivo (o sin puntos) -> vista planetaria completa (`world_overview`).
 */
export function resolveGlobalViewAction({ alreadyFittedAll = false, hasPoints = false } = {}) {
  if (!hasPoints || alreadyFittedAll) return 'world_overview';
  return 'fit_all';
}

const GOLDEN_ANGLE_RAD = 2.399963229728653;

/**
 * Hash determinista FNV-1a de 32 bits sin signo para dispersión orgánica estable.
 */
export function hashAtlasSeed(text) {
  const s = String(text || '');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Dispersión orgánica determinista (espiral de Vogel + micro-jitter hash por IDU)
 * estrictamente acotada dentro de la celda macro de la ficha (`geoExact: null`).
 * Pre-calcula además una lista agregada `cells` (1 por celda macro) para zoom out a 60 fps.
 */
export function computeOrganicCellDispersion(points = []) {
  const buckets = new Map();
  for (const p of Array.isArray(points) ? points : []) {
    if (!p) continue;
    const lat = Number(p.lat);
    const lng = Number(p.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { key, lat, lng, items: [] };
      buckets.set(key, bucket);
    }
    bucket.items.push(p);
  }

  const dispersedPoints = [];
  const cells = [];

  for (const bucket of buckets.values()) {
    const group = bucket.items.sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')));
    const count = group.length;
    const cellLat = bucket.lat;
    const cellLng = bucket.lng;

    let best = group[0];
    let hasFocused = false;
    for (const item of group) {
      if (item.isFocused) hasFocused = true;
      const curPri = Number(item.priority ?? 0);
      const bestPri = Number(best.priority ?? 0);
      if (item.isFocused && !best.isFocused) {
        best = item;
      } else if (!best.isFocused && curPri > bestPri) {
        best = item;
      }
    }

    if (count === 1) {
      const only = group[0];
      dispersedPoints.push({
        ...only,
        dispLat: cellLat,
        dispLng: cellLng,
        cellKey: bucket.key,
        cellCount: 1
      });
    } else {
      const hasHubPrecision = group.some((g) => g.precision === 'city_hub' || g.precision === 'gallery_hub');
      const minDeg = hasHubPrecision ? 0.0025 : 0.0018;
      const capDeg = hasHubPrecision ? 0.0095 : 0.0048;
      const maxDegLat = Math.min(capDeg, minDeg + (capDeg - minDeg) * Math.min(1, Math.log2(count) / 5));
      const cosLat = Math.max(0.25, Math.cos((cellLat * Math.PI) / 180));
      const cellPhase = (hashAtlasSeed(bucket.key) % 3600) * (Math.PI / 1800);

      for (let i = 0; i < count; i++) {
        const p = group[i];
        const h = hashAtlasSeed(p.id || `${bucket.key}:${i}`);
        const jitterAngle = (((h & 0xff) / 255) - 0.5) * 0.44;
        const jitterRadius = 0.90 + (((h >>> 8) & 0xff) / 255) * 0.18;
        const frac = Math.min(1, Math.sqrt((i + 0.5) / count) * jitterRadius);
        const angle = cellPhase + i * GOLDEN_ANGLE_RAD + jitterAngle;
        const dLat = Math.sin(angle) * maxDegLat * frac;
        const dLng = (Math.cos(angle) * maxDegLat * frac) / cosLat;
        const dispLat = Math.max(-85, Math.min(85, cellLat + dLat));
        let dispLng = cellLng + dLng;
        while (dispLng > 180) dispLng -= 360;
        while (dispLng < -180) dispLng += 360;

        dispersedPoints.push({
          ...p,
          dispLat,
          dispLng,
          cellKey: bucket.key,
          cellCount: count
        });
      }
    }

    cells.push({
      key: bucket.key,
      lat: cellLat,
      lng: cellLng,
      count,
      color: best.color || '#007B83',
      priority: Number(best.priority ?? 0),
      leadPoint: { ...best, cellCount: count, dispLat: cellLat, dispLng: cellLng },
      hasFocused
    });
  }

  return { points: dispersedPoints, cells };
}

/**
 * Escala suavemente el radio del punto agregado de celda según log2(count).
 */
export function computeClusterDotRadius(baseRadius, count = 1) {
  const base = Number(baseRadius) || 4.2;
  const c = Math.max(1, Math.floor(Number(count) || 1));
  if (c <= 1) return base;
  return Math.min(base + 3.6, Math.round((base + Math.log2(c) * 0.85) * 10) / 10);
}

/**
 * Deduplica puntos livianos `atlasPoints` del Worker respecto al catálogo completo ya en memoria.
 * Solo conserva puntos con coordenadas macro válidas (`geoExact: null`).
 */
export function mergeAtlasPointsWithCatalog(mappedEntries = [], atlasPoints = [], { localNodeId = '' } = {}) {
  const existingIds = new Set();
  for (const entry of Array.isArray(mappedEntries) ? mappedEntries : []) {
    const id = entry?.item?.id || entry?.item?.idu || entry?.id;
    if (id) existingIds.add(String(id));
  }
  const ownNode = String(localNodeId || '').trim();
  const extras = [];
  for (const pt of Array.isArray(atlasPoints) ? atlasPoints : []) {
    if (!pt || !pt.id) continue;
    const id = String(pt.id);
    if (existingIds.has(id)) continue;
    const valid = parseValidAtlasCoord(pt.lat, pt.lng);
    if (!valid) continue;
    existingIds.add(id);
    const nodeId = String(pt.nodeId || '').trim();
    extras.push({
      id,
      lat: valid.lat,
      lng: valid.lng,
      precision: pt.precision || 'macro_coords',
      isOwn: Boolean(ownNode && nodeId && nodeId === ownNode),
      isLive: Boolean(pt.isLive),
      hasExif: Boolean(pt.hasExif),
      nodeId,
      label: String(pt.label || '').slice(0, 64),
      isLightweightPoint: true
    });
  }
  return extras;
}
