/**
 * Motor de Notificaciones (personales según perfil) y Novedades (públicas amplias,
 * por región, dimensión o etiquetas atómicas) de JoubiPick.
 */

import { EVENTS_CONFIG_KEY } from './billboardEngine.js';
import { getGovernanceRole, GOVERNANCE_ROLES } from '../domain/profileAccess.js';
import { getMasterDataCounter } from './dataTransferControl.js';
import { getCollectionNotifications, loadCommercialCollections } from './collectionsEngine.js';
import { t, formatNumber } from '../i18n/index.js';

const READ_IDS_KEY = 'joubipick_notif_read_ids_v1';

export function getReadNotificationIds() {
  try {
    if (typeof localStorage === 'undefined') return new Set();
    const arr = JSON.parse(localStorage.getItem(READ_IDS_KEY) || '[]');
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch {
    return new Set();
  }
}

export function markNotificationsRead(ids = []) {
  try {
    if (typeof localStorage === 'undefined') return;
    const set = getReadNotificationIds();
    for (const id of ids) {
      if (id) set.add(String(id));
    }
    localStorage.setItem(READ_IDS_KEY, JSON.stringify(Array.from(set).slice(-200)));
  } catch {}
}

export function clearReadNotifications() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(READ_IDS_KEY);
  } catch {}
}

export function loadAllCatalogEvents(defaultAtlasEvents = []) {
  let custom = [];
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
      if (Array.isArray(raw)) custom = raw;
    }
  } catch {}

  const builtIn = [
    {
      id: 'evt-concurso-arquitectura',
      kind: 'Concurso',
      isExample: true,
      title: t('notif.ex.arch.title'),
      region: t('notif.ex.arch.region'),
      keywords: 'arquitectura, edificio, luz, ventana, calle',
      description: t('notif.ex.arch.desc'),
      deadline: t('notif.ex.deadline'),
      prizeType: 'non_money',
      prizeAmountUsd: 0,
      reward: t('notif.ex.arch.reward')
    },
    {
      id: 'evt-mision-agua',
      kind: 'Misión',
      isExample: true,
      title: t('notif.ex.water.title'),
      region: t('notif.ex.water.region'),
      keywords: 'agua, rio, lago, laguna, mar, playa, costa',
      description: t('notif.ex.water.desc'),
      deadline: t('notif.ex.deadline'),
      prizeType: 'non_money',
      prizeAmountUsd: 0,
      reward: t('notif.ex.water.reward')
    },
    {
      id: 'evt-investigacion-clima',
      kind: 'Investigación',
      isExample: true,
      title: t('notif.ex.climate.title'),
      region: t('notif.ex.climate.region'),
      keywords: 'arbol, bosque, planta, cielo, nube, ciudad, naturaleza',
      description: t('notif.ex.climate.desc'),
      deadline: t('notif.ex.deadline'),
      prizeType: 'non_money',
      prizeAmountUsd: 0,
      reward: t('notif.ex.climate.reward')
    },
    {
      id: 'evt-evento-patrimonio',
      kind: 'Evento',
      isExample: true,
      title: t('notif.ex.heritage.title'),
      region: t('notif.ex.heritage.region'),
      keywords: 'cultura, plaza, tradicion, familia, cafe, reunion',
      description: t('notif.ex.heritage.desc'),
      deadline: t('notif.ex.deadline'),
      prizeType: 'non_money',
      prizeAmountUsd: 0,
      reward: t('notif.ex.heritage.reward')
    }
  ];

  const mappedAtlas = (Array.isArray(defaultAtlasEvents) ? defaultAtlasEvents : []).map((ev, idx) => ({
    id: ev.id || `atlas-ev-${idx}`,
    kind: ev.kind || 'Evento',
    title: ev.title || t('notif.defaultAtlasTitle'),
    region: ev.region || ev.macro?.ciudad || ev.city || 'Global',
    keywords: Array.isArray(ev.keywords) ? ev.keywords.join(', ') : String(ev.keywords || (Array.isArray(ev.tags) ? ev.tags.join(', ') : '')),
    description: ev.description || ev.rules || t('notif.defaultAtlasDesc'),
    rules: ev.rules || ev.description || '',
    access: ev.access || t('notif.accessOpen'),
    deadline: ev.deadline || (ev.status === 'closed' ? t('notif.statusClosed') : t('notif.statusActive')),
    reward: ev.reward || '',
    sponsorName: ev.sponsorName || ev.organizer || t('notif.defaultSponsor'),
    coverImageUrl: ev.coverImageUrl || ev.imageUrl || '',
    imageUrl: ev.imageUrl || ev.coverImageUrl || '',
    coverSourceIdu: ev.coverSourceIdu || null,
    prizeType: ev.prizeType || 'non_money',
    prizeAmountUsd: Number(ev.prizeAmountUsd || 0),
    escrowId: ev.escrowId || null,
    escrowStatus: ev.escrowStatus || null,
    status: ev.status || 'active',
    winnerNodeId: ev.winnerNodeId || null,
    winnerIdu: ev.winnerIdu || null,
    closedAt: ev.closedAt || null,
    nodeId: ev.nodeId || '',
    macro: ev.macro || null,
    isGlobalUfi: true,
    publishedToUfiAt: ev.publishedToUfiAt || ev.createdAt || null,
    isExample: Boolean(ev.isExample || ev.isGuideExample)
  }));

  const normalizedCustom = custom
    .filter((c) => c && c.active !== false && c.kind !== 'Patrocinado' && c.kind !== 'Comercial' && c.kind !== 'Promoción')
    .map((c, idx) => ({
      id: c.id || `custom-ev-${idx}`,
      kind: c.kind || 'Evento',
      title: c.title || t('notif.defaultCustomTitle'),
      region: c.region || 'Global',
      keywords: Array.isArray(c.keywords) ? c.keywords.join(', ') : String(c.keywords || ''),
      description: c.description || c.rules || t('notif.defaultCustomDesc'),
      rules: c.rules || c.description || '',
      access: c.access || t('notif.accessOpen'),
      deadline: c.deadline || (c.status === 'closed' ? t('notif.statusClosed') : t('notif.statusActive')),
      reward: c.reward || '',
      sponsorName: c.sponsorName || c.organizer || t('notif.defaultSponsor'),
      coverImageUrl: c.coverImageUrl || c.imageUrl || '',
      imageUrl: c.imageUrl || c.coverImageUrl || '',
      coverSourceIdu: c.coverSourceIdu || null,
      prizeType: c.prizeType || 'non_money',
      prizeAmountUsd: Number(c.prizeAmountUsd || 0),
      escrowId: c.escrowId || null,
      escrowStatus: c.escrowStatus || null,
      status: c.status || 'active',
      winnerNodeId: c.winnerNodeId || null,
      winnerIdu: c.winnerIdu || null,
      closedAt: c.closedAt || null,
      nodeId: c.nodeId || '',
      macro: c.macro || null,
      isGlobalUfi: Boolean(c.isGlobalUfi),
      publishedToUfiAt: c.publishedToUfiAt || null,
      isCustom: true
    }));

  const seen = new Set();
  const merged = [];
  for (const item of [...normalizedCustom, ...mappedAtlas, ...builtIn]) {
    const key = String(item.id || item.title).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

/**
 * Construye el feed de Notificaciones (personales por perfil) y Novedades (públicas/segmentadas).
 */
export function buildNotificationsAndNewsFeed({
  profile = 'PI',
  governanceRole = getGovernanceRole(),
  allItems = [],
  userUploadCount = 0,
  ufiGlobalStats = null,
  defaultAtlasEvents = []
} = {}) {
  const normProfile = String(profile || 'PI').toUpperCase();
  const gov = String(governanceRole || GOVERNANCE_ROLES.USER).toUpperCase();
  const readIds = getReadNotificationIds();
  const catalogEvents = loadAllCatalogEvents(defaultAtlasEvents);

  const notifications = [];
  const news = [];

  // 0. Notificaciones en tiempo real de Colecciones Comerciales CP/CC (todos los involucrados)
  const colNotifs = getCollectionNotifications();
  for (const cn of colNotifs.slice(0, 12)) {
    notifications.push({
      id: cn.id,
      category: cn.category || t('notif.colCategory'),
      title: cn.title || t('notif.colDefaultTitle'),
      body: cn.body || '',
      accent: cn.accent || '#0B57D0',
      icon: cn.icon || 'layers',
      actionType: 'openCollection',
      collectionId: cn.collectionId,
      actionLabel: t('notif.viewSet')
    });
  }

  // 1. NOTIFICACIONES PERSONALES (filtradas según perfil PI / PE / PP / ADMIN / AUDITOR)
  notifications.push({
    id: 'notif-mission-invite-agua',
    isExample: true,
    category: t('notif.exMissionCat'),
    title: t('notif.exMissionTitle'),
    body: t('notif.exMissionBody'),
    accent: '#137333',
    icon: 'target',
    actionType: 'openEvent',
    eventId: 'evt-mision-agua',
    actionLabel: t('notif.viewExample')
  });

  notifications.push({
    id: 'notif-collab-cc-invite',
    isExample: true,
    category: t('notif.exCcCat'),
    title: t('notif.exCcTitle'),
    body: t('notif.exCcBody'),
    accent: '#007B83',
    icon: 'globe',
    actionType: 'openCatalog',
    filterKind: 'Evento',
    actionLabel: t('notif.explore')
  });

  notifications.push({
    id: 'notif-contest-closing-arq',
    isExample: true,
    category: t('notif.exContestCat'),
    title: t('notif.exContestTitle'),
    body: t('notif.exContestBody'),
    accent: '#EA8600',
    icon: 'alert',
    actionType: 'openEvent',
    eventId: 'evt-concurso-arquitectura',
    actionLabel: t('notif.viewRules')
  });

  if (normProfile === 'PE' || normProfile === 'PP') {
    notifications.push({
      id: 'notif-ad-purchase-req',
      isExample: true,
      category: t('notif.saleCat'),
      title: t('notif.saleTitle'),
      body: t('notif.saleBody'),
      accent: '#0B57D0',
      icon: 'market',
      actionType: 'openCommercial',
      actionLabel: t('notif.goMarket')
    });

    notifications.push({
      id: 'notif-payment-status',
      isExample: true,
      category: t('notif.payCat'),
      title: t('notif.payTitle'),
      body: t('notif.payBody'),
      accent: '#137333',
      icon: 'check',
      actionType: 'openCommercial',
      actionLabel: t('notif.viewBalance')
    });
  } else {
    notifications.push({
      id: 'notif-pi-upgrade-hint',
      isExample: true,
      category: t('notif.piCat'),
      title: t('notif.piTitle'),
      body: t('notif.piBody'),
      accent: '#0B57D0',
      icon: 'market',
      actionType: 'openCommercial',
      actionLabel: t('notif.commercialModule')
    });
  }

  if (normProfile === 'PP' || gov === GOVERNANCE_ROLES.OWNER || gov === GOVERNANCE_ROLES.ADMIN || gov === GOVERNANCE_ROLES.AUDITOR) {
    const totalAd = Math.max(allItems.length, Number(ufiGlobalStats?.totalGlobalAd || 0));
    const nodes = Number(ufiGlobalStats?.uniqueNodes || 0);
    if (totalAd >= 2000 || nodes >= 15) {
      notifications.push({
        id: `notif-scale-alert-${totalAd >= 4000 ? 'crit' : 'warn'}`,
        category: t('notif.scaleCat'),
        title: totalAd >= 4000 ? t('notif.scaleCritTitle') : t('notif.scaleWarnTitle'),
        body: t('notif.scaleBody', { total: formatNumber(totalAd), nodes }),
        accent: '#D93025',
        icon: 'alert',
        actionType: 'openCommercial',
        actionLabel: t('notif.viewMonitor')
      });
    }
  }

  if (gov === GOVERNANCE_ROLES.OWNER || gov === GOVERNANCE_ROLES.ADMIN || gov === GOVERNANCE_ROLES.AUDITOR) {
    const counter = getMasterDataCounter();
    const pendingReqs = (counter.recentEntries || []).filter(
      (e) => (e.decision === 'deferred_24h' || e.decision === 'suspended') && !e.claimed && !e.resolvedAt
    );
    if (pendingReqs.length > 0) {
      notifications.push({
        id: `notif-gov-pending-${pendingReqs.length}`,
        category: t('notif.govCat', { role: gov }),
        title: t('notif.govPendingTitle', { count: pendingReqs.length }),
        body: t('notif.govPendingBody'),
        accent: '#7C3AED',
        icon: 'shield',
        actionType: 'openGovernance',
        actionLabel: t('notif.reviewNow')
      });
    }
  }

  if (userUploadCount > 0) {
    const pendingAi = allItems.filter((it) => it.isUserUpload && !it.sourceMetadata?.aiAnalyzedAt).length;
    if (pendingAi > 0) {
      notifications.push({
        id: `notif-ai-pending-${pendingAi}`,
        category: t('notif.aiPendingCat'),
        title: t('notif.aiPendingTitle', { count: pendingAi }),
        body: t('notif.aiPendingBody'),
        accent: '#EA8600',
        icon: 'ai',
        actionType: 'openVault',
        actionLabel: t('notif.openGallery')
      });
    }
  }

  // 2. NOVEDADES PÚBLICAS (amplias, por región, por dimensión o por etiquetas atómicas)
  const activeCols = loadCommercialCollections().filter((c) => c && c.status === 'active');
  for (const col of activeCols.slice(0, 4)) {
    const floorNote = col.hasThirdPartyItems
      ? t('notif.floorProtected', { pct: Math.round(Number(col.floorPct || 0) * 100) })
      : t('notif.freeOffer');
    news.push({
      id: `news-col-${col.id}`,
      isExample: Boolean(col.isSeedGuide),
      category: t('notif.newsColCat', { kind: col.kind === 'CC' ? t('notif.kindCC') : t('notif.kindCP') }),
      scope: t('notif.newsColScope', { count: col.iduIds?.length || 0, floor: floorNote }),
      title: col.title,
      body: t('notif.newsColBody', {
        ref: Number(col.referenceTotalUsd || 0).toFixed(2),
        cur: Number(col.currentPriceUsd || 0).toFixed(2)
      }),
      accent: '#0B57D0',
      icon: 'layers',
      actionType: 'openCollection',
      collectionId: col.id,
      keywords: (col.topKeywords || []).join(', '),
      actionLabel: t('notif.viewSet')
    });
  }

  for (const ev of catalogEvents.slice(0, 6)) {
    const scopeLabel = ev.keywords
      ? t('notif.tagsScope', { tags: String(ev.keywords).split(',').slice(0, 3).join(', ') })
      : (ev.region || t('notif.publicGlobal'));
    news.push({
      id: `news-${ev.id}`,
      isExample: Boolean(ev.isExample),
      category: t('notif.newsEventCat', { kind: ev.kind }),
      scope: `${ev.region || 'Global'} · ${scopeLabel}`,
      title: ev.title,
      body: ev.description,
      accent: ev.kind === 'Investigación' ? '#7C3AED' : ev.kind === 'Misión' ? '#137333' : ev.kind === 'Concurso' ? '#EA8600' : '#0B57D0',
      icon: ev.kind === 'Investigación' ? 'book' : ev.kind === 'Misión' ? 'target' : 'spark',
      actionType: 'openEvent',
      eventId: ev.id,
      keywords: ev.keywords,
      actionLabel: t('notif.viewEvent')
    });
  }

  const decorate = (list) => list.map((item) => ({ ...item, unread: !readIds.has(item.id) }));
  const decoratedNotifs = decorate(notifications);
  const decoratedNews = decorate(news);
  const unreadNotifCount = decoratedNotifs.filter((x) => x.unread).length;
  const unreadNewsCount = decoratedNews.filter((x) => x.unread).length;

  return {
    notifications: decoratedNotifs,
    news: decoratedNews,
    catalogEvents,
    unreadNotifCount,
    unreadNewsCount,
    totalUnread: unreadNotifCount + unreadNewsCount
  };
}
