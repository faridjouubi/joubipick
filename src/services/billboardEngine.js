/**
 * Motor Comercial y Contextual de la Valla JoubiPick.
 * - Etiqueta de publicidad pagada: PATROCINADO
 * - Frecuencia por defecto: 5 segundos
 * - Capacidad por defecto: 1 valla visible en pantalla (escalable a 2 si el crecimiento comercial lo requiere)
 * - Proporción de rotación recomendada: 2 patrocinados + 1 concurso/misión/evento + 1 difusión JoubiPick
 * - Selección contextual sin rastreo personal: usa únicamente las etiquetas activas del mosaico actual.
 * - Métricas 100% anónimas agregadas por campaña (impresiones, clics, CTR%).
 */

import {
  isBillboardActiveAt
} from '../domain/billboardPolicy.js';

export const EVENTS_CONFIG_KEY = 'joubipick_events_config_v1';
export const BILLBOARD_FREQ_KEY = 'joubipick_billboard_freq_sec_v1';
export const BILLBOARD_MAX_VISIBLE_KEY = 'joubipick_billboard_max_visible_v1';
export const BILLBOARD_METRICS_KEY = 'joubipick_billboard_metrics_v1';
export const DEFAULT_BILLBOARD_FREQ_SEC = 5;
export const DEFAULT_MAX_VISIBLE_BILLBOARDS = 1;

function normWord(val) {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function parseKeywordsCsv(raw) {
  return Array.from(new Set(
    String(raw || '')
      .split(/[,;\s]+/)
      .map((w) => normWord(w).replace(/[^a-z0-9]/g, ''))
      .filter((w) => w.length >= 2)
  ));
}

export function getBillboardSettings() {
  let freqSec = DEFAULT_BILLBOARD_FREQ_SEC;
  let maxVisible = DEFAULT_MAX_VISIBLE_BILLBOARDS;
  try {
    if (typeof localStorage !== 'undefined') {
      const f = Number(localStorage.getItem(BILLBOARD_FREQ_KEY));
      if (Number.isFinite(f) && f >= 3 && f <= 60) freqSec = f;
      const m = Number(localStorage.getItem(BILLBOARD_MAX_VISIBLE_KEY));
      if (m === 1 || m === 2) maxVisible = m;
    }
  } catch {}
  return { freqSec, maxVisible };
}

export function saveBillboardSettings({ freqSec, maxVisible } = {}) {
  try {
    if (typeof localStorage === 'undefined') return;
    if (Number.isFinite(Number(freqSec))) {
      const clamped = Math.max(3, Math.min(60, Number(freqSec)));
      localStorage.setItem(BILLBOARD_FREQ_KEY, String(clamped));
    }
    if (maxVisible === 1 || maxVisible === 2) {
      localStorage.setItem(BILLBOARD_MAX_VISIBLE_KEY, String(maxVisible));
    }
  } catch {}
}

export function getBillboardMetrics() {
  try {
    if (typeof localStorage === 'undefined') return {};
    const parsed = JSON.parse(localStorage.getItem(BILLBOARD_METRICS_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveBillboardMetrics(map) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(BILLBOARD_METRICS_KEY, JSON.stringify(map));
  } catch {}
}

export function recordBillboardImpression(campaignId) {
  const id = String(campaignId || '').trim();
  if (!id) return;
  const map = getBillboardMetrics();
  const cur = map[id] || { impressions: 0, clicks: 0 };
  cur.impressions = (Number(cur.impressions) || 0) + 1;
  map[id] = cur;
  saveBillboardMetrics(map);
}

export function recordBillboardClick(campaignId) {
  const id = String(campaignId || '').trim();
  if (!id) return;
  const map = getBillboardMetrics();
  const cur = map[id] || { impressions: 0, clicks: 0 };
  cur.clicks = (Number(cur.clicks) || 0) + 1;
  map[id] = cur;
  saveBillboardMetrics(map);
}

export function formatMetricsReport(campaigns = []) {
  const metrics = getBillboardMetrics();
  const lines = ['Reporte Anónimo de Valla JoubiPick (sin datos personales)'];
  for (const c of campaigns) {
    const id = c.id || c.title || 'campana';
    const m = metrics[id] || { impressions: 0, clicks: 0 };
    const ctr = m.impressions > 0 ? ((m.clicks / m.impressions) * 100).toFixed(1) : '0.0';
    lines.push(`- [${c.kind || 'PATROCINADO'}] ${c.title || id} · Impresiones: ${m.impressions} · Clics: ${m.clicks} · CTR: ${ctr}%`);
  }
  lines.push('— Un desarrollo del Centro Integrado de Pensamiento · C.I.P.');
  return lines.join('\n');
}

export function evaluateDestinationTrust(rawUrl, campaignId = 'valla') {
  const clean = String(rawUrl || '').trim();
  if (!clean) {
    return { valid: false, isHttps: false, host: '', safeUrl: '', warnings: ['Sin enlace externo configurado'] };
  }
  try {
    const u = new URL(clean);
    const isHttps = u.protocol === 'https:';
    const host = u.hostname.replace(/^www\./i, '');
    const warnings = [];
    if (!isHttps) warnings.push('Conexión sin cifrado HTTPS');
    if (/(bit\.ly|tinyurl\.com|t\.co|rb\.gy|shorturl)/i.test(host)) {
      warnings.push('Enlace acortado: verifica el destino antes de continuar');
    }
    if (!u.searchParams.has('utm_source')) u.searchParams.set('utm_source', 'joubipick');
    if (!u.searchParams.has('utm_medium')) u.searchParams.set('utm_medium', 'valla');
    if (!u.searchParams.has('utm_campaign')) {
      u.searchParams.set('utm_campaign', normWord(campaignId).replace(/[^a-z0-9_-]/g, '').slice(0, 32) || 'valla');
    }
    return {
      valid: u.protocol === 'https:' || u.protocol === 'http:',
      isHttps,
      host,
      safeUrl: u.toString(),
      warnings
    };
  } catch {
    return { valid: false, isHttps: false, host: '', safeUrl: '', warnings: ['URL con formato inválido'] };
  }
}

/**
 * Construye la secuencia de diapositivas de la valla aplicando:
 *  - Etiqueta `PATROCINADO` para campañas comerciales/promocionales
 *  - Priorización contextual por palabras clave activas del mosaico (sin rastreo personal)
 *  - Proporción recomendada 2 patrocinados : 1 concurso/misión/evento : 1 difusión JoubiPick
 */
export function buildContextualBillboardSlides({
  customConfigs = [],
  globalBillboards = [],
  atlasEvents = [],
  promotedCollections = [],
  publicNews = [],
  activeTags = [],
  activeRegion = '',
  nowMs = Date.now()
} = {}) {
  const solidPalette = ['#0B57D0', '#137333', '#EA8600', '#D93025', '#7C3AED', '#007B83'];
  const solidByKind = {
    Patrocinado: '#0B57D0',
    Comercial: '#0B57D0',
    Promoción: '#D93025',
    Concurso: '#7C3AED',
    Evento: '#EA8600',
    'Misión': '#137333',
    'Investigación': '#7C3AED',
    'Colección': '#007B83',
    Novedad: '#0B57D0',
    Difusión: '#007B83'
  };

  const activeSet = new Set((activeTags || []).map((t) => normWord(t)).filter(Boolean));
  const regionNorm = normWord(activeRegion);

  const scoreContext = (keywords = [], region = '') => {
    let score = 0;
    for (const kw of keywords) {
      if (activeSet.has(kw)) score += 3;
    }
    const r = normWord(region);
    if (r && r !== 'global' && regionNorm && regionNorm.includes(r)) score += 2;
    return score;
  };

  const sponsoredPool = [];
  const contestPool = [];
  const ecosystemPool = [];
  const diffusionPool = [];
  const seenIds = new Set();
  const seenCollectionIds = new Set();

  const registerId = (rawId) => {
    const k = String(rawId || '').trim().toLowerCase();
    if (!k) return true;
    if (seenIds.has(k)) return false;
    seenIds.add(k);
    return true;
  };

  const pushPaidSlide = (c, idx, isGlobal = false) => {
    if (!c || !isBillboardActiveAt(c, nowMs)) return;
    if (c.collectionId) {
      // Las colecciones promocionadas se construyen desde `promotedCollections` si se suministran
      const colKey = String(c.collectionId).trim().toLowerCase();
      if (promotedCollections.length > 0 && seenCollectionIds.has(colKey)) return;
      if (promotedCollections.length > 0) return;
      seenCollectionIds.add(colKey);
    }
    const slideId = c.id || `${isGlobal ? 'gbb' : 'cfg'}_${idx}_${normWord(c.title).slice(0, 12)}`;
    if (!registerId(slideId)) return;
    const rawKind = String(c.kind || 'Comercial');
    const solidColor = solidByKind[rawKind] || solidPalette[idx % solidPalette.length];
    const keywords = Array.isArray(c.keywords) ? parseKeywordsCsv(c.keywords.join(',')) : parseKeywordsCsv(c.keywords || '');
    const cover = c.coverImageUrl || c.imageUrl || '';
    sponsoredPool.push({
      id: slideId,
      collectionId: c.collectionId || '',
      kind: 'PATROCINADO',
      rawKind,
      title: c.title || 'JoubiPick',
      subtitle: c.reward || (c.linkUrl ? 'Ver detalles ↗' : (c.collectionId ? 'Ver conjunto y ofertar ↗' : 'Ver detalles ↗')),
      imageUrl: cover,
      coverImageUrl: cover,
      coverSourceIdu: c.coverSourceIdu || null,
      linkUrl: c.linkUrl || '',
      region: c.region || 'Global',
      access: c.access || 'Abierta',
      rules: c.rules || '',
      sponsorName: c.sponsorName || c.title || 'Patrocinante UFI',
      sponsorNodeId: c.sponsorNodeId || c.nodeId || '',
      nodeId: c.nodeId || '',
      expiresAt: c.expiresAt || null,
      status: c.status || 'active',
      isGlobalUfi: Boolean(isGlobal || c.isGlobalUfi),
      keywords,
      contextScore: scoreContext(keywords, c.region),
      action: c.collectionId ? 'openCollection' : (c.linkUrl ? 'previewExternal' : 'commercial'),
      solidColor,
      colorA: solidColor,
      colorB: solidColor
    });
  };

  // 1) Vallas pagas globales primero (prevalece estado del servidor)
  for (let i = 0; i < (globalBillboards || []).length; i++) {
    pushPaidSlide(globalBillboards[i], i, true);
  }

  // 2) Configuraciones locales (pagas no retiradas y convocatorias propias)
  for (let i = 0; i < (customConfigs || []).length; i++) {
    const c = customConfigs[i];
    if (!c || c.paused === true || c.active === false || c.status === 'paused_inactive' || c.status === 'paused_downgrade' || c.status === 'closed' || c.status === 'retired') {
      continue;
    }
    const rawKind = String(c.kind || 'Comercial');
    const isPaid = rawKind === 'Comercial' || rawKind === 'Promoción' || rawKind === 'Patrocinado';
    if (isPaid) {
      // Si el id ya vino globalmente (ej. pausado/vencido en server), no resucitarlo desde local
      const gKey = String(c.id || '').trim().toLowerCase();
      if (gKey && (globalBillboards || []).some((g) => String(g?.id || '').trim().toLowerCase() === gKey)) {
        continue;
      }
      pushPaidSlide(c, i, false);
      continue;
    }
    const slideId = c.id || `cfg_${i}_${normWord(c.title).slice(0, 12)}`;
    if (!registerId(slideId)) continue;
    const solidColor = solidByKind[rawKind] || solidPalette[i % solidPalette.length];
    const keywords = Array.isArray(c.keywords) ? parseKeywordsCsv(c.keywords.join(',')) : parseKeywordsCsv(c.keywords || '');
    const cover = c.coverImageUrl || c.imageUrl || '';
    contestPool.push({
      id: slideId,
      collectionId: c.collectionId || '',
      kind: rawKind,
      rawKind,
      title: c.title || 'JoubiPick',
      subtitle: c.reward || (c.linkUrl ? 'Ver detalles ↗' : 'Ver bases y catálogo ↗'),
      imageUrl: cover,
      coverImageUrl: cover,
      coverSourceIdu: c.coverSourceIdu || null,
      linkUrl: c.linkUrl || '',
      region: c.region || 'Global',
      access: c.access || 'Abierta',
      rules: c.rules || '',
      prizeType: c.prizeType || 'non_money',
      prizeAmountUsd: Number(c.prizeAmountUsd || 0),
      escrowId: c.escrowId || null,
      escrowStatus: c.escrowStatus || null,
      status: c.status || 'active',
      winnerNodeId: c.winnerNodeId || null,
      winnerIdu: c.winnerIdu || null,
      closedAt: c.closedAt || null,
      nodeId: c.nodeId || '',
      sponsorName: c.sponsorName || c.title || 'Comunidad JoubiPick',
      keywords,
      contextScore: scoreContext(keywords, c.region),
      action: c.collectionId ? 'openCollection' : (c.linkUrl ? 'previewExternal' : 'contestRules'),
      solidColor,
      colorA: solidColor,
      colorB: solidColor
    });
  }

  // 3) Eventos / Concursos / Misiones / Investigaciones del Atlas (hasta 8, deduplicados)
  let atlasAdded = 0;
  for (const evt of (atlasEvents || [])) {
    if (atlasAdded >= 8) break;
    if (!evt || evt.paused === true || String(evt.status || '').toLowerCase() === 'closed') continue;
    const evtId = evt.id || `evt_${normWord(evt.title).slice(0, 12)}`;
    if (!registerId(evtId)) continue;
    const rawKw = evt.keywords || (Array.isArray(evt.tags) ? evt.tags.join(',') : '');
    const keywords = Array.isArray(rawKw) ? parseKeywordsCsv(rawKw.join(',')) : parseKeywordsCsv(rawKw);
    const rawKind = evt.kind || 'Evento';
    const solidColor = solidByKind[rawKind] || '#EA8600';
    const cover = evt.coverImageUrl || evt.imageUrl || '';
    const region = evt.region || evt.macro?.ciudad || evt.macro?.pais || 'Global';
    contestPool.push({
      id: evtId,
      kind: rawKind,
      rawKind,
      title: evt.title || 'Evento UFI',
      subtitle: evt.reward || (evt.macro?.ciudad ? `${evt.macro.ciudad} · Bases y catálogo ↗` : 'Ver bases y catálogo ↗'),
      imageUrl: cover,
      coverImageUrl: cover,
      coverSourceIdu: evt.coverSourceIdu || null,
      linkUrl: '',
      region,
      access: evt.access || 'Abierta',
      rules: evt.rules || evt.description || '',
      reward: evt.reward || '',
      prizeType: evt.prizeType || 'non_money',
      prizeAmountUsd: Number(evt.prizeAmountUsd || 0),
      escrowId: evt.escrowId || null,
      escrowStatus: evt.escrowStatus || null,
      status: evt.status || 'active',
      winnerNodeId: evt.winnerNodeId || null,
      winnerIdu: evt.winnerIdu || null,
      closedAt: evt.closedAt || null,
      nodeId: evt.nodeId || '',
      sponsorName: evt.sponsorName || evt.organizer || 'Comunidad JoubiPick UFI',
      keywords,
      contextScore: scoreContext(keywords, region),
      action: 'contestRules',
      solidColor,
      colorA: solidColor,
      colorB: solidColor
    });
    atlasAdded++;
  }

  // 4) Colecciones CP/CC promocionadas vigentes
  const promotedCollectionSlides = [];
  for (const col of (promotedCollections || [])) {
    if (!col || !col.id || col.status !== 'active' || !col.promoteInBillboard) continue;
    if (Number(col.expiresAtMs || 0) > 0 && Number(col.expiresAtMs) <= nowMs) continue;
    const colKey = String(col.id).trim().toLowerCase();
    if (seenCollectionIds.has(colKey)) continue;
    const slideId = `valla_${col.id}`;
    if (!registerId(slideId)) continue;
    seenCollectionIds.add(colKey);
    const firstThumb = (Array.isArray(col.itemSnapshots) ? col.itemSnapshots : []).find((s) => s?.thumbnailUrl)?.thumbnailUrl || '';
    const keywords = Array.isArray(col.topKeywords) ? parseKeywordsCsv(col.topKeywords.join(',')) : [];
    const kindLabel = col.kind === 'CC' ? 'COLECCIÓN CC' : 'COLECCIÓN CP';
    promotedCollectionSlides.push({
      id: slideId,
      collectionId: col.id,
      kind: kindLabel,
      rawKind: 'Colección',
      title: col.title || col.id,
      subtitle: `${col.iduIds?.length || 0} UF · $${Number(col.currentPriceUsd || col.referenceTotalUsd || 0).toFixed(2)} USD`,
      imageUrl: firstThumb,
      coverImageUrl: firstThumb,
      linkUrl: '',
      region: col.kind === 'CC' ? 'Global · Multiautor' : 'Galería destacada',
      sponsorName: col.sponsorName || 'Operador PP',
      keywords,
      contextScore: scoreContext(keywords, ''),
      action: 'openCollection',
      solidColor: '#007B83',
      colorA: '#007B83',
      colorB: '#007B83'
    });
  }

  // 5) Novedades públicas destacadas (nunca notificaciones personales/privadas)
  const publicNewsSlides = [];
  const rawNews = Array.isArray(publicNews) ? publicNews : [];
  const hasRealNews = rawNews.some((n) => n && !n.isExample);
  for (const n of rawNews) {
    if (publicNewsSlides.length >= 2) break;
    if (!n || (hasRealNews && n.isExample)) continue;
    if (n.eventId && seenIds.has(String(n.eventId).trim().toLowerCase())) continue;
    if (n.collectionId && seenCollectionIds.has(String(n.collectionId).trim().toLowerCase())) continue;
    const newsId = n.id || `news_bb_${publicNewsSlides.length}`;
    if (!registerId(newsId)) continue;
    const keywords = parseKeywordsCsv(n.keywords || '');
    const action = n.actionType === 'openEvent'
      ? 'contestRules'
      : (n.actionType === 'openCollection' ? 'openCollection' : 'notif');
    publicNewsSlides.push({
      id: newsId,
      collectionId: n.collectionId || '',
      eventId: n.eventId || '',
      kind: 'NOVEDAD',
      rawKind: 'Novedad',
      title: n.title || 'Novedad JoubiPick',
      subtitle: n.scope || n.category || 'Ver novedad ↗',
      imageUrl: n.imageUrl || '',
      coverImageUrl: n.imageUrl || '',
      linkUrl: '',
      keywords,
      contextScore: scoreContext(keywords, ''),
      action,
      solidColor: '#0B57D0',
      colorA: '#0B57D0',
      colorB: '#0B57D0'
    });
  }

  // Difusión interna JoubiPick (respaldo del 4to turno)
  diffusionPool.push(
    {
      id: 'jpk_diffusion_commercial',
      kind: 'JOUBIPICK',
      rawKind: 'Difusión',
      title: 'JPK · UFI',
      subtitle: 'Economía y licencias ↗',
      imageUrl: '',
      linkUrl: '',
      action: 'commercial',
      keywords: [],
      contextScore: 0,
      solidColor: '#0B57D0',
      colorA: '#0B57D0',
      colorB: '#137333'
    },
    {
      id: 'jpk_diffusion_contest',
      kind: 'Concurso',
      rawKind: 'Concurso',
      title: 'Concursos UFI',
      subtitle: 'Bases y evaluación 6D ↗',
      imageUrl: '',
      linkUrl: '',
      region: 'Global',
      access: 'Abierta',
      sponsorName: 'JoubiPick UFI',
      rules: 'Participación abierta con fotografías auténticas verificadas por huella SHA-256 y privacidad geoExact: null.',
      action: 'contestRules',
      keywords: [],
      contextScore: 0,
      solidColor: '#7C3AED',
      colorA: '#7C3AED',
      colorB: '#0B57D0'
    }
  );

  // Ordenar cada pool por afinidad contextual descendente
  sponsoredPool.sort((a, b) => b.contextScore - a.contextScore);
  contestPool.sort((a, b) => b.contextScore - a.contextScore);
  promotedCollectionSlides.sort((a, b) => b.contextScore - a.contextScore);
  publicNewsSlides.sort((a, b) => b.contextScore - a.contextScore);

  ecosystemPool.push(...promotedCollectionSlides, ...publicNewsSlides, ...diffusionPool);

  // Proporción recomendada 2 patrocinados : 1 concurso/misión : 1 ecosistema (colecciones -> novedades -> difusión)
  const ordered = [];
  let sIdx = 0;
  let cIdx = 0;
  let eIdx = 0;
  const maxCycles = Math.max(1, Math.ceil(sponsoredPool.length / 2), contestPool.length, ecosystemPool.length);

  for (let cycle = 0; cycle < maxCycles && ordered.length < 16; cycle++) {
    for (let k = 0; k < 2 && sIdx < sponsoredPool.length && ordered.length < 16; k++) {
      ordered.push(sponsoredPool[sIdx++]);
    }
    if (cIdx < contestPool.length && ordered.length < 16) {
      ordered.push(contestPool[cIdx++]);
    }
    if (eIdx < ecosystemPool.length && ordered.length < 16) {
      ordered.push(ecosystemPool[eIdx++]);
    }
  }

  if (ordered.length === 0) {
    return diffusionPool;
  }
  return ordered;
}

/**
 * Construye la tabla de evaluación comparativa de fichas candidatas para un concurso/misión.
 * El patrocinante utiliza estas métricas objetivas (6D + Ω + autenticidad IDU) para determinar
 * el resultado final según las bases publicadas.
 */
export function buildContestComparativeRanking(slide, catalog = [], limit = 8) {
  const list = Array.isArray(catalog) ? catalog : [];
  const rawKws = Array.isArray(slide?.keywords)
    ? slide.keywords.join(',')
    : String(slide?.keywords || '');
  const kws = new Set(parseKeywordsCsv(rawKws));
  const slideId = String(slide?.id || '');

  const scored = [];
  for (const item of list) {
    if (!item?.id) continue;
    const src = item.sourceMetadata || {};
    const directParticipant = Boolean(slideId && (src.eventId === slideId || item.eventId === slideId));
    const itemTerms = new Set(
      (item.tags || []).map((t) => normWord(typeof t === 'string' ? t : t?.termino)).filter(Boolean)
    );
    let kwHits = 0;
    for (const kw of kws) {
      if (itemTerms.has(kw)) kwHits++;
    }
    if (kws.size > 0 && !directParticipant && kwHits === 0) continue;
    const dims = item.dimensions || {};
    scored.push({
      id: item.id,
      title: item.title || item.id,
      ownerNodeId: String(item.nodeId || src.nodeId || '').trim(),
      thumbnailUrl: String(item.thumbnailUrl || '').trim(),
      isUserUpload: Boolean(item.isUserUpload),
      directParticipant,
      kwHits,
      omega: Number(item.omega ?? 0),
      social: Number(dims.social ?? 0),
      tecnica: Number(dims.tecnica ?? 0),
      artistica: Number(dims.artistica ?? 0),
      cultural: Number(dims.cultural ?? 0),
      aiDone: Boolean(src.aiAnalyzedAt)
    });
  }

  scored.sort((a, b) => {
    if (a.directParticipant !== b.directParticipant) return a.directParticipant ? -1 : 1;
    if (b.kwHits !== a.kwHits) return b.kwHits - a.kwHits;
    return b.omega - a.omega;
  });

  return scored.slice(0, limit);
}

/**
 * Codifica y decodifica un paquete ligero `#ev=...` (solo texto, sin imágenes)
 * para compartir Eventos, Concursos y Misiones por WhatsApp y redes con enlace corto.
 */
export function encodeSharedEventHash(slide = {}) {
  try {
    const payload = {
      id: String(slide.id || `ev_${Date.now().toString(36)}`).slice(0, 48),
      k: String(slide.kind || 'Concurso').slice(0, 24),
      t: String(slide.title || 'Convocatoria JoubiPick').slice(0, 80),
      s: String(slide.subtitle || slide.reward || '').slice(0, 120),
      sp: String(slide.sponsorName || 'Comunidad JoubiPick').slice(0, 64),
      r: String(slide.region || 'Global').slice(0, 48),
      a: String(slide.access || 'Abierta').slice(0, 24),
      ru: String(slide.rules || '').slice(0, 280),
      kw: Array.isArray(slide.keywords)
        ? slide.keywords.slice(0, 10)
        : parseKeywordsCsv(slide.keywords || '').slice(0, 10)
    };
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `ev=${b64}`;
  } catch {
    return '';
  }
}

export function decodeSharedEventHash(hashStr = '') {
  try {
    const raw = String(hashStr || '').replace(/^#/, '');
    const m = raw.match(/(?:^|&)ev=([A-Za-z0-9\-_]+)/);
    if (!m) return null;
    const b64 = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const bin = atob(b64 + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const p = JSON.parse(new TextDecoder().decode(bytes));
    if (!p || !p.t) return null;
    return {
      id: p.id || 'ev_shared',
      kind: p.k || 'Concurso',
      title: p.t,
      subtitle: p.s || '',
      sponsorName: p.sp || 'Comunidad JoubiPick',
      region: p.r || 'Global',
      access: p.a || 'Abierta',
      rules: p.ru || '',
      keywords: Array.isArray(p.kw) ? p.kw : [],
      action: 'contestRules'
    };
  } catch {
    return null;
  }
}

/**
 * Genera y descarga una tarjeta vertical 9:16 (1080×1920) blanca sólida estilo JoubiPick
 * lista para compartir en Estados de WhatsApp o Historias de Instagram.
 */
export async function downloadShareStoryCardPng({
  kind = 'JOUBIPICK',
  title = 'JoubiPick · UFI',
  subtitle = 'Observatorio Fotográfico Global Descentralizado',
  url = 'https://joubipick.pages.dev/'
} = {}) {
  const width = 1080;
  const height = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const accentByKind = {
    Concurso: '#7C3AED',
    Evento: '#EA8600',
    'Misión': '#137333',
    PATROCINADO: '#0B57D0'
  };
  const accent = accentByKind[kind] || '#0B57D0';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, width, 24);

  // Logo multicolor sólido JoubiPick
  const logoParts = [
    { ch: 'J', c: '#0B57D0' }, { ch: 'o', c: '#D93025' }, { ch: 'u', c: '#F5B400' },
    { ch: 'b', c: '#0B57D0' }, { ch: 'i', c: '#137333' }, { ch: 'Pick', c: '#444746' }
  ];
  ctx.font = '800 72px "Outfit", "Plus Jakarta Sans", sans-serif';
  let lx = 84;
  for (const p of logoParts) {
    ctx.fillStyle = p.c;
    ctx.fillText(p.ch, lx, 190);
    lx += ctx.measureText(p.ch).width;
  }

  // Píldora de categoría
  const badgeText = String(kind || 'JOUBIPICK').toUpperCase();
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  const badgeW = ctx.measureText(badgeText).width + 64;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(84, 290, badgeW, 68, 34);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(badgeText, 116, 335);

  const wrap = (txt, maxW) => {
    const words = String(txt || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(t).width > maxW && cur) {
        lines.push(cur);
        cur = w;
      } else cur = t;
    }
    if (cur) lines.push(cur);
    return lines;
  };

  // Título grande
  ctx.font = '800 88px "Outfit", "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#1F1F1F';
  let y = 490;
  for (const line of wrap(title, width - 168).slice(0, 4)) {
    ctx.fillText(line, 84, y);
    y += 104;
  }

  // Subtítulo
  y += 28;
  ctx.font = '500 40px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#5F6368';
  for (const line of wrap(subtitle, width - 168).slice(0, 4)) {
    ctx.fillText(line, 84, y);
    y += 58;
  }

  // Tarjeta limpia con enlace visible
  const boxY = Math.max(y + 90, 1340);
  ctx.fillStyle = '#F8F9FA';
  ctx.strokeStyle = '#DADCE0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(84, boxY, width - 168, 250, 32);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(166, boxY + 95, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 34px "Outfit", sans-serif';
  ctx.fillText('↗', 152, boxY + 108);

  ctx.fillStyle = '#1F1F1F';
  ctx.font = '700 36px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Explora o participa ahora en:', 236, boxY + 96);

  const cleanDisplayUrl = String(url || '').replace(/^https?:\/\//i, '').slice(0, 52);
  ctx.fillStyle = '#0B57D0';
  ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(cleanDisplayUrl, 236, boxY + 156);

  ctx.fillStyle = '#5F6368';
  ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Privacidad por diseño · geoExact: null · Originales HD siempre tuyos', 84, height - 110);
  ctx.fillStyle = '#70757A';
  ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Un desarrollo del Centro Integrado de Pensamiento · C.I.P.', 84, height - 68);

  const blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
  if (!blob) return false;
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objUrl;
  a.download = `joubipick-historia-${normWord(title).replace(/[^a-z0-9]/g, '-').slice(0, 24) || 'app'}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
  return true;
}

/**
 * Pausa de forma ordenada campañas, concursos y vallas patrocinadas del usuario
 * ante inactividad (30/90 días) o regreso voluntario a perfil PI.
 */
export function pauseSponsoredEventsAndBillboards({ reason = 'inactivity', nowMs = Date.now() } = {}) {
  let rawList = [];
  try {
    if (typeof localStorage !== 'undefined') {
      const parsed = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
      if (Array.isArray(parsed)) rawList = parsed;
    }
  } catch {}

  const nextStatus = reason === 'downgrade_to_pi' ? 'paused_downgrade' : 'paused_inactive';
  const nowIso = new Date(nowMs).toISOString();
  const pausedIds = [];

  const updated = rawList.map((cfg, idx) => {
    if (!cfg || typeof cfg !== 'object') return cfg;
    if (cfg.isGuideExample || cfg.isExample || cfg.paused === true || cfg.status === 'closed') return cfg;
    const cid = cfg.id || `cfg_${idx}`;
    pausedIds.push(cid);
    return {
      ...cfg,
      paused: true,
      status: nextStatus,
      pausedAt: nowIso,
      pauseReason: reason
    };
  });

  if (pausedIds.length > 0) {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(EVENTS_CONFIG_KEY, JSON.stringify(updated));
      }
    } catch {}
  }

  return {
    pausedCount: pausedIds.length,
    pausedIds
  };
}
