/**
 * Motor de Notificaciones (personales según perfil) y Novedades (públicas amplias,
 * por región, dimensión o etiquetas atómicas) de JoubiPick.
 */

import { EVENTS_CONFIG_KEY } from './billboardEngine.js';
import { getGovernanceRole, GOVERNANCE_ROLES } from '../domain/profileAccess.js';
import { getMasterDataCounter } from './dataTransferControl.js';
import { getCollectionNotifications, loadCommercialCollections } from './collectionsEngine.js';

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
      title: 'Concurso Arquitectura y Luz Natural',
      region: 'Global · Latinoamérica y Europa',
      keywords: 'arquitectura, edificio, luz, ventana, calle',
      description: 'Ejemplo guía de concurso fotográfico enfocado en luz natural y composición 6D (/ Técnica y + Artística).',
      deadline: 'Ejemplo guía',
      prizeType: 'non_money',
      prizeAmountUsd: 0,
      reward: 'Reconocimiento comunitario (ejemplo guía)'
    },
    {
      id: 'evt-mision-agua',
      kind: 'Misión',
      isExample: true,
      title: 'Misión Fotográfica: Fuentes de Agua y Humedales',
      region: 'América · Cuencas y Costas',
      keywords: 'agua, rio, lago, laguna, mar, playa, costa',
      description: 'Ejemplo guía de misión documental con ubicación macro (EXIF) para el Atlas ambiental abierto.',
      deadline: 'Ejemplo guía',
      prizeType: 'non_money',
      prizeAmountUsd: 0,
      reward: 'Mención en Atlas (ejemplo guía)'
    },
    {
      id: 'evt-investigacion-clima',
      kind: 'Investigación',
      isExample: true,
      title: 'Investigación Ciudadana: Biodiversidad y Clima Urbano',
      region: 'Global · Universidades aliadas',
      keywords: 'arbol, bosque, planta, cielo, nube, ciudad, naturaleza',
      description: 'Ejemplo guía de ciencia ciudadana sobre vegetación y clima urbano con privacidad geoExact: null.',
      deadline: 'Ejemplo guía',
      prizeType: 'non_money',
      prizeAmountUsd: 0,
      reward: 'Crédito ciudadano (ejemplo guía)'
    },
    {
      id: 'evt-evento-patrimonio',
      kind: 'Evento',
      isExample: true,
      title: 'Encuentro Global de Patrimonio y Vida Cotidiana',
      region: 'Global · Ciudades históricas',
      keywords: 'cultura, plaza, tradicion, familia, cafe, reunion',
      description: 'Ejemplo guía de exhibición colectiva en el mosaico UFI y el Atlas Fotográfico Mundial.',
      deadline: 'Ejemplo guía',
      prizeType: 'non_money',
      prizeAmountUsd: 0,
      reward: 'Destacado en mosaico (ejemplo guía)'
    }
  ];

  const mappedAtlas = (Array.isArray(defaultAtlasEvents) ? defaultAtlasEvents : []).map((ev, idx) => ({
    id: ev.id || `atlas-ev-${idx}`,
    kind: ev.kind || 'Evento',
    title: ev.title || 'Evento en Atlas',
    region: ev.region || ev.macro?.ciudad || ev.city || 'Global',
    keywords: Array.isArray(ev.keywords) ? ev.keywords.join(', ') : String(ev.keywords || (Array.isArray(ev.tags) ? ev.tags.join(', ') : '')),
    description: ev.description || ev.rules || 'Convocatoria geográfica visible en el Atlas Fotográfico.',
    rules: ev.rules || ev.description || '',
    access: ev.access || 'Abierta',
    deadline: ev.deadline || (ev.status === 'closed' ? 'Cerrada' : 'Activa'),
    reward: ev.reward || '',
    sponsorName: ev.sponsorName || ev.organizer || 'Comunidad JoubiPick',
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
      title: c.title || 'Convocatoria UFI',
      region: c.region || 'Global',
      keywords: Array.isArray(c.keywords) ? c.keywords.join(', ') : String(c.keywords || ''),
      description: c.description || c.rules || 'Convocatoria configurada en JoubiPick.',
      rules: c.rules || c.description || '',
      access: c.access || 'Abierta',
      deadline: c.deadline || (c.status === 'closed' ? 'Cerrada' : 'Activa'),
      reward: c.reward || '',
      sponsorName: c.sponsorName || c.organizer || 'Comunidad JoubiPick',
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
      category: cn.category || 'Colección CP/CC',
      title: cn.title || 'Actividad en colección',
      body: cn.body || '',
      accent: cn.accent || '#0B57D0',
      icon: cn.icon || 'layers',
      actionType: 'openCollection',
      collectionId: cn.collectionId,
      actionLabel: 'Ver conjunto'
    });
  }

  // 1. NOTIFICACIONES PERSONALES (filtradas según perfil PI / PE / PP / ADMIN / AUDITOR)
  notifications.push({
    id: 'notif-mission-invite-agua',
    isExample: true,
    category: 'Ejemplo guía · Misión',
    title: 'Misión de ejemplo: Fuentes de Agua y Humedales',
    body: 'Así se verá una invitación directa para aportar fotografías con ubicación macro (EXIF) en el Atlas.',
    accent: '#137333',
    icon: 'target',
    actionType: 'openEvent',
    eventId: 'evt-mision-agua',
    actionLabel: 'Ver ejemplo'
  });

  notifications.push({
    id: 'notif-collab-cc-invite',
    isExample: true,
    category: 'Agrupación colaborativa (CC)',
    title: 'Invitación a colección colaborativa regional',
    body: 'Únete a la agrupación colaborativa de documentación urbana y patrimonio en el Atlas.',
    accent: '#007B83',
    icon: 'globe',
    actionType: 'openCatalog',
    filterKind: 'Evento',
    actionLabel: 'Explorar'
  });

  notifications.push({
    id: 'notif-contest-closing-arq',
    isExample: true,
    category: 'Ejemplo guía · Concurso',
    title: 'Concurso de ejemplo: Arquitectura y Luz Natural',
    body: 'Consulta cómo se presentan las bases, el ranking comparativo 6D y el cierre con ganador.',
    accent: '#EA8600',
    icon: 'alert',
    actionType: 'openEvent',
    eventId: 'evt-concurso-arquitectura',
    actionLabel: 'Ver bases'
  });

  if (normProfile === 'PE' || normProfile === 'PP') {
    notifications.push({
      id: 'notif-ad-purchase-req',
      isExample: true,
      category: 'Compra / Venta UF · AD',
      title: 'Solicitud de licencia comercial disponible',
      body: 'Tienes habilitada la recepción de pagos directos USDT/USDC y seguimiento de licencias en el Módulo Comercial.',
      accent: '#0B57D0',
      icon: 'market',
      actionType: 'openCommercial',
      actionLabel: 'Ir a Mercado'
    });

    notifications.push({
      id: 'notif-payment-status',
      isExample: true,
      category: 'Aviso de pagos (JPK / USDT)',
      title: 'Liquidación directa sin reparto fijo activa',
      body: 'Revisa tu saldo, operaciones en curso e histórico de pagos en 1 JPK = 1 USDT = 1 USDC.',
      accent: '#137333',
      icon: 'check',
      actionType: 'openCommercial',
      actionLabel: 'Ver saldo'
    });
  } else {
    notifications.push({
      id: 'notif-pi-upgrade-hint',
      isExample: true,
      category: 'Compra / Venta UF',
      title: 'Compra JPK o verifica tu perfil a PE para cobrar',
      body: 'Como PI puedes adquirir licencias en el UFI. Verifica tu perfil a PE para recibir pagos y crear convocatorias.',
      accent: '#0B57D0',
      icon: 'market',
      actionType: 'openCommercial',
      actionLabel: 'Módulo Comercial'
    });
  }

  if (normProfile === 'PP' || gov === GOVERNANCE_ROLES.OWNER || gov === GOVERNANCE_ROLES.ADMIN || gov === GOVERNANCE_ROLES.AUDITOR) {
    const totalAd = Math.max(allItems.length, Number(ufiGlobalStats?.totalGlobalAd || 0));
    const nodes = Number(ufiGlobalStats?.uniqueNodes || 0);
    if (totalAd >= 2000 || nodes >= 15) {
      notifications.push({
        id: `notif-scale-alert-${totalAd >= 4000 ? 'crit' : 'warn'}`,
        category: 'Monitor de Escala Fase 4',
        title: totalAd >= 4000 ? 'Escala crítica alcanzada (activar D1 + R2)' : 'Aviso temprano de crecimiento UFI',
        body: `${totalAd.toLocaleString('es')} AD indexados en ${nodes} nodos federados.`,
        accent: '#D93025',
        icon: 'alert',
        actionType: 'openCommercial',
        actionLabel: 'Ver monitor'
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
        category: `Gobernanza (${gov})`,
        title: `${pendingReqs.length} solicitud(es) AD "Por autorizar"`,
        body: 'Hay solicitudes de exportación/importación pendientes de autorización o denegación en el Contador Maestro.',
        accent: '#7C3AED',
        icon: 'shield',
        actionType: 'openGovernance',
        actionLabel: 'Revisar ahora'
      });
    }
  }

  if (userUploadCount > 0) {
    const pendingAi = allItems.filter((it) => it.isUserUpload && !it.sourceMetadata?.aiAnalyzedAt).length;
    if (pendingAi > 0) {
      notifications.push({
        id: `notif-ai-pending-${pendingAi}`,
        category: 'Visión IA · Galeria JoubiPick',
        title: `${pendingAi} fotografía(s) con Visión IA pendiente`,
        body: 'Completa el análisis semántico para mejorar la aparición de tus UF en búsquedas globales.',
        accent: '#EA8600',
        icon: 'ai',
        actionType: 'openVault',
        actionLabel: 'Abrir galería'
      });
    }
  }

  // 2. NOVEDADES PÚBLICAS (amplias, por región, por dimensión o por etiquetas atómicas)
  const activeCols = loadCommercialCollections().filter((c) => c && c.status === 'active');
  for (const col of activeCols.slice(0, 4)) {
    const floorNote = col.hasThirdPartyItems
      ? `Piso protegido ${Math.round(Number(col.floorPct || 0) * 100)}%`
      : 'Libre oferta';
    news.push({
      id: `news-col-${col.id}`,
      isExample: Boolean(col.isSeedGuide),
      category: `Novedad · ${col.kind === 'CC' ? 'Colección Colectiva' : 'Colección Personal'}`,
      scope: `${col.iduIds?.length || 0} UF · ${floorNote}`,
      title: col.title,
      body: `Valor ref. $${Number(col.referenceTotalUsd || 0).toFixed(2)} USD · Precio actual $${Number(col.currentPriceUsd || 0).toFixed(2)} USD · Ofertas ±10%.`,
      accent: '#0B57D0',
      icon: 'layers',
      actionType: 'openCollection',
      collectionId: col.id,
      keywords: (col.topKeywords || []).join(', '),
      actionLabel: 'Ver conjunto'
    });
  }

  for (const ev of catalogEvents.slice(0, 6)) {
    const scopeLabel = ev.keywords
      ? `Etiquetas: ${String(ev.keywords).split(',').slice(0, 3).join(', ')}`
      : (ev.region || 'Pública global');
    news.push({
      id: `news-${ev.id}`,
      isExample: Boolean(ev.isExample),
      category: `Novedad · ${ev.kind}`,
      scope: `${ev.region || 'Global'} · ${scopeLabel}`,
      title: ev.title,
      body: ev.description,
      accent: ev.kind === 'Investigación' ? '#7C3AED' : ev.kind === 'Misión' ? '#137333' : ev.kind === 'Concurso' ? '#EA8600' : '#0B57D0',
      icon: ev.kind === 'Investigación' ? 'book' : ev.kind === 'Misión' ? 'target' : 'spark',
      actionType: 'openEvent',
      eventId: ev.id,
      keywords: ev.keywords,
      actionLabel: 'Ver convocatoria'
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
