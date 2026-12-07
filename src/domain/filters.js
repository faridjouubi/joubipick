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
  for (const s of seedList) {
    const sid = s.id || s.iduId;
    if (sid && seenIds.has(sid)) continue;
    if (sid) seenIds.add(sid);
    chain.push(s);
  }

  const remaining = [];
  for (const item of allList) {
    const iid = item.id || item.iduId;
    if (iid && seenIds.has(iid)) continue;
    if (iid) seenIds.add(iid);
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
 * Índice determinista sobre la malla infinita: mantiene las coincidencias exactas
 * en el foco central y deriva suavemente por la secuencia semántica sin saltos bruscos.
 */
export function pickSemanticTileIndex(row, col, seedCount, poolLength) {
  if (poolLength <= 1) return 0;
  const sc = Math.max(1, Math.min(poolLength, Number(seedCount) || 1));
  if (row === 0 && col === 0) return 0;

  const ringDist = Math.hypot(col, row * 1.15);
  const innerRadius = Math.min(2.6, Math.max(1.1, Math.sqrt(sc) * 0.85));

  if (ringDist <= innerRadius) {
    return Math.abs(row * 3 + col * 5) % sc;
  }

  const angle = Math.atan2(row, col);
  const branchMax = Math.min(2, Math.floor((poolLength - 1) / 3));
  const branchOffset = (Math.sin(angle * 2) * 0.5 + 0.5) * branchMax;
  const pos = Math.floor(sc + (ringDist - innerRadius) * 0.92 + branchOffset);

  const period = (poolLength - 1) * 2;
  const m = ((pos % period) + period) % period;
  return m < poolLength ? m : period - m;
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
