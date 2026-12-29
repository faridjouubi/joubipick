import '@fontsource/outfit/400.css';
import '@fontsource/outfit/600.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';

import { IDU } from './domain/idu.js';
import { paymentService } from './services/payments.js';
import { computeMarginalProtocolCommission } from './services/collectionsEngine.js';
import { snapshotFilesToMemory, runResilientBatch } from './domain/batchIngest.js';
import { loadPlatformPolicy, getPolicyParam } from './domain/ownerGovernance.js';
import { detectInitialLang, applyDomI18n, subscribeLangChange } from './i18n/index.js';
import {
  captureReferralFromLocation,
  reconcileReferralAttributionWithOwnNode,
  getReferralAttribution,
  mergeRestoredReferralAttribution,
  evaluateReferralProgress,
  buildReferralShareUrl
} from './domain/referrals.js';
import {
  buildCompactShareUrl,
  decodeShortIduToken,
  resolveCanonicalShareBaseUrl,
  buildCleanShareLabel,
  findContestById,
  normalizeContestSlideForModal
} from './domain/shortLinks.js';
import {
  CURRENT_PWA_VERSION,
  CURRENT_APK_VERSION_CODE,
  CURRENT_APK_VERSION_NAME,
  UPDATE_MANIFEST_PUBLIC_URL,
  UPDATE_MANIFEST_FALLBACK_URL,
  APK_PUBLIC_DOWNLOAD_URL,
  shouldCheckAppUpdate,
  evaluateRemoteUpdate,
  selectNewestRemoteManifest,
  isUpdateVersionDismissed,
  dismissUpdateVersion
} from './domain/appUpdatePolicy.js';
import {
  evaluateUfiPublicationEligibility,
  isItemEligibleForUfiMosaic,
  getUserDiffusionScope
} from './domain/ufiPrivacyPolicy.js';
import { SEED_DATA } from './domain/seed.js';
import {
  SearchFilters,
  buildSemanticAssociativeSequence,
  pickSemanticTileIndex,
  computeLatticeCellPosition,
  buildUniqueSpiralCoords,
  expandMultilingualSearchTokens,
  ALL_PONDER_DIMENSIONS,
  sortPoolByActivePonderDimensions
} from './domain/filters.js';
import { extractContentKeywordsFromSpeech, isNonContentWord, isHashOrGarbageToken } from './services/speechSearch.js';
import {
  getAiVisionConfig,
  saveAiVisionConfig,
  isAiVisionReady,
  AiVisionQueue,
  isSvgPlaceholderThumbnail
} from './services/aiVision.js';
import {
  computeFileHash,
  deriveDeterministicIdu,
  computePerceptualHashFromImage,
  classifyDuplicateOrBurst,
  shouldPromotePhotoQuality,
  applyBurstCollapseForMosaic
} from './services/identity.js';
import {
  PORTABLE_FICHA_METADATA_VERSION,
  getOrCreateLocalNodeIdentity,
  buildPortableFicha,
  signPortableFicha
} from './services/signedFicha.js';
import {
  getUfiNodeConfig,
  saveUfiNodeConfig,
  fetchGlobalUfiSync,
  publishUfiEvent,
  publishUfiCollection,
  publishSignedFichaToUfi,
  publishSignedFichasBatchToUfi,
  withdrawSignedFichasFromUfi,
  publishSignedBillboardToUfi,
  updateSignedBillboardStatusInUfi,
  mergeLocalAndGlobalCatalog
} from './services/ufiIndex.js';
import {
  shouldRunUfiSync,
  resolveSyncVersionParams
} from './domain/ufiSyncPolicy.js';
import {
  ATLAS_KNOWN_HUBS,
  buildAtlasCollectionMarkers,
  mergeAtlasEvents,
  normalizeAtlasEventRecord,
  normalizeAtlasText,
  parseValidAtlasCoord,
  isWhatsAppOrDownloadedFilename
} from './domain/atlasPolicy.js';
import { filterItemsForContestMosaic } from './domain/contestPolicy.js';
import { BILLBOARD_PAID_KINDS } from './domain/billboardPolicy.js';
import { evaluatePhotoRemovalEligibility, collectRemovableBlockedItems } from './domain/photoRemovalPolicy.js';
import {
  getCachedQueryTranslation,
  translateQueryUniversal
} from './services/queryTranslator.js';
import {
  EVENTS_CONFIG_KEY,
  getBillboardSettings,
  buildContextualBillboardSlides,
  recordBillboardImpression,
  recordBillboardClick,
  encodeSharedEventHash,
  decodeSharedEventHash
} from './services/billboardEngine.js';
import {
  IntroPresentationPlayer,
  hasSeenIntroPresentation,
  downloadAllIntroSlidesPng,
  downloadAllEconomySlidesPng,
  downloadAllPonderSlidesPng
} from './ui/introPresentation.js';
import { EconomyEqualizerModal } from './ui/economyEqualizerModal.js';
import { buildNotificationsAndNewsFeed, loadAllCatalogEvents } from './services/notificationsFeed.js';
import {
  COLLECTIONS_STORAGE_KEY,
  loadCommercialCollections,
  evaluateCollectionEligibility,
  sortPoolForCollectionBuilder,
  computeCollectionEconomics,
  buildActiveCollectionIndex,
  isCollectionOwnedByNode,
  mergeLocalAndGlobalCollections,
  saveMergedCollections,
  syncSeedGuideCollections,
  pruneOrphanCommercialCollections,
  filterExportableUserCollections
} from './services/collectionsEngine.js';
import {
  getAccountActivityState,
  recordUserActivity,
  countValidUserUfs,
  runAccountLifecycleAudit,
  downgradeProfileToPI,
  mergeRestoredActivityState
} from './domain/accountLifecycle.js';
import {
  getDriveConfig,
  saveDriveConfig,
  isDriveSessionActive,
  getDriveAccessToken,
  getDriveSyncStatus,
  setDriveBusyState,
  requestDriveAccessToken,
  disconnectDriveSession,
  buildCloudIndexPayload,
  ensureDriveJoubiPickStructure,
  uploadOriginalToDrive,
  syncIndexToDrive,
  restoreIndexFromDrive,
  runCloudToUfiBridge
} from './services/cloudDriveSync.js';
import {
  getLocalContinuityConfig,
  saveLocalContinuityConfig,
  setLocalContinuityBusy,
  getLocalContinuityStatus,
  ensureLocalFolderPermission,
  ensureLocalFolderStructure,
  writeOriginalToLocalFolder,
  writeIndexToLocalFolder,
  readIndexFromLocalFolder,
  writeOriginalToNativeContinuity,
  writeIndexToNativeContinuity,
  readIndexFromNativeContinuity,
  downloadContinuityIndexFile,
  parseContinuityIndexFile
} from './services/localContinuityFolder.js';
import { DIMENSION_META } from './ui/icons.js';
import { ApiService } from './services/api.js';
import {
  VAULT_FOLDER_NAME,
  ensureVaultFolder,
  getConsent,
  saveConsent,
  saveVaultItem,
  getAllVaultItems,
  clearVaultItems,
  deleteVaultItemsByIds,
  exportVaultBackup,
  importVaultBackup,
  getCameraConfig,
  saveCameraConfig,
  analyzeOfflineIdu,
  measureTechnicalQuality,
  parseMediaFilenameMetadata,
  computeDiscriminativeDimensions,
  classifyAtomicTagsByDimension,
  normalizeAtomicTermLocal,
  isGenericFillerWord,
  isDirectoryPickerSupported,
  isWritableDirectoryPickerSupported,
  saveContinuityDirectoryHandle,
  getContinuityDirectoryHandle,
  clearContinuityDirectoryHandle,
  isNativeAndroidApp,
  isNativeFolderPickerSupported,
  pickNativeFolderAndReadImages,
  readNewFilesFromNativeVaultFolder,
  saveFileToNativeVaultFolder,
  linkDeviceDirectory,
  clearLinkedDirectory,
  getLinkedDirectoryStatus,
  readNewFilesFromLinkedDirectory
} from './services/deviceVault.js';
import {
  resolveRelativeLocation,
  extractGeoAtomicTerms,
  getGeolocationStatus,
  requestDeviceLocationAuthorization
} from './services/geoRelative.js';
import { playUiSound } from './services/soundEngine.js';
import {
  FOCAL_OBS_IDLE_MS,
  FOCAL_OBS_DEBOUNCE_MS,
  extractFocalAiObservation,
  shouldShowFocalObsPill
} from './domain/focalObservation.js';
import {
  applyQualityValuationAlignment,
  realignStoredUserItem,
  inspectFileBinaryForensics
} from './domain/mediaIntegrity.js';
import {
  DEFAULT_DATE_FILTER,
  normalizeDateFilter,
  isDateFilterActive,
  matchesDateFilter,
  sortItemsByDate,
  formatDateFilterSummary,
  toLocalDateKey
} from './domain/dateFilter.js';
import { evaluateSearchCollectionSuggestion } from './domain/collectionSuggestion.js';
import { resolveTopBackAction } from './domain/navHistory.js';
import { resolveInstallFabLayout } from './domain/pwaInstall.js';
import {
  initPwaInstallMonitor,
  getPwaInstallState,
  subscribePwaInstallState,
  triggerPwaInstallPrompt
} from './services/pwaInstallService.js';
import { canAccessMasterCounter } from './domain/profileAccess.js';
import { recordInternalAnalyticsTelemetry } from './services/internalAnalyticsVault.js';
import { Canvas } from './ui/canvas.js';
import { ModalManager } from './ui/modals.js';
import { MapExplorer } from './ui/map.js';

const GP_STORAGE_KEY = 'joubipick_gp_cp_ids_v1';
const SESSION_STORAGE_KEY = 'joubipick_last_session_v1';
const ATLAS_FAB_POS_KEY = 'joubipick_atlas_fab_pos_v1';

const api = new ApiService();
const activeFilters = new SearchFilters();

const screenEl = document.getElementById('screen');
const splashEl = document.getElementById('splash-screen');
const viewportEl = document.getElementById('canvas-container');
const atlasFabEl = document.getElementById('atlas-fab');
const cameraFabEl = document.getElementById('camera-fab');
const shareAppFabEl = document.getElementById('share-app-fab');
const ponderFabStackEl = document.getElementById('ponder-fab-stack');
const notifFabEl = document.getElementById('notif-fab');
const notifFabBadgeEl = document.getElementById('notif-fab-badge');
const installFabEl = document.getElementById('install-fab');
const collectionsFabEl = document.getElementById('collections-fab');
const collectionsFabBadgeEl = document.getElementById('collections-fab-badge');
const collectionBuilderBarEl = document.getElementById('collection-builder-bar');
const cbSummaryTextEl = document.getElementById('cb-summary-text');
const cbPublishBtnEl = document.getElementById('cb-publish-btn');
const cbCancelBtnEl = document.getElementById('cb-cancel-btn');
const collectionFocusBarEl = document.getElementById('collection-focus-bar');
const cfSummaryTextEl = document.getElementById('cf-summary-text');
const cfOfferBtnEl = document.getElementById('cf-offer-btn');
const cfExitBtnEl = document.getElementById('cf-exit-btn');
const mosaicViewPillEl = document.getElementById('mosaic-view-pill');
const mvpLabelEl = document.getElementById('mvp-label');
const mvpResetBtnEl = document.getElementById('mvp-reset-btn');
const collectionSuggestPillEl = document.getElementById('collection-suggest-pill');
const cspLabelEl = document.getElementById('csp-label');
const cspActionBtnEl = document.getElementById('csp-action-btn');
const cspDismissBtnEl = document.getElementById('csp-dismiss-btn');
const focalObsPillEl = document.getElementById('focal-obs-pill');
const focalObsTextEl = document.getElementById('focal-obs-text');
const mapLayerEl = document.getElementById('map-layer');
const floatingLayerEl = document.getElementById('floating-layer');
const toastEl = document.getElementById('toast-pill');
const filePickerEl = document.getElementById('local-file-picker');
const batchPickerEl = document.getElementById('local-batch-picker');
const cameraPickerEl = document.getElementById('camera-file-picker');

let toastTimer = null;
function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 3000);
}

function loadSavedCpIds() {
  try {
    const raw = localStorage.getItem(GP_STORAGE_KEY);
    return new Set(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

function persistSavedCpIds(set) {
  try {
    localStorage.setItem(GP_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // Almacenamiento local no disponible
  }
}

function loadLastSession() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

let saveSessionTimer = null;
function scheduleSaveSession() {
  clearTimeout(saveSessionTimer);
  saveSessionTimer = setTimeout(saveSessionNow, 150);
}

function saveSessionNow() {
  try {
    const payload = {
      camera: canvas?.targetCamera || { x: 0, y: 0, zoom: 1.0 },
      textQuery,
      selectedGeo,
      selectedLocation,
      selectedTerms,
      onlyMyGallery,
      dateFilter,
      userProfile: modals?.userProfile || 'PI',
      updatedAt: Date.now()
    };
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Almacenamiento local no disponible
  }
}

const savedCpIds = loadSavedCpIds();
const lastSession = loadLastSession();

let baseCatalog = [];
let tiledDeskItems = [];
let atlasCollections = [];
let atlasEvents = [];
let globalUfiEvents = [];
let globalUfiAtlasPoints = [];
let globalUfiBillboards = [];
let cachedLocalNodeId = '';
let pendingEventParticipation = null;
let pendingSharedEventId = null;
let pendingSharedIduId = null;
let pendingSharedCpFocus = false;
let selectedTerms = Array.isArray(lastSession?.selectedTerms) ? lastSession.selectedTerms : [];
let activePonderDimensions = new Set(ALL_PONDER_DIMENSIONS);
let textQuery = typeof lastSession?.textQuery === 'string' ? lastSession.textQuery : '';
let selectedLocation = lastSession?.selectedLocation || null;
let selectedGeo = selectedLocation?.label || (typeof lastSession?.selectedGeo === 'string' ? lastSession.selectedGeo : '');
let onlyMyGallery = Boolean(lastSession?.onlyMyGallery);
let onlyCollectionsMode = false;
let dateFilter = normalizeDateFilter(lastSession?.dateFilter || DEFAULT_DATE_FILTER);
let sharedCpSpec = null;
let serverConnected = false;
let ufiGlobalStats = { connected: false, uniqueNodes: 0, totalGlobalAd: 0, nodeUrl: '' };
let currentConsent = null;
let currentVaultInfo = null;
let currentCameraConfig = null;
let currentGeoStatus = null;
let currentLinkedDirStatus = null;
let currentContinuityDirHandle = null;
let currentContinuityPermission = 'none';
let vaultClearEpoch = 0;
let lastMatchedPool = null;
let lastSelectedMosaicItem = null;
let uiComponentsReady = false;
let collectionBuilderActive = false;
let collectionSelectedIds = [];
let focusedCollectionId = null;
let focusedContestFilter = null;
let dismissedSuggestionKey = '';
let currentCollectionSuggestion = null;
let pendingSuggestedCollectionTitle = '';
let currentFocalObsText = '';
let focalObsIdleHidden = false;
let focalObsExpanded = false;
let focalObsWasVisible = false;
let focalObsIdleTimer = null;
let focalObsDebounceTimer = null;

function base64UrlEncodeUtf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecodeUtf8(b64u) {
  const pad = b64u.length % 4 === 0 ? '' : '='.repeat(4 - (b64u.length % 4));
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function buildMicroThumbForShare(srcUrl) {
  return new Promise((resolve) => {
    if (!srcUrl || typeof document === 'undefined') return resolve('');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxSide = 168;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || maxSide) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || maxSide) * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        let out = c.toDataURL('image/webp', 0.56);
        if (!out.startsWith('data:image/webp')) out = c.toDataURL('image/jpeg', 0.52);
        if (out.length > 7500) out = c.toDataURL('image/webp', 0.38);
        resolve(out);
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = srcUrl;
  });
}

function encodeSharedUfHash(item, microThumb) {
  try {
    const macro = item?.geografia?.macro || {};
    const topTags = [...(item?.tags || [])]
      .map((t) => (typeof t === 'string' ? [t, 0.8] : [t?.termino, Number(t?.peso ?? 0.8)]))
      .filter(([k]) => Boolean(k))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 18);
    const vf = Number(item?.vfUsd ?? item?.jpk ?? item?.priceUSDT ?? 0);
    const payload = {
      id: item.id,
      t: item.title || item.id,
      a: Number(item.aspect) || 1.33,
      w: Number(item.baseW) || 185,
      h: Number(item.baseH) || 140,
      d: item.dimensions || {},
      o: Number(item.omega ?? 0),
      j: Number(item.jpk ?? vf),
      v: vf,
      g: {
        ciudad: macro.ciudad || null,
        region: macro.region || null,
        pais: macro.pais || null,
        lat: Number.isFinite(Number(macro.lat)) ? Number(macro.lat) : null,
        lng: Number.isFinite(Number(macro.lng)) ? Number(macro.lng) : null
      },
      dt: item.sourceMetadata?.capturedOrIngestedDate || null,
      ai: item.sourceMetadata?.aiModel || null,
      tg: topTags,
      th: microThumb || ''
    };
    return `uf=${base64UrlEncodeUtf8(JSON.stringify(payload))}`;
  } catch {
    return '';
  }
}

function decodeSharedUfHash(hashStr) {
  try {
    const clean = String(hashStr || '').replace(/^#/, '');
    const m = clean.match(/(?:^|&)uf=([A-Za-z0-9_-]+)/);
    if (!m?.[1]) return null;
    const p = JSON.parse(base64UrlDecodeUtf8(m[1]));
    if (!p?.id) return null;
    const vf = Number(p.v ?? p.j ?? 0);
    const tags = Array.isArray(p.tg) ? p.tg.map(([termino, peso]) => ({ termino, peso: Number(peso) || 0.8 })) : [];
    return new IDU({
      id: p.id,
      iduId: p.id,
      title: p.t || p.id,
      aspect: Number(p.a) || 1.33,
      baseW: Number(p.w) || 185,
      baseH: Number(p.h) || 140,
      dimensions: p.d || {},
      omega: Number(p.o ?? 0),
      jpk: Number(p.j ?? vf),
      vfUsd: vf,
      licenses: {
        total: { priceUsd: vf, available: true },
        parcial: { priceUsd: Number((vf * 0.09).toFixed(4)), available: true },
        contemplativa: { priceUsd: Number((vf * 0.005).toFixed(4)), available: true }
      },
      tags,
      geografia: { macro: p.g || {}, geoExact: null, es_espacio_publico: true },
      reservedData: { geoExact: null },
      sourceMetadata: {
        capturedOrIngestedDate: p.dt || null,
        aiModel: p.ai || null,
        aiAnalyzedAt: p.ai ? new Date().toISOString() : null,
        sourceChannel: 'enlace_compartido'
      },
      thumbnailUrl: p.th || '',
      mediaUrl: p.th || '',
      isUserUpload: false
    });
  } catch {
    return null;
  }
}

/** Lee parámetros o rutas compartidas (?idu=..., /idu/..., ?cp=..., /cp/..., #uf=...) */
function parseSharedRoute() {
  try {
    const url = new URL(window.location.href);
    const sharedUf = decodeSharedUfHash(url.hash);
    const sharedEvent = decodeSharedEventHash(url.hash);
    const rawShortIdu = url.searchParams.get('i');
    const iduParam = url.searchParams.get('idu') || (rawShortIdu ? decodeShortIduToken(rawShortIdu) : null);
    const rawShortCp = url.searchParams.get('g');
    const cpParam = url.searchParams.get('cp') || (rawShortCp
      ? rawShortCp.split(',').map((t) => decodeShortIduToken(t)).filter(Boolean).join(',')
      : null);
    const evParam = url.searchParams.get('evento') || url.searchParams.get('e');
    const introParam = url.searchParams.get('presentacion') || url.searchParams.get('intro');
    const ecoParam = url.searchParams.get('economia') || url.searchParams.get('nucleo') || url.searchParams.get('eco');
    const ponderParam = url.searchParams.get('ponderaciones') || url.searchParams.get('6d');
    const eqParam = url.searchParams.get('ecualizador') || url.searchParams.get('simulador') || url.searchParams.get('eq');
    if (eqParam === '1' || eqParam === 'true') {
      return { idu: null, cp: null, sharedUf: null, eventId: null, sharedEvent: null, showEqualizer: true };
    }
    if (ponderParam === '1' || ponderParam === 'true') {
      return { idu: null, cp: null, sharedUf: null, eventId: null, sharedEvent: null, showPonder: true };
    }
    if (ecoParam === '1' || ecoParam === 'true') {
      return { idu: null, cp: null, sharedUf: null, eventId: null, sharedEvent: null, showEconomy: true };
    }
    if (introParam === '1' || introParam === 'true') {
      return { idu: null, cp: null, sharedUf: null, eventId: null, sharedEvent: null, showIntro: true };
    }
    if (evParam || sharedEvent) {
      return { idu: null, cp: null, sharedUf: null, eventId: evParam ? decodeURIComponent(evParam).trim() : (sharedEvent?.id || null), sharedEvent, showIntro: false };
    }
    if (iduParam) return { idu: decodeURIComponent(iduParam).trim(), cp: null, sharedUf, eventId: null, sharedEvent: null };
    if (sharedUf?.id) return { idu: sharedUf.id, cp: null, sharedUf, eventId: null, sharedEvent: null };
    if (cpParam) return { idu: null, cp: decodeURIComponent(cpParam).trim(), sharedUf: null, eventId: null, sharedEvent: null };

    const parts = url.pathname.split('/').filter(Boolean);
    const iduIdx = parts.findIndex((p) => p.toLowerCase() === 'idu');
    if (iduIdx !== -1 && parts[iduIdx + 1]) {
      return { idu: decodeURIComponent(parts[iduIdx + 1]).trim(), cp: null, sharedUf, eventId: null, sharedEvent: null };
    }
    const cpIdx = parts.findIndex((p) => p.toLowerCase() === 'cp');
    if (cpIdx !== -1 && parts[cpIdx + 1]) {
      return { idu: null, cp: decodeURIComponent(parts[cpIdx + 1]).trim(), sharedUf: null, eventId: null, sharedEvent: null };
    }
  } catch {
    // URL inválida
  }
  return { idu: null, cp: null, sharedUf: null, eventId: null, sharedEvent: null };
}

const PUBLIC_SHARE_URL_KEY = 'joubipick_public_share_url';

function normalizeOriginUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  try {
    const withProto = /^https?:\/\//i.test(val) ? val : `https://${val}`;
    const u = new URL(withProto);
    const cleanPath = u.pathname.replace(/\/index\.html$/i, '').replace(/\/+$/, '');
    return `${u.origin}${cleanPath}`;
  } catch {
    return '';
  }
}

function getCleanAppPathname() {
  try {
    const rawPath = window.location.pathname || '/';
    const cutIdx = rawPath.search(/\/(idu|cp)(\/|$)/i);
    const basePath = cutIdx >= 0 ? rawPath.slice(0, cutIdx + 1) : rawPath;
    if (basePath.endsWith('/index.html')) return basePath.slice(0, -'index.html'.length) || './';
    return basePath.endsWith('/') ? basePath : `${basePath}/`;
  } catch {
    return './';
  }
}

function getPublicShareOrigin() {
  let savedOrigin = '';
  try {
    const rawSaved = localStorage.getItem(PUBLIC_SHARE_URL_KEY) || '';
    if (/github\.io/i.test(rawSaved)) {
      localStorage.removeItem(PUBLIC_SHARE_URL_KEY);
    } else {
      savedOrigin = normalizeOriginUrl(rawSaved);
    }
  } catch {
    // ignore storage errors
  }
  return resolveCanonicalShareBaseUrl({
    savedOrigin,
    envOrigin: import.meta?.env?.VITE_PUBLIC_SHARE_URL,
    locationObj: window.location
  });
}

function findAndNormalizeSharedContest(eventId) {
  let localConfigs = [];
  try {
    const raw = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
    if (Array.isArray(raw)) localConfigs = raw;
  } catch {}
  const catalogEvents = loadAllCatalogEvents([...globalUfiEvents, ...atlasEvents]);
  return findContestById(eventId, {
    localConfigs,
    globalUfiEvents,
    atlasEvents,
    catalogEvents
  });
}

function resolveContestMacroForUfi(slide) {
  const direct = parseValidAtlasCoord(slide?.macro?.lat, slide?.macro?.lng);
  if (direct) {
    return {
      ciudad: String(slide?.macro?.ciudad || slide?.region || '').trim(),
      pais: String(slide?.macro?.pais || '').trim(),
      lat: direct.lat,
      lng: direct.lng
    };
  }
  const regionNorm = normalizeAtlasText(slide?.region || '');
  if (regionNorm && regionNorm !== 'global') {
    const hub = ATLAS_KNOWN_HUBS.find((h) => normalizeAtlasText(h.city) === regionNorm);
    if (hub) {
      return { ciudad: hub.city, pais: hub.country, lat: hub.lat, lng: hub.lng };
    }
    const ownPhoto = baseCatalog.find((it) => it?.isUserUpload && parseValidAtlasCoord(it?.geografia?.macro?.lat, it?.geografia?.macro?.lng));
    if (ownPhoto) {
      const c = parseValidAtlasCoord(ownPhoto.geografia.macro.lat, ownPhoto.geografia.macro.lng);
      return {
        ciudad: String(ownPhoto.geografia.macro.ciudad || slide?.region || '').trim(),
        pais: String(ownPhoto.geografia.macro.pais || '').trim(),
        lat: c.lat,
        lng: c.lng
      };
    }
  }
  return {
    ciudad: String(slide?.region || 'Global').trim() || 'Global',
    pais: '',
    lat: null,
    lng: null
  };
}

async function ensureContestPublishedToUfi(slide, { forceUpdate = false } = {}) {
  if (!slide?.id || slide.isExample) return { skipped: true };
  if (!forceUpdate && (slide.publishedToUfiAt || slide.isGlobalUfi)) return { alreadyPublished: true };
  if (!forceUpdate && globalUfiEvents.some((ev) => ev?.id === slide.id)) return { alreadyPublished: true };
  const role = String(modals.userProfile || 'PI').toUpperCase();
  if (role !== 'PE' && role !== 'PP') return { skipped: true, reason: 'role' };
  const ufiCfg = getUfiNodeConfig();
  if (!ufiCfg?.nodeUrl) return { skipped: true, reason: 'no_node' };
  const macro = resolveContestMacroForUfi(slide);

  let nodeId = cachedLocalNodeId || '';
  if (!nodeId) {
    try {
      const ni = await getOrCreateLocalNodeIdentity();
      if (ni?.nodeId) {
        cachedLocalNodeId = ni.nodeId;
        nodeId = ni.nodeId;
        modals.setState({ localNodeId: nodeId });
      }
    } catch {}
  }
  if (!nodeId) return { skipped: true, reason: 'no_node_id' };

  const normalized = normalizeContestSlideForModal(slide);
  const record = normalizeAtlasEventRecord({
    id: normalized.id,
    kind: normalized.kind,
    title: normalized.title,
    description: normalized.rules || 'Convocatoria activa en JoubiPick.',
    rules: normalized.rules || '',
    access: normalized.access || 'Abierta',
    reward: normalized.subtitle || (normalized.prizeType === 'money' && normalized.prizeAmountUsd > 0 ? `$${normalized.prizeAmountUsd.toFixed(2)} USD (Escrow PP)` : 'Participación abierta'),
    prizeType: normalized.prizeType || 'non_money',
    prizeAmountUsd: Number(normalized.prizeAmountUsd || 0),
    escrowId: normalized.escrowId || null,
    escrowStatus: normalized.escrowStatus || null,
    coverImageUrl: normalized.coverImageUrl || normalized.imageUrl || '',
    coverSourceIdu: normalized.coverSourceIdu || null,
    status: normalized.status || 'active',
    winnerNodeId: normalized.winnerNodeId || null,
    winnerIdu: normalized.winnerIdu || null,
    closedAt: normalized.closedAt || null,
    organizerRole: role,
    organizer: normalized.sponsorName || `Comunidad ${role}`,
    nodeId,
    tags: normalized.keywords,
    keywords: normalized.keywords.join(', '),
    macro,
    geoExact: null
  });
  const pub = await publishUfiEvent(record, ufiCfg.nodeUrl);
  if (pub?.success && pub.event) {
    globalUfiEvents = [pub.event, ...globalUfiEvents.filter((e) => e?.id !== pub.event.id)];
    try {
      const raw = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
      if (Array.isArray(raw)) {
        const next = raw.map((item) => (item?.id === pub.event.id
          ? {
            ...item,
            publishedToUfiAt: pub.event.createdAt || new Date().toISOString(),
            isGlobalUfi: true,
            macro: pub.event.macro,
            status: pub.event.status || item.status,
            escrowStatus: pub.event.escrowStatus || item.escrowStatus,
            winnerNodeId: pub.event.winnerNodeId ?? item.winnerNodeId,
            winnerIdu: pub.event.winnerIdu ?? item.winnerIdu,
            closedAt: pub.event.closedAt ?? item.closedAt
          }
          : item));
        localStorage.setItem(EVENTS_CONFIG_KEY, JSON.stringify(next));
      }
    } catch {}
    syncBillboardSlides();
    return { published: true, event: pub.event };
  }
  return { published: false, error: pub?.error || 'publish_failed' };
}

function resolvePendingSharedDeepLinks() {
  if (pendingSharedEventId) {
    const evId = pendingSharedEventId;
    pendingSharedEventId = null;
    const ev = findAndNormalizeSharedContest(evId);
    if (ev) {
      if (Array.isArray(ev.keywords) && ev.keywords.length > 0) {
        textQuery = ev.keywords.join(' ');
      }
      refreshCanvas();
      modals.openContestRules(ev);
      showToast(`Convocatoria abierta: ${ev.title}`);
    } else {
      modals.open('notif');
      showToast('Esta convocatoria es local o ya cerró · mostrando convocatorias disponibles');
    }
  }
  if (pendingSharedIduId) {
    const iduId = pendingSharedIduId;
    pendingSharedIduId = null;
    const targetTile = findTileNearCenter(iduId);
    if (targetTile) {
      canvas.setCameraImmediate({ x: -targetTile.x, y: -targetTile.y, zoom: 1.0 });
      showToast(`UF centrada: ${buildCleanShareLabel(targetTile)} · tócala para ver su ficha 6D`);
    } else {
      showToast(`No se encontró la UF "${iduId}" en el UFI`);
    }
  }
  if (pendingSharedCpFocus) {
    pendingSharedCpFocus = false;
    const filtered = getFilteredItems();
    const firstTile = [...filtered].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
    if (firstTile) {
      canvas.setCameraImmediate({ x: -firstTile.x, y: -firstTile.y, zoom: 1.0 });
    }
  }
}

function makeShareUrlForPayload(payload) {
  return buildCompactShareUrl({
    baseUrl: getPublicShareOrigin(),
    iduId: payload?.iduId || null,
    cpIds: payload?.cpList || null,
    eventId: payload?.eventId || null,
    intro: Boolean(payload?.intro),
    economy: Boolean(payload?.economy),
    ponder: Boolean(payload?.ponder),
    equalizer: Boolean(payload?.equalizer),
    refNodeId: cachedLocalNodeId || null
  });
}

function findTileNearCenter(iduId) {
  const target = String(iduId || '').trim().toLowerCase();
  if (!target) return null;
  const matches = tiledDeskItems.filter(
    (it) => String(it.id || '').toLowerCase() === target || String(it.iduId || '').toLowerCase() === target
  );
  if (matches.length === 0) return null;
  return matches.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
}

function makeSvgPlaceholderThumb(title) {
  const safe = String(title || 'UF Local').slice(0, 22).replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="210" viewBox="0 0 280 210"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#E8F0FE"/><stop offset="100%" stop-color="#D2E3FC"/></linearGradient></defs><rect width="280" height="210" fill="url(#g)"/><circle cx="140" cy="88" r="24" fill="#FFFFFF"/><path d="M132 82h16l2 3h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-20a2 2 0 0 1-2-2V87a2 2 0 0 1 2-2h4l2-3z" fill="#0B57D0"/><circle cx="140" cy="93" r="4" fill="#FFFFFF"/><text x="140" y="138" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="600" fill="#041E49">${safe}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Genera una miniatura compacta (<= 300px, ~15-25 KB) para móvil y servidor sin blob: efímeros. */
function createCompactThumbnailDataUrl(file, fallbackTitle) {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 440;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round((img.naturalWidth || maxSide) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || maxSide) * scale));
        const techEval = measureTechnicalQuality(img, { fileSizeBytes: file.size || 0 });
        const perceptualHash = computePerceptualHashFromImage(img);
        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const octx = off.getContext('2d');
        octx.drawImage(img, 0, 0, w, h);
        // Miniatura pública optimizada (25–45 KB WebP, tope 50 KB)
        let dataUrl = off.toDataURL('image/webp', 0.74);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = off.toDataURL('image/jpeg', 0.72);
        } else if (dataUrl.length > 68000) {
          dataUrl = off.toDataURL('image/webp', 0.58);
        }
        const ratio = w / h;
        const baseW = ratio >= 1 ? Math.min(205, Math.round(145 * ratio)) : Math.max(120, Math.round(170 * ratio));
        const baseH = Math.round(baseW / ratio);
        URL.revokeObjectURL(objectUrl);
        resolve({
          decodedOk: true,
          dataUrl,
          perceptualHash,
          aspect: Number(ratio.toFixed(2)),
          baseW,
          baseH,
          tecnica: techEval.tecnica,
          visualTags: techEval.visualTags || [],
          compositionMetrics: techEval.compositionMetrics || null,
          technicalBreakdown: techEval.technicalBreakdown
        });
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({ decodedOk: false, dataUrl: makeSvgPlaceholderThumb(fallbackTitle), aspect: 1.33, baseW: 185, baseH: 140, tecnica: 0.25, visualTags: [], technicalBreakdown: null });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ decodedOk: false, dataUrl: makeSvgPlaceholderThumb(fallbackTitle), aspect: 1.33, baseW: 185, baseH: 140, tecnica: 0.20, visualTags: [], technicalBreakdown: null });
    };
    img.src = objectUrl;
  });
}

function isItemAllowedInUfiView(it) {
  if (!it) return false;
  return isItemEligibleForUfiMosaic(it, {
    blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi')),
    shieldRadiusKm: Number(getPolicyParam('peopleLocalShieldRadiusKm') ?? 50),
    userDiffusionScope: it?.isUserUpload ? getUserDiffusionScope() : undefined
  });
}

function getFullVisualUniverse({ includePrivateOwn = false } = {}) {
  const visual = baseCatalog.filter((it) => {
    const u = String(it.thumbnailUrl || it.mediaUrl || '');
    if (!u || u.startsWith('blob:') || isSvgPlaceholderThumbnail(u)) return false;
    if (!includePrivateOwn && !isItemAllowedInUfiView(it)) return false;
    return true;
  });
  const sharedFirst = visual.filter((it) => Boolean(it.isSharedFocus));
  const userFirst = visual.filter((it) => !it.isSharedFocus && Boolean(it.isUserUpload));
  const rest = visual.filter((it) => !it.isSharedFocus && !it.isUserUpload);
  const combined = [...sharedFirst, ...userFirst, ...rest];
  const collapsed = applyBurstCollapseForMosaic(combined);
  if (collapsed.length > 0) return collapsed;
  return includePrivateOwn ? baseCatalog : [];
}

async function removeOwnPhotosLocallyAndFromUfi(targetItems = []) {
  const ids = Array.from(new Set(
    (Array.isArray(targetItems) ? targetItems : [])
      .map((it) => String(it?.id || '').trim())
      .filter(Boolean)
  ));
  if (ids.length === 0) {
    return { removedLocalCount: 0, withdrawnCount: 0, withdrawnError: null };
  }
  const idSet = new Set(ids);
  try {
    if (typeof aiQueue?.removeByIds === 'function') aiQueue.removeByIds(ids);
  } catch {}
  await deleteVaultItemsByIds(ids);
  baseCatalog = baseCatalog.filter((it) => !idSet.has(it.id));
  ids.forEach((id) => savedCpIds.delete(id));
  persistSavedCpIds(savedCpIds);
  if (lastSelectedMosaicItem && idSet.has(lastSelectedMosaicItem.id)) {
    lastSelectedMosaicItem = null;
  }
  if (baseCatalog.length === 0) {
    baseCatalog = SEED_DATA.map((raw) => new IDU(raw));
  }
  tiledDeskItems = buildDeskGrid(baseCatalog);
  modals.setState({ allItems: baseCatalog, gpCount: savedCpIds.size });
  refreshCanvas();
  saveSessionNow();
  syncAtlasFabVisibility();

  let withdrawnCount = 0;
  let withdrawnError = null;
  const ufiCfg = getUfiNodeConfig();
  if (ufiCfg?.nodeUrl) {
    for (let i = 0; i < ids.length; i += 50) {
      const chunk = ids.slice(i, i + 50);
      const wRes = await withdrawSignedFichasFromUfi(chunk, ufiCfg.nodeUrl);
      if (wRes?.success) {
        withdrawnCount += Array.isArray(wRes.removed) ? wRes.removed.length : 0;
      } else if (!wRes?.skipped) {
        withdrawnError = wRes?.error || 'withdraw_failed';
      }
    }
    if (withdrawnCount > 0) {
      ufiSyncVersionState.vf = '';
    }
  }
  return { removedLocalCount: ids.length, withdrawnCount, withdrawnError };
}

function getActiveBasePool({ includePrivateOwn = false } = {}) {
  const full = getFullVisualUniverse({ includePrivateOwn });
  const userVisual = full.filter((it) => Boolean(it.isUserUpload));
  return userVisual.length > 0 ? userVisual : full;
}

/**
 * Distribuye un subconjunto de UF en el foco central y encadena el resto del universo
 * por afinidad semántica compartida para una navegación infinita fluida entre temas.
 */
function buildDeskGridFromPool(seeds, universePool = null) {
  if (!Array.isArray(seeds) || seeds.length === 0) return [];

  const isStrictFinite = !Array.isArray(universePool) || universePool.length === 0;
  const pool = isStrictFinite
    ? seeds
    : buildSemanticAssociativeSequence(seeds, universePool);
  const seedCount = Math.max(1, Math.min(pool.length, seeds.length));

  const grid = [];

  if (isStrictFinite) {
    const spiral = buildUniqueSpiralCoords(pool.length, 6);
    for (let i = 0; i < spiral.length; i++) {
      const { row, col } = spiral[i];
      const src = pool[i];
      const { x, y, jitterRot } = computeLatticeCellPosition(row, col);
      grid.push({
        ...src,
        tileKey: `${src.id}_${row}_${col}`,
        x,
        y,
        rot: (src.rot || 0) + jitterRot
      });
    }
    grid._sourcePool = pool;
    grid._seedCount = seedCount;
    grid._matchedItems = seeds;
    return grid;
  }

  for (let row = -6; row <= 6; row++) {
    for (let col = -6; col <= 6; col++) {
      const idx = pickSemanticTileIndex(row, col, seedCount, pool.length);
      const src = pool[idx];
      const { x, y, jitterRot } = computeLatticeCellPosition(row, col);

      grid.push({
        ...src,
        tileKey: `${src.id}_${row}_${col}`,
        x,
        y,
        rot: (src.rot || 0) + jitterRot
      });
    }
  }
  grid._sourcePool = pool;
  grid._seedCount = seedCount;
  grid._matchedItems = seeds;
  return grid;
}

function buildDeskGrid(catalog) {
  const full = getFullVisualUniverse();
  const userVisual = full.filter((it) => Boolean(it.isUserUpload));
  const seeds = userVisual.length > 0 ? userVisual : (full.length > 0 ? full : catalog);
  return buildDeskGridFromPool(seeds, full);
}

function normalizeStr(val) {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function tokenizeExact(val) {
  const clean = normalizeStr(val);
  if (!clean) return [];
  return clean.split(/[^a-z0-9]+/).filter(Boolean);
}

function singularizeSimple(tok) {
  if (!tok || tok.length < 4) return tok;
  if (tok.endsWith('es') && tok.length >= 5) return tok.slice(0, -2);
  if (tok.endsWith('s') && tok.length >= 4) return tok.slice(0, -1);
  return tok;
}

let _idfCacheKey = '';
let _idfCacheMap = new Map();
let _idfCacheN = 1;

function getCatalogIdfContext(catalog) {
  const list = Array.isArray(catalog) ? catalog : [];
  const n = list.length;
  const firstId = list[0]?.id || '';
  const lastId = list[n - 1]?.id || '';
  const key = `${n}|${firstId}|${lastId}`;
  if (key === _idfCacheKey) {
    return { dfMap: _idfCacheMap, totalDocs: _idfCacheN };
  }
  const dfMap = new Map();
  for (const it of list) {
    const seen = new Set();
    for (const t of (it.tags || [])) {
      const raw = normalizeStr(typeof t === 'string' ? t : t?.termino);
      if (!raw) continue;
      seen.add(raw);
      seen.add(singularizeSimple(raw));
    }
    for (const en of (it.sourceMetadata?.englishTags || [])) {
      const raw = normalizeStr(en);
      if (raw) seen.add(raw);
    }
    for (const tok of seen) {
      dfMap.set(tok, (dfMap.get(tok) || 0) + 1);
    }
  }
  _idfCacheKey = key;
  _idfCacheMap = dfMap;
  _idfCacheN = Math.max(1, n);
  return { dfMap, totalDocs: _idfCacheN };
}

function getSearchTokens(queryStr) {
  const clean = normalizeStr(queryStr);
  if (!clean) return [];
  const cachedTrans = getCachedQueryTranslation(queryStr);
  if (cachedTrans && (cachedTrans.es?.length > 0 || cachedTrans.en?.length > 0)) {
    return Array.from(new Set([...(cachedTrans.es || []), ...(cachedTrans.en || [])]));
  }
  const extracted = extractContentKeywordsFromSpeech(clean);
  if (extracted.length > 0) return extracted;
  return clean.split(/[^a-z0-9]+/).filter(Boolean);
}

function getTextMatchScore(idu, queryTokens, idfCtx = null) {
  if (!queryTokens || queryTokens.length === 0) return 0;
  const { dfMap, totalDocs } = idfCtx || getCatalogIdfContext(baseCatalog);
  const tagWeights = new Map();
  for (const t of (idu.tags || [])) {
    const raw = normalizeStr(typeof t === 'string' ? t : t?.termino);
    if (!raw) continue;
    const peso = typeof t === 'object' && Number.isFinite(Number(t?.peso))
      ? Math.max(0.2, Math.min(1, Number(t.peso)))
      : 0.75;
    tagWeights.set(raw, Math.max(tagWeights.get(raw) || 0, peso));
    const sing = singularizeSimple(raw);
    if (sing !== raw) tagWeights.set(sing, Math.max(tagWeights.get(sing) || 0, peso * 0.96));
  }

  const enTokens = new Set(
    (Array.isArray(idu.sourceMetadata?.englishTags) ? idu.sourceMetadata.englishTags : [])
      .map((w) => normalizeStr(w))
      .filter(Boolean)
  );
  const m = idu.geografia?.macro || {};
  const metaTokens = new Set([
    ...tokenizeExact(idu.title),
    ...tokenizeExact(m.pais),
    ...tokenizeExact(m.region),
    ...tokenizeExact(m.ciudad),
    ...tokenizeExact(m.sector)
  ]);

  let totalScore = 0;
  let matchedQueryCount = 0;

  for (const rawQueryTok of queryTokens) {
    const variants = expandMultilingualSearchTokens([rawQueryTok]);
    let bestForToken = 0;
    for (const v of variants) {
      const sing = singularizeSimple(v);
      const df = dfMap.get(v) || dfMap.get(sing) || 0;
      const idf = Math.log((totalDocs + 1) / (df + 1)) + 1;

      const tagPeso = tagWeights.get(v) || tagWeights.get(sing) || 0;
      if (tagPeso > 0) {
        bestForToken = Math.max(bestForToken, tagPeso * idf * 1.45);
        continue;
      }
      if (enTokens.has(v) || enTokens.has(sing)) {
        bestForToken = Math.max(bestForToken, 0.85 * idf * 1.15);
        continue;
      }
      if (metaTokens.has(v) || metaTokens.has(sing)) {
        bestForToken = Math.max(bestForToken, 0.72 * idf);
      }
    }
    if (bestForToken > 0) {
      matchedQueryCount++;
      totalScore += bestForToken;
    }
  }

  if (matchedQueryCount === 0) return 0;
  return Number((totalScore + (matchedQueryCount - 1) * 0.65).toFixed(4));
}

function isItemInMyGp(idu) {
  if (!idu) return false;
  if (idu.isUserUpload && !isSvgPlaceholderThumbnail(idu)) return true;
  return savedCpIds.has(idu.id);
}

function matchesBaseCriteria(idu, activeColIndex = null) {
  if (!activeFilters.matches(idu)) return false;
  if (!matchesDateFilter(idu, dateFilter)) return false;
  if (onlyMyGallery && !isItemInMyGp(idu)) return false;
  if (onlyCollectionsMode) {
    const colMap = activeColIndex || buildActiveCollectionIndex(loadCommercialCollections());
    if (!colMap.has(idu.id)) return false;
  }
  if (sharedCpSpec) {
    const idMatch = sharedCpSpec.ids.has(String(idu.id).toLowerCase());
    const colMatch = sharedCpSpec.key && (
      String(idu.collectionId || '').toLowerCase() === sharedCpSpec.key ||
      String(idu.setId || '').toLowerCase() === sharedCpSpec.key
    );
    if (!idMatch && !colMatch) return false;
  }

  if (textQuery) {
    const queryTokens = getSearchTokens(textQuery);
    if (getTextMatchScore(idu, queryTokens) === 0) return false;
  }

  if (selectedTerms.length > 0) {
    const itemTerms = new Set();
    for (const t of (idu.tags || [])) {
      const n = normalizeStr(typeof t === 'string' ? t : t.termino);
      if (n) {
        itemTerms.add(n);
        itemTerms.add(singularizeSimple(n));
      }
    }
    const m = idu.geografia?.macro || {};
    const metaTokens = new Set([
      ...tokenizeExact(idu.title),
      ...tokenizeExact(m.pais),
      ...tokenizeExact(m.region),
      ...tokenizeExact(m.ciudad),
      ...tokenizeExact(m.sector)
    ]);
    const matchesAllPicked = selectedTerms.every((term) => {
      const n = normalizeStr(term);
      const s = singularizeSimple(n);
      return itemTerms.has(n) || itemTerms.has(s) || metaTokens.has(n) || metaTokens.has(s);
    });
    if (!matchesAllPicked) return false;
  }
  return true;
}

function matchesLocationLevel(idu, loc, level) {
  const m = idu.geografia?.macro || {};
  const sector = normalizeStr(m.sector);
  const city = normalizeStr(m.ciudad);
  const region = normalizeStr(m.region);
  const country = normalizeStr(m.pais);
  const haystack = normalizeStr(
    `${idu.title || ''} ${(idu.tags || []).map((t) => (typeof t === 'string' ? t : t.termino)).join(' ')} ${sector} ${city} ${region} ${country}`
  );

  if (level === 'specific') {
    const specificTerms = [loc.street, loc.sector, loc.name].filter(Boolean);
    if (specificTerms.length === 0) return false;
    return specificTerms.some((term) => haystack.includes(term));
  }
  if (level === 'city') {
    return Boolean(loc.city) && (city === loc.city || haystack.includes(loc.city));
  }
  if (level === 'region') {
    return Boolean(loc.region) && (region === loc.region || haystack.includes(loc.region));
  }
  if (level === 'country') {
    return Boolean(loc.country) && (country === loc.country || haystack.includes(loc.country));
  }
  return false;
}

function getFilterResult() {
  const includePrivateOwn = Boolean(onlyMyGallery);
  const fullUniverse = getFullVisualUniverse({ includePrivateOwn });
  if (focusedCollectionId) {
    const col = loadCommercialCollections().find((c) => c?.id === focusedCollectionId);
    if (col && Array.isArray(col.iduIds) && col.iduIds.length > 0) {
      const byId = new Map();
      for (const it of [...fullUniverse, ...baseCatalog]) {
        if (it?.id && !isSvgPlaceholderThumbnail(it) && !byId.has(it.id)) {
          byId.set(it.id, it);
        }
      }
      const colItems = col.iduIds.map((id) => byId.get(id)).filter(Boolean);
      if (colItems.length > 0) {
        lastMatchedPool = colItems;
        return {
          items: buildDeskGridFromPool(colItems, null),
          matchedCount: colItems.length,
          broadenedLabel: null
        };
      }
    }
    focusedCollectionId = null;
  }
  if (focusedContestFilter) {
    const contestHits = filterItemsForContestMosaic(focusedContestFilter, fullUniverse);
    if (contestHits.length > 0) {
      lastMatchedPool = contestHits;
      return {
        items: buildDeskGridFromPool(contestHits, null),
        matchedCount: contestHits.length,
        broadenedLabel: null
      };
    }
    const fallbackPool = getActiveBasePool({ includePrivateOwn });
    return {
      items: buildDeskGridFromPool(fallbackPool, fullUniverse),
      matchedCount: 0,
      broadenedLabel: null
    };
  }
  const activePool = getActiveBasePool({ includePrivateOwn });
  const activeColIndex = onlyCollectionsMode ? buildActiveCollectionIndex(loadCommercialCollections()) : null;
  const dateActive = isDateFilterActive(dateFilter);
  const strictCollection = Boolean(onlyMyGallery || onlyCollectionsMode || sharedCpSpec || dateActive);
  const hasActiveSearch = Boolean(textQuery || selectedTerms.length > 0 || selectedLocation || selectedGeo);
  const searchPool = (hasActiveSearch && !strictCollection) ? fullUniverse : activePool;
  const primaryMatched = searchPool.filter((idu) => matchesBaseCriteria(idu, activeColIndex));
  let baseMatched = primaryMatched.length > 0 || strictCollection
    ? primaryMatched
    : fullUniverse.filter((idu) => matchesBaseCriteria(idu, activeColIndex));

  const isBlockedForSearchRanking = (idu) => Boolean(
    idu?.available === false ||
    idu?.sourceMetadata?.isSensitiveDocument === true ||
    Number(idu?.dimensions?.control ?? idu?.dimensions?.opond ?? 0) > 0.5 ||
    (Number(idu?.omega) || 0) <= 0
  );

  const allRankingTokens = Array.from(new Set([
    ...getSearchTokens(textQuery),
    ...selectedTerms.map((t) => normalizeStr(t)).filter(Boolean)
  ]));
  const hasCustomPonder = activePonderDimensions.size > 0 && activePonderDimensions.size < ALL_PONDER_DIMENSIONS.length;
  if (hasCustomPonder && baseMatched.length > 1) {
    const idfCtx = allRankingTokens.length > 0 ? getCatalogIdfContext(fullUniverse) : null;
    baseMatched = sortPoolByActivePonderDimensions(
      baseMatched,
      activePonderDimensions,
      (a, b) => {
        const bA = isBlockedForSearchRanking(a);
        const bB = isBlockedForSearchRanking(b);
        if (bA !== bB) return bA ? 1 : -1;
        return idfCtx ? getTextMatchScore(b, allRankingTokens, idfCtx) - getTextMatchScore(a, allRankingTokens, idfCtx) : 0;
      }
    );
  } else if (allRankingTokens.length > 0 && baseMatched.length > 1) {
    const idfCtx = getCatalogIdfContext(fullUniverse);
    baseMatched = [...baseMatched].sort((a, b) => {
      const bA = isBlockedForSearchRanking(a);
      const bB = isBlockedForSearchRanking(b);
      if (bA !== bB) return bA ? 1 : -1;
      const diff = getTextMatchScore(b, allRankingTokens, idfCtx) - getTextMatchScore(a, allRankingTokens, idfCtx);
      return diff !== 0 ? diff : (Number(b.omega) || 0) - (Number(a.omega) || 0);
    });
  } else if (dateActive && baseMatched.length > 1) {
    baseMatched = sortItemsByDate(baseMatched, dateFilter.order);
  }
  if (collectionBuilderActive && baseMatched.length > 1) {
    baseMatched = sortPoolForCollectionBuilder(baseMatched, loadCommercialCollections());
  }
  const continuumUniverse = strictCollection ? null : fullUniverse;
  const hasSearchOrFilter = Boolean(textQuery || selectedTerms.length > 0 || onlyMyGallery || onlyCollectionsMode || dateActive || sharedCpSpec || selectedLocation || selectedGeo);

  if (selectedLocation) {
    const levels = [
      { key: 'specific', label: selectedLocation.street || selectedLocation.sector || selectedLocation.name },
      { key: 'city', label: selectedLocation.city },
      { key: 'region', label: selectedLocation.region },
      { key: 'country', label: selectedLocation.country }
    ];

    for (const lvl of levels) {
      if (!lvl.label) continue;
      const hits = baseMatched.filter((idu) => matchesLocationLevel(idu, selectedLocation, lvl.key));
      if (hits.length > 0) {
        lastMatchedPool = hits;
        return {
          items: buildDeskGridFromPool(hits, continuumUniverse),
          matchedCount: hits.length,
          broadenedLabel: lvl.key !== 'specific' && (selectedLocation.street || selectedLocation.sector) ? lvl.label : null
        };
      }
    }

    if (dateActive) {
      return { items: [], matchedCount: 0, broadenedLabel: null };
    }
    const fallback = (lastMatchedPool && lastMatchedPool.length > 0) ? lastMatchedPool : activePool;
    return { items: buildDeskGridFromPool(fallback, continuumUniverse), matchedCount: 0, broadenedLabel: null };
  }

  if (selectedGeo) {
    const geoNorm = normalizeStr(selectedGeo);
    const hits = baseMatched.filter((idu) => {
      const m = idu.geografia?.macro || {};
      return normalizeStr(`${m.sector || ''} ${m.ciudad || ''} ${m.region || ''} ${m.pais || ''}`).includes(geoNorm);
    });
    if (hits.length > 0) {
      lastMatchedPool = hits;
      return { items: buildDeskGridFromPool(hits, continuumUniverse), matchedCount: hits.length, broadenedLabel: null };
    }
    if (dateActive) {
      return { items: [], matchedCount: 0, broadenedLabel: null };
    }
    const fallback = (lastMatchedPool && lastMatchedPool.length > 0) ? lastMatchedPool : activePool;
    return { items: buildDeskGridFromPool(fallback, continuumUniverse), matchedCount: 0, broadenedLabel: null };
  }

  if (onlyMyGallery && !dateActive && baseMatched.length === 0) {
    onlyMyGallery = false;
    return { items: buildDeskGridFromPool(activePool, fullUniverse), matchedCount: activePool.length, broadenedLabel: null };
  }
  if (onlyCollectionsMode && !dateActive && baseMatched.length === 0) {
    onlyCollectionsMode = false;
    return { items: buildDeskGridFromPool(activePool, fullUniverse), matchedCount: activePool.length, broadenedLabel: null };
  }

  if (baseMatched.length > 0) {
    lastMatchedPool = baseMatched;
    return {
      items: buildDeskGridFromPool(baseMatched, continuumUniverse),
      matchedCount: baseMatched.length,
      broadenedLabel: null
    };
  }

  if (dateActive) {
    return {
      items: [],
      matchedCount: 0,
      broadenedLabel: null
    };
  }

  const fallback = hasSearchOrFilter && lastMatchedPool?.length ? lastMatchedPool : activePool;
  return {
    items: buildDeskGridFromPool(fallback, continuumUniverse),
    matchedCount: 0,
    broadenedLabel: null
  };
}

function getFilteredItems() {
  return getFilterResult().items;
}

let aiRefreshTimer = null;
function scheduleAiCanvasRefresh() {
  if (aiRefreshTimer) return;
  aiRefreshTimer = setTimeout(() => {
    aiRefreshTimer = null;
    tiledDeskItems = buildDeskGrid(baseCatalog);
    refreshCanvas();
  }, 2500);
}

const aiQueue = new AiVisionQueue({
  onItemAnalyzed: async (targetItem, aiRes) => {
    const myEpoch = vaultClearEpoch;
    const idx = baseCatalog.findIndex((it) => it.id === targetItem.id);
    if (idx === -1) return;
    const item = baseCatalog[idx];

    // Reemplazo limpio: la Visión IA es la fuente semántica principal;
    // solo se conserva formato técnico verificado y geografía macro real (sin rellenos previos).
    const tagMap = new Map();
    for (const t of aiRes.tags || []) {
      if (t?.termino && !isGenericFillerWord(t.termino)) {
        tagMap.set(t.termino, Number(t.peso) || 0.75);
      }
    }
    const formatTerms = new Set(['horizontal', 'vertical', 'cuadrado', 'panoramico', 'nitida', 'definida', 'difusa']);
    for (const raw of item.tags || []) {
      const term = normalizeAtomicTermLocal(typeof raw === 'string' ? raw : raw?.termino);
      if (term && formatTerms.has(term) && !tagMap.has(term)) {
        tagMap.set(term, Number(typeof raw === 'object' ? raw?.peso : 0.72) || 0.72);
      }
    }
    const macro = item.geografia?.macro || {};
    const geoTerms = [macro.sector, macro.ciudad, macro.region, macro.pais].filter(Boolean);
    for (const gt of geoTerms) {
      for (const atom of String(gt).split(/[^a-zA-Z0-9áéíóúüñÁÉÍÓÚÜÑ]+/)) {
        const clean = normalizeAtomicTermLocal(atom);
        if (clean && !isNonContentWord(clean) && !isHashOrGarbageToken(clean) && !tagMap.has(clean)) tagMap.set(clean, 0.78);
      }
    }
    const mergedTags = Array.from(tagMap.entries())
      .map(([termino, peso]) => ({ termino, peso: Number(peso.toFixed(2)) }))
      .sort((a, b) => b.peso - a.peso)
      .slice(0, 180);

    const fallbackByDim = classifyAtomicTagsByDimension(mergedTags, geoTerms, []);
    const aiDimsTags = aiRes.aiDimensionsTags || {};
    const uniq = (arr) => Array.from(new Set((arr || []).filter(Boolean)));
    const byDim = {
      ...fallbackByDim,
      social: uniq([...(aiDimsTags.social || []), ...(fallbackByDim.social || [])]),
      artistica: uniq([...(aiDimsTags.artistica || []), ...(fallbackByDim.artistica || [])]),
      cultural: uniq([...(aiDimsTags.cultural || []), ...(fallbackByDim.cultural || [])])
    };

    const prevDims = item.dimensions || {};
    const aiDims = aiRes.dimensions || {};
    const blend = (a, b) => Number((0.7 * (Number(a) || 0) + 0.3 * (Number(b) || 0)).toFixed(2));
    const tecnicaVal = Number((prevDims.tecnica ?? aiDims.tecnica ?? 0.5).toFixed(2));
    const controlVal = Number(Math.max(
      Number(prevDims.control ?? 0),
      Number(aiDims.control ?? 0),
      aiRes.isSensitiveDocument ? 0.65 : 0
    ).toFixed(2));
    const nextDims = {
      social: blend(aiDims.social, prevDims.social),
      tecnica: tecnicaVal,
      artistica: blend(aiDims.artistica, prevDims.artistica),
      comercial: blend(aiDims.comercial, prevDims.comercial),
      cultural: blend(aiDims.cultural, prevDims.cultural),
      control: controlVal
    };

    // Salvaguarda automática de menores: degrada geografía a nivel país/macro amplio
    let nextGeo = item.geografia;
    if (aiRes.containsMinor && item.geografia?.macro) {
      nextGeo = {
        ...item.geografia,
        geoExact: null,
        macro: {
          ...item.geografia.macro,
          ciudad: null,
          sector: null,
          lat: null,
          lng: null,
          privacyDegraded: 'minor_guard'
        }
      };
    }

    const aligned = applyQualityValuationAlignment({
      dimensions: nextDims,
      technicalBreakdown: item.technicalBreakdown,
      technicalCapApplied: Boolean(item.technicalCapApplied),
      mediaType: aiRes.mediaType || '',
      tags: mergedTags,
      sourceMetadata: { ...(item.sourceMetadata || {}), mediaType: aiRes.mediaType || '' },
      geografia: nextGeo,
      title: item.title || ''
    });
    const finalDims = aligned.dimensions;
    const omega = aligned.omega;
    const jpk = aligned.jpk;
    const vfUsd = aligned.vfUsd;
    const exclusiveLocked = Boolean(item.exclusiveLocked || item.hasPriorNonExclusiveSale || item.exclusiveSold);

    const updated = new IDU({
      ...item,
      tags: mergedTags,
      atomicTagsByDimension: byDim,
      atomicTagsCount: mergedTags.length,
      dimensions: finalDims,
      geografia: nextGeo,
      omega,
      jpk,
      vfUsd,
      available: controlVal <= 0.5 && omega > 0,
      exclusiveLocked,
      licenses: {
        total: { priceUsd: vfUsd, available: !exclusiveLocked },
        parcial: { priceUsd: Number((vfUsd * 0.09).toFixed(4)), available: !item.exclusiveSold },
        contemplativa: { priceUsd: Number((vfUsd * 0.005).toFixed(4)), available: !item.exclusiveSold }
      },
      sourceMetadata: {
        ...(item.sourceMetadata || {}),
        aiAnalyzedAt: aiRes.analyzedAt,
        aiModel: aiRes.model,
        aiDescription: aiRes.description || '',
        aiIndustries: Array.isArray(aiRes.industries) ? aiRes.industries : [],
        mediaType: aligned.origin.mediaType || aiRes.mediaType || '',
        forensicSignals: aligned.origin.forensicSignals,
        containsMinor: Boolean(aiRes.containsMinor),
        containsPeople: Boolean(aiRes.containsPeople),
        isSensitiveDocument: Boolean(aiRes.isSensitiveDocument),
        isExplicitOrGraphic: Boolean(aiRes.isExplicitOrGraphic),
        safetyBlocked: Boolean(aiRes.safetyBlocked),
        safetyReason: aiRes.safetyReason || null,
        hasThirdPartyWatermark: Boolean(aiRes.hasThirdPartyWatermark),
        englishTags: Array.isArray(aiRes.englishTags) ? aiRes.englishTags : [],
        publishedToUfiAt: null
      }
    });
    updated.isUserUpload = true;
    updated.sourceSignature = item.sourceSignature;
    if (vaultClearEpoch !== myEpoch) return;
    baseCatalog[idx] = updated;
    await saveVaultItem(updated);
    scheduleContinuitySync();
    const isAiBlocked = Boolean(
      updated.sourceMetadata?.isExplicitOrGraphic ||
      updated.sourceMetadata?.safetyBlocked ||
      updated.sourceMetadata?.isSensitiveDocument ||
      updated.sourceMetadata?.containsMinor ||
      Number(updated.dimensions?.control || 0) > 0.5
    );
    playUiSound(isAiBlocked ? 'warn' : 'success');
    if (isItemAllowedInUfiView(updated) && (getUfiNodeConfig().nodeUrl || serverConnected)) {
      syncGlobalUfiIndex({ silent: true, trigger: 'ai_verified' }).catch(() => {});
    }

    if (modals.currentCardItem?.id === updated.id) {
      modals.currentCardItem = updated;
      if (modals.activeOverlay === 'adDetail' || modals.activeOverlay === '6d') {
        const prevScroll = document.querySelector('.jp-detail-card, .floating-stack')?.scrollTop || 0;
        modals.render();
        const nextCard = document.querySelector('.jp-detail-card, .floating-stack');
        if (nextCard && prevScroll > 0) nextCard.scrollTop = prevScroll;
      }
    }
    scheduleAiCanvasRefresh();
  },
  onStatusChange: (status) => {
    modals.setState({ aiStatus: status, aiConfig: getAiVisionConfig() });
    // Nunca destruir ni repintar la ficha AD/6D ni interrumpir escritura en clave API
    if (modals.activeOverlay === 'aiHub' && document.activeElement?.id !== 'aihub-key-input') {
      const cardEl = document.querySelector('.auth-card');
      const listEl = document.getElementById('aihub-ad-list');
      const cardScroll = cardEl?.scrollTop || 0;
      const listScroll = listEl?.scrollTop || 0;
      modals.render();
      const nextCard = document.querySelector('.auth-card');
      const nextList = document.getElementById('aihub-ad-list');
      if (nextCard && cardScroll > 0) nextCard.scrollTop = cardScroll;
      if (nextList && listScroll > 0) nextList.scrollTop = listScroll;
    }
  },
  onAuthError: () => {
    showToast('Clave API de Visión IA inválida o sin permiso · revisa Autorizaciones');
  }
});

function enqueuePendingAiGallery() {
  if (!isAiVisionReady() || aiQueue.userPaused) return 0;
  const pending = baseCatalog.filter(
    (it) => Boolean(it.isUserUpload) && !it.sourceMetadata?.aiAnalyzedAt && Boolean(it.thumbnailUrl || it.mediaUrl) && !isSvgPlaceholderThumbnail(it)
  );
  if (pending.length === 0) return 0;
  return aiQueue.enqueue(pending);
}

window.addEventListener('online', () => {
  if (isAiVisionReady() && !aiQueue.userPaused) {
    aiQueue.pausedReason = null;
    enqueuePendingAiGallery();
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && isAiVisionReady() && !aiQueue.userPaused) {
    enqueuePendingAiGallery();
  }
});

const economyEqualizer = new EconomyEqualizerModal({
  onShareEqualizer: () => openShareEqualizerModal(),
  onOpenEconomySlides: () => introPlayer.open(0, 'economy')
});

const introPlayer = new IntroPresentationPlayer({
  onShowToast: showToast,
  onShareDeck: (deck) => {
    if (deck === 'economy') openShareEconomySlidesModal();
    else if (deck === 'ponder') openSharePonderSlidesModal();
    else openShareIntroSlidesModal();
  },
  onOpenEqualizer: () => economyEqualizer.open(),
  onClose: () => {
    if (!currentConsent?.accepted || currentConsent?.locationGeo === undefined) {
      setTimeout(() => {
        if (!modals.isOpen() && !mapExplorer.isOpen()) {
          modals.open('auth');
          syncAtlasFabVisibility();
        }
      }, 350);
    }
  }
});

initPwaInstallMonitor({ isNative: isNativeAndroidApp() });

const modals = new ModalManager({
  floatingLayer: floatingLayerEl,
  btnMenu: document.getElementById('btn-bottom-menu'),
  btnTopBack: document.getElementById('btn-top-back'),
  btnEntry: document.getElementById('btn-top-entry'),
  btnPick: document.getElementById('btn-bottom-pick'),
  btnProfile: document.getElementById('btn-top-profile'),
  onInstallShortcut: async () => {
    const res = await triggerPwaInstallPrompt();
    modals.setState({ pwaInstall: getPwaInstallState() });
    if (res.outcome === 'accepted') {
      showToast('Acceso directo de JoubiPick creado en tu pantalla');
      if (modals.activeOverlay === 'menu' || modals.activeOverlay === 'menuBottom') modals.render();
    } else if (res.outcome === 'dismissed') {
      showToast('Puedes crear el acceso directo cuando quieras desde Configuración');
    }
  },
  onSearchText: (query, { silent = false } = {}) => {
    focusedContestFilter = null;
    const rawInput = String(query || '').trim();
    textQuery = rawInput.toLowerCase();
    if (textQuery) touchAccountActivity('search');
    const res = getFilterResult();
    refreshCanvas();
    syncBillboardSlides();
    syncAtlasFabVisibility();
    if (res.matchedCount > 0) {
      canvas.focusOn({ x: 0, y: 0 }, { zoom: 1.35 });
    }
    saveSessionNow();
    const hasForeignChars = /[^\x00-\x7FáéíóúüñÁÉÍÓÚÜÑ¿¡]/.test(rawInput);
    const shouldTranslate = Boolean(textQuery) && !getCachedQueryTranslation(rawInput) && (res.matchedCount === 0 || hasForeignChars);
    if (shouldTranslate) {
      const targetQuery = textQuery;
      translateQueryUniversal(rawInput).then((trans) => {
        if (!trans || textQuery !== targetQuery) return;
        const res2 = getFilterResult();
        refreshCanvas();
        syncAtlasFabVisibility();
        if (res2.matchedCount > 0) {
          canvas.focusOn({ x: 0, y: 0 }, { zoom: 1.35 });
        }
        if (mapExplorer.isOpen()) {
          mapExplorer.updateSummary({ textQuery, matchCount: res2.matchedCount });
        }
        if (!silent) {
          const preview = (trans.es || []).slice(0, 6).join(', ');
          if (res2.matchedCount > 0) {
            showToast(`Traducción automática (${preview}): ${res2.matchedCount} UF encontradas`);
          } else if (preview) {
            showToast(`Sin coincidencias para "${preview}" en las UF actuales`);
          }
        }
      });
    }
    if (!silent) {
      if (textQuery && res.matchedCount === 0) {
        showToast(shouldTranslate
          ? `Buscando traducción universal para "${query}"…`
          : `Ninguna foto coincide con "${query}" · manteniendo mosaico con fotos`);
      } else if (textQuery) {
        showToast(`${res.matchedCount} UF coinciden con "${query}" · navega para explorar temas relacionados`);
      }
    }
    if (mapExplorer.isOpen()) {
      mapExplorer.updateSummary({ textQuery, matchCount: res.matchedCount });
    }
  },
  onSelectGeo: (city) => {
    focusedContestFilter = null;
    selectedLocation = null;
    selectedGeo = city;
    refreshCanvas();
    canvas.focusOn({ x: 0, y: 0 });
    saveSessionNow();
    if (city) showToast(`Ubicación macro: ${city}`);
  },
  onOpenMap: () => {
    atlasReturnState = modals.isOpen()
      ? { snapshot: modals.captureCurrentSnapshot(), history: modals.getNavHistoryCopy() }
      : null;
    modals.close();
    const filterRes = getFilterResult();
    const hasSearch = Boolean(textQuery || selectedTerms.length > 0 || onlyMyGallery || sharedCpSpec || selectedLocation || selectedGeo);
    const atlasItems = hasSearch
      ? (Array.isArray(filterRes.items?._matchedItems) ? filterRes.items._matchedItems : [])
      : baseCatalog;
    const liveAtlas = buildLiveAtlasData();
    mapExplorer.open({
      mode: 'search',
      allItems: atlasItems,
      savedIds: savedCpIds,
      atlasCollections: liveAtlas.collections,
      atlasEvents: liveAtlas.events,
      userProfile: modals.userProfile,
      textQuery,
      selectedLocation,
      matchCount: filterRes.matchedCount,
      searchActive: hasSearch
    });
    syncAtlasFabVisibility();
  },
  onApplyTags: (terms) => {
    focusedContestFilter = null;
    selectedTerms = terms.map((t) => t.toLowerCase());
    if (selectedTerms.length > 0) touchAccountActivity('tag_filter');
    const res = getFilterResult();
    refreshCanvas();
    syncAtlasFabVisibility();
    canvas.focusOn({ x: 0, y: 0 }, { zoom: selectedTerms.length > 0 ? 1.35 : 1.0 });
    modals.setState({ focalItem: canvas.getActiveFocalItem() || res.items?._matchedItems?.[0] || null });
    saveSessionNow();
    if (selectedTerms.length > 0) {
      showToast(
        res.matchedCount > 0
          ? `${res.matchedCount} UF coinciden con ${selectedTerms.join(' + ')}`
          : 'Sin coincidencias exactas para esa combinación'
      );
    }
  },
  onTogglePonderDimension: (dimKey) => {
    if (!ALL_PONDER_DIMENSIONS.includes(dimKey)) return;
    if (activePonderDimensions.has(dimKey)) {
      if (activePonderDimensions.size <= 1) {
        showToast('Mantén al menos 1 ponderación activa para ordenar el mosaico');
        return;
      }
      activePonderDimensions.delete(dimKey);
    } else {
      activePonderDimensions.add(dimKey);
    }
    refreshCanvas();
    canvas.targetCamera = { x: 0, y: 0, zoom: canvas.camera.zoom };
    syncAtlasFabVisibility();
  },
  onResetPonderDimensions: () => {
    activePonderDimensions = new Set(ALL_PONDER_DIMENSIONS);
    refreshCanvas();
    canvas.targetCamera = { x: 0, y: 0, zoom: canvas.camera.zoom };
    syncAtlasFabVisibility();
    showToast('Todas las ponderaciones activas (5/5)');
  },
  onResetFilters: () => {
    mapExplorer.close();
    selectedTerms = [];
    activePonderDimensions = new Set(ALL_PONDER_DIMENSIONS);
    textQuery = '';
    selectedGeo = '';
    selectedLocation = null;
    onlyMyGallery = false;
    onlyCollectionsMode = false;
    focusedContestFilter = null;
    dateFilter = { ...DEFAULT_DATE_FILTER };
    sharedCpSpec = null;
    if (window.location.search || /\/(idu|cp)(\/|$)/i.test(window.location.pathname)) {
      window.history.replaceState({}, '', getCleanAppPathname());
    }
    modals.setState({ selectedTerms: new Set(), textQuery: '', selectedGeo: '' });
    canvas.targetCamera = { x: 0, y: 0, zoom: 1.0 };
    refreshCanvas();
    saveSessionNow();
    syncAtlasFabVisibility();
    showToast('UFI completo restablecido');
  },
  onFilterMyGallery: () => {
    sharedCpSpec = null;
    if (!onlyMyGallery) {
      const gpCountNow = getFullVisualUniverse().filter(isItemInMyGp).length;
      if (gpCountNow === 0) {
        showToast('Tu GP está vacía · Sube fotos en Carpeta/Cámara o guarda favoritas con ☆');
        return;
      }
      onlyMyGallery = true;
      onlyCollectionsMode = false;
      focusedCollectionId = null;
      canvas.targetCamera = { x: 0, y: 0, zoom: 1.0 };
      refreshCanvas();
      saveSessionNow();
      syncAtlasFabVisibility();
      showToast(`Vista: Mi Galería Personal (GP) · ${gpCountNow} UF`);
      return;
    }
    onlyMyGallery = false;
    refreshCanvas();
    saveSessionNow();
    syncAtlasFabVisibility();
    showToast('Mostrando UFI completo');
  },
  onFilterCollectionsMode: () => {
    sharedCpSpec = null;
    if (!onlyCollectionsMode) {
      const colMap = buildActiveCollectionIndex(loadCommercialCollections());
      if (colMap.size === 0) {
        showToast('Aún no hay colecciones CP o CC activas en el UFI');
        return;
      }
      onlyCollectionsMode = true;
      onlyMyGallery = false;
      focusedCollectionId = null;
      canvas.targetCamera = { x: 0, y: 0, zoom: 1.0 };
      refreshCanvas();
      saveSessionNow();
      syncAtlasFabVisibility();
      showToast(`Vista: Solo Colecciones CP / CC · ${colMap.size} UF`);
      return;
    }
    onlyCollectionsMode = false;
    refreshCanvas();
    saveSessionNow();
    syncAtlasFabVisibility();
    showToast('Mostrando UFI completo');
  },
  onOpenCertificate: () => {
    const target = modals.currentCardItem || lastSelectedMosaicItem || canvas.getCenterFocalItem() || baseCatalog[0] || null;
    if (!target) {
      showToast('No hay ninguna UF disponible para certificar');
      return;
    }
    modals.openCertificateModal(target);
  },
  onSetDateFilter: (nextFilter) => {
    dateFilter = normalizeDateFilter(nextFilter);
    canvas.targetCamera = { x: 0, y: 0, zoom: 1.0 };
    refreshCanvas();
    saveSessionNow();
    syncAtlasFabVisibility();
    if (!isDateFilterActive(dateFilter)) {
      showToast('Plazo restablecido: Todo el UFI');
      return;
    }
    const res = getFilterResult();
    const label = formatDateFilterSummary(dateFilter);
    if (res.matchedCount === 0) {
      showToast(`Sin UF en "${label}" · Toca "Ver UFI" para volver`);
    } else {
      showToast(`${label} · ${res.matchedCount} UF`);
    }
  },
  onInspectCenter: () => {
    const center = canvas.getCenterFocalItem();
    if (center) modals.open('6d', null, center);
  },
  onInspectCenterAd: () => {
    const center = canvas.getCenterFocalItem();
    if (center) modals.openAdDetail(center, 'menu');
  },
  onAnalyzeItemWithAi: (item) => {
    if (!item) return;
    if (!isAiVisionReady()) {
      modals.open('auth');
      showToast('Ingresa y aprueba tu clave API de Gemini una sola vez para activar Visión IA');
      return;
    }
    aiQueue.enqueue([item], { priorityFirst: true });
    showToast(`En cola prioritaria de Visión IA: ${item.title || item.id}`);
  },
  onSaveAiConfig: (patch) => {
    const next = saveAiVisionConfig(patch);
    modals.setState({ aiConfig: next });
    if (isAiVisionReady(next)) enqueuePendingAiGallery();
  },
  onToggleAiQueue: () => {
    if (!isAiVisionReady()) {
      modals.open('auth');
      return;
    }
    if (aiQueue.userPaused || aiQueue.pausedReason) {
      aiQueue.resume();
      enqueuePendingAiGallery();
      showToast('Cola Visión IA reanudada');
    } else if (aiQueue.running || aiQueue.queue.length > 0) {
      aiQueue.pause();
      showToast('Cola Visión IA en pausa');
    } else {
      const queued = enqueuePendingAiGallery();
      showToast(queued > 0 ? `Visión IA encolando ${queued} UF pendientes` : 'Todas las UF ya tienen análisis IA');
    }
  },
  onUploadClick: async ({ mode = 'files' } = {}) => {
    if (!currentConsent?.accepted) {
      modals.open('auth');
      showToast('Aprueba las autorizaciones de Galeria JoubiPick para cargar tus fotos');
      return;
    }
    if (mode === 'folder') {
      if (isNativeFolderPickerSupported()) {
        const existingSigs = new Set(baseCatalog.map((it) => it.sourceSignature).filter(Boolean));
        const res = await pickNativeFolderAndReadImages(existingSigs);
        if (res.cancelled) return;
        if (res.error) {
          showToast(res.error);
          return;
        }
        if (res.files.length > 0) {
          await ingestDeviceFiles(res.files, { fromCamera: false });
        } else {
          showToast(`Carpeta "${res.folderName || VAULT_FOLDER_NAME}" sin imágenes nuevas`);
        }
        return;
      }
      if (typeof window.showDirectoryPicker === 'function') {
        await modals.onLinkDirectory?.();
        return;
      }
      if (batchPickerEl) {
        batchPickerEl.click();
        return;
      }
    }
    // Modo fotos individuales (congruente entre celular y laptop: muestra miniaturas y permite elegir 1 o varias)
    filePickerEl?.click();
  },
  onCameraClick: async () => {
    if (!currentConsent?.accepted) {
      modals.open('auth');
      showToast('Aprueba las autorizaciones de Galeria JoubiPick para usar la cámara');
      return;
    }
    if (currentConsent.locationGeo !== false && currentGeoStatus?.isSecureContext) {
      requestDeviceLocationAuthorization().then((res) => {
        currentGeoStatus = { status: res.status, isSecureContext: true };
        modals.setState({ geoStatus: currentGeoStatus });
      });
    }
    cameraPickerEl?.click();
  },
  onSaveCameraConfig: async (cfg) => {
    currentCameraConfig = await saveCameraConfig(cfg);
    modals.setState({ cameraConfig: currentCameraConfig });
    showToast('Relación Cámara ↔ Galeria JoubiPick guardada');
  },
  onLinkDirectory: async () => {
    if (!currentConsent?.accepted) {
      modals.open('auth');
      return;
    }
    const res = await linkDeviceDirectory();
    if (!res.supported) {
      showToast(res.reason || 'Selector de carpeta fija requiere HTTPS o APK nativo');
      return;
    }
    if (res.handle) {
      currentLinkedDirStatus = await getLinkedDirectoryStatus();
      modals.setState({ linkedDirStatus: currentLinkedDirStatus });
      const existingSigs = new Set(baseCatalog.map((it) => it.sourceSignature).filter(Boolean));
      const scan = await readNewFilesFromLinkedDirectory(existingSigs, { interactive: true });
      if (scan.files.length > 0) {
        await ingestDeviceFiles(scan.files, { fromCamera: false });
      } else {
        showToast(`Carpeta "${res.name}" vinculada y sincronizada`);
      }
    }
  },
  onSyncLinkedDirectory: async () => {
    const existingSigs = new Set(baseCatalog.map((it) => it.sourceSignature).filter(Boolean));
    if (isNativeAndroidApp()) {
      const nativeScan = await readNewFilesFromNativeVaultFolder(existingSigs);
      if (nativeScan.supported) {
        if (nativeScan.files.length > 0) {
          await ingestDeviceFiles(nativeScan.files, { fromCamera: false });
        } else {
          showToast(`${VAULT_FOLDER_NAME} al día (sin imágenes nuevas)`);
        }
        return;
      }
    }
    const scan = await readNewFilesFromLinkedDirectory(existingSigs, { interactive: true });
    currentLinkedDirStatus = await getLinkedDirectoryStatus();
    modals.setState({ linkedDirStatus: currentLinkedDirStatus });
    if (scan.files.length > 0) {
      await ingestDeviceFiles(scan.files, { fromCamera: false });
    } else {
      showToast(`Carpeta "${scan.name || VAULT_FOLDER_NAME}" al día (sin imágenes nuevas)`);
    }
  },
  onApproveConsent: async (consentPayload) => {
    currentConsent = await saveConsent(consentPayload);
    currentVaultInfo = await ensureVaultFolder();
    if (consentPayload.aiVision) {
      const prevCfg = getAiVisionConfig();
      const apiKey = String(consentPayload.aiVision.apiKey || prevCfg.apiKey || '').trim();
      const enabled = Boolean(consentPayload.aiVision.enabled && apiKey.length >= 10);
      const nextAi = saveAiVisionConfig({
        enabled,
        approvedOnce: enabled ? true : prevCfg.approvedOnce,
        apiKey
      });
      modals.setState({ aiConfig: nextAi });
    }
    let geoMsg = '';
    if (consentPayload.locationGeo) {
      const geoRes = await requestDeviceLocationAuthorization();
      currentGeoStatus = await getGeolocationStatus();
      if (geoRes.status === 'granted') {
        geoMsg = ' · GPS relativo activo';
        reevaluateLegacyItems();
  enqueuePendingAiGallery();
      } else if (geoRes.status === 'insecure_http') {
        geoMsg = ' · GPS navegador requiere HTTPS/APK (usando EXIF / mapa / zona)';
      }
    }
    modals.setState({ consent: currentConsent, vaultInfo: currentVaultInfo, geoStatus: currentGeoStatus });
    const queuedAi = enqueuePendingAiGallery();
    syncGlobalUfiIndex({ silent: true, trigger: 'consent' }).catch(() => {});
    const aiMsg = queuedAi > 0 ? ` · Cola Visión IA: ${queuedAi} UF` : '';
    showToast(`Autorizaciones aprobadas · Carpeta ${VAULT_FOLDER_NAME} activa${geoMsg}${aiMsg}`);
  },
  onExportVaultBackup: async () => {
    const count = await exportVaultBackup();
    showToast(`Respaldo ${VAULT_FOLDER_NAME} exportado (${count} UF offline)`);
  },
  onSaveGoogleDriveConfig: (cfg) => {
    const saved = saveDriveConfig(cfg);
    pushDriveStateToUi();
    showToast('Configuración Google Drive (/JoubiPick/) guardada');
    return saved;
  },
  onConnectGoogleDrive: async () => {
    const cfg = getDriveConfig();
    if (!cfg.clientId) {
      showToast('Ingresa tu Google Cloud OAuth Client ID en "Configurar OAuth gratuito ($0)"');
      return { ok: false };
    }
    setDriveBusyState(true, 'Conectando con Google Drive…');
    pushDriveStateToUi();
    try {
      const authRes = await requestDriveAccessToken({ clientId: cfg.clientId, prompt: 'consent' });
      if (!authRes.ok || !authRes.accessToken) {
        showToast(authRes.error || 'No se pudo conectar Google Drive');
        return { ok: false };
      }
      const struct = await ensureDriveJoubiPickStructure({
        accessToken: authRes.accessToken,
        config: getDriveConfig()
      });
      saveDriveConfig({
        rootFolderId: struct.rootFolderId,
        originalsFolderId: struct.originalsFolderId,
        lastError: ''
      });
      setDriveBusyState(false);
      await syncCloudDriveNow({ silent: false, includeUfiBridge: true });
      return { ok: true };
    } catch (err) {
      const msg = err?.message || 'Error conectando /JoubiPick/ en Google Drive';
      saveDriveConfig({ lastError: msg });
      setDriveBusyState(false);
      pushDriveStateToUi();
      showToast(msg);
      return { ok: false };
    }
  },
  onDisconnectGoogleDrive: () => {
    disconnectDriveSession();
    pushDriveStateToUi();
    showToast('Sesión de Google Drive desconectada');
  },
  onSyncGoogleDriveNow: async () => {
    await syncCloudDriveNow({ silent: false, includeUfiBridge: true });
  },
  onRestoreFromGoogleDrive: async () => {
    await restoreFromGoogleDrive();
  },
  onSaveLocalContinuityConfig: (cfg) => {
    const saved = saveLocalContinuityConfig(cfg);
    pushLocalContinuityStateToUi();
    showToast('Configuración de carpeta de continuidad guardada');
    return saved;
  },
  onLinkLocalContinuityFolder: async () => {
    await linkLocalContinuityFolder();
  },
  onUnlinkLocalContinuityFolder: async () => {
    await unlinkLocalContinuityFolder();
  },
  onSyncLocalContinuityNow: async () => {
    await syncLocalContinuityNow({ silent: false, interactive: true, includeUfiBridge: true });
  },
  onRestoreLocalContinuity: async (file = null) => {
    await restoreFromLocalContinuity({ file });
  },
  onSyncUfiNode: async ({ nodeUrl, autoPublish } = {}) => {
    saveUfiNodeConfig({ nodeUrl, autoPublish });
    await syncGlobalUfiIndex({ silent: false, trigger: 'manual', force: true });
  },
  onNavigateCardItem: (nextItem) => {
    if (!nextItem?.id) return;
    lastSelectedMosaicItem = nextItem;
    const t = findTileNearCenter(nextItem.id);
    if (t) canvas.focusOn(t);
  },
  onBillboardConfigChange: async (createdEntry = null, meta = null) => {
    touchAccountActivity('billboard_update');
    if (meta?.type === 'billboard_status' && meta?.id && meta?.status) {
      const cfg = getUfiNodeConfig();
      const targetId = String(meta.id);
      const nextStatus = String(meta.status).toLowerCase();
      if (cfg?.nodeUrl) {
        const res = await updateSignedBillboardStatusInUfi({ id: targetId, status: nextStatus }, cfg.nodeUrl);
        if (res?.success && res.billboard) {
          globalUfiBillboards = nextStatus === 'retired'
            ? globalUfiBillboards.filter((b) => b?.id !== targetId)
            : [res.billboard, ...globalUfiBillboards.filter((b) => b?.id !== targetId)];
          modals.setState({ globalUfiBillboards });
        } else if (nextStatus === 'retired') {
          globalUfiBillboards = globalUfiBillboards.filter((b) => b?.id !== targetId);
          modals.setState({ globalUfiBillboards });
        }
      } else if (nextStatus === 'retired') {
        globalUfiBillboards = globalUfiBillboards.filter((b) => b?.id !== targetId);
        modals.setState({ globalUfiBillboards });
      }
      try {
        const raw = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
        if (Array.isArray(raw)) {
          const nextLocal = nextStatus === 'retired'
            ? raw.filter((it) => it?.id !== targetId)
            : raw.map((it) => (it?.id === targetId ? { ...it, status: nextStatus, paused: nextStatus !== 'active', updatedAt: new Date().toISOString() } : it));
          localStorage.setItem(EVENTS_CONFIG_KEY, JSON.stringify(nextLocal));
        }
      } catch {}
      syncBillboardSlides();
      syncAtlasFabVisibility();
      return;
    }

    syncBillboardSlides();
    syncAtlasFabVisibility();
    if (!createdEntry) return;

    if (BILLBOARD_PAID_KINDS.has(String(createdEntry.kind || ''))) {
      const cfg = getUfiNodeConfig();
      if (cfg?.nodeUrl && String(modals.userProfile || '').toUpperCase() === 'PP') {
        const pub = await publishSignedBillboardToUfi({
          id: createdEntry.id,
          kind: createdEntry.kind,
          title: createdEntry.title,
          reward: createdEntry.reward || '',
          region: createdEntry.region || 'Global',
          keywords: createdEntry.keywords || '',
          rules: createdEntry.rules || '',
          sponsorName: createdEntry.sponsorName || 'Operador PP',
          linkUrl: createdEntry.linkUrl || '',
          coverImageUrl: createdEntry.coverImageUrl || createdEntry.imageUrl || '',
          coverSourceIdu: createdEntry.coverSourceIdu || null,
          durationDays: Number(createdEntry.durationDays) || 15,
          status: createdEntry.status || 'active',
          organizerRole: modals.userProfile
        }, cfg.nodeUrl);
        if (pub?.success && pub.billboard) {
          globalUfiBillboards = [pub.billboard, ...globalUfiBillboards.filter((b) => b?.id !== pub.billboard.id)];
          modals.setState({ globalUfiBillboards });
          try {
            const raw = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
            if (Array.isArray(raw)) {
              const nextLocal = raw.map((it) => (it?.id === pub.billboard.id ? { ...it, ...pub.billboard, isGlobalUfi: true } : it));
              localStorage.setItem(EVENTS_CONFIG_KEY, JSON.stringify(nextLocal));
            }
          } catch {}
          syncBillboardSlides();
          showToast(`Valla global publicada en la red UFI (${pub.billboard.durationDays} días)`);
        } else if (pub?.error) {
          showToast(`Guardada localmente · sync global pendiente (${pub.error})`);
        }
      }
      return;
    }

    ensureContestPublishedToUfi(createdEntry).catch(() => {});
  },
  onSyncNotifFab: () => syncAtlasFabVisibility(),
  onOpenIntroPresentation: () => introPlayer.open(0, 'intro'),
  onOpenEconomyPresentation: () => introPlayer.open(0, 'economy'),
  onOpenPonderPresentation: () => introPlayer.open(0, 'ponder'),
  onOpenEconomyEqualizer: () => economyEqualizer.open(),
  onDownloadIntroSlidesPng: async () => {
    showToast('Generando 6 diapositivas PNG 1080×1920 (9:16)…');
    await downloadAllIntroSlidesPng();
    showToast('6 diapositivas PNG iniciales descargadas');
  },
  onDownloadEconomySlidesPng: async () => {
    showToast('Generando 7 diapositivas PNG del Núcleo Económico (1080×1920)…');
    await downloadAllEconomySlidesPng();
    showToast('7 diapositivas PNG del Núcleo Económico descargadas');
  },
  onDownloadPonderSlidesPng: async () => {
    showToast('Generando 7 diapositivas PNG de Ponderaciones 6D (1080×1920)…');
    await downloadAllPonderSlidesPng();
    showToast('7 diapositivas PNG de Ponderaciones 6D descargadas');
  },
  onImportVaultBackup: async (file) => {
    try {
      const res = await importVaultBackup(file);
      const vaultItems = await getAllVaultItems();
      const nonSeed = baseCatalog.filter((it) => !it.isUserUpload && !SEED_DATA.some((s) => s.id === it.id));
      const mergedUser = vaultItems.map((raw) => {
        const alignedRaw = realignStoredUserItem({ ...raw, isUserUpload: true });
        const idu = new IDU(alignedRaw);
        idu.isUserUpload = true;
        idu.sourceSignature = raw.sourceSignature;
        return idu;
      });
      const existingIds = new Set(mergedUser.map((x) => x.id));
      baseCatalog = [
        ...mergedUser,
        ...nonSeed.filter((x) => !existingIds.has(x.id))
      ];
      if (baseCatalog.length === 0) baseCatalog = SEED_DATA.map((raw) => new IDU(raw));
      tiledDeskItems = buildDeskGrid(baseCatalog);
      canvas.setCameraImmediate({ x: 0, y: 0, zoom: 1.0 });
      refreshCanvas();
      saveSessionNow();
      modals.setState({ catalog: baseCatalog });
      modals.render();
      enqueuePendingAiGallery();
      showToast(`Respaldo fusionado: +${res.addedCount} nuevas · ${res.updatedCount} actualizadas (${res.totalAfter} UF)`);
    } catch (err) {
      showToast(`No se pudo importar el respaldo: ${err?.message || 'archivo inválido'}`);
    }
  },
  onPurgePlaceholderItems: async () => {
    const badIds = baseCatalog
      .filter((it) => Boolean(it.isUserUpload) && isSvgPlaceholderThumbnail(it))
      .map((it) => it.id);
    if (badIds.length === 0) {
      showToast('No hay archivos sin imagen real pendientes de limpiar');
      return 0;
    }
    const idSet = new Set(badIds);
    await deleteVaultItemsByIds(badIds);
    baseCatalog = baseCatalog.filter((it) => !idSet.has(it.id));
    if (baseCatalog.length === 0) {
      baseCatalog = SEED_DATA.map((raw) => new IDU(raw));
    }
    tiledDeskItems = buildDeskGrid(baseCatalog);
    refreshCanvas();
    saveSessionNow();
    showToast(`Se limpiaron ${badIds.length} archivo(s) sin imagen real (.HEIC / ilegibles)`);
    return badIds.length;
  },
  onDeleteOwnPhoto: async (item) => {
    const elig = evaluatePhotoRemovalEligibility(item, { activeCollections: loadCommercialCollections() });
    if (!elig.allowed) {
      showToast(elig.message);
      return { ok: false, error: elig.reason };
    }
    const res = await removeOwnPhotosLocallyAndFromUfi([item]);
    if (res.withdrawnError) {
      showToast('Eliminada de tu galería local (retiro UFI pendiente por red)');
    } else if (res.withdrawnCount > 0) {
      showToast('Foto eliminada de tu galería y retirada del Índice Global UFI');
    } else {
      showToast('Foto eliminada de JoubiPick (tu original HD sigue en tu dispositivo)');
    }
    return { ok: true, ...res };
  },
  onCleanBlockedPhotos: async () => {
    const blockMinorsInUfi = Boolean(getPolicyParam('blockMinorsInUfi'));
    const info = collectRemovableBlockedItems(baseCatalog, {
      activeCollections: loadCommercialCollections(),
      blockMinorsInUfi
    });
    if (info.removable.length === 0) {
      showToast('No hay fotos bloqueadas pendientes de desincorporar');
      return { ok: true, removedCount: 0, skippedProtectedCount: info.skippedProtectedCount };
    }
    const res = await removeOwnPhotosLocallyAndFromUfi(info.removable);
    const suffix = info.skippedProtectedCount > 0
      ? ` · ${info.skippedProtectedCount} protegida(s) por venta/colección`
      : '';
    showToast(`Se desincorporaron ${info.removable.length} foto(s) bloqueada(s)${suffix}`);
    return { ok: true, removedCount: info.removable.length, skippedProtectedCount: info.skippedProtectedCount, ...res };
  },
  onClearUserBatch: async () => {
    vaultClearEpoch++;
    clearTimeout(aiRefreshTimer);
    aiRefreshTimer = null;
    clearTimeout(localContinuityDebounceTimer);
    localContinuityDebounceTimer = null;
    clearTimeout(cloudSyncDebounceTimer);
    cloudSyncDebounceTimer = null;
    aiQueue.clear();
    await clearVaultItems();
    await clearLinkedDirectory();
    savedCpIds.clear();
    persistSavedCpIds(savedCpIds);
    currentLinkedDirStatus = { linked: false, name: null, permission: 'none', handle: null };
    if (serverConnected) await api.clearUserGallery();
    baseCatalog = baseCatalog.filter((it) => !it.isUserUpload);
    if (baseCatalog.length === 0) {
      baseCatalog = SEED_DATA.map((raw) => new IDU(raw));
    }
    textQuery = '';
    selectedTerms = [];
    selectedGeo = '';
    selectedLocation = null;
    dateFilter = { ...DEFAULT_DATE_FILTER };
    onlyMyGallery = false;
    onlyCollectionsMode = false;
    sharedCpSpec = null;
    focusedCollectionId = null;
    lastMatchedPool = null;
    reconcileCollectionsAndGuides({ clearAllNonGuide: true });
    tiledDeskItems = buildDeskGrid(baseCatalog);
    canvas.setCameraImmediate({ x: 0, y: 0, zoom: 1.0 });
    modals.setState({ linkedDirStatus: currentLinkedDirStatus, selectedTerms: new Set(), textQuery: '', selectedGeo: '' });
    refreshCanvas();
    saveSessionNow();
    showToast('Lote limpiado · carpeta origen desvinculada (puedes subir fotos nuevas o restaurar)');
  },
  onToggleSavedCp: (iduId) => {
    if (savedCpIds.has(iduId)) {
      savedCpIds.delete(iduId);
      showToast('Retirada de tu GP / CP');
    } else {
      savedCpIds.add(iduId);
      showToast('UF guardada en tu GP / CP local');
    }
    persistSavedCpIds(savedCpIds);
    modals.setState({ gpCount: savedCpIds.size });
  },
  isSavedInCp: (iduId) => savedCpIds.has(iduId),
  onShareIdu: async (item) => {
    if (!item?.id) return;
    const label = buildCleanShareLabel(item);
    const buildUrl = () => makeShareUrlForPayload({ iduId: item.id });
    const shareUrl = buildUrl();
    if (item.isUserUpload && !item.sourceMetadata?.publishedToUfiAt) {
      const cfg = getUfiNodeConfig();
      if (cfg?.nodeUrl) {
        const elig = evaluateUfiPublicationEligibility(item, {
          blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi')),
          shieldRadiusKm: Number(getPolicyParam('peopleLocalShieldRadiusKm') ?? 50),
          userDiffusionScope: getUserDiffusionScope()
        });
        if (elig.eligible) {
          getOrCreateLocalNodeIdentity()
            .then(async (ni) => {
              const portable = buildPortableFicha(item, { nodeId: ni.nodeId });
              const signed = await signPortableFicha(portable, ni);
              const res = await publishSignedFichaToUfi(signed, cfg.nodeUrl);
              if (res?.success) {
                item.sourceMetadata = {
                  ...(item.sourceMetadata || {}),
                  publishedToUfiAt: new Date().toISOString(),
                  publishedUfiMetaVersion: PORTABLE_FICHA_METADATA_VERSION
                };
                await saveVaultItem(item);
              }
            })
            .catch(() => {});
        }
      }
    }
    modals.openShareModal({
      kind: 'idu',
      iduId: item.id,
      title: `Compartir UF · ${label}`,
      subtitle: `IDU: ${item.id} · Enlace corto directo al mosaico y ficha 6D`,
      text: `Mira ${label} en JoubiPick:`,
      shareUrl,
      buildShareUrl: buildUrl,
      returnToItem: item
    });
  },
  onShareCp: () => {
    if (savedCpIds.size === 0) {
      showToast('Guarda al menos 1 UF en tu GP / CP para compartirla');
      return;
    }
    const list = Array.from(savedCpIds).join(',');
    const shareUrl = makeShareUrlForPayload({ cpList: list });
    modals.openShareModal({
      kind: 'cp',
      cpList: list,
      title: 'Compartir mi Colección Personal (CP)',
      subtitle: `${savedCpIds.size} UF seleccionadas en tu GP / CP`,
      text: `Explora mi colección fotográfica (${savedCpIds.size} UF) en JoubiPick:`,
      shareUrl,
      buildShareUrl: () => makeShareUrlForPayload({ cpList: list }),
      returnToItem: null
    });
  },
  onShareContest: (slide) => {
    if (!slide) return;
    const evId = slide.id || `ev_${Date.now().toString(36)}`;
    const isGlobal = Boolean(
      slide.isGlobalUfi ||
      slide.publishedToUfiAt ||
      slide.isExample ||
      String(evId).startsWith('evt-') ||
      globalUfiEvents.some((ev) => ev?.id === evId)
    );
    ensureContestPublishedToUfi({ ...slide, id: evId }).catch(() => {});
    const buildUrl = () => makeShareUrlForPayload({ eventId: evId });
    const shareUrl = buildUrl();
    const kindLabel = slide.kind || 'Concurso';
    const extra = [slide.subtitle, slide.region].filter(Boolean).join(' · ');
    const role = String(modals.userProfile || 'PI').toUpperCase();
    const subtitleMsg = (!isGlobal && role === 'PI')
      ? 'Enlace corto al concurso · En perfil PE/PP se publica globalmente en el UFI'
      : 'Enlace corto directo a las bases, catálogo y participación';
    modals.openShareModal({
      kind: 'event',
      storyKind: kindLabel,
      storyTitle: slide.title || 'Convocatoria JoubiPick',
      storySubtitle: extra || 'Participa y consulta la evaluación 6D en JoubiPick',
      title: `Compartir ${kindLabel} · ${slide.title || 'JoubiPick'}`,
      subtitle: subtitleMsg,
      text: `Participa en ${kindLabel} "${slide.title || 'JoubiPick'}" en JoubiPick${extra ? ` (${extra})` : ''} · Ver bases y catálogo:`,
      shareUrl,
      buildShareUrl: buildUrl
    });
  },
  onParticipateContest: (slide, { mode = 'upload' } = {}) => {
    if (!slide?.id) return;
    const normalized = normalizeContestSlideForModal(slide);
    pendingEventParticipation = {
      ...normalized,
      tags: Array.isArray(normalized.keywords) ? normalized.keywords : []
    };
    syncAtlasFabVisibility();
    showToast(`Selecciona o toma una foto para participar en "${normalized.title}"`);
    if (mode === 'camera') {
      playUiSound('shutter');
      cameraPickerEl?.click();
    } else {
      filePickerEl?.click();
    }
  },
  onNominateOwnUfToContest: async (slide, itemId) => {
    if (!slide?.id || !itemId) return { ok: false };
    const target = baseCatalog.find((it) => it?.id === itemId && it.isUserUpload);
    if (!target) {
      showToast('No se encontró la foto propia seleccionada');
      return { ok: false };
    }
    target.sourceMetadata = {
      ...(target.sourceMetadata || {}),
      eventId: slide.id
    };
    if (!target.nodeId && cachedLocalNodeId) {
      target.nodeId = cachedLocalNodeId;
    }
    await saveVaultItem(target);
    const ufiCfg = getUfiNodeConfig();
    if (ufiCfg?.nodeUrl) {
      const elig = evaluateUfiPublicationEligibility(target, {
        blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi')),
        shieldRadiusKm: Number(getPolicyParam('peopleLocalShieldRadiusKm') ?? 50),
        userDiffusionScope: getUserDiffusionScope()
      });
      if (elig.eligible) {
        try {
          const ni = await getOrCreateLocalNodeIdentity();
          if (ni?.nodeId) {
            cachedLocalNodeId = ni.nodeId;
            target.nodeId = ni.nodeId;
            const portable = buildPortableFicha(target, { nodeId: ni.nodeId });
            const signed = await signPortableFicha(portable, ni);
            const res = await publishSignedFichaToUfi(signed, ufiCfg.nodeUrl);
            if (res?.success) {
              target.sourceMetadata = {
                ...target.sourceMetadata,
                publishedToUfiAt: new Date().toISOString(),
                publishedUfiMetaVersion: PORTABLE_FICHA_METADATA_VERSION
              };
              await saveVaultItem(target);
            }
          }
        } catch {}
      }
    }
    modals.setState({ allItems: baseCatalog, catalog: baseCatalog });
    refreshCanvas();
    showToast(`Foto postulada a "${slide.title}"`);
    return { ok: true, item: target };
  },
  onContestClosed: (updatedContest) => {
    if (!updatedContest?.id) return;
    globalUfiEvents = [updatedContest, ...globalUfiEvents.filter((ev) => ev?.id !== updatedContest.id)];
    syncBillboardSlides();
    syncAtlasFabVisibility();
    ensureContestPublishedToUfi(updatedContest, { forceUpdate: true }).catch(() => {});
  },
  onFocusContestInMosaic: (contest) => {
    if (!contest) return;
    focusedCollectionId = null;
    onlyMyGallery = false;
    onlyCollectionsMode = false;
    textQuery = '';
    selectedTerms = [];
    selectedGeo = '';
    selectedLocation = null;
    focusedContestFilter = normalizeContestSlideForModal(contest);
    modals.setState({ selectedTerms: new Set(), textQuery: '', selectedGeo: '' });
    const res = getFilterResult();
    refreshCanvas();
    syncAtlasFabVisibility();
    if (res.matchedCount > 0) {
      canvas.focusOn({ x: 0, y: 0 }, { zoom: 1.35 });
    }
    if (res.matchedCount === 0) {
      showToast(`Aún no hay fotos en "${focusedContestFilter.title}"`);
    } else {
      showToast(`${res.matchedCount} UF en "${focusedContestFilter.title}"`);
    }
  },
  onShareApp: () => openShareAppModal(),
  onApplyAppUpdate: () => applyAppUpdateAction(),
  onCheckAppUpdate: () => checkForAppUpdate({ trigger: 'manual', silent: false }),
  onShareIntroSlides: () => openShareIntroSlidesModal(),
  onShareEconomySlides: () => openShareEconomySlidesModal(),
  onSharePonderSlides: () => openSharePonderSlidesModal(),
  onShareEqualizer: () => openShareEqualizerModal(),
  onProfileChange: () => {
    touchAccountActivity('profile_change');
    syncAccountLifecycleToUi();
    saveSessionNow();
    syncAtlasFabVisibility();
  },
  onDowngradeToPI: () => {
    const prev = modals.userProfile;
    const balanceJpk = Number(modals.state?.commercialState?.balanceJpk ?? modals.commercialState?.balanceJpk ?? 0);
    const res = downgradeProfileToPI({ currentProfile: prev, balanceJpk });
    modals.userProfile = 'PI';
    modals.syncBarStates();
    syncBillboardSlides();
    refreshCanvas();
    syncAccountLifecycleToUi();
    syncAtlasFabVisibility();
    saveSessionNow();
    showToast(
      `Regreso a PI completado · ${res.releasedCollectionsCount} colecciones liberadas · ${res.pausedCampaignsCount} campañas pausadas · Saldo ${res.preservedBalanceJpk.toFixed(2)} JPK intacto`
    );
    return res;
  },
  onReactivateAccount: () => {
    recordUserActivity('manual_reactivation');
    syncAccountLifecycleToUi();
    showToast('Cuenta reactivada · Estado: Activo');
  },
  onStartCollectionBuilder: () => {
    focusedCollectionId = null;
    onlyMyGallery = false;
    onlyCollectionsMode = false;
    collectionBuilderActive = true;
    collectionSelectedIds = [];
    refreshCanvas();
    canvas.targetCamera = { x: 0, y: 0, zoom: canvas.camera.zoom };
    syncCollectionBuilderUi();
    showToast('Modo CP/CC: solo UF vírgenes al centro (ya vendidas expulsadas y bloqueadas)');
  },
  onFocusCollectionInMosaic: (colId) => {
    if (!colId) return;
    collectionBuilderActive = false;
    collectionSelectedIds = [];
    onlyMyGallery = false;
    onlyCollectionsMode = false;
    focusedCollectionId = colId;
    modals.close();
    canvas.targetCamera = { x: 0, y: 0, zoom: 1.0 };
    refreshCanvas();
    syncCollectionBuilderUi();
    showToast('Mostrando UF de la colección en el mosaico · Toca cualquiera para abrir su Ficha 6D');
  },
  onExitCollectionBuilder: () => {
    collectionBuilderActive = false;
    collectionSelectedIds = [];
    pendingSuggestedCollectionTitle = '';
    refreshCanvas();
    syncCollectionBuilderUi();
  },
  onCollectionsUpdated: (updatedCol = null) => {
    touchAccountActivity('collections_update');
    collectionBuilderActive = false;
    collectionSelectedIds = [];
    pendingSuggestedCollectionTitle = '';
    syncBillboardSlides();
    refreshCanvas();
    syncCollectionBuilderUi();
    if (mapExplorer.isOpen()) {
      const liveAtlas = buildLiveAtlasData();
      mapExplorer.refreshAtlasData({
        allItems: baseCatalog,
        globalAtlasPoints: globalUfiAtlasPoints,
        localNodeId: cachedLocalNodeId || '',
        atlasCollections: liveAtlas.collections,
        atlasEvents: liveAtlas.events
      });
    }
    if (updatedCol && updatedCol.id && !updatedCol.isSeedGuide) {
      const cfg = getUfiNodeConfig();
      if (cfg.nodeUrl) {
        (async () => {
          let nodeId = cachedLocalNodeId;
          if (!nodeId) {
            try {
              const ni = await getOrCreateLocalNodeIdentity();
              if (ni?.nodeId) {
                nodeId = ni.nodeId;
                cachedLocalNodeId = nodeId;
                modals.setState({ localNodeId: nodeId });
              }
            } catch {}
          }
          const payload = {
            ...updatedCol,
            sponsorNodeId: updatedCol.sponsorNodeId || nodeId || ''
          };
          const res = await publishUfiCollection(payload, cfg.nodeUrl);
          if (res.success) {
            const cur = loadCommercialCollections();
            const patched = cur.map((c) => (
              c?.id === updatedCol.id
                ? {
                    ...c,
                    sponsorNodeId: c.sponsorNodeId || payload.sponsorNodeId,
                    publishedToUfiAt: new Date().toISOString()
                  }
                : c
            ));
            saveMergedCollections(patched);
          }
        })().catch(() => {});
      }
    }
  },
  onShowToast: showToast,
  onOpenAtlas: () => openAtlasMode(),
  onLaunchSuggestedCollection: (sug) => launchCollectionSuggestion(sug),
  onSelectLicense: async (item, licenseType) => {
    if (!serverConnected) {
      const priceUsd = Number(item?.licenses?.[licenseType]?.priceUsd ?? item?.licenses?.[licenseType]?.priceJpk ?? 0);
      if (!(priceUsd > 0)) {
        showToast('Precio de licencia no disponible para esta UF');
        return;
      }
      const authorNode = /^NODE-[a-f0-9]{14}$/i.test(item?.nodeId || '')
        ? `NODE-${item.nodeId.slice(5).toLowerCase()}`
        : '';
      const authorNetUsd = Math.max(0, Math.round((priceUsd - computeMarginalProtocolCommission(priceUsd)) * 10000) / 10000);
      const payouts = authorNode && authorNetUsd > 0
        ? [{ nodeId: authorNode, amountUsd: authorNetUsd }]
        : [];
      const res = await paymentService.spendBalance({
        amountUsd: priceUsd,
        purpose: 'license_purchase',
        referenceId: `${item.id}:${licenseType}`,
        title: `${item.title || item.id} (${licenseType})`,
        payouts
      });
      if (res?.success && res.receipt) {
        modals.close();
        showToast(
          `Licencia ${licenseType} confirmada · $${Number(res.receipt.chargedAmountUsd).toFixed(2)} PP (${res.receipt.receiptId.slice(0, 12)})`
        );
      } else if (res?.error === 'insufficient_pp_balance') {
        showToast(`Saldo PP insuficiente ($${Number(res.availableUsd || 0).toFixed(2)}). Recarga en Saldo y Pagos.`);
        modals.commercialTab = 'topup';
        modals.open('commercial');
      } else {
        showToast(res?.error || 'No se pudo liquidar la licencia');
      }
      return;
    }
    const quote = await api.quoteLicense(item.id, licenseType);
    if (!quote.success) {
      showToast(quote.error || 'No se pudo cotizar la licencia');
      return;
    }
    const payment = await api.confirmPayment(item.id, licenseType, 'USDT');
    if (payment.success && payment.receipt) {
      modals.close();
      showToast(
        `Licencia ${licenseType} confirmada · $${Number(payment.receipt.chargedAmountUsd).toFixed(2)} USDT (${payment.receipt.receiptId.slice(0, 12)})`
      );
    } else {
      showToast(payment.error || 'Error al confirmar la operación');
    }
  }
});

const mapExplorer = new MapExplorer(mapLayerEl, {
  onPreviewLocation: (loc) => {
    selectedLocation = loc;
    selectedGeo = loc?.label || '';
    const res = getFilterResult();
    mapExplorer.updateSummary({
      textQuery,
      selectedLocation,
      matchCount: res.matchedCount
    });
  },
  onApplyLocation: (loc) => {
    selectedLocation = loc;
    selectedGeo = loc?.label || '';
    const res = getFilterResult();
    refreshCanvas();
    saveSessionNow();
    syncAtlasFabVisibility();

    if (res.matchedCount > 0) {
      const first = [...res.items].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
      if (first) canvas.focusOn(first);
      if (res.broadenedLabel) {
        showToast(`Ampliado a ${res.broadenedLabel} (${res.matchedCount} UF)${textQuery ? ` + "${textQuery}"` : ''}`);
      } else {
        showToast(`${res.matchedCount} UF en ${selectedGeo}${textQuery ? ` + "${textQuery}"` : ''}`);
      }
    } else if (loc) {
      showToast(`Sin UF en ${loc.label}${textQuery ? ` para "${textQuery}"` : ''}; mostrando UFI cercano`);
    }
  },
  onSelectIdu: (item) => {
    modals.open('6d', null, item);
    syncAtlasFabVisibility();
  },
  onFocusCollection: (colId) => {
    if (!colId) return;
    collectionBuilderActive = false;
    collectionSelectedIds = [];
    onlyMyGallery = false;
    onlyCollectionsMode = false;
    focusedCollectionId = colId;
    modals.close();
    canvas.targetCamera = { x: 0, y: 0, zoom: 1.0 };
    refreshCanvas();
    syncCollectionBuilderUi();
    syncAtlasFabVisibility();
    showToast('Colección abierta en el mosaico · Toca cualquier UF para ver su Ficha 6D');
  },
  onOpenCollectionOrEvent: (tags, label) => {
    selectedTerms = (tags || []).map((t) => String(t).toLowerCase());
    selectedLocation = null;
    selectedGeo = '';
    textQuery = '';
    onlyMyGallery = false;
    onlyCollectionsMode = false;
    modals.setState({ selectedTerms: new Set(selectedTerms), textQuery: '', selectedGeo: '' });
    refreshCanvas();
    const first = [...getFilteredItems()].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
    if (first) canvas.focusOn(first);
    syncAtlasFabVisibility();
    showToast(`Explorando: ${label}`);
  },
  onParticipateEvent: (evt) => {
    pendingEventParticipation = evt;
    syncAtlasFabVisibility();
    showToast(`Selecciona una foto para participar en "${evt.title}"`);
    filePickerEl?.click();
  },
  onShareEvent: (evt) => {
    if (!evt) return;
    modals.onShareContest?.({
      id: evt.id || `evt_${Date.now().toString(36)}`,
      kind: evt.kind || 'Evento',
      title: evt.title || 'Evento UFI',
      subtitle: evt.macro?.ciudad ? `${evt.macro.ciudad} · Convocatoria UFI` : 'Convocatoria UFI',
      sponsorName: evt.organizer || 'Comunidad JoubiPick',
      region: evt.macro?.ciudad || evt.macro?.pais || 'Global',
      access: 'Abierta',
      rules: evt.description || '',
      keywords: evt.tags || []
    });
  },
  onCreateEvent: async (payload) => {
    const role = String(payload.organizerRole || modals.userProfile || 'PE').toUpperCase();
    if (role !== 'PE' && role !== 'PP') {
      showToast('Solo perfiles verificados PE o PP pueden instalar eventos en el Atlas');
      return null;
    }
    let nodeId = 'NODE-local';
    try {
      const ni = await getOrCreateLocalNodeIdentity();
      if (ni?.nodeId) nodeId = ni.nodeId;
    } catch {}
    const record = normalizeAtlasEventRecord({
      ...payload,
      organizerRole: role,
      nodeId,
      geoExact: null
    });

    // Persistir siempre localmente en EVENTS_CONFIG_KEY (Atlas + Valla + Notificaciones)
    try {
      const existing = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
      const list = Array.isArray(existing) ? existing.filter((e) => e?.id !== record.id) : [];
      list.unshift(record);
      localStorage.setItem(EVENTS_CONFIG_KEY, JSON.stringify(list));
    } catch {}

    touchAccountActivity('create_atlas_event');
    syncBillboardSlides();
    syncAtlasFabVisibility();

    const ufiCfg = getUfiNodeConfig();
    if (ufiCfg.nodeUrl) {
      const pub = await publishUfiEvent(record, ufiCfg.nodeUrl);
      if (pub.success && pub.event) {
        globalUfiEvents = [pub.event, ...globalUfiEvents.filter((e) => e?.id !== pub.event.id)];
        showToast(`Publicado en el Atlas y UFI global: ${pub.event.title}`);
        return pub.event;
      }
    }
    showToast(`Guardado localmente en el Atlas: ${record.title}`);
    return record;
  },
  onClose: () => {
    atlasReturnState = null;
    refreshCanvas();
    syncAtlasFabVisibility();
  },
  onClearText: () => {
    textQuery = '';
    refreshCanvas();
    saveSessionNow();
    mapExplorer.updateSummary({ textQuery: '', matchCount: getFilterResult().matchedCount });
  },
  onClearLocation: () => {
    selectedLocation = null;
    selectedGeo = '';
    refreshCanvas();
    saveSessionNow();
    mapExplorer.updateSummary({ selectedLocation: null, matchCount: getFilterResult().matchedCount });
  },
  onShowToast: showToast
});

uiComponentsReady = true;
loadPlatformPolicy()
  .then(() => {
    if (modals.activeOverlay === 'ownerGovernance') modals.render();
  })
  .catch(() => {});
if (lastSession?.userProfile && ['PI', 'PE', 'PP'].includes(lastSession.userProfile)) {
  modals.userProfile = lastSession.userProfile;
  modals.syncBarStates();
}
if (selectedTerms.length > 0) {
  modals.setState({ selectedTerms: new Set(selectedTerms) });
}

function openShareIntroSlidesModal() {
  const buildUrl = () => makeShareUrlForPayload({ intro: true });
  const shareUrl = buildUrl();
  modals.openShareModal({
    kind: 'intro',
    storyKind: 'PRESENTACIÓN · 6 DIAPOSITIVAS',
    storyTitle: 'Conoce JoubiPick en 30 segundos',
    storySubtitle: 'Observatorio Fotográfico Global · Soberanía HD · Privacidad geoExact: null',
    title: 'Enviar presentación JoubiPick (6 diapositivas)',
    subtitle: 'Quien abra este enlace verá de inmediato la presentación animada de 6 diapositivas',
    text: 'Conoce JoubiPick en 30 segundos (6 diapositivas) · Observatorio Fotográfico Global descentralizado donde tu mirada vale y tus originales HD siempre son tuyos:',
    shareUrl,
    buildShareUrl: buildUrl
  });
}

function openShareEconomySlidesModal() {
  const buildUrl = () => makeShareUrlForPayload({ economy: true });
  const shareUrl = buildUrl();
  modals.openShareModal({
    kind: 'economy',
    storyKind: 'NÚCLEO ECONÓMICO · 7 DIAPOSITIVAS',
    storyTitle: '¿Cómo se calcula el valor de una foto en JoubiPick?',
    storySubtitle: '5 POND + OPOND · Calidad HD+/HD/STD/REG · Singularidad y Licencias (1 JPK = 1 USDT)',
    title: 'Compartir Núcleo Económico JoubiPick (7 diapositivas)',
    subtitle: 'Quien abra este enlace verá la explicación sencilla paso a paso del cálculo de valor UF',
    text: 'Descubre en 7 diapositivas sencillas cómo JoubiPick calcula el valor de cada fotografía (6D, calidad, singularidad y licencias):',
    shareUrl,
    buildShareUrl: buildUrl
  });
}

function openSharePonderSlidesModal() {
  const buildUrl = () => makeShareUrlForPayload({ ponder: true });
  const shareUrl = buildUrl();
  modals.openShareModal({
    kind: 'ponder',
    storyKind: 'PONDERACIONES 6D · 7 DIAPOSITIVAS',
    storyTitle: '¿Cómo funcionan las 5 POND + OPOND en JoubiPick?',
    storySubtitle: 'Social, Técnica, Artística, Comercial, Cultural y escudo ético OPOND explicados fácil',
    title: 'Compartir Ponderaciones Dimensionales 6D (7 diapositivas)',
    subtitle: 'Quien abra este enlace verá en 7 diapositivas cómo se calculan y usan las ponderaciones en el UFI',
    text: 'Descubre en 7 diapositivas sencillas cómo se calculan y funcionan las Ponderaciones Dimensionales (5 POND + OPOND) en JoubiPick:',
    shareUrl,
    buildShareUrl: buildUrl
  });
}

function openShareEqualizerModal() {
  const buildUrl = () => makeShareUrlForPayload({ equalizer: true });
  const shareUrl = buildUrl();
  modals.openShareModal({
    kind: 'equalizer',
    storyKind: 'SIMULADOR INTERACTIVO · VALOR UF',
    storyTitle: 'Ecualizador de Valor Fotográfico JoubiPick',
    storySubtitle: 'Mezcla 6D, Megapíxeles y Singularidad (Kc, N, U) en vivo para ver el valor en JPK / USDT',
    title: 'Compartir Ecualizador Interactivo de Valor UF',
    subtitle: 'Quien abra este enlace podrá mover los faders y simular el valor de una UF en vivo',
    text: 'Prueba el Ecualizador interactivo de Valor UF de JoubiPick y experimenta cómo la calidad 6D y la singularidad determinan el valor en JPK/USDT:',
    shareUrl,
    buildShareUrl: buildUrl
  });
}

function openShareAppModal() {
  const buildUrl = () => (cachedLocalNodeId ? buildReferralShareUrl(cachedLocalNodeId) : makeShareUrlForPayload({}));
  const shareUrl = buildUrl();
  modals.openShareModal({
    kind: 'app',
    storyKind: 'JOUBIPICK · UFI',
    storyTitle: 'Observatorio Fotográfico Global',
    storySubtitle: 'Etapa pionera: valor único desde el primer día · originales HD siempre tuyos · ubicación exacta privada',
    title: 'Compartir JoubiPick (App)',
    subtitle: 'Invita por WhatsApp, Telegram, Instagram, Facebook, X o tarjeta 9:16',
    text: 'Únete a JoubiPick en esta etapa pionera: tus fotografías originales conservan su valor único desde el primer día, siempre son tuyas y tu ubicación exacta queda privada:',
    shareUrl,
    buildShareUrl: buildUrl
  });
}

function syncCameraFabPosition() {
  if (!atlasFabEl) return;
  const left = atlasFabEl.offsetLeft || 12;
  const top = atlasFabEl.offsetTop || 12;
  if (cameraFabEl) {
    cameraFabEl.style.left = `${left}px`;
    cameraFabEl.style.top = `${top + 46}px`;
  }
  if (shareAppFabEl) {
    shareAppFabEl.style.left = `${left}px`;
    shareAppFabEl.style.top = `${top + 92}px`;
  }
}

function collapseFocalObsPill() {
  focalObsExpanded = false;
  if (focalObsPillEl) {
    focalObsPillEl.classList.remove('is-expanded');
    focalObsPillEl.setAttribute('aria-expanded', 'false');
    focalObsPillEl.scrollTop = 0;
  }
}

function scheduleFocalObsAutoHide() {
  clearTimeout(focalObsIdleTimer);
  focalObsIdleTimer = setTimeout(() => {
    focalObsIdleHidden = true;
    collapseFocalObsPill();
    syncFocalObsPillVisibility();
  }, FOCAL_OBS_IDLE_MS);
}

function syncFocalObsPillVisibility() {
  if (!focalObsPillEl || !uiComponentsReady) return;
  const visible = shouldShowFocalObsPill({
    text: currentFocalObsText,
    isIdleHidden: focalObsIdleHidden,
    splashDone: Boolean(splashEl?.classList.contains('is-done')),
    mapOpen: mapExplorer.isOpen(),
    modalOpen: modals.isOpen(),
    collectionBuilderActive,
    hasFocusedCollection: Boolean(focusedCollectionId)
  });
  focalObsPillEl.classList.toggle('is-hidden', !visible);
  if (!visible) {
    collapseFocalObsPill();
  } else if (!focalObsWasVisible) {
    scheduleFocalObsAutoHide();
  }
  focalObsWasVisible = visible;
}

function wakeFocalObsPill() {
  focalObsIdleHidden = false;
  syncFocalObsPillVisibility();
  if (currentFocalObsText && splashEl?.classList.contains('is-done')) {
    scheduleFocalObsAutoHide();
  }
}

function applyFocalObsText(nextText) {
  currentFocalObsText = nextText;
  if (focalObsTextEl) {
    focalObsTextEl.textContent = nextText;
  }
  collapseFocalObsPill();
  if (nextText) {
    focalObsIdleHidden = false;
    syncFocalObsPillVisibility();
    if (splashEl?.classList.contains('is-done')) {
      scheduleFocalObsAutoHide();
    }
  } else {
    clearTimeout(focalObsIdleTimer);
    syncFocalObsPillVisibility();
  }
}

function handleFocalItemChange(focalItem) {
  modals.setState({ focalItem: focalItem || canvas.getActiveFocalItem() || lastSelectedMosaicItem || null });
  const nextText = extractFocalAiObservation(focalItem);
  clearTimeout(focalObsDebounceTimer);
  if (!nextText) {
    applyFocalObsText('');
    return;
  }
  if (nextText === currentFocalObsText) {
    syncFocalObsPillVisibility();
    return;
  }
  if (!currentFocalObsText) {
    applyFocalObsText(nextText);
    return;
  }
  focalObsDebounceTimer = setTimeout(() => {
    applyFocalObsText(nextText);
  }, FOCAL_OBS_DEBOUNCE_MS);
}

let atlasReturnState = null;

function syncAtlasFabVisibility() {
  if (uiComponentsReady) modals.syncTopBackButton({ mapOpen: mapExplorer.isOpen() });
  if (!atlasFabEl || !uiComponentsReady) return;
  const baseBlocked = mapExplorer.isOpen() || !splashEl?.classList.contains('is-done') || collectionBuilderActive;
  const hideTopFabs = baseBlocked || Boolean(focusedCollectionId);
  atlasFabEl.classList.toggle('is-hidden', hideTopFabs);
  if (cameraFabEl) cameraFabEl.classList.toggle('is-hidden', hideTopFabs);
  if (shareAppFabEl) shareAppFabEl.classList.toggle('is-hidden', hideTopFabs);
  if (collectionsFabEl) {
    collectionsFabEl.classList.toggle('is-hidden', baseBlocked);
    if (collectionsFabBadgeEl) {
      const activeColsCount = loadCommercialCollections().filter((c) => c && c.status === 'active').length;
      if (activeColsCount > 0) {
        collectionsFabBadgeEl.textContent = activeColsCount > 9 ? '9+' : String(activeColsCount);
        collectionsFabBadgeEl.style.display = 'inline-block';
      } else {
        collectionsFabBadgeEl.style.display = 'none';
      }
    }
  }
  if (mosaicViewPillEl) {
    const dateActive = isDateFilterActive(dateFilter);
    const contestActive = Boolean(focusedContestFilter);
    const hasSearchFilter = Boolean(String(textQuery || '').trim() || selectedTerms.length > 0 || contestActive);
    const matchedNow = getFilterResult().matchedCount;
    const zeroSearchMatch = hasSearchFilter && matchedNow === 0;
    const showScopePill = (onlyMyGallery || onlyCollectionsMode || dateActive || contestActive || zeroSearchMatch) && !baseBlocked && !focusedCollectionId;
    mosaicViewPillEl.classList.toggle('is-hidden', !showScopePill);
    mosaicViewPillEl.classList.toggle('is-empty-search', zeroSearchMatch);
    mosaicViewPillEl.classList.toggle('is-contest', Boolean(contestActive) && !zeroSearchMatch);
    mosaicViewPillEl.classList.toggle('is-gp', Boolean(onlyMyGallery) && !zeroSearchMatch);
    mosaicViewPillEl.classList.toggle('is-collections', Boolean(onlyCollectionsMode) && !onlyMyGallery && !zeroSearchMatch);
    mosaicViewPillEl.classList.toggle('is-date', Boolean(dateActive) && !onlyMyGallery && !onlyCollectionsMode && !zeroSearchMatch);
    if (showScopePill && mvpLabelEl) {
      const shortContest = contestActive
        ? (String(focusedContestFilter.title || 'Convocatoria').length > 22
          ? `${String(focusedContestFilter.title || '').slice(0, 21)}…`
          : String(focusedContestFilter.title || 'Convocatoria'))
        : '';
      if (zeroSearchMatch) {
        if (contestActive) {
          mvpLabelEl.textContent = `Sin fotos aún en "${shortContest}"`;
        } else {
          const rawLabel = String(textQuery || selectedTerms.join(' + ')).trim();
          const shortLabel = rawLabel.length > 24 ? `${rawLabel.slice(0, 23)}…` : rawLabel;
          mvpLabelEl.textContent = `Sin coincidencias para "${shortLabel}"`;
        }
        if (mvpResetBtnEl) mvpResetBtnEl.textContent = 'Limpiar';
      } else {
        const parts = [];
        if (contestActive) parts.push(`"${shortContest}"`);
        if (onlyMyGallery) parts.push('Mi GP');
        else if (onlyCollectionsMode) parts.push('Solo CP/CC');
        if (dateActive) parts.push(formatDateFilterSummary(dateFilter));
        mvpLabelEl.textContent = `${parts.join(' · ')} · ${matchedNow} UF`;
        if (mvpResetBtnEl) mvpResetBtnEl.textContent = 'Ver UFI';
      }
    }
  }
  if (ponderFabStackEl) {
    const hasSearchInput = Boolean(String(textQuery || '').trim() || selectedTerms.length > 0);
    const modalBlocksPonder = modals.isOpen() && modals.activeOverlay !== 'pick';
    ponderFabStackEl.classList.toggle('is-hidden', baseBlocked || !hasSearchInput || modalBlocksPonder);
    ponderFabStackEl.querySelectorAll('[data-fab-dim]').forEach((btn) => {
      const dimKey = btn.dataset.fabDim;
      const isOn = activePonderDimensions.has(dimKey);
      btn.classList.toggle('is-off', !isOn);
      btn.setAttribute('aria-pressed', String(isOn));
    });
  }
  let showNotifFab = false;
  if (notifFabEl) {
    const userUploadCount = baseCatalog.filter(
    (it) => Boolean(it.isUserUpload) && Boolean(it.thumbnailUrl || it.mediaUrl) && !isSvgPlaceholderThumbnail(it)
  ).length;
    const feed = buildNotificationsAndNewsFeed({
      profile: modals.userProfile,
      allItems: baseCatalog,
      userUploadCount,
      ufiGlobalStats,
      defaultAtlasEvents: [...globalUfiEvents, ...atlasEvents]
    });
    showNotifFab = !hideTopFabs && feed.totalUnread > 0;
    notifFabEl.classList.toggle('is-hidden', !showNotifFab);
    if (notifFabBadgeEl) {
      if (feed.totalUnread > 0) {
        notifFabBadgeEl.textContent = feed.totalUnread > 9 ? '9+' : String(feed.totalUnread);
        notifFabBadgeEl.style.display = 'inline-block';
      } else {
        notifFabBadgeEl.style.display = 'none';
      }
    }
  }
  if (installFabEl) {
    const fabLayout = resolveInstallFabLayout({
      installState: getPwaInstallState(),
      hideTopFabs,
      modalOpen: modals.isOpen(),
      notifFabVisible: showNotifFab
    });
    installFabEl.classList.toggle('is-hidden', !fabLayout.visible);
    installFabEl.classList.toggle('is-top-slot', fabLayout.useTopSlot);
    installFabEl.setAttribute('title', fabLayout.title);
    installFabEl.setAttribute('aria-label', fabLayout.title);
  }
  syncCameraFabPosition();
  syncFocalObsPillVisibility();
}

function buildLiveAtlasData() {
  let localConfigs = [];
  try {
    const raw = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
    if (Array.isArray(raw)) localConfigs = raw;
  } catch {}
  const collections = buildAtlasCollectionMarkers(loadCommercialCollections(), baseCatalog, ATLAS_KNOWN_HUBS);
  const merged = mergeAtlasEvents({
    localConfigs,
    globalUfiEvents,
    guideEvents: atlasEvents
  });
  return {
    collections,
    events: merged.mappedEvents,
    allActiveEvents: merged.allActiveEvents
  };
}

function openAtlasMode() {
  const focusedItem = modals.currentCardItem || lastSelectedMosaicItem || canvas.getActiveFocalItem();
  atlasReturnState = modals.isOpen()
    ? { snapshot: modals.captureCurrentSnapshot(), history: modals.getNavHistoryCopy() }
    : null;
  modals.close();
  const filterRes = getFilterResult();
  const hasSearch = Boolean(textQuery || selectedTerms.length > 0 || onlyMyGallery || sharedCpSpec || selectedLocation || selectedGeo);
  const matchedList = Array.isArray(filterRes.items?._matchedItems) ? filterRes.items._matchedItems : [];
  const matchedItemIds = hasSearch ? new Set(matchedList.map((it) => it?.id).filter(Boolean)) : null;
  const liveAtlas = buildLiveAtlasData();
  mapExplorer.open({
    mode: 'atlas',
    allItems: baseCatalog,
    globalAtlasPoints: globalUfiAtlasPoints,
    localNodeId: cachedLocalNodeId || '',
    savedIds: savedCpIds,
    atlasCollections: liveAtlas.collections,
    atlasEvents: liveAtlas.events,
    userProfile: modals.userProfile,
    textQuery,
    selectedLocation,
    matchCount: filterRes.matchedCount,
    searchActive: hasSearch,
    focusedItem,
    matchedItemIds
  });
  syncAtlasFabVisibility();
}

function initDraggableAtlasFab() {
  if (!atlasFabEl || !viewportEl) return;

  const clampPosition = (left, top) => {
    const pad = 8;
    const maxL = Math.max(pad, viewportEl.clientWidth - atlasFabEl.offsetWidth - pad);
    const maxT = Math.max(pad, viewportEl.clientHeight - atlasFabEl.offsetHeight - pad);
    return {
      left: Math.min(maxL, Math.max(pad, left)),
      top: Math.min(maxT, Math.max(pad, top))
    };
  };

  try {
    const saved = JSON.parse(localStorage.getItem(ATLAS_FAB_POS_KEY) || 'null');
    if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
      const clamped = clampPosition(saved.left, saved.top);
      atlasFabEl.style.left = `${clamped.left}px`;
      atlasFabEl.style.top = `${clamped.top}px`;
      syncCameraFabPosition();
    }
  } catch {}

  let dragging = false;
  let moved = false;
  let startPtr = { x: 0, y: 0 };
  let startOffset = { left: 12, top: 12 };

  atlasFabEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    dragging = true;
    moved = false;
    startPtr = { x: e.clientX, y: e.clientY };
    startOffset = { left: atlasFabEl.offsetLeft, top: atlasFabEl.offsetTop };
    atlasFabEl.setPointerCapture?.(e.pointerId);
  });

  atlasFabEl.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - startPtr.x;
    const dy = e.clientY - startPtr.y;
    if (Math.hypot(dx, dy) > 6) moved = true;
    if (!moved) return;

    const clamped = clampPosition(startOffset.left + dx, startOffset.top + dy);
    atlasFabEl.style.left = `${clamped.left}px`;
    atlasFabEl.style.top = `${clamped.top}px`;
    syncCameraFabPosition();
  });

  const finishDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    try { atlasFabEl.releasePointerCapture?.(e.pointerId); } catch {}
    if (moved) {
      try {
        localStorage.setItem(ATLAS_FAB_POS_KEY, JSON.stringify({
          left: atlasFabEl.offsetLeft,
          top: atlasFabEl.offsetTop
        }));
      } catch {}
    } else {
      openAtlasMode();
    }
  };

  atlasFabEl.addEventListener('pointerup', finishDrag);
  atlasFabEl.addEventListener('pointercancel', finishDrag);

  window.addEventListener('resize', () => {
    const clamped = clampPosition(atlasFabEl.offsetLeft, atlasFabEl.offsetTop);
    atlasFabEl.style.left = `${clamped.left}px`;
    atlasFabEl.style.top = `${clamped.top}px`;
  });
}

initDraggableAtlasFab();

const canvas = new Canvas(
  viewportEl,
  (clickedItem) => {
    if (collectionBuilderActive) {
      if (clickedItem?.isCommercialSlot) return;
      const activeCols = loadCommercialCollections();
      const elig = evaluateCollectionEligibility(clickedItem, activeCols);
      if (!elig.eligible) {
        showToast(elig.reason || 'UF no elegible para colección');
        return;
      }
      const id = clickedItem.id;
      const idx = collectionSelectedIds.indexOf(id);
      if (idx !== -1) {
        collectionSelectedIds.splice(idx, 1);
      } else {
        collectionSelectedIds.push(id);
      }
      syncCollectionBuilderUi();
      return;
    }
    if (clickedItem?.isCommercialSlot) {
      const slide = clickedItem.billboardSlide || canvas.getActiveBillboardSlide();
      if (slide?.action === 'openCollection' && slide?.collectionId) {
        recordBillboardClick(slide?.id || 'collection');
        modals.openCollectionDetail(slide.collectionId);
      } else if (slide?.linkUrl && /^https?:\/\//i.test(slide.linkUrl)) {
        modals.openBillboardPreview(slide);
      } else if (slide?.action === 'contestRules' || /^(Concurso|Evento|Misión|Investigación)$/i.test(String(slide?.kind || ''))) {
        recordBillboardClick(slide?.id || slide?.title || 'contest');
        modals.openContestRules(slide);
      } else if (slide?.action === 'notif') {
        recordBillboardClick(slide?.id || 'notif');
        modals.open('notif');
      } else if (slide?.action === 'eventsConfig') {
        recordBillboardClick(slide?.id || 'eventsConfig');
        modals.open('eventsConfig');
      } else {
        recordBillboardClick(slide?.id || 'commercial');
        modals.open('commercial');
      }
    } else {
      playUiSound('focus');
      lastSelectedMosaicItem = clickedItem || null;
      modals.open('6d', null, clickedItem);
    }
  },
  {
    isInteractionBlocked: () => modals.isOpen() || mapExplorer.isOpen() || !splashEl?.classList.contains('is-done'),
    onCameraChange: () => scheduleSaveSession(),
    onFocalItemChange: (focalItem) => handleFocalItemChange(focalItem),
    onMosaicActivity: () => wakeFocalObsPill()
  }
);

if (focalObsPillEl) {
  focalObsPillEl.addEventListener('mousedown', (e) => e.stopPropagation());
  focalObsPillEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  focalObsPillEl.addEventListener('scroll', () => {
    if (focalObsExpanded) scheduleFocalObsAutoHide();
  }, { passive: true });
  const toggleFocalObsExpand = (e) => {
    e.stopPropagation();
    if (!currentFocalObsText || focalObsPillEl.classList.contains('is-hidden')) return;
    focalObsExpanded = !focalObsExpanded;
    focalObsPillEl.classList.toggle('is-expanded', focalObsExpanded);
    focalObsPillEl.setAttribute('aria-expanded', focalObsExpanded ? 'true' : 'false');
    scheduleFocalObsAutoHide();
  };
  focalObsPillEl.addEventListener('click', toggleFocalObsExpand);
  focalObsPillEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggleFocalObsExpand(e);
    }
  });
}

function syncCollectionBuilderUi() {
  const activeCols = loadCommercialCollections();
  const ineligibleIds = new Set();
  for (const it of baseCatalog) {
    if (!it?.id) continue;
    if (!evaluateCollectionEligibility(it, activeCols).eligible) {
      ineligibleIds.add(it.id);
    }
  }
  canvas.setCollectionBuilderState(collectionBuilderActive ? {
    active: true,
    selectedIds: collectionSelectedIds,
    ineligibleIds
  } : null);

  if (collectionBuilderBarEl) {
    collectionBuilderBarEl.classList.toggle('is-hidden', !collectionBuilderActive);
  }
  if (collectionBuilderActive && cbSummaryTextEl) {
    const selectedItems = collectionSelectedIds
      .map((id) => baseCatalog.find((x) => x.id === id))
      .filter(Boolean);
    if (selectedItems.length === 0) {
      cbSummaryTextEl.textContent = 'Constructor PP · Toca al menos 2 UF vírgenes en el mosaico (ya vendidas expulsadas y bloqueadas)';
    } else {
      const econ = computeCollectionEconomics(selectedItems, { licenseType: 'exclusiva', sponsorOwnerKey: 'self:local' });
      const kindText = econ.kind === 'CC' ? 'CC Colectiva' : (econ.isOwnGalleryOnly ? 'CP Propia' : 'CP Tercero');
      const floorText = econ.hasThirdPartyItems
        ? `Piso ${Math.round(econ.floorPct * 100)}% ($${econ.protectedFloorUsd.toFixed(2)})`
        : 'Sin piso (propia)';
      cbSummaryTextEl.textContent = `${selectedItems.length} UF · ${kindText} · Ref $${econ.referenceTotalUsd.toFixed(2)} · S̄ ${econ.avgSingularity.toFixed(2)} · ${floorText}`;
    }
    if (cbPublishBtnEl) {
      cbPublishBtnEl.disabled = selectedItems.length < 2;
      cbPublishBtnEl.textContent = selectedItems.length >= 2 ? `Crear (${selectedItems.length})` : 'Crear (mín. 2)';
    }
  }
  syncAtlasFabVisibility();
  modals.setState({
    collectionBuilderActive,
    collectionSelectedCount: collectionSelectedIds.length
  });
}

cbCancelBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  collectionBuilderActive = false;
  collectionSelectedIds = [];
  pendingSuggestedCollectionTitle = '';
  refreshCanvas();
  syncCollectionBuilderUi();
});

cbPublishBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  const selectedItems = collectionSelectedIds
    .map((id) => baseCatalog.find((x) => x.id === id))
    .filter(Boolean);
  if (selectedItems.length < 2) {
    showToast('Selecciona al menos 2 UF vírgenes para crear una colección');
    return;
  }
  modals.openCollectionCreator(selectedItems, { suggestedTitle: pendingSuggestedCollectionTitle });
});

cspDismissBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  dismissedSuggestionKey = currentCollectionSuggestion?.key || '';
  currentCollectionSuggestion = null;
  collectionSuggestPillEl?.classList.add('is-hidden');
});

function launchCollectionSuggestion(sug) {
  if (!sug) return;
  if (sug.mode === 'builder') {
    collectionBuilderActive = true;
    collectionSelectedIds = [...sug.preselectedIds];
    pendingSuggestedCollectionTitle = sug.suggestedTitle || '';
    onlyCollectionsMode = false;
    collectionSuggestPillEl?.classList.add('is-hidden');
    refreshCanvas();
    syncCollectionBuilderUi();
    showToast(`Preseleccionadas ${collectionSelectedIds.length} UF · toca cualquiera para agregar o quitar`);
  } else {
    modals.open('profileUpgrade');
    showToast('Las colecciones CP/CC se activan al pasar a perfil PP');
  }
}

cspActionBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  launchCollectionSuggestion(currentCollectionSuggestion);
});

function syncCollectionSuggestionPill(matchedItems = [], activeCols = null) {
  if (!collectionSuggestPillEl) return;
  const hasSearchTerms = Boolean(String(textQuery || '').trim() || selectedTerms.length > 0);
  if (
    collectionBuilderActive ||
    focusedCollectionId ||
    mapExplorer.isOpen() ||
    modals.isOpen() ||
    !hasSearchTerms
  ) {
    currentCollectionSuggestion = null;
    collectionSuggestPillEl.classList.add('is-hidden');
    return;
  }
  const sug = evaluateSearchCollectionSuggestion({
    query: textQuery,
    selectedTerms,
    matchedItems,
    activeCollections: activeCols || loadCommercialCollections(),
    userProfile: modals.userProfile,
    canCreateDirect: canAccessMasterCounter(),
    dismissedKey: dismissedSuggestionKey,
    evaluateEligibility: evaluateCollectionEligibility
  });
  if (!sug) {
    currentCollectionSuggestion = null;
    collectionSuggestPillEl.classList.add('is-hidden');
    return;
  }
  currentCollectionSuggestion = sug;
  if (cspLabelEl) cspLabelEl.textContent = sug.labelText;
  if (cspActionBtnEl) cspActionBtnEl.textContent = sug.actionText;
  collectionSuggestPillEl.classList.toggle('is-pe-hint', sug.mode === 'upgrade_hint');
  const viewPillVisible = Boolean(mosaicViewPillEl && !mosaicViewPillEl.classList.contains('is-hidden'));
  collectionSuggestPillEl.classList.toggle('is-shifted-up', viewPillVisible);
  collectionSuggestPillEl.classList.remove('is-hidden');
}

/** Elimina de GP / CP los ids que ya no existen en el catálogo (fotos borradas o lotes reemplazados). */
function pruneSavedCpIds() {
  if (!Array.isArray(baseCatalog) || baseCatalog.length === 0) return 0;
  const valid = new Set();
  for (const it of baseCatalog) {
    if (it.id) valid.add(it.id);
    if (it.iduId) valid.add(it.iduId);
  }
  let removed = 0;
  for (const id of Array.from(savedCpIds)) {
    if (!valid.has(id)) {
      savedCpIds.delete(id);
      removed++;
    }
  }
  if (removed > 0) persistSavedCpIds(savedCpIds);
  return removed;
}

let storageStats = { usedBytes: 0, quotaBytes: 2 * 1024 * 1024 * 1024, source: 'estimado', stamp: 0 };

function estimateGalleryBytes() {
  let bytes = 0;
  for (const it of baseCatalog) {
    if (!it.isUserUpload) continue;
    const u = String(it.thumbnailUrl || '');
    bytes += u.startsWith('data:') ? Math.round(u.length * 0.75) : 0;
    bytes += Number(it.fileSizeBytes || it.sizeBytes || 0) || 0;
  }
  return bytes;
}

function refreshStorageStats() {
  const galleryBytes = estimateGalleryBytes();
  const now = Date.now();
  if (now - storageStats.stamp < 15000) {
    storageStats = { ...storageStats, galleryBytes };
    return;
  }
  storageStats = { ...storageStats, galleryBytes, stamp: now };
  if (navigator.storage && typeof navigator.storage.estimate === 'function') {
    navigator.storage.estimate().then((est) => {
      const usage = Number(est?.usage) || 0;
      const quota = Number(est?.quota) || 0;
      if (quota > 0) {
        storageStats = { ...storageStats, usedBytes: usage, quotaBytes: quota, source: 'dispositivo', stamp: Date.now() };
        modals.setState({ storageUsedBytes: usage, storageQuotaBytes: quota, storageSource: 'dispositivo' });
      }
    }).catch(() => {});
  }
}

function refreshCanvas() {
  pruneSavedCpIds();
  refreshStorageStats();
  const activeCols = loadCommercialCollections();
  const activeColMap = buildActiveCollectionIndex(activeCols);
  canvas.setActiveCollectionMap(activeColMap);
  if (collectionFocusBarEl) {
    const focusedCol = focusedCollectionId ? activeCols.find((c) => c?.id === focusedCollectionId) : null;
    collectionFocusBarEl.classList.toggle('is-hidden', !focusedCol || collectionBuilderActive);
    if (focusedCol && cfSummaryTextEl) {
      cfSummaryTextEl.textContent = `${focusedCol.kind} · ${focusedCol.title} · ${focusedCol.iduIds?.length || 0} UF · $${Number(focusedCol.currentPriceUsd || 0).toFixed(2)} USD`;
    }
  }
  const filterRes = getFilterResult();
  const filtered = filterRes.items;
  const activeUniqueCount = new Set(filtered.map((it) => it.id || it.iduId)).size;
  const matchedItems = filterRes.matchedCount > 0 && Array.isArray(filtered._matchedItems)
    ? filtered._matchedItems
    : [];
  const userUploadCount = baseCatalog.filter(
    (it) => Boolean(it.isUserUpload) && Boolean(it.thumbnailUrl || it.mediaUrl) && !isSvgPlaceholderThumbnail(it)
  ).length;
  const gpTotalCount = baseCatalog.filter(isItemInMyGp).length;
  const hasSearchForDim = Boolean(textQuery || selectedTerms.length > 0 || selectedLocation || selectedGeo || isDateFilterActive(dateFilter));
  canvas.setSearchMatchContext({
    active: hasSearchForDim,
    query: textQuery,
    matchedIds: hasSearchForDim ? new Set(matchedItems.map((it) => it?.id).filter(Boolean)) : null
  });
  canvas.setItems(filtered);
  modals.setState({
    allItems: baseCatalog,
    orderedPool: canvas.pool,
    activeItems: filtered,
    matchedItems,
    matchedCount: filterRes.matchedCount,
    activeUniqueCount,
    textQuery,
    selectedGeo,
    activePonderDimensions,
    onlyMyGallery,
    onlyCollectionsMode,
    dateFilter,
    gpTotalCount,
    collectionsItemsCount: activeColMap.size,
    gpCount: savedCpIds.size,
    gpOwnCount: baseCatalog.filter((it) => it.isUserUpload && savedCpIds.has(it.id)).length,
    gpDemoCount: baseCatalog.filter((it) => !it.isUserUpload && savedCpIds.has(it.id)).length,
    aiConfig: getAiVisionConfig(),
    aiStatus: aiQueue.getStatus(),
    storageUsedBytes: storageStats.source === 'dispositivo' ? storageStats.usedBytes : (storageStats.galleryBytes || 0),
    storageQuotaBytes: storageStats.quotaBytes,
    storageSource: storageStats.source,
    userUploadCount,
    consent: currentConsent,
    vaultInfo: currentVaultInfo,
    cameraConfig: currentCameraConfig,
    geoStatus: currentGeoStatus,
    linkedDirStatus: currentLinkedDirStatus,
    dirPickerSupported: isDirectoryPickerSupported(),
    isNativeApp: isNativeAndroidApp(),
    serverConnected,
    ufiGlobalStats,
    atlasEvents,
    driveConfig: getDriveConfig(),
    driveSyncStatus: getDriveSyncStatus(),
    localContinuityConfig: getLocalContinuityConfig(),
    localContinuityStatus: getLocalContinuityStatusSnapshot(),
    writableDirSupported: isWritableDirectoryPickerSupported(),
    collectionBuilderActive,
    collectionSelectedCount: collectionSelectedIds.length
  });
  syncAtlasFabVisibility();
  syncCollectionSuggestionPill(matchedItems, activeCols);
}

function resetHomeView() {
  atlasReturnState = null;
  mapExplorer.close();
  modals.close();
  collectionBuilderActive = false;
  collectionSelectedIds = [];
  pendingSuggestedCollectionTitle = '';
  dismissedSuggestionKey = '';
  currentCollectionSuggestion = null;
  focusedCollectionId = null;
  focusedContestFilter = null;
  selectedTerms = [];
  activePonderDimensions = new Set(ALL_PONDER_DIMENSIONS);
  textQuery = '';
  selectedGeo = '';
  selectedLocation = null;
  onlyMyGallery = false;
  onlyCollectionsMode = false;
  dateFilter = { ...DEFAULT_DATE_FILTER };
  sharedCpSpec = null;
  if (window.location.search || /\/(idu|cp)(\/|$)/i.test(window.location.pathname)) {
    window.history.replaceState({}, '', getCleanAppPathname());
  }
  modals.setState({ selectedTerms: new Set(), textQuery: '', selectedGeo: '' });
  canvas.targetCamera = { x: 0, y: 0, zoom: 1.0 };
  refreshCanvas();
  saveSessionNow();
  syncAtlasFabVisibility();
  syncGlobalUfiIndex({ silent: true, trigger: 'home' }).catch(() => {});
  checkForAppUpdate({ trigger: 'home', silent: true }).catch(() => {});
}

function runOpeningSequence() {
  if (!screenEl) return;
  if (!splashEl) {
    screenEl.classList.remove('is-splashing');
    syncAtlasFabVisibility();
    return;
  }
  screenEl.classList.add('is-splashing');
  let finished = false;
  const reveal = () => {
    if (finished) return;
    finished = true;
    screenEl.classList.remove('is-splashing');
    splashEl.classList.add('is-fading');
    setTimeout(() => {
      splashEl.classList.add('is-done');
      syncAtlasFabVisibility();
    }, 430);
  };

  splashEl.addEventListener('click', reveal, { once: true });
  setTimeout(reveal, 760);
}

// Navegación superior e inferior Material Design 3
document.getElementById('btn-top-back')?.addEventListener('click', () => {
  const decision = resolveTopBackAction({
    mapOpen: mapExplorer.isOpen(),
    activeOverlay: modals.activeOverlay,
    historyStack: modals.getNavHistoryCopy(),
    atlasReturnState
  });
  if (decision.action === 'close_map') {
    const restore = decision.restoreState;
    atlasReturnState = null;
    mapExplorer.close();
    if (restore?.snapshot?.mode) {
      modals.restoreNavState(restore.snapshot, restore.history);
    }
  } else if (decision.action === 'pop_overlay') {
    modals.stepBack();
  } else if (decision.action === 'close_all') {
    modals.close();
  } else {
    modals.open('menu');
  }
  syncAtlasFabVisibility();
});
document.getElementById('btn-brand-home')?.addEventListener('click', resetHomeView);
document.getElementById('btn-top-entry')?.addEventListener('click', () => {
  atlasReturnState = null;
  mapExplorer.close();
  modals.open('entrada');
  syncAtlasFabVisibility();
});
document.getElementById('btn-top-fwd')?.addEventListener('click', () => {
  atlasReturnState = null;
  mapExplorer.close();
  modals.open('notif');
  syncAtlasFabVisibility();
});
document.getElementById('btn-top-profile')?.addEventListener('click', () => {
  atlasReturnState = null;
  mapExplorer.close();
  modals.open('account');
  syncAtlasFabVisibility();
});
document.getElementById('btn-bottom-menu')?.addEventListener('click', () => {
  atlasReturnState = null;
  mapExplorer.close();
  modals.open('menuBottom');
  syncAtlasFabVisibility();
});
cameraFabEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  playUiSound('shutter');
  atlasReturnState = null;
  mapExplorer.close();
  modals.close();
  cameraPickerEl?.click();
});
shareAppFabEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  atlasReturnState = null;
  mapExplorer.close();
  openShareAppModal();
  syncAtlasFabVisibility();
});
ponderFabStackEl?.querySelectorAll('[data-fab-dim]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const dimKey = btn.dataset.fabDim;
    if (!ALL_PONDER_DIMENSIONS.includes(dimKey)) return;
    if (activePonderDimensions.has(dimKey)) {
      if (activePonderDimensions.size <= 1) {
        showToast('Mantén al menos 1 ponderación activa para ordenar el mosaico');
        return;
      }
      activePonderDimensions.delete(dimKey);
    } else {
      activePonderDimensions.add(dimKey);
    }
    refreshCanvas();
    canvas.targetCamera = { x: 0, y: 0, zoom: canvas.camera.zoom };
    syncAtlasFabVisibility();
    const meta = DIMENSION_META[dimKey];
    const isOn = activePonderDimensions.has(dimKey);
    showToast(`${meta?.label || dimKey} ${isOn ? 'activa' : 'desactivada'} · ${activePonderDimensions.size}/5`);
  });
});
notifFabEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  atlasReturnState = null;
  mapExplorer.close();
  if (modals.activeOverlay === 'notifCenter') modals.close();
  else modals.open('notifCenter');
  syncAtlasFabVisibility();
});
installFabEl?.addEventListener('click', async (e) => {
  e.stopPropagation();
  atlasReturnState = null;
  mapExplorer.close();
  const st = getPwaInstallState();
  if (st.mode === 'native_prompt') {
    const res = await triggerPwaInstallPrompt();
    const nextSt = getPwaInstallState();
    modals.setState({ pwaInstall: nextSt });
    syncAtlasFabVisibility();
    if (res.outcome === 'accepted') {
      showToast('Acceso directo de JoubiPick creado en tu pantalla');
    } else if (res.outcome === 'dismissed') {
      showToast('Cuando quieras, toca el botón azul de la derecha para crear el acceso');
    }
    return;
  }
  modals.setState({ pwaInstall: st });
  modals.open('installGuide');
  syncAtlasFabVisibility();
});
collectionsFabEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  atlasReturnState = null;
  mapExplorer.close();
  if (modals.activeOverlay === 'collections') modals.close();
  else modals.openCollections();
  syncAtlasFabVisibility();
});
cfOfferBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (focusedCollectionId) modals.openCollectionDetail(focusedCollectionId);
});
cfExitBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  focusedCollectionId = null;
  refreshCanvas();
  syncAtlasFabVisibility();
});
mvpResetBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  textQuery = '';
  selectedTerms = [];
  onlyMyGallery = false;
  onlyCollectionsMode = false;
  focusedContestFilter = null;
  dateFilter = { ...DEFAULT_DATE_FILTER };
  canvas.targetCamera = { x: 0, y: 0, zoom: 1.0 };
  refreshCanvas();
  saveSessionNow();
  syncAtlasFabVisibility();
  showToast('Mostrando UFI completo');
});
document.getElementById('btn-bottom-pick')?.addEventListener('click', () => {
  playUiSound('pick');
  atlasReturnState = null;
  mapExplorer.close();
  modals.setState({ focalItem: canvas.getActiveFocalItem() || lastSelectedMosaicItem || null });
  modals.open('pick');
  syncAtlasFabVisibility();
});
document.getElementById('btn-bottom-home')?.addEventListener('click', resetHomeView);

// Subida desde carpetas o captura directa desde cámara -> análisis IDU/6D y bóveda Galeria JoubiPick
async function ingestDeviceFiles(files, { fromCamera = false } = {}) {
  if (!files.length) return;
  const myEpoch = vaultClearEpoch;
  const cfg = currentCameraConfig || (await getCameraConfig());

  // Materializar todos los archivos en memoria antes de llamadas de red (evita revocación content:// en Android)
  const snap = await snapshotFilesToMemory(files);
  if (vaultClearEpoch !== myEpoch) return;
  if (snap.imageFiles.length === 0) {
    const parts = [];
    if (snap.ignoredNonImageCount > 0) parts.push(`${snap.ignoredNonImageCount} no-imagen`);
    if (snap.unreadableCount > 0) parts.push(`${snap.unreadableCount} ilegible(s)`);
    showToast(`No se encontraron imágenes legibles (${parts.join(' · ') || '0 archivos'})`);
    return;
  }

  const ownNodeId = cachedLocalNodeId || (await getOrCreateLocalNodeIdentity().catch(() => null))?.nodeId || null;
  if (ownNodeId && !cachedLocalNodeId) cachedLocalNodeId = ownNodeId;

  const existingBySig = new Map();
  for (const it of baseCatalog) {
    if (it?.sourceSignature) existingBySig.set(it.sourceSignature, it);
  }
  const newFiles = snap.imageFiles.filter((file) => {
    const sig = `${file.name}::${file.size}`;
    return !existingBySig.has(sig);
  });
  if (newFiles.length === 0) {
    const firstFile = snap.imageFiles[0];
    const existingMatch = firstFile ? existingBySig.get(`${firstFile.name}::${firstFile.size}`) : null;
    if (existingMatch) {
      const matchTile = findTileNearCenter(existingMatch.id);
      if (matchTile) canvas.focusOn(matchTile);
    }
    showToast(
      snap.imageFiles.length === 1
        ? 'Esta foto ya está en tu galería (no se duplicó) · Te la enfocamos aquí'
        : 'Todas las fotos elegidas ya están en tu galería (0 duplicadas)'
    );
    return;
  }

  const existingSigs = new Set(existingBySig.keys());
  let addedCount = 0;
  let identicalCount = 0;
  let derivativeCount = 0;
  let externalConflictCount = 0;
  let promotedQualityCount = 0;
  let burstGroupedCount = 0;
  let skippedUnreadableCount = 0;
  let lastMatchedExistingId = null;
  let lastNativeVaultPath = '';

  const resolveGeoWithTimeout = (file, allowLiveGps) => Promise.race([
    resolveRelativeLocation({
      file,
      locationAuthorized: currentConsent?.locationGeo !== false,
      allowPrompt: allowLiveGps && Boolean(currentGeoStatus?.isSecureContext),
      allowDeviceGpsFallback: allowLiveGps
    }).catch(() => ({ macro: {}, es_espacio_publico: true })),
    new Promise((resolve) => setTimeout(() => resolve({ macro: {}, es_espacio_publico: true }), 4000))
  ]);

  let uploadGuardActive = false;
  uploadInProgress = true;
  uploadGuardActive = true;
  const batchRes = await runResilientBatch(newFiles, async (file) => {
    if (vaultClearEpoch !== myEpoch) return;
    const isWaOrDownloaded = isWhatsAppOrDownloadedFilename(file.name);
    const effectiveFromCamera = Boolean(fromCamera) && !isWaOrDownloaded;
    const sourceSignature = `${file.name}::${file.size}`;
    existingSigs.add(sourceSignature);
    const metaInfo = parseMediaFilenameMetadata(file.name);
    const title = metaInfo.title || (effectiveFromCamera ? 'Captura Cámara' : 'UF Local');
    const [fileHash, thumbMeta, resolvedGeo, binaryForensics] = await Promise.all([
      computeFileHash(file).catch(() => null),
      createCompactThumbnailDataUrl(file, title),
      resolveGeoWithTimeout(file, effectiveFromCamera),
      inspectFileBinaryForensics(file).catch(() => null)
    ]);
    if (!thumbMeta?.decodedOk) {
      skippedUnreadableCount++;
      return;
    }
    const deterministicId = fileHash ? deriveDeterministicIdu(fileHash) : null;
    const perceptualHash = thumbMeta.perceptualHash || null;
    const exactForAnalytics = resolvedGeo?._exactForInternalAnalytics || null;
    const cleanResolvedGeo = resolvedGeo
      ? { macro: resolvedGeo.macro || {}, es_espacio_publico: resolvedGeo.es_espacio_publico !== false }
      : { macro: {}, es_espacio_publico: true };
    const capturedAt = binaryForensics?.exifDate
      || metaInfo.inferredDate
      || (file.lastModified ? toLocalDateKey(new Date(file.lastModified)) : toLocalDateKey(new Date()));
    const finalDateOrigin = binaryForensics?.exifDate
      ? 'exif_datetime_original'
      : (metaInfo.dateOrigin && metaInfo.dateOrigin !== 'none' ? metaInfo.dateOrigin : 'file_last_modified');
    const parsedExifTs = binaryForensics?.exifDateTimeOriginal ? Date.parse(binaryForensics.exifDateTimeOriginal) : NaN;
    const capturedTimestampMs = Number.isFinite(parsedExifTs) ? parsedExifTs : (file.lastModified || Date.now());

    const dupCheck = classifyDuplicateOrBurst(
      { fileHash, perceptualHash, ownerId: ownNodeId || 'local', capturedAt },
      baseCatalog,
      { ownNodeId }
    );

    if (dupCheck.kind === 'external_copy_conflict' && dupCheck.match) {
      externalConflictCount++;
      lastMatchedExistingId = dupCheck.match.id;
      return;
    }

    if (dupCheck.kind === 'identical_copy' && dupCheck.match) {
      const match = dupCheck.match;
      const locs = new Set([...(match.sourceMetadata?.sourceLocations || []), file.name]);
      match.sourceMetadata = { ...(match.sourceMetadata || {}), sourceLocations: Array.from(locs) };
      if (!match.isUserUpload && ownNodeId && (match.nodeId === ownNodeId || match.ownerId === ownNodeId)) {
        match.isUserUpload = true;
        savedCpIds.add(match.id);
        persistSavedCpIds(savedCpIds);
      }
      await saveVaultItem(match);
      identicalCount++;
      lastMatchedExistingId = match.id;
      return;
    }

    if (dupCheck.kind === 'recompressed_derivative' && dupCheck.match) {
      const match = dupCheck.match;
      const promo = shouldPromotePhotoQuality(match, {
        width: thumbMeta.technicalBreakdown?.width,
        height: thumbMeta.technicalBreakdown?.height,
        tecnica: thumbMeta.tecnica,
        hasExifGps: cleanResolvedGeo?.macro?.source === 'exif_imagen',
        isWhatsApp: isWaOrDownloaded
      });
      if (promo.promote && match.isUserUpload) {
        const prevName = match.sourceMetadata?.originalFilename || match.title || '';
        const derivs = new Set([...(match.sourceMetadata?.derivatives || []), ...(prevName ? [prevName] : [])]);
        match.thumbnailUrl = thumbMeta.dataUrl;
        match.mediaUrl = thumbMeta.dataUrl;
        match.aspect = thumbMeta.aspect;
        match.baseW = thumbMeta.baseW;
        match.baseH = thumbMeta.baseH;
        match.technicalBreakdown = thumbMeta.technicalBreakdown;
        match.compositionMetrics = thumbMeta.compositionMetrics;
        match.dimensions = { ...(match.dimensions || {}), tecnica: Math.max(Number(match.dimensions?.tecnica || 0), Number(thumbMeta.tecnica || 0)) };
        if (cleanResolvedGeo?.macro?.source === 'exif_imagen') {
          match.geografia = cleanResolvedGeo;
        }
        if (fileHash) match.fileHash = fileHash;
        if (perceptualHash) match.perceptualHash = perceptualHash;
        match.sourceSignature = sourceSignature;
        match.sourceMetadata = {
          ...(match.sourceMetadata || {}),
          originalFilename: metaInfo.originalFilename,
          sourceChannel: effectiveFromCamera ? 'camera' : metaInfo.sourceChannel,
          fromCamera: effectiveFromCamera,
          isPostInstallCapture: effectiveFromCamera,
          derivatives: Array.from(derivs),
          promotedFromQualityReason: promo.reason,
          promotedAt: new Date().toISOString(),
          publishedToUfiAt: null,
          publishedUfiMetaVersion: 0
        };
        await saveVaultItem(match);
        backupOriginalFileToDriveInBackground(match, file).catch(() => {});
        backupOriginalToLocalContinuityInBackground(match, file).catch(() => {});
        promotedQualityCount++;
        lastMatchedExistingId = match.id;
        return;
      }
      const derivs = new Set([...(match.sourceMetadata?.derivatives || []), file.name]);
      match.sourceMetadata = { ...(match.sourceMetadata || {}), derivatives: Array.from(derivs) };
      await saveVaultItem(match);
      derivativeCount++;
      lastMatchedExistingId = match.id;
      return;
    }

    let burstGroupId = null;
    if (dupCheck.kind === 'burst_series' && dupCheck.match) {
      const match = dupCheck.match;
      burstGroupId = match.burstGroupId || match.sourceMetadata?.burstGroupId || `BURST-${match.id}`;
      if (!match.burstGroupId) {
        match.burstGroupId = burstGroupId;
        match.sourceMetadata = { ...(match.sourceMetadata || {}), burstGroupId };
        await saveVaultItem(match);
      }
      burstGroupedCount++;
    }

    const compactThumbUrl = thumbMeta.dataUrl;
    const geoTerms = extractGeoAtomicTerms(cleanResolvedGeo?.macro);

    const rawTags = metaInfo.descriptiveTokens.map((termino) => ({ termino, peso: 0.88 }));

    if (Array.isArray(thumbMeta.visualTags)) {
      thumbMeta.visualTags.forEach((rawTerm, idx) => {
        const termino = normalizeAtomicTermLocal(rawTerm);
        if (termino && !rawTags.some((r) => r.termino === termino)) {
          rawTags.push({ termino, peso: idx < 3 ? 0.86 : 0.72 });
        }
      });
    }

    geoTerms.forEach((rawGeoTerm) => {
      const termino = normalizeAtomicTermLocal(rawGeoTerm);
      if (termino && !rawTags.some((r) => r.termino === termino)) {
        rawTags.push({ termino, peso: 0.78 });
      }
    });

    if (effectiveFromCamera && !rawTags.some((r) => r.termino === 'camara')) {
      rawTags.push({ termino: 'camara', peso: 0.7 });
    }
    if (pendingEventParticipation?.tags?.length) {
      pendingEventParticipation.tags.forEach((rawEvtTerm) => {
        const t = normalizeAtomicTermLocal(rawEvtTerm);
        if (t && !rawTags.some((r) => r.termino === t)) rawTags.push({ termino: t, peso: 0.92 });
      });
    }
    if (rawTags.length === 0) rawTags.push({ termino: 'fotografia', peso: 0.8 });

    const evtGeo = pendingEventParticipation?.macro
      ? { macro: { ciudad: pendingEventParticipation.macro.ciudad, pais: pendingEventParticipation.macro.pais, source: 'mapa_usuario' }, es_espacio_publico: true }
      : cleanResolvedGeo;

    const atomicTagsByDimension = classifyAtomicTagsByDimension(rawTags, geoTerms, thumbMeta.visualTags);
    const computedDims = computeDiscriminativeDimensions({
      tags: rawTags,
      geografia: evtGeo,
      technicalBreakdown: thumbMeta.technicalBreakdown,
      compositionMetrics: thumbMeta.compositionMetrics,
      tecnica: thumbMeta.tecnica,
      aspect: thumbMeta.aspect,
      isFromEvent: Boolean(pendingEventParticipation)
    });
    const sourceMetadata = {
      originalFilename: metaInfo.originalFilename,
      namingPattern: metaInfo.namingPattern,
      sourceChannel: effectiveFromCamera ? 'camera' : metaInfo.sourceChannel,
      fromCamera: effectiveFromCamera,
      isPostInstallCapture: effectiveFromCamera,
      fileExt: binaryForensics?.fileExt || '',
      hasCameraExif: Boolean(binaryForensics?.hasCameraExif),
      cameraMake: binaryForensics?.cameraMake || '',
      cameraModel: binaryForensics?.cameraModel || '',
      softwareTag: binaryForensics?.softwareTag || '',
      hasC2pa: Boolean(binaryForensics?.hasC2pa),
      forensicOrigin: binaryForensics?.forensicOrigin || '',
      forensicSignals: Array.isArray(binaryForensics?.forensicSignals) ? binaryForensics.forensicSignals : [],
      mediaType: binaryForensics?.forensicOrigin || '',
      eventId: pendingEventParticipation?.id || null,
      capturedOrIngestedDate: capturedAt,
      capturedTimestampMs,
      exifDateTimeOriginal: binaryForensics?.exifDateTimeOriginal || null,
      dateOrigin: finalDateOrigin,
      fileHash,
      perceptualHash,
      burstGroupId,
      sourceLocations: [file.name]
    };

    const ingestAligned = applyQualityValuationAlignment({
      dimensions: computedDims,
      technicalBreakdown: thumbMeta.technicalBreakdown,
      technicalCapApplied: Boolean(thumbMeta.technicalBreakdown?.antiCheatCapped),
      mediaType: sourceMetadata.mediaType,
      tags: rawTags,
      sourceMetadata,
      geografia: evtGeo,
      title
    });
    sourceMetadata.mediaType = ingestAligned.origin.mediaType;
    sourceMetadata.forensicSignals = ingestAligned.origin.forensicSignals;

    let newItem;
    if (serverConnected) {
      const res = await api.evaluateIngest({
        title,
        thumbnailUrl: compactThumbUrl,
        aspect: thumbMeta.aspect,
        baseW: thumbMeta.baseW,
        baseH: thumbMeta.baseH,
        sourceSignature,
        technicalBreakdown: thumbMeta.technicalBreakdown,
        adultLegalConsentConfirmed: currentConsent?.adultLegalConsentConfirmed !== false,
        authorRole: modals.userProfile,
        geografia: evtGeo,
        atomicTagsByDimension,
        dimensions: { ...ingestAligned.dimensions, opond: 0.0 },
        tags: rawTags
      }).catch(() => null);
      if (res?.success && res.item) {
        newItem = new IDU({
          ...res.item,
          sourceMetadata,
          thumbnailUrl: compactThumbUrl,
          mediaUrl: compactThumbUrl,
          aspect: thumbMeta.aspect,
          baseW: thumbMeta.baseW,
          baseH: thumbMeta.baseH,
          sourceSignature,
          technicalBreakdown: thumbMeta.technicalBreakdown,
          compositionMetrics: thumbMeta.compositionMetrics,
          atomicTagsByDimension,
          isUserUpload: true
        });
      }
    }

    if (!newItem) {
      const offlineEval = analyzeOfflineIdu({
        title,
        thumbnailUrl: compactThumbUrl,
        aspect: thumbMeta.aspect,
        baseW: thumbMeta.baseW,
        baseH: thumbMeta.baseH,
        dimensions: ingestAligned.dimensions,
        technicalBreakdown: thumbMeta.technicalBreakdown,
        compositionMetrics: thumbMeta.compositionMetrics,
        atomicTagsByDimension,
        sourceMetadata,
        geografia: evtGeo,
        authorRole: modals.userProfile,
        tags: rawTags
      });
      offlineEval.omega = ingestAligned.omega;
      offlineEval.jpk = ingestAligned.jpk;
      offlineEval.vfUsd = ingestAligned.vfUsd;
      offlineEval.licenses = {
        total: { priceUsd: ingestAligned.vfUsd, available: true },
        parcial: { priceUsd: Number((ingestAligned.vfUsd * 0.09).toFixed(4)), available: true },
        contemplativa: { priceUsd: Number((ingestAligned.vfUsd * 0.005).toFixed(4)), available: true }
      };
      offlineEval.sourceSignature = sourceSignature;
      if (deterministicId) {
        offlineEval.id = deterministicId;
        offlineEval.iduId = deterministicId;
      }
      newItem = new IDU(offlineEval);
    }

    if (deterministicId && newItem.id !== deterministicId) {
      newItem.id = deterministicId;
      newItem.iduId = deterministicId;
    }
    newItem.fileHash = fileHash;
    newItem.perceptualHash = perceptualHash;
    newItem.burstGroupId = burstGroupId;

    if (vaultClearEpoch !== myEpoch) return;
    await saveVaultItem(newItem);
    backupOriginalFileToDriveInBackground(newItem, file).catch(() => {});
    backupOriginalToLocalContinuityInBackground(newItem, file).catch(() => {});
    recordInternalAnalyticsTelemetry({
      iduId: newItem.id,
      exactGeo: exactForAnalytics,
      exifDateTimeOriginal: binaryForensics?.exifDateTimeOriginal || null,
      exifTimeZoneOffset: binaryForensics?.exifTimeZoneOffset || null,
      dateOrigin: finalDateOrigin,
      cameraMake: binaryForensics?.cameraMake || '',
      cameraModel: binaryForensics?.cameraModel || '',
      fileExt: binaryForensics?.fileExt || ''
    });
    if (isNativeAndroidApp() && (fromCamera || cfg.directToVault !== false)) {
      const vaultSaveRes = await saveFileToNativeVaultFolder(file).catch(() => ({ ok: false }));
      if (vaultSaveRes?.ok && vaultSaveRes.pathLabel) {
        lastNativeVaultPath = vaultSaveRes.pathLabel;
      }
    }
    savedCpIds.add(newItem.id);
    persistSavedCpIds(savedCpIds);
    baseCatalog.unshift(newItem);
    addedCount++;
  }, {
    onProgress: ({ index, total }) => {
      if (total > 1) showToast(`Procesando foto ${index + 1} de ${total}…`);
    }
  }).finally(() => {
    if (uploadGuardActive) {
      uploadInProgress = false;
      syncAppUpdatePill();
    }
  });

  if (vaultClearEpoch !== myEpoch) return;
  const failedCount = batchRes.failed + snap.unreadableCount;
  if (addedCount > 0 || promotedQualityCount > 0) {
    if (addedCount > 0) playUiSound(fromCamera ? 'shutter' : 'success');
    touchAccountActivity('upload');
    reconcileCollectionsAndGuides();
  }
  const hasPendingUnanalyzedNew = addedCount > 0 && baseCatalog
    .slice(0, addedCount)
    .some((it) => Boolean(it?.isUserUpload) && !String(it?.sourceMetadata?.aiAnalyzedAt || '').trim());
  if (hasPendingUnanalyzedNew) {
    onlyMyGallery = true;
  }
  tiledDeskItems = buildDeskGrid(baseCatalog);
  refreshCanvas();
  syncAccountLifecycleToUi();
  enqueuePendingAiGallery();
  if (addedCount > 0 || promotedQualityCount > 0) {
    scheduleContinuitySync();
  }
  const preferredFocusId = addedCount > 0 ? baseCatalog[0]?.id : (lastMatchedExistingId || baseCatalog[0]?.id);
  const focusTarget = findTileNearCenter(preferredFocusId) || tiledDeskItems[0];
  if (focusTarget) canvas.focusOn(focusTarget);
  saveSessionNow();
  const totalUserCount = baseCatalog.filter(
    (it) => Boolean(it.isUserUpload) && Boolean(it.thumbnailUrl || it.mediaUrl) && !isSvgPlaceholderThumbnail(it)
  ).length;
  const needsContinuityPermNote = addedCount > 0 && currentContinuityDirHandle && currentContinuityPermission !== 'granted'
    ? ' · Pulsa "Sincronizar ahora" en /JoubiPick/ para respaldar originales HD'
    : '';
  const pendingAiNote = hasPendingUnanalyzedNew
    ? ' · Visible solo en Mis fotos hasta completar Visión IA'
    : '';
  const cameraStorageNote = (fromCamera && addedCount > 0)
    ? (isNativeAndroidApp() && lastNativeVaultPath
      ? ` · Guardada en ${lastNativeVaultPath}`
      : ' · Guardada en bóveda del navegador (para copia en carpeta del celular usa el APK o Drive)')
    : '';
  if (pendingEventParticipation) {
    showToast(`UF enviada al evento "${pendingEventParticipation.title}" y guardada en ${VAULT_FOLDER_NAME}${cameraStorageNote}`);
    pendingEventParticipation = null;
  } else if (addedCount === 0 && promotedQualityCount > 0 && externalConflictCount === 0 && identicalCount === 0 && derivativeCount === 0) {
    showToast(
      promotedQualityCount === 1
        ? 'Foto existente mejorada con tu versión original (mayor calidad / GPS, sin duplicar)'
        : `${promotedQualityCount} foto(s) existentes mejoradas con versión original (sin duplicar)`
    );
  } else if (addedCount === 0 && externalConflictCount > 0 && identicalCount === 0 && derivativeCount === 0 && promotedQualityCount === 0) {
    showToast(
      externalConflictCount === 1
        ? 'Esta fotografía ya fue registrada previamente en el UFI; prevalece el primer registro'
        : `${externalConflictCount} foto(s) omitidas: ya estaban registradas en el UFI`
    );
  } else if (addedCount === 0 && (skippedUnreadableCount > 0 || failedCount > 0) && identicalCount === 0 && derivativeCount === 0 && externalConflictCount === 0 && promotedQualityCount === 0) {
    const errBits = [];
    if (skippedUnreadableCount > 0) errBits.push(`${skippedUnreadableCount} ilegible(s)/.HEIC`);
    if (failedCount > 0) errBits.push(`${failedCount} con error`);
    showToast(`No se pudo cargar el lote (${errBits.join(', ')})`);
  } else if (addedCount === 0 && (identicalCount > 0 || derivativeCount > 0 || externalConflictCount > 0 || promotedQualityCount > 0)) {
    const parts = [];
    if (promotedQualityCount > 0) parts.push(`${promotedQualityCount} mejorada(s) a mayor calidad`);
    if (identicalCount > 0) parts.push(`${identicalCount} copia(s) idéntica(s)`);
    if (derivativeCount > 0) parts.push(`${derivativeCount} derivada(s)`);
    if (externalConflictCount > 0) parts.push(`${externalConflictCount} ya en el UFI`);
    showToast(
      (newFiles.length === 1 && identicalCount === 1 && parts.length === 1)
        ? 'Esta foto ya está en tu galería (no se duplicó) · Te la enfocamos aquí'
        : `Sin duplicados: ${parts.join(' · ')}`
    );
  } else if (totalUserCount === 1 && addedCount === 1 && skippedUnreadableCount === 0 && failedCount === 0) {
    showToast(`1 foto guardada en Mis fotos · Mantén presionado al elegir para subir varias${pendingAiNote}${cameraStorageNote}${needsContinuityPermNote}`);
  } else {
    const extras = [];
    if (promotedQualityCount > 0) extras.push(`${promotedQualityCount} mejorada(s) a mayor calidad`);
    if (identicalCount > 0) extras.push(`${identicalCount} copia(s) idéntica(s) omitidas`);
    if (derivativeCount > 0) extras.push(`${derivativeCount} derivada(s) agrupadas`);
    if (externalConflictCount > 0) extras.push(`${externalConflictCount} ya registradas en el UFI`);
    if (burstGroupedCount > 0) extras.push(`${burstGroupedCount} en conjunto de ráfaga`);
    if (snap.ignoredNonImageCount > 0) extras.push(`${snap.ignoredNonImageCount} no-imagen omitida(s)`);
    if (skippedUnreadableCount > 0) extras.push(`${skippedUnreadableCount} omitida(s) (.HEIC/ilegible)`);
    if (failedCount > 0) extras.push(`${failedCount} con error`);
    const extraStr = extras.length ? ` · ${extras.join(', ')}` : '';
    showToast(`${addedCount} foto(s) nueva(s) en ${VAULT_FOLDER_NAME} (${totalUserCount} total)${pendingAiNote}${cameraStorageNote}${extraStr}${needsContinuityPermNote}`);
  }
}

const handleDevicePickerChange = async (e) => {
  const inputEl = e.target;
  const files = Array.from(inputEl?.files || []);
  if (inputEl) inputEl.value = '';
  if (!files.length) return;
  showToast(`Recibida(s) ${files.length} archivo(s) del dispositivo · preparando…`);
  await ingestDeviceFiles(files, { fromCamera: false });
};

filePickerEl?.addEventListener('change', handleDevicePickerChange);
batchPickerEl?.addEventListener('change', handleDevicePickerChange);

cameraPickerEl?.addEventListener('change', async (e) => {
  const files = Array.from(e.target.files || []);
  await ingestDeviceFiles(files, { fromCamera: true });
  cameraPickerEl.value = '';
});

window.addEventListener('beforeunload', saveSessionNow);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    saveSessionNow();
  } else if (document.visibilityState === 'visible' && isNativeAndroidApp() && currentCameraConfig?.watchNativeFolders !== false) {
    const existingSigs = new Set(baseCatalog.map((it) => it.sourceSignature).filter(Boolean));
    readNewFilesFromNativeVaultFolder(existingSigs).then((scan) => {
      if (scan.files.length > 0) ingestDeviceFiles(scan.files, { fromCamera: false });
    });
  }
});

async function reevaluateLegacyItems() {
  const myEpoch = vaultClearEpoch;
  const needTech = baseCatalog.filter(
    (it) => (it.isUserUpload && (it.technicalBreakdown?.calibrationVersion !== 'v3.9' || !it.sourceMetadata || !it.compositionMetrics)) && (it.thumbnailUrl || it.mediaUrl)
  );
  const needGeo = baseCatalog.filter(
    (it) => it.isUserUpload && (!it.geografia?.macro?.ciudad && !it.geografia?.macro?.pais)
  );

  let changed = false;
  let processed = 0;
  for (const item of needTech) {
    if (vaultClearEpoch !== myEpoch) return;
    const src = item.thumbnailUrl || item.mediaUrl;
    const prevBd = item.technicalBreakdown || {};
    const techRes = await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        try {
          resolve(measureTechnicalQuality(img, {
            isThumbnailOnly: true,
            knownWidth: Number(prevBd.width || 0),
            knownHeight: Number(prevBd.height || 0)
          }));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
    if (!techRes) continue;

    const metaInfo = parseMediaFilenameMetadata(item.sourceSignature?.split('::')[0] || item.title || '');
    const geoTerms = extractGeoAtomicTerms(item.geografia?.macro);
    const cleanedTags = [];
    const legacySpeculative = new Set(['interior', 'mobiliario', 'fotografia', 'retrato', 'figura', 'profundidad', 'desenfoque']);
    for (const t of item.tags || []) {
      const atom = normalizeAtomicTermLocal(typeof t === 'string' ? t : t?.termino);
      const w = typeof t === 'object' && t?.peso ? t.peso : 0.78;
      if (
        atom &&
        !isNonContentWord(atom) &&
        !isHashOrGarbageToken(atom) &&
        !isGenericFillerWord(atom) &&
        !(!item.sourceMetadata?.aiAnalyzedAt && legacySpeculative.has(atom)) &&
        !(atom === 'color' && (techRes.compositionMetrics?.avgSaturation ?? 1) < 0.14) &&
        !/^(img|dsc|pxl|vid|mvimg|dcim|wa\d+|\d+)$/i.test(atom) &&
        !cleanedTags.some((r) => r.termino === atom)
      ) {
        cleanedTags.push({ termino: atom, peso: w });
      }
    }
    for (const mt of metaInfo.descriptiveTokens || []) {
      if (mt && !isGenericFillerWord(mt) && !(mt === 'color' && (techRes.compositionMetrics?.avgSaturation ?? 1) < 0.14) && !cleanedTags.some((r) => r.termino === mt)) {
        cleanedTags.push({ termino: mt, peso: 0.85 });
      }
    }
    for (const vt of techRes.visualTags || []) {
      const atom = normalizeAtomicTermLocal(vt);
      if (atom && !cleanedTags.some((r) => r.termino === atom)) {
        cleanedTags.push({ termino: atom, peso: 0.74 });
      }
    }
    for (const gt of geoTerms) {
      const atom = normalizeAtomicTermLocal(gt);
      if (atom && !isNonContentWord(atom) && !isHashOrGarbageToken(atom) && !cleanedTags.some((r) => r.termino === atom)) {
        cleanedTags.push({ termino: atom, peso: 0.78 });
      }
    }
    processed++;
    if (processed % 15 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }

    const atomicTagsByDimension = classifyAtomicTagsByDimension(cleanedTags, geoTerms, techRes.visualTags);
    const computedDims = computeDiscriminativeDimensions({
      tags: cleanedTags,
      geografia: item.geografia,
      technicalBreakdown: techRes.technicalBreakdown,
      compositionMetrics: techRes.compositionMetrics,
      tecnica: techRes.tecnica,
      aspect: item.aspect
    });

    if (serverConnected) {
      const srv = await api.updateIduTechnical(item.id, techRes.tecnica, techRes.technicalBreakdown);
      if (srv.success && srv.item) {
        const idx = baseCatalog.findIndex((x) => x.id === item.id);
        if (idx !== -1) {
          if (vaultClearEpoch !== myEpoch) return;
          baseCatalog[idx] = new IDU({
            ...srv.item,
            thumbnailUrl: item.thumbnailUrl,
            mediaUrl: item.mediaUrl,
            technicalBreakdown: techRes.technicalBreakdown,
            compositionMetrics: techRes.compositionMetrics,
            atomicTagsByDimension,
            isUserUpload: true
          });
          await saveVaultItem(baseCatalog[idx]);
          changed = true;
          continue;
        }
      }
    }
    const idx = baseCatalog.findIndex((x) => x.id === item.id);
    if (idx !== -1) {
      const recalculated = analyzeOfflineIdu({
        ...item,
        sourceMetadata: (item.sourceMetadata && item.sourceMetadata.dateOrigin !== 'none') ? item.sourceMetadata : {
          ...(item.sourceMetadata || {}),
          originalFilename: item.sourceMetadata?.originalFilename || metaInfo.originalFilename,
          namingPattern: metaInfo.namingPattern,
          sourceChannel: metaInfo.sourceChannel,
          capturedOrIngestedDate: metaInfo.inferredDate || item.sourceMetadata?.capturedOrIngestedDate || new Date().toISOString().slice(0, 10),
          dateOrigin: metaInfo.dateOrigin
        },
        tags: cleanedTags,
        dimensions: computedDims,
        technicalBreakdown: techRes.technicalBreakdown,
        compositionMetrics: techRes.compositionMetrics,
        atomicTagsByDimension
      });
      if (vaultClearEpoch !== myEpoch) return;
      baseCatalog[idx] = new IDU(recalculated);
      await saveVaultItem(baseCatalog[idx]);
      changed = true;
    }
  }

  if (needGeo.length > 0) {
    const resolvedGeo = await resolveRelativeLocation({
      locationAuthorized: currentConsent?.locationGeo !== false,
      allowPrompt: false,
      allowDeviceGpsFallback: false
    });
    const geoTerms = extractGeoAtomicTerms(resolvedGeo?.macro);
    for (const item of needGeo) {
      if (vaultClearEpoch !== myEpoch) return;
      if (serverConnected) {
        const srv = await api.updateIduRelativeGeo(item.id, resolvedGeo, geoTerms);
        if (srv.success && srv.item) {
          const idx = baseCatalog.findIndex((x) => x.id === item.id);
          if (idx !== -1) {
            baseCatalog[idx] = new IDU({
              ...srv.item,
              thumbnailUrl: item.thumbnailUrl,
              mediaUrl: item.mediaUrl,
              technicalBreakdown: item.technicalBreakdown || srv.item.technicalBreakdown,
              isUserUpload: true
            });
            await saveVaultItem(baseCatalog[idx]);
            changed = true;
            continue;
          }
        }
      }
      const idx = baseCatalog.findIndex((x) => x.id === item.id);
      if (idx !== -1) {
        const existingTags = Array.isArray(baseCatalog[idx].tags) ? baseCatalog[idx].tags : [];
        const extra = geoTerms
          .filter((t) => !existingTags.some((e) => (typeof e === 'string' ? e : e.termino) === t))
          .map((termino) => ({ termino, peso: 0.72 }));
        if (vaultClearEpoch !== myEpoch) return;
        baseCatalog[idx] = new IDU({
          ...baseCatalog[idx],
          geografia: resolvedGeo,
          tags: [...existingTags, ...extra],
          atomicTagsCount: Math.max(Number(baseCatalog[idx].atomicTagsCount || 0), existingTags.length + extra.length),
          isUserUpload: true
        });
        await saveVaultItem(baseCatalog[idx]);
        changed = true;
      }
    }
  }

  if (changed) {
    tiledDeskItems = buildDeskGrid(baseCatalog);
    refreshCanvas();
  }
}

async function bootstrap() {
  detectInitialLang();
  applyDomI18n();
  subscribeLangChange(() => {
    applyDomI18n();
    if (typeof mapExplorer !== 'undefined' && mapExplorer && typeof mapExplorer.applyI18n === 'function') {
      mapExplorer.applyI18n();
    }
  });
  captureReferralFromLocation(window.location, window.history);
  runOpeningSequence();
  modals.setState({ pwaInstall: getPwaInstallState() });
  subscribePwaInstallState((st) => {
    modals.setState({ pwaInstall: st });
    syncAtlasFabVisibility();
    if (
      modals.activeOverlay === 'menu' ||
      modals.activeOverlay === 'menuBottom' ||
      modals.activeOverlay === 'installGuide'
    ) {
      modals.render();
    }
  });
  getOrCreateLocalNodeIdentity()
    .then((ni) => {
      if (ni?.nodeId) {
        cachedLocalNodeId = ni.nodeId;
        reconcileReferralAttributionWithOwnNode(ni.nodeId);
        modals.setState({ localNodeId: ni.nodeId });
        syncAccountLifecycleToUi();
      }
    })
    .catch(() => {});

  const [consentData, vaultInfo, camCfg, geoSt, linkedDirStatus, continuityHandle, vaultItems, serverItems, atlasData] = await Promise.all([
    getConsent(),
    ensureVaultFolder(),
    getCameraConfig(),
    getGeolocationStatus(),
    getLinkedDirectoryStatus(),
    getContinuityDirectoryHandle(),
    getAllVaultItems(),
    api.getFeed(),
    api.getAtlas()
  ]);
  currentConsent = consentData;
  currentVaultInfo = vaultInfo;
  currentCameraConfig = camCfg;
  currentGeoStatus = geoSt;
  currentLinkedDirStatus = linkedDirStatus;
  currentContinuityDirHandle = continuityHandle || null;
  if (currentContinuityDirHandle) {
    const permRes = await ensureLocalFolderPermission(currentContinuityDirHandle, { interactive: false });
    currentContinuityPermission = permRes.state || 'prompt';
  } else {
    currentContinuityPermission = 'none';
  }

  let mergedRaw = [];
  if (Array.isArray(serverItems) && serverItems.length > 0) {
    serverConnected = true;
    mergedRaw = serverItems.map((raw) => {
      const cleanThumb = String(raw.thumbnailUrl || '').startsWith('blob:') ? '' : raw.thumbnailUrl;
      return { ...raw, thumbnailUrl: cleanThumb };
    });
  } else {
    serverConnected = false;
    mergedRaw = [...SEED_DATA];
  }

  // Fusionar ítems guardados en bóveda offline Galeria JoubiPick (respaldo fuera de cobertura)
  const existingIds = new Set(mergedRaw.map((r) => String(r.iduId || r.id || '')));
  for (const vItem of vaultItems) {
    const vid = String(vItem.iduId || vItem.id || '');
    if (vid && !existingIds.has(vid)) {
      mergedRaw.unshift(realignStoredUserItem({ ...vItem, isUserUpload: true }));
      existingIds.add(vid);
    }
  }

  baseCatalog = mergedRaw.map((raw) => new IDU(raw));
  pruneSavedCpIds();
  reconcileCollectionsAndGuides();

  // Todo archivo en Galeria JoubiPick integra automáticamente la GP (y GFU/UFI según visibilidad)
  let gpUpdated = false;
  for (const it of baseCatalog) {
    if (it.isUserUpload && !savedCpIds.has(it.id)) {
      savedCpIds.add(it.id);
      gpUpdated = true;
    }
  }
  if (gpUpdated) persistSavedCpIds(savedCpIds);

  if (atlasData) {
    atlasCollections = atlasData.collections || [];
    atlasEvents = atlasData.events || [];
  }

  tiledDeskItems = buildDeskGrid(baseCatalog);

  const sharedRoute = parseSharedRoute();
  if (sharedRoute.sharedEvent) {
    const ev = normalizeContestSlideForModal(sharedRoute.sharedEvent);
    if (Array.isArray(ev?.keywords) && ev.keywords.length > 0) {
      textQuery = ev.keywords.join(' ');
    }
    refreshCanvas();
    if (ev) setTimeout(() => modals.openContestRules(ev), 420);
  } else if (sharedRoute.eventId) {
    const ev = findAndNormalizeSharedContest(sharedRoute.eventId);
    if (ev) {
      if (Array.isArray(ev.keywords) && ev.keywords.length > 0) {
        textQuery = ev.keywords.join(' ');
      }
      refreshCanvas();
      setTimeout(() => modals.openContestRules(ev), 420);
    } else {
      pendingSharedEventId = sharedRoute.eventId;
      refreshCanvas();
      setTimeout(() => showToast('Cargando convocatoria compartida…'), 350);
    }
  } else if (sharedRoute.idu) {
    if (sharedRoute.sharedUf && !baseCatalog.some((it) => it.id === sharedRoute.idu)) {
      sharedRoute.sharedUf.isSharedFocus = true;
      baseCatalog.unshift(sharedRoute.sharedUf);
      tiledDeskItems = buildDeskGrid(baseCatalog);
    }
    selectedTerms = [];
    textQuery = '';
    selectedGeo = '';
    onlyMyGallery = false;
    onlyCollectionsMode = false;
    focusedContestFilter = null;
    dateFilter = { ...DEFAULT_DATE_FILTER };
    sharedCpSpec = null;
    modals.setState({ selectedTerms: new Set(), textQuery: '', selectedGeo: '' });
    refreshCanvas();

    const targetTile = findTileNearCenter(sharedRoute.idu);
    if (targetTile) {
      canvas.setCameraImmediate({ x: -targetTile.x, y: -targetTile.y, zoom: 1.0 });
      setTimeout(() => showToast(`UF centrada: ${buildCleanShareLabel(targetTile)} · tócala para ver su ficha 6D`), 850);
    } else {
      pendingSharedIduId = sharedRoute.idu;
      setTimeout(() => showToast('Buscando fotografía compartida en el UFI…'), 550);
    }
  } else if (sharedRoute.cp) {
    const rawTokens = sharedRoute.cp.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    sharedCpSpec = { ids: new Set(rawTokens), key: rawTokens.length === 1 ? rawTokens[0] : '' };
    selectedTerms = [];
    textQuery = '';
    selectedGeo = '';
    onlyMyGallery = false;
    onlyCollectionsMode = false;
    refreshCanvas();
    const filtered = getFilteredItems();
    const firstTile = [...filtered].sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
    if (firstTile) {
      canvas.setCameraImmediate({ x: -firstTile.x, y: -firstTile.y, zoom: 1.0 });
    } else {
      pendingSharedCpFocus = true;
    }
    setTimeout(() => showToast('Colección compartida (CP) abierta'), 850);
  } else {
    if (lastSession?.camera) {
      canvas.setCameraImmediate(lastSession.camera);
    }
    const bootRes = getFilterResult();
    if (textQuery && bootRes.matchedCount === 0) {
      textQuery = '';
      saveSessionNow();
    }
    refreshCanvas();
    const resumedLabel = textQuery || selectedGeo || (selectedTerms.length ? selectedTerms.join(', ') : '');
    if (resumedLabel && bootRes.matchedCount > 0) {
      setTimeout(() => showToast(`Última búsqueda: "${resumedLabel}" (${bootRes.matchedCount} UF)`), 850);
    }
  }

  if (!serverConnected) {
    setTimeout(() => showToast('Sin cobertura de servidor · operando desde bóveda local Galeria JoubiPick'), 850);
  }

  // Presentación de inicio / Núcleo Económico / Ponderaciones 6D / Ecualizador por enlace compartido
  const hasSpecialShare = Boolean(sharedRoute.showIntro || sharedRoute.showEconomy || sharedRoute.showPonder || sharedRoute.showEqualizer);
  const shouldShowIntro = Boolean(sharedRoute.showIntro) || (!hasSpecialShare && !hasSeenIntroPresentation() && !sharedRoute.idu && !sharedRoute.cp && !sharedRoute.eventId);
  if (sharedRoute.showEqualizer) {
    setTimeout(() => economyEqualizer.open(), 350);
  } else if (sharedRoute.showPonder) {
    setTimeout(() => introPlayer.open(0, 'ponder'), 350);
  } else if (sharedRoute.showEconomy) {
    setTimeout(() => introPlayer.open(0, 'economy'), 350);
  } else if (shouldShowIntro) {
    setTimeout(() => introPlayer.open(0, 'intro'), 350);
  } else if ((!currentConsent?.accepted || currentConsent?.locationGeo === undefined) && !sharedRoute.idu && !sharedRoute.cp && !sharedRoute.eventId) {
    setTimeout(() => {
      if (!modals.isOpen() && !mapExplorer.isOpen()) {
        modals.open('auth');
        syncAtlasFabVisibility();
      }
    }, 900);
  }

  reevaluateLegacyItems();
  const lifecycleAudit = runAccountLifecycleAudit({
    currentProfile: modals.userProfile,
    balanceJpk: Number(modals.state?.commercialState?.balanceJpk ?? modals.commercialState?.balanceJpk ?? 0)
  });
  syncAccountLifecycleToUi();
  if (lifecycleAudit?.released) {
    const r = lifecycleAudit.released;
    const stLabel = lifecycleAudit.evaluation?.label || 'Inactivo';
    if (r.releasedCollectionsCount > 0 || r.pausedCampaignsCount > 0) {
      setTimeout(() => showToast(
        `Cuenta ${stLabel} (${lifecycleAudit.evaluation.daysInactive} d): ${r.releasedCollectionsCount} colecciones liberadas · ${r.pausedCampaignsCount} campañas pausadas · Saldo ${r.preservedBalanceJpk.toFixed(2)} JPK intacto`
      ), 1200);
    }
  }
  enqueuePendingAiGallery();
  syncBillboardSlides();
  syncGlobalUfiIndex({ silent: true, trigger: 'bootstrap' });

  // Auto-sincronizar únicamente carpeta nativa Android si ya existe galería previa (evita reimportar lotes recién borrados)
  if (isNativeAndroidApp() && currentCameraConfig?.watchNativeFolders !== false && vaultItems.length > 0) {
    const existingSigs = new Set(baseCatalog.map((it) => it.sourceSignature).filter(Boolean));
    readNewFilesFromNativeVaultFolder(existingSigs).then((scan) => {
      if (scan.files.length > 0) ingestDeviceFiles(scan.files, { fromCamera: false });
    });
  }
}

function syncBillboardSlides() {
  let custom = [];
  const settings = getBillboardSettings();
  try {
    const raw = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
    if (Array.isArray(raw)) custom = raw;
  } catch {}

  const localCustom = custom.filter((c) => c && !c.collectionId);
  const activeTags = [
    ...getSearchTokens(textQuery),
    ...selectedTerms
  ];
  const sampleItems = (Array.isArray(lastMatchedPool) && lastMatchedPool.length > 0 ? lastMatchedPool : baseCatalog).slice(0, 6);
  for (const it of sampleItems) {
    for (const t of (it.tags || []).slice(0, 5)) {
      const w = typeof t === 'string' ? t : t?.termino;
      if (w) activeTags.push(w);
    }
  }

  const promotedCollections = loadCommercialCollections().filter((c) => c && c.status === 'active' && c.promoteInBillboard);
  let publicNews = [];
  try {
    const feed = buildNotificationsAndNewsFeed({
      profile: modals?.userProfile || 'PI',
      allItems: baseCatalog,
      userUploadCount: baseCatalog.filter((it) => it?.isUserUpload).length,
      ufiGlobalStats,
      defaultAtlasEvents: [...globalUfiEvents, ...atlasEvents]
    });
    publicNews = Array.isArray(feed?.news) ? feed.news.slice(0, 4) : [];
  } catch {}

  const slides = buildContextualBillboardSlides({
    customConfigs: localCustom,
    globalBillboards: globalUfiBillboards,
    atlasEvents: mergeAtlasEvents({ localConfigs: localCustom, globalUfiEvents, guideEvents: atlasEvents }).allActiveEvents,
    promotedCollections,
    publicNews,
    activeTags,
    activeRegion: selectedGeo || ''
  });
  canvas.setBillboardConfig({
    slides,
    intervalMs: settings.freqSec * 1000,
    maxVisibleBillboards: settings.maxVisible,
    onImpression: (slide) => recordBillboardImpression(slide?.id || slide?.title)
  });
}

function reconcileCollectionsAndGuides({ clearAllNonGuide = false } = {}) {
  const validIds = new Set(baseCatalog.map((it) => it?.id).filter(Boolean));
  pruneOrphanCommercialCollections(validIds, {
    clearAllNonGuide,
    seedIds: SEED_DATA.map((s) => s.id)
  });
  syncSeedGuideCollections(baseCatalog);
  if (uiComponentsReady && typeof canvas !== 'undefined') {
    syncBillboardSlides();
  }
}

let localContinuityDebounceTimer = null;

function getLocalContinuityStatusSnapshot() {
  return getLocalContinuityStatus({
    linkedHandle: currentContinuityDirHandle,
    permissionState: currentContinuityPermission,
    isNativeApp: isNativeAndroidApp(),
    fsaSupported: isWritableDirectoryPickerSupported()
  });
}

function pushLocalContinuityStateToUi() {
  if (!modals) return;
  modals.setState({
    localContinuityConfig: getLocalContinuityConfig(),
    localContinuityStatus: getLocalContinuityStatusSnapshot(),
    writableDirSupported: isWritableDirectoryPickerSupported(),
    collectionBuilderActive,
    collectionSelectedCount: collectionSelectedIds.length
  });
  if (modals.activeOverlay === 'vault' && document.activeElement?.id !== 'gdrive-client-id-input') {
    const prevScroll = document.querySelector('.auth-card, .floating-stack')?.scrollTop || 0;
    modals.render();
    const cardEl = document.querySelector('.auth-card, .floating-stack');
    if (cardEl && prevScroll > 0) cardEl.scrollTop = prevScroll;
  }
}

let lastActivityWriteMs = 0;
function touchAccountActivity(action = 'interaction') {
  const now = Date.now();
  if (now - lastActivityWriteMs < 60000) return;
  lastActivityWriteMs = now;
  recordUserActivity(action, now);
  modals.setState({ accountActivity: getAccountActivityState(now) });
}

function syncAccountLifecycleToUi() {
  const referralProgress = evaluateReferralProgress(baseCatalog, cachedLocalNodeId);
  modals.setState({
    validUserUfCount: countValidUserUfs(baseCatalog),
    accountActivity: getAccountActivityState(),
    referralProgress,
    referralAttribution: getReferralAttribution()
  });
}

async function applyRestoredContinuityPayload(payload) {
  let mergeStats = { addedCount: 0, updatedCount: 0, totalAfter: 0 };
  if (Array.isArray(payload?.items) && payload.items.length > 0) {
    mergeStats = await importVaultBackup(payload);
  }
  if (payload?.accountActivity) {
    mergeRestoredActivityState(payload.accountActivity);
  }
  if (payload?.referralAttribution) {
    mergeRestoredReferralAttribution(payload.referralAttribution, cachedLocalNodeId);
  }

  if (Array.isArray(payload?.gpIds)) {
    let gpAdded = 0;
    for (const id of payload.gpIds) {
      if (id && !savedCpIds.has(id)) {
        savedCpIds.add(id);
        gpAdded++;
      }
    }
    if (gpAdded > 0) persistSavedCpIds(savedCpIds);
  }

  if (Array.isArray(payload?.collections) && payload.collections.length > 0) {
    const existingCols = loadCommercialCollections();
    const byColId = new Map(existingCols.filter((c) => c?.id).map((c) => [c.id, c]));
    let colChanged = false;
    for (const col of payload.collections) {
      if (col?.id && !byColId.has(col.id)) {
        byColId.set(col.id, col);
        colChanged = true;
      }
    }
    if (colChanged) {
      try {
        localStorage.setItem(COLLECTIONS_STORAGE_KEY, JSON.stringify(Array.from(byColId.values())));
      } catch {}
    }
  }

  const vaultItems = await getAllVaultItems();
  const nonSeed = baseCatalog.filter((it) => !it.isUserUpload && !SEED_DATA.some((s) => s.id === it.id));
  const mergedUser = vaultItems.map((raw) => {
    const alignedRaw = realignStoredUserItem({ ...raw, isUserUpload: true });
    const idu = new IDU(alignedRaw);
    idu.isUserUpload = true;
    idu.sourceSignature = raw.sourceSignature;
    return idu;
  });
  const existingIds = new Set(mergedUser.map((x) => x.id));
  baseCatalog = [
    ...mergedUser,
    ...nonSeed.filter((x) => !existingIds.has(x.id))
  ];
  if (baseCatalog.length === 0) baseCatalog = SEED_DATA.map((raw) => new IDU(raw));
  reconcileCollectionsAndGuides();
  tiledDeskItems = buildDeskGrid(baseCatalog);

  canvas.setCameraImmediate({ x: 0, y: 0, zoom: 1.0 });
  refreshCanvas();
  syncAccountLifecycleToUi();
  saveSessionNow();
  enqueuePendingAiGallery();
  if (getUfiNodeConfig().nodeUrl || serverConnected) {
    syncGlobalUfiIndex({ silent: true, trigger: 'backup' }).catch(() => {});
  }
  return mergeStats;
}

async function linkLocalContinuityFolder() {
  if (!isWritableDirectoryPickerSupported()) {
    showToast('Tu navegador móvil no permite carpetas fijas; usa "Guardar indice_ad_idu.json" o el APK Android');
    return { ok: false };
  }
  try {
    const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
    if (!handle) return { ok: false };
    const perm = await ensureLocalFolderPermission(handle, { interactive: true });
    if (!perm.granted) {
      showToast('Se requiere permiso de escritura sobre la carpeta elegida para respaldar /JoubiPick/');
      return { ok: false };
    }
    await ensureLocalFolderStructure(handle);
    await saveContinuityDirectoryHandle(handle);
    currentContinuityDirHandle = handle;
    currentContinuityPermission = 'granted';
    saveLocalContinuityConfig({ folderName: handle.name || 'JoubiPick', lastError: '' });
    pushLocalContinuityStateToUi();
    await syncLocalContinuityNow({ silent: false, interactive: true, includeUfiBridge: true });
    return { ok: true };
  } catch (err) {
    if (err?.name === 'AbortError') return { ok: false };
    const msg = err?.message || 'No se pudo vincular la carpeta local';
    saveLocalContinuityConfig({ lastError: msg });
    pushLocalContinuityStateToUi();
    showToast(msg);
    return { ok: false };
  }
}

async function unlinkLocalContinuityFolder() {
  await clearContinuityDirectoryHandle();
  currentContinuityDirHandle = null;
  currentContinuityPermission = 'none';
  saveLocalContinuityConfig({ folderName: '', lastError: '' });
  pushLocalContinuityStateToUi();
  showToast('Carpeta local desvinculada (tus archivos permanecen intactos)');
}

async function backupOriginalToLocalContinuityInBackground(item, file) {
  if (!item?.id || !file) return;
  const cfg = getLocalContinuityConfig();
  if (cfg.autoBackupOriginals === false) return;

  try {
    const nativeFs = isNativeAndroidApp() ? window.Capacitor?.Plugins?.Filesystem : null;
    if (nativeFs?.writeFile) {
      const natRes = await writeOriginalToNativeContinuity({ nativeFs, item, file });
      if (natRes.ok && !natRes.skippedExisting) {
        saveLocalContinuityConfig({
          syncedOriginalsCount: (Number(getLocalContinuityConfig().syncedOriginalsCount) || 0) + 1,
          lastError: ''
        });
        pushLocalContinuityStateToUi();
      }
      return;
    }

    if (!currentContinuityDirHandle) return;
    const perm = await ensureLocalFolderPermission(currentContinuityDirHandle, { interactive: false });
    currentContinuityPermission = perm.state;
    if (!perm.granted) return;

    const res = await writeOriginalToLocalFolder({
      dirHandle: currentContinuityDirHandle,
      item,
      file
    });
    if (res.ok && !res.skippedExisting) {
      saveLocalContinuityConfig({
        syncedOriginalsCount: (Number(getLocalContinuityConfig().syncedOriginalsCount) || 0) + 1,
        lastError: ''
      });
      pushLocalContinuityStateToUi();
    }
  } catch (err) {
    saveLocalContinuityConfig({ lastError: err?.message || 'Error respaldando original en carpeta local' });
    pushLocalContinuityStateToUi();
  }
}

async function syncLocalContinuityNow({ silent = false, interactive = false, includeUfiBridge = true } = {}) {
  const cfg = getLocalContinuityConfig();
  const isNative = isNativeAndroidApp();
  const nativeFs = isNative ? window.Capacitor?.Plugins?.Filesystem : null;

  if (!isNative && !currentContinuityDirHandle) {
    if (silent) return { ok: false, skipped: true };
    const nodeIdentity = await getOrCreateLocalNodeIdentity();
    const payload = buildCloudIndexPayload({
      items: baseCatalog,
      gpIds: Array.from(savedCpIds),
      collections: filterExportableUserCollections(
        loadCommercialCollections(),
        baseCatalog.filter((it) => it?.isUserUpload).map((it) => it.id)
      ),
      nodeId: nodeIdentity.nodeId,
      consent: currentConsent,
      accountActivity: getAccountActivityState(),
      referralAttribution: getReferralAttribution()
    });
    const dl = downloadContinuityIndexFile(payload);
    saveLocalContinuityConfig({
      lastSyncAt: dl.updatedAt,
      lastIndexCount: dl.count,
      lastError: ''
    });
    if (includeUfiBridge && cfg.autoBridgeUfi !== false && (getUfiNodeConfig().nodeUrl || serverConnected)) {
      await runCloudToUfiBridge({
        items: baseCatalog,
        ufiConfig: getUfiNodeConfig(),
        allowRelativeEndpoint: serverConnected,
        getNodeIdentity: getOrCreateLocalNodeIdentity,
        buildFicha: buildPortableFicha,
        signFicha: signPortableFicha,
        publishFicha: publishSignedFichaToUfi,
        saveItem: saveVaultItem
      });
      await syncGlobalUfiIndex({ silent: true, trigger: 'backup' });
    }
    pushLocalContinuityStateToUi();
    showToast(`indice_ad_idu.json generado (${dl.count} UF) · Guárdalo en tu carpeta /JoubiPick/`);
    return { ok: true, count: dl.count };
  }

  if (!isNative && currentContinuityDirHandle) {
    const perm = await ensureLocalFolderPermission(currentContinuityDirHandle, { interactive });
    currentContinuityPermission = perm.state;
    if (!perm.granted) {
      if (!silent) showToast('Autoriza el acceso a tu carpeta /JoubiPick/ para sincronizar');
      pushLocalContinuityStateToUi();
      return { ok: false, needsPermission: true };
    }
  }

  setLocalContinuityBusy(true, 'Sincronizando carpeta /JoubiPick/…');
  pushLocalContinuityStateToUi();
  try {
    const nodeIdentity = await getOrCreateLocalNodeIdentity();
    const payload = buildCloudIndexPayload({
      items: baseCatalog,
      gpIds: Array.from(savedCpIds),
      collections: filterExportableUserCollections(
        loadCommercialCollections(),
        baseCatalog.filter((it) => it?.isUserUpload).map((it) => it.id)
      ),
      nodeId: nodeIdentity.nodeId,
      consent: currentConsent,
      accountActivity: getAccountActivityState(),
      referralAttribution: getReferralAttribution()
    });
    if (!silent && payload.count === 0 && Number(cfg.lastIndexCount || 0) > 0 && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      const proceedZero = window.confirm(
        `Tu galería local tiene 0 UF y tu respaldo anterior en /JoubiPick/ conserva ${cfg.lastIndexCount} UF. ¿Deseas actualizar indice_ad_idu.json a 0 UF para iniciar un lote limpio?`
      );
      if (!proceedZero) {
        setLocalContinuityBusy(false);
        pushLocalContinuityStateToUi();
        showToast('Sincronización cancelada · respaldo previo conservado');
        return { ok: false, cancelled: true };
      }
    }
    const writeRes = isNative && nativeFs?.writeFile
      ? await writeIndexToNativeContinuity({ nativeFs, payload })
      : await writeIndexToLocalFolder({ dirHandle: currentContinuityDirHandle, payload });

    saveLocalContinuityConfig({
      folderName: isNative ? (writeRes.folderLabel || '/Documents/Galeria JoubiPick') : (currentContinuityDirHandle?.name || cfg.folderName),
      lastSyncAt: writeRes.updatedAt,
      lastIndexCount: writeRes.count,
      lastError: ''
    });

    let ufiPublished = 0;
    const ufiCfg = getUfiNodeConfig();
    if (includeUfiBridge && cfg.autoBridgeUfi !== false && (ufiCfg.nodeUrl || serverConnected)) {
      const bridgeRes = await runCloudToUfiBridge({
        items: baseCatalog,
        ufiConfig: ufiCfg,
        allowRelativeEndpoint: serverConnected,
        getNodeIdentity: getOrCreateLocalNodeIdentity,
        buildFicha: buildPortableFicha,
        signFicha: signPortableFicha,
        publishFicha: publishSignedFichaToUfi,
        saveItem: saveVaultItem
      });
      ufiPublished = bridgeRes.published || 0;
      await syncGlobalUfiIndex({ silent: true, trigger: 'backup' });
    }

    setLocalContinuityBusy(false);
    pushLocalContinuityStateToUi();
    if (!silent) {
      const ufiPart = ufiPublished > 0 ? ` · +${ufiPublished} a UFI` : '';
      showToast(`Carpeta /JoubiPick/ sincronizada (${writeRes.count} UF)${ufiPart}`);
    }
    return { ok: true, count: writeRes.count, ufiPublished };
  } catch (err) {
    const msg = err?.message || 'Error al escribir en la carpeta /JoubiPick/';
    saveLocalContinuityConfig({ lastError: msg });
    setLocalContinuityBusy(false);
    pushLocalContinuityStateToUi();
    if (!silent) showToast(msg);
    return { ok: false, error: msg };
  }
}

async function restoreFromLocalContinuity({ file = null } = {}) {
  const isNative = isNativeAndroidApp();
  const nativeFs = isNative ? window.Capacitor?.Plugins?.Filesystem : null;

  setLocalContinuityBusy(true, 'Restaurando desde /JoubiPick/indice_ad_idu.json…');
  pushLocalContinuityStateToUi();
  try {
    let readRes;
    if (file) {
      readRes = await parseContinuityIndexFile(file);
    } else if (isNative && nativeFs?.readFile) {
      readRes = await readIndexFromNativeContinuity({ nativeFs });
    } else if (currentContinuityDirHandle) {
      const perm = await ensureLocalFolderPermission(currentContinuityDirHandle, { interactive: true });
      currentContinuityPermission = perm.state;
      if (!perm.granted) {
        setLocalContinuityBusy(false);
        pushLocalContinuityStateToUi();
        showToast('Se requiere permiso sobre la carpeta /JoubiPick/ para restaurar');
        return { ok: false };
      }
      readRes = await readIndexFromLocalFolder({ dirHandle: currentContinuityDirHandle });
    } else {
      setLocalContinuityBusy(false);
      pushLocalContinuityStateToUi();
      showToast('Selecciona primero el archivo indice_ad_idu.json o vincula la carpeta');
      return { ok: false };
    }

    if (!readRes?.ok) {
      saveLocalContinuityConfig({ lastError: readRes?.notFound ? '' : (readRes?.error || '') });
      setLocalContinuityBusy(false);
      pushLocalContinuityStateToUi();
      showToast(readRes?.error || 'No se encontró indice_ad_idu.json');
      return { ok: false };
    }

    const mergeStats = await applyRestoredContinuityPayload(readRes.payload);
    saveLocalContinuityConfig({
      lastRestoreAt: new Date().toISOString(),
      lastIndexCount: readRes.payload.items?.length || 0,
      lastError: ''
    });
    setLocalContinuityBusy(false);
    pushLocalContinuityStateToUi();
    showToast(`Catálogo restaurado desde carpeta: +${mergeStats.addedCount} nuevas · ${mergeStats.updatedCount} actualizadas`);
    return { ok: true, ...mergeStats };
  } catch (err) {
    const msg = err?.message || 'Error al restaurar indice_ad_idu.json';
    saveLocalContinuityConfig({ lastError: msg });
    setLocalContinuityBusy(false);
    pushLocalContinuityStateToUi();
    showToast(msg);
    return { ok: false, error: msg };
  }
}

let ufiSyncDebounceTimer = null;

function scheduleContinuitySync() {
  if (isDriveSessionActive()) {
    scheduleCloudAndUfiSync();
  }
  const localCfg = getLocalContinuityConfig();
  if (localCfg.autoSyncIndex !== false && (isNativeAndroidApp() || currentContinuityDirHandle)) {
    if (localContinuityDebounceTimer) clearTimeout(localContinuityDebounceTimer);
    localContinuityDebounceTimer = setTimeout(() => {
      localContinuityDebounceTimer = null;
      syncLocalContinuityNow({
        silent: true,
        interactive: false,
        includeUfiBridge: localCfg.autoBridgeUfi !== false
      }).catch(() => {});
    }, 4000);
  }
  if (Boolean(currentConsent?.accepted) && (getUfiNodeConfig().nodeUrl || serverConnected)) {
    if (ufiSyncDebounceTimer) clearTimeout(ufiSyncDebounceTimer);
    ufiSyncDebounceTimer = setTimeout(() => {
      ufiSyncDebounceTimer = null;
      syncGlobalUfiIndex({ silent: true, trigger: 'upload' }).catch(() => {});
    }, 4000);
  }
}

let cloudSyncDebounceTimer = null;

function pushDriveStateToUi() {
  if (!modals) return;
  modals.setState({
    driveConfig: getDriveConfig(),
    driveSyncStatus: getDriveSyncStatus()
  });
  if (modals.activeOverlay === 'vault' && document.activeElement?.id !== 'gdrive-client-id-input') {
    const prevScroll = document.querySelector('.auth-card, .floating-stack')?.scrollTop || 0;
    modals.render();
    const cardEl = document.querySelector('.auth-card, .floating-stack');
    if (cardEl && prevScroll > 0) cardEl.scrollTop = prevScroll;
  }
}

async function ensureActiveDriveAccessToken({ interactive = false } = {}) {
  const existing = getDriveAccessToken();
  if (existing) return existing;
  if (!interactive) return '';
  const cfg = getDriveConfig();
  if (!cfg.clientId) return '';
  const res = await requestDriveAccessToken({ clientId: cfg.clientId, prompt: '' });
  return res.ok ? res.accessToken : '';
}

async function backupOriginalFileToDriveInBackground(item, file) {
  if (!item?.id || !file || !isDriveSessionActive()) return;
  const cfg = getDriveConfig();
  if (cfg.autoBackupOriginals === false) return;
  const accessToken = getDriveAccessToken();
  if (!accessToken) return;

  try {
    let originalsFolderId = cfg.originalsFolderId;
    let rootFolderId = cfg.rootFolderId;
    if (!rootFolderId || !originalsFolderId) {
      const struct = await ensureDriveJoubiPickStructure({ accessToken, config: cfg });
      rootFolderId = struct.rootFolderId;
      originalsFolderId = struct.originalsFolderId;
      saveDriveConfig({ rootFolderId, originalsFolderId });
    }
    const upRes = await uploadOriginalToDrive({
      accessToken,
      originalsFolderId,
      item,
      file
    });
    if (upRes.ok && upRes.fileId) {
      const syncedAt = new Date().toISOString();
      item.sourceMetadata = {
        ...(item.sourceMetadata || {}),
        driveOriginalFileId: upRes.fileId,
        driveSyncedAt: syncedAt
      };
      await saveVaultItem(item);
      if (!upRes.skippedExisting) {
        const latest = getDriveConfig();
        saveDriveConfig({
          syncedOriginalsCount: (Number(latest.syncedOriginalsCount) || 0) + 1,
          lastError: ''
        });
      }
      pushDriveStateToUi();
    }
  } catch (err) {
    saveDriveConfig({ lastError: err?.message || 'Error respaldando original HD en Drive' });
    pushDriveStateToUi();
  }
}

async function syncCloudDriveNow({ silent = false, includeUfiBridge = true } = {}) {
  const cfg = getDriveConfig();
  let accessToken = getDriveAccessToken();
  if (!accessToken && !silent && cfg.clientId) {
    const authRes = await requestDriveAccessToken({ clientId: cfg.clientId, prompt: '' });
    if (authRes.ok) accessToken = authRes.accessToken;
  }
  if (!accessToken) {
    if (!silent) showToast('Conecta Google Drive primero para sincronizar /JoubiPick/');
    return { ok: false, error: 'not_connected' };
  }

  setDriveBusyState(true, 'Sincronizando /JoubiPick/indice_ad_idu.json…');
  pushDriveStateToUi();
  try {
    const struct = await ensureDriveJoubiPickStructure({ accessToken, config: cfg });
    const nodeIdentity = await getOrCreateLocalNodeIdentity();
    const payload = buildCloudIndexPayload({
      items: baseCatalog,
      gpIds: Array.from(savedCpIds),
      collections: filterExportableUserCollections(
        loadCommercialCollections(),
        baseCatalog.filter((it) => it?.isUserUpload).map((it) => it.id)
      ),
      nodeId: nodeIdentity.nodeId,
      consent: currentConsent,
      accountActivity: getAccountActivityState(),
      referralAttribution: getReferralAttribution()
    });
    const idxRes = await syncIndexToDrive({
      accessToken,
      rootFolderId: struct.rootFolderId,
      indexFileId: cfg.indexFileId,
      payload
    });
    saveDriveConfig({
      rootFolderId: struct.rootFolderId,
      originalsFolderId: struct.originalsFolderId,
      indexFileId: idxRes.fileId,
      lastSyncAt: idxRes.updatedAt,
      lastIndexCount: idxRes.count,
      lastError: ''
    });

    let ufiPublished = 0;
    const ufiCfg = getUfiNodeConfig();
    if (includeUfiBridge && cfg.autoBridgeUfi !== false && (ufiCfg.nodeUrl || serverConnected)) {
      const bridgeRes = await runCloudToUfiBridge({
        items: baseCatalog,
        ufiConfig: ufiCfg,
        allowRelativeEndpoint: serverConnected,
        getNodeIdentity: getOrCreateLocalNodeIdentity,
        buildFicha: buildPortableFicha,
        signFicha: signPortableFicha,
        publishFicha: publishSignedFichaToUfi,
        saveItem: saveVaultItem
      });
      ufiPublished = bridgeRes.published || 0;
      await syncGlobalUfiIndex({ silent: true, trigger: 'backup' });
    }

    setDriveBusyState(false);
    pushDriveStateToUi();
    if (!silent) {
      const ufiPart = ufiPublished > 0 ? ` · +${ufiPublished} a UFI` : '';
      showToast(`/JoubiPick/ sincronizado en Google Drive (${idxRes.count} UF)${ufiPart}`);
    }
    return { ok: true, count: idxRes.count, ufiPublished };
  } catch (err) {
    const msg = err?.message || 'Error al sincronizar /JoubiPick/';
    saveDriveConfig({ lastError: msg });
    setDriveBusyState(false);
    pushDriveStateToUi();
    if (!silent) showToast(msg);
    return { ok: false, error: msg };
  }
}

function scheduleCloudAndUfiSync() {
  if (!isDriveSessionActive()) return;
  const cfg = getDriveConfig();
  if (cfg.autoSyncIndex === false) return;
  if (cloudSyncDebounceTimer) clearTimeout(cloudSyncDebounceTimer);
  cloudSyncDebounceTimer = setTimeout(() => {
    cloudSyncDebounceTimer = null;
    syncCloudDriveNow({ silent: true, includeUfiBridge: cfg.autoBridgeUfi !== false }).catch(() => {});
  }, 4000);
}

async function restoreFromGoogleDrive() {
  const accessToken = await ensureActiveDriveAccessToken({ interactive: true });
  if (!accessToken) {
    showToast('Conecta tu cuenta de Google Drive para restaurar /JoubiPick/');
    return { ok: false };
  }

  setDriveBusyState(true, 'Descargando /JoubiPick/indice_ad_idu.json…');
  pushDriveStateToUi();
  try {
    const cfg = getDriveConfig();
    const struct = await ensureDriveJoubiPickStructure({ accessToken, config: cfg });
    const restRes = await restoreIndexFromDrive({
      accessToken,
      rootFolderId: struct.rootFolderId,
      indexFileId: cfg.indexFileId
    });
    if (!restRes.ok) {
      saveDriveConfig({
        rootFolderId: struct.rootFolderId,
        originalsFolderId: struct.originalsFolderId,
        lastError: restRes.notFound ? '' : (restRes.error || '')
      });
      setDriveBusyState(false);
      pushDriveStateToUi();
      showToast(restRes.error || 'No se encontró respaldo en /JoubiPick/');
      return { ok: false };
    }

    const mergeStats = await applyRestoredContinuityPayload(restRes.payload);

    saveDriveConfig({
      rootFolderId: struct.rootFolderId,
      originalsFolderId: struct.originalsFolderId,
      indexFileId: restRes.fileId,
      lastRestoreAt: new Date().toISOString(),
      lastIndexCount: restRes.payload.items?.length || 0,
      lastError: ''
    });

    setDriveBusyState(false);
    pushDriveStateToUi();
    showToast(`Restaurado desde Google Drive: +${mergeStats.addedCount} nuevas · ${mergeStats.updatedCount} actualizadas`);
    return { ok: true, ...mergeStats };
  } catch (err) {
    const msg = err?.message || 'Error al restaurar desde Google Drive';
    saveDriveConfig({ lastError: msg });
    setDriveBusyState(false);
    pushDriveStateToUi();
    showToast(msg);
    return { ok: false, error: msg };
  }
}

let ufiSyncInFlight = false;
let lastUfiSyncAtMs = 0;
let ufiSyncVersionState = { nodeUrl: '', viewerNodeId: '', radiusKm: null, limit: 250, vf: '', va: '' };

async function syncGlobalUfiIndex({ silent = false, trigger = 'manual', force = false } = {}) {
  const decision = shouldRunUfiSync({
    trigger,
    nowMs: Date.now(),
    lastSyncAtMs: lastUfiSyncAtMs,
    inFlight: ufiSyncInFlight,
    force
  });
  if (!decision.run) return;

  const cfg = getUfiNodeConfig();
  if (!cfg.nodeUrl && !serverConnected) {
    ufiGlobalStats = { connected: false, uniqueNodes: 0, totalGlobalAd: baseCatalog.length, nodeUrl: '' };
    modals.setState({ ufiGlobalStats });
    if (!silent) showToast('Configura primero la URL de un nodo UFI para sincronizar globalmente');
    return;
  }

  ufiSyncInFlight = true;
  try {
    const blockMinorsInUfi = Boolean(getPolicyParam('blockMinorsInUfi'));
    const shieldRadiusKm = Number(getPolicyParam('peopleLocalShieldRadiusKm') ?? 50);
    const userDiffusionScope = getUserDiffusionScope();
    let nodeIdentity = null;
    try {
      nodeIdentity = await getOrCreateLocalNodeIdentity();
      if (nodeIdentity?.nodeId) {
        cachedLocalNodeId = nodeIdentity.nodeId;
        modals.setState({ localNodeId: nodeIdentity.nodeId });
      }
    } catch {}

    let publishedCount = 0;
    if (cfg.autoPublish && Boolean(currentConsent?.accepted) && nodeIdentity) {
      try {
        const candidates = baseCatalog.filter(
          (it) =>
            Boolean(it.isUserUpload) &&
            !it.isDerivative &&
            evaluateUfiPublicationEligibility(it, {
              blockMinorsInUfi,
              shieldRadiusKm,
              userDiffusionScope
            }).eligible &&
            (
              !it.sourceMetadata?.publishedToUfiAt ||
              Number(it.sourceMetadata?.publishedUfiMetaVersion || 0) < PORTABLE_FICHA_METADATA_VERSION
            )
        );
        const batch = candidates.slice(0, 150);
        if (batch.length > 0) {
          const signedPairs = [];
          for (const item of batch) {
            const scopedItem = { ...item, diffusionSettings: { ...(item.diffusionSettings || {}), visibilityScope: userDiffusionScope } };
            const portable = buildPortableFicha(scopedItem, { nodeId: nodeIdentity.nodeId });
            const signed = await signPortableFicha(portable, nodeIdentity);
            signedPairs.push({ item, signed });
          }
          const batchRes = await publishSignedFichasBatchToUfi(
            signedPairs.map((p) => p.signed),
            cfg.nodeUrl
          );
          const nowIso = new Date().toISOString();
          for (const pair of signedPairs) {
            if (batchRes.acceptedIds.has(pair.signed.idu)) {
              pair.item.sourceMetadata = {
                ...(pair.item.sourceMetadata || {}),
                publishedToUfiAt: nowIso,
                publishedUfiMetaVersion: PORTABLE_FICHA_METADATA_VERSION
              };
              await saveVaultItem(pair.item);
              publishedCount++;
            }
          }
        }
      } catch {}
    }

    // Publicar colecciones locales propias que aún no estén en el nodo UFI (p.ej. creadas antes de v26)
    let publishedCollectionsCount = 0;
    if (cfg.nodeUrl && nodeIdentity?.nodeId) {
      try {
        const localCols = loadCommercialCollections();
        const pendingCols = localCols.filter((c) => {
          if (!c?.id || c.isSeedGuide || c.isGlobalUfi) return false;
          if (!isCollectionOwnedByNode(c, nodeIdentity.nodeId)) return false;
          const missingNode = !String(c.sponsorNodeId || '').trim();
          const updMs = Date.parse(c.updatedAtIso || c.soldAtIso || c.expiredAtIso || c.createdAtIso || '') || 0;
          const pubMs = Date.parse(c.publishedToUfiAt || '') || 0;
          return missingNode || updMs > pubMs;
        });
        if (pendingCols.length > 0) {
          const publishedMap = new Map();
          await Promise.all(pendingCols.slice(0, 20).map(async (c) => {
            const payload = { ...c, sponsorNodeId: c.sponsorNodeId || nodeIdentity.nodeId };
            const r = await publishUfiCollection(payload, cfg.nodeUrl);
            if (r.success) {
              publishedMap.set(c.id, {
                sponsorNodeId: payload.sponsorNodeId,
                publishedToUfiAt: new Date().toISOString()
              });
            }
          }));
          if (publishedMap.size > 0) {
            publishedCollectionsCount = publishedMap.size;
            const refreshed = loadCommercialCollections().map((c) => (
              publishedMap.has(c?.id) ? { ...c, ...publishedMap.get(c.id) } : c
            ));
            saveMergedCollections(refreshed);
          }
        }
      } catch {}
    }

    const { vf, va } = resolveSyncVersionParams(ufiSyncVersionState, {
      nodeUrl: cfg.nodeUrl,
      viewerNodeId: nodeIdentity?.nodeId || '',
      radiusKm: shieldRadiusKm,
      limit: 250,
      invalidateFeed: publishedCount > 0 || force,
      invalidateAtlas: publishedCollectionsCount > 0 || force
    });

    const syncRes = await fetchGlobalUfiSync(cfg.nodeUrl, {
      limit: 250,
      viewerNodeId: nodeIdentity?.nodeId || '',
      radiusKm: shieldRadiusKm,
      vf,
      va
    });

    if (!syncRes.connected) {
      ufiGlobalStats = { connected: false, uniqueNodes: 0, totalGlobalAd: baseCatalog.length, nodeUrl: cfg.nodeUrl };
      modals.setState({ ufiGlobalStats });
      resolvePendingSharedDeepLinks();
      if (!silent) showToast('No se pudo conectar al nodo UFI configurado');
      return;
    }

    lastUfiSyncAtMs = Date.now();
    ufiSyncVersionState = {
      nodeUrl: cfg.nodeUrl,
      viewerNodeId: nodeIdentity?.nodeId || '',
      radiusKm: shieldRadiusKm,
      limit: 250,
      vf: syncRes.versions?.feed || '',
      va: syncRes.versions?.atlas || ''
    };

    if (!syncRes.atlasUnchanged) {
      if (syncRes.billboardsConnected !== false) {
        globalUfiBillboards = Array.isArray(syncRes.billboards) ? syncRes.billboards : [];
        modals.setState({ globalUfiBillboards });
      }
      if (syncRes.eventsConnected !== false) {
        globalUfiEvents = syncRes.events || [];
        syncBillboardSlides();
        if (mapExplorer.isOpen()) {
          const liveAtlas = buildLiveAtlasData();
          mapExplorer.refreshAtlasData({
            allItems: baseCatalog,
            globalAtlasPoints: globalUfiAtlasPoints,
            localNodeId: nodeIdentity?.nodeId || cachedLocalNodeId || '',
            atlasCollections: liveAtlas.collections,
            atlasEvents: liveAtlas.events
          });
        }
      }
      if (syncRes.collectionsConnected !== false) {
        const colMerge = mergeLocalAndGlobalCollections(
          loadCommercialCollections(),
          syncRes.collections || [],
          nodeIdentity?.nodeId || cachedLocalNodeId || ''
        );
        if (colMerge.addedFromGlobal > 0 || colMerge.updatedFromGlobal > 0) {
          saveMergedCollections(colMerge.merged);
          syncBillboardSlides();
          refreshCanvas();
          syncCollectionBuilderUi();
          if (mapExplorer.isOpen()) {
            const liveAtlas = buildLiveAtlasData();
            mapExplorer.refreshAtlasData({
              allItems: baseCatalog,
              globalAtlasPoints: globalUfiAtlasPoints,
              localNodeId: nodeIdentity?.nodeId || cachedLocalNodeId || '',
              atlasCollections: liveAtlas.collections,
              atlasEvents: liveAtlas.events
            });
          }
          if (modals.isOpen() && (modals.activeOverlay === 'collections' || modals.activeOverlay === 'collectionDetail')) {
            modals.render();
          }
        }
      }
    }

    let addedFromGlobal = 0;
    let uniqueNodesCount = ufiGlobalStats?.uniqueNodes || 0;
    let totalGlobalAdCount = Math.max(Number(syncRes.totalGlobalAd || 0), baseCatalog.length);

    if (!syncRes.feedUnchanged) {
      if (Array.isArray(syncRes.atlasPoints)) {
        globalUfiAtlasPoints = syncRes.atlasPoints;
      }
      const liveGlobalIds = new Set(syncRes.items.map((x) => x?.id || x?.idu).filter(Boolean));
      const prunedLocalBase = baseCatalog.filter((it) => {
        if (it?.isGlobalUfi && !it?.isUserUpload) {
          return liveGlobalIds.has(it.id);
        }
        return true;
      });
      const removedFromFeed = baseCatalog.length - prunedLocalBase.length;

      const mergeRes = mergeLocalAndGlobalCatalog(prunedLocalBase, syncRes.items.map((raw) => new IDU(raw)));
      addedFromGlobal = mergeRes.addedFromGlobal;
      if (removedFromFeed > 0 || mergeRes.addedFromGlobal > 0 || mergeRes.updatedFromGlobal > 0) {
        baseCatalog = mergeRes.merged;
        tiledDeskItems = buildDeskGrid(baseCatalog);
        refreshCanvas();
      }
      if (mapExplorer.isOpen()) {
        const liveAtlas = buildLiveAtlasData();
        mapExplorer.refreshAtlasData({
          allItems: baseCatalog,
          globalAtlasPoints: globalUfiAtlasPoints,
          localNodeId: nodeIdentity?.nodeId || cachedLocalNodeId || '',
          atlasCollections: liveAtlas.collections,
          atlasEvents: liveAtlas.events
        });
      }
      uniqueNodesCount = Math.max(syncRes.uniqueNodes, mergeRes.globalNodesCount);
      totalGlobalAdCount = Math.max(syncRes.totalGlobalAd, mergeRes.globalTotalCount);
      syncAccountLifecycleToUi();
    }

    ufiGlobalStats = {
      connected: true,
      uniqueNodes: uniqueNodesCount,
      totalGlobalAd: totalGlobalAdCount,
      nodeUrl: cfg.nodeUrl
    };
    modals.setState({ ufiGlobalStats });
    resolvePendingSharedDeepLinks();

    // Alerta automática de escala Fase 4 (Ajustes #1 D1 índice invertido + #3 R2 miniaturas)
    try {
      const totalAd = Math.max(baseCatalog.length, Number(ufiGlobalStats.totalGlobalAd || 0));
      const nodes = Number(ufiGlobalStats.uniqueNodes || 0);
      const level = (totalAd >= 4000 || nodes >= 50)
        ? 'critical'
        : ((totalAd >= 2000 || nodes >= 15) ? 'warning' : 'ok');
      const seenKey = 'joubipick_ufi_scale_alert_level_v1';
      const prevLevel = localStorage.getItem(seenKey) || 'ok';
      if (level !== 'ok' && level !== prevLevel) {
        localStorage.setItem(seenKey, level);
        const msg = level === 'critical'
          ? `Alerta Fase 4 (${totalAd.toLocaleString('es')} AD · ${nodes} nodos): activar índice invertido D1 y miniaturas R2.`
          : `Aviso de escala (${totalAd.toLocaleString('es')} AD · ${nodes} nodos): conviene preparar Ajustes #1 y #3 (D1 + R2).`;
        showToast(msg);
      }
    } catch {}

    if (trigger === 'home' && addedFromGlobal > 0) {
      showToast(`+${addedFromGlobal} fotos nuevas del UFI`);
    } else if (!silent) {
      const pubPart = publishedCount > 0 ? ` · ${publishedCount} publicadas` : '';
      const statusPart = syncRes.feedUnchanged
        ? `Índice UFI al día (${ufiGlobalStats.uniqueNodes} nodos)`
        : `Índice UFI sincronizado: +${addedFromGlobal} UF globales (${ufiGlobalStats.uniqueNodes} nodos)`;
      showToast(`${statusPart}${pubPart}`);
    }
  } finally {
    ufiSyncInFlight = false;
  }
}

let appUpdateState = null;
let updateCheckInFlight = false;
let lastUpdateCheckMs = 0;
let uploadInProgress = false;
let swRegistrationRef = null;
let swWaitingWorker = null;

const appUpdatePillEl = document.getElementById('app-update-pill');
const aupLabelEl = document.getElementById('aup-label');
const aupActionBtnEl = document.getElementById('aup-action-btn');
const aupHelpBtnEl = document.getElementById('aup-help-btn');
const aupDismissBtnEl = document.getElementById('aup-dismiss-btn');

function syncAppUpdatePill() {
  if (!appUpdatePillEl) return;
  const show = Boolean(
    appUpdateState?.updateAvailable &&
    !uploadInProgress &&
    !isUpdateVersionDismissed(appUpdateState.versionKey)
  );
  appUpdatePillEl.classList.toggle('is-hidden', !show);
  if (!show) return;
  const isApk = appUpdateState.channel === 'apk';
  if (aupLabelEl) {
    aupLabelEl.textContent = appUpdateState.latestVersion
      ? (isApk ? `APK ${appUpdateState.latestVersion} lista` : `Mejora ${appUpdateState.latestVersion} lista`)
      : 'Nueva mejora lista';
  }
  if (aupActionBtnEl) {
    aupActionBtnEl.textContent = isApk ? 'Descargar' : 'Actualizar';
  }
}

function setAppUpdateState(nextState, { forceShow = false } = {}) {
  appUpdateState = nextState;
  modals.setState({ appUpdateState });
  if (forceShow && appUpdatePillEl && nextState?.updateAvailable && !uploadInProgress) {
    appUpdatePillEl.classList.remove('is-hidden');
  } else {
    syncAppUpdatePill();
  }
}

async function applyAppUpdateAction() {
  if (appUpdateState?.channel === 'apk') {
    const targetUrl = appUpdateState.apkUrl || APK_PUBLIC_DOWNLOAD_URL;
    window.open(targetUrl, '_blank', 'noopener,noreferrer');
    return;
  }
  if (swWaitingWorker) {
    try {
      swWaitingWorker.postMessage({ type: 'SKIP_WAITING' });
    } catch {}
  }
  try {
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('joubipick-')).map((k) => caches.delete(k)));
    }
  } catch {}
  window.location.reload();
}

async function fetchManifestJson(url, timeoutMs = 4000) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      ...(controller ? { signal: controller.signal } : {})
    });
    if (!res || !res.ok) return null;
    const data = await res.json().catch(() => null);
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function checkForAppUpdate({ trigger = 'boot', silent = true } = {}) {
  const nowMs = Date.now();
  if (!shouldCheckAppUpdate({ trigger, nowMs, lastCheckAtMs: lastUpdateCheckMs, inFlight: updateCheckInFlight })) {
    return appUpdateState;
  }
  updateCheckInFlight = true;
  lastUpdateCheckMs = nowMs;
  try {
    const isNative = isNativeAndroidApp();
    if (!isNative && swRegistrationRef && typeof swRegistrationRef.update === 'function') {
      swRegistrationRef.update().catch(() => {});
    }
    let remote = null;
    if (isNative) {
      const results = await Promise.allSettled([
        fetchManifestJson(`${UPDATE_MANIFEST_PUBLIC_URL}?t=${nowMs}`),
        fetchManifestJson(`${UPDATE_MANIFEST_FALLBACK_URL}?t=${nowMs}`)
      ]);
      const validManifests = results
        .filter((r) => r.status === 'fulfilled' && r.value)
        .map((r) => r.value);
      remote = selectNewestRemoteManifest(validManifests, { isNativeAndroid: true });
    } else {
      remote = await fetchManifestJson(`./version.json?t=${nowMs}`);
    }
    if (!remote) {
      if (!silent) showToast('No se pudo comprobar mejoras en este momento');
      return appUpdateState;
    }
    const evaluated = evaluateRemoteUpdate(remote, {
      currentPwaVersion: CURRENT_PWA_VERSION,
      currentApkVersionCode: CURRENT_APK_VERSION_CODE,
      currentApkVersionName: CURRENT_APK_VERSION_NAME,
      isNativeAndroid: isNative
    });
    setAppUpdateState(evaluated, { forceShow: trigger === 'manual' && evaluated.updateAvailable });
    if (!silent) {
      if (evaluated.updateAvailable) {
        showToast(
          evaluated.channel === 'apk'
            ? `Nueva versión Android ${evaluated.latestVersion} disponible`
            : `Nueva mejora ${evaluated.latestVersion} disponible · Toca Actualizar`
        );
      } else {
        showToast(`Ya tienes la versión más reciente (${evaluated.currentVersion})`);
      }
    }
    return evaluated;
  } catch {
    if (!silent) showToast('Sin conexión para comprobar mejoras');
    return appUpdateState;
  } finally {
    updateCheckInFlight = false;
  }
}

aupActionBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  applyAppUpdateAction();
});
aupHelpBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  modals.open('updateGuide');
});
aupDismissBtnEl?.addEventListener('click', (e) => {
  e.stopPropagation();
  if (appUpdateState?.versionKey) {
    dismissUpdateVersion(appUpdateState.versionKey);
  }
  syncAppUpdatePill();
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    checkForAppUpdate({ trigger: 'visibility', silent: true }).catch(() => {});
  }
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    if (import.meta.env.DEV) {
      navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => {});
    } else {
      const hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        swRegistrationRef = reg;
        if (reg.waiting && hadController) {
          swWaitingWorker = reg.waiting;
          setAppUpdateState({
            updateAvailable: true,
            channel: 'pwa',
            currentVersion: CURRENT_PWA_VERSION,
            latestVersion: 'nueva',
            versionKey: `pwa:waiting:${Date.now()}`,
            apkUrl: APK_PUBLIC_DOWNLOAD_URL,
            notes: 'Hay una mejora lista para aplicar en un clic.'
          });
        }
        reg.addEventListener('updatefound', () => {
          const worker = reg.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && hadController) {
              swWaitingWorker = worker;
              checkForAppUpdate({ trigger: 'boot', silent: true }).catch(() => {});
            }
          });
        });
      }).catch(() => {});

      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController && !appUpdateState?.updateAvailable) {
          setAppUpdateState({
            updateAvailable: true,
            channel: 'pwa',
            currentVersion: CURRENT_PWA_VERSION,
            latestVersion: 'nueva',
            versionKey: 'pwa:controllerchange',
            apkUrl: APK_PUBLIC_DOWNLOAD_URL,
            notes: 'Recarga para activar las últimas mejoras de JoubiPick.'
          });
        }
      });
    }
  });
}

bootstrap();
checkForAppUpdate({ trigger: 'boot', silent: true }).catch(() => {});
