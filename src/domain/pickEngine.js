/**
 * Motor puro para `⌖ pick` (Variante A · v31):
 * - Muestra únicamente las palabras exactas de la foto en el Foco Central por defecto.
 * - Orden por especificidad (`relevant`): envía al final palabras comodín o presentes en ≥ 85% del lote.
 * - Nombre humano legible cuando el archivo tiene timestamp/código técnico.
 * - Respaldo discreto `Top 40 del lote` y soporte 5D + filtro instantáneo sin acentos.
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

const GENERIC_FILLER_TERMS = new Set([
  'fotografia', 'foto', 'imagen', 'imagenes', 'captura', 'escena', 'vista',
  'detalle', 'fondo', 'general', 'elemento', 'objeto', 'primer', 'plano'
]);

const TECHNICAL_TITLE_RE = /^(\d{7,}|img[-_\s]|dsc[-_\s]|pxl[-_\s]|vid[-_\s]|wa\d+|whatsapp\s+image|screenshot|captura|p\d{5,}|copilot_|idu-)/i;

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

export function isGenericPickTerm(term, count = 0, totalUfs = 0) {
  const norm = normalizePickText(term);
  if (!norm) return true;
  if (GENERIC_FILLER_TERMS.has(norm)) return true;
  const tot = Number(totalUfs) || 0;
  const c = Number(count) || 0;
  if (tot >= 4 && c >= Math.ceil(tot * 0.85)) return true;
  return false;
}

export function computeSpecificityScore(entry, totalUfs = 0) {
  const count = Number(entry?.count) || 0;
  const isGen = entry?.isGeneric !== undefined
    ? Boolean(entry.isGeneric)
    : isGenericPickTerm(entry?.term, count, totalUfs);
  if (isGen) return -1000 + count;
  if (count >= 2) {
    const ratio = totalUfs > 0 ? count / totalUfs : 0.35;
    const ideal = Math.max(0.12, 1 - Math.abs(ratio - 0.35));
    return 100 + ideal * 50 + Math.min(count, 30) * 0.4;
  }
  return 10;
}

function trimCleanly(text, maxLen = 34) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const slice = clean.slice(0, maxLen);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace >= 12 ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[,.;:]+$/, '').trim()}…`;
}

function capitalizeFirst(text) {
  const s = String(text || '').trim();
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function formatHumanFocalLabel(item, focalEntries = []) {
  if (!item || typeof item !== 'object') return 'Foto en foco';
  const rawTitle = String(item.title || '').trim();
  if (rawTitle && !TECHNICAL_TITLE_RE.test(rawTitle)) {
    return trimCleanly(rawTitle, 34);
  }
  const desc = String(item.sourceMetadata?.aiDescription || '').trim();
  if (desc) {
    const stripped = desc
      .replace(/^(primer plano de (un|una|los|las)?|fotograf[ií]a de (un|una|los|las)?|foto de (un|una|los|las)?|imagen de (un|una|los|las)?|vista de (un|una|los|las)?)\s+/i, '')
      .trim();
    if (stripped.length >= 3) {
      return trimCleanly(capitalizeFirst(stripped), 34);
    }
  }
  const distinct = (Array.isArray(focalEntries) ? focalEntries : [])
    .filter((e) => e?.term && !e.isGeneric)
    .slice(0, 2)
    .map((e) => capitalizeFirst(e.term));
  if (distinct.length > 0) {
    return trimCleanly(distinct.join(' · '), 34);
  }
  return 'Foto en foco';
}

function compareAlphaEs(a, b) {
  const aNum = /^\d+$/.test(a.term);
  const bNum = /^\d+$/.test(b.term);
  if (aNum !== bNum) return aNum ? 1 : -1;
  if (aNum && bNum) return Number(a.term) - Number(b.term);
  return a.term.localeCompare(b.term, 'es', { sensitivity: 'base' });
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

  const totalUfs = seenIds.size || (Array.isArray(sourceItems) ? sourceItems.length : 0);
  const allEntries = Array.from(termCounts.entries()).map(([term, count]) => ({
    term,
    count,
    dims: termDims.has(term) ? Array.from(termDims.get(term)) : [],
    isGeneric: isGenericPickTerm(term, count, totalUfs)
  }));

  return {
    totalUfs,
    termCounts,
    termDims,
    allEntries
  };
}

/**
 * Extrae únicamente las etiquetas limpias de la foto en el Foco Central,
 * ordenadas por especificidad (rasgos que discriminan primero; comodines y ≥85% al final).
 */
export function extractFocalItemTerms(
  focalItem,
  globalTermCounts = new Map(),
  { isIgnored = () => false, maxTerms = 40, totalUfs = 0, termDims = null } = {}
) {
  if (!focalItem || typeof focalItem !== 'object') return [];
  const seen = new Set();
  const localDims = new Map();
  const collected = [];

  const macro = focalItem.geografia?.macro || {};
  const geoTerms = new Set(
    [macro.ciudad, macro.region, macro.pais]
      .map((v) => String(v || '').trim().toLowerCase())
      .filter(Boolean)
  );

  const pushTerm = (raw, explicitDim = '') => {
    const term = String(typeof raw === 'string' ? raw : raw?.termino || '').trim().toLowerCase();
    if (!term || isIgnored(term)) return;
    if (explicitDim && VALID_DIM_IDS.has(explicitDim)) addDimIfValid(localDims, term, explicitDim);
    if (geoTerms.has(term)) addDimIfValid(localDims, term, 'cultural');
    if (seen.has(term)) return;
    seen.add(term);
    const count = Math.max(1, Number(globalTermCounts?.get?.(term) || 1));
    collected.push({ term, count });
  };

  const byDim = focalItem.atomicTagsByDimension || {};
  for (const [rawDim, list] of Object.entries(byDim)) {
    const dimId = String(rawDim || '').toLowerCase();
    if (!Array.isArray(list)) continue;
    for (const raw of list) pushTerm(raw, dimId);
  }
  for (const raw of (Array.isArray(focalItem.tags) ? focalItem.tags : [])) {
    pushTerm(raw);
  }

  const enriched = collected.map((entry) => {
    const dimsSet = new Set();
    if (localDims.has(entry.term)) {
      for (const d of localDims.get(entry.term)) dimsSet.add(d);
    }
    if (termDims?.has?.(entry.term)) {
      for (const d of termDims.get(entry.term)) dimsSet.add(d);
    }
    return {
      term: entry.term,
      count: entry.count,
      dims: Array.from(dimsSet),
      isGeneric: isGenericPickTerm(entry.term, entry.count, totalUfs)
    };
  });

  enriched.sort((a, b) => {
    const sa = computeSpecificityScore(a, totalUfs);
    const sb = computeSpecificityScore(b, totalUfs);
    if (sb !== sa) return sb - sa;
    return compareAlphaEs(a, b);
  });

  return enriched.slice(0, Math.max(1, Number(maxTerms) || 40));
}

/**
 * Filtra y ordena la lista de etiquetas según modo (`relevant` | `popular` | `az` | `5d`),
 * dimensión 5D y texto de filtro instantáneo.
 */
export function filterAndSortPickTerms(
  entries = [],
  {
    mode = 'relevant',
    dimension = 'all',
    filterText = '',
    selectedTerms = new Set(),
    popularLimit = 40,
    expanded = false,
    totalUfs = 0,
    labelResolver = null
  } = {}
) {
  const q = normalizePickText(filterText);
  const selSet = selectedTerms instanceof Set ? selectedTerms : new Set(Array.isArray(selectedTerms) ? selectedTerms : []);
  const getLabel = typeof labelResolver === 'function' ? labelResolver : null;

  const filtered = (Array.isArray(entries) ? entries : []).filter((entry) => {
    if (!entry?.term) return false;
    const isSel = selSet.has(entry.term);
    if (q) {
      const hitCanon = normalizePickText(entry.term).includes(q);
      const hitLabel = getLabel ? normalizePickText(getLabel(entry.term)).includes(q) : false;
      if (!hitCanon && !hitLabel) return false;
    }
    if (mode === '5d' && dimension && dimension !== 'all' && !isSel) {
      if (!Array.isArray(entry.dims) || !entry.dims.includes(dimension)) return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (mode === 'az') {
      if (getLabel) {
        const la = String(getLabel(a.term) || a.term);
        const lb = String(getLabel(b.term) || b.term);
        return la.localeCompare(lb, undefined, { sensitivity: 'base' });
      }
      return compareAlphaEs(a, b);
    }
    if (mode === 'popular') {
      const ag = a?.isGeneric !== undefined ? Boolean(a.isGeneric) : isGenericPickTerm(a.term, a.count, totalUfs);
      const bg = b?.isGeneric !== undefined ? Boolean(b.isGeneric) : isGenericPickTerm(b.term, b.count, totalUfs);
      if (ag !== bg) return ag ? 1 : -1;
      if (b.count !== a.count) return b.count - a.count;
      return compareAlphaEs(a, b);
    }
    const sa = computeSpecificityScore(a, totalUfs);
    const sb = computeSpecificityScore(b, totalUfs);
    if (sb !== sa) return sb - sa;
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
