/**
 * Política pura del Atlas Fotográfico JoubiPick (sin DOM ni Leaflet).
 * - Rechaza coordenadas nulas, vacías, fuera de rango y Null Island (0, 0).
 * - Nunca inventa una ubicación en Caracas ni en el océano: UF sin ubicación macro real
 *   se contabilizan en `unlocatedCount` y no se dibujan como pines falsos.
 * - Excluye documentos sensibles, menores identificables, OPOND > 0.50, Ω <= 0 y SVG placeholders.
 * - Redondea coordenadas de eventos a cuadrícula macro (2 decimales, ~1.1 km, geoExact: null).
 */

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
  if (src.containsMinor === true) return false;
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
  return null;
}

export function partitionAtlasItems(items = [], knownHubs = ATLAS_KNOWN_HUBS) {
  const mapped = [];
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
      continue;
    }
    mapped.push({ item, base });
    if (item.isUserUpload) ownCount++;
    else ufiCount++;
  }

  return { mapped, unlocatedCount, excludedBlockedCount, ownCount, ufiCount };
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

  return {
    id,
    kind,
    title: String(raw.title || '').trim().slice(0, 120),
    description: String(raw.description || 'Convocatoria instalada en el Atlas Fotográfico JoubiPick.').trim().slice(0, 400),
    reward: String(raw.reward || 'Participación abierta en Atlas').trim().slice(0, 120),
    organizerRole,
    organizer: String(raw.organizer || `Comunidad ${organizerRole}`).trim().slice(0, 80),
    nodeId: String(raw.nodeId || 'NODE-local').slice(0, 64),
    tags,
    keywords: tags.join(', '),
    status: String(raw.status || 'active'),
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
