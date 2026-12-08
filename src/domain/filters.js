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
 * Distribución por RETÍCULA PERIÓDICA ÓPTIMA (lattice).
 *
 * La foto de cada celda (row, col) es  v = (row·s + col) mod N,  donde N = fotos únicas.
 * Una misma v se repite solo en los vectores (dr, dc) con dr·s + dc ≡ 0 (mod N): una
 * retícula regular de repeticiones. Se elige el paso `s` que MAXIMIZA la distancia física
 * mínima entre repeticiones (estructura tipo "punto de Fibonacci"), usando la geometría
 * real de la malla (paso 170×136 px y media columna de desfase en filas impares).
 *
 * Para conservar la curaduría (las más coincidentes al centro), cada v se ordena por la
 * distancia a (0,0) de su representante más cercano al origen: la mejor foto queda en el
 * centro, y cada foto aparece exactamente UNA vez en el bloque de N celdas que rodea el
 * foco; fuera de ese bloque reaparece espaciada de forma regular y continua (infinito).
 */
const LATTICE_CACHE = new Map();

function physicalCellDistance(dr, dc) {
  const dy = dr * MOSAIC_STEP_Y;
  const base = dc * MOSAIC_STEP_X;
  if (Math.abs(dr) % 2 === 0) return Math.hypot(base, dy);
  const half = MOSAIC_STEP_X * 0.5;
  return Math.hypot(Math.min(Math.abs(base - half), Math.abs(base + half)), dy);
}

function minRepeatDistance(s, n, maxRows) {
  let best = Infinity;
  for (let dr = 1; dr <= maxRows; dr++) {
    const dc0 = (((-dr * s) % n) + n) % n;
    const d = Math.min(physicalCellDistance(dr, dc0), physicalCellDistance(dr, dc0 - n));
    if (d < best) best = d;
  }
  return Math.min(best, physicalCellDistance(0, n));
}

function buildLatticeTable(n) {
  const maxRows = Math.max(2, Math.min(n - 1, Math.ceil(Math.sqrt(n)) * 2 + 4));
  const golden = Math.round(n * 0.6180339887);
  const candidates = [];
  if (n <= 6000) {
    for (let s = 1; s < n; s++) candidates.push(s);
  } else {
    for (let s = Math.max(1, golden - 400); s <= Math.min(n - 1, golden + 400); s++) candidates.push(s);
  }

  let bestS = 1;
  let bestScore = -1;
  for (const s of candidates) {
    const score = minRepeatDistance(s, n, maxRows);
    if (score > bestScore + 1e-9) {
      bestScore = score;
      bestS = s;
    }
  }

  const half = n / 2;
  const homes = new Array(n);
  for (let v = 0; v < n; v++) {
    let bestD = Infinity;
    let bestAng = 0;
    for (let r = -maxRows; r <= maxRows; r++) {
      const c0 = (((v - r * bestS) % n) + n) % n;
      const c = c0 > half ? c0 - n : c0;
      const x = c * MOSAIC_STEP_X + (Math.abs(r) % 2 === 1 ? MOSAIC_STEP_X * 0.5 : 0);
      const y = r * MOSAIC_STEP_Y;
      const d = Math.hypot(x, y);
      if (d < bestD - 1e-9) {
        bestD = d;
        bestAng = Math.atan2(y, x);
      }
    }
    homes[v] = { v, d: bestD, ang: bestAng };
  }
  homes.sort((a, b) => (a.d - b.d) || (a.ang - b.ang) || (a.v - b.v));
  const rank = new Int32Array(n);
  for (let i = 0; i < n; i++) rank[homes[i].v] = i;
  return { s: bestS, rank, minRepeatPx: bestScore };
}

export function getLatticeInfo(poolLength) {
  const n = Math.max(1, Math.trunc(Number(poolLength) || 1));
  if (!LATTICE_CACHE.has(n)) {
    if (LATTICE_CACHE.size >= 6) LATTICE_CACHE.delete(LATTICE_CACHE.keys().next().value);
    LATTICE_CACHE.set(n, n <= 1 ? { s: 1, rank: new Int32Array(1), minRepeatPx: Infinity } : buildLatticeTable(n));
  }
  return LATTICE_CACHE.get(n);
}

export function pickSemanticTileIndex(row, col, seedCount, poolLength) {
  if (poolLength <= 1) return 0;
  const r = Math.trunc(Number(row) || 0);
  const c = Math.trunc(Number(col) || 0);
  const { s, rank } = getLatticeInfo(poolLength);
  const v = (((r * s + c) % poolLength) + poolLength) % poolLength;
  return rank[v];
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
