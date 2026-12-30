/**
 * Filtros de exploración multidimensional, control (&), singularidad y alcance territorial
 */
import { buildReverseMultilingualMap } from '../i18n/tagGlossary.js';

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

const SEMANTIC_NOISE_TAGS = new Set([
  'fotografia', 'foto', 'imagen', 'vertical', 'horizontal', 'cuadrado',
  'nitida', 'nitido', 'difusa', 'difuso', 'enfoque', 'desenfoque',
  'macro', 'plano', 'primer', 'natural', 'diurno', 'nocturno', 'dia', 'noche',
  'exterior', 'interior', 'luminoso', 'luminosa', 'luz', 'sombra',
  'color', 'colores', 'textura', 'calido', 'calida', 'frio', 'fria',
  'neutro', 'minimalista', 'abierto', 'cerrado', 'fondo', 'sujeto',
  'escena', 'detalle', 'camara', 'estado', 'state',
  'venezuela', 'anzoategui', 'lecheria', 'monagas', 'caracas', 'barcelona', 'maturin'
]);

function getTagWeightsMap(idu) {
  const map = new Map();
  for (const raw of idu?.tags || []) {
    const term = normTagTerm(typeof raw === 'string' ? raw : raw?.termino);
    if (!term || term.length < 2) continue;
    const rawPeso = typeof raw === 'object' && raw?.peso !== undefined ? Number(raw.peso) || 0.7 : 0.75;
    const peso = SEMANTIC_NOISE_TAGS.has(term) ? rawPeso * 0.10 : rawPeso;
    if (!map.has(term) || peso > map.get(term)) map.set(term, peso);
  }
  const macro = idu?.geografia?.macro || {};
  for (const geoPart of [macro.pais, macro.region, macro.ciudad]) {
    const gTerm = normTagTerm(geoPart);
    if (gTerm && !/pendiente|local|dispositivo/.test(gTerm) && !map.has(gTerm)) {
      map.set(gTerm, 0.08);
    }
  }
  return map;
}

function computeTagAffinity(mapA, mapB) {
  if (!mapA || !mapB || mapA.size === 0 || mapB.size === 0) return 0;
  const [small, big] = mapA.size <= mapB.size ? [mapA, mapB] : [mapB, mapA];
  let shared = 0;
  for (const [term, wSmall] of small.entries()) {
    const wBig = big.get(term);
    if (wBig !== undefined) shared += Math.min(wSmall, wBig);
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

  // Mapa temático ancla de las semillas de búsqueda (sin ruido técnico/geográfico).
  const seedAnchorMap = new Map();
  for (const s of seedList) {
    for (const [term, w] of getMap(s).entries()) {
      if (w >= 0.25 && (!seedAnchorMap.has(term) || w > seedAnchorMap.get(term))) {
        seedAnchorMap.set(term, w);
      }
    }
  }

  const R = remaining.length;
  const remMaps = remaining.map(getMap);
  const omegaScores = new Float64Array(R);
  const invSqrtSizes = new Float64Array(R);
  const anchorScores = seedAnchorMap.size > 0 ? new Float64Array(R) : null;
  let activeAnchorCount = 0;

  const flatCache = new Map();
  const getFlatTagList = (it) => {
    const key = it.id || it.iduId || it;
    let entry = flatCache.get(key);
    if (entry) return entry;
    const m = getMap(it);
    const sz = m.size;
    const terms = new Array(sz);
    const ws = new Float64Array(sz);
    let k = 0;
    for (const [term, w] of m.entries()) {
      terms[k] = term;
      ws[k] = w;
      k++;
    }
    entry = { terms, ws, invSqrt: sz > 0 ? 1 / Math.sqrt(sz) : 0 };
    flatCache.set(key, entry);
    return entry;
  };

  const rawPostings = new Map();
  for (let i = 0; i < R; i++) {
    omegaScores[i] = 0.02 * (Number(remaining[i].omega) || 0);
    const m = remMaps[i];
    invSqrtSizes[i] = m.size > 0 ? 1 / Math.sqrt(m.size) : 0;
    if (anchorScores) {
      const s = computeTagAffinity(seedAnchorMap, m);
      anchorScores[i] = s;
      if (s >= 0.06) activeAnchorCount++;
    }
    for (const [term, w] of m.entries()) {
      let bucket = rawPostings.get(term);
      if (!bucket) {
        bucket = { idxs: [], ws: [] };
        rawPostings.set(term, bucket);
      }
      bucket.idxs.push(i);
      bucket.ws.push(w);
    }
  }

  const postingsByTerm = new Map();
  for (const [term, bucket] of rawPostings.entries()) {
    postingsByTerm.set(term, {
      idxs: Int32Array.from(bucket.idxs),
      ws: Float64Array.from(bucket.ws)
    });
  }

  const byOmegaOrder = new Int32Array(R);
  for (let i = 0; i < R; i++) byOmegaOrder[i] = i;
  byOmegaOrder.sort((a, b) => (omegaScores[b] - omegaScores[a]) || (a - b));

  let byAnchorOrder = null;
  if (anchorScores) {
    byAnchorOrder = new Int32Array(R);
    for (let i = 0; i < R; i++) byAnchorOrder[i] = i;
    byAnchorOrder.sort((a, b) => {
      const sa = 1.8 * anchorScores[a] + omegaScores[a];
      const sb = 1.8 * anchorScores[b] + omegaScores[b];
      return (sb - sa) || (a - b);
    });
  }

  const used = new Uint8Array(R);
  const shared1 = new Float64Array(R);
  const shared2 = new Float64Array(R);
  const touchedMark = new Int32Array(R);
  const touchedList = new Int32Array(R);
  let anchorPtr = 0;
  let omegaPtr = 0;

  for (let step = 1; step <= R; step++) {
    const useAnchorMode = Boolean(anchorScores && activeAnchorCount > 0);
    let bestIdx;
    let bestScore;
    if (useAnchorMode) {
      while (used[byAnchorOrder[anchorPtr]]) anchorPtr++;
      bestIdx = byAnchorOrder[anchorPtr];
      bestScore = 1.8 * anchorScores[bestIdx] + omegaScores[bestIdx];
    } else {
      while (used[byOmegaOrder[omegaPtr]]) omegaPtr++;
      bestIdx = byOmegaOrder[omegaPtr];
      bestScore = omegaScores[bestIdx];
    }

    let touchedCount = 0;
    const tail1 = chain.length > 0 ? getFlatTagList(chain[chain.length - 1]) : null;
    if (tail1 && tail1.invSqrt > 0) {
      const terms1 = tail1.terms;
      const ws1 = tail1.ws;
      for (let tIdx = 0; tIdx < terms1.length; tIdx++) {
        const post = postingsByTerm.get(terms1[tIdx]);
        if (!post) continue;
        const wTail = ws1[tIdx];
        const pIdxs = post.idxs;
        const pWs = post.ws;
        for (let p = 0; p < pIdxs.length; p++) {
          const idx = pIdxs[p];
          if (used[idx]) continue;
          if (touchedMark[idx] !== step) {
            touchedMark[idx] = step;
            shared1[idx] = 0;
            shared2[idx] = 0;
            touchedList[touchedCount++] = idx;
          }
          const wItem = pWs[p];
          shared1[idx] += wTail < wItem ? wTail : wItem;
        }
      }
    }

    const tail2 = !useAnchorMode && chain.length > 1 ? getFlatTagList(chain[chain.length - 2]) : null;
    if (tail2 && tail2.invSqrt > 0) {
      const terms2 = tail2.terms;
      const ws2 = tail2.ws;
      for (let tIdx = 0; tIdx < terms2.length; tIdx++) {
        const post = postingsByTerm.get(terms2[tIdx]);
        if (!post) continue;
        const wTail = ws2[tIdx];
        const pIdxs = post.idxs;
        const pWs = post.ws;
        for (let p = 0; p < pIdxs.length; p++) {
          const idx = pIdxs[p];
          if (used[idx]) continue;
          if (touchedMark[idx] !== step) {
            touchedMark[idx] = step;
            shared1[idx] = 0;
            shared2[idx] = 0;
            touchedList[touchedCount++] = idx;
          }
          const wItem = pWs[p];
          shared2[idx] += wTail < wItem ? wTail : wItem;
        }
      }
    }

    for (let k = 0; k < touchedCount; k++) {
      const idx = touchedList[k];
      const a1 = shared1[idx] > 0 && tail1 ? shared1[idx] * tail1.invSqrt * invSqrtSizes[idx] : 0;
      const a2 = tail2 && shared2[idx] > 0 ? shared2[idx] * tail2.invSqrt * invSqrtSizes[idx] : 0;
      const score = useAnchorMode
        ? (1.8 * anchorScores[idx] + 0.35 * a1 + omegaScores[idx])
        : (a1 + 0.45 * a2 + omegaScores[idx]);
      if (score > bestScore || (score === bestScore && idx < bestIdx)) {
        bestScore = score;
        bestIdx = idx;
      }
    }

    used[bestIdx] = 1;
    if (anchorScores && anchorScores[bestIdx] >= 0.06) activeAnchorCount--;
    chain.push(remaining[bestIdx]);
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
  return { s: bestS, rank, homes, minRepeatPx: bestScore };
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

export const MOSAIC_STEP_X = 142;
export const MOSAIC_STEP_Y = 112;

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

function extractTagWeightMap(item) {
  const map = new Map();
  for (const raw of item?.tags || []) {
    const term = typeof raw === 'string' ? raw : raw?.termino;
    if (!term) continue;
    const key = normTagTerm(term);
    if (key.length < 2) continue;
    const rawWeight = Number(typeof raw === 'object' ? raw?.peso : 0.75) || 0.75;
    const weight = SEMANTIC_NOISE_TAGS.has(key) ? rawWeight * 0.12 : rawWeight;
    if (!map.has(key) || map.get(key) < weight) map.set(key, weight);
  }
  return map;
}

function tagMapSimilarity(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  let union = 0;
  for (const [k, wa] of a) {
    const wb = b.get(k) || 0;
    inter += Math.min(wa, wb);
    union += Math.max(wa, wb);
  }
  for (const [k, wb] of b) {
    if (!a.has(k)) union += wb;
  }
  return union > 0 ? inter / union : 0;
}

function angularDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d);
}

/**
 * Reordena las UF del pool según afinidad temática hacia el ángulo cardinal de
 * cada ranura `homes[i]` de la retícula anti-repetición, preservando intactos
 * `bestS` y `minRepeatPx` (cero impacto en no-repetición por pantalla) y
 * manteniendo el foco principal en el centro `(0,0)`.
 */
export function organizeDirectionalPool(pool, { lockedPrefixCount = 1 } = {}) {
  const list = Array.isArray(pool) ? pool : [];
  const n = list.length;
  if (n <= 4) return list;

  const { homes } = getLatticeInfo(n);
  if (!Array.isArray(homes) || homes.length !== n) return list;

  const tagMaps = list.map(extractTagWeightMap);

  // 1. Elegir hasta K=8 faros temáticos diversos desde las UF mejor posicionadas
  const sampleLimit = Math.min(n, 72);
  const targetK = Math.min(8, Math.max(3, Math.floor(Math.sqrt(n))));
  const seeds = [0];
  while (seeds.length < targetK) {
    let bestIdx = -1;
    let lowestMaxSim = Infinity;
    for (let i = 1; i < sampleLimit; i++) {
      if (seeds.includes(i)) continue;
      let maxSim = 0;
      for (const s of seeds) {
        const sim = tagMapSimilarity(tagMaps[i], tagMaps[s]);
        if (sim > maxSim) maxSim = sim;
      }
      if (maxSim < lowestMaxSim) {
        lowestMaxSim = maxSim;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) break;
    seeds.push(bestIdx);
  }

  // Ordenar los faros para que temas vecinos compartan transición suave en el círculo
  const orderedSeeds = [seeds[0]];
  const remainingSeeds = seeds.slice(1);
  while (remainingSeeds.length > 0) {
    const last = orderedSeeds[orderedSeeds.length - 1];
    let bestPos = 0;
    let bestSim = -1;
    for (let i = 0; i < remainingSeeds.length; i++) {
      const sim = tagMapSimilarity(tagMaps[last], tagMaps[remainingSeeds[i]]);
      if (sim > bestSim) {
        bestSim = sim;
        bestPos = i;
      }
    }
    orderedSeeds.push(remainingSeeds.splice(bestPos, 1)[0]);
  }

  const seedAngles = orderedSeeds.map((_, idx) => (2 * Math.PI * idx) / orderedSeeds.length - Math.PI);

  // 2. Calcular el ángulo temático orgánico de cada UF
  const itemAngles = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let sx = 0;
    let sy = 0;
    let totalW = 0;
    for (let k = 0; k < orderedSeeds.length; k++) {
      const sim = tagMapSimilarity(tagMaps[i], tagMaps[orderedSeeds[k]]);
      const w = sim * sim + 0.001;
      sx += w * Math.cos(seedAngles[k]);
      sy += w * Math.sin(seedAngles[k]);
      totalW += w;
    }
    itemAngles[i] = totalW > 0 ? Math.atan2(sy, sx) : ((i * 2.39996) % (2 * Math.PI)) - Math.PI;
  }

  // 3. Asignar ranura 0 al foco principal; mantener coincidencias exactas bloqueadas en el anillo interior
  const result = new Array(n);
  result[0] = list[0];

  const lockCount = Math.max(1, Math.min(n, Math.trunc(Number(lockedPrefixCount) || 1)));
  const lockedAvailable = [];
  for (let i = 1; i < lockCount; i++) lockedAvailable.push(i);
  for (let slot = 1; slot < lockCount; slot++) {
    const slotAng = homes[slot].ang;
    let bestPos = 0;
    let bestCost = Infinity;
    const scanLen = lockedAvailable.length;
    for (let p = 0; p < scanLen; p++) {
      const itemIdx = lockedAvailable[p];
      const angDist = angularDiff(itemAngles[itemIdx], slotAng);
      const relPenalty = (p / Math.max(1, scanLen)) * 0.45;
      const cost = angDist + relPenalty;
      if (cost < bestCost) {
        bestCost = cost;
        bestPos = p;
      }
    }
    const chosenIdx = lockedAvailable.splice(bestPos, 1)[0];
    result[slot] = list[chosenIdx];
  }

  const outerAvailable = [];
  for (let i = lockCount; i < n; i++) outerAvailable.push(i);
  const windowSize = Math.max(8, Math.min(28, Math.ceil(outerAvailable.length * 0.18)));
  for (let slot = lockCount; slot < n; slot++) {
    const slotAng = homes[slot].ang;
    const scanLen = Math.min(outerAvailable.length, windowSize);
    let bestPos = 0;
    let bestCost = Infinity;
    for (let p = 0; p < scanLen; p++) {
      const itemIdx = outerAvailable[p];
      const angDist = angularDiff(itemAngles[itemIdx], slotAng);
      const relPenalty = (p / Math.max(1, scanLen)) * 0.65;
      const cost = angDist + relPenalty;
      if (cost < bestCost) {
        bestCost = cost;
        bestPos = p;
      }
    }
    const chosenIdx = outerAvailable.splice(bestPos, 1)[0];
    result[slot] = list[chosenIdx];
  }

  return result;
}

const MULTILINGUAL_QUERY_MAP = Object.freeze({
  // Alemán / Inglés / Francés / Portugués / Italiano -> Español canónico
  kaffee: ['cafe', 'cafeteria'], coffee: ['cafe', 'cafeteria'], kaffe: ['cafe'],
  coffeeshop: ['cafeteria', 'cafe'], kaffeehaus: ['cafeteria', 'cafe'],
  tasse: ['taza'], cup: ['taza'], mug: ['taza'],
  tisch: ['mesa'], table: ['mesa'],
  teller: ['plato'], plate: ['plato'], assiette: ['plato'],
  fenster: ['ventana'], window: ['ventana'], fenetre: ['ventana'],
  glas: ['vidrio'], glass: ['vidrio'], verre: ['vidrio'],
  metall: ['metal'], metal: ['metal'],
  spiegel: ['espejo', 'reflejo'], mirror: ['espejo'], reflection: ['reflejo'], reflexion: ['reflejo'],
  mann: ['hombre'], man: ['hombre'], homme: ['hombre'],
  frau: ['mujer'], woman: ['mujer'], femme: ['mujer'],
  familie: ['familia'], family: ['familia'], famille: ['familia'],
  freund: ['amigo'], friend: ['amigo'], ami: ['amigo'],
  kind: ['nino', 'nina'], child: ['nino', 'nina'], boy: ['nino'], girl: ['nina'],
  hand: ['mano'], main: ['mano'],
  lacheln: ['sonreir'], smile: ['sonreir'], sourire: ['sonreir'],
  sitzen: ['sentado'], sitting: ['sentado'],
  treffen: ['reunion'], meeting: ['reunion'],
  restaurant: ['restaurante'],
  auto: ['auto', 'camioneta'], car: ['auto', 'camioneta'], truck: ['camioneta'], lkw: ['camioneta'],
  haus: ['casa'], house: ['casa'], maison: ['casa'],
  hund: ['perro'], dog: ['perro'], chien: ['perro'],
  katze: ['gato'], cat: ['gato'], chat: ['gato'],
  baum: ['arbol'], tree: ['arbol'], arbre: ['arbol'],
  strand: ['playa'], beach: ['playa'], plage: ['playa'],
  meer: ['mar'], sea: ['mar'], ocean: ['mar'],
  berg: ['montana'], mountain: ['montana'],
  stadt: ['ciudad'], city: ['ciudad'], ville: ['ciudad'],
  strasse: ['calle'], street: ['calle'], rue: ['calle'],
  kuche: ['cocina'], kitchen: ['cocina'], cuisine: ['cocina'],
  bad: ['bano'], bathroom: ['bano'], toilette: ['bano', 'sanitario']
});

/**
 * Expande tokens de búsqueda multilingües (DE/EN/FR/PT/IT) hacia sus
 * equivalentes canónicos en español para búsquedas globales en el UFI.
 */
export function expandMultilingualSearchTokens(tokens = []) {
  const glossaryMap = buildReverseMultilingualMap();
  const out = new Set();
  for (const raw of tokens) {
    const clean = normTagTerm(raw);
    if (!clean) continue;
    out.add(clean);
    const mapped = MULTILINGUAL_QUERY_MAP[clean];
    if (mapped) {
      for (const m of mapped) out.add(m);
    }
    const gMapped = glossaryMap[clean];
    if (gMapped) {
      for (const m of gMapped) out.add(m);
    }
  }
  return Array.from(out);
}

export const ALL_PONDER_DIMENSIONS = Object.freeze(['social', 'tecnica', 'artistica', 'comercial', 'cultural']);

export const PONDER_WEIGHTS = Object.freeze({
  social: 0.15,
  tecnica: 0.25,
  artistica: 0.25,
  comercial: 0.15,
  cultural: 0.20
});

/**
 * Calcula un puntaje temporal en memoria SOLO para el ordenamiento gráfico del mosaico
 * según las dimensiones POND activas. Nunca muta el IDU ni modifica Ω, JPK o VF.
 */
export function computeGraphicPonderScore(item, activeDimensions = ALL_PONDER_DIMENSIONS) {
  const dims = item?.dimensions || item?.publicData?.scores || {};
  const list = Array.isArray(activeDimensions)
    ? activeDimensions
    : Array.from(activeDimensions || ALL_PONDER_DIMENSIONS);
  let weighted = 0;
  let weightSum = 0;
  for (const key of ALL_PONDER_DIMENSIONS) {
    if (!list.includes(key)) continue;
    const w = PONDER_WEIGHTS[key] || 0;
    weighted += w * (Number(dims[key]) || 0);
    weightSum += w;
  }
  if (weightSum <= 0) return Number(item?.omega) || 0;
  return weighted / weightSum;
}

/**
 * Devuelve una nueva copia ordenada del pool según las dimensiones POND activas.
 * Jamás modifica los objetos IDU originales.
 */
export function sortPoolByActivePonderDimensions(items = [], activeDimensions = ALL_PONDER_DIMENSIONS, tieBreakerFn = null) {
  if (!Array.isArray(items) || items.length <= 1) return Array.isArray(items) ? [...items] : [];
  const activeArr = Array.isArray(activeDimensions)
    ? activeDimensions
    : Array.from(activeDimensions || ALL_PONDER_DIMENSIONS);
  return [...items].sort((a, b) => {
    const scoreDiff = computeGraphicPonderScore(b, activeArr) - computeGraphicPonderScore(a, activeArr);
    if (Math.abs(scoreDiff) > 1e-6) return scoreDiff;
    if (typeof tieBreakerFn === 'function') {
      const tb = tieBreakerFn(a, b);
      if (tb !== 0) return tb;
    }
    return (Number(b?.omega) || 0) - (Number(a?.omega) || 0);
  });
}

/**
 * Genera hasta `count` coordenadas únicas { row, col } ordenadas en espiral concéntrica
 * desde (0, 0) para vistas estrictas (Mi GP, colecciones, fechas) sin clonar teselas.
 */
export function buildUniqueSpiralCoords(count, maxRadius = 6) {
  const n = Math.max(0, Math.floor(Number(count) || 0));
  if (n === 0) return [];
  const r = Math.max(0, Math.floor(Number(maxRadius) || 0));
  const coords = [];
  for (let row = -r; row <= r; row++) {
    for (let col = -r; col <= r; col++) {
      coords.push({
        row,
        col,
        ring: Math.max(Math.abs(row), Math.abs(col)),
        distSq: row * row + col * col,
        angle: Math.atan2(row, col)
      });
    }
  }
  coords.sort((a, b) => {
    if (a.ring !== b.ring) return a.ring - b.ring;
    if (a.distSq !== b.distSq) return a.distSq - b.distSq;
    return a.angle - b.angle;
  });
  return coords.slice(0, n).map(({ row, col }) => ({ row, col }));
}
