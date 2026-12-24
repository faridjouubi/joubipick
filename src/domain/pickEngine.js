/**
 * Motor puro para `⌖ pick` (Fase 1 v30):
 * - Fila superior "Foto en foco" (palabras exactas de la UF central + su frecuencia en el foco/UFI).
 * - Selector rápido: Populares (defecto, Top 40 expandible) | A–Z | 5D (por dimensión POND).
 * - Filtro instantáneo de palabras sin distinción de acentos ni mayúsculas.
 */

export const PICK_DIMENSIONS = [
  { id: 'all', label: 'Todas' },
  { id: 'social', label: 'Social' },
  { id: 'artistico', label: 'Arte' },
  { id: 'funcional', label: 'Uso' },
  { id: 'economico', label: 'Comercial' },
  { id: 'cultural', label: 'Lugar' }
];

const VALID_DIM_IDS = new Set(['social', 'artistico', 'funcional', 'economico', 'cultural']);

export function normalizePickText(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function addDimIfValid(dimMap, term, dimId) {
  if (!term || !VALID_DIM_IDS.has(dimId)) return;
  let set = dimMap.get(term);
  if (!set) {
    set = new Set();
    dimMap.set(term, set);
  }
  set.add(dimId);
}

/**
 * Construye el catálogo deduplicado de etiquetas presentes en `sourceItems`
 * junto con su conteo por UF y sus dimensiones 5D.
 */
export function buildPickTermCatalog({
  sourceItems = [],
  selectedTerms = new Set(),
  isIgnored = () => false
} = {}) {
  const termCounts = new Map();
  const termDims = new Map();
  const seenIds = new Set();

  for (const it of (Array.isArray(sourceItems) ? sourceItems : [])) {
    const uid = it?.id || it?.iduId;
    if (uid && seenIds.has(uid)) continue;
    if (uid) seenIds.add(uid);

    const perItemSeen = new Set();
    const macro = it?.geografia?.macro || {};
    const geoTerms = new Set(
      [macro.ciudad, macro.region, macro.pais]
        .map((v) => String(v || '').trim().toLowerCase())
        .filter(Boolean)
    );

    const byDim = it?.atomicTagsByDimension || {};
    for (const [rawDim, list] of Object.entries(byDim)) {
      const dimId = String(rawDim || '').toLowerCase();
      if (!VALID_DIM_IDS.has(dimId) || !Array.isArray(list)) continue;
      for (const raw of list) {
        const term = String(typeof raw === 'string' ? raw : raw?.termino || '').trim().toLowerCase();
        if (!term || isIgnored(term)) continue;
        addDimIfValid(termDims, term, dimId);
        if (!perItemSeen.has(term)) {
          perItemSeen.add(term);
          termCounts.set(term, (termCounts.get(term) || 0) + 1);
        }
      }
    }

    for (const raw of (Array.isArray(it?.tags) ? it.tags : [])) {
      const term = String(typeof raw === 'string' ? raw : raw?.termino || '').trim().toLowerCase();
      if (!term || isIgnored(term)) continue;
      if (geoTerms.has(term)) addDimIfValid(termDims, term, 'cultural');
      if (!perItemSeen.has(term)) {
        perItemSeen.add(term);
        termCounts.set(term, (termCounts.get(term) || 0) + 1);
      }
    }
  }

  const selIter = selectedTerms instanceof Set ? selectedTerms : new Set(Array.isArray(selectedTerms) ? selectedTerms : []);
  for (const sel of selIter) {
    const cleanSel = String(sel || '').trim().toLowerCase();
    if (cleanSel && !termCounts.has(cleanSel)) {
      termCounts.set(cleanSel, 0);
    }
  }

  const allEntries = Array.from(termCounts.entries()).map(([term, count]) => ({
    term,
    count,
    dims: termDims.has(term) ? Array.from(termDims.get(term)) : []
  }));

  return {
    totalUfs: seenIds.size || (Array.isArray(sourceItems) ? sourceItems.length : 0),
    termCounts,
    termDims,
    allEntries
  };
}

/**
 * Extrae únicamente las etiquetas limpias de la foto en el Foco Central,
 * anotadas con su conteo real dentro del conjunto visible/UFI.
 */
export function extractFocalItemTerms(
  focalItem,
  globalTermCounts = new Map(),
  { isIgnored = () => false, maxTerms = 24 } = {}
) {
  if (!focalItem || typeof focalItem !== 'object') return [];
  const seen = new Set();
  const collected = [];

  const pushTerm = (raw) => {
    const term = String(typeof raw === 'string' ? raw : raw?.termino || '').trim().toLowerCase();
    if (!term || seen.has(term) || isIgnored(term)) return;
    seen.add(term);
    const count = Math.max(1, Number(globalTermCounts?.get?.(term) || 1));
    collected.push({ term, count });
  };

  for (const raw of (Array.isArray(focalItem.tags) ? focalItem.tags : [])) {
    pushTerm(raw);
  }
  const byDim = focalItem.atomicTagsByDimension || {};
  for (const list of Object.values(byDim)) {
    if (!Array.isArray(list)) continue;
    for (const raw of list) pushTerm(raw);
  }

  collected.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.term.localeCompare(b.term, 'es', { sensitivity: 'base' });
  });

  return collected.slice(0, Math.max(1, Number(maxTerms) || 24));
}

function compareAlphaEs(a, b) {
  const aNum = /^\d+$/.test(a.term);
  const bNum = /^\d+$/.test(b.term);
  if (aNum !== bNum) return aNum ? 1 : -1;
  if (aNum && bNum) return Number(a.term) - Number(b.term);
  return a.term.localeCompare(b.term, 'es', { sensitivity: 'base' });
}

/**
 * Filtra y ordena la lista de etiquetas según modo (`popular` | `az` | `5d`),
 * dimensión 5D y texto de filtro instantáneo.
 */
export function filterAndSortPickTerms(
  entries = [],
  {
    mode = 'popular',
    dimension = 'all',
    filterText = '',
    selectedTerms = new Set(),
    popularLimit = 40,
    expanded = false
  } = {}
) {
  const q = normalizePickText(filterText);
  const selSet = selectedTerms instanceof Set ? selectedTerms : new Set(Array.isArray(selectedTerms) ? selectedTerms : []);

  const filtered = (Array.isArray(entries) ? entries : []).filter((entry) => {
    if (!entry?.term) return false;
    const isSel = selSet.has(entry.term);
    if (q && !normalizePickText(entry.term).includes(q)) return false;
    if (mode === '5d' && dimension && dimension !== 'all' && !isSel) {
      if (!Array.isArray(entry.dims) || !entry.dims.includes(dimension)) return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (mode === 'az') return compareAlphaEs(a, b);
    if (b.count !== a.count) return b.count - a.count;
    return compareAlphaEs(a, b);
  });

  const cap = Math.max(5, Number(popularLimit) || 40);
  if (mode === 'popular' && !q && !expanded && sorted.length > cap) {
    return {
      visible: sorted.slice(0, cap),
      totalMatching: sorted.length,
      truncated: true
    };
  }

  return {
    visible: sorted,
    totalMatching: sorted.length,
    truncated: false
  };
}
