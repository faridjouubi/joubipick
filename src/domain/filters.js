/**
 * Filtros de exploración multidimensional, control (&), singularidad y alcance territorial
 */
export class SearchFilters {
  constructor() {
    this.dimensionsMin = {
      social: 0,
      tecnica: 0,
      artistica: 0,
      comercial: 0,
      cultural: 0
    };
    this.onlyAvailable = false;
    this.controlState = 'verificado'; // verificado | retirado_anonimizado | cuarentena_judicial | null
    this.highSingularityOnly = false;
    this.visibilityScope = null;
    this.maxPrice = null;
    this.authorRole = null; // PI, PE, PP
  }

  /**
   * Verifica si un IDU cumple con los filtros activos
   * @param {import('./idu.js').IDU} idu
   * @returns {boolean}
   */
  matches(idu) {
    if (idu.controlState === 'cuarentena_judicial') return false;
    if (this.controlState && idu.controlState && idu.controlState !== this.controlState) return false;
    if (this.onlyAvailable && !idu.available) return false;
    if (this.highSingularityOnly && !idu.highSingularityByUnsetStatus) return false;
    if (this.visibilityScope && idu.diffusionSettings?.visibilityScope !== this.visibilityScope) return false;
    if (this.maxPrice !== null && idu.priceUSDT > this.maxPrice) return false;

    for (const [dim, minVal] of Object.entries(this.dimensionsMin)) {
      if ((idu.dimensions[dim] || 0) < minVal) {
        return false;
      }
    }
    return true;
  }
}

function normTagTerm(val) {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function getTagWeightsMap(idu) {
  const map = new Map();
  for (const raw of idu?.tags || []) {
    const term = normTagTerm(typeof raw === 'string' ? raw : raw?.termino);
    if (!term || term.length < 2) continue;
    const peso = typeof raw === 'object' && raw?.peso !== undefined ? Number(raw.peso) || 0.7 : 0.75;
    if (!map.has(term) || peso > map.get(term)) map.set(term, peso);
  }
  const macro = idu?.geografia?.macro || {};
  for (const geoPart of [macro.pais, macro.region, macro.ciudad]) {
    const gTerm = normTagTerm(geoPart);
    if (gTerm && !/pendiente|local|dispositivo/.test(gTerm) && !map.has(gTerm)) {
      map.set(gTerm, 0.55);
    }
  }
  return map;
}

function computeTagAffinity(mapA, mapB) {
  if (!mapA || !mapB || mapA.size === 0 || mapB.size === 0) return 0;
  let shared = 0;
  for (const [term, wA] of mapA.entries()) {
    const wB = mapB.get(term);
    if (wB !== undefined) shared += Math.min(wA, wB);
  }
  if (shared <= 0) return 0;
  return shared / Math.sqrt(mapA.size * mapB.size);
}

/**
 * Ordena el universo de UF en una cadena asociativa semántica continua:
 * parte de las coincidencias exactas de entrada (`seeds`) y encadena el resto
 * del catálogo por palabras compartidas para que al navegar se cambie de tema suavemente.
 */
export function buildSemanticAssociativeSequence(seeds = [], universe = []) {
  const seedList = Array.isArray(seeds) ? seeds.filter(Boolean) : [];
  const allList = Array.isArray(universe) ? universe.filter(Boolean) : [];
  if (seedList.length === 0 && allList.length === 0) return [];

  const chain = [];
  const seenIds = new Set();
  const seenMedia = new Set();
  const mediaKey = (it) => String(it.thumbnailUrl || it.mediaUrl || '');
  for (const s of seedList) {
    const sid = s.id || s.iduId;
    if (sid && seenIds.has(sid)) continue;
    const mk = mediaKey(s);
    if (mk && seenMedia.has(mk)) continue;
    if (sid) seenIds.add(sid);
    if (mk) seenMedia.add(mk);
    chain.push(s);
  }

  const remaining = [];
  for (const item of allList) {
    const iid = item.id || item.iduId;
    if (iid && seenIds.has(iid)) continue;
    const mk = mediaKey(item);
    if (mk && seenMedia.has(mk)) continue;
    if (iid) seenIds.add(iid);
    if (mk) seenMedia.add(mk);
    remaining.push(item);
  }

  if (remaining.length === 0) return chain;

  const tagCache = new Map();
  const getMap = (it) => {
    const key = it.id || it.iduId || it;
    if (!tagCache.has(key)) tagCache.set(key, getTagWeightsMap(it));
    return tagCache.get(key);
  };

  while (remaining.length > 0) {
    const tail1 = chain.length > 0 ? getMap(chain[chain.length - 1]) : null;
    const tail2 = chain.length > 1 ? getMap(chain[chain.length - 2]) : null;

    let bestIdx = 0;
    let bestScore = -1;

    for (let i = 0; i < remaining.length; i++) {
      const cand = remaining[i];
      const cMap = getMap(cand);
      const a1 = tail1 ? computeTagAffinity(tail1, cMap) : 0;
      const a2 = tail2 ? computeTagAffinity(tail2, cMap) : 0;
      const score = a1 + 0.45 * a2 + 0.02 * (Number(cand.omega) || 0);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    const [picked] = remaining.splice(bestIdx, 1);
    chain.push(picked);
  }

  return chain;
}

/**
 * Índice determinista en espiral cuadrada sobre la malla infinita:
 * ubica la mejor coincidencia en (0, 0) y recorre cada anillo alrededor sin
 * repetir ni espejar fotos mientras existan UF disponibles en la cadena semántica.
 */
function spiralPosition(r, c) {
  if (r === 0 && c === 0) return 0;
  const k = Math.max(Math.abs(r), Math.abs(c));
  const ringStart = (2 * k - 1) * (2 * k - 1);
  let offset = 0;
  if (c === k && r > -k) {
    offset = r + k - 1;
  } else if (r === k && c < k) {
    offset = 2 * k + (k - 1 - c);
  } else if (c === -k && r < k) {
    offset = 4 * k + (k - 1 - r);
  } else {
    offset = 6 * k + (c + k - 1);
  }
  return ringStart + offset;
}

export function pickSemanticTileIndex(row, col, seedCount, poolLength) {
  if (poolLength <= 1) return 0;
  const r = Math.trunc(Number(row) || 0);
  const c = Math.trunc(Number(col) || 0);

  const spiralPos = spiralPosition(r, c);
  if (spiralPos < poolLength) return spiralPos;

  // Reaparición solo cuando la espiral agota el catálogo: se continúa con una malla
  // de paso áureo (vecinos distintos, repeticiones lo más lejos posible) evitando
  // además igualar a cualquier vecino que aún pertenezca a la primera pasada única.
  const stepV = Math.max(2, Math.round(poolLength * 0.6180339887));
  const stepH = Math.max(1, Math.round(poolLength * 0.2360679775));
  let v = (((r * stepV + c * stepH) % poolLength) + poolLength) % poolLength;
  for (let tries = 0; tries < poolLength; tries++) {
    let clash = false;
    for (let dr = -1; dr <= 1 && !clash; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        if (spiralPosition(r + dr, c + dc) === v) { clash = true; break; }
      }
    }
    if (!clash) break;
    v = (v + 1) % poolLength;
  }
  return v;
}

export const MOSAIC_STEP_X = 170;
export const MOSAIC_STEP_Y = 136;

/**
 * Calcula las coordenadas dispersas y rotación sutil de una celda `(row, col)`
 * sobre la malla invisible escalonada del mosaico sin solapamiento excesivo.
 */
export function computeLatticeCellPosition(row, col) {
  const xShift = row % 2 !== 0 ? MOSAIC_STEP_X * 0.5 : 0;
  const jitterX = ((((col * 17 + row * 29) % 13) + 13) % 13) - 6;
  const jitterY = ((((col * 23 + row * 19) % 11) + 11) % 11) - 5;
  const jitterRot = (((((col * 7 + row * 11) % 17) + 17) % 17) - 8) * 0.0065;
  return {
    x: col * MOSAIC_STEP_X + xShift + jitterX,
    y: row * MOSAIC_STEP_Y + jitterY,
    jitterRot
  };
}
