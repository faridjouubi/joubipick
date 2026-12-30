/**
 * Gestor Unificado de Capas Flotantes Material Design 3 (v3.1)
 */
import {
  startVoiceKeywordCapture,
  isVoiceSearchSupported,
  extractContentKeywordsFromSpeech,
  isNonContentWord,
  isHashOrGarbageToken
} from '../services/speechSearch.js';
import { getOrCreateLocalNodeIdentity, buildPortableFicha, signPortableFicha } from '../services/signedFicha.js';
import {
  CIP_DEVELOPED_BY,
  issueSignedIduCertificate,
  verifySignedCertificateBundle,
  downloadSignedCertificateJson,
  downloadSignedCertificatePng
} from '../services/iduCertificate.js';
import {
  getUfiNodeConfig,
  fetchCipAnalyticsHistoryFromUfi,
  captureCipAnalyticsSnapshotOnUfi
} from '../services/ufiIndex.js';
import { t, getLang, setLang, SUPPORTED_LANGS, formatNumber, formatPercent, formatDate, getSpeechLocale } from '../i18n/index.js';
import { isSoundEnabled, setSoundEnabled, playUiSound } from '../services/soundEngine.js';
import { translateCanonicalTag } from '../i18n/tagGlossary.js';
import {
  ANALYTICS_OTHER_REGION_KEY,
  buildUserPortfolioAnalytics,
  buildOpportunityRadarAnalytics,
  buildCommercialAnalytics,
  buildCipSystemAnalytics,
  buildVerifiableAnalyticsExport
} from '../domain/analyticsEngine.js';
import {
  renderSegmentedBarSvg,
  renderHorizontalBarsSvg,
  renderSparklineSvg,
  renderProgressRingSvg,
  renderProvenanceBadge
} from './analyticsCharts.js';
import { isGenericFillerWord, classifyImageQualityTier, formatImageDimensionsLine } from '../services/deviceVault.js';
import { getNonPhotoWarningMeta } from '../domain/mediaIntegrity.js';
import { formatDisplayTitle, normalizeContestSlideForModal } from '../domain/shortLinks.js';
import {
  CONTEST_COVER_MAX_BYTES,
  estimateDataUrlBytes,
  sanitizeContestCoverImage,
  isSafeCoverCandidateItem,
  resolveContestCover,
  getContestKindAccent,
  clampCarouselIndex,
  stepCarouselIndex,
  formatShortNodeId,
  formatContestPrizeSummary,
  isContestOrganizer,
  evaluateContestCloseAction
} from '../domain/contestPolicy.js';
import {
  BILLBOARD_PAID_KINDS,
  validateBillboardLinkUrl,
  computeBillboardExpiresAtIso,
  mergeLocalAndGlobalBillboards
} from '../domain/billboardPolicy.js';
import {
  DEFAULT_DATE_FILTER,
  DATE_PRESET_OPTIONS,
  normalizeDateFilter,
  isDateFilterActive,
  matchesDateFilter,
  formatDateFilterSummary,
  toLocalDateKey
} from '../domain/dateFilter.js';
import {
  EVENTS_CONFIG_KEY,
  getBillboardSettings,
  saveBillboardSettings,
  getBillboardMetrics,
  recordBillboardClick,
  formatMetricsReport,
  evaluateDestinationTrust,
  buildContestComparativeRanking,
  downloadShareStoryCardPng
} from '../services/billboardEngine.js';

import {
  PROFILE_RANK,
  PROFILE_LABELS,
  GOVERNANCE_ROLES,
  evaluateFeatureAccess,
  getProfileVerificationState,
  saveProfileVerification,
  isProfileTestModeEnabled,
  setProfileTestMode,
  getGovernanceRole,
  setGovernanceRole,
  canDownloadIntroSlides,
  hasAuditorPrivateKeyConfigured,
  unlockAuditorEditMode,
  lockAuditorEditMode,
  isAuditorEditUnlocked,
  canAccessMasterCounter,
  canEditGovernancePolicy,
  isProfileTestModeAllowed
} from '../domain/profileAccess.js';
import {
  OWNER_EMAIL,
  OWNER_PUBLIC_KEY_JWK,
  POLICY_PARAM_SPECS,
  generateGovernanceKeyFile,
  buildPublicKeyShare,
  unlockGovernanceWithKeyFile,
  getGovernanceSession,
  lockGovernanceSession,
  signPlatformPolicy,
  applySignedPolicy,
  getActivePolicy,
  buildPolicyDownloadJson,
  normalizePublicJwk,
  computeKeyId,
  getPolicyParam,
  isOwnerSessionActive,
  signGovernanceAction
} from '../domain/ownerGovernance.js';
import {
  getAccountActivityState,
  evaluateAccountInactivity,
  evaluateProfileUpgradeEligibility,
  ACCOUNT_STATE_LABELS
} from '../domain/accountLifecycle.js';
import {
  buildReferralShareUrl,
  buildReferralInviteMessage
} from '../domain/referrals.js';
import {
  CURRENT_PWA_VERSION,
  CURRENT_APK_VERSION_NAME,
  detectUpdatePlatform,
  getUpdateInstructionsForPlatform
} from '../domain/appUpdatePolicy.js';
import {
  DIFFUSION_SCOPES,
  getUserDiffusionScope,
  setUserDiffusionScope,
  evaluateUfiPublicationEligibility
} from '../domain/ufiPrivacyPolicy.js';
import {
  TRANSFER_POLICIES,
  POLICY_LABELS,
  getDataTransferPolicy,
  saveDataTransferPolicy,
  getMasterDataCounter,
  requestDataTransferAuthorization,
  getTransferButtonState,
  resolveDataTransferRequest
} from '../services/dataTransferControl.js';
import { downloadAllIntroSlidesPng } from './introPresentation.js';
import { renderInlineIcon, renderCircularIcon, DIMENSION_META, DIMENSION_ORDER, renderDimIcon, CIP_ATTRIBUTION_LONG } from './icons.js';
import { buildNotificationsAndNewsFeed, markNotificationsRead } from '../services/notificationsFeed.js';
import {
  isVisualGuideEnabled,
  setVisualGuideEnabled,
  computeActiveGuideCue,
  applyGuideCueDom
} from '../domain/setupGuide.js';
import { buildAtomicTaxonomySummary, filterAiHubAdItems, isSvgPlaceholderThumbnail } from '../services/aiVision.js';
import {
  buildCollectionActionConfirmation,
  buildIndividualLicenseConfirmation,
  buildClearGalleryConfirmation
} from '../domain/purchaseConfirmation.js';
import {
  evaluatePhotoRemovalEligibility,
  collectRemovableBlockedItems,
  buildRemoveSinglePhotoConfirmation,
  buildCleanBlockedPhotosConfirmation
} from '../domain/photoRemovalPolicy.js';
import { paymentService } from '../services/payments.js';
import {
  PAYMENT_NETWORKS,
  MIN_PP_TOPUP_USDT,
  evaluateEscrowRequirement,
  validateTopUpRequest,
  validateWithdrawRequest
} from '../domain/paymentsPolicy.js';
import {
  PICK_DIMENSIONS,
  extractFocalItemTerms,
  buildPickTermCatalog,
  filterAndSortPickTerms,
  formatHumanFocalLabel
} from '../domain/pickEngine.js';
import { evaluateSearchCollectionSuggestion } from '../domain/collectionSuggestion.js';
import {
  COLLECTION_LICENSE_LABELS,
  MAX_THIRD_PARTY_COLLECTION_DAYS,
  MAX_OWN_COLLECTION_DAYS,
  loadCommercialCollections,
  evaluateCollectionEligibility,
  computeCollectionEconomics,
  computeMarginalProtocolCommission,
  computeNextNegotiationAmount,
  createCommercialCollection,
  submitCollectionOffer,
  respondToCollectionOffer,
  completeCollectionSale,
  findActiveCollectionForItem,
  buildActiveCollectionIndex,
  isCollectionOwnedByNode
} from '../services/collectionsEngine.js';
import {
  createNavSnapshot,
  pushNavHistory,
  popNavHistory,
  getTopBackButtonState
} from '../domain/navHistory.js';

const TOP_MENU_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';
const TOP_PLAY_BACK_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.2 5.4c.72-.44 1.65.08 1.65.93v11.34c0 .85-.93 1.37-1.65.93L6.68 12.93a1.08 1.08 0 0 1 0-1.86L16.2 5.4Z"/></svg>';

export class ModalManager {
  constructor({
    floatingLayer,
    btnMenu,
    btnTopBack,
    btnEntry,
    btnPick,
    btnProfile,
    onSearchText,
    onSelectGeo,
    onOpenMap,
    onApplyTags,
    onTogglePonderDimension,
    onResetPonderDimensions,
    onResetFilters,
    onFilterMyGallery,
    onFilterCollectionsMode,
    onSetDateFilter,
    onOpenCertificate,
    onSelectLicense,
    onOpenAtlas,
    onLaunchSuggestedCollection,
    onInspectCenter,
    onInspectCenterAd,
    onAnalyzeItemWithAi,
    onSaveAiConfig,
    onToggleAiQueue,
    onUploadClick,
    onCameraClick,
    onToggleSavedCp,
    isSavedInCp,
    onShareIdu,
    onShareCp,
    onShareContest,
    onParticipateContest,
    onNominateOwnUfToContest,
    onContestClosed,
    onFocusContestInMosaic,
    onShareApp,
    onShareIntroSlides,
    onShareEconomySlides,
    onSharePonderSlides,
    onShareEqualizer,
    onProfileChange,
    onDowngradeToPI,
    onReactivateAccount,
    onShowToast,
    onApproveConsent,
    onExportVaultBackup,
    onImportVaultBackup,
    onSyncUfiNode,
    onNavigateCardItem,
    onBillboardConfigChange,
    onSyncNotifFab,
    onOpenIntroPresentation,
    onOpenEconomyPresentation,
    onOpenPonderPresentation,
    onOpenEconomyEqualizer,
    onApplyAppUpdate,
    onCheckAppUpdate,
    onDownloadIntroSlidesPng,
    onDownloadEconomySlidesPng,
    onDownloadPonderSlidesPng,
    onPurgePlaceholderItems,
    onDeleteOwnPhoto,
    onCleanBlockedPhotos,
    onClearUserBatch,
    onSaveCameraConfig,
    onLinkDirectory,
    onSyncLinkedDirectory,
    onStartCollectionBuilder,
    onExitCollectionBuilder,
    onCollectionsUpdated,
    onFocusCollectionInMosaic,
    onConnectGoogleDrive,
    onDisconnectGoogleDrive,
    onSyncGoogleDriveNow,
    onRestoreFromGoogleDrive,
    onSaveGoogleDriveConfig,
    onLinkLocalContinuityFolder,
    onUnlinkLocalContinuityFolder,
    onSyncLocalContinuityNow,
    onRestoreLocalContinuity,
    onSaveLocalContinuityConfig,
    onInstallShortcut,
    adAccessPoints = null
  }) {
    this.floatingLayer = floatingLayer;
    this.btnMenu = btnMenu;
    this.btnTopBack = btnTopBack || (typeof document !== 'undefined' ? document.getElementById('btn-top-back') : null);
    this.btnEntry = btnEntry;
    this.btnPick = btnPick;
    this.btnProfile = btnProfile;

    this.onSearchText = onSearchText;
    this.onSelectGeo = onSelectGeo;
    this.onOpenMap = onOpenMap;
    this.onApplyTags = onApplyTags;
    this.onTogglePonderDimension = onTogglePonderDimension;
    this.onResetPonderDimensions = onResetPonderDimensions;
    this.onResetFilters = onResetFilters;
    this.onFilterMyGallery = onFilterMyGallery;
    this.onFilterCollectionsMode = onFilterCollectionsMode;
    this.onSetDateFilter = onSetDateFilter;
    this.onOpenCertificate = onOpenCertificate;
    this.onSelectLicense = onSelectLicense;
    this.onOpenAtlas = onOpenAtlas;
    this.onLaunchSuggestedCollection = onLaunchSuggestedCollection;
    this.onInspectCenter = onInspectCenter;
    this.onInspectCenterAd = onInspectCenterAd;
    this.onAnalyzeItemWithAi = onAnalyzeItemWithAi;
    this.onSaveAiConfig = onSaveAiConfig;
    this.onToggleAiQueue = onToggleAiQueue;
    this.onUploadClick = onUploadClick;
    this.onCameraClick = onCameraClick;
    this.onToggleSavedCp = onToggleSavedCp;
    this.isSavedInCp = isSavedInCp;
    this.onShareIdu = onShareIdu;
    this.onShareCp = onShareCp;
    this.onShareContest = onShareContest;
    this.onParticipateContest = onParticipateContest;
    this.onNominateOwnUfToContest = onNominateOwnUfToContest;
    this.onContestClosed = onContestClosed;
    this.onFocusContestInMosaic = onFocusContestInMosaic;
    this.onShareApp = onShareApp;
    this.onShareIntroSlides = onShareIntroSlides;
    this.onShareEconomySlides = onShareEconomySlides;
    this.onSharePonderSlides = onSharePonderSlides;
    this.onShareEqualizer = onShareEqualizer;
    this.onProfileChange = onProfileChange;
    this.onDowngradeToPI = onDowngradeToPI;
    this.onReactivateAccount = onReactivateAccount;
    this.onShowToast = onShowToast;
    this.onApproveConsent = onApproveConsent;
    this.onExportVaultBackup = onExportVaultBackup;
    this.onImportVaultBackup = onImportVaultBackup;
    this.onSyncUfiNode = onSyncUfiNode;
    this.onNavigateCardItem = onNavigateCardItem;
    this.onBillboardConfigChange = onBillboardConfigChange;
    this.onSyncNotifFab = onSyncNotifFab;
    this.onOpenIntroPresentation = onOpenIntroPresentation;
    this.onOpenEconomyPresentation = onOpenEconomyPresentation;
    this.onOpenPonderPresentation = onOpenPonderPresentation;
    this.onOpenEconomyEqualizer = onOpenEconomyEqualizer;
    this.onApplyAppUpdate = onApplyAppUpdate;
    this.onCheckAppUpdate = onCheckAppUpdate;
    this.onDownloadIntroSlidesPng = onDownloadIntroSlidesPng;
    this.onDownloadEconomySlidesPng = onDownloadEconomySlidesPng;
    this.onDownloadPonderSlidesPng = onDownloadPonderSlidesPng;
    this.onPurgePlaceholderItems = onPurgePlaceholderItems;
    this.onDeleteOwnPhoto = onDeleteOwnPhoto;
    this.onCleanBlockedPhotos = onCleanBlockedPhotos;
    this.onClearUserBatch = onClearUserBatch;
    this.onSaveCameraConfig = onSaveCameraConfig;
    this.onLinkDirectory = onLinkDirectory;
    this.onSyncLinkedDirectory = onSyncLinkedDirectory;
    this.onStartCollectionBuilder = onStartCollectionBuilder;
    this.onExitCollectionBuilder = onExitCollectionBuilder;
    this.onCollectionsUpdated = onCollectionsUpdated;
    this.onFocusCollectionInMosaic = onFocusCollectionInMosaic;
    this.onConnectGoogleDrive = onConnectGoogleDrive;
    this.onDisconnectGoogleDrive = onDisconnectGoogleDrive;
    this.onSyncGoogleDriveNow = onSyncGoogleDriveNow;
    this.onRestoreFromGoogleDrive = onRestoreFromGoogleDrive;
    this.onSaveGoogleDriveConfig = onSaveGoogleDriveConfig;
    this.onLinkLocalContinuityFolder = onLinkLocalContinuityFolder;
    this.onUnlinkLocalContinuityFolder = onUnlinkLocalContinuityFolder;
    this.onSyncLocalContinuityNow = onSyncLocalContinuityNow;
    this.onRestoreLocalContinuity = onRestoreLocalContinuity;
    this.onSaveLocalContinuityConfig = onSaveLocalContinuityConfig;
    this.onInstallShortcut = onInstallShortcut;

    this.activeOverlay = null; // null | 'menu' | 'entrada' | 'pick' | '6d' | 'adDetail' | 'notif' | 'notifCenter' | 'account' | 'share' | 'auth' | 'vault'
    this.navHistory = [];
    this._lastTopBackIcon = 'menu';
    this.catalogKindFilter = 'Todos';
    this.catalogCarouselIndex = 0;
    this.pendingDowngradeConfirm = false;
    this.notifCenterTab = 'notifs';
    this.adReturnOverlay = null;
    this.adAccessPoints = {
      vault: true,
      card6d: true,
      menu: true,
      ...(adAccessPoints || {})
    };
    this.expandedBoxId = null;
    this.authDetailsOpen = false;
    this.commercialTab = 'topup';
    this.payState = {
      loaded: false,
      loading: false,
      config: null,
      account: null,
      escrows: [],
      deposits: [],
      withdrawals: [],
      history: [],
      adminQueue: [],
      error: ''
    };
    this.payForm = {
      chain: 'polygon',
      token: 'USDT',
      amountUsd: String(MIN_PP_TOPUP_USDT),
      txHash: '',
      wdChain: 'polygon',
      wdToken: 'USDT',
      wdAmountUsd: String(Number(getPolicyParam('withdrawMinUsdt') ?? 20)),
      wdAddress: ''
    };
    this.vaultCameraOpen = false;
    this.vaultCameraDirty = false;
    this.vaultBackupOpen = false;
    this._guideDomState = { el: null, sig: null };
    this.vaultCloudOpen = false;
    this.vaultLocalCloudCfgOpen = false;
    this.vaultOAuthDriveOpen = false;
    this.installGuideOpen = false;
    this.aiHubTab = 'engine';
    this.guideTab = 'explorar';
    this.aiHubAdFilter = 'all';
    this.aiHubTagScope = 'user';
    this.activeCollectionId = null;
    this.pendingConfirm = null;
    this.pendingCollectionItems = [];
    this.pendingCollectionSuggestedTitle = '';
    this.collectionsFilter = 'all';
    this.collectionsVisibleCount = 20;
    this.pickScrollTop = 0;
    this.pickScope = 'focal';
    this.pickSortMode = 'relevant';
    this.pickDimFilter = 'all';
    this.pickFilterQuery = '';
    this.pickShowAllPopular = false;
    this.currentCardItem = null;
    this.sharePayload = null;
    this.voiceState = {
      listening: false,
      transcript: '',
      interim: '',
      error: '',
      recognition: null
    };
    this.userProfile = 'PI';
    this.state = {
      allItems: [],
      activeItems: [],
      activeUniqueCount: 0,
      selectedTerms: new Set(),
      textQuery: '',
      selectedGeo: '',
      gpCount: 0,
      userUploadCount: 0,
      consent: null,
      vaultInfo: null,
      cameraConfig: null,
      geoStatus: null,
      linkedDirStatus: null,
      dirPickerSupported: false,
      serverConnected: false
    };

    this.floatingLayer?.addEventListener('click', (e) => {
      if (e.target === this.floatingLayer || e.target.classList.contains('floating-stack')) {
        this.close();
      }
    });

    window.addEventListener('keydown', (e) => {
      if (this.activeOverlay !== '6d' && this.activeOverlay !== 'adDetail') return;
      const tag = String(document.activeElement?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        this.stepCardItem(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this.stepCardItem(-1);
      }
    });
  }

  getCardNavigationContext(item) {
    const rawPool = Array.isArray(this.state.orderedPool) && this.state.orderedPool.length > 0
      ? this.state.orderedPool
      : (Array.isArray(this.state.allItems) ? this.state.allItems : []);
    const seen = new Set();
    const list = [];
    for (const it of rawPool) {
      if (!it?.id || seen.has(it.id)) continue;
      seen.add(it.id);
      list.push(it);
    }
    const index = list.findIndex((it) => it.id === item?.id);
    if (index === -1 || list.length <= 1) {
      return { list, index: index === -1 ? 0 : index, total: list.length, prevItem: null, nextItem: null };
    }
    const prevItem = list[(index - 1 + list.length) % list.length];
    const nextItem = list[(index + 1) % list.length];
    return { list, index, total: list.length, prevItem, nextItem };
  }

  stepCardItem(delta) {
    if (this.activeOverlay !== '6d' && this.activeOverlay !== 'adDetail') return;
    if (!this.currentCardItem) return;
    const ctx = this.getCardNavigationContext(this.currentCardItem);
    if (ctx.total <= 1) return;
    const target = delta > 0 ? ctx.nextItem : ctx.prevItem;
    if (!target) return;

    const prevStackScroll = this.floatingLayer?.querySelector('.floating-stack')?.scrollTop || 0;
    const prevAdCardScroll = this.floatingLayer?.querySelector('.jp-detail-card')?.scrollTop || 0;

    this.currentCardItem = target;
    this.pendingConfirm = null;
    this.onNavigateCardItem?.(target);
    this.render();

    const nextStack = this.floatingLayer?.querySelector('.floating-stack');
    const nextAdCard = this.floatingLayer?.querySelector('.jp-detail-card');
    if (nextStack && prevStackScroll > 0) {
      nextStack.scrollTop = Math.min(prevStackScroll, Math.max(0, nextStack.scrollHeight - nextStack.clientHeight));
    }
    if (nextAdCard && prevAdCardScroll > 0) {
      nextAdCard.scrollTop = Math.min(prevAdCardScroll, Math.max(0, nextAdCard.scrollHeight - nextAdCard.clientHeight));
    }
  }

  renderCardNavBar(item) {
    const ctx = this.getCardNavigationContext(item);
    if (ctx.total <= 1) return '';
    return `
      <div class="ficha-nav-bar" role="navigation" aria-label="Navegar fichas del mosaico">
        <button type="button" class="ficha-nav-btn" id="btn-ficha-prev">‹ Anterior</button>
        <span class="ficha-nav-counter">Desliza · ${ctx.index + 1} / ${ctx.total}</span>
        <button type="button" class="ficha-nav-btn" id="btn-ficha-next">Siguiente ›</button>
      </div>
    `;
  }

  attachCardSwipeNavigation(containerEl) {
    if (!containerEl) return;
    document.getElementById('btn-ficha-prev')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.stepCardItem(-1);
    });
    document.getElementById('btn-ficha-next')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.stepCardItem(1);
    });

    let startX = 0;
    let startY = 0;
    let tracking = false;
    containerEl.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
    }, { passive: true });
    containerEl.addEventListener('touchend', (e) => {
      if (!tracking || !e.changedTouches?.length) return;
      tracking = false;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.6) {
        this.stepCardItem(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  isOpen() {
    return this.activeOverlay !== null;
  }

  setState(patch) {
    this.state = { ...this.state, ...patch };
    if (typeof document !== 'undefined' && !this.activeOverlay) {
      this.applyVisualGuideCue();
    }
  }

  captureCurrentSnapshot() {
    return createNavSnapshot({
      mode: this.activeOverlay,
      expandedBoxId: this.expandedBoxId,
      currentCardItem: this.currentCardItem,
      activeCollectionId: this.activeCollectionId,
      adReturnOverlay: this.adReturnOverlay,
      sharePayload: this.sharePayload
    });
  }

  getNavHistoryCopy() {
    return [...this.navHistory];
  }

  _recordBeforeTransition(nextMode, recordHistory = true) {
    if (recordHistory && this.activeOverlay) {
      this.navHistory = pushNavHistory(this.navHistory, this.captureCurrentSnapshot(), nextMode);
    }
  }

  syncTopBackButton({ mapOpen = false } = {}) {
    if (!this.btnTopBack) return;
    const st = getTopBackButtonState({
      mapOpen,
      activeOverlay: this.activeOverlay,
      historyDepth: this.navHistory.length
    });
    this.btnTopBack.classList.toggle('is-back-mode', st.isBackMode);
    this.btnTopBack.setAttribute('aria-label', st.ariaLabel);
    this.btnTopBack.setAttribute('title', st.title);
    this.btnTopBack.dataset.navMode = st.icon;
    if (this._lastTopBackIcon !== st.icon) {
      this.btnTopBack.innerHTML = st.icon === 'play_back' ? TOP_PLAY_BACK_SVG : TOP_MENU_SVG;
      this._lastTopBackIcon = st.icon;
    }
  }

  restoreNavState(snapshot, history = []) {
    if (!snapshot?.mode) {
      this.close();
      return false;
    }
    this.navHistory = Array.isArray(history) ? [...history] : [];
    this.activeOverlay = snapshot.mode;
    this.expandedBoxId = snapshot.expandedBoxId ?? null;
    this.currentCardItem = snapshot.currentCardItem ?? null;
    this.activeCollectionId = snapshot.activeCollectionId ?? null;
    this.adReturnOverlay = snapshot.adReturnOverlay ?? null;
    this.sharePayload = snapshot.sharePayload ?? null;
    this.pendingConfirm = null;
    this.floatingLayer.classList.add('is-active');
    this.syncBarStates();
    this.render();
    return true;
  }

  stepBack() {
    if (!this.activeOverlay) return false;
    const { entry, stack } = popNavHistory(this.navHistory);
    if (entry?.mode) {
      return this.restoreNavState(entry, stack);
    }
    this.close();
    return true;
  }

  syncBarStates() {
    this.btnMenu?.classList.toggle('is-open', this.activeOverlay === 'menu');
    this.btnEntry?.classList.toggle('is-open', this.activeOverlay === 'entrada');
    this.btnPick?.classList.toggle('is-open', this.activeOverlay === 'pick');
    if (this.btnProfile) this.btnProfile.textContent = this.userProfile;
    document.getElementById('collection-focus-bar')?.classList.toggle('is-modal-hidden', Boolean(this.activeOverlay));
    document.getElementById('collection-suggest-pill')?.classList.toggle('is-modal-hidden', Boolean(this.activeOverlay));
    this.syncTopBackButton({ mapOpen: false });
    this.onSyncNotifFab?.();
  }

  stopVoiceCapture() {
    if (this.voiceState?.recognition) {
      try {
        this.voiceState.recognition.abort();
      } catch {
        // ignore abort error
      }
      this.voiceState.recognition = null;
    }
    if (this.voiceState) {
      this.voiceState.listening = false;
      this.voiceState.interim = '';
    }
  }

  close() {
    this.stopVoiceCapture();
    this.pickScrollTop = 0;
    this.pickScope = 'focal';
    this.pickFilterQuery = '';
    this.pickShowAllPopular = false;
    this.activeOverlay = null;
    this.navHistory = [];
    this.adReturnOverlay = null;
    this.expandedBoxId = null;
    this.currentCardItem = null;
    this.pendingConfirm = null;
    this.vaultCameraDirty = false;
    this.installGuideOpen = false;
    this.floatingLayer.classList.remove('is-active');
    this.floatingLayer.innerHTML = '';
    this.syncBarStates();
    this.applyVisualGuideCue();
  }

  /** Configura dinámicamente en qué partes de la app se muestra el acceso al análisis AD completo. */
  setAdAccessPoints(points = {}) {
    this.adAccessPoints = { ...this.adAccessPoints, ...points };
  }

  /** Abre la vista detallada del AD para cualquier UF desde cualquier punto de acceso. */
  openAdDetail(item, returnOverlay = null) {
    if (!item) return;
    this._recordBeforeTransition('adDetail', true);
    this.adReturnOverlay = returnOverlay;
    this.currentCardItem = item;
    this.pendingConfirm = null;
    this.activeOverlay = 'adDetail';
    this.floatingLayer.classList.add('is-active');
    this.syncBarStates();
    this.render();
  }

  open(mode, defaultExpanded = null, item = null) {
    if (this.activeOverlay === mode && mode !== '6d' && mode !== 'adDetail') {
      this.close();
      return;
    }
    this._recordBeforeTransition(mode, true);
    this.activeOverlay = mode;
    this.expandedBoxId = defaultExpanded;
    this.pendingConfirm = null;
    if (item) this.currentCardItem = item;
    this.floatingLayer.classList.add('is-active');
    this.syncBarStates();
    this.render();
  }

  openEntryModal() {
    this.open('entrada');
  }

  openPickModal(items = [], initialItem = null) {
    if (items.length) this.state.activeItems = items;
    if (initialItem) this.open('6d', null, initialItem);
    else this.open('pick');
  }

  hasAccess(requiredList, minProfile) {
    if (minProfile) return PROFILE_RANK[this.userProfile] >= PROFILE_RANK[minProfile];
    return !requiredList || requiredList.includes(this.userProfile);
  }

  openShareModal(payload) {
    this._recordBeforeTransition('share', true);
    this.sharePayload = payload;
    this.activeOverlay = 'share';
    this.floatingLayer.classList.add('is-active');
    this.syncBarStates();
    this.render();
  }

  openCertificateModal(item = null) {
    if (item) this.currentCardItem = item;
    this._recordBeforeTransition('certificate', true);
    this.activeOverlay = 'certificate';
    this.floatingLayer.classList.add('is-active');
    this.syncBarStates();
    this.render();
  }

  render() {
    this.floatingLayer.innerHTML = '';
    if (this.activeOverlay === 'menu') this.renderMenuOverlay();
    else if (this.activeOverlay === 'menuBottom') this.renderBottomMenuOverlay();
    else if (this.activeOverlay === 'commercial') this.renderCommercialModuleOverlay();
    else if (this.activeOverlay === 'eventsConfig') this.renderEventsConfigOverlay();
    else if (this.activeOverlay === 'guide') this.renderGuideOverlay();
    else if (this.activeOverlay === 'rules') this.renderRulesOverlay();
    else if (this.activeOverlay === 'updateGuide') this.renderUpdateGuideOverlay();
    else if (this.activeOverlay === 'about') this.renderAboutOverlay();
    else if (this.activeOverlay === 'entrada') this.renderEntradaOverlay();
    else if (this.activeOverlay === 'pick') this.renderPickOverlay();
    else if (this.activeOverlay === 'notif') this.renderNotifOverlay();
    else if (this.activeOverlay === 'notifCenter') this.renderNotificationsCenterOverlay();
    else if (this.activeOverlay === 'account') this.renderAccountOverlay();
    else if (this.activeOverlay === 'confirmClearGallery') this.renderClearGalleryConfirmOverlay();
    else if (this.activeOverlay === 'confirmCleanBlocked') this.renderCleanBlockedConfirmOverlay();
    else if (this.activeOverlay === 'share') this.renderShareOverlay();
    else if (this.activeOverlay === 'auth') this.renderAuthOverlay();
    else if (this.activeOverlay === 'vault') this.renderVaultOverlay();
    else if (this.activeOverlay === 'aiHub') this.renderAiHubOverlay();
    else if (this.activeOverlay === '6d') this.render6DOverlay();
    else if (this.activeOverlay === 'adDetail') this.renderAdDetailOverlay();
    else if (this.activeOverlay === 'billboardPreview') this.renderBillboardPreviewOverlay();
    else if (this.activeOverlay === 'contestRules') this.renderContestRulesOverlay();
    else if (this.activeOverlay === 'profileUpgrade') this.renderProfileUpgradeOverlay();
    else if (this.activeOverlay === 'dataGovernance') this.renderDataGovernanceOverlay();
    else if (this.activeOverlay === 'collections') this.renderCollectionsOverlay();
    else if (this.activeOverlay === 'collectionCreate') this.renderCollectionCreateOverlay();
    else if (this.activeOverlay === 'collectionDetail') this.renderCollectionDetailOverlay();
    else if (this.activeOverlay === 'dateRange') this.renderDateRangeOverlay();
    else if (this.activeOverlay === 'certificate') this.renderCertificateOverlay();
    else if (this.activeOverlay === 'ownerGovernance') this.renderOwnerGovernanceOverlay();
    else if (this.activeOverlay === 'analytics') this.renderAnalyticsOverlay();
    else if (this.activeOverlay === 'cipAnalytics') this.renderCipAnalyticsOverlay();
    else if (this.activeOverlay === 'installGuide') this.renderInstallGuideOverlay();
    this.applyVisualGuideCue();
  }

  applyVisualGuideCue() {
    if (typeof document === 'undefined') return;

    const aiCfg = this.state.aiConfig || {};
    const aiSt = this.state.aiStatus || {};
    const keyTrimmed = String(aiCfg.apiKey || '').trim();
    const isAiReady = Boolean(aiCfg.enabled && aiCfg.approvedOnce && keyTrimmed.length >= 10);
    const userItems = (this.state.allItems || []).filter(
      (it) => Boolean(it?.isUserUpload) && Boolean(it.thumbnailUrl || it.mediaUrl) && !isSvgPlaceholderThumbnail(it)
    );
    const pendingAiCount = userItems.filter((it) => !it.sourceMetadata?.aiAnalyzedAt).length;

    const cue = computeActiveGuideCue({
      enabled: isVisualGuideEnabled(),
      overlay: this.activeOverlay,
      expandedBoxId: this.expandedBoxId,
      consentAccepted: Boolean(this.state.consent?.accepted),
      legalChecked: document.getElementById('chk-auth-legal')?.checked !== false,
      authAiChecked: Boolean(document.getElementById('chk-auth-ai')?.checked),
      authAiKeyInput: document.getElementById('inp-auth-ai-key')?.value,
      authAiKeyValid: (() => {
        const val = String(document.getElementById('inp-auth-ai-key')?.value || '').trim();
        return val.startsWith('AIza') && val.length >= 20;
      })(),
      userUploadCount: Number(this.state.userUploadCount || userItems.length || 0),
      vaultCameraOpen: Boolean(this.vaultCameraOpen),
      vaultCameraDirty: Boolean(this.vaultCameraDirty),
      vaultBackupOpen: this.vaultBackupOpen,
      vaultOAuthDriveOpen: this.vaultOAuthDriveOpen,
      vaultCloudOpen: this.vaultCloudOpen,
      isNativeApp: Boolean(this.state.isNativeApp),
      writableDirSupported: Boolean(this.state.writableDirSupported),
      localContinuityStatus: this.state.localContinuityStatus,
      driveConfig: this.state.driveConfig,
      driveSyncStatus: this.state.driveSyncStatus,
      driveClientIdInput: document.getElementById('gdrive-client-id-input')?.value,
      aiHubTab: this.aiHubTab,
      aiConfig: aiCfg,
      aiKeyInput: document.getElementById('aihub-key-input')?.value,
      isAiReady,
      pendingAiCount,
      aiRunning: Boolean(aiSt.running),
      upDisplayName: document.getElementById('up-display-name')?.value,
      upContact: document.getElementById('up-contact')?.value,
      upTermsChecked: document.getElementById('up-terms-chk')?.checked !== false,
      upThresholdMet: (() => {
        if (this.activeOverlay !== 'profileUpgrade') return true;
        const targetVal = document.getElementById('up-target-level')?.value || this.profileUpgradeContext?.targetProfile || 'PE';
        const elig = evaluateProfileUpgradeEligibility({
          targetProfile: targetVal,
          validUfCount: Number(this.state.validUserUfCount || 0),
          activeReferralsCount: Number(this.state.referralProgress?.activeCount || 0),
          currentProfile: this.userProfile,
          bypassThresholds: Boolean(isOwnerSessionActive() || isProfileTestModeEnabled())
        });
        return elig.allowed;
      })(),
      upUfMet: (() => {
        if (this.activeOverlay !== 'profileUpgrade') return true;
        const targetVal = document.getElementById('up-target-level')?.value || this.profileUpgradeContext?.targetProfile || 'PE';
        const elig = evaluateProfileUpgradeEligibility({
          targetProfile: targetVal,
          validUfCount: Number(this.state.validUserUfCount || 0),
          activeReferralsCount: Number(this.state.referralProgress?.activeCount || 0),
          currentProfile: this.userProfile,
          bypassThresholds: Boolean(isOwnerSessionActive() || isProfileTestModeEnabled())
        });
        return elig.ufMet;
      })(),
      upReferralsMet: (() => {
        if (this.activeOverlay !== 'profileUpgrade') return true;
        const targetVal = document.getElementById('up-target-level')?.value || this.profileUpgradeContext?.targetProfile || 'PE';
        const elig = evaluateProfileUpgradeEligibility({
          targetProfile: targetVal,
          validUfCount: Number(this.state.validUserUfCount || 0),
          activeReferralsCount: Number(this.state.referralProgress?.activeCount || 0),
          currentProfile: this.userProfile,
          bypassThresholds: Boolean(isOwnerSessionActive() || isProfileTestModeEnabled())
        });
        return elig.referralsMet;
      })(),
      hasUfiSection: Boolean(document.getElementById('ufi-node-url-inp')),
      ufiNodeUrlInput: document.getElementById('ufi-node-url-inp')?.value,
      ufiConnected: Boolean(this.state.ufiGlobalStats?.connected),
      ccTitleInput: document.getElementById('cc-title-input')?.value,
      collectionBuilderActive: Boolean(this.state.collectionBuilderActive),
      collectionSelectedCount: Number(this.state.collectionSelectedCount || 0),
      entryTextInput: document.getElementById('entry-search-input')?.value ?? this.state.textQuery ?? '',
      voiceTermCount: extractContentKeywordsFromSpeech(this.state.textQuery || '').length,
      drFrom: document.getElementById('dr-from-input')?.value || normalizeDateFilter(this.state.dateFilter || DEFAULT_DATE_FILTER).from,
      drTo: document.getElementById('dr-to-input')?.value || normalizeDateFilter(this.state.dateFilter || DEFAULT_DATE_FILTER).to,
      evcfgTitleInput: document.getElementById('evcfg-title')?.value,
      colHasPendingOffer: (() => {
        if (this.activeOverlay !== 'collectionDetail') return false;
        const c = loadCommercialCollections().find((x) => x?.id === this.activeCollectionId);
        return Boolean(c?.status === 'active' && c?.negotiation?.pendingOffer);
      })(),
      colIsSponsorPp: (() => {
        const activeCol = this.activeCollectionId
          ? loadCommercialCollections().find((c) => c?.id === this.activeCollectionId)
          : null;
        if (!activeCol) return this.userProfile === 'PP' || canAccessMasterCounter();
        return isCollectionOwnedByNode(activeCol, this.state.localNodeId)
          || ((this.userProfile === 'PP' || canAccessMasterCounter()) && Boolean(activeCol.isSeedGuide));
      })(),
      ogSessionActive: Boolean(getGovernanceSession()),
      ogIsOwner: getGovernanceSession()?.role === GOVERNANCE_ROLES.OWNER,
      ogHasKeyFile: Boolean(document.getElementById('og-key-file')?.files?.length),
      certVerifyOpen: Boolean(document.getElementById('cert-verify-details')?.open),
      certVerifyInput: document.getElementById('cert-verify-input')?.value
    });

    this._guideDomState = applyGuideCueDom(cue, document, this._guideDomState);
  }

  async runAuthorizedDataTransfer(action, onApproved) {
    const res = await requestDataTransferAuthorization({
      action,
      profile: this.userProfile,
      actorId: `${this.userProfile}:${this.getProfileDisplayName()}`,
      ufCount: this.state.userUploadCount || 0
    });
    if (this.activeOverlay === 'vault') this.render();
    if (res.ok) {
      this.onShowToast?.(`Solicitud ${res.requestId || ''} autorizada (${action === 'import' ? 'Importar' : 'Exportar'} AD)`);
      onApproved?.();
      return;
    }
    this.onShowToast?.(res.reason || 'Solicitud por autorizar por JoubiPick');
  }

  async shareOrCopyReferralLink({ copyOnly = false } = {}) {
    let nodeId = this.state.localNodeId || '';
    if (!nodeId) {
      try {
        const ni = await getOrCreateLocalNodeIdentity();
        nodeId = ni?.nodeId || '';
      } catch {}
    }
    const msg = buildReferralInviteMessage(nodeId);
    const shareUrl = buildReferralShareUrl(nodeId);
    if (!copyOnly && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: msg.title, text: msg.text, url: shareUrl });
        return { ok: true, method: 'share', url: shareUrl };
      } catch (err) {
        if (err?.name === 'AbortError') return { ok: false, cancelled: true };
      }
    }
    let copied = false;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      }
    } catch {}
    if (!copied && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = Boolean(document.execCommand?.('copy'));
        ta.remove();
      } catch {}
    }
    if (copied) {
      this.onShowToast?.('Enlace de invitación copiado');
    } else {
      this.onShowToast?.(`Comparte este enlace: ${shareUrl}`);
    }
    return { ok: copied, method: 'copy', url: shareUrl };
  }

  openProfileUpgrade(targetProfile = 'PE', reason = '') {
    this.profileUpgradeContext = {
      targetProfile: PROFILE_RANK[targetProfile] ? targetProfile : 'PE',
      reason: String(reason || '').trim()
    };
    this.open('profileUpgrade');
  }

  openBillboardPreview(slide) {
    this.activeBillboardSlide = slide || null;
    this.open('billboardPreview');
  }

  openContestRules(slide) {
    this.activeBillboardSlide = slide || null;
    this.open('contestRules');
  }

  ic(name, opts = {}) {
    return renderInlineIcon(name, opts);
  }

  renderFlatIcon(name, colorIndex = 0) {
    return renderCircularIcon(name, colorIndex, 26);
  }

  getProfileDisplayName() {
    try {
      const saved = String(
        localStorage.getItem('joubipick_profile_display_name_v1') ||
        localStorage.getItem('joubipick_profile_name') ||
        ''
      ).trim();
      if (saved) return saved;
    } catch {}
    return this.userProfile === 'PE' ? 'Entidad' : 'Usuario';
  }

  openAiHub(tab = 'engine', adFilter = null) {
    this.aiHubTab = ['engine', 'ad', 'cjt'].includes(tab) ? tab : 'engine';
    if (adFilter && ['all', 'ai', 'pending', 'low', 'opond'].includes(adFilter)) {
      this.aiHubAdFilter = adFilter;
    }
    this.open('aiHub');
  }

  openCollections() {
    this.open('collections');
  }

  openCollectionCreator(items = [], { suggestedTitle = '' } = {}) {
    this.pendingCollectionItems = Array.isArray(items) ? [...items] : [];
    this.pendingCollectionSuggestedTitle = String(suggestedTitle || '').trim();
    this.open('collectionCreate');
  }

  openCollectionDetail(collectionId) {
    this.activeCollectionId = collectionId || null;
    this.pendingConfirm = null;
    this.open('collectionDetail');
  }

  renderVaultOverlay() {
    const userItems = this.state.allItems.filter((it) => Boolean(it.isUserUpload));
    const blockedInfo = collectRemovableBlockedItems(userItems, {
      activeCollections: loadCommercialCollections(),
      blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi'))
    });
    const cfg = this.state.cameraConfig || {
      directToVault: true,
      autoAnalyze6D: true,
      watchNativeFolders: true,
      defaultTags: 'camara, real'
    };

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="auth-card">
        <div class="auth-badge"><span class="jp-btn-ic">${this.ic('folder')}<span>Mi galería · ${userItems.length} foto(s)</span></span></div>
        <div class="auth-title">Mis fotos y cámara</div>
        <div class="auth-lead">
          Elige fotos de tu equipo o toma una ahora. JoubiPick las organiza y describe automáticamente.
        </div>

        <div class="vault-grid-actions">
          <button type="button" class="sub-fn-btn primary-md" id="vault-add-files-btn"><span class="jp-btn-ic">${this.ic('image')}<span>Elegir foto(s)</span></span></button>
          <button type="button" class="sub-fn-btn tonal-md" id="vault-camera-btn"><span class="jp-btn-ic">${this.ic('camera')}<span>Usar cámara</span></span></button>
        </div>

        <button type="button" class="sub-fn-btn" id="vault-add-folder-btn">
          <span class="jp-btn-ic">${this.ic('folder')}<span>${this.state.isNativeApp || this.state.dirPickerSupported ? 'Seleccionar carpeta de fotos' : 'Elegir varias fotos desde carpeta'}</span></span>
          <span style="color:var(--md-primary);font-weight:700;">›</span>
        </button>

        <div style="font-size:11px;color:#5F6368;line-height:1.35;padding:0 2px;">
          ${this.state.isNativeApp
            ? 'Automático en Android: JoubiPick crea y gestiona /Documents/Galeria JoubiPick/ por ti.'
            : (this.state.dirPickerSupported
              ? 'Sin configuración previa: tus fotos se resguardan automáticamente en la bóveda del navegador.'
              : 'En celular web: abre tu carpeta, mantén presionada la 1.ª foto (o toca ⋮ → Seleccionar todo) y pulsa Seleccionar.')}
        </div>

        <button type="button" class="sub-fn-btn" id="vault-geo-btn">
          <span class="jp-btn-ic">${this.ic('pin')}<span>${this.state.geoStatus?.status === 'granted' ? 'Ubicación GPS relativa activa' : (this.state.geoStatus?.status === 'insecure_http' ? 'GPS requiere HTTPS/APK · Fijar ubicación en mapa' : 'Activar ubicación GPS / mapa')}</span></span>
          <span style="color:var(--md-primary);font-weight:700;">›</span>
        </button>

        <button type="button" class="sub-fn-btn" id="vault-toggle-camcfg">
          <span class="jp-btn-ic">${this.ic('settings')}<span>Opciones de cámara</span></span>
          <span style="color:var(--md-primary);font-weight:700;">${this.vaultCameraOpen ? '▴' : '▾'}</span>
        </button>

        ${this.vaultCameraOpen ? `
          <div class="vault-cfg-box">
            <label class="auth-check-row" style="padding:7px 9px;">
              <input type="checkbox" id="chk-cam-direct" ${cfg.directToVault !== false ? 'checked' : ''} />
              <span><strong>Guardar capturas directo en tu galería:</strong> cada foto se agrega sin pasos extra.</span>
            </label>
            <label class="auth-check-row" style="padding:7px 9px;">
              <input type="checkbox" id="chk-cam-6d" ${cfg.autoAnalyze6D !== false ? 'checked' : ''} />
              <span><strong>Análisis automático al instante:</strong> funciona incluso sin internet.</span>
            </label>
            <label class="auth-check-row" style="padding:7px 9px;">
              <input type="checkbox" id="chk-cam-native" ${cfg.watchNativeFolders !== false ? 'checked' : ''} />
              <span><strong>Detectar carpeta de cámara (app Android):</strong> sincroniza nuevas capturas automáticamente.</span>
            </label>
            <button type="button" class="g1-pill-btn" id="btn-save-camcfg" style="align-self:flex-end;">Guardar configuración</button>
          </div>
        ` : ''}

        <button type="button" class="sub-fn-btn" id="vault-open-aihub-btn">
          <span class="jp-btn-ic">${this.ic('ai')}<span>${userItems.length} fotos guardadas · Ver análisis e IA</span></span>
          <span style="color:var(--md-primary);font-weight:700;">›</span>
        </button>

        ${blockedInfo.removable.length > 0 ? `
          <button type="button" class="sub-fn-btn" id="vault-clean-blocked-btn" style="color:#B3261E;background:#FEF2F2;border-color:#F2B8B5;font-weight:700;">
            <span class="jp-btn-ic">${this.ic('shield', { size: 14, color: '#B3261E' })}<span>Limpiar bloqueadas (${blockedInfo.removable.length})</span></span>
            <span style="color:#B3261E;font-weight:700;">›</span>
          </button>
        ` : ''}

        ${(() => {
          const localStPeek = this.state.localContinuityStatus || {};
          const backupPill = this.state.isNativeApp
            ? 'APK auto'
            : (localStPeek.ready && localStPeek.folderName
              ? `Vinculada: ${localStPeek.folderName}`
              : (this.state.driveSyncStatus?.connected ? 'Drive conectado' : 'Opcional'));
          return `
            <button type="button" class="sub-fn-btn" id="vault-toggle-backup-panel">
              <span class="jp-btn-ic">${this.ic('cloud')}<span>Copia de seguridad y cambio de equipo</span></span>
              <span style="display:flex;align-items:center;gap:6px;">
                <span style="background:#F1F3F4;color:#475569;border-radius:999px;padding:2px 7px;font-size:10.5px;font-weight:700;">${this.escAttr(backupPill)}</span>
                <span style="color:var(--md-primary);font-weight:700;">${this.vaultBackupOpen ? '▴' : '▾'}</span>
              </span>
            </button>
          `;
        })()}

        ${this.vaultBackupOpen ? `
          <div style="display:flex;flex-direction:column;gap:8px;padding-top:2px;">
            <button type="button" class="sub-fn-btn" id="vault-link-dir-btn">
              <span class="jp-btn-ic">${this.ic(this.state.isNativeApp || this.state.linkedDirStatus?.linked || !this.state.dirPickerSupported ? 'sync' : 'link')}<span>${this.state.isNativeApp ? 'Sincronizar /Pictures/Galeria JoubiPick' : (this.state.linkedDirStatus?.linked ? `Sincronizar carpeta "${this.state.linkedDirStatus.name}"` : (this.state.dirPickerSupported ? 'Vincular carpeta origen fija' : 'Sincronizar lote (omite duplicados)'))}</span></span>
              <span style="color:var(--md-primary);font-weight:700;">›</span>
            </button>
        ${(() => {
          const localCfg = this.state.localContinuityConfig || {};
          const localSt = this.state.localContinuityStatus || {};
          const isNative = Boolean(this.state.isNativeApp || localSt.mode === 'capacitor-android');
          const fsaSupported = Boolean(this.state.writableDirSupported || localSt.mode === 'fsa-folder');
          const localReady = Boolean(localSt.ready);
          const localBusy = Boolean(localSt.busy);
          const needsPerm = Boolean(localSt.needsPermission);

          let localBadgeText = 'Sin vincular';
          let localBadgeStyle = 'background:#F1F3F4;color:#5F6368;';
          if (isNative) {
            localBadgeText = 'Activa (APK Android)';
            localBadgeStyle = 'background:#E6F4EA;color:#137333;';
          } else if (localReady && localSt.folderName) {
            localBadgeText = needsPerm ? `Permiso pendiente (${localSt.folderName})` : `Vinculada: ${localSt.folderName}`;
            localBadgeStyle = needsPerm ? 'background:#FEF7E0;color:#78350F;' : 'background:#E6F4EA;color:#137333;';
          } else if (!fsaSupported) {
            localBadgeText = 'Modo archivo móvil';
            localBadgeStyle = 'background:#E8F0FE;color:#0B57D0;';
          }

          const localSyncText = localSt.lastSyncAt
            ? `Última sincronización: ${new Date(localSt.lastSyncAt).toLocaleString('es')}`
            : 'Aún sin sincronizar en carpeta local';
          const localOrigCount = Number(localSt.syncedOriginalsCount || 0);
          const localIdxCount = Number(localSt.lastIndexCount || 0);

          let localActionButtons = '';
          if (isNative) {
            localActionButtons = `
              <button type="button" class="sub-fn-btn primary-md" id="vault-local-sync-btn" style="flex:1;justify-content:center;" ${localBusy ? 'disabled' : ''}>
                <span class="jp-btn-ic">${this.ic('sync', { size: 14 })}<span>Sincronizar /JoubiPick/</span></span>
              </button>
              <button type="button" class="sub-fn-btn tonal-md" id="vault-local-restore-btn" style="flex:1;justify-content:center;" ${localBusy ? 'disabled' : ''}>
                <span class="jp-btn-ic">${this.ic('download', { size: 14 })}<span>Restaurar desde carpeta</span></span>
              </button>
            `;
          } else if (fsaSupported) {
            if (!localReady) {
              localActionButtons = `
                <button type="button" class="sub-fn-btn primary-md" id="vault-local-link-btn" style="flex:1;justify-content:center;" ${localBusy ? 'disabled' : ''}>
                  <span class="jp-btn-ic">${this.ic('folder', { size: 14 })}<span>Vincular carpeta /JoubiPick/</span></span>
                </button>
              `;
            } else {
              localActionButtons = `
                <button type="button" class="sub-fn-btn primary-md" id="vault-local-sync-btn" style="flex:1;justify-content:center;" ${localBusy ? 'disabled' : ''}>
                  <span class="jp-btn-ic">${this.ic('sync', { size: 14 })}<span>Sincronizar ahora</span></span>
                </button>
                <button type="button" class="sub-fn-btn tonal-md" id="vault-local-restore-btn" style="flex:1;justify-content:center;" ${localBusy ? 'disabled' : ''}>
                  <span class="jp-btn-ic">${this.ic('download', { size: 14 })}<span>Restaurar desde carpeta</span></span>
                </button>
                <button type="button" class="sub-fn-btn" id="vault-local-unlink-btn" style="width:auto;padding:8px 10px;" ${localBusy ? 'disabled' : ''}>Desvincular</button>
              `;
            }
          } else {
            localActionButtons = `
              <button type="button" class="sub-fn-btn primary-md" id="vault-local-sync-btn" style="flex:1;justify-content:center;" ${localBusy ? 'disabled' : ''}>
                <span class="jp-btn-ic">${this.ic('download', { size: 14 })}<span>Guardar indice_ad_idu.json</span></span>
              </button>
              <button type="button" class="sub-fn-btn tonal-md" id="vault-local-mobile-restore-btn" style="flex:1;justify-content:center;" ${localBusy ? 'disabled' : ''}>
                <span class="jp-btn-ic">${this.ic('upload', { size: 14 })}<span>Restaurar indice_ad_idu.json</span></span>
              </button>
              <input type="file" id="vault-local-restore-file" accept=".json,application/json" style="display:none;" />
            `;
          }

          const driveCfg = this.state.driveConfig || {};
          const driveSt = this.state.driveSyncStatus || {};
          const connected = Boolean(driveSt.connected);
          const busy = Boolean(driveSt.busy);
          const clientIdVal = String(driveCfg.clientId || driveSt.clientId || '').trim();
          const lastSyncText = driveSt.lastSyncAt
            ? `Última sincronización: ${new Date(driveSt.lastSyncAt).toLocaleString('es')}`
            : 'Aún sin sincronizar con tu Google Drive';
          const origCount = Number(driveSt.syncedOriginalsCount || 0);
          const idxCount = Number(driveSt.lastIndexCount || 0);
          const statusBadge = connected
            ? '<span style="background:#E6F4EA;color:#137333;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:700;">Conectado</span>'
            : '<span style="background:#F1F3F4;color:#5F6368;border-radius:999px;padding:2px 8px;font-size:11px;font-weight:700;">Sin conectar</span>';

          return `
            <div style="background:#F8FAFC;border:1px solid #DADCE0;border-radius:14px;padding:11px 12px;display:flex;flex-direction:column;gap:8px;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span class="jp-btn-ic" style="font-size:13px;font-weight:700;color:#1F2937;">
                  ${this.ic('folder', { size: 15, color: '#0B57D0' })}
                  <span>Carpeta de respaldo /JoubiPick/</span>
                </span>
                <span style="${localBadgeStyle}border-radius:999px;padding:2px 8px;font-size:11px;font-weight:700;">${this.escAttr(localBadgeText)}</span>
              </div>
              <div style="font-size:11.5px;color:#475569;line-height:1.45;">
                Guarda tus fotos originales y tu índice en una carpeta local o en tu nube (Drive, MEGA, Dropbox, OneDrive) sin cuentas extra.
              </div>
              <details class="jp-tech-details">
                <summary>Ver detalle técnico del respaldo</summary>
                <div class="jp-tech-details-body">
                  <div>Sin OAuth ($0): resguarda originales HD en <code>/originales/</code> y tu catálogo en <code>indice_ad_idu.json</code>, compatible con Google Drive de escritorio, MEGA, Dropbox, OneDrive o Syncthing, con puente automático al <strong>UFI</strong> (<code>geoExact: null</code>).</div>
                </div>
              </details>
              <div style="font-size:11px;color:#334155;">
                ${localBusy ? `<strong>${this.escAttr(localSt.busyMessage || 'Sincronizando…')}</strong>` : `${localSyncText} · ${localOrigCount} original(es) · ${localIdxCount} UF en índice`}
              </div>
              ${userItems.length === 0 && localIdxCount > 0 ? `<div style="font-size:11px;color:#1E3A8A;background:#EFF6FF;border:1px solid #93C5FD;border-radius:8px;padding:6px 8px;line-height:1.4;">${isNative || fsaSupported ? `Galería local en 0 UF · Tu carpeta aún conserva <strong>${localIdxCount} UF</strong> en <code>indice_ad_idu.json</code> (pulsa <strong>Restaurar desde carpeta</strong> para recuperarlas, o sube fotos nuevas y pulsa <strong>Sincronizar ahora</strong> para reemplazar el índice).` : `Galería local en 0 UF · Último archivo usado: <strong>${localIdxCount} UF</strong> en <code>indice_ad_idu.json</code> (toca <strong>Restaurar indice_ad_idu.json</strong> para elegirlo desde Drive, o sube fotos nuevas y pulsa <strong>Guardar</strong>).`}</div>` : ''}
              ${localSt.lastError ? `<div style="font-size:11px;color:#B91C1C;background:#FEE2E2;border:1px solid #FCA5A5;border-radius:8px;padding:5px 8px;">${this.escAttr(localSt.lastError)}</div>` : ''}
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${localActionButtons}
              </div>
              <button type="button" class="sub-fn-btn" id="vault-toggle-local-cloud-cfg">
                <span class="jp-btn-ic">${this.ic('settings')}<span>Opciones de respaldo local y Puente UFI</span></span>
                <span style="color:var(--md-primary);font-weight:700;">${this.vaultLocalCloudCfgOpen ? '▴' : '▾'}</span>
              </button>
              ${this.vaultLocalCloudCfgOpen ? `
                <div class="vault-cfg-box">
                  <label class="auth-check-row" style="padding:6px 8px;">
                    <input type="checkbox" id="chk-local-originals" ${localCfg.autoBackupOriginals !== false ? 'checked' : ''} />
                    <span>Respaldar originales HD automáticamente en <code>/originales/</code></span>
                  </label>
                  <label class="auth-check-row" style="padding:6px 8px;">
                    <input type="checkbox" id="chk-local-index" ${localCfg.autoSyncIndex !== false ? 'checked' : ''} />
                    <span>Actualizar automáticamente <code>indice_ad_idu.json</code></span>
                  </label>
                  <label class="auth-check-row" style="padding:6px 8px;">
                    <input type="checkbox" id="chk-local-ufi" ${localCfg.autoBridgeUfi !== false ? 'checked' : ''} />
                    <span>Puente automático al nodo UFI (fichas livianas firmadas, <code>geoExact: null</code>)</span>
                  </label>
                  <button type="button" class="g1-pill-btn" id="btn-save-local-cloud-cfg" style="align-self:flex-end;">Guardar opciones</button>
                </div>
              ` : ''}

              <button type="button" class="sub-fn-btn" id="vault-toggle-oauth-drive">
                <span class="jp-btn-ic">${this.ic('cloud')}<span>Google Drive OAuth directo (opcional · países habilitados)</span></span>
                <span style="color:var(--md-primary);font-weight:700;">${this.vaultOAuthDriveOpen ? '▴' : '▾'}</span>
              </button>
              ${this.vaultOAuthDriveOpen ? `
                <div class="vault-cfg-box" style="background:#FFFFFF;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                    <span style="font-size:12px;font-weight:700;color:#1F2937;">Conector API Google Drive (<code>drive.file</code>)</span>
                    ${statusBadge}
                  </div>
                  <div style="font-size:11px;color:#334155;">
                    ${busy ? `<strong>${this.escAttr(driveSt.busyMessage || 'Sincronizando…')}</strong>` : `${lastSyncText} · ${origCount} original(es) · ${idxCount} UF en índice`}
                  </div>
                  ${driveSt.lastError ? `<div style="font-size:11px;color:#B91C1C;background:#FEE2E2;border:1px solid #FCA5A5;border-radius:8px;padding:5px 8px;">${this.escAttr(driveSt.lastError)}</div>` : ''}
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    ${!connected ? `
                      <button type="button" class="sub-fn-btn primary-md" id="vault-gdrive-connect-btn" style="flex:1;justify-content:center;" ${busy ? 'disabled' : ''}>
                        <span class="jp-btn-ic">${this.ic('cloud', { size: 14 })}<span>Conectar Google Drive (/JoubiPick/)</span></span>
                      </button>
                    ` : `
                      <button type="button" class="sub-fn-btn primary-md" id="vault-gdrive-sync-btn" style="flex:1;justify-content:center;" ${busy ? 'disabled' : ''}>
                        <span class="jp-btn-ic">${this.ic('sync', { size: 14 })}<span>Sincronizar ahora</span></span>
                      </button>
                      <button type="button" class="sub-fn-btn tonal-md" id="vault-gdrive-restore-btn" style="flex:1;justify-content:center;" ${busy ? 'disabled' : ''}>
                        <span class="jp-btn-ic">${this.ic('download', { size: 14 })}<span>Restaurar desde Drive</span></span>
                      </button>
                      <button type="button" class="sub-fn-btn" id="vault-gdrive-disconnect-btn" style="width:auto;padding:8px 10px;" ${busy ? 'disabled' : ''}>Desconectar</button>
                    `}
                  </div>
                  <button type="button" class="sub-fn-btn" id="vault-toggle-gdrive-cfg">
                    <span class="jp-btn-ic">${this.ic('settings')}<span>Configurar OAuth Client ID (países habilitados)</span></span>
                    <span style="color:var(--md-primary);font-weight:700;">${this.vaultCloudOpen ? '▴' : '▾'}</span>
                  </button>
                  ${this.vaultCloudOpen ? `
                    <div class="vault-cfg-box">
                      <input type="text" id="gdrive-client-id-input" class="search-input" value="${this.escAttr(clientIdVal)}" placeholder="1234567890-xxxx.apps.googleusercontent.com" style="font-size:11.5px;padding:7px 9px;" />
                      <label class="auth-check-row" style="padding:6px 8px;">
                        <input type="checkbox" id="chk-gdrive-originals" ${driveCfg.autoBackupOriginals !== false ? 'checked' : ''} />
                        <span>Respaldar originales HD automáticamente en <code>/JoubiPick/originales/</code></span>
                      </label>
                      <label class="auth-check-row" style="padding:6px 8px;">
                        <input type="checkbox" id="chk-gdrive-index" ${driveCfg.autoSyncIndex !== false ? 'checked' : ''} />
                        <span>Sincronizar índice incremental <code>indice_ad_idu.json</code></span>
                      </label>
                      <label class="auth-check-row" style="padding:6px 8px;">
                        <input type="checkbox" id="chk-gdrive-ufi" ${driveCfg.autoBridgeUfi !== false ? 'checked' : ''} />
                        <span>Puente automático al nodo UFI (<code>geoExact: null</code>)</span>
                      </label>
                      <button type="button" class="g1-pill-btn" id="btn-save-gdrive-cfg" style="align-self:flex-end;">Guardar configuración nube</button>
                    </div>
                  ` : ''}
                </div>
              ` : ''}
            </div>
          `;
        })()}
          </div>
        ` : ''}

        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
          ${(() => {
            if (!evaluateFeatureAccess(this.userProfile, 'exportVault').allowed) return '';
            const actorId = `${this.userProfile}:${this.getProfileDisplayName()}`;
            const expSt = getTransferButtonState('export', actorId);
            const impSt = getTransferButtonState('import', actorId);
            const pendingStyle = 'background:#FEF7E0;color:#78350F;border:1px solid #F59E0B;';
            return `
              <button type="button" class="sub-fn-btn" id="vault-export-btn" style="flex:1;justify-content:center;${expSt.state === 'pending_auth' ? pendingStyle : ''}" title="${expSt.state === 'pending_auth' ? (expSt.remaining ? `Diferida (${expSt.remaining})` : 'Pendiente de autorización') : 'Exportar análisis AD'}">
                <span class="jp-btn-ic">${this.ic(expSt.state === 'pending_auth' ? 'lock' : 'download', { size: 13 })}<span>${expSt.state === 'pending_auth' ? 'Por autorizar' : 'Exportar'}</span></span>
              </button>
              <button type="button" class="sub-fn-btn" id="vault-import-btn" style="flex:1;justify-content:center;${impSt.state === 'pending_auth' ? pendingStyle : ''}" title="${impSt.state === 'pending_auth' ? (impSt.remaining ? `Diferida (${impSt.remaining})` : 'Pendiente de autorización') : 'Importar análisis AD'}">
                <span class="jp-btn-ic">${this.ic(impSt.state === 'pending_auth' ? 'lock' : 'upload', { size: 13 })}<span>${impSt.state === 'pending_auth' ? 'Por autorizar' : 'Importar'}</span></span>
              </button>
              <input type="file" id="vault-import-file" accept=".json,application/json" style="display:none;" />
            `;
          })()}
          <button type="button" class="sub-fn-btn" id="vault-close-btn" style="width:auto;padding:8px 14px;">Cerrar</button>
        </div>
      </div>
    `;

    this.floatingLayer.appendChild(stack);
    stack.querySelector('.auth-card')?.addEventListener('click', (e) => e.stopPropagation());

    document.getElementById('vault-add-folder-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onUploadClick?.({ mode: 'folder' });
    });
    document.getElementById('vault-add-files-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onUploadClick?.({ mode: 'files' });
    });
    document.getElementById('vault-camera-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onCameraClick?.();
    });
    document.getElementById('vault-link-dir-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (this.state.isNativeApp || this.state.linkedDirStatus?.linked) {
        await this.onSyncLinkedDirectory?.();
        this.render();
      } else if (this.state.dirPickerSupported) {
        await this.onLinkDirectory?.();
        this.render();
      } else {
        this.close();
        this.onUploadClick?.();
      }
    });
    document.getElementById('vault-geo-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenMap?.();
    });
    document.getElementById('vault-toggle-camcfg')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.vaultCameraOpen = !this.vaultCameraOpen;
      this.render();
    });
    document.getElementById('chk-cam-direct')?.addEventListener('change', () => { this.vaultCameraDirty = true; this.applyVisualGuideCue(); });
    document.getElementById('chk-cam-6d')?.addEventListener('change', () => { this.vaultCameraDirty = true; this.applyVisualGuideCue(); });
    document.getElementById('chk-cam-native')?.addEventListener('change', () => { this.vaultCameraDirty = true; this.applyVisualGuideCue(); });
    document.getElementById('btn-save-camcfg')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      this.vaultCameraDirty = false;
      await this.onSaveCameraConfig?.({
        directToVault: Boolean(document.getElementById('chk-cam-direct')?.checked),
        autoAnalyze6D: Boolean(document.getElementById('chk-cam-6d')?.checked),
        watchNativeFolders: Boolean(document.getElementById('chk-cam-native')?.checked)
      });
      this.render();
    });
    document.getElementById('vault-open-aihub-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openAiHub('ad');
    });
    document.getElementById('vault-clean-blocked-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.requestCleanBlockedPhotos();
    });
    document.getElementById('vault-toggle-backup-panel')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.vaultBackupOpen = !this.vaultBackupOpen;
      this.render();
    });
    document.getElementById('vault-toggle-local-cloud-cfg')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.vaultLocalCloudCfgOpen = !this.vaultLocalCloudCfgOpen;
      this.render();
    });
    document.getElementById('btn-save-local-cloud-cfg')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const nextLocal = this.onSaveLocalContinuityConfig?.({
        autoBackupOriginals: Boolean(document.getElementById('chk-local-originals')?.checked),
        autoSyncIndex: Boolean(document.getElementById('chk-local-index')?.checked),
        autoBridgeUfi: Boolean(document.getElementById('chk-local-ufi')?.checked)
      });
      if (nextLocal) this.state.localContinuityConfig = nextLocal;
      this.render();
    });
    document.getElementById('vault-local-link-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.onLinkLocalContinuityFolder?.();
      this.render();
    });
    document.getElementById('vault-local-unlink-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.onUnlinkLocalContinuityFolder?.();
      this.render();
    });
    document.getElementById('vault-local-sync-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.onSyncLocalContinuityNow?.();
      this.render();
    });
    document.getElementById('vault-local-restore-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.onRestoreLocalContinuity?.(null);
      this.render();
    });
    const localRestoreFile = document.getElementById('vault-local-restore-file');
    document.getElementById('vault-local-mobile-restore-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      localRestoreFile?.click();
    });
    localRestoreFile?.addEventListener('change', async (e) => {
      const f = e.target?.files?.[0];
      if (!f) return;
      localRestoreFile.value = '';
      await this.onRestoreLocalContinuity?.(f);
      this.render();
    });
    document.getElementById('vault-toggle-oauth-drive')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.vaultOAuthDriveOpen = !this.vaultOAuthDriveOpen;
      this.render();
    });
    document.getElementById('vault-toggle-gdrive-cfg')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.vaultCloudOpen = !this.vaultCloudOpen;
      this.render();
    });
    const clientIdInp = document.getElementById('gdrive-client-id-input');
    clientIdInp?.addEventListener('input', () => this.applyVisualGuideCue());
    document.getElementById('btn-save-gdrive-cfg')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const clientId = String(document.getElementById('gdrive-client-id-input')?.value || '').trim();
      const nextCfg = this.onSaveGoogleDriveConfig?.({
        clientId,
        autoBackupOriginals: Boolean(document.getElementById('chk-gdrive-originals')?.checked),
        autoSyncIndex: Boolean(document.getElementById('chk-gdrive-index')?.checked),
        autoBridgeUfi: Boolean(document.getElementById('chk-gdrive-ufi')?.checked)
      });
      if (nextCfg) this.state.driveConfig = nextCfg;
      this.render();
    });
    document.getElementById('vault-gdrive-connect-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.onConnectGoogleDrive?.();
      this.render();
    });
    document.getElementById('vault-gdrive-sync-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.onSyncGoogleDriveNow?.();
      this.render();
    });
    document.getElementById('vault-gdrive-restore-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.onRestoreFromGoogleDrive?.();
      this.render();
    });
    document.getElementById('vault-gdrive-disconnect-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onDisconnectGoogleDrive?.();
      this.render();
    });
    document.getElementById('vault-export-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.runAuthorizedDataTransfer('export', () => this.onExportVaultBackup?.());
    });
    const importInput = document.getElementById('vault-import-file');
    document.getElementById('vault-import-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.runAuthorizedDataTransfer('import', () => importInput?.click());
    });
    importInput?.addEventListener('change', async (e) => {
      const file = e.target?.files?.[0];
      if (!file) return;
      importInput.value = '';
      await this.onImportVaultBackup?.(file);
    });
    document.getElementById('vault-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  renderAiHubOverlay() {
    const allItems = Array.isArray(this.state.allItems) ? this.state.allItems : [];
    const placeholderItems = allItems.filter((it) => Boolean(it.isUserUpload) && isSvgPlaceholderThumbnail(it));
    const userItems = allItems.filter(
      (it) => Boolean(it.isUserUpload) && Boolean(it.thumbnailUrl || it.mediaUrl) && !isSvgPlaceholderThumbnail(it)
    );
    const blockedInfo = collectRemovableBlockedItems(userItems, {
      activeCollections: loadCommercialCollections(),
      blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi'))
    });
    const userSummary = buildAtomicTaxonomySummary(userItems);
    const aiCfg = this.state.aiConfig || {};
    const aiSt = this.state.aiStatus || {};
    const keyTrimmed = String(aiCfg.apiKey || '').trim();
    const isAiReady = Boolean(aiCfg.enabled && aiCfg.approvedOnce && keyTrimmed.length >= 10);
    const activeTab = ['engine', 'ad', 'cjt'].includes(this.aiHubTab) ? this.aiHubTab : 'engine';
    const hasAuditAccess = this.hasAccess(['PE', 'PP']);

    let tabBodyHtml = '';

    if (activeTab === 'engine') {
      let queueStateText = 'Todas tus UF tienen análisis o la cola está inactiva.';
      let queueBtnLabel = userSummary.pendingAiCount > 0 ? t('aihub.analyzePending', { count: userSummary.pendingAiCount }) : t('aihub.reviewQueue');
      if (!isAiReady) {
        queueStateText = 'Activa tu clave gratuita de Google Gemini para clasificar automáticamente con hasta 180 etiquetas.';
        queueBtnLabel = 'Ir a Autorizaciones completas';
      } else if (aiSt.pausedReason === 'offline') {
        queueStateText = `En pausa por falta de conexión · ${aiSt.processed || 0} listas · ${aiSt.pending || 0} pendientes`;
        queueBtnLabel = t('aihub.resume');
      } else if (aiSt.pausedReason === 'quota_wait') {
        queueStateText = `En espera de cuota gratuita · ${aiSt.processed || 0} listas · ${aiSt.pending || 0} pendientes`;
        queueBtnLabel = t('aihub.resume');
      } else if (aiSt.pausedReason === 'user_paused' || aiSt.userPaused) {
        queueStateText = `Cola en pausa manual · ${aiSt.pending || 0} pendientes`;
        queueBtnLabel = t('aihub.resume');
      } else if (aiSt.running) {
        queueStateText = `Analizando "${this.escAttr(aiSt.currentTitle || 'UF')}" · ${aiSt.processed || 0} listas · ${aiSt.pending || 0} pendientes`;
        queueBtnLabel = t('aihub.pause');
      } else if (userSummary.pendingAiCount > 0) {
        queueStateText = `${userSummary.pendingAiCount} de ${userSummary.totalItems} UF propias solo tienen análisis local básico.`;
        queueBtnLabel = t('aihub.analyzePending', { count: userSummary.pendingAiCount });
      } else if (userSummary.totalItems > 0) {
        queueStateText = `Cobertura completa: ${userSummary.aiAnalyzedCount}/${userSummary.totalItems} UF analizadas con Visión IA.`;
      }

      tabBodyHtml = `
        <div class="jp-section">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span class="jp-section-title">${this.escAttr(t('aihub.step1Title'))}</span>
            <span class="aihub-badge ${isAiReady ? 'is-ai' : 'is-local'}">${this.escAttr(isAiReady ? t('aihub.active') : t('aihub.pendingKey'))}</span>
          </div>
          <div style="font-size:0.7rem;color:var(--md-text-secondary);">
            ${this.escAttr(t('aihub.originalsLocal'))}
          </div>
          <details class="jp-tech-details" style="margin-top:4px;">
            <summary>${this.escAttr(t('aihub.techSummary'))}</summary>
            <div class="jp-tech-details-body">
              <div>Modelo activo: <strong>${this.escAttr(aiCfg.model || 'gemini-2.5-flash')}</strong> (cuota gratuita directa desde tu cuenta de Google AI Studio; solo se envía una copia reducida).</div>
            </div>
          </details>
          <div class="auth-ai-steps" style="margin-top:4px;">
            <a class="auth-step-btn auth-step-btn-create" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">
              <span>${this.escAttr(t('aihub.getKeyBtn'))}</span>
              <span>↗</span>
            </a>
            <button type="button" id="aihub-key-paste" class="auth-step-btn auth-step-btn-paste">
              <span>${this.escAttr(t('aihub.pasteKeyBtn'))}</span>
              <span>${this.ic('clipboard')}</span>
            </button>
            <div class="auth-key-row">
              <input id="aihub-key-input" type="password" class="auth-key-input" placeholder="${this.escAttr(t('aihub.keyPh'))}" value="${this.escAttr(keyTrimmed)}" autocomplete="off" />
              <button type="button" id="aihub-key-eye" class="auth-key-toggle" title="Mostrar u ocultar clave">${this.ic('eye')}</button>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:2px;">
              <button type="button" id="aihub-key-save" class="sub-fn-btn primary-md" style="flex:1;justify-content:center;">${this.escAttr(t('aihub.saveEnableBtn'))}</button>
              ${isAiReady ? `<button type="button" id="aihub-key-disable" class="sub-fn-btn" style="width:auto;padding:8px 12px;">${this.escAttr(t('aihub.disableBtn'))}</button>` : ''}
            </div>
          </div>
        </div>

        <div class="jp-section">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span class="jp-section-title">${this.escAttr(t('aihub.step2Title'))}</span>
            <span style="font-size:0.71rem;font-weight:700;color:var(--md-primary);">${userSummary.coveragePct}%</span>
          </div>
          <div class="aihub-progress-track">
            <div class="aihub-progress-fill" style="width:${userSummary.coveragePct}%;"></div>
          </div>
          <div style="font-size:0.71rem;color:var(--md-text-secondary);line-height:1.4;">
            ${queueStateText}${aiSt.lastError ? ` · Error: ${this.escAttr(aiSt.lastError)}` : ''}
          </div>
          <button type="button" id="aihub-queue-action-btn" class="sub-fn-btn tonal-md" style="justify-content:center;">
            <span class="jp-btn-ic">${this.ic(aiSt.running ? 'pause' : 'play', { size: 13 })}<span>${queueBtnLabel}</span></span>
          </button>
        </div>
      `;
    } else if (activeTab === 'ad') {
      const adFilter = ['all', 'ai', 'pending', 'low', 'opond'].includes(this.aiHubAdFilter) ? this.aiHubAdFilter : 'all';
      const filteredItems = filterAiHubAdItems(userItems, adFilter);
      const showAuditChips = hasAuditAccess || adFilter === 'low' || adFilter === 'opond';
      const activeColMap = buildActiveCollectionIndex(loadCommercialCollections());

      tabBodyHtml = `
        <div class="tag-cloud" style="gap:5px;">
          <button type="button" class="pick-chip ${adFilter === 'all' ? 'active' : ''}" data-aihub-filter="all">Todas (${userSummary.totalItems})</button>
          <button type="button" class="pick-chip ${adFilter === 'ai' ? 'active' : ''}" data-aihub-filter="ai">Con IA (${userSummary.aiAnalyzedCount})</button>
          <button type="button" class="pick-chip ${adFilter === 'pending' ? 'active' : ''}" data-aihub-filter="pending">Pendientes (${userSummary.pendingAiCount})</button>
          ${showAuditChips ? `
            <button type="button" class="pick-chip ${adFilter === 'low' ? 'active' : ''}" data-aihub-filter="low">Pocas etiquetas (${userSummary.lowCoverageIds.length})</button>
            <button type="button" class="pick-chip ${adFilter === 'opond' ? 'active' : ''}" data-aihub-filter="opond">Bloqueadas (${userSummary.opondAlertIds.length})</button>
          ` : ''}
        </div>

        <div class="vault-list aihub-ad-list" id="aihub-ad-list">
          ${userItems.length === 0 ? `
            <div style="font-size:0.75rem;color:var(--md-text-secondary);padding:12px;text-align:center;background:#F8F9FA;border-radius:12px;">
              Aún no tienes UF propias en <strong>Galeria JoubiPick</strong>.<br/>
              <button type="button" class="vault-mini-btn" id="aihub-open-vault-btn" style="margin-top:8px;">Ir a Carpeta Galeria JoubiPick y Cámara</button>
            </div>
          ` : filteredItems.length === 0 ? `
            <div style="font-size:0.74rem;color:var(--md-text-secondary);padding:12px;text-align:center;background:#F8F9FA;border-radius:12px;">
              No hay UF que coincidan con este filtro.
            </div>
          ` : filteredItems.map((it) => {
            const totalTerms = Math.max((it.tags || []).length, Number(it.atomicTagsCount || 0));
            const hasAi = Boolean(it.sourceMetadata?.aiAnalyzedAt);
            const opondVal = Number(it.dimensions?.control ?? it.dimensions?.opond ?? 0);
            const hasOpond = opondVal > 0 || Boolean(it.sourceMetadata?.aiPrivacy?.contiene_menor) || Boolean(it.sourceMetadata?.aiPrivacy?.es_documento_sensible);
            const colInfo = activeColMap.get(it.id);
            return `
              <div class="vault-item-row">
                <img class="vault-item-thumb" src="${it.thumbnailUrl || it.mediaUrl || ''}" alt="${this.escAttr(it.title || 'UF')}" />
                <div class="vault-item-meta">
                  <div class="vault-item-title">${this.escAttr(it.title || it.id)}</div>
                  <div class="vault-item-sub">IDU: ${this.escAttr(it.id)} · Ω ${Number(it.omega ?? 0).toFixed(2)} · VF $${Number(it.vfUsd ?? 0).toFixed(2)}</div>
                  <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-top:2px;">
                    <span class="aihub-badge ${hasAi ? 'is-ai' : 'is-local'}">${hasAi ? 'Gemini IA' : 'Local'}</span>
                    ${colInfo ? `<button type="button" class="col-pill ${colInfo.kind === 'CC' ? 'is-cc' : 'is-cp'}" data-aihub-open-col="${this.escAttr(colInfo.id)}" style="border:none;cursor:pointer;">${colInfo.kind}</button>` : ''}
                    ${hasOpond ? '<span class="aihub-badge is-opond">OPOND</span>' : ''}
                    <span style="font-size:0.66rem;color:var(--md-text-secondary);">${totalTerms}/180 términos</span>
                  </div>
                </div>
                <div class="vault-item-btns">
                  <button type="button" class="vault-mini-btn" data-aihub-6d="${it.id}">Ver ficha</button>
                  ${this.adAccessPoints.vault ? `<button type="button" class="vault-mini-btn secondary" data-aihub-ad="${it.id}">Más datos</button>` : ''}
                  ${!hasAi ? `<button type="button" class="vault-mini-btn" data-aihub-run-ai="${it.id}">Analizar IA</button>` : ''}
                  <button type="button" class="vault-mini-btn secondary" data-aihub-del="${this.escAttr(it.id)}" title="Eliminar foto" style="color:#B3261E;border-color:#F2B8B5;background:#FEF2F2;">Eliminar</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    } else {
      const effectiveScope = (this.aiHubTagScope === 'user' && userItems.length === 0) ? 'ufi' : this.aiHubTagScope;
      const scopeSummary = effectiveScope === 'user' ? userSummary : buildAtomicTaxonomySummary(allItems);
      const scopeItemsCount = effectiveScope === 'user' ? userItems.length : allItems.length;

      tabBodyHtml = `
        <div class="jp-section">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
            <span class="jp-section-title">Nube de palabras</span>
            <div style="display:flex;gap:4px;">
              <button type="button" class="pick-chip ${effectiveScope === 'user' ? 'active' : ''}" data-aihub-scope="user">Mis fotos (${userItems.length})</button>
              <button type="button" class="pick-chip ${effectiveScope === 'ufi' ? 'active' : ''}" data-aihub-scope="ufi">Todas (${allItems.length})</button>
            </div>
          </div>
          <div style="font-size:0.69rem;color:var(--md-text-secondary);">
            ${scopeSummary.uniqueTagCount} palabras únicas en ${scopeItemsCount} fotos. Toca una para filtrar:
          </div>
          <div class="jp-tags-wrap" style="max-height:145px;overflow-y:auto;">
            ${scopeSummary.topTags.length === 0
              ? '<span style="font-size:0.71rem;color:var(--md-text-secondary);">Sin etiquetas disponibles todavía.</span>'
              : scopeSummary.topTags.map((t) => `<button type="button" class="aihub-tag-chip" data-aihub-tag="${this.escAttr(t.term)}">${this.escAttr(t.term)} <small>${t.count}</small></button>`).join('')}
          </div>
        </div>

        <div class="jp-section">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span class="jp-section-title">Auditoría taxonómica</span>
            <span class="aihub-badge ${hasAuditAccess ? 'is-ai' : 'is-local'}">${hasAuditAccess ? `${this.userProfile} activo` : 'PE / PP'}</span>
          </div>
          ${hasAuditAccess ? `
            <div class="aihub-stat-grid">
              <div class="aihub-stat-card">
                <div class="aihub-stat-val">${userSummary.avgTagsPerItem}</div>
                <div class="aihub-stat-lbl">Promedio / UF</div>
              </div>
              <button type="button" class="aihub-stat-card is-clickable" id="aihub-audit-low">
                <div class="aihub-stat-val">${userSummary.lowCoverageIds.length}</div>
                <div class="aihub-stat-lbl">Cobertura &lt;15</div>
              </button>
              <button type="button" class="aihub-stat-card is-clickable" id="aihub-audit-opond">
                <div class="aihub-stat-val">${userSummary.opondAlertIds.length}</div>
                <div class="aihub-stat-lbl">Alertas OPOND</div>
              </button>
            </div>
            <div style="font-size:0.68rem;color:var(--md-text-secondary);">
              Toca «Cobertura &lt;15» o «Alertas OPOND» para abrir esas UF en el Listado AD.
            </div>
          ` : `
            <div style="font-size:0.7rem;color:var(--md-text-secondary);line-height:1.4;">
              La auditoría de densidad (&lt;15 etiquetas) y alertas ${renderDimIcon('opond', { size: 12 })} OPOND se desbloquea en perfiles <strong>PE</strong> y <strong>PP</strong>.
            </div>
            <button type="button" class="sub-fn-btn tonal-md" id="aihub-upgrade-pe" style="justify-content:center;">
              <span class="jp-btn-ic">${this.ic('lock', { size: 12 })}<span>Verificar perfil PE / PP</span></span>
            </button>
          `}
        </div>
      `;
    }

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="auth-card">
        <div class="auth-badge"><span class="jp-btn-ic">${this.ic('ai')}<span>Asistente IA · Etiquetas</span></span></div>
        <div class="auth-title">Asistente IA de fotos</div>
        <div style="font-size:0.73rem;color:var(--md-text-secondary);">
          ${userSummary.totalItems} fotos · ${userSummary.aiAnalyzedCount} analizadas con IA · ${userSummary.uniqueTagCount} palabras
        </div>
        ${placeholderItems.length > 0 ? `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:0.70rem;background:#FEF7E0;color:#78350F;border:1px solid #F59E0B;border-radius:10px;padding:6px 9px;">
            <span><strong>${placeholderItems.length}</strong> archivo(s) sin imagen real (.HEIC / ilegibles) ocultos del mosaico.</span>
            <button type="button" class="vault-mini-btn" id="aihub-purge-placeholders" style="flex-shrink:0;">Limpiar</button>
          </div>
        ` : ''}
        ${blockedInfo.removable.length > 0 ? `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:0.70rem;background:#FEF2F2;color:#7F1D1D;border:1px solid #F2B8B5;border-radius:10px;padding:6px 9px;">
            <span><strong>${blockedInfo.removable.length}</strong> foto(s) bloqueada(s) por seguridad o privacidad en tu galería.</span>
            <button type="button" class="vault-mini-btn" id="aihub-clean-blocked" style="flex-shrink:0;background:#B3261E;border-color:#B3261E;color:#FFFFFF;">Limpiar bloqueadas</button>
          </div>
        ` : ''}

        <div class="aihub-tabs" role="tablist" aria-label="Secciones de Asistente IA">
          <button type="button" role="tab" class="aihub-tab ${activeTab === 'engine' ? 'is-active' : ''}" data-aihub-tab="engine" aria-selected="${activeTab === 'engine'}">Activar IA</button>
          <button type="button" role="tab" class="aihub-tab ${activeTab === 'ad' ? 'is-active' : ''}" data-aihub-tab="ad" aria-selected="${activeTab === 'ad'}">Mis fotos (${userSummary.totalItems})</button>
          <button type="button" role="tab" class="aihub-tab ${activeTab === 'cjt' ? 'is-active' : ''}" data-aihub-tab="cjt" aria-selected="${activeTab === 'cjt'}">Etiquetas</button>
        </div>

        ${tabBodyHtml}

        <div style="display:flex;justify-content:flex-end;margin-top:4px;">
          <button type="button" class="sub-fn-btn" id="aihub-close-btn" style="width:auto;padding:8px 14px;">Cerrar</button>
        </div>
      </div>
    `;

    this.floatingLayer.appendChild(stack);
    stack.querySelector('.auth-card')?.addEventListener('click', (e) => e.stopPropagation());

    document.getElementById('aihub-purge-placeholders')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.onPurgePlaceholderItems?.();
      this.render();
    });
    document.getElementById('aihub-clean-blocked')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.requestCleanBlockedPhotos();
    });

    stack.querySelectorAll('[data-aihub-tab]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.aiHubTab = btn.dataset.aihubTab || 'engine';
        this.render();
      });
    });

    const keyInputEl = document.getElementById('aihub-key-input');
    keyInputEl?.addEventListener('input', () => this.applyVisualGuideCue());
    document.getElementById('aihub-key-eye')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!keyInputEl) return;
      keyInputEl.type = keyInputEl.type === 'password' ? 'text' : 'password';
    });
    document.getElementById('aihub-key-paste')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        const clip = await navigator.clipboard?.readText?.();
        const cleaned = String(clip || '').trim();
        if (!cleaned) {
          this.onShowToast?.('Portapapeles vacío. Copia primero tu clave en Google AI Studio.');
          keyInputEl?.focus();
          return;
        }
        if (keyInputEl) keyInputEl.value = cleaned;
        this.applyVisualGuideCue();
        this.onShowToast?.(cleaned.startsWith('AIza') ? 'Clave pegada. Pulsa «Guardar y activar IA».' : 'Texto pegado. Verifica que empiece por AIza.');
      } catch {
        keyInputEl?.focus();
        this.onShowToast?.('Mantén presionado el campo de clave y toca «Pegar».');
      }
    });
    document.getElementById('aihub-key-save')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const val = String(keyInputEl?.value || '').trim();
      if (val.length < 10) {
        this.onShowToast?.('Ingresa una clave API válida de Google Gemini (AIza...).');
        keyInputEl?.focus();
        return;
      }
      this.onSaveAiConfig?.({ enabled: true, approvedOnce: true, apiKey: val });
      this.onShowToast?.('Visión IA (Gemini) activada');
      this.render();
    });
    document.getElementById('aihub-key-disable')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onSaveAiConfig?.({ enabled: false });
      this.onShowToast?.('Visión IA pausada');
      this.render();
    });
    document.getElementById('aihub-queue-action-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onToggleAiQueue?.();
    });

    stack.querySelectorAll('[data-aihub-filter]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.aiHubAdFilter = btn.dataset.aihubFilter || 'all';
        this.render();
      });
    });
    document.getElementById('aihub-open-vault-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('vault');
    });
    stack.querySelectorAll('[data-aihub-6d]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const found = userItems.find((x) => x.id === btn.dataset.aihub6d);
        if (found) this.open('6d', null, found);
      });
    });
    stack.querySelectorAll('[data-aihub-ad]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const found = userItems.find((x) => x.id === btn.dataset.aihubAd);
        if (found) this.openAdDetail(found, 'aiHub');
      });
    });
    stack.querySelectorAll('[data-aihub-run-ai]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const found = userItems.find((x) => x.id === btn.dataset.aihubRunAi);
        if (found) this.onAnalyzeItemWithAi?.(found);
      });
    });
    stack.querySelectorAll('[data-aihub-del]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const found = userItems.find((x) => x.id === btn.dataset.aihubDel);
        if (!found) return;
        const elig = evaluatePhotoRemovalEligibility(found, { activeCollections: loadCommercialCollections() });
        if (!elig.allowed) {
          this.onShowToast?.(elig.message);
          return;
        }
        this.pendingConfirm = buildRemoveSinglePhotoConfirmation({
          item: found,
          wasPublishedToUfi: elig.wasPublishedToUfi
        });
        this.open('6d', null, found);
      });
    });
    stack.querySelectorAll('[data-aihub-open-col]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (btn.dataset.aihubOpenCol) this.openCollectionDetail(btn.dataset.aihubOpenCol);
      });
    });

    stack.querySelectorAll('[data-aihub-scope]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.aiHubTagScope = btn.dataset.aihubScope === 'ufi' ? 'ufi' : 'user';
        this.render();
      });
    });
    stack.querySelectorAll('[data-aihub-tag]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const term = String(btn.dataset.aihubTag || '').trim();
        if (!term) return;
        this.onSearchText?.(term);
        this.close();
      });
    });
    document.getElementById('aihub-audit-low')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openAiHub('ad', 'low');
    });
    document.getElementById('aihub-audit-opond')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openAiHub('ad', 'opond');
    });
    document.getElementById('aihub-upgrade-pe')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openProfileUpgrade('PE', 'Auditoría taxonómica avanzada (Joubi AI)');
    });

    document.getElementById('aihub-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  renderAuthOverlay() {
    const consent = this.state.consent || {};
    const vaultMode = this.state.vaultInfo?.mode === 'capacitor-android'
      ? 'Carpeta nativa Android (/Documents/Galeria JoubiPick)'
      : 'Bóveda offline persistente del dispositivo + respaldo servidor';

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="auth-card">
        <div class="auth-badge"><span class="jp-btn-ic">${this.ic('folder')}<span>Permisos y privacidad</span></span></div>
        <div class="auth-title">Activa tu galería en 1 paso</div>
        <div class="auth-lead">
          Autoriza estos permisos para guardar tus fotos en tu equipo, organizarlas automáticamente y usar JoubiPick incluso sin internet.
        </div>

        <div class="auth-checks">
          <label class="auth-check-row">
            <input type="checkbox" id="chk-auth-vault" ${consent.localVault !== false ? 'checked' : ''} />
            <span><strong>Guardar mis fotos en este equipo:</strong> crea tu galería privada sin pasos extra.</span>
          </label>
          <label class="auth-check-row">
            <input type="checkbox" id="chk-auth-cloud" ${consent.cloudBackupSync !== false ? 'checked' : ''} />
            <span><strong>Copia de respaldo para compartir:</strong> mantiene tus fotos y fichas disponibles sin señal.</span>
          </label>
          <label class="auth-check-row">
            <input type="checkbox" id="chk-auth-geo" ${consent.locationGeo !== false ? 'checked' : ''} />
            <span><strong>Ubicación aproximada en el mapa:</strong> solo muestra zona o ciudad, nunca tu dirección exacta.</span>
          </label>
          <label class="auth-check-row">
            <input type="checkbox" id="chk-auth-legal" ${consent.adultLegalConsentConfirmed !== false ? 'checked' : ''} />
            <span><strong>Soy mayor de edad y dueño de mis fotos:</strong> confirmo mis derechos y autorizo a mostrarlas y ofrecer licencias en JoubiPick.</span>
          </label>
          <div class="auth-ai-guide">
            <label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;">
              <input type="checkbox" id="chk-auth-ai" ${(this.state.aiConfig?.enabled || !this.state.aiConfig?.approvedOnce) ? 'checked' : ''} />
              <span><strong>(Opcional) Activar IA gratuita de Google:</strong> describe tus fotos automáticamente sin enviar tus originales HD a JoubiPick.</span>
            </label>
            <div class="auth-ai-steps">
              <a
                id="btn-auth-create-key"
                class="auth-step-btn auth-step-btn-create"
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>1. Obtener mi clave gratis en Google</span>
                <span>↗</span>
              </a>
              <div class="auth-step-hint">
                Inicia sesión con tu Gmail, toca <strong>«Create API key»</strong> y luego <strong>«Copy»</strong>.
              </div>
              <button type="button" id="btn-auth-paste-key" class="auth-step-btn auth-step-btn-paste">
                <span>2. Pegar clave copiada automáticamente</span>
                <span>${this.ic('clipboard')}</span>
              </button>
              <div class="auth-key-row">
                <input
                  id="inp-auth-ai-key"
                  type="password"
                  class="auth-key-input"
                  placeholder="Aquí aparecerá tu clave (AIza...)"
                  value="${this.escAttr(this.state.aiConfig?.apiKey || '')}"
                  autocomplete="off"
                />
                <button type="button" id="btn-auth-toggle-key" class="auth-key-toggle" title="Mostrar u ocultar clave">${this.ic('eye')}</button>
              </div>
              <div id="auth-ai-key-status" class="auth-key-status ${(this.state.aiConfig?.apiKey || '').trim().startsWith('AIza') ? 'is-ready' : 'is-missing'}">
                ${(this.state.aiConfig?.apiKey || '').trim().startsWith('AIza')
                  ? '✓ Clave detectada y lista. Toca «3. Aprobar y activar» abajo.'
                  : 'Pendiente: sigue los pasos 1 y 2 para activar Visión IA.'}
              </div>
            </div>
          </div>
        </div>

        <button type="button" class="sub-fn-btn" id="btn-auth-toggle-details">
          <span>${this.authDetailsOpen ? 'Ocultar detalle legal y técnico' : 'Ver detalle legal y técnico (RGPD, IDU, CP/CC)'}</span>
          <span style="color:var(--md-primary);font-weight:700;">${this.authDetailsOpen ? '▴' : '▾'}</span>
        </button>

        ${this.authDetailsOpen ? `
          <div class="auth-legal-panel">
            <div class="auth-legal-item">
              <strong>Mandato y alcance técnico:</strong> Al aprobar, las miniaturas y sus <strong>IDU</strong> integran la <strong>Galería Fotográfica Universal (GFU)</strong> en modo local (${vaultMode}). Autorizas a operadores verificados (PP) a incluir tus UF vírgenes en colecciones estratégicas (CP/CC) bajo piso protegido por singularidad (20%–80%) y reparto proporcional. Ubicación relativa GPS/EXIF siempre con <code>geoExact: null</code> (${this.state.geoStatus?.status === 'insecure_http' ? 'GPS en vivo requiere HTTPS/APK' : 'privacidad macro activa'}).
            </div>
            <div class="auth-legal-item">
              <strong>1. Protección de Datos y Privacidad por Diseño:</strong> Alineado con el <strong>RGPD / GDPR</strong> (Reglamento UE 2016/679, Arts. 6, 7, 17, 20 y 25), el <strong>Convenio 108+</strong> del Consejo de Europa, directrices <strong>OCDE</strong> y <strong>CCPA/CPRA</strong>. Tu consentimiento es granular y revocable; puedes exportar tus datos o solicitar anonimización (<code>retirado_anonimizado</code>), y tu ubicación exacta residencial permanece aislada (<code>geoExact: null</code>).
            </div>
            <div class="auth-legal-item">
              <strong>2. Propiedad Intelectual y Autoría:</strong> Regido por el <strong>Convenio de Berna</strong> y el <strong>Tratado de la OMPI sobre Derecho de Autor (WCT)</strong>. Tú conservas la titularidad original de cada fotografía; cada imagen recibe un identificador único <strong>IDU</strong> trazable para proteger autoría y licenciamiento.
            </div>
            <div class="auth-legal-item">
              <strong>3. Tolerancia Cero y Preservación Probatoria (&amp;):</strong> Conforme al <strong>Protocolo Facultativo de la Convención sobre los Derechos del Niño (ONU)</strong> y el <strong>Convenio de Budapest sobre Ciberdelincuencia</strong>, cualquier contenido ilícito grave se bloquea de inmediato en <code>cuarentena_judicial</code> con registro inmutable de auditoría.
            </div>
            <div class="auth-legal-item">
              <strong>4. Nota técnica dispositivo / nube:</strong> En navegador móvil (PWA), Android protege el almacenamiento externo y guarda la bóveda dentro de la app con respaldo exportable y servidor local; la creación automática de la carpeta física visible (como WhatsApp/Instagram en <code>/Pictures/Galeria JoubiPick</code>) se activa al instalar el APK nativo Android (Capacitor) y la carpeta en Google Drive (<code>drive.file</code>) en entorno HTTPS.
            </div>
          </div>
        ` : ''}

        <div class="auth-actions">
          <button type="button" class="sub-fn-btn primary-md" id="btn-auth-approve">
            ✓ Aprobar y activar mi galería
          </button>
          <div style="display:flex;gap:6px;">
            <button type="button" class="sub-fn-btn tonal-md" id="btn-auth-upload" style="flex:1;justify-content:center;"><span class="jp-btn-ic">${this.ic('camera')}<span>Cargar mis fotos ahora</span></span></button>
            <button type="button" class="sub-fn-btn" id="btn-auth-later" style="width:auto;">Cerrar</button>
          </div>
        </div>
      </div>
    `;

    this.floatingLayer.appendChild(stack);

    stack.querySelector('.auth-card')?.addEventListener('click', (e) => e.stopPropagation());

    const keyInput = document.getElementById('inp-auth-ai-key');
    const keyStatus = document.getElementById('auth-ai-key-status');
    const syncKeyStatus = () => {
      if (!keyInput || !keyStatus) return;
      const val = String(keyInput.value || '').trim();
      const valid = val.startsWith('AIza') && val.length >= 20;
      keyStatus.className = `auth-key-status ${valid ? 'is-ready' : 'is-missing'}`;
      if (valid) {
        keyStatus.textContent = '✓ Clave detectada y lista. Toca «3. Aprobar y activar» abajo.';
      } else if (val.length > 0) {
        keyStatus.textContent = 'Revisa tu clave: debe comenzar por AIza...';
      } else {
        keyStatus.textContent = 'Pendiente: sigue los pasos 1 y 2 para activar Visión IA.';
      }
    };

    keyInput?.addEventListener('input', () => { syncKeyStatus(); this.applyVisualGuideCue(); });
    document.getElementById('chk-auth-ai')?.addEventListener('change', () => this.applyVisualGuideCue());
    document.getElementById('chk-auth-legal')?.addEventListener('change', () => this.applyVisualGuideCue());

    document.getElementById('btn-auth-toggle-key')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!keyInput) return;
      keyInput.type = keyInput.type === 'password' ? 'text' : 'password';
    });

    document.getElementById('btn-auth-paste-key')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        const clip = await navigator.clipboard?.readText?.();
        const cleaned = String(clip || '').trim();
        if (!cleaned) {
          this.onShowToast?.('El portapapeles está vacío. Copia primero tu clave en Google y vuelve aquí.');
          keyInput?.focus();
          return;
        }
        if (keyInput) {
          keyInput.value = cleaned;
          syncKeyStatus();
          const chkAi = document.getElementById('chk-auth-ai');
          if (chkAi) chkAi.checked = true;
        }
        this.onShowToast?.(cleaned.startsWith('AIza') ? '✓ Clave pegada correctamente' : 'Texto pegado. Verifica que empiece por AIza...');
      } catch {
        keyInput?.focus();
        this.onShowToast?.('Mantén presionado el recuadro de abajo y toca «Pegar».');
      }
    });

    document.getElementById('btn-auth-toggle-details')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.authDetailsOpen = !this.authDetailsOpen;
      this.render();
    });

    const collectAndApprove = async (triggerUpload = false) => {
      const localVault = Boolean(document.getElementById('chk-auth-vault')?.checked);
      const cloudBackupSync = Boolean(document.getElementById('chk-auth-cloud')?.checked);
      const locationGeo = Boolean(document.getElementById('chk-auth-geo')?.checked);
      const adultLegalConsentConfirmed = Boolean(document.getElementById('chk-auth-legal')?.checked);
      const aiEnabled = Boolean(document.getElementById('chk-auth-ai')?.checked);
      const aiApiKey = String(document.getElementById('inp-auth-ai-key')?.value || '').trim();
      if (!localVault || !adultLegalConsentConfirmed) {
        this.onShowToast?.('Marca la bóveda Galeria JoubiPick y el consentimiento legal para continuar');
        return;
      }
      await this.onApproveConsent?.({
        accepted: true,
        localVault,
        cloudBackupSync,
        locationGeo,
        adultLegalConsentConfirmed,
        aiVision: { enabled: aiEnabled, apiKey: aiApiKey }
      });
      this.close();
      if (triggerUpload) this.onUploadClick?.();
    };

    document.getElementById('btn-auth-approve')?.addEventListener('click', (e) => {
      e.stopPropagation();
      collectAndApprove(false);
    });

    document.getElementById('btn-auth-upload')?.addEventListener('click', (e) => {
      e.stopPropagation();
      collectAndApprove(true);
    });

    document.getElementById('btn-auth-later')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  async copyText(text) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    const tmp = document.createElement('textarea');
    tmp.value = text;
    tmp.style.position = 'fixed';
    tmp.style.opacity = '0';
    document.body.appendChild(tmp);
    tmp.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    document.body.removeChild(tmp);
    return ok;
  }

  isLocalOrPortUrl(rawUrl) {
    try {
      const u = new URL(rawUrl);
      const h = u.hostname.toLowerCase();
      const isPrivateHost =
        h === 'localhost' ||
        h.startsWith('127.') ||
        h.startsWith('10.') ||
        h.startsWith('192.168.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(h);
      return u.protocol !== 'https:' || Boolean(u.port) || isPrivateHost;
    } catch {
      return false;
    }
  }

  escAttr(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  renderShareOverlay() {
    const p = this.sharePayload;
    if (!p) return;

    const currentUrl = typeof p.buildShareUrl === 'function' ? p.buildShareUrl() : p.shareUrl;
    const savedDomain = (() => {
      try {
        return localStorage.getItem('joubipick_public_share_url') || '';
      } catch {
        return '';
      }
    })();
    const needsPublicDomain = this.isLocalOrPortUrl(currentUrl);

    const fullText = `${p.text}\n\n${currentUrl}`.trim();
    const encUrl = encodeURIComponent(currentUrl);
    const encText = encodeURIComponent(p.text);
    const encFull = encodeURIComponent(fullText);
    const encSubj = encodeURIComponent(p.title);

    const targets = [
      { id: 'wa', label: 'WhatsApp', badge: 'WA', bg: '#25D366', href: `https://wa.me/?text=${encFull}` },
      { id: 'tg', label: 'Telegram', badge: 'TG', bg: '#229ED9', href: `https://t.me/share/url?url=${encUrl}&text=${encText}` },
      { id: 'ig', label: 'Instagram', badge: 'IG', bg: '#E1306C', instagram: true },
      { id: 'mail', label: t('share.mail'), badge: '@', bg: '#EA4335', href: `mailto:?subject=${encSubj}&body=${encFull}` },
      { id: 'fb', label: 'Facebook', badge: 'f', bg: '#1877F2', href: `https://www.facebook.com/sharer/sharer.php?u=${encUrl}` },
      { id: 'x', label: 'X / Twitter', badge: 'X', bg: '#202124', href: `https://twitter.com/intent/tweet?text=${encText}&url=${encUrl}` }
    ];

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="share-card">
        <div class="share-head">
          <div>
            <div class="share-title">${this.escAttr(p.title)}</div>
            <div class="share-sub">${this.escAttr(p.subtitle || t('share.defaultSub'))}</div>
          </div>
          <button type="button" class="g1-link-btn" id="share-back-btn">${this.escAttr(p.returnToItem ? t('share.back') : t('share.close'))}</button>
        </div>

        <div class="share-url-row">
          <input type="text" readonly class="share-url-input" id="share-url-field" value="${this.escAttr(currentUrl)}" />
          <button type="button" class="g1-pill-btn" id="share-copy-btn">${this.escAttr(t('share.copy'))}</button>
        </div>

        ${needsPublicDomain ? `
          <div class="share-lan-notice">
            <div class="share-lan-text">
              <strong>Modo prueba LAN:</strong> WhatsApp recorta enlaces <code>http://IP:puerto</code> (solo marca la IP en verde). Para enlace directo de un toque, usa un dominio o túnel <strong>HTTPS</strong>.
            </div>
            <div class="share-domain-row">
              <input type="url" class="share-domain-input" id="share-domain-input" placeholder="https://tu-dominio-o-tunel.com" value="${this.escAttr(savedDomain)}" />
              <button type="button" class="g1-pill-btn" id="share-domain-save">${this.escAttr(t('share.apply'))}</button>
            </div>
          </div>
        ` : savedDomain ? `
          <div class="share-domain-active">
            <span>${this.escAttr(t('share.activeDomain'))} <strong>${this.escAttr(savedDomain)}</strong></span>
            <button type="button" class="g1-link-btn" id="share-domain-clear">${this.escAttr(t('share.useLocal'))}</button>
          </div>
        ` : ''}

        <div class="share-apps-grid">
          ${targets.map((tg) => `
            <button type="button" class="share-app-btn" data-share-id="${tg.id}">
              <span class="share-app-badge" style="background:${tg.bg};">${tg.badge}</span>
              <span>${tg.label}</span>
            </button>
          `).join('')}
        </div>

        ${p.kind === 'app' ? `
          <button type="button" class="sub-fn-btn tonal-md" id="share-intro-slides-btn" style="justify-content:center;margin-bottom:6px;">
            <span class="jp-btn-ic">${this.ic('film')}<span>${this.escAttr(t('share.introSlides'))}</span></span>
          </button>
        ` : ''}

        ${(p.kind === 'app' || p.kind === 'event' || p.kind === 'intro' || p.kind === 'economy' || p.kind === 'ponder' || p.kind === 'equalizer') ? `
          <button type="button" class="sub-fn-btn primary-md" id="share-story-card-btn" style="justify-content:center;margin-bottom:6px;">
            <span class="jp-btn-ic">${this.ic('image')}<span>${this.escAttr(t('share.storyCard'))}</span></span>
          </button>
        ` : ''}

        <button type="button" class="sub-fn-btn tonal-md" id="share-native-btn">
          ${this.escAttr(t('share.moreApps'))}
        </button>
      </div>
    `;

    this.floatingLayer.appendChild(stack);

    document.getElementById('share-back-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (p.returnToItem) this.open('6d', null, p.returnToItem);
      else this.close();
    });

    document.getElementById('share-url-field')?.addEventListener('click', (e) => {
      e.stopPropagation();
      e.target.select();
    });

    document.getElementById('share-copy-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.copyText(currentUrl);
      this.onShowToast?.('Enlace copiado al portapapeles');
    });

    document.getElementById('share-intro-slides-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onShareIntroSlides?.();
    });

    document.getElementById('share-story-card-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      this.onShowToast?.('Generando tarjeta 9:16 para Historia / Estado…');
      await downloadShareStoryCardPng({
        kind: p.storyKind || (p.kind === 'event' ? 'Concurso' : 'JOUBIPICK'),
        title: p.storyTitle || p.title || 'JoubiPick · UFI',
        subtitle: p.storySubtitle || p.subtitle || 'Observatorio Fotográfico Global Descentralizado',
        url: currentUrl
      });
      this.onShowToast?.('Tarjeta 9:16 guardada lista para Instagram o Estado de WhatsApp');
    });

    document.getElementById('share-domain-input')?.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    document.getElementById('share-domain-save')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const raw = document.getElementById('share-domain-input')?.value.trim() || '';
      if (!raw) {
        localStorage.removeItem('joubipick_public_share_url');
        this.render();
        return;
      }
      try {
        const parsed = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
        const cleanPath = parsed.pathname.replace(/\/index\.html$/i, '').replace(/\/+$/, '');
        const normalized = `${parsed.origin}${cleanPath}`;
        localStorage.setItem('joubipick_public_share_url', normalized);
        this.onShowToast?.(`Enlace público actualizado: ${normalized}`);
        this.render();
      } catch {
        this.onShowToast?.('Ingresa un dominio HTTPS válido (ej. https://app.joubipick.com)');
      }
    });

    document.getElementById('share-domain-clear')?.addEventListener('click', (e) => {
      e.stopPropagation();
      localStorage.removeItem('joubipick_public_share_url');
      this.onShowToast?.('Restaurado enlace local del servidor');
      this.render();
    });

    stack.querySelectorAll('.share-app-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const t = targets.find((x) => x.id === btn.dataset.shareId);
        if (!t) return;
        if (t.instagram) {
          await this.copyText(fullText);
          this.onShowToast?.('Enlace copiado: pégalo en tu historia, bio o mensaje de Instagram');
          window.open('https://www.instagram.com/', '_blank', 'noopener');
          return;
        }
        window.open(t.href, '_blank', 'noopener');
        this.onShowToast?.(`Abriendo ${t.label}…`);
      });
    });

    document.getElementById('share-native-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (navigator.share) {
        try {
          await navigator.share({ title: p.title, text: p.text, url: currentUrl });
          this.onShowToast?.('Compartido correctamente');
          return;
        } catch {
          return;
        }
      }
      await this.copyText(currentUrl);
      this.onShowToast?.('Enlace copiado (tu navegador de PC no abre menú nativo)');
    });
  }

  requestClearUserGallery() {
    if ((this.state.userUploadCount || 0) <= 0) {
      this.onResetFilters?.();
      this.close();
      return;
    }
    this.open('confirmClearGallery');
  }

  requestCleanBlockedPhotos() {
    const blockedInfo = collectRemovableBlockedItems(this.state.allItems || [], {
      activeCollections: loadCommercialCollections(),
      blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi'))
    });
    if (blockedInfo.removable.length === 0) {
      this.onShowToast?.('No hay fotos bloqueadas pendientes de limpiar');
      return;
    }
    this.open('confirmCleanBlocked');
  }

  renderCleanBlockedConfirmOverlay() {
    const blockedInfo = collectRemovableBlockedItems(this.state.allItems || [], {
      activeCollections: loadCommercialCollections(),
      blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi'))
    });
    const spec = buildCleanBlockedPhotosConfirmation({
      count: blockedInfo.removable.length,
      skippedProtectedCount: blockedInfo.skippedProtectedCount
    });
    if (!spec) {
      this.close();
      return;
    }
    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    const curLangClean = getLang();
    const cleanTitle = curLangClean === 'es' ? spec.title : t('clean.blockedTitle', { count: blockedInfo.removable.length });
    const cleanSummary = curLangClean === 'es' ? spec.summaryLine : t('clean.blockedSummary', { count: blockedInfo.removable.length });
    const cleanCancel = curLangClean === 'es' ? spec.cancelLabel : t('clean.cancel');
    const cleanConfirm = curLangClean === 'es' ? spec.confirmLabel : t('clean.blockedConfirm');
    stack.innerHTML = `
      <div class="jp-detail-card" style="border:1px solid #F2B8B5;background:#FFFFFF;">
        <div class="auth-badge" style="background:#FCE8E6;color:#B3261E;display:inline-flex;align-items:center;gap:6px;">
          ${this.ic('shield', { size: 15, color: '#B3261E' })}
          <span>${this.escAttr(t('clean.blockedBadge'))}</span>
        </div>
        <div class="auth-title" style="font-size:0.98rem;color:#B3261E;">${this.escAttr(cleanTitle)}</div>

        <div class="jp-section" style="background:#FEF2F2;border:1px solid #FECACA;display:flex;flex-direction:column;gap:6px;">
          <div style="font-size:0.78rem;color:#1F2937;font-weight:700;line-height:1.4;">${this.escAttr(cleanSummary)}</div>
          <div style="font-size:0.73rem;color:#374151;line-height:1.42;">${this.escAttr(spec.rightsLine)}</div>
          <div style="font-size:0.70rem;color:#7F1D1D;line-height:1.38;">${this.escAttr(spec.billingNote)}</div>
        </div>

        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button type="button" class="sub-fn-btn" id="clean-blocked-cancel" style="flex:1;justify-content:center;">${this.escAttr(cleanCancel)}</button>
          <button type="button" class="sub-fn-btn" id="clean-blocked-exec" style="flex:1;justify-content:center;background:#B3261E;border-color:#B3261E;color:#FFFFFF;font-weight:700;">${this.escAttr(cleanConfirm)}</button>
        </div>
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    stack.querySelector('.jp-detail-card')?.addEventListener('click', (e) => e.stopPropagation());

    document.getElementById('clean-blocked-cancel')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
    document.getElementById('clean-blocked-exec')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const btn = document.getElementById('clean-blocked-exec');
      if (btn) btn.disabled = true;
      await this.onCleanBlockedPhotos?.();
      this.close();
    });
  }

  renderClearGalleryConfirmOverlay() {
    const spec = buildClearGalleryConfirmation({ photoCount: this.state.userUploadCount || 0 });
    if (!spec) {
      this.onResetFilters?.();
      this.close();
      return;
    }
    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    const curLangGal = getLang();
    const galCnt = Number(this.state.userUploadCount || 0);
    const galTitle = curLangGal === 'es' ? spec.title : t('clean.galleryTitle', { count: galCnt });
    const galSummary = curLangGal === 'es' ? spec.summaryLine : t('clean.gallerySummary', { count: galCnt });
    const galCheck = curLangGal === 'es' ? spec.checkboxLabel : t('clean.galleryCheck');
    const galCancel = curLangGal === 'es' ? spec.cancelLabel : t('clean.cancel');
    const galConfirm = curLangGal === 'es' ? spec.confirmLabel : t('clean.galleryConfirm');
    stack.innerHTML = `
      <div class="jp-detail-card" style="border:1px solid #F2B8B5;background:#FFFFFF;">
        <div class="auth-badge" style="background:#FCE8E6;color:#B3261E;display:inline-flex;align-items:center;gap:6px;">
          ${this.ic('alert', { size: 15, color: '#B3261E' })}
          <span>${this.escAttr(t('clean.galleryBadge'))}</span>
        </div>
        <div class="auth-title" style="font-size:0.98rem;color:#B3261E;">${this.escAttr(galTitle)}</div>

        <div class="jp-section" style="background:#FEF2F2;border:1px solid #FECACA;display:flex;flex-direction:column;gap:6px;">
          <div style="font-size:0.78rem;color:#1F2937;line-height:1.45;">${this.escAttr(galSummary)}</div>
          <div style="font-size:0.73rem;color:#7F1D1D;line-height:1.42;">${this.escAttr(spec.warningLine)}</div>
        </div>

        <button type="button" class="sub-fn-btn tonal-md" id="clear-gal-backup-btn" style="width:100%;justify-content:center;">
          ${this.escAttr(t('clean.galleryBackupBtn'))}
        </button>

        <label style="display:flex;align-items:flex-start;gap:8px;font-size:0.74rem;color:#1F2937;cursor:pointer;padding:6px 2px;">
          <input type="checkbox" id="clear-gal-chk" style="margin-top:2px;" />
          <span>${this.escAttr(galCheck)}</span>
        </label>

        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px;">
          <button type="button" class="sub-fn-btn" id="clear-gal-cancel" style="flex:1;justify-content:center;">${this.escAttr(galCancel)}</button>
          <button type="button" class="sub-fn-btn" id="clear-gal-exec" disabled style="flex:1.25;justify-content:center;background:#B3261E;color:#FFFFFF;border-color:#B3261E;opacity:0.45;cursor:not-allowed;">${this.escAttr(galConfirm)}</button>
        </div>
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    stack.querySelector('.jp-detail-card')?.addEventListener('click', (e) => e.stopPropagation());

    const chk = document.getElementById('clear-gal-chk');
    const execBtn = document.getElementById('clear-gal-exec');
    chk?.addEventListener('change', (e) => {
      e.stopPropagation();
      const ready = Boolean(chk.checked);
      if (execBtn) {
        execBtn.disabled = !ready;
        execBtn.style.opacity = ready ? '1' : '0.45';
        execBtn.style.cursor = ready ? 'pointer' : 'not-allowed';
      }
    });

    document.getElementById('clear-gal-backup-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.state.consent?.accepted) {
        this.open('auth');
        return;
      }
      const acc = evaluateFeatureAccess(this.userProfile, 'exportVault');
      if (!acc.allowed) {
        this.openProfileUpgrade(acc.minProfile, acc.label);
        return;
      }
      this.runAuthorizedDataTransfer('export', () => this.onExportVaultBackup?.());
    });

    document.getElementById('clear-gal-cancel')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('account');
    });

    document.getElementById('clear-gal-exec')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!chk?.checked) return;
      this.onClearUserBatch?.();
      this.close();
    });
  }

  renderAccountOverlay() {
    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';

    const userCount = Number(this.state.userUploadCount || 0);
    const gpCount = Number(this.state.gpCount || 0);
    const usedBytes = Number(this.state.storageUsedBytes) || 0;
    const quotaBytes = Number(this.state.storageQuotaBytes) || 2 * 1024 * 1024 * 1024;
    const pctRaw = quotaBytes > 0 ? (usedBytes / quotaBytes) * 100 : 0;
    const pct = pctRaw > 0 && pctRaw < 1 ? '<1' : String(Math.min(100, Math.round(pctRaw)));
    const fmtSize = (b) => (b >= 1024 * 1024 * 1024 ? `${(b / 1073741824).toFixed(2)} GB` : `${(b / 1048576).toFixed(1)} MB`);
    const planText = t(`profile.${this.userProfile}`) || PROFILE_LABELS[this.userProfile] || t('profile.PI');

    let ppBalance = Number(this.payState?.account?.ppBalanceUsd);
    let withdrawableUsd = Number(this.payState?.account?.withdrawableUsd);
    if (!Number.isFinite(ppBalance) || !Number.isFinite(withdrawableUsd)) {
      try {
        const saved = JSON.parse(localStorage.getItem('joubipick_commercial_ledger_v1') || 'null');
        if (!Number.isFinite(ppBalance)) ppBalance = Number(saved?.balanceJpk || 0);
        if (!Number.isFinite(withdrawableUsd)) withdrawableUsd = Number(saved?.withdrawableJpk || 0);
      } catch {
        if (!Number.isFinite(ppBalance)) ppBalance = 0;
        if (!Number.isFinite(withdrawableUsd)) withdrawableUsd = 0;
      }
    }

    const greetingText = this.userProfile === 'PI'
      ? t('account.greetingWelcome')
      : t('account.greetingUser', { name: this.escAttr(this.getProfileDisplayName()) });
    const heroBtnLabel = this.userProfile === 'PI'
      ? t('account.upgradePe')
      : (this.userProfile === 'PE' ? t('account.upgradePp') : t('account.viewBenefits'));
    const usageDetail = t('account.usageDetail', { used: fmtSize(usedBytes), quota: fmtSize(quotaBytes) });

    stack.innerHTML = `
      <div class="g1-account-shell">
        <div class="g1-greeting" style="display:flex;align-items:center;justify-content:center;gap:8px;">
          <span>${greetingText}</span>
          ${this.userProfile !== 'PI' ? `<button type="button" class="g1-link-btn" id="g1-edit-name-btn" style="font-size:0.72rem;">${this.escAttr(t('account.edit'))}</button>` : ''}
        </div>

        <div class="g1-hero-card">
          <div class="g1-hero-top">
            <div>
              <div class="g1-hero-label">${this.escAttr(t('account.levelLabel'))}</div>
              <div class="g1-hero-title">${planText.replace('Plus', '<span class="accent-plus">Plus</span>')}</div>
            </div>
            <button type="button" class="g1-pill-btn" id="g1-upgrade-btn">${this.escAttr(heroBtnLabel)}</button>
          </div>
          <div class="g1-hero-sub">
            ${this.escAttr(this.userProfile === 'PI' ? t('account.descPI') : (this.userProfile === 'PE' ? t('account.descPE') : t('account.descPP')))} · <button type="button" class="g1-link-btn" id="g1-benefits-btn">${this.escAttr(t('account.viewBenefits'))}</button>
          </div>
        </div>

        <div class="g1-section-title">${this.escAttr(t('account.sectionTitle'))}</div>

        <div class="g1-cards-grid">
          <div class="g1-mini-card">
            <div class="g1-mini-title">${this.escAttr(t('account.myPhotos'))}</div>
            <div class="g1-ring">${userCount}</div>
            <div class="g1-mini-sub">${this.escAttr(t('account.myPhotosSub'))}</div>
            <button type="button" class="g1-link-btn" id="g1-view-vault">${this.escAttr(t('account.open'))}</button>
          </div>

          <div class="g1-mini-card">
            <div class="g1-mini-title">${this.escAttr(t('account.payments'))}</div>
            <div class="g1-mini-metric" style="font-size:1.02rem;padding:8px 0;">$${ppBalance.toFixed(2)} PP</div>
            <div class="g1-mini-sub">${this.escAttr(withdrawableUsd > 0 ? t('account.withdrawable', { amount: withdrawableUsd.toFixed(2) }) : t('account.paymentsSub'))}</div>
            <button type="button" class="g1-link-btn" id="g1-open-payments">${this.escAttr(t('account.openPayments'))}</button>
          </div>

          <div class="g1-mini-card">
            <div class="g1-mini-title">${this.escAttr(t('account.backup'))}</div>
            <div class="g1-mini-metric" style="font-size:0.9rem;padding:8px 0;color:${this.state.consent?.accepted ? '#137333' : '#B06000'};">${this.escAttr(this.state.consent?.accepted ? t('account.backupActive') : t('account.backupPending'))}</div>
            <div class="g1-mini-sub">${this.escAttr(t('account.backupSub', { count: userCount }))}</div>
            <button type="button" class="g1-link-btn" id="g1-backup-btn">${this.escAttr(t('account.saveExport'))}</button>
          </div>

          <div class="g1-mini-card">
            <div class="g1-mini-title">${this.escAttr(t('account.spaceUsed'))}</div>
            <div class="g1-ring">${pct}%</div>
            <div class="g1-mini-sub">${this.escAttr(usageDetail)}</div>
            <button type="button" class="g1-link-btn" id="g1-view-gp">${this.escAttr(t('account.viewGallery'))}</button>
          </div>
        </div>

        <button type="button" class="sub-fn-btn tonal-md" id="g1-open-analytics" style="width:100%;justify-content:center;gap:6px;margin-top:4px;font-weight:700;">
          ${this.ic('chart', { size: 15 })}
          <span>${this.escAttr(t('analytics.entry.accountBtn'))}</span>
        </button>

        <details class="jp-tech-details" style="width:100%;margin-top:2px;">
          <summary>${this.escAttr(t('account.maintenanceTitle'))}</summary>
          <div class="jp-tech-details-body" style="display:flex;flex-direction:column;gap:8px;">
            <div>${gpCount} foto${gpCount === 1 ? '' : 's'} · ${this.escAttr(usageDetail)}</div>
            <div>PP: <strong>$${ppBalance.toFixed(2)}</strong> · ${this.escAttr(t('account.withdrawable', { amount: withdrawableUsd.toFixed(2) }))}</div>
            ${(() => {
              const blockedAcct = collectRemovableBlockedItems(this.state.allItems || [], {
                activeCollections: loadCommercialCollections(),
                blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi'))
              });
              return blockedAcct.removable.length > 0 ? `
                <button type="button" class="sub-fn-btn" id="g1-clean-blocked-btn" style="width:100%;justify-content:center;color:#B3261E;background:#FEF2F2;border-color:#F2B8B5;font-weight:700;">
                  ${this.escAttr(t('account.cleanBlocked', { count: blockedAcct.removable.length }))}
                </button>
              ` : '';
            })()}
            ${userCount > 0 ? `
              <button type="button" class="sub-fn-btn" id="g1-clear-gallery-btn" style="width:100%;justify-content:center;color:#B3261E;background:#FEF2F2;border-color:#F2B8B5;font-weight:600;">
                ${this.escAttr(t('account.clearGallery'))}
              </button>
            ` : `
              <button type="button" class="sub-fn-btn" id="g1-reset-filters-btn" style="width:100%;justify-content:center;">
                ${this.escAttr(t('account.resetFilters'))}
              </button>
            `}
          </div>
        </details>
      </div>
    `;

    this.floatingLayer.appendChild(stack);
    stack.querySelector('.g1-account-shell')?.addEventListener('click', (e) => e.stopPropagation());

    document.getElementById('g1-edit-name-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = window.prompt(t('account.promptName'), this.getProfileDisplayName());
      if (next && next.trim()) {
        try { localStorage.setItem('joubipick_profile_name', next.trim()); } catch {}
        this.render();
      }
    });
    document.getElementById('g1-upgrade-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.userProfile === 'PP') {
        this.open('menu', 'mercado');
      } else {
        this.openProfileUpgrade(this.userProfile === 'PI' ? 'PE' : 'PP', 'Mejora de plan desde tu cuenta');
      }
    });
    document.getElementById('g1-benefits-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('menu', 'mercado');
    });
    document.getElementById('g1-view-vault')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('vault');
    });
    document.getElementById('g1-open-payments')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.commercialTab = 'topup';
      this.open('commercial');
    });
    document.getElementById('g1-open-analytics')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.analyticsTab = this.analyticsTab || 'portfolio';
      this.open('analytics');
    });
    document.getElementById('g1-view-gp')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onFilterMyGallery?.();
      this.close();
    });
    document.getElementById('g1-backup-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.state.consent?.accepted) {
        this.open('auth');
        return;
      }
      const acc = evaluateFeatureAccess(this.userProfile, 'exportVault');
      if (!acc.allowed) {
        this.openProfileUpgrade(acc.minProfile, acc.label);
        return;
      }
      this.runAuthorizedDataTransfer('export', () => this.onExportVaultBackup?.());
    });
    document.getElementById('g1-clean-blocked-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.requestCleanBlockedPhotos();
    });
    document.getElementById('g1-clear-gallery-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.requestClearUserGallery();
    });
    document.getElementById('g1-reset-filters-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onResetFilters?.();
      this.close();
    });
  }

  renderInstallShortcutBlock(container, { compact = false } = {}) {
    if (!container) return;
    const st = this.state.pwaInstall;
    if (!st || !st.visible) return;

    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin-top:4px;';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = compact ? 'sub-fn-btn' : 'sub-fn-btn tonal-md';
    btn.dataset.installShortcut = '1';
    const badgeHtml = `<span style="background:#E8F0FE;color:#0B57D0;border-radius:999px;padding:2px 8px;font-size:0.66rem;font-weight:700;white-space:nowrap;">${this.escAttr(st.badge || 'Acceso directo')}</span>`;
    if (compact) {
      btn.innerHTML = `<span class="menu-flat-label">${this.renderFlatIcon('smartphone', 0)}<span>${this.escAttr(st.label)}</span></span>${badgeHtml}`;
    } else {
      btn.innerHTML = `<span class="jp-btn-ic">${this.ic('smartphone', { size: 14 })}<span>${this.escAttr(st.label)}</span></span>${badgeHtml}`;
    }
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (st.mode === 'native_prompt') {
        this.onInstallShortcut?.();
      } else {
        this.installGuideOpen = !this.installGuideOpen;
        this.render();
      }
    });
    wrap.appendChild(btn);

    if (this.installGuideOpen && Array.isArray(st.instructions) && st.instructions.length > 0) {
      const guide = document.createElement('div');
      guide.style.cssText = 'background:#F8FAFC;border:1px solid #DADCE0;border-radius:12px;padding:9px 10px;display:flex;flex-direction:column;gap:5px;font-size:0.71rem;color:#334155;line-height:1.42;';
      const head = document.createElement('div');
      head.style.cssText = 'font-weight:700;color:#202124;font-size:0.72rem;';
      head.textContent = st.subtitle || 'Cómo crear el acceso directo';
      guide.appendChild(head);

      const list = document.createElement('ol');
      list.style.cssText = 'margin:0;padding-left:16px;display:flex;flex-direction:column;gap:3px;';
      st.instructions.forEach((step) => {
        const li = document.createElement('li');
        li.textContent = step;
        list.appendChild(li);
      });
      guide.appendChild(list);
      wrap.appendChild(guide);
    }

    container.appendChild(wrap);
  }

  renderInstallGuideOverlay() {
    const st = this.state.pwaInstall || { visible: true, mode: 'browser_menu_guide', label: 'Crear acceso directo en pantalla', subtitle: 'Agrega JoubiPick a tu pantalla de inicio', instructions: [] };
    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';

    const card = document.createElement('div');
    card.className = 'auth-card';
    card.style.cssText = 'max-width:340px;display:flex;flex-direction:column;gap:11px;';

    const header = document.createElement('div');
    header.style.cssText = 'display:flex;align-items:center;gap:11px;';
    header.innerHTML = `
      <img src="./icons/icon-192.png" alt="JoubiPick" width="44" height="44" style="border-radius:12px;border:1px solid #E8EAED;flex-shrink:0;background:#FFFFFF;" />
      <div style="display:flex;flex-direction:column;gap:2px;min-width:0;">
        <div class="auth-title" style="font-size:0.96rem;margin:0;line-height:1.25;">Acceso directo en tu pantalla</div>
        <div style="font-size:0.73rem;color:var(--md-text-secondary);line-height:1.35;">${this.escAttr(st.subtitle || 'Abre JoubiPick en 1 toque')}</div>
      </div>
    `;
    card.appendChild(header);

    const swReady = typeof navigator !== 'undefined' && Boolean(navigator.serviceWorker?.controller);
    const statusPill = document.createElement('div');
    statusPill.style.cssText = swReady
      ? 'align-self:flex-start;background:#E6F4EA;color:#137333;border-radius:999px;padding:3px 9px;font-size:0.68rem;font-weight:700;'
      : 'align-self:flex-start;background:#FEF7E0;color:#B06000;border-radius:999px;padding:3px 9px;font-size:0.68rem;font-weight:700;';
    statusPill.textContent = swReady
      ? 'SW activo · Manifiesto listo'
      : 'Recarga la página para activar modo app';
    card.appendChild(statusPill);

    if (st.mode === 'native_prompt') {
      const p = document.createElement('div');
      p.style.cssText = 'font-size:0.76rem;color:#334155;line-height:1.45;';
      p.textContent = 'Agrega el ícono oficial de JoubiPick para entrar directo en pantalla completa, sin barra del navegador.';
      card.appendChild(p);

      const installBtn = document.createElement('button');
      installBtn.type = 'button';
      installBtn.className = 'sub-fn-btn primary-md';
      installBtn.style.justifyContent = 'center';
      installBtn.innerHTML = `<span class="jp-btn-ic">${this.ic('smartphone', { size: 15 })}<span>Instalar JoubiPick ahora</span></span>`;
      installBtn.addEventListener('click', async (ev) => {
        ev.stopPropagation();
        await this.onInstallShortcut?.();
        if (this.state.pwaInstall?.isInstalled) {
          this.close();
        }
      });
      card.appendChild(installBtn);

      if (st.androidApkUrl) {
        const apkLink = document.createElement('a');
        apkLink.href = st.androidApkUrl;
        apkLink.setAttribute('download', 'JoubiPick.apk');
        apkLink.target = '_blank';
        apkLink.rel = 'noopener';
        apkLink.className = 'sub-fn-btn tonal-md';
        apkLink.style.cssText = 'justify-content:center;text-decoration:none;';
        apkLink.innerHTML = `<span class="jp-btn-ic">${this.ic('download', { size: 14 })}<span>Descargar App Android (JoubiPick.apk)</span></span>`;
        apkLink.addEventListener('click', (ev) => ev.stopPropagation());
        card.appendChild(apkLink);
      }
    } else if (st.androidApkUrl) {
      const apkLink = document.createElement('a');
      apkLink.href = st.androidApkUrl;
      apkLink.setAttribute('download', 'JoubiPick.apk');
      apkLink.target = '_blank';
      apkLink.rel = 'noopener';
      apkLink.className = 'sub-fn-btn primary-md';
      apkLink.style.cssText = 'justify-content:center;text-decoration:none;';
      apkLink.innerHTML = `<span class="jp-btn-ic">${this.ic('download', { size: 15 })}<span>Descargar e instalar App (JoubiPick.apk)</span></span>`;
      apkLink.addEventListener('click', (ev) => ev.stopPropagation());
      card.appendChild(apkLink);

      const desc = document.createElement('div');
      desc.style.cssText = 'font-size:0.74rem;color:#334155;line-height:1.42;';
      desc.textContent = 'Descarga el instalador oficial y toca el archivo para poner el ícono JP directo en tu pantalla de aplicaciones.';
      card.appendChild(desc);

      if (Array.isArray(st.instructions) && st.instructions.length > 0) {
        const browserDetails = document.createElement('details');
        browserDetails.className = 'jp-tech-details';
        browserDetails.innerHTML = `<summary>¿Prefieres acceso directo desde el navegador?</summary>`;
        const body = document.createElement('div');
        body.className = 'jp-tech-details-body';

        const list = document.createElement('ol');
        list.style.cssText = 'margin:0;padding-left:18px;display:flex;flex-direction:column;gap:5px;font-size:0.72rem;color:#202124;line-height:1.4;';
        st.instructions.forEach((step) => {
          const li = document.createElement('li');
          li.textContent = step;
          list.appendChild(li);
        });
        body.appendChild(list);

        if (st.androidTip) {
          const tip = document.createElement('div');
          tip.style.cssText = 'margin-top:6px;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:8px;padding:7px 9px;font-size:0.7rem;color:#1E3A8A;line-height:1.38;';
          tip.textContent = st.androidTip;
          body.appendChild(tip);
        }

        browserDetails.appendChild(body);
        card.appendChild(browserDetails);
      }
    } else if (Array.isArray(st.instructions) && st.instructions.length > 0) {
      const box = document.createElement('div');
      box.style.cssText = 'background:#F8FAFC;border:1px solid #DADCE0;border-radius:12px;padding:10px 12px;';
      const list = document.createElement('ol');
      list.style.cssText = 'margin:0;padding-left:18px;display:flex;flex-direction:column;gap:6px;font-size:0.75rem;color:#202124;line-height:1.42;';
      st.instructions.forEach((step) => {
        const li = document.createElement('li');
        li.textContent = step;
        list.appendChild(li);
      });
      box.appendChild(list);
      card.appendChild(box);

      if (st.androidTip) {
        const tip = document.createElement('div');
        tip.style.cssText = 'background:#EFF6FF;border:1px solid #BFDBFE;border-radius:10px;padding:8px 10px;font-size:0.71rem;color:#1E3A8A;line-height:1.4;';
        tip.textContent = st.androidTip;
        card.appendChild(tip);
      }
    }

    const footer = document.createElement('div');
    footer.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:2px;';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'sub-fn-btn';
    copyBtn.style.cssText = 'width:auto;padding:8px 12px;justify-content:center;';
    copyBtn.innerHTML = `<span class="jp-btn-ic">${this.ic('link', { size: 13 })}<span>Copiar enlace</span></span>`;
    copyBtn.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const url = typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://joubipick.pages.dev/';
      try {
        await navigator.clipboard.writeText(url);
        this.onShowToast?.('Enlace copiado · Ábrelo en Chrome, Brave o Edge');
      } catch {
        this.onShowToast?.(url);
      }
    });
    footer.appendChild(copyBtn);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = st.mode === 'native_prompt' ? 'sub-fn-btn' : 'sub-fn-btn primary-md';
    closeBtn.style.cssText = 'width:auto;padding:8px 16px;justify-content:center;';
    closeBtn.textContent = st.mode === 'native_prompt' ? 'Más tarde' : 'Entendido';
    closeBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.close();
    });
    footer.appendChild(closeBtn);
    card.appendChild(footer);

    card.addEventListener('click', (e) => e.stopPropagation());
    stack.appendChild(card);
    this.floatingLayer.appendChild(stack);
  }

  renderMenuOverlay() {
    const MENU_GROUPS = [
      {
        id: 'principal',
        label: t('menu.principal'),
        icon: 'folder',
        theme: 'theme-cyan',
        profiles: ['PI', 'PE', 'PP'],
        functions: [
          { label: t('menu.myPhotos', { count: this.state.userUploadCount || 0 }), act: 'openVault' },
          { label: t('menu.permissions'), act: 'openAuth' },
          {
            label: t('menu.onlyMyPhotos', { count: this.state.gpTotalCount ?? this.state.gpCount ?? 0 }),
            act: 'filterMyGallery',
            minProfile: 'PI',
            isActive: Boolean(this.state.onlyMyGallery)
          },
          {
            label: t('menu.onlyCollections', { count: this.state.collectionsItemsCount || 0 }),
            act: 'filterCollectionsMode',
            minProfile: 'PI',
            isActive: Boolean(this.state.onlyCollectionsMode)
          },
          {
            label: t('menu.filterDates'),
            act: 'openDateRange',
            minProfile: 'PI',
            isActive: isDateFilterActive(this.state.dateFilter) && normalizeDateFilter(this.state.dateFilter).mode === 'range'
          },
          { label: t('menu.shareGallery'), act: 'shareCp', minProfile: 'PE', featureId: 'shareCp' },
          { label: t('menu.catalog'), act: 'openCollections' }
        ]
      },
      {
        id: 'dimensiones',
        label: t('menu.dimensions'),
        icon: 'layers',
        theme: 'theme-gold',
        profiles: ['PI', 'PE', 'PP'],
        isPonder: true
      },
      {
        id: 'mercado',
        label: t('menu.market'),
        icon: 'market',
        theme: 'theme-green',
        profiles: ['PI', 'PE', 'PP'],
        functions: [
          { label: t('menu.inspectCenter'), act: 'inspectCenter' },
          { label: t('menu.createCollection'), act: 'openCollectionBuilder', minProfile: 'PP', featureId: 'createCollections' },
          { label: t('menu.certificates'), act: 'openCertificate', minProfile: 'PP', featureId: 'iduCertificates' }
        ]
      },
      {
        id: 'ai',
        label: t('menu.ai'),
        icon: 'ai',
        theme: 'theme-cyan',
        profiles: ['PI', 'PE', 'PP'],
        functions: [
          { label: t('menu.aiRun'), act: 'openAiHub', tab: 'engine' },
          { label: t('menu.aiList'), act: 'openAiHub', tab: 'ad' },
          { label: t('menu.aiCloud'), act: 'openAiHub', tab: 'cjt' }
        ]
      },
      {
        id: 'config',
        label: t('menu.config'),
        icon: 'sliders',
        theme: 'theme-red',
        profiles: ['PI', 'PE', 'PP'],
        isConfig: true
      }
    ];

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-left';

    MENU_GROUPS.forEach((group, groupIdx) => {
      const unlocked = this.hasAccess(group.profiles);
      const isExpanded = this.expandedBoxId === group.id;

      const box = document.createElement('div');
      box.className = `float-box ${group.theme} ${isExpanded ? 'is-expanded' : ''} ${unlocked ? '' : 'is-locked'}`;

      const head = document.createElement('button');
      head.type = 'button';
      head.className = 'float-box-head';
      head.dataset.menuGroup = group.id;
      head.innerHTML = `
        ${this.renderFlatIcon(group.icon || 'globe', groupIdx)}
        <span class="float-box-label">${group.label}</span>
        ${unlocked ? '' : `<span class="float-box-meta">${this.escAttr(t('menu.locked'))}</span>`}
      `;
      head.addEventListener('click', (e) => {
        e.stopPropagation();
        this.expandedBoxId = isExpanded ? null : group.id;
        this.render();
      });
      box.appendChild(head);

      if (isExpanded) {
        const body = document.createElement('div');
        body.className = 'float-box-body';

        if (group.isConfig) {
          const verified = getProfileVerificationState();
          const testMode = isProfileTestModeEnabled();
          const title = document.createElement('div');
          title.style.cssText = 'font-size:0.74rem;font-weight:600;color:var(--md-text-secondary);margin-bottom:4px;';
          title.textContent = `${t('profile.currentLevel', { level: t(`profile.${this.userProfile}`) })}${verified.verifiedAt ? ` · ${t('profile.verified')}` : ''}`;
          body.appendChild(title);

          const langBox = document.createElement('div');
          langBox.style.cssText = 'margin:4px 0 8px 0;padding:7px 9px;border-radius:10px;background:#F8FAFC;border:1px solid #E2E8F0;';
          const curLang = getLang();
          langBox.innerHTML = `
            <div style="font-size:0.69rem;font-weight:700;color:#0F172A;display:flex;align-items:center;gap:5px;">
              ${this.ic('globe', { size: 13 })}
              <span>${this.escAttr(t('lang.label'))}</span>
            </div>
            <div class="jp-lang-switch">
              ${SUPPORTED_LANGS.map((code) => `<button type="button" class="jp-lang-btn ${curLang === code ? 'is-active' : ''}" data-jp-lang="${code}">${this.escAttr(t(`lang.${code}`))}</button>`).join('')}
            </div>
            <div style="font-size:0.62rem;color:#64748B;margin-top:4px;">${this.escAttr(t('lang.autoHint'))}</div>
          `;
          langBox.querySelectorAll('[data-jp-lang]').forEach((btn) => {
            btn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              const nextCode = btn.getAttribute('data-jp-lang') || 'es';
              setLang(nextCode);
              this.onShowToast?.(t('lang.changedToast', { lang: t(`lang.${nextCode}`) }));
              this.render();
            });
          });
          body.appendChild(langBox);

          const soundBox = document.createElement('div');
          soundBox.style.cssText = 'margin:0 0 8px 0;padding:7px 9px;border-radius:10px;background:#F8FAFC;border:1px solid #E2E8F0;';
          const soundOn = isSoundEnabled();
          soundBox.innerHTML = `
            <div style="font-size:0.69rem;font-weight:700;color:#0F172A;display:flex;align-items:center;gap:5px;">
              ${this.ic(soundOn ? 'volumeOn' : 'volumeOff', { size: 13 })}
              <span>${this.escAttr(t('sound.label'))}</span>
            </div>
            <div class="jp-lang-switch">
              <button type="button" class="jp-lang-btn ${soundOn ? 'is-active' : ''}" data-jp-sound="on">${this.escAttr(t('sound.on'))}</button>
              <button type="button" class="jp-lang-btn ${!soundOn ? 'is-active' : ''}" data-jp-sound="off">${this.escAttr(t('sound.off'))}</button>
            </div>
            <div style="font-size:0.62rem;color:#64748B;margin-top:4px;">${this.escAttr(t('sound.hint'))}</div>
          `;
          soundBox.querySelectorAll('[data-jp-sound]').forEach((btn) => {
            btn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              const nextOn = btn.getAttribute('data-jp-sound') === 'on';
              setSoundEnabled(nextOn);
              if (nextOn) playUiSound('pick', { force: true });
              this.onShowToast?.(t(nextOn ? 'sound.enabledToast' : 'sound.disabledToast'));
              this.render();
            });
          });
          body.appendChild(soundBox);

          if (this.userProfile !== 'PP') {
            const upBtn = document.createElement('button');
            upBtn.type = 'button';
            upBtn.className = 'sub-fn-btn primary-md';
            upBtn.style.justifyContent = 'center';
            upBtn.textContent = this.userProfile === 'PI'
              ? t('profile.upgradeToPe')
              : t('profile.upgradeToPp');
            upBtn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              this.openProfileUpgrade(this.userProfile === 'PI' ? 'PE' : 'PP', t('cfg.upgradeReasonFromCfg'));
            });
            body.appendChild(upBtn);
          }

          const actState = this.state.accountActivity || getAccountActivityState();
          const inactEval = evaluateAccountInactivity(actState.lastActivityAt);
          const validCount = Number(this.state.validUserUfCount || 0);
          const refProgress = this.state.referralProgress || { activeCount: 0, requiredReferrals: Number(getPolicyParam('referralsRequiredPE') ?? 3), minValidUfPerInvitee: Number(getPolicyParam('referralMinValidUf') ?? 5), invitees: [] };
          const activeRefs = Number(refProgress.activeCount || 0);
          const nextTier = this.userProfile === 'PI' ? 'PE' : 'PP';
          const tierElig = evaluateProfileUpgradeEligibility({
            targetProfile: nextTier,
            validUfCount: validCount,
            activeReferralsCount: activeRefs,
            currentProfile: this.userProfile,
            bypassThresholds: Boolean(isOwnerSessionActive() || isProfileTestModeEnabled())
          });
          const statusColor = inactEval.status === 'active'
            ? '#137333'
            : (inactEval.status === 'inactive' ? '#B06000' : '#B3261E');
          const statusBg = inactEval.status === 'active'
            ? '#E6F4EA'
            : (inactEval.status === 'inactive' ? '#FEF7E0' : '#FCE8E6');
          const lastActDate = actState.lastActivityAt
            ? formatDate(actState.lastActivityAt)
            : t('cfg.today');

          const lifecycleBox = document.createElement('div');
          lifecycleBox.style.cssText = 'margin-top:8px;padding:8px 10px;border-radius:10px;background:#F1F3F4;border:1px solid #DADCE0;display:flex;flex-direction:column;gap:6px;font-size:0.72rem;color:#202124;';
          lifecycleBox.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <span style="font-weight:700;">${this.escAttr(t('cfg.statusLabel'))}</span>
              <span style="padding:2px 8px;border-radius:999px;font-weight:700;font-size:0.68rem;background:${statusBg};color:${statusColor};">${this.escAttr(ACCOUNT_STATE_LABELS[inactEval.status] || inactEval.label)}</span>
            </div>
            ${inactEval.status !== 'active' ? `<button type="button" class="sub-fn-btn" id="cfg-reactivate-account-btn" style="justify-content:center;background:#E6F4EA;color:#0D652D;border-color:#137333;">${this.escAttr(t('cfg.reactivateNow'))}</button>` : ''}
            <div style="border-top:1px solid #DADCE0;padding-top:6px;display:flex;flex-direction:column;gap:4px;">
              <div style="display:flex;justify-content:space-between;font-size:0.69rem;">
                <span style="font-weight:600;">${this.escAttr(this.userProfile === 'PP' ? t('cfg.approvedPhotos') : t('cfg.progressTo', { tier: nextTier }))}</span>
                <span style="font-weight:700;color:#0B57D0;">${this.escAttr(this.userProfile === 'PP' ? t('cfg.photosMaxLevel', { count: validCount }) : t('cfg.photosApprovedCount', { current: validCount, required: tierElig.requiredUfCount }))}</span>
              </div>
              <div style="height:6px;border-radius:999px;background:#DADCE0;overflow:hidden;">
                <div style="height:100%;width:${this.userProfile === 'PP' ? 100 : tierElig.progressPct}%;background:${this.userProfile === 'PP' || tierElig.progressPct >= 100 ? '#137333' : '#0B57D0'};"></div>
              </div>
              ${this.userProfile !== 'PP' && tierElig.requiredReferralsCount > 0 ? `
                <div style="display:flex;justify-content:space-between;font-size:0.69rem;margin-top:4px;">
                  <span style="font-weight:600;">${this.escAttr(t('cfg.activeInvitees', { minUf: tierElig.referralMinValidUf }))}</span>
                  <span style="font-weight:700;color:${tierElig.referralsMet ? '#137333' : '#0B57D0'};">${activeRefs} / ${tierElig.requiredReferralsCount}</span>
                </div>
                <div style="height:6px;border-radius:999px;background:#DADCE0;overflow:hidden;">
                  <div style="height:100%;width:${tierElig.referralsProgressPct}%;background:${tierElig.referralsMet ? '#137333' : '#0B57D0'};"></div>
                </div>
                <button type="button" class="sub-fn-btn" id="cfg-invite-share-btn" style="margin-top:4px;justify-content:center;gap:6px;">${this.ic('share', { size: 14 })}<span>${this.escAttr(t('cfg.invitePioneersBtn'))}</span></button>
              ` : ''}
            </div>
          `;
          body.appendChild(lifecycleBox);

          lifecycleBox.querySelector('#cfg-invite-share-btn')?.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.shareOrCopyReferralLink();
          });
          lifecycleBox.querySelector('#cfg-reactivate-account-btn')?.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.onReactivateAccount?.();
            this.render();
          });

          const updState = this.state.appUpdateState || null;
          const isNativeCfg = Boolean(this.state.isNativeApp);
          const curVerLabel = isNativeCfg ? `APK ${CURRENT_APK_VERSION_NAME}` : CURRENT_PWA_VERSION;
          const updAvailable = Boolean(updState?.updateAvailable);
          const versionBox = document.createElement('div');
          versionBox.style.cssText = 'margin-top:6px;padding:7px 10px;border-radius:10px;background:#FFFFFF;border:1px solid #DADCE0;display:flex;flex-direction:column;gap:5px;font-size:0.70rem;color:#202124;';
          versionBox.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
              <span style="font-weight:600;">${this.escAttr(t('cfg.installedVersion'))}</span>
              <strong style="color:${updAvailable ? '#B06000' : '#137333'};">${this.escAttr(curVerLabel)}${updAvailable && updState.latestVersion ? ` → ${this.escAttr(updState.latestVersion)}` : ` · ${this.escAttr(t('cfg.upToDate'))}`}</strong>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="sub-fn-btn ${updAvailable ? 'primary-md' : ''}" id="cfg-check-update-btn" style="flex:1;justify-content:center;">${this.escAttr(updAvailable ? (isNativeCfg ? t('cfg.downloadUpdate') : t('cfg.updateNow')) : t('cfg.checkUpdates'))}</button>
              <button type="button" class="sub-fn-btn" id="cfg-update-help-btn" style="flex:1;justify-content:center;">${this.escAttr(t('cfg.howToUpdate'))}</button>
            </div>
          `;
          body.appendChild(versionBox);
          versionBox.querySelector('#cfg-check-update-btn')?.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (updAvailable) {
              this.onApplyAppUpdate?.();
            } else {
              this.onCheckAppUpdate?.();
            }
          });
          versionBox.querySelector('#cfg-update-help-btn')?.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.open('updateGuide');
          });
          if (typeof window !== 'undefined' && /(?:^|\.)github\.io$/i.test(window.location.hostname || '')) {
            const legacyNotice = document.createElement('div');
            legacyNotice.className = 'cfg-item-box';
            legacyNotice.style.cssText = 'border:1px solid #F59E0B;background:#FFFBEB;';
            legacyNotice.innerHTML = `
              <div style="font-size:0.74rem;font-weight:700;color:#92400E;">${this.escAttr(t('cfg.legacyTitle'))}</div>
              <div style="font-size:0.69rem;color:#78350F;line-height:1.4;margin:4px 0 8px;">
                ${this.escAttr(t('cfg.legacyBody')).replace('joubipick.pages.dev', '<strong>joubipick.pages.dev</strong>')}
              </div>
              <button type="button" class="sub-fn-btn" id="cfg-open-official-pages" style="width:100%;justify-content:center;">${this.escAttr(t('cfg.legacyOpenOfficial'))}</button>
            `;
            body.appendChild(legacyNotice);
            legacyNotice.querySelector('#cfg-open-official-pages')?.addEventListener('click', (ev) => {
              ev.stopPropagation();
              window.open('https://joubipick.pages.dev/', '_blank', 'noopener');
            });
          }

          if (this.userProfile === 'PE' || this.userProfile === 'PP') {
            if (!this.pendingDowngradeConfirm) {
              const downBtn = document.createElement('button');
              downBtn.type = 'button';
              downBtn.className = 'sub-fn-btn';
              downBtn.id = 'cfg-downgrade-pi-btn';
              downBtn.style.cssText = 'margin-top:6px;justify-content:center;color:#8C1D18;border-color:#F2B8B5;background:#FFFFFF;';
              downBtn.textContent = t('cfg.downgradePiBtn');
              downBtn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                this.pendingDowngradeConfirm = true;
                this.render();
              });
              body.appendChild(downBtn);
            } else {
              const confirmBox = document.createElement('div');
              confirmBox.style.cssText = 'margin-top:6px;padding:8px 10px;border-radius:10px;background:#FCE8E6;border:1px solid #D93025;display:flex;flex-direction:column;gap:6px;font-size:0.70rem;color:#8C1D18;';
              confirmBox.innerHTML = `
                <div><strong>${this.escAttr(t('cfg.downgradeConfirmTitle'))}</strong> ${this.escAttr(t('cfg.downgradeConfirmBody'))}</div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="sub-fn-btn" id="cfg-downgrade-cancel" style="flex:1;justify-content:center;background:#FFFFFF;color:#202124;">${this.escAttr(t('cfg.downgradeCancel'))}</button>
                  <button type="button" class="sub-fn-btn" id="cfg-downgrade-confirm" style="flex:1;justify-content:center;background:#B3261E;color:#FFFFFF;border-color:#B3261E;">${this.escAttr(t('cfg.downgradeConfirmBtn'))}</button>
                </div>
              `;
              body.appendChild(confirmBox);
              confirmBox.querySelector('#cfg-downgrade-cancel')?.addEventListener('click', (ev) => {
                ev.stopPropagation();
                this.pendingDowngradeConfirm = false;
                this.render();
              });
              confirmBox.querySelector('#cfg-downgrade-confirm')?.addEventListener('click', (ev) => {
                ev.stopPropagation();
                this.pendingDowngradeConfirm = false;
                this.onDowngradeToPI?.();
                this.render();
              });
            }
          }

          if (testMode && isProfileTestModeAllowed()) {
            const row = document.createElement('div');
            row.className = 'tag-cloud';
            row.style.marginTop = '6px';
            ['PI', 'PE', 'PP'].forEach((p) => {
              const chip = document.createElement('button');
              chip.type = 'button';
              chip.className = 'pick-chip' + (this.userProfile === p ? ' active' : '');
              chip.textContent =
                p === 'PI' ? t('cfg.tierPi') : p === 'PE' ? t('cfg.tierPe') : t('cfg.tierPp');
              chip.addEventListener('click', (ev) => {
                ev.stopPropagation();
                this.userProfile = p;
                this.syncBarStates();
                this.onProfileChange?.(p);
                this.onShowToast?.(t('cfg.testModeToast', { label: chip.textContent }));
                this.render();
              });
              row.appendChild(chip);
            });
            body.appendChild(row);

            const govRow = document.createElement('div');
            govRow.className = 'tag-cloud';
            govRow.style.marginTop = '6px';
            const curGov = getGovernanceRole();
            [
              { key: GOVERNANCE_ROLES.USER, label: t('cfg.roleUser') },
              { key: GOVERNANCE_ROLES.AUDITOR, label: t('cfg.roleAuditor') },
              { key: GOVERNANCE_ROLES.ADMIN, label: t('cfg.roleAdmin') }
            ].forEach((r) => {
              const gChip = document.createElement('button');
              gChip.type = 'button';
              gChip.className = 'pick-chip' + (curGov === r.key ? ' active' : '');
              gChip.textContent = r.label;
              gChip.addEventListener('click', (ev) => {
                ev.stopPropagation();
                setGovernanceRole(r.key);
                this.onShowToast?.(t('cfg.govRoleToast', { label: r.label }));
                this.render();
              });
              govRow.appendChild(gChip);
            });
            body.appendChild(govRow);
          }

          const shieldKm = Number(getPolicyParam('peopleLocalShieldRadiusKm') ?? 50);
          const curScope = getUserDiffusionScope();
          const scopeWrap = document.createElement('div');
          scopeWrap.style.cssText = 'margin-top:6px;display:flex;flex-direction:column;gap:3px;';
          scopeWrap.innerHTML = `
            <label for="cfg-diffusion-scope" style="font-size:0.67rem;font-weight:600;color:var(--md-text-secondary);">${this.escAttr(t('cfg.whoSeesPeople'))}</label>
            <select id="cfg-diffusion-scope" class="auth-key-input" style="font-size:0.70rem;padding:6px 8px;">
              <option value="${DIFFUSION_SCOPES.GLOBAL_OUT_OF_LOCALITY}" ${curScope === DIFFUSION_SCOPES.GLOBAL_OUT_OF_LOCALITY ? 'selected' : ''}>${this.escAttr(t('cfg.scopeHideCity'))}</option>
              <option value="${DIFFUSION_SCOPES.LOCAL_COMMERCIAL}" ${curScope === DIFFUSION_SCOPES.LOCAL_COMMERCIAL ? 'selected' : ''}>${this.escAttr(t('cfg.scopeShowCity'))}</option>
              <option value="${DIFFUSION_SCOPES.PRIVATE_PEOPLE_ONLY}" ${curScope === DIFFUSION_SCOPES.PRIVATE_PEOPLE_ONLY ? 'selected' : ''}>${this.escAttr(t('cfg.scopeOnlyMe'))}</option>
            </select>
          `;
          scopeWrap.querySelector('#cfg-diffusion-scope')?.addEventListener('change', (ev) => {
            ev.stopPropagation();
            const saved = setUserDiffusionScope(ev.target.value);
            const msg = saved === DIFFUSION_SCOPES.GLOBAL_OUT_OF_LOCALITY
              ? t('cfg.scopeToastShield', { km: shieldKm })
              : (saved === DIFFUSION_SCOPES.LOCAL_COMMERCIAL
                ? t('cfg.scopeToastLocal')
                : t('cfg.scopeToastPrivate'));
            this.onShowToast?.(msg);
          });
          body.appendChild(scopeWrap);

          const guideOn = isVisualGuideEnabled();
          const guideToggle = document.createElement('label');
          guideToggle.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:0.68rem;color:var(--md-text-primary);margin-top:6px;cursor:pointer;';
          guideToggle.innerHTML = `<input type="checkbox" ${guideOn ? 'checked' : ''} /><span>${this.escAttr(t('cfg.visualGuideLabel'))}</span>`;
          guideToggle.querySelector('input')?.addEventListener('change', (ev) => {
            ev.stopPropagation();
            const next = setVisualGuideEnabled(Boolean(ev.target.checked));
            this.onShowToast?.(next ? t('cfg.visualGuideOn') : t('cfg.visualGuideOff'));
            this.applyVisualGuideCue();
          });
          body.appendChild(guideToggle);

          if ((this.state.userUploadCount || 0) > 0) {
            const clearBtn = document.createElement('button');
            clearBtn.type = 'button';
            clearBtn.className = 'sub-fn-btn';
            clearBtn.style.marginTop = '6px';
            clearBtn.innerHTML = `<span>${this.escAttr(t('cfg.clearTestPhotos'))}</span><span style="color:var(--md-primary);font-weight:700;">›</span>`;
            clearBtn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              this.requestClearUserGallery();
            });
            body.appendChild(clearBtn);
          }

          const advDetails = document.createElement('details');
          advDetails.className = 'jp-tech-details';
          advDetails.style.marginTop = '8px';
          const serverLabel = this.state.serverConnected
            ? t('cfg.serverConnected')
            : (this.state.ufiGlobalStats?.connected
              ? t('cfg.ufiNodeConnected', { nodes: this.state.ufiGlobalStats.uniqueNodes || 1 })
              : t('cfg.ufiNodeOffline'));
          const govSession = getGovernanceSession();
          advDetails.innerHTML = `
            <summary>${this.escAttr(t('cfg.advSummary'))}</summary>
            <div class="jp-tech-details-body" id="cfg-adv-body">
              <div>${this.escAttr(t('cfg.advLastAct', { date: lastActDate, inact: inactEval.inactivityDays, repose: inactEval.reposeDays }))}</div>
              <div>${this.escAttr(t('cfg.advLocalShield', { km: shieldKm }))}</div>
              <div>${this.escAttr(t('cfg.advUniqueUf', { count: this.state.activeUniqueCount || this.state.activeItems.length, server: serverLabel }))}</div>
            </div>
          `;
          const advBody = advDetails.querySelector('#cfg-adv-body');
          const ownerGovBtn = document.createElement('button');
          ownerGovBtn.type = 'button';
          ownerGovBtn.className = 'sub-fn-btn';
          ownerGovBtn.id = 'cfg-open-owner-gov';
          ownerGovBtn.style.marginTop = '4px';
          ownerGovBtn.innerHTML = `<span class="jp-btn-ic">${this.ic('shield', { size: 13 })}<span>${this.escAttr(t('cfg.ownerGovBtn'))}${govSession ? ` (${this.escAttr(govSession.role)})` : ''}</span></span><span style="color:var(--md-primary);font-weight:700;">›</span>`;
          ownerGovBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.open('ownerGovernance');
          });
          advBody?.appendChild(ownerGovBtn);

          if (isProfileTestModeAllowed()) {
            const testToggle = document.createElement('label');
            testToggle.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:0.68rem;color:var(--md-text-secondary);margin-top:4px;cursor:pointer;';
            testToggle.innerHTML = `<input type="checkbox" ${testMode ? 'checked' : ''} /><span>${this.escAttr(t('cfg.profileTestToggle'))}</span>`;
            testToggle.querySelector('input')?.addEventListener('change', (ev) => {
              ev.stopPropagation();
              setProfileTestMode(Boolean(ev.target.checked));
              this.render();
            });
            advBody?.appendChild(testToggle);
          }
          body.appendChild(advDetails);
          this.renderInstallShortcutBlock(body, { compact: false });
        } else if (group.isPonder) {
          body.innerHTML = this.renderPonderControlsHtml({ compact: true });
          this.bindPonderControls(body);
        } else {
          group.functions.forEach((fn) => {
            const fnAllowed = this.hasAccess(null, fn.minProfile);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'sub-fn-btn';
            if (fn.act) btn.dataset.menuAct = fn.act;
            if (fn.isActive) {
              btn.style.cssText = 'background:#E8F0FE;border:1px solid #0B57D0;color:#0B57D0;font-weight:700;';
            }
            btn.innerHTML = `<span>${fn.label}</span>${fnAllowed ? (fn.isActive ? `<span style="font-size:0.68rem;font-weight:800;color:#0B57D0;">${this.escAttr(t('cfg.state.active'))}</span>` : '<span style="color:var(--md-primary);font-weight:700;">›</span>') : `<span class="jp-btn-ic" style="font-size:0.72rem;color:#B06000;">${this.ic('lock', { size: 12 })}<span>${fn.minProfile}</span></span>`}`;
            btn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              if (!fnAllowed) {
                this.openProfileUpgrade(fn.minProfile, fn.label);
                return;
              }
              if (fn.act === 'openAccount') {
                this.open('account');
              } else if (fn.act === 'openVault') {
                this.open('vault');
              } else if (fn.act === 'openAuth') {
                this.open('auth');
              } else if (fn.act === 'exportVault') {
                this.runAuthorizedDataTransfer('export', () => this.onExportVaultBackup?.());
              } else if (fn.act === 'clearBatch') {
                this.requestClearUserGallery();
              } else if (fn.act === 'reset') {
                this.onResetFilters?.();
                this.close();
              } else if (fn.act === 'upload') {
                this.close();
                this.onUploadClick?.();
              } else if (fn.act === 'openEntradaGeo') {
                this.close();
                this.onOpenMap?.();
              } else if (fn.act === 'openPick') {
                this.open('pick');
              } else if (fn.act === 'openAiHub') {
                this.openAiHub(fn.tab || 'engine');
              } else if (fn.act === 'openCollections') {
                this.openCollections();
              } else if (fn.act === 'openCollectionBuilder') {
                this.close();
                this.onStartCollectionBuilder?.();
              } else if (fn.act === 'openCertificate') {
                this.onOpenCertificate?.();
              } else if (fn.act === 'openGuide') {
                this.open('guide');
              } else if (fn.act === 'filterMyGallery') {
                this.onFilterMyGallery?.();
                this.close();
              } else if (fn.act === 'filterCollectionsMode') {
                this.onFilterCollectionsMode?.();
                this.close();
              } else if (fn.act === 'openDateRange') {
                this.open('dateRange');
              } else if (fn.act === 'shareCp') {
                this.onShareCp?.();
              } else if (fn.act === 'inspectCenter') {
                this.onInspectCenter?.();
              } else if (fn.act === 'inspectCenterAd') {
                this.onInspectCenterAd?.();
              } else if (fn.act === 'info6d') {
                this.onShowToast?.('Toca cualquier UF del lienzo para abrir sus 5 POND + OPOND');
              } else if (fn.act === 'toast') {
                this.onShowToast?.(fn.msg);
              }
            });
            body.appendChild(btn);
          });
        }
        box.appendChild(body);
      }

      stack.appendChild(box);
    });

    const footer = document.createElement('div');
    footer.className = 'md-footer-links';
    footer.innerHTML = `
      <button type="button" data-foot-act="guide">Guía de uso</button>
      <button type="button" data-foot-act="rules">Normativa</button>
      <button type="button" data-foot-act="auth">Privacidad</button>
    `;
    footer.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        const act = b.dataset.footAct;
        if (act === 'guide') {
          this.open('guide');
        } else if (act === 'rules') {
          this.open('rules');
        } else if (act === 'auth') {
          this.authDetailsOpen = true;
          this.open('auth');
        }
      });
    });
    stack.appendChild(footer);

    this.floatingLayer.appendChild(stack);
  }

  renderEntradaOverlay() {
    const stack = document.createElement('div');
    stack.className = 'floating-stack align-top-left';

    const curDateFilter = normalizeDateFilter(this.state.dateFilter || DEFAULT_DATE_FILTER);
    const curDateActive = isDateFilterActive(curDateFilter);
    const curDateLabel = curDateActive ? formatDateFilterSummary(curDateFilter) : t('entry.all');

    const entryGroups = [
      { id: 'audio', label: t('entry.audio') },
      { id: 'texto', label: t('entry.text') },
      { id: 'geo', label: t('entry.geo') },
      { id: 'fecha', label: t('entry.date') },
      { id: 'imagen', label: t('entry.image') }
    ];

    entryGroups.forEach((grp) => {
      const isExpanded = this.expandedBoxId === grp.id;
      const box = document.createElement('div');
      box.className = `float-box theme-cyan ${isExpanded ? 'is-expanded' : ''}`;

      const head = document.createElement('button');
      head.type = 'button';
      head.className = 'float-box-head';
      head.dataset.entryGroup = grp.id;
      head.innerHTML = `
        <span class="md-head-dot"></span>
        <span class="float-box-label">${grp.label}</span>
        ${grp.id === 'texto' && this.state.textQuery ? `<span class="float-box-meta">"${this.state.textQuery}"</span>` : ''}
        ${grp.id === 'geo' && this.state.selectedGeo ? `<span class="float-box-meta">${this.state.selectedGeo}</span>` : ''}
        ${grp.id === 'fecha' ? `<span class="float-box-meta">${this.escAttr(curDateLabel)}</span>` : ''}
      `;
      head.addEventListener('click', (e) => {
        e.stopPropagation();
        if (grp.id !== 'audio' || isExpanded) {
          this.stopVoiceCapture();
        }
        if (grp.id === 'geo') {
          this.close();
          this.onOpenMap?.();
          return;
        }
        this.expandedBoxId = isExpanded ? null : grp.id;
        this.render();
        if (this.expandedBoxId === 'texto') {
          setTimeout(() => document.getElementById('entry-search-input')?.focus(), 40);
        }
      });
      box.appendChild(head);

      if (isExpanded) {
        const body = document.createElement('div');
        body.className = 'float-box-body';

        if (grp.id === 'texto') {
          body.innerHTML = `
            <input id="entry-search-input" class="entry-input" type="text" placeholder="${this.escAttr(t('entry.searchPlaceholder'))}" value="${this.escAttr(this.state.textQuery)}" />
            <div style="display:flex;gap:6px;">
              <button type="button" class="sub-fn-btn primary-md" id="btn-entry-search" style="flex:1;">${this.escAttr(t('entry.search'))}</button>
              <button type="button" class="sub-fn-btn" id="btn-entry-clear" style="width:auto;">${this.escAttr(t('entry.clear'))}</button>
            </div>
          `;
          box.appendChild(body);
          setTimeout(() => {
            const inp = document.getElementById('entry-search-input');
            inp?.addEventListener('click', (ev) => ev.stopPropagation());
            inp?.addEventListener('input', () => this.applyVisualGuideCue());
            inp?.addEventListener('keydown', (ev) => {
              if (ev.key === 'Enter') {
                this.onSearchText?.(inp.value.trim());
                this.close();
              }
            });
            document.getElementById('btn-entry-search')?.addEventListener('click', (ev) => {
              ev.stopPropagation();
              this.onSearchText?.((inp?.value || '').trim());
              this.close();
            });
            document.getElementById('btn-entry-clear')?.addEventListener('click', (ev) => {
              ev.stopPropagation();
              this.onSearchText?.('');
              this.render();
            });
          }, 0);
        } else if (grp.id === 'audio') {
          const currentTerms = extractContentKeywordsFromSpeech(this.state.textQuery || '');
          const voiceSupported = isVoiceSearchSupported();
          body.innerHTML = `
            <button type="button" class="sub-fn-btn ${this.voiceState.listening ? 'is-listening' : 'primary-md'}" id="btn-voice-mic">
              <span class="jp-btn-ic">${this.ic(this.voiceState.listening ? 'pause' : 'mic')}<span>${this.escAttr(this.voiceState.listening ? t('entry.micStop') : t('entry.micStart'))}</span></span>
            </button>
            <div class="voice-live-box">
              <div class="voice-status-line" id="voice-status-line">
                ${this.voiceState.error
                  ? `<span style="color:var(--md-error);">${this.escAttr(this.voiceState.error)}</span>`
                  : this.voiceState.listening
                    ? (this.voiceState.interim ? this.escAttr(t('entry.voiceListening', { text: this.voiceState.interim })) : this.escAttr(t('entry.voiceHint')))
                    : (this.voiceState.transcript
                      ? this.escAttr(t('entry.voiceCaptured', { text: this.voiceState.transcript }))
                      : (voiceSupported
                        ? this.escAttr(t('entry.voiceHint'))
                        : this.escAttr(t('entry.voiceUnsupported'))))}
              </div>
              ${currentTerms.length > 0 ? `
                <div style="font-size:0.71rem;color:var(--md-text-secondary);font-weight:600;">${this.escAttr(t('entry.voiceAdded'))}</div>
                <div class="tag-cloud" id="voice-extracted-terms">
                  ${currentTerms.map((term) => `
                    <button type="button" class="cyan-chip active" data-remove-voice-term="${this.escAttr(term)}">
                      ${this.escAttr(term)} ×
                    </button>
                  `).join('')}
                </div>
                <div style="display:flex;gap:6px;margin-top:4px;">
                  <button type="button" class="sub-fn-btn primary-md" id="btn-voice-apply" style="flex:1;justify-content:center;"><span class="jp-btn-ic">${this.ic('search')}<span>${this.escAttr(t('entry.voiceSearchUfi'))}</span></span></button>
                  <button type="button" class="sub-fn-btn" id="btn-voice-clear" style="width:auto;">${this.escAttr(t('entry.clear'))}</button>
                </div>
              ` : ''}
            </div>
          `;
          box.appendChild(body);
          setTimeout(() => {
            document.getElementById('btn-voice-mic')?.addEventListener('click', (ev) => {
              ev.stopPropagation();
              if (this.voiceState.listening) {
                this.stopVoiceCapture();
                this.render();
                return;
              }
              this.voiceState.listening = true;
              this.voiceState.error = '';
              this.voiceState.interim = '';

              const rec = startVoiceKeywordCapture({
                lang: getSpeechLocale(getLang()),
                onInterim: (rawText) => {
                  this.voiceState.interim = rawText;
                  const stEl = document.getElementById('voice-status-line');
                  if (stEl) stEl.textContent = t('entry.voiceListening', { text: rawText });
                },
                onResult: (finalText, newKeywords) => {
                  this.voiceState.transcript = finalText;
                  this.voiceState.interim = '';
                  const existing = extractContentKeywordsFromSpeech(this.state.textQuery || '');
                  const merged = [...existing];
                  for (const kw of newKeywords) {
                    if (!merged.includes(kw)) merged.push(kw);
                  }
                  const mergedStr = merged.join(' ');
                  if (mergedStr) {
                    this.onSearchText?.(mergedStr, { silent: true });
                    this.onShowToast?.(newKeywords.length > 0
                      ? `Palabras agregadas: ${newKeywords.join(', ')}`
                      : 'No se detectaron sustantivos, verbos o adjetivos útiles');
                  } else {
                    this.onShowToast?.('Di palabras clave (sustantivos, verbos o adjetivos) sin solo conectores');
                  }
                },
                onError: (errMsg) => {
                  this.voiceState.error = errMsg;
                  this.voiceState.listening = false;
                  this.voiceState.recognition = null;
                  if (this.activeOverlay === 'entrada') this.render();
                },
                onEnd: () => {
                  this.voiceState.listening = false;
                  this.voiceState.recognition = null;
                  if (this.activeOverlay === 'entrada') this.render();
                }
              });
              this.voiceState.recognition = rec;
              if (rec) this.render();
            });

            body.querySelectorAll('[data-remove-voice-term]').forEach((chip) => {
              chip.addEventListener('click', (ev) => {
                ev.stopPropagation();
                const rem = chip.dataset.removeVoiceTerm;
                const next = extractContentKeywordsFromSpeech(this.state.textQuery || '').filter((t) => t !== rem);
                this.onSearchText?.(next.join(' '), { silent: true });
                this.render();
              });
            });

            document.getElementById('btn-voice-apply')?.addEventListener('click', (ev) => {
              ev.stopPropagation();
              this.stopVoiceCapture();
              this.onSearchText?.((this.state.textQuery || '').trim());
              this.close();
            });

            document.getElementById('btn-voice-clear')?.addEventListener('click', (ev) => {
              ev.stopPropagation();
              this.voiceState.transcript = '';
              this.voiceState.interim = '';
              this.voiceState.error = '';
              this.onSearchText?.('', { silent: true });
              this.render();
            });
          }, 0);
        } else if (grp.id === 'fecha') {
          const presetWrap = document.createElement('div');
          presetWrap.style.cssText = 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;';
          DATE_PRESET_OPTIONS.forEach((opt) => {
            const active = curDateFilter.mode === opt.id;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `sub-fn-btn ${active ? 'primary-md' : 'tonal-md'}`;
            btn.style.cssText = 'justify-content:center;font-size:0.72rem;padding:7px 6px;';
            btn.textContent = opt.label;
            btn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              this.onSetDateFilter?.({ mode: opt.id, from: '', to: '', order: 'newest' });
              this.close();
            });
            presetWrap.appendChild(btn);
          });
          body.appendChild(presetWrap);

          const rangeShortcut = document.createElement('button');
          rangeShortcut.type = 'button';
          rangeShortcut.className = 'sub-fn-btn';
          rangeShortcut.style.cssText = 'margin-top:6px;justify-content:space-between;font-size:0.72rem;';
          rangeShortcut.innerHTML = `<span class="jp-btn-ic">${this.ic('sliders', { size: 13 })}<span>${this.escAttr(t('entry.pickExactDates'))}</span></span><span>→</span>`;
          rangeShortcut.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.open('dateRange');
          });
          body.appendChild(rangeShortcut);
          box.appendChild(body);
        } else if (grp.id === 'imagen') {
          const btnVault = document.createElement('button');
          btnVault.type = 'button';
          btnVault.className = 'sub-fn-btn primary-md';
          btnVault.innerHTML = `<span class="jp-btn-ic">${this.ic('folder')}<span>${this.escAttr(t('entry.myVaultBtn', { count: this.state.userUploadCount || 0 }))}</span></span>`;
          btnVault.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.open('vault');
          });
          body.appendChild(btnVault);

          const btnUp = document.createElement('button');
          btnUp.type = 'button';
          btnUp.className = 'sub-fn-btn tonal-md';
          btnUp.innerHTML = `<span class="jp-btn-ic">${this.ic('folder')}<span>Seleccionar carpeta</span></span>`;
          btnUp.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.close();
            this.onUploadClick?.();
          });
          body.appendChild(btnUp);

          const btnCam = document.createElement('button');
          btnCam.type = 'button';
          btnCam.className = 'sub-fn-btn';
          btnCam.innerHTML = `<span class="jp-btn-ic">${this.ic('camera')}<span>Tomar foto con cámara</span></span>`;
          btnCam.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.close();
            this.onCameraClick?.();
          });
          body.appendChild(btnCam);
          box.appendChild(body);
        } else if (grp.id === 'geo') {
          const geos = Array.from(
            new Set(this.state.allItems.map((it) => it.geografia?.macro?.ciudad).filter(Boolean))
          );
          const cloud = document.createElement('div');
          cloud.className = 'tag-cloud';

          const allBtn = document.createElement('button');
          allBtn.type = 'button';
          allBtn.className = 'cyan-chip' + (!this.state.selectedGeo ? ' active' : '');
          allBtn.textContent = 'Todas';
          allBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.onSelectGeo?.('');
            this.close();
          });
          cloud.appendChild(allBtn);

          geos.forEach((city) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'cyan-chip' + (this.state.selectedGeo === city ? ' active' : '');
            chip.textContent = city;
            chip.addEventListener('click', (ev) => {
              ev.stopPropagation();
              this.onSelectGeo?.(city);
              this.close();
            });
            cloud.appendChild(chip);
          });
          body.appendChild(cloud);
          box.appendChild(body);
        }
      }

      stack.appendChild(box);
    });

    this.floatingLayer.appendChild(stack);
  }

  renderPickOverlay() {
    const stack = document.createElement('div');
    stack.className = 'floating-stack align-bottom-pick';

    const sourceItems = Array.isArray(this.state.matchedItems) && this.state.matchedItems.length > 0
      ? this.state.matchedItems
      : this.state.allItems;

    const isIgnoredTerm = (term) => isNonContentWord(term) || isHashOrGarbageToken(term);
    const catalog = buildPickTermCatalog({
      sourceItems,
      selectedTerms: this.state.selectedTerms,
      isIgnored: isIgnoredTerm
    });

    const focalItem = this.state.focalItem || null;
    const focalThumb = focalItem?.thumbnailUrl || focalItem?.mediaUrl || '';
    const focalTerms = extractFocalItemTerms(focalItem, catalog.termCounts, {
      isIgnored: isIgnoredTerm,
      maxTerms: 40,
      totalUfs: catalog.totalUfs,
      termDims: catalog.termDims
    });
    const effectiveScope = focalTerms.length === 0 ? 'batch' : (this.pickScope === 'batch' ? 'batch' : 'focal');
    const humanFocalTitle = formatHumanFocalLabel(focalItem, focalTerms);

    const activeSelected = Array.from(this.state.selectedTerms);
    const hasFilterContext = Boolean(activeSelected.length > 0 || String(this.state.textQuery || '').trim());
    const colSuggestion = hasFilterContext
      ? evaluateSearchCollectionSuggestion({
          query: this.state.textQuery,
          selectedTerms: activeSelected,
          matchedItems: sourceItems,
          activeCollections: loadCommercialCollections(),
          userProfile: this.userProfile,
          canCreateDirect: canAccessMasterCounter(),
          evaluateEligibility: evaluateCollectionEligibility
        })
      : null;

    const lang = getLang();
    const headTitle = effectiveScope === 'focal'
      ? t('pick.headFocal', { count: focalTerms.length })
      : t('pick.headBatch', { count: catalog.allEntries.length });

    const card = document.createElement('div');
    card.className = 'pick-dropdown-card';
    card.addEventListener('click', (e) => e.stopPropagation());

    card.innerHTML = `
      <div class="pick-dropdown-head">
        <div class="pick-head-info">
          <span class="pick-head-title">${headTitle}</span>
          <span class="pick-head-sub">${this.escAttr(t('pick.subCount', { count: catalog.totalUfs }))}${this.state.textQuery ? ` · "${this.escAttr(this.state.textQuery)}"` : ''}</span>
        </div>
        <div class="pick-head-actions">
          ${activeSelected.length > 0 ? `<button type="button" class="g1-link-btn" id="btn-pick-reset">${this.escAttr(t('pick.clear'))}</button>` : ''}
          <button type="button" class="g1-link-btn" id="btn-pick-close">${this.escAttr(t('pick.done'))}</button>
        </div>
      </div>
      ${effectiveScope === 'focal' && focalItem ? `
        <div class="pick-focal-banner">
          ${focalThumb ? `<img class="pick-focal-thumb" src="${focalThumb}" alt="${this.escAttr(humanFocalTitle)}" />` : ''}
          <div class="pick-focal-meta">
            <span class="pick-focal-title">${this.escAttr(humanFocalTitle)}</span>
            <span class="pick-focal-sub">${this.escAttr(t('pick.focalHint'))}</span>
          </div>
        </div>
      ` : ''}
      <div class="pick-controls-bar">
        ${effectiveScope === 'focal' ? `
          <div class="pick-mode-tabs" role="tablist">
            <button type="button" class="pick-mode-tab${this.pickSortMode === 'relevant' ? ' active' : ''}" data-pick-mode="relevant">${this.escAttr(t('pick.tabRelevant'))}</button>
            <button type="button" class="pick-mode-tab${this.pickSortMode === 'az' ? ' active' : ''}" data-pick-mode="az">${this.escAttr(t('pick.tabAz'))}</button>
            <button type="button" class="pick-mode-tab${this.pickSortMode === '5d' ? ' active' : ''}" data-pick-mode="5d">${this.escAttr(t('pick.tab5d'))}</button>
          </div>
          ${this.pickSortMode === '5d' ? `
            <div class="pick-dim-strip">
              ${PICK_DIMENSIONS.map((d) => `
                <button type="button" class="pick-chip${this.pickDimFilter === d.id ? ' active' : ''}" data-pick-dim="${d.id}">${this.escAttr(d.id === 'all' ? t('entry.all') : t(`dim.${d.id}`))}</button>
              `).join('')}
            </div>
          ` : ''}
        ` : `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span style="font-size:0.69rem;font-weight:700;color:var(--md-text-secondary);">${this.escAttr(t('pick.top40Batch', { count: catalog.totalUfs }))}</span>
            ${focalTerms.length > 0 ? `<button type="button" class="g1-link-btn" id="btn-pick-back-focal">${this.escAttr(t('pick.backFocal'))}</button>` : ''}
          </div>
        `}
        <input type="search" id="pick-filter-input" class="pick-filter-input" placeholder="${this.escAttr(t('pick.filterPlaceholder'))}" value="${this.escAttr(this.pickFilterQuery)}" autocomplete="off" />
      </div>
      ${activeSelected.length > 0 ? `
        <div class="pick-active-strip" id="pick-active-strip">
          ${activeSelected.map((termKey) => `
            <button type="button" class="pick-chip active" data-pick-toggle="${this.escAttr(termKey)}">${this.escAttr(translateCanonicalTag(termKey, lang))} ×</button>
          `).join('')}
        </div>
      ` : ''}
      <div class="pick-terms-scroll" id="pick-terms-scroll"></div>
      <div class="pick-footer-actions">
        <button type="button" class="pick-foot-btn is-atlas" id="btn-pick-open-atlas">
          <span class="jp-btn-ic">${this.ic('globe', { size: 13 })}<span>${this.escAttr(t('pick.viewAtlas'))}</span></span>
        </button>
        ${colSuggestion ? `
          <button type="button" class="pick-foot-btn is-collect${colSuggestion.mode === 'upgrade_hint' ? ' is-pe-hint' : ''}" id="btn-pick-collect">
            <span class="jp-btn-ic">${this.ic('layers', { size: 13 })}<span>${this.escAttr(colSuggestion.actionText)} (${colSuggestion.totalEligibleCount})</span></span>
          </button>
        ` : ''}
      </div>
    `;

    const scrollEl = card.querySelector('#pick-terms-scroll');
    const toggleTermAndRefresh = (term) => {
      this.pickScrollTop = scrollEl ? scrollEl.scrollTop : 0;
      if (this.state.selectedTerms.has(term)) this.state.selectedTerms.delete(term);
      else this.state.selectedTerms.add(term);
      this.onApplyTags?.(Array.from(this.state.selectedTerms));
      this.render();
    };

    const paintTermRows = () => {
      if (!scrollEl) return;
      const sourceList = effectiveScope === 'focal' ? focalTerms : catalog.allEntries;
      const mode = effectiveScope === 'focal' ? this.pickSortMode : 'popular';
      const res = filterAndSortPickTerms(sourceList, {
        mode,
        dimension: this.pickDimFilter,
        filterText: this.pickFilterQuery,
        selectedTerms: this.state.selectedTerms,
        popularLimit: 40,
        expanded: this.pickShowAllPopular,
        totalUfs: catalog.totalUfs,
        labelResolver: (x) => translateCanonicalTag(x, lang)
      });
      scrollEl.innerHTML = '';
      if (res.visible.length === 0) {
        scrollEl.innerHTML = `<div class="pick-empty-msg">${this.escAttr(t('pick.empty'))}</div>`;
        return;
      }
      const frag = document.createDocumentFragment();
      for (const { term, count } of res.visible) {
        const isActive = this.state.selectedTerms.has(term);
        const row = document.createElement('button');
        row.type = 'button';
        row.className = `pick-term-row${isActive ? ' active' : ''}`;
        row.innerHTML = `
          <span class="pick-term-label">${this.escAttr(translateCanonicalTag(term, lang))}</span>
          <span class="pick-term-count">${isActive ? '✓' : count}</span>
        `;
        row.addEventListener('click', (ev) => {
          ev.stopPropagation();
          toggleTermAndRefresh(term);
        });
        frag.appendChild(row);
      }
      if (effectiveScope === 'focal' && !this.pickFilterQuery && catalog.allEntries.length > focalTerms.length) {
        const batchBtn = document.createElement('button');
        batchBtn.type = 'button';
        batchBtn.className = 'pick-more-btn';
        batchBtn.textContent = t('pick.seeTop40', { count: catalog.totalUfs });
        batchBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.pickScope = 'batch';
          this.pickScrollTop = 0;
          this.pickShowAllPopular = false;
          this.render();
        });
        frag.appendChild(batchBtn);
      } else if (effectiveScope === 'batch' && res.truncated) {
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'pick-more-btn';
        moreBtn.textContent = t('pick.seeAll', { count: res.totalMatching });
        moreBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.pickShowAllPopular = true;
          paintTermRows();
        });
        frag.appendChild(moreBtn);
      }
      scrollEl.appendChild(frag);
    };

    paintTermRows();

    stack.appendChild(card);
    this.floatingLayer.appendChild(stack);

    if (scrollEl && this.pickScrollTop > 0) {
      scrollEl.scrollTop = this.pickScrollTop;
    }

    card.querySelector('#pick-filter-input')?.addEventListener('input', (ev) => {
      this.pickFilterQuery = ev.target.value || '';
      if (scrollEl) scrollEl.scrollTop = 0;
      paintTermRows();
    });

    card.querySelectorAll('[data-pick-mode]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.pickSortMode = btn.dataset.pickMode || 'relevant';
        this.pickScrollTop = 0;
        this.pickShowAllPopular = false;
        this.render();
      });
    });

    card.querySelectorAll('[data-pick-dim]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.pickDimFilter = btn.dataset.pickDim || 'all';
        this.pickScrollTop = 0;
        this.render();
      });
    });

    document.getElementById('btn-pick-back-focal')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.pickScope = 'focal';
      this.pickScrollTop = 0;
      this.pickFilterQuery = '';
      this.render();
    });

    card.querySelectorAll('[data-pick-toggle]').forEach((chip) => {
      chip.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const t = chip.dataset.pickToggle;
        this.pickScrollTop = scrollEl ? scrollEl.scrollTop : 0;
        this.state.selectedTerms.delete(t);
        this.onApplyTags?.(Array.from(this.state.selectedTerms));
        this.render();
      });
    });

    document.getElementById('btn-pick-open-atlas')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.close();
      this.onOpenAtlas?.();
    });

    document.getElementById('btn-pick-collect')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (!colSuggestion) return;
      this.close();
      this.onLaunchSuggestedCollection?.(colSuggestion);
    });

    document.getElementById('btn-pick-close')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.close();
    });

    document.getElementById('btn-pick-reset')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.pickScrollTop = 0;
      this.pickFilterQuery = '';
      this.state.selectedTerms.clear();
      this.onApplyTags?.([]);
      this.render();
    });
  }

  async compressImageToCoverDataUrl(sourceOrFile, maxBytes = CONTEST_COVER_MAX_BYTES) {
    if (!sourceOrFile || typeof document === 'undefined') {
      return { ok: false, error: 'Imagen no disponible para comprimir.' };
    }
    let objectUrl = '';
    const img = new Image();
    img.crossOrigin = 'anonymous';
    try {
      let src = '';
      if (typeof sourceOrFile === 'string') {
        src = sourceOrFile;
      } else {
        objectUrl = URL.createObjectURL(sourceOrFile);
        src = objectUrl;
      }
      await new Promise((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('No se pudo cargar la imagen seleccionada.'));
        img.src = src;
      });
      const nw = img.naturalWidth || img.width || 0;
      const nh = img.naturalHeight || img.height || 0;
      if (nw <= 0 || nh <= 0) {
        return { ok: false, error: 'Dimensiones de imagen inválidas.' };
      }
      const attempts = [
        { w: 480, h: 270, qualities: [0.78, 0.65, 0.52, 0.40] },
        { w: 380, h: 214, qualities: [0.68, 0.52, 0.40] },
        { w: 320, h: 180, qualities: [0.60, 0.45, 0.34] }
      ];
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const targetRatio = 16 / 9;
      const srcRatio = nw / nh;
      let sx = 0;
      let sy = 0;
      let sw = nw;
      let sh = nh;
      if (srcRatio > targetRatio) {
        sw = nh * targetRatio;
        sx = (nw - sw) / 2;
      } else if (srcRatio < targetRatio) {
        sh = nw / targetRatio;
        sy = (nh - sh) / 2;
      }
      for (const mime of ['image/webp', 'image/jpeg']) {
        for (const step of attempts) {
          canvas.width = step.w;
          canvas.height = step.h;
          ctx.clearRect(0, 0, step.w, step.h);
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, step.w, step.h);
          for (const q of step.qualities) {
            const dataUrl = canvas.toDataURL(mime, q);
            if (!dataUrl || !dataUrl.startsWith(`data:${mime};base64,`)) continue;
            const bytes = estimateDataUrlBytes(dataUrl);
            if (bytes > 0 && bytes <= maxBytes) {
              return { ok: true, dataUrl, bytes, mime };
            }
          }
        }
      }
      return { ok: false, error: 'No se pudo reducir la imagen a 45 KB. Prueba con otra foto.' };
    } catch (err) {
      return { ok: false, error: err?.message || 'No se pudo procesar la imagen.' };
    } finally {
      if (objectUrl) {
        try { URL.revokeObjectURL(objectUrl); } catch {}
      }
    }
  }

  renderNotifOverlay() {
    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';

    const canManageContests = evaluateFeatureAccess(this.userProfile, 'manageContests').allowed;
    const feed = buildNotificationsAndNewsFeed({
      profile: this.userProfile,
      allItems: this.state.allItems || [],
      userUploadCount: this.state.userUploadCount || 0,
      ufiGlobalStats: this.state.ufiGlobalStats,
      defaultAtlasEvents: this.state.atlasEvents || []
    });

    const kindLabelMap = {
      Todos: 'contests.kind.all',
      Evento: 'contests.kind.event',
      Concurso: 'contests.kind.contest',
      Misión: 'contests.kind.mission',
      Investigación: 'contests.kind.research'
    };
    const kinds = ['Todos', 'Evento', 'Concurso', 'Misión', 'Investigación'];
    const activeFilter = this.catalogKindFilter || 'Todos';
    const activeFilterLabel = t(kindLabelMap[activeFilter] || 'contests.kind.all');
    const visibleEvents = activeFilter === 'Todos'
      ? feed.catalogEvents
      : feed.catalogEvents.filter((ev) => String(ev.kind || '').toLowerCase() === activeFilter.toLowerCase());

    const safeIdx = clampCarouselIndex(this.catalogCarouselIndex, visibleEvents.length);
    this.catalogCarouselIndex = safeIdx;
    const currentEv = visibleEvents.length > 0 ? visibleEvents[safeIdx] : null;
    const cover = currentEv ? resolveContestCover(currentEv, this.state.allItems || []) : null;
    const isClosed = Boolean(currentEv && String(currentEv.status || '').toLowerCase() === 'closed');
    const isExample = Boolean(currentEv && (currentEv.isExample || currentEv.isGuideExample));
    const winnerShort = currentEv?.winnerNodeId ? formatShortNodeId(currentEv.winnerNodeId) : '';

    const card = document.createElement('div');
    card.className = 'auth-card jp-contest-modal';
    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div class="auth-badge" style="margin-bottom:0;"><span class="jp-btn-ic">${this.ic('target', { size: 13 })}<span>${this.escAttr(t('contests.badge'))}</span></span></div>
        <button type="button" class="vault-mini-btn secondary" id="cat-open-notifs">
          <span class="jp-btn-ic">${this.ic('bell', { size: 12 })}<span>${feed.totalUnread > 0 ? feed.totalUnread : this.escAttr(t('contests.notices'))}</span></span>
        </button>
      </div>

      <div class="jp-contest-filters" role="tablist">
        ${kinds.map((k) => {
          const on = k === activeFilter;
          return `<button type="button" class="jp-contest-filter-chip ${on ? 'is-active' : ''}" data-cat-kind="${k}">${this.escAttr(t(kindLabelMap[k]))}</button>`;
        }).join('')}
      </div>

      ${!currentEv ? `
        <div style="font-size:0.74rem;color:var(--md-text-secondary);padding:14px 12px;background:var(--md-surface-2);border:1px solid var(--md-outline);border-radius:12px;text-align:center;">
          ${this.escAttr(t('contests.empty', { filter: activeFilterLabel }))}
        </div>
      ` : `
        <div class="jp-contest-carousel">
          <div class="jp-contest-card" id="cat-swipe-card">
            <div class="jp-contest-top-meta">
              <span style="display:inline-flex;align-items:center;gap:4px;background:${getContestKindAccent(currentEv.kind)};color:#FFFFFF;font-size:0.64rem;font-weight:700;padding:2px 8px;border-radius:999px;">
                ${this.escAttr(currentEv.kind)}${isClosed ? ` · ${this.escAttr(t('contests.closed'))}` : ''}
              </span>
              <span class="jp-contest-counter">${safeIdx + 1} / ${visibleEvents.length}</span>
            </div>

            <div class="jp-contest-cover">
              ${visibleEvents.length > 1 ? `<button type="button" class="jp-contest-nav-btn is-prev" id="cat-prev-card" aria-label="‹">&lsaquo;</button>` : ''}
              ${cover.url ? `
                <img src="${this.escAttr(cover.url)}" alt="${this.escAttr(currentEv.title || 'Convocatoria')}" />
                ${cover.source === 'auto_mosaic' ? `<span class="jp-contest-cover-tag">${this.escAttr(t('contests.mosaicExample'))}</span>` : ''}
                ${isExample && cover.source !== 'auto_mosaic' ? `<span class="jp-contest-cover-tag">${this.escAttr(t('contests.guideExample'))}</span>` : ''}
              ` : `
                <div class="jp-contest-cover-fallback" style="background:${cover.accent};">
                  ${this.ic('target', { size: 22 })}
                  <div style="font-size:0.78rem;font-weight:800;line-height:1.25;">${this.escAttr(currentEv.title || 'Convocatoria JoubiPick')}</div>
                  ${isExample ? `<div style="font-size:0.63rem;opacity:0.9;">${this.escAttr(t('contests.guideExample'))}</div>` : ''}
                </div>
              `}
              ${visibleEvents.length > 1 ? `<button type="button" class="jp-contest-nav-btn is-next" id="cat-next-card" aria-label="›">&rsaquo;</button>` : ''}
            </div>

            <div style="font-size:0.86rem;font-weight:800;color:var(--md-text-primary);line-height:1.26;">${this.escAttr(currentEv.title)}</div>
            <div style="font-size:0.68rem;color:var(--md-text-secondary);font-weight:600;">
              ${this.escAttr(currentEv.region || 'Global')} · ${this.escAttr(currentEv.sponsorName || 'Comunidad JoubiPick')}
            </div>
            <div class="jp-contest-prize-line">${this.escAttr(formatContestPrizeSummary(currentEv))}</div>
            ${isClosed ? `<div class="jp-contest-closed-banner">${this.escAttr(winnerShort ? t('contests.winner', { winner: winnerShort }) : t('contests.closedBanner'))}</div>` : ''}
            <div class="jp-contest-desc">${this.escAttr(currentEv.description || '')}</div>

            <div class="jp-contest-actions">
              <button type="button" class="jp-contest-action-btn" id="cat-open-rules">
                ${this.ic('book', { size: 15 })}
                <span>${this.escAttr(t('contests.btnRules'))}</span>
              </button>
              <button type="button" class="jp-contest-action-btn is-primary" id="cat-join-current" ${isClosed ? 'disabled' : ''}>
                ${this.ic('camera', { size: 15 })}
                <span>${this.escAttr(isClosed ? t('contests.btnClosed') : t('contests.btnJoin'))}</span>
              </button>
              <button type="button" class="jp-contest-action-btn" id="cat-mosaic-current">
                ${this.ic('image', { size: 15 })}
                <span>${this.escAttr(t('contests.btnMosaic'))}</span>
              </button>
              <button type="button" class="jp-contest-action-btn" id="cat-share-current">
                ${this.ic('share', { size: 15 })}
                <span>${this.escAttr(t('contests.btnShare'))}</span>
              </button>
            </div>
          </div>
        </div>
      `}

      <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;padding-top:8px;border-top:1px solid var(--md-outline-subtle);">
        <button type="button" class="sub-fn-btn primary-md" id="cat-create-event" style="justify-content:center;">
          <span class="jp-btn-ic">${this.ic(canManageContests ? 'target' : 'lock', { size: 13 })}<span>${canManageContests ? '+ Crear convocatoria' : '+ Crear convocatoria (Requiere PE)'}</span></span>
        </button>
        <div style="display:flex;gap:6px;">
          <button type="button" class="sub-fn-btn tonal-md" id="cat-open-atlas" style="flex:1;justify-content:center;"><span class="jp-btn-ic">${this.ic('globe', { size: 13 })}<span>Ver en Atlas</span></span></button>
          <button type="button" class="sub-fn-btn" id="cat-close-btn" style="width:auto;padding:8px 14px;">Cerrar</button>
        </div>
      </div>
    `;
    card.addEventListener('click', (e) => e.stopPropagation());
    stack.appendChild(card);
    this.floatingLayer.appendChild(stack);

    card.querySelectorAll('[data-cat-kind]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.catalogKindFilter = btn.dataset.catKind || 'Todos';
        this.catalogCarouselIndex = 0;
        this.render();
      });
    });

    const stepCard = (delta) => {
      if (visibleEvents.length <= 1) return;
      this.catalogCarouselIndex = stepCarouselIndex(this.catalogCarouselIndex, delta, visibleEvents.length);
      this.render();
    };

    document.getElementById('cat-prev-card')?.addEventListener('click', (e) => {
      e.stopPropagation();
      stepCard(-1);
    });
    document.getElementById('cat-next-card')?.addEventListener('click', (e) => {
      e.stopPropagation();
      stepCard(1);
    });

    const swipeEl = document.getElementById('cat-swipe-card');
    if (swipeEl && visibleEvents.length > 1) {
      let startX = 0;
      let startY = 0;
      swipeEl.addEventListener('touchstart', (ev) => {
        const t = ev.changedTouches?.[0];
        if (!t) return;
        startX = t.clientX;
        startY = t.clientY;
      }, { passive: true });
      swipeEl.addEventListener('touchend', (ev) => {
        const t = ev.changedTouches?.[0];
        if (!t) return;
        const dx = t.clientX - startX;
        const dy = t.clientY - startY;
        if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          ev.stopPropagation();
          stepCard(dx < 0 ? 1 : -1);
        }
      }, { passive: true });
    }

    document.getElementById('cat-open-rules')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!currentEv) return;
      this.openContestRules(normalizeContestSlideForModal(currentEv));
    });

    document.getElementById('cat-mosaic-current')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!currentEv) return;
      const firstKw = String(currentEv.keywords || '').split(',')[0]?.trim() || currentEv.title;
      this.close();
      if (this.onFocusContestInMosaic) this.onFocusContestInMosaic(currentEv);
      else this.onSearchText?.(firstKw);
    });

    document.getElementById('cat-join-current')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!currentEv || isClosed) return;
      const slide = normalizeContestSlideForModal(currentEv);
      if (isExample) {
        this.onShowToast?.('Este es un ejemplo guía. Crea o elige una convocatoria activa para participar.');
        this.openContestRules(slide);
        return;
      }
      this.openContestRules(slide);
    });

    document.getElementById('cat-share-current')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!currentEv) return;
      this.onShareContest?.(normalizeContestSlideForModal(currentEv));
    });

    document.getElementById('cat-open-notifs')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('notifCenter');
    });

    document.getElementById('cat-create-event')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!canManageContests) {
        this.openProfileUpgrade('PE', 'Crear y configurar Eventos, Concursos, Misiones e Investigaciones');
        return;
      }
      this.open('eventsConfig');
    });

    document.getElementById('cat-open-atlas')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenMap?.();
    });

    document.getElementById('cat-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  renderNotificationsCenterOverlay() {
    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';

    const feed = buildNotificationsAndNewsFeed({
      profile: this.userProfile,
      allItems: this.state.allItems || [],
      userUploadCount: this.state.userUploadCount || 0,
      ufiGlobalStats: this.state.ufiGlobalStats,
      defaultAtlasEvents: this.state.atlasEvents || []
    });

    const isNewsTab = this.notifCenterTab === 'news';
    const rows = isNewsTab ? feed.news : feed.notifications;

    const card = document.createElement('div');
    card.className = 'auth-card';
    card.style.cssText = 'max-width:350px;max-height:calc(100vh - 140px);overflow-y:auto;';
    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div class="auth-badge" style="margin-bottom:0;background:#FCE8E6;color:#A50E0E;"><span class="jp-btn-ic">${this.ic('bell', { size: 13 })}<span>Notificaciones y Novedades (${this.userProfile})</span></span></div>
        ${feed.totalUnread > 0 ? `<button type="button" class="vault-mini-btn secondary" id="nc-mark-all-read" style="font-size:0.65rem;">Marcar leído</button>` : ''}
      </div>

      <div style="display:flex;gap:6px;margin:8px 0;">
        <button type="button" id="nc-tab-notifs" style="flex:1;padding:6px 8px;border-radius:999px;font-size:0.72rem;font-weight:700;cursor:pointer;${!isNewsTab ? 'background:#0B57D0;color:#FFFFFF;border:1px solid #0B57D0;' : 'background:#F8F9FA;color:#5F6368;border:1px solid #DADCE0;'}">
          Notificaciones (${feed.unreadNotifCount})
        </button>
        <button type="button" id="nc-tab-news" style="flex:1;padding:6px 8px;border-radius:999px;font-size:0.72rem;font-weight:700;cursor:pointer;${isNewsTab ? 'background:#137333;color:#FFFFFF;border:1px solid #137333;' : 'background:#F8F9FA;color:#5F6368;border:1px solid #DADCE0;'}">
          Novedades (${feed.unreadNewsCount})
        </button>
      </div>

      <div style="font-size:0.68rem;color:var(--md-text-secondary);margin-bottom:7px;line-height:1.35;">
        ${isNewsTab
          ? 'Información pública amplia, por región, dimensión o dirigida por etiquetas atómicas.'
          : 'Avisos personalizados según tu perfil: misiones, agrupaciones, compra/venta UF, pagos y cierres.'}
      </div>

      <div style="display:flex;flex-direction:column;gap:7px;max-height:300px;overflow-y:auto;padding-right:2px;">
        ${rows.map((r, idx) => `
          <div style="display:flex;align-items:flex-start;gap:9px;background:${r.unread ? '#FFFFFF' : 'var(--md-surface-2)'};border:1px solid ${r.unread ? r.accent : 'var(--md-outline)'};border-radius:12px;padding:8px 9px;">
            ${renderCircularIcon(r.icon || 'bell', r.accent || '#0B57D0', 28)}
            <div style="flex:1;min-width:0;">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
                <span style="font-size:0.64rem;font-weight:700;color:${r.accent || '#0B57D0'};">${this.escAttr(r.category)}</span>
                <span style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0;">
                  ${r.isExample ? `<span style="background:#F1F3F4;color:#5F6368;border-radius:999px;padding:1px 6px;font-size:0.58rem;font-weight:700;">Ejemplo UFI</span>` : ''}
                  ${r.unread ? `<span style="width:7px;height:7px;border-radius:50%;background:#D93025;flex-shrink:0;" title="Sin leer"></span>` : ''}
                </span>
              </div>
              <div style="font-size:0.76rem;font-weight:700;color:var(--md-text-primary);line-height:1.25;margin-top:2px;">${this.escAttr(r.title)}</div>
              ${r.scope ? `<div style="font-size:0.64rem;color:var(--md-text-secondary);margin-top:2px;">${this.escAttr(r.scope)}</div>` : ''}
              <div style="font-size:0.69rem;color:var(--md-text-secondary);margin:3px 0 6px;line-height:1.35;">${this.escAttr(r.body)}</div>
              <button type="button" class="vault-mini-btn secondary" data-nc-act="${idx}" style="font-size:0.66rem;">${this.escAttr(r.actionLabel || 'Ver')}</button>
            </div>
          </div>
        `).join('')}
      </div>

      <div style="display:flex;gap:6px;margin-top:9px;padding-top:8px;border-top:1px solid var(--md-outline-subtle);">
        <button type="button" class="sub-fn-btn tonal-md" id="nc-open-catalog" style="flex:1;justify-content:center;"><span class="jp-btn-ic">${this.ic('target', { size: 13 })}<span>Catálogo de Eventos</span></span></button>
        <button type="button" class="sub-fn-btn" id="nc-close-btn" style="width:auto;padding:8px 14px;">Cerrar</button>
      </div>
    `;
    card.addEventListener('click', (e) => e.stopPropagation());
    stack.appendChild(card);
    this.floatingLayer.appendChild(stack);

    document.getElementById('nc-tab-notifs')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.notifCenterTab = 'notifs';
      this.render();
    });
    document.getElementById('nc-tab-news')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.notifCenterTab = 'news';
      this.render();
    });
    document.getElementById('nc-mark-all-read')?.addEventListener('click', (e) => {
      e.stopPropagation();
      markNotificationsRead([...feed.notifications.map((x) => x.id), ...feed.news.map((x) => x.id)]);
      this.onSyncNotifFab?.();
      this.onShowToast?.('Notificaciones y novedades marcadas como leídas');
      this.close();
    });
    card.querySelectorAll('[data-nc-act]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const r = rows[Number(btn.dataset.ncAct)];
        if (!r) return;
        markNotificationsRead([r.id]);
        this.onSyncNotifFab?.();
        if (r.actionType === 'openCommercial') {
          this.open('commercial');
        } else if (r.actionType === 'openCollection' && r.collectionId) {
          this.openCollectionDetail(r.collectionId);
        } else if (r.actionType === 'openGovernance') {
          this.open('dataGovernance');
        } else if (r.actionType === 'openVault') {
          this.open('vault');
        } else if (r.actionType === 'openCatalog') {
          this.catalogKindFilter = r.filterKind || 'Todos';
          this.open('notif');
        } else if (r.actionType === 'openEvent') {
          const targetEv = feed.catalogEvents.find((ev) => ev.id === r.eventId);
          if (targetEv?.keywords) {
            const firstKw = String(targetEv.keywords).split(',')[0]?.trim();
            this.close();
            if (firstKw) this.onSearchText?.(firstKw);
            else this.open('notif');
          } else {
            this.open('notif');
          }
        }
      });
    });
    document.getElementById('nc-open-catalog')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('notif');
    });
    document.getElementById('nc-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  build6DCardData(item) {
    const norm = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const macro = item.geografia?.macro || {};
    const geoParts = [macro.sector, macro.ciudad, macro.region, macro.pais].filter(Boolean);
    const geoText = geoParts.join(', ');
    const geoWords = new Set();
    for (const part of geoParts) {
      for (const w of norm(part).split(/[^a-z0-9]+/)) {
        if (w.length >= 2) geoWords.add(w);
      }
    }
    const placeRe = /^(calle|avenida|av|plaza|parque|ciudad|pais|estado|municipio|sector|zona|barrio|urbanizacion|lugar|sitio|ubicacion|gps|atlas|playa|rio|lago|laguna|montana|costa|ribere|centro|norte|sur|este|oeste)$/;
    const culturalRe = /^(cultural|patrimonio|tradicion|urbano|rural|cotidiano|ribere)/;
    const techSet = new Set([
      'horizontal', 'vertical', 'cuadrado', 'panoramico', 'nitida', 'definida', 'detalle',
      'difusa', 'resolucion', 'megapixeles', 'captura', 'camara', 'movil', 'fotografia',
      'digital', 'formato', 'brillo', 'exposicion', 'optica', 'rgb', 'hd', '4k', 'exif',
      'pixel', 'lente'
    ]);
    const artSet = new Set([
      'composicion', 'armonia', 'estetica', 'expresivo', 'contraste', 'reflejo', 'reflejos',
      'textura', 'trama', 'simetria', 'tercio', 'dorado', 'calido', 'frio', 'pastel',
      'vibrante', 'saturado', 'dramatico', 'dramatismo', 'silueta', 'sombra', 'sombras',
      'tonal', 'geometria', 'luz', 'enfoque', 'desenfoque', 'profundidad', 'monocromo',
      'rojo', 'azul', 'amarillo', 'verde', 'turquesa', 'cian', 'celeste', 'naranja',
      'terroso', 'morado', 'violeta', 'rosa', 'beige', 'blanco', 'negro', 'gris',
      'diseno', 'grafico', 'ilustracion', 'arte', 'minimalista', 'misterio', 'intimidad',
      'sobriedad', 'sobrio', 'frescura', 'pureza', 'amplitud', 'serenidad', 'estabilidad',
      'calidez', 'acogedor', 'calma', 'nostalgia', 'energia', 'dinamismo', 'delicado',
      'suave', 'suavidad', 'tenue', 'mate', 'uniforme', 'relieve', 'riqueza', 'volumen',
      'perspectiva', 'lineas', 'equilibrio', 'encuadre', 'luminoso', 'iluminado',
      'oscuro', 'nocturno', 'penumbra', 'claro', 'neutro', 'equilibrado'
    ]);

    const orderedTags = [...(item.tags || [])]
      .map((t) => (typeof t === 'string' ? { termino: t, peso: 0.8 } : t))
      .filter((t) => Boolean(t?.termino))
      .sort((a, b) => Number(b.peso ?? 0) - Number(a.peso ?? 0));

    // Descomponer siempre en palabras únicas atómicas (nunca frases compuestas)
    const allUnique = [];
    const seen = new Set();
    for (const t of orderedTags) {
      for (const atom of norm(t.termino).split(/[^a-z0-9]+/)) {
        if (!atom || atom.length < 2 || seen.has(atom) || isNonContentWord(atom) || isHashOrGarbageToken(atom) || isGenericFillerWord(atom) || /^\d+$/.test(atom)) continue;
        seen.add(atom);
        allUnique.push(atom);
      }
    }

    const entryTokens = Array.from(new Set([
      ...extractContentKeywordsFromSpeech(this.state.textQuery || ''),
      ...Array.from(this.state.selectedTerms || []).map((t) => norm(t)).filter(Boolean)
    ]));
    const prioritizeEntry = (list) => {
      if (entryTokens.length === 0) return list;
      const matched = [];
      const rest = [];
      for (const term of list) {
        if (entryTokens.some((q) => term === q || term.includes(q) || q.includes(term))) matched.push(term);
        else rest.push(term);
      }
      return [...matched, ...rest];
    };

    const isGeoOrCultural = (t) => geoWords.has(t) || placeRe.test(t) || culturalRe.test(t);
    const assigned = new Set();
    const claim = (list, limit) => {
      const out = [];
      for (const t of list) {
        if (assigned.has(t)) continue;
        assigned.add(t);
        out.push(t);
        if (out.length >= limit) break;
      }
      return out;
    };

    // 1. POND# Cultural (lugares, sitios, contexto territorial + Atlas)
    const culturalTerms = claim(allUnique.filter(isGeoOrCultural), 12);
    // 2. POND/ Técnica (parámetros ópticos/formato reservados fuera de Social y Artística)
    claim(allUnique.filter((t) => !assigned.has(t) && techSet.has(t)), 32);
    // 3. POND+ Artística (todos los términos artísticos se reclaman completos para no desbordar hacia Social)
    const artisticAll = claim(prioritizeEntry(allUnique.filter((t) => !assigned.has(t) && artSet.has(t))), 40);
    const artisticTerms = artisticAll.slice(0, 14);
    // 4. POND* Social (solo acción principal, sujeto, objetos secundarios y características descriptivas reales)
    const socialTerms = claim(prioritizeEntry(allUnique.filter((t) => !assigned.has(t))), 16);

    const industryRules = [
      { label: 'Ilustración, diseño gráfico y editorial', re: /^(ilustracion|dibujo|puntillismo|trazo|conejo|rabbit|cartel|tipografia|grafico|infantil)$/ },
      { label: 'Arquitectura, diseño e interiorismo', re: /^(cocina|hogar|mueble|interior|interiores|diseno|arquitectura|obra|remodelacion|inmueble|casa|salon|edificio|fachada|madera|meson|gabinete|mobiliario)$/ },
      { label: 'Automotriz, logística y transporte', re: /^(vehiculo|auto|carro|camion|camioneta|chasis|transporte|ruta|carretera|carga|plataforma)$/ },
      { label: 'Retail, e-commerce y publicidad', re: /^(almacen|caja|cajas|producto|empaque|tienda|comercio|marca|exhibicion|vitrina|comercial)$/ },
      { label: 'Tecnología, software y educación', re: /^(documento|texto|teclado|pantalla|digital|software|tabla|codigo|ejercicio|informacion)$/ },
      { label: 'Turismo, ecología y editorial', re: /^(paisaje|turismo|turistico|playa|atardecer|amanecer|cielo|natural|vegetacion|flor|flores|laguna|montana|bosque|horizonte|naturaleza)$/ },
      { label: 'Estilo de vida, eventos y medios', re: /^(persona|mujer|hombre|familia|retrato|vestimenta|boda|fiesta|evento|social)$/ }
    ];
    const aiIndustries = Array.isArray(item.sourceMetadata?.aiIndustries) ? item.sourceMetadata.aiIndustries.filter(Boolean) : [];
    const industries = [...aiIndustries];
    if (industries.length === 0) {
      for (const rule of industryRules) {
        if (allUnique.some((t) => rule.re.test(t))) industries.push(rule.label);
      }
    }
    if (industries.length === 0) industries.push('Editorial, documental y archivo visual');

    const extraCultural = culturalTerms.filter((t) => !geoWords.has(t));
    const hasCoords =
      macro.lat !== null && macro.lat !== undefined && macro.lat !== '' &&
      macro.lng !== null && macro.lng !== undefined && macro.lng !== '' &&
      Number.isFinite(Number(macro.lat)) && Number.isFinite(Number(macro.lng)) &&
      !(Math.abs(Number(macro.lat)) < 0.001 && Math.abs(Number(macro.lng)) < 0.001);
    const atlasPart = hasCoords ? `Atlas: ${Number(macro.lat).toFixed(2)}, ${Number(macro.lng).toFixed(2)}` : '';
    const culturalParts = [geoText || 'Ubicación relativa pendiente', extraCultural.slice(0, 4).join(', '), atlasPart].filter(Boolean);

    const dateStr = item.sourceMetadata?.capturedOrIngestedDate || (item.createdAt ? String(item.createdAt).slice(0, 10) : null);

    return {
      totalTagsCount: Math.max(allUnique.length, Number(item.atomicTagsCount || 0)),
      socialTerms,
      artisticTerms: artisticTerms.length > 0 ? artisticTerms : ['composicion', 'tonalidad', 'contraste', 'encuadre'],
      industries: industries.slice(0, 3),
      culturalLine: culturalParts.join(' · '),
      dateStr
    };
  }

  render6DOverlay() {
    const item = this.currentCardItem;
    if (!item) return;
    const dims = item.dimensions || {};
    const opondVal = Number(dims.control ?? dims.opond ?? dims.otra ?? 0);
    const macro = item.geografia?.macro || {};
    const geoSourceMap = {
      exif_imagen: 'EXIF de imagen',
      gps_dispositivo: 'GPS del dispositivo',
      mapa_usuario: 'Selector territorial',
      zona_dispositivo: 'Zona del dispositivo'
    };
    const geoSourceLabel = geoSourceMap[macro.source] || 'Macro territorial';
    const lic = item.licenses || {};
    const tb = item.technicalBreakdown || null;
    const cardData = this.build6DCardData(item);
    const saved = Boolean(this.isSavedInCp?.(item.id));
    const isAvailable = item.available !== false;
    const reservingCollection = findActiveCollectionForItem(item.id);

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="float-box theme-cyan is-expanded theme-card">
        <div class="float-box-head" style="padding:10px 14px;">
          <span class="md-head-dot"></span>
          <span class="float-box-label" style="font-weight:700;">${this.escAttr(formatDisplayTitle(item, { fallback: t('card6d.defaultTitle'), maxLen: 46 }))}</span>
        </div>
        <div class="float-box-body" style="flex-direction:row;gap:6px;padding:8px 12px;">
          <button type="button" class="sub-fn-btn ${saved ? 'tonal-md' : 'primary-md'}" id="btn-save-cp" style="flex:1;justify-content:center;">
            ${saved ? `★ ${this.escAttr(t('card6d.saved'))}` : `☆ ${this.escAttr(t('card6d.save'))}`}
          </button>
          <button type="button" class="sub-fn-btn" id="btn-share-idu" style="width:auto;padding:9px 14px;justify-content:center;">
            ${this.escAttr(t('card6d.share'))}
          </button>
          ${this.adAccessPoints.card6d ? `<button type="button" class="sub-fn-btn" id="btn-open-ad-6d" style="width:auto;padding:9px 12px;justify-content:center;">${this.escAttr(t('card6d.moreData'))}</button>` : ''}
        </div>
      </div>

      <div class="dim-card-pdf social">
        <div class="dim-head-pdf">
          <div class="dim-title-group">${renderDimIcon('social', { size: 20, circular: true })}<span>${this.escAttr(t('card6d.dim1'))}</span></div>
          <span class="dim-score-badge">${Number(dims.social ?? 0).toFixed(2)}</span>
        </div>
        <div class="dim-tags-text dim-tags-two-lines">${cardData.socialTerms.join(', ') || this.escAttr(t('card6d.noTags'))}</div>
        <div class="dim-tags-subnote dim-note-single-line">${this.escAttr(t('card6d.tagsDetected', { count: cardData.totalTagsCount }))}${cardData.dateStr ? ` · ${cardData.dateStr}` : ''}</div>
      </div>

      <div class="dim-card-pdf standard">
        <div class="dim-head-pdf">
          <div class="dim-title-group">${renderDimIcon('tecnica', { size: 20, circular: true })}<span>${this.escAttr(t('card6d.dim2'))}</span></div>
          <span class="dim-score-badge">${Number(dims.tecnica ?? 0).toFixed(2)}</span>
        </div>
        <div class="dim-desc-pdf">
          ${(() => {
            const q = classifyImageQualityTier(item);
            const dimLine = tb ? formatImageDimensionsLine(tb) : `${(item.aspect || 1.33) >= 1 ? 'Horizontal' : 'Vertical'}`;
            return `<span style="display:inline-block;background:${q.color};color:#FFFFFF;font-weight:700;font-size:0.68rem;padding:1px 7px;border-radius:999px;margin-right:5px;">${q.tier}</span><strong>${dimLine}</strong>${cardData.dateStr ? ` · ${cardData.dateStr}` : ''}`;
          })()}
          ${tb ? `<br/>${this.escAttr(t('card6d.sharpness'))} <strong>${tb.nitidez}%</strong> · ${this.escAttr(t('card6d.dynamicRange'))} <strong>${tb.rangoDinamico}%</strong> · ${this.escAttr(t('card6d.resolution'))} <strong>${tb.resolucion}%</strong> · ${this.escAttr(t('card6d.cleanliness'))} <strong>${tb.limpieza}%</strong>` : ''}
        </div>
      </div>

      <div class="dim-card-pdf standard">
        <div class="dim-head-pdf">
          <div class="dim-title-group">${renderDimIcon('artistica', { size: 20, circular: true })}<span>${this.escAttr(t('card6d.dim3'))}</span></div>
          <span class="dim-score-badge">${Number(dims.artistica ?? 0).toFixed(2)}</span>
        </div>
        <div class="dim-tags-text dim-tags-two-lines">${cardData.artisticTerms.join(', ')}</div>
      </div>

      <div class="dim-card-pdf standard">
        <div class="dim-head-pdf">
          <div class="dim-title-group">${renderDimIcon('comercial', { size: 20, circular: true })}<span>${this.escAttr(t('card6d.dim4'))}</span></div>
          <span class="dim-score-badge">${Number(dims.comercial ?? 0).toFixed(2)}</span>
        </div>
        <div class="dim-tags-text dim-tags-two-lines">${cardData.industries.join(' · ')}</div>
      </div>

      <div class="dim-card-pdf standard">
        <div class="dim-head-pdf">
          <div class="dim-title-group">${renderDimIcon('cultural', { size: 20, circular: true })}<span>${this.escAttr(t('card6d.dim5'))}</span></div>
          <span class="dim-score-badge">${Number(dims.cultural ?? 0).toFixed(2)}</span>
        </div>
        <div class="dim-tags-text dim-tags-two-lines">${cardData.culturalLine}</div>
        <div class="dim-tags-subnote dim-note-single-line">${this.escAttr(t('card6d.geoPrivacy'))}</div>
      </div>

      ${opondVal > 0.50 ? `
        <div class="dim-card-pdf control">
          <div class="dim-head-pdf">
            <div class="dim-title-group">${renderDimIcon('opond', { size: 20, circular: true })}<span>${this.escAttr(t('card6d.dim6'))}</span></div>
            <span class="dim-score-badge">OPOND: ${opondVal.toFixed(2)}</span>
          </div>
          <div class="dim-tags-subnote dim-note-single-line">${this.escAttr(t('card6d.opondRestricted'))}</div>
        </div>
      ` : (opondVal > 0.25 ? `
        <div style="font-size:0.70rem;background:#FEF7E0;color:#78350F;border:1px solid #EA8600;border-radius:10px;padding:5px 9px;font-weight:700;display:flex;align-items:center;gap:6px;margin-bottom:4px;">
          <span>${this.ic('alert', { size: 13 })}</span><span>${this.escAttr(t('card6d.opondModerate', { val: opondVal.toFixed(2) }))}</span>
        </div>
      ` : `
        <div style="font-size:0.70rem;background:#E6F4EA;color:#0D652D;border:1px solid #137333;border-radius:10px;padding:5px 9px;font-weight:700;display:flex;align-items:center;gap:6px;margin-bottom:4px;">
          <span>${this.ic('shield', { size: 13 })}</span><span>${this.escAttr(t('card6d.opondSafe'))}</span>
        </div>
      `)}

      <div class="metrics-row-pdf" style="grid-template-columns:repeat(2,minmax(0,1fr));">
        <div class="metric-box-pdf">${this.escAttr(t('card6d.score'))}: <strong>${Number(item.omega ?? 0).toFixed(2)}</strong></div>
        <div class="metric-box-pdf">${this.escAttr(t('card6d.baseValue'))}: <strong>$${Number(item.vfUsd ?? item.priceUSDT ?? item.jpk ?? 0).toFixed(2)}</strong></div>
      </div>

      <details class="jp-tech-details" style="margin-bottom:6px;">
        <summary>${this.escAttr(t('card6d.techSummary'))}</summary>
        <div class="jp-tech-details-body">
          <div><strong>IDU:</strong> <code>${this.escAttr(item.id)}</code> · <strong>Origen zona:</strong> ${this.escAttr(geoSourceLabel)} (<code>geoExact: null</code>)</div>
          <div><strong>Ω (UVF):</strong> ${Number(item.omega ?? 0).toFixed(2)} · <strong>Clúster Kc:</strong> ${item.clusterKc ?? 1} · <strong>JPK:</strong> ${Number(item.jpk || item.vfUsd || item.priceUSDT || 0).toFixed(2)} · <strong>VF:</strong> $${Number(item.vfUsd ?? item.priceUSDT ?? item.jpk ?? 0).toFixed(2)}</div>
          <div><strong>OPOND:</strong> ${opondVal.toFixed(2)} UVF (0.00 = legítimo).</div>
          <div><strong>Propiedad y gestión de la UF:</strong> Esta Unidad Fotográfica (UF) y sus derechos permanecen bajo titularidad exclusiva del usuario y su cuenta. El usuario autoriza a <strong>JoubiPick</strong> a gestionar, indexar y valorar técnicamente el Análisis Dimensional (<strong>AD</strong>) e <strong>IDU</strong> bajo privacidad por diseño (<code>geoExact: null</code>).</div>
        </div>
      </details>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
        <button type="button" class="vault-mini-btn secondary" id="btn-6d-learn-eco" style="flex:1;justify-content:center;font-size:0.68rem;">
          <span class="jp-btn-ic">${this.ic('book', { size: 12 })}<span>${this.escAttr(t('card6d.learnEco'))}</span></span>
        </button>
        <button type="button" class="vault-mini-btn secondary" id="btn-6d-open-eq" style="flex:1;justify-content:center;font-size:0.68rem;">
          <span class="jp-btn-ic">${this.ic('sliders', { size: 12 })}<span>${this.escAttr(t('card6d.openEq'))}</span></span>
        </button>
      </div>

      ${reservingCollection ? `
        <div style="background:#EEF4FF;border:1px solid #0B57D0;border-radius:12px;padding:8px 10px;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:0.71rem;color:#041E49;">
          <span><strong>Reservada en ${reservingCollection.kind} (${this.escAttr(reservingCollection.id)}):</strong> disponible en conjunto (${this.escAttr(COLLECTION_LICENSE_LABELS[reservingCollection.licenseType] || reservingCollection.licenseType)} · <strong>$${Number(reservingCollection.currentPriceUsd || 0).toFixed(2)} USD</strong> por ${reservingCollection.iduIds?.length || 0} UF).</span>
          <button type="button" class="vault-mini-btn" id="btn-6d-open-col">${this.escAttr(t('card6d.viewCollection'))}</button>
        </div>
      ` : ''}

      ${(() => {
        const elig = evaluateUfiPublicationEligibility(item, {
          blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi')),
          shieldRadiusKm: Number(getPolicyParam('peopleLocalShieldRadiusKm') ?? 50),
          userDiffusionScope: item.isUserUpload ? getUserDiffusionScope() : undefined
        });
        const privacyCard = (!elig.eligible || elig.reason === 'ok_out_of_locality') ? `
          <div style="font-size:0.69rem;background:${elig.bannerBg};border:1px solid ${elig.bannerBorder};border-radius:10px;padding:6px 8px;margin-bottom:6px;line-height:1.36;color:${elig.bannerText};display:flex;align-items:flex-start;gap:6px;">
            <span style="flex-shrink:0;margin-top:1px;">${this.ic(elig.eligible ? 'shield' : 'lock', { size: 13 })}</span>
            <div><span style="display:inline-block;background:${elig.bannerBorder};color:#FFFFFF;font-weight:700;padding:1px 7px;border-radius:999px;margin-right:5px;">${this.escAttr(elig.badgeLabel)}</span>${this.escAttr(elig.message)}</div>
          </div>` : '';
        if (reservingCollection) return privacyCard;
        if (!isAvailable || !elig.eligible) {
          return `${privacyCard}<div class="jp-status-blocked">${!isAvailable ? this.escAttr(t('card6d.unavailable')) : this.escAttr(elig.badgeLabel)}</div>`;
        }
        const vfVal = Number(item.vfUsd ?? item.priceUSDT ?? item.jpk ?? 0);
        const exclLocked = Boolean(item.exclusiveLocked || item.hasPriorNonExclusiveSale || item.exclusiveSold || lic.total?.available === false);
        const totalPrice = Number(lic.total?.priceUsd || vfVal);
        const parcialPrice = Number(lic.parcial?.priceUsd || (vfVal * 0.09));
        const contempPrice = Number(lic.contemplativa?.priceUsd || (vfVal * 0.005));
        const qTier = classifyImageQualityTier(item);
        const warnMeta = getNonPhotoWarningMeta(item);
        return `
        ${privacyCard}
        <div style="font-size:0.70rem;background:#F8F9FA;border:1px solid #DADCE0;border-radius:10px;padding:6px 8px;margin-bottom:6px;line-height:1.38;color:var(--md-text-primary);">
          <span style="display:inline-block;background:${qTier.color};color:#FFFFFF;font-weight:700;padding:1px 7px;border-radius:999px;margin-right:5px;">${qTier.tier}</span>
          <strong>${this.escAttr(t('card6d.suggestedUse'))}:</strong> ${this.escAttr(qTier.usage)}.
        </div>
        ${warnMeta ? `
        <div style="font-size:0.70rem;background:${warnMeta.bannerBg};border:1px solid ${warnMeta.bannerBorder};border-radius:10px;padding:6px 8px;margin-bottom:6px;line-height:1.38;color:${warnMeta.bannerText};display:flex;align-items:flex-start;gap:6px;">
          <span style="flex-shrink:0;margin-top:1px;">${this.ic('alert', { size: 13 })}</span>
          <div><span style="display:inline-block;background:${warnMeta.pillBg};color:${warnMeta.pillText};font-weight:700;padding:1px 7px;border-radius:999px;margin-right:5px;">${this.escAttr(warnMeta.shortPill)}</span>${this.escAttr(warnMeta.message)}</div>
        </div>` : ''}
        <div class="lic-row-pdf">
          ${!exclLocked ? `
          <button type="button" class="lic-btn-pdf" data-type="total" data-price="${totalPrice}">
            <span class="lic-type-pdf">${this.escAttr(t('card6d.licTotal'))}</span>
            <span class="lic-price-pdf">$${totalPrice.toFixed(2)}</span>
          </button>
          ` : ''}
          <button type="button" class="lic-btn-pdf" data-type="parcial" data-price="${parcialPrice}">
            <span class="lic-type-pdf">${this.escAttr(t('card6d.licPartial'))}</span>
            <span class="lic-price-pdf">$${parcialPrice.toFixed(2)}</span>
          </button>
          <button type="button" class="lic-btn-pdf" data-type="contemplativa" data-price="${contempPrice}">
            <span class="lic-type-pdf">Licencia recreativa</span>
            <span class="lic-price-pdf">$${contempPrice.toFixed(contempPrice > 0 && contempPrice < 0.05 ? 3 : 2)}</span>
          </button>
        </div>
        ${this.pendingConfirm?.kind === 'license' && this.pendingConfirm.itemId === item.id ? `
          <div class="jp-confirm-box" id="lic-confirm-box">
            <div class="jp-confirm-title">${this.escAttr(this.pendingConfirm.title)}</div>
            <div class="jp-confirm-summary">${this.escAttr(this.pendingConfirm.summaryLine)}</div>
            <div class="jp-confirm-note">${this.escAttr(this.pendingConfirm.rightsLine)}</div>
            <div class="jp-confirm-note">${this.escAttr(this.pendingConfirm.billingNote)}</div>
            <div class="jp-confirm-actions">
              <button type="button" class="vault-mini-btn secondary" id="lic-confirm-cancel">${this.escAttr(this.pendingConfirm.cancelLabel)}</button>
              <button type="button" class="vault-mini-btn jp-confirm-exec" id="lic-confirm-exec">${this.escAttr(this.pendingConfirm.confirmLabel)}</button>
            </div>
          </div>
        ` : ''}
      `;
      })()}
      ${item.isUserUpload ? (() => {
        const removalCheck = evaluatePhotoRemovalEligibility(item, { activeCollections: loadCommercialCollections() });
        const confirmOpen = this.pendingConfirm?.kind === 'delete_photo' && this.pendingConfirm.itemId === item.id;
        if (confirmOpen) {
          return `
            <div class="jp-confirm-box" id="del-photo-confirm-box" style="background:#FEF2F2;border-color:#B3261E;margin-top:8px;">
              <div class="jp-confirm-title" style="color:#B3261E;">${this.escAttr(this.pendingConfirm.title)}</div>
              <div class="jp-confirm-summary">${this.escAttr(this.pendingConfirm.summaryLine)}</div>
              <div class="jp-confirm-note">${this.escAttr(this.pendingConfirm.rightsLine)}</div>
              <div class="jp-confirm-note">${this.escAttr(this.pendingConfirm.billingNote)}</div>
              <div class="jp-confirm-actions">
                <button type="button" class="vault-mini-btn secondary" id="del-photo-cancel">${this.escAttr(this.pendingConfirm.cancelLabel)}</button>
                <button type="button" class="vault-mini-btn jp-confirm-exec" id="del-photo-exec" style="background:#B3261E;border-color:#B3261E;color:#FFFFFF;">${this.escAttr(this.pendingConfirm.confirmLabel)}</button>
              </div>
            </div>
          `;
        }
        return `
          <div style="margin-top:8px;">
            <button type="button" class="sub-fn-btn" id="btn-6d-delete-photo" ${removalCheck.allowed ? '' : 'disabled'} style="width:100%;justify-content:center;color:#B3261E;background:#FEF2F2;border-color:#F2B8B5;font-weight:600;${removalCheck.allowed ? '' : 'opacity:0.55;cursor:not-allowed;'}">
              <span class="jp-btn-ic">${this.ic('close', { size: 13, color: '#B3261E' })}<span>${this.escAttr(t('idu.deletePhoto'))}</span></span>
            </button>
            ${!removalCheck.allowed ? `<div style="font-size:0.66rem;color:#7F1D1D;margin-top:3px;line-height:1.3;">${this.escAttr(removalCheck.message)}</div>` : ''}
          </div>
        `;
      })() : ''}
      ${this.renderFichaVisualFooter(item)}
      ${this.renderCardNavBar(item)}
    `;

    this.floatingLayer.appendChild(stack);
    this.attachCardSwipeNavigation(stack);

    document.getElementById('btn-save-cp')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onToggleSavedCp?.(item.id);
      this.render();
    });

    document.getElementById('btn-share-idu')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onShareIdu?.(item);
    });
    document.getElementById('btn-open-ad-6d')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openAdDetail(item, '6d');
    });
    document.getElementById('btn-6d-learn-eco')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenEconomyPresentation?.();
    });
    document.getElementById('btn-6d-open-eq')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenEconomyEqualizer?.();
    });
    document.getElementById('btn-6d-open-col')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (reservingCollection?.id) this.openCollectionDetail(reservingCollection.id);
    });

    stack.querySelectorAll('.lic-btn-pdf').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const priceUsd = Number(btn.dataset.price || 0);
        const confirmSpec = buildIndividualLicenseConfirmation({
          item,
          licenseType: btn.dataset.type,
          priceUsd
        });
        if (!confirmSpec) return;
        this.pendingConfirm = confirmSpec;
        this.render();
        document.getElementById('lic-confirm-box')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    });
    document.getElementById('lic-confirm-cancel')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.pendingConfirm = null;
      this.render();
    });
    document.getElementById('lic-confirm-exec')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const pending = this.pendingConfirm;
      if (!pending || pending.kind !== 'license' || pending.itemId !== item.id) return;
      this.pendingConfirm = null;
      this.onSelectLicense?.(item, pending.licenseType);
    });
    document.getElementById('btn-6d-delete-photo')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const removalCheck = evaluatePhotoRemovalEligibility(item, { activeCollections: loadCommercialCollections() });
      if (!removalCheck.allowed) {
        this.onShowToast?.(removalCheck.message);
        return;
      }
      this.pendingConfirm = buildRemoveSinglePhotoConfirmation({
        item,
        wasPublishedToUfi: removalCheck.wasPublishedToUfi
      });
      this.render();
      document.getElementById('del-photo-confirm-box')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    document.getElementById('del-photo-cancel')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.pendingConfirm = null;
      this.render();
    });
    document.getElementById('del-photo-exec')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const pending = this.pendingConfirm;
      if (!pending || pending.kind !== 'delete_photo' || pending.itemId !== item.id) return;
      const execBtn = document.getElementById('del-photo-exec');
      if (execBtn) execBtn.disabled = true;
      const res = await this.onDeleteOwnPhoto?.(item);
      if (res?.ok) {
        this.pendingConfirm = null;
        this.close();
      } else if (execBtn) {
        execBtn.disabled = false;
      }
    });
  }

  renderFichaVisualFooter(item, heading = 'Imagen de respaldo') {
    const imgSrc = item?.thumbnailUrl || item?.mediaUrl || '';
    const title = this.escAttr(item?.title || item?.id || 'UF');
    return `
      <div class="ficha-visual-wrap">
        <div class="jp-section-title">${this.escAttr(heading)}</div>
        ${imgSrc ? `<img class="ficha-visual-img" src="${this.escAttr(imgSrc)}" alt="${title}" loading="lazy" />` : ''}
      </div>
    `;
  }

  renderPonderControlsHtml({ compact = false } = {}) {
    const activeSet = this.state.activePonderDimensions instanceof Set
      ? this.state.activePonderDimensions
      : new Set(['social', 'tecnica', 'artistica', 'comercial', 'cultural']);
    const dims = DIMENSION_ORDER.map((k) => DIMENSION_META[k]);
    const activeCount = dims.filter((d) => activeSet.has(d.key)).length;
    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
        <span style="font-size:0.73rem;font-weight:700;color:var(--md-text-primary);">Activas: ${activeCount}/5 · solo orden del mosaico</span>
        ${activeCount < 5 ? `<button type="button" class="vault-mini-btn secondary" data-ponder-reset="1" style="padding:3px 8px;font-size:0.68rem;">Todas (5/5)</button>` : ''}
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;">
        ${dims.map((d) => {
          const isOn = activeSet.has(d.key);
          return `
            <button
              type="button"
              data-ponder-dim="${d.key}"
              style="display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border-radius:999px;font-size:0.73rem;font-weight:700;cursor:pointer;transition:all 0.14s;${isOn
                ? `background:${d.color};color:#FFFFFF;border:1px solid ${d.color};`
                : 'background:#FFFFFF;color:#5F6368;border:1px solid #DADCE0;opacity:0.78;'}"
            >
              ${this.ic(d.icon, { size: 12, color: isOn ? '#FFFFFF' : '#5F6368' })}
              <span>${d.label}</span>
              <span style="font-size:0.66rem;opacity:${isOn ? '0.88' : '0.7'};">${d.weight}</span>
            </button>
          `;
        }).join('')}
      </div>
      <div style="margin-top:8px;padding-top:6px;border-top:1px solid var(--md-outline-subtle);display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:0.66rem;color:var(--md-text-secondary);">
        <span class="jp-btn-ic">${renderDimIcon('opond', { size: 12 })}<span>OPOND ético siempre activo</span></span>
        <button type="button" data-ponder-learn="1" style="background:none;border:none;padding:0;color:var(--md-primary);font-family:inherit;font-size:0.68rem;font-weight:700;cursor:pointer;">Conoce más: 6D ›</button>
      </div>
    `;
  }

  bindPonderControls(container) {
    if (!container) return;
    container.querySelectorAll('[data-ponder-dim]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onTogglePonderDimension?.(btn.dataset.ponderDim);
        this.render();
      });
    });
    container.querySelector('[data-ponder-reset]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onResetPonderDimensions?.();
      this.render();
    });
    container.querySelector('[data-ponder-learn]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenPonderPresentation?.();
    });
  }

  renderBottomMenuOverlay() {
    const stack = document.createElement('div');
    stack.className = 'floating-stack align-bottom-left';
    const canManageContests = evaluateFeatureAccess(this.userProfile, 'manageContests').allowed;
    const canAdminBillboard = evaluateFeatureAccess(this.userProfile, 'billboardAdmin').allowed;

    const card = document.createElement('div');
    card.className = 'auth-card';
    card.style.maxWidth = '330px';
    card.style.maxHeight = 'calc(100vh - 148px)';
    card.style.overflowY = 'auto';
    card.innerHTML = `
      <div class="auth-badge">${this.escAttr(t('bottom.badge', { profile: this.userProfile }))}</div>
      <div class="auth-title" style="font-size:0.95rem;">${this.escAttr(t('bottom.title'))}</div>
      <div style="display:flex;flex-direction:column;gap:7px;">
        <button type="button" class="sub-fn-btn" id="bm-open-commercial">
          <span class="menu-flat-label">${this.renderFlatIcon('market', 0)}<span>${this.escAttr(t('bottom.balanceMarket'))}</span></span>
          <span>›</span>
        </button>
        <button type="button" class="sub-fn-btn" id="bm-open-events">
          <span class="menu-flat-label">${this.renderFlatIcon('target', 1)}<span>${this.escAttr(canAdminBillboard ? t('bottom.eventsAndBillboard') : t('bottom.eventsOnly'))}</span></span>
          <span>${canManageContests ? '›' : `<span class="jp-btn-ic" style="font-size:0.72rem;color:#B06000;">${this.ic('lock', { size: 12 })}<span>PE</span></span>`}</span>
        </button>
        <button type="button" class="sub-fn-btn" id="bm-open-guide">
          <span class="menu-flat-label">${this.renderFlatIcon('book', 5)}<span>${this.escAttr(t('bottom.guideHelp'))}</span></span>
          <span>›</span>
        </button>
        <button type="button" class="sub-fn-btn" id="bm-open-about">
          <span class="menu-flat-label">${this.renderFlatIcon('info', 0)}<span>${this.escAttr(t('bottom.about'))}</span></span>
          <span>›</span>
        </button>
        ${canAccessMasterCounter() ? `
          <button type="button" class="sub-fn-btn tonal-md" id="bm-open-governance">
            <span class="menu-flat-label">${this.renderFlatIcon('sliders', 4)}<span>${this.escAttr(t('bottom.masterCounter', { role: getGovernanceRole() }))}</span></span>
            <span>›</span>
          </button>
        ` : ''}
      </div>
      ${this.userProfile === 'PI' ? `
        <button type="button" class="sub-fn-btn tonal-md" id="bm-upgrade-pe" style="margin-top:7px;justify-content:center;font-size:0.73rem;">
          <span class="jp-btn-ic">${this.ic('spark', { size: 13 })}<span>${this.escAttr(t('bottom.verifyPe'))}</span></span>
        </button>
      ` : ''}
      <details id="bm-legend-details" style="margin-top:6px;padding:6px 9px;background:var(--md-surface-2);border-radius:10px;font-size:0.68rem;line-height:1.45;color:var(--md-text-secondary);">
        <summary style="list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:6px;font-weight:700;color:var(--md-text-primary);user-select:none;">
          <span>${this.escAttr(t('bottom.legendTitle'))}</span>
          <span style="display:inline-flex;align-items:center;gap:4px;font-size:0.72rem;color:var(--md-text-secondary);">
            <span style="color:#0B57D0;">●</span><span style="color:#F5B400;">●</span><span style="color:#D93025;">●</span><span style="color:#7C3AED;">●</span><span style="color:#137333;">●</span><span style="color:#007B83;">●</span>
            <span>▾</span>
          </span>
        </summary>
        <div style="display:flex;flex-wrap:wrap;gap:6px 10px;margin-top:6px;padding-top:6px;border-top:1px solid var(--md-outline);">
          <span><strong style="color:#0B57D0;">■</strong> ${this.escAttr(t('bottom.legendCenter'))}</span>
          <span><strong style="color:#F5B400;">■</strong> ${this.escAttr(t('bottom.legendLive'))}</span>
          <span><strong style="color:#D93025;">■</strong> ${this.escAttr(t('bottom.legendExif'))}</span>
          <span><strong style="color:#7C3AED;">■</strong> ${this.escAttr(t('bottom.legendEvent'))}</span>
          <span><strong style="color:#137333;">■</strong> ${this.escAttr(t('bottom.legendAi'))}</span>
          <span><strong style="color:#007B83;">■</strong> ${this.escAttr(t('bottom.legendBurst'))}</span>
          <span><strong style="color:#0B57D0;">CP</strong> / <strong style="color:#007B83;">CC</strong> ${this.escAttr(t('bottom.legendCol'))}</span>
        </div>
      </details>
    `;
    card.addEventListener('click', (e) => e.stopPropagation());
    const shortcutHost = document.createElement('div');
    shortcutHost.style.marginTop = '4px';
    this.renderInstallShortcutBlock(shortcutHost, { compact: true });
    if (shortcutHost.childElementCount > 0) {
      const actionsList = card.querySelector('div[style*="flex-direction:column"]');
      if (actionsList) actionsList.after(shortcutHost);
      else card.appendChild(shortcutHost);
    }
    stack.appendChild(card);
    this.floatingLayer.appendChild(stack);

    document.getElementById('bm-open-commercial')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('commercial');
    });
    document.getElementById('bm-open-events')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!canManageContests) {
        this.openProfileUpgrade('PE', 'Crear o patrocinar Concursos, Eventos y Misiones');
        return;
      }
      this.open('eventsConfig');
    });
    document.getElementById('bm-upgrade-pe')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openProfileUpgrade('PE', 'Verifica tu perfil para retirar ganancias, exportar respaldo y patrocinar concursos');
    });
    document.getElementById('bm-open-guide')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('guide');
    });
    document.getElementById('bm-open-about')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('about');
    });
    document.getElementById('bm-open-governance')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('dataGovernance');
    });
  }

  renderGuideOverlay() {
    const activeTab = ['explorar', 'niveles', 'marcos', 'consejos'].includes(this.guideTab) ? this.guideTab : 'explorar';
    this.guideTab = activeTab;

    const minUfPE = Number(getPolicyParam('minValidUfPE') ?? 50);
    const minUfPP = Number(getPolicyParam('minValidUfPP') ?? 80);
    const refsPE = Number(getPolicyParam('referralsRequiredPE') ?? 3);
    const refMinUf = Number(getPolicyParam('referralMinValidUf') ?? 5);
    const withdrawMin = Number(getPolicyParam('withdrawMinUsdt') ?? 20);
    const shieldKm = Number(getPolicyParam('peopleLocalShieldRadiusKm') ?? 50);
    const inactDays = Number(getPolicyParam('inactivityDays') ?? 30);
    const reposeDays = Number(getPolicyParam('reposeDays') ?? 90);

    let tabBodyHtml = '';
    if (activeTab === 'explorar') {
      tabBodyHtml = `
        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('guide.explore.title'))}</div>
          <div style="display:flex;flex-direction:column;gap:5px;font-size:0.72rem;line-height:1.42;">
            <div>• ${this.escAttr(t('guide.explore.p1'))}</div>
            <div>• ${this.escAttr(t('guide.explore.p2'))}</div>
            <div>• ${this.escAttr(t('guide.explore.p3'))}</div>
            <div>• ${this.escAttr(t('guide.explore.p4'))}</div>
            <div>• ${this.escAttr(t('guide.explore.p5'))}</div>
            <div>• ${this.escAttr(t('guide.explore.p6'))}</div>
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('guide.slides.title'))}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button type="button" class="sub-fn-btn tonal-md" id="guide-open-intro" style="justify-content:center;font-size:0.72rem;padding:7px 8px;"><span class="jp-btn-ic">${this.ic('play', { size: 12 })}<span>${this.escAttr(t('guide.slides.intro'))}</span></span></button>
            <button type="button" class="sub-fn-btn tonal-md" id="guide-open-ponder-slides" style="justify-content:center;font-size:0.72rem;padding:7px 8px;"><span class="jp-btn-ic">${this.ic('layers', { size: 12 })}<span>${this.escAttr(t('guide.slides.ponder'))}</span></span></button>
            <button type="button" class="sub-fn-btn tonal-md" id="guide-open-eco-slides" style="justify-content:center;font-size:0.72rem;padding:7px 8px;"><span class="jp-btn-ic">${this.ic('market', { size: 12 })}<span>${this.escAttr(t('guide.slides.eco'))}</span></span></button>
            <button type="button" class="sub-fn-btn primary-md" id="guide-open-equalizer" style="justify-content:center;font-size:0.72rem;padding:7px 8px;"><span class="jp-btn-ic">${this.ic('sliders', { size: 12 })}<span>${this.escAttr(t('guide.slides.eq'))}</span></span></button>
          </div>
        </div>
      `;
    } else if (activeTab === 'niveles') {
      tabBodyHtml = `
        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('guide.tiers.title'))}</div>
          <div style="display:flex;flex-direction:column;gap:6px;font-size:0.72rem;line-height:1.42;">
            <div style="padding:7px 8px;border-radius:10px;background:#F8F9FA;border:1px solid #DADCE0;">
              <strong>${this.escAttr(t('guide.tiers.piTitle'))}</strong><br />
              ${this.escAttr(t('guide.tiers.piBody'))}
            </div>
            <div style="padding:7px 8px;border-radius:10px;background:#EFF6FF;border:1px solid #BFDBFE;">
              <strong>${this.escAttr(t('guide.tiers.peTitle'))}</strong> (${this.escAttr(refsPE === 0 ? t('guide.tiers.peReqPilot', { minUf: minUfPE }) : t('guide.tiers.peReqFull', { minUf: minUfPE, refs: refsPE, refMinUf }))})<br />
              ${this.escAttr(t('guide.tiers.peBody', { withdrawMin }))}
            </div>
            <div style="padding:7px 8px;border-radius:10px;background:#ECFDF5;border:1px solid #A7F3D0;">
              <strong>${this.escAttr(t('guide.tiers.ppTitle'))}</strong> (${this.escAttr(refsPE === 0 ? t('guide.tiers.ppReqPilot', { minUf: minUfPP }) : t('guide.tiers.ppReqFull', { minUf: minUfPP, refs: refsPE }))})<br />
              ${this.escAttr(t('guide.tiers.ppBody'))}
            </div>
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('guide.tiers.refsTitle'))}</div>
          <div style="font-size:0.72rem;line-height:1.42;color:var(--md-text-primary);margin-bottom:8px;">
            ${this.escAttr(refsPE === 0 ? t('guide.tiers.refsPilot', { refMinUf }) : t('guide.tiers.refsFull', { refMinUf }))}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="sub-fn-btn primary-md" id="guide-share-ref-btn" style="flex:1;justify-content:center;gap:6px;">${this.ic('share', { size: 13 })}<span>${this.escAttr(t('guide.tiers.shareLink'))}</span></button>
            <button type="button" class="sub-fn-btn tonal-md" id="guide-open-progress-btn" style="flex:1;justify-content:center;gap:6px;">${this.ic('check', { size: 13 })}<span>${this.escAttr(t('guide.tiers.viewProgress'))}</span></button>
          </div>
        </div>
      `;
    } else if (activeTab === 'marcos') {
      tabBodyHtml = `
        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('guide.frames.title'))}</div>
          <div style="display:flex;flex-direction:column;gap:5px;font-size:0.72rem;line-height:1.42;">
            <div><strong style="color:#1D4ED8;">■</strong> ${this.escAttr(t('guide.frames.blue'))}</div>
            <div><strong style="color:#F5B400;">■</strong> ${this.escAttr(t('guide.frames.yellow'))}</div>
            <div><strong style="color:#EF4444;">■</strong> ${this.escAttr(t('guide.frames.red'))}</div>
            <div><strong style="color:#5F6368;">□</strong> ${this.escAttr(t('guide.frames.white'))}</div>
            <div><strong style="color:#137333;">■</strong> ${this.escAttr(t('guide.frames.green'))}</div>
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('guide.frames.qualityTitle'))}</div>
          <div style="display:flex;flex-direction:column;gap:4px;font-size:0.72rem;line-height:1.42;">
            <div><span style="display:inline-block;background:#7C3AED;color:#FFFFFF;font-weight:700;padding:0 6px;border-radius:999px;font-size:0.66rem;">HD+</span> <strong>Ultra / Profesional:</strong> ideal para impresión gran formato, campañas y licencia exclusiva.</div>
            <div><span style="display:inline-block;background:#137333;color:#FFFFFF;font-weight:700;padding:0 6px;border-radius:999px;font-size:0.66rem;">HD</span> <strong>Alta Definición:</strong> ideal para editorial, medios y uso comercial.</div>
            <div><span style="display:inline-block;background:#0B57D0;color:#FFFFFF;font-weight:700;padding:0 6px;border-radius:999px;font-size:0.66rem;">STD</span> <strong>Estándar:</strong> adecuada para web, redes sociales y disfrute recreativo.</div>
            <div><span style="display:inline-block;background:#5F6368;color:#FFFFFF;font-weight:700;padding:0 6px;border-radius:999px;font-size:0.66rem;">REG</span> <strong>Regular:</strong> útil como referencia visual o archivo documental.</div>
            <div><span style="display:inline-block;background:#C2410C;color:#FFFFFF;font-weight:700;padding:0 6px;border-radius:999px;font-size:0.66rem;">IA · No foto</span> / <span style="display:inline-block;background:#B45309;color:#FFFFFF;font-weight:700;padding:0 6px;border-radius:999px;font-size:0.66rem;">Render · Captura</span> advertencia automática sobre imágenes no fotográficas o retocadas con IA.</div>
          </div>
        </div>

        <details class="jp-tech-details">
          <summary>${this.escAttr(t('guide.frames.glossaryTitle'))}</summary>
          <div class="jp-tech-details-body">
            <div><strong>UFI (Universo Fotográfico Infinito):</strong> mosaico global donde se organizan y exploran las fotos por afinidad temática.</div>
            <div><strong>UF / AD:</strong> Unidad Fotográfica / Archivo Digital (cada foto evaluada).</div>
            <div><strong>IDU:</strong> identificador único derivado de la huella SHA-256 (<code>H_orig</code>) del archivo original.</div>
            <div><strong>5 POND + OPOND:</strong> ${renderDimIcon('social', { size: 11 })} Social, ${renderDimIcon('tecnica', { size: 11 })} Técnica, ${renderDimIcon('artistica', { size: 11 })} Artística, ${renderDimIcon('comercial', { size: 11 })} Comercial, ${renderDimIcon('cultural', { size: 11 })} Cultural y filtro ético ${renderDimIcon('opond', { size: 11 })} OPOND.</div>
            <div><strong>Ω, JPK y VF:</strong> índice de singularidad/calidad (Ω), unidad de cuenta interna (<code>1 JPK = 1 USDT = 1 USDC</code>) y Valor Fotográfico (VF).</div>
            <div><strong>geoExact: null:</strong> las coordenadas residenciales exactas jamás se publican.</div>
          </div>
        </details>
      `;
    } else {
      tabBodyHtml = `
        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('guide.tips.title'))}</div>
          <div style="display:flex;flex-direction:column;gap:5px;font-size:0.72rem;line-height:1.42;">
            <div>• <strong>Fotos de WhatsApp o redes:</strong> suelen perder sus datos GPS; al subirlas quedan con <strong>marco blanco</strong> y no toman el GPS actual del teléfono.</div>
            <div>• <strong>Cámara en vivo:</strong> usa el botón verde de cámara para capturar con GPS real (<strong>marco amarillo</strong>) e iniciar el análisis de inmediato.</div>
            <div>• <strong>Respaldo <code>/JoubiPick/</code>:</strong> guarda tu catálogo en <code>indice_ad_idu.json</code> para restaurar tus fotos y tu atribución <code>#ref=</code> si cambias de equipo.</div>
            <div>• <strong>Refrescar novedades:</strong> toca el botón Inicio (<code>⌂</code>) o el logo JoubiPick para consultar cambios nuevos del índice global (sin consumo en segundo plano).</div>
            <div>• ${this.escAttr(t('guide.tips.shield', { km: shieldKm }))}</div>
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('guide.tips.faqTitle'))}</div>
          <div style="display:flex;flex-direction:column;gap:5px;font-size:0.72rem;line-height:1.42;">
            <div><strong>¿JoubiPick guarda mis fotos originales?</strong> No. Tus archivos HD permanecen siempre bajo tu custodia.</div>
            <div><strong>¿Por qué uso mi propia clave gratuita de IA?</strong> Para mantener la app descentralizada y gratuita: el análisis viaja directo desde tu equipo usando solo una miniatura ligera.</div>
            <div><strong>¿Qué licencias existen?</strong> Recreativa (uso personal), comercial compartida (no exclusiva) y comercial exclusiva (solo si la foto no tuvo ventas previas).</div>
            <div>• ${this.escAttr(t('guide.tips.inact', { inact: inactDays, repose: reposeDays }))}</div>
          </div>
        </div>
      `;
    }

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="jp-detail-card">
        <div class="auth-badge" style="display:inline-flex;align-items:center;gap:6px;">${this.renderFlatIcon('book', 5)}<span>${this.escAttr(t('guide.badge'))}</span></div>
        <div class="auth-title" style="font-size:0.96rem;">${this.escAttr(t('guide.title'))}</div>

        <div class="jp-guide-tabs" role="tablist">
          <button type="button" role="tab" aria-selected="${activeTab === 'explorar'}" class="jp-guide-tab ${activeTab === 'explorar' ? 'is-active' : ''}" data-guide-tab="explorar">${this.escAttr(t('guide.tab.explore'))}</button>
          <button type="button" role="tab" aria-selected="${activeTab === 'niveles'}" class="jp-guide-tab ${activeTab === 'niveles' ? 'is-active' : ''}" data-guide-tab="niveles">${this.escAttr(t('guide.tab.tiers'))}</button>
          <button type="button" role="tab" aria-selected="${activeTab === 'marcos'}" class="jp-guide-tab ${activeTab === 'marcos' ? 'is-active' : ''}" data-guide-tab="marcos">Marcos</button>
          <button type="button" role="tab" aria-selected="${activeTab === 'consejos'}" class="jp-guide-tab ${activeTab === 'consejos' ? 'is-active' : ''}" data-guide-tab="consejos">Consejos</button>
        </div>

        ${tabBodyHtml}

        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
          <button type="button" class="sub-fn-btn tonal-md" id="guide-open-rules-btn" style="width:auto;padding:8px 12px;">Normativa</button>
          <button type="button" class="sub-fn-btn tonal-md" id="guide-open-about-btn" style="width:auto;padding:8px 12px;">Sobre JoubiPick</button>
          <button type="button" class="sub-fn-btn" id="guide-close-btn" style="width:auto;padding:8px 14px;">Cerrar</button>
        </div>
        <div style="font-size:0.66rem;color:#70757A;text-align:center;margin-top:6px;padding-top:6px;border-top:1px solid var(--md-outline-subtle);">
          ${CIP_ATTRIBUTION_LONG}
        </div>
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    stack.querySelector('.jp-detail-card')?.addEventListener('click', (e) => e.stopPropagation());
    stack.querySelectorAll('[data-guide-tab]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextTab = btn.dataset.guideTab || 'explorar';
        if (nextTab !== this.guideTab) {
          this.guideTab = nextTab;
          this.render();
        }
      });
    });
    document.getElementById('guide-open-intro')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenIntroPresentation?.();
    });
    document.getElementById('guide-open-ponder-slides')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenPonderPresentation?.();
    });
    document.getElementById('guide-open-eco-slides')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenEconomyPresentation?.();
    });
    document.getElementById('guide-open-equalizer')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenEconomyEqualizer?.();
    });
    document.getElementById('guide-share-ref-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.shareOrCopyReferralLink();
    });
    document.getElementById('guide-open-progress-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openProfileUpgrade(this.userProfile === 'PI' ? 'PE' : 'PP', 'Revisión de progreso desde la Guía');
    });
    document.getElementById('guide-open-rules-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('rules');
    });
    document.getElementById('guide-open-about-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('about');
    });
    document.getElementById('guide-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  renderRulesOverlay() {
    const inactDays = Number(getPolicyParam('inactivityDays') ?? 30);
    const reposeDays = Number(getPolicyParam('reposeDays') ?? 90);
    const minUfPE = Number(getPolicyParam('minValidUfPE') ?? 50);
    const minUfPP = Number(getPolicyParam('minValidUfPP') ?? 80);
    const refsPE = Number(getPolicyParam('referralsRequiredPE') ?? 3);
    const refMinUf = Number(getPolicyParam('referralMinValidUf') ?? 5);
    const withdrawMin = Number(getPolicyParam('withdrawMinUsdt') ?? 20);
    const shieldKm = Number(getPolicyParam('peopleLocalShieldRadiusKm') ?? 50);
    const floorMin = Number(getPolicyParam('protectedFloorMinPct') ?? 20);
    const floorMax = Number(getPolicyParam('protectedFloorMaxPct') ?? 80);

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="jp-detail-card">
        <div class="auth-badge" style="display:inline-flex;align-items:center;gap:6px;">${this.renderFlatIcon('shield', 0)}<span>${this.escAttr(t('rules.badge'))}</span></div>
        <div class="auth-title" style="font-size:0.96rem;">${this.escAttr(t('rules.title'))}</div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('rules.s1Title'))}</div>
          <div style="font-size:0.72rem;line-height:1.42;color:var(--md-text-primary);">${this.escAttr(t('rules.s1Body'))}</div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('rules.s2Title'))}</div>
          <div style="display:flex;flex-direction:column;gap:4px;font-size:0.72rem;line-height:1.42;">
            <div>• ${this.escAttr(t('rules.s2p1'))}</div>
            <div>• ${this.escAttr(t('rules.s2p2'))}</div>
            <div>• ${this.escAttr(t('rules.s2p3'))}</div>
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('rules.s3Title', { km: shieldKm }))}</div>
          <div style="font-size:0.72rem;line-height:1.42;color:var(--md-text-primary);">${this.escAttr(t('rules.s3Body', { km: shieldKm }))}</div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('rules.s4Title'))}</div>
          <div style="display:flex;flex-direction:column;gap:4px;font-size:0.72rem;line-height:1.42;">
            <div>• ${this.escAttr(t('rules.s4p1'))}</div>
            <div>• ${this.escAttr(t('rules.s4p2', { min: floorMin, max: floorMax, withdrawMin }))}</div>
            <div>• ${this.escAttr(refsPE === 0 ? t('rules.s4p3Pilot', { minUfPE, minUfPP }) : t('rules.s4p3Full', { minUfPE, minUfPP, refsPE, refMinUf }))}</div>
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('rules.s5Title', { inact: inactDays, repose: reposeDays }))}</div>
          <div style="font-size:0.72rem;line-height:1.42;color:var(--md-text-primary);">${this.escAttr(t('rules.s5Body', { inact: inactDays, repose: reposeDays }))}</div>
        </div>

        <details class="jp-tech-details">
          <summary>${this.escAttr(t('rules.legalSummary'))}</summary>
          <div class="jp-tech-details-body">
            <div>Propiedad intelectual alineada con el Convenio de Berna y la OMPI; protección de datos alineada con RGPD (UE 2016/679), Convenio 108+, directrices OCDE y CCPA/CPRA.</div>
            <div>Los umbrales de política son auditables y solo pueden modificarse mediante documento firmado criptográficamente (ECDSA P-256) por la gobernanza del propietario.</div>
          </div>
        </details>

        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
          <button type="button" class="sub-fn-btn tonal-md" id="rules-open-guide-btn" style="width:auto;padding:8px 10px;">${this.escAttr(t('rules.btnGuide'))}</button>
          <button type="button" class="sub-fn-btn tonal-md" id="rules-open-about-btn" style="width:auto;padding:8px 10px;">${this.escAttr(t('rules.btnAbout'))}</button>
          <button type="button" class="sub-fn-btn tonal-md" id="rules-open-auth-btn" style="width:auto;padding:8px 10px;">${this.escAttr(t('rules.btnPrivacy'))}</button>
          <button type="button" class="sub-fn-btn" id="rules-close-btn" style="width:auto;padding:8px 14px;">${this.escAttr(t('rules.close'))}</button>
        </div>
        <div style="font-size:0.66rem;color:#70757A;text-align:center;margin-top:6px;padding-top:6px;border-top:1px solid var(--md-outline-subtle);">
          ${CIP_ATTRIBUTION_LONG}
        </div>
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    stack.querySelector('.jp-detail-card')?.addEventListener('click', (e) => e.stopPropagation());
    document.getElementById('rules-open-guide-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('guide');
    });
    document.getElementById('rules-open-about-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('about');
    });
    document.getElementById('rules-open-auth-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.authDetailsOpen = true;
      this.open('auth');
    });
    document.getElementById('rules-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  renderUpdateGuideOverlay() {
    const isNative = Boolean(this.state.isNativeApp);
    const isStandalonePwa = Boolean(
      typeof window !== 'undefined' && (
        window.matchMedia?.('(display-mode: standalone)')?.matches ||
        window.navigator?.standalone === true
      )
    );
    const platform = detectUpdatePlatform({
      isNativeAndroid: isNative,
      isStandalonePwa,
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : ''
    });
    const upd = this.state.appUpdateState || null;
    const latestVersion = upd?.latestVersion || '';
    const apkUrl = upd?.apkUrl || 'https://joubipick.pages.dev/apk';
    const guide = getUpdateInstructionsForPlatform(platform, { latestVersion, apkUrl, lang: getLang() });
    const curVer = isNative ? `APK ${CURRENT_APK_VERSION_NAME}` : CURRENT_PWA_VERSION;

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="jp-detail-card">
        <div class="auth-badge" style="background:#E8F0FE;color:#041E49;">${this.escAttr(t('update.badge', { ver: curVer }))}</div>
        <div class="auth-title" style="font-size:0.96rem;">${this.escAttr(guide.title)}</div>
        ${upd?.notes ? `<div style="font-size:0.73rem;color:var(--md-text-primary);background:#F8F9FA;border:1px solid #DADCE0;border-radius:10px;padding:7px 9px;line-height:1.4;"><strong>${this.escAttr(t('update.whatsNew'))}:</strong> ${this.escAttr(upd.notes)}</div>` : ''}

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('update.howTo'))}</div>
          <div style="display:flex;flex-direction:column;gap:5px;font-size:0.72rem;line-height:1.42;">
            ${guide.steps.map((step, i) => `<div><strong>${i + 1}.</strong> ${this.escAttr(step)}</div>`).join('')}
          </div>
        </div>

        <div style="font-size:0.71rem;color:#0D652D;background:#E6F4EA;border:1px solid #A8DAB5;border-radius:10px;padding:7px 9px;line-height:1.4;">
          ${this.escAttr(guide.reassurance)}
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">
          <button type="button" class="sub-fn-btn primary-md" id="upd-guide-action-btn" style="flex:1;justify-content:center;">${this.escAttr(upd?.updateAvailable ? guide.actionLabel : t('update.checkNow'))}</button>
          <button type="button" class="sub-fn-btn" id="upd-guide-close-btn" style="flex:1;justify-content:center;">${this.escAttr(t('update.close'))}</button>
        </div>
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    stack.querySelector('.jp-detail-card')?.addEventListener('click', (e) => e.stopPropagation());
    document.getElementById('upd-guide-action-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (upd?.updateAvailable) {
        this.onApplyAppUpdate?.();
      } else {
        this.onCheckAppUpdate?.();
      }
    });
    document.getElementById('upd-guide-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  renderAboutOverlay() {
    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="jp-detail-card">
        <div class="auth-badge" style="display:inline-flex;align-items:center;gap:6px;">${this.renderFlatIcon('info', 0)}<span>${this.escAttr(t('about.badge'))}</span></div>
        <div class="auth-title" style="font-size:0.98rem;">${this.escAttr(t('about.title'))}</div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('about.whyTitle'))}</div>
          <div style="font-size:0.73rem;line-height:1.48;color:var(--md-text-primary);">${this.escAttr(t('about.whyBody'))}</div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('about.missionTitle'))}</div>
          <div style="font-size:0.73rem;line-height:1.48;color:var(--md-text-primary);">${this.escAttr(t('about.missionBody'))}</div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('about.visionTitle'))}</div>
          <div style="font-size:0.73rem;line-height:1.48;color:var(--md-text-primary);">${this.escAttr(t('about.visionBody'))}</div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('about.pillarsTitle'))}</div>
          <div style="display:flex;flex-direction:column;gap:5px;font-size:0.72rem;line-height:1.42;">
            <div>• <strong>Soberanía y propiedad intelectual:</strong> alineado con el Convenio de Berna y la OMPI; cada autor conserva sus originales HD y la trazabilidad criptográfica de su <code>IDU</code>.</div>
            <div>• <strong>Ciencia ciudadana y servicio social:</strong> soporte a universidades, ecología, urbanismo, climatología y misiones fotográficas de emergencia humanitaria.</div>
            <div>• <strong>Preservación cultural e identidad local:</strong> visibiliza arquitectura, tradiciones, folclore y vida comunitaria a través de ${renderDimIcon('cultural', { size: 12 })} <strong>Cultural</strong> y el Atlas Fotográfico.</div>
            <div>• <strong>Privacidad y tolerancia cero (${renderDimIcon('opond', { size: 12 })} OPOND):</strong> protección biométrica, resguardo reforzado de menores, privacidad macro territorial (RGPD / Convenio 108+) y bloqueo estricto ante contenido ilícito.</div>
            <div>• <strong>Sostenibilidad sinérgica:</strong> el intercambio comercial justo sostiene una infraestructura abierta, federable y de libre acceso para todo el planeta.</div>
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('about.moreTitle'))}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="vault-mini-btn secondary" id="about-play-ponder-btn" style="flex:1;justify-content:center;"><span class="jp-btn-ic">${this.ic('layers', { size: 12 })}<span>${this.escAttr(t('guide.slides.ponder'))}</span></span></button>
            <button type="button" class="vault-mini-btn secondary" id="about-play-eco-btn" style="flex:1;justify-content:center;"><span class="jp-btn-ic">${this.ic('market', { size: 12 })}<span>${this.escAttr(t('guide.slides.eco'))}</span></span></button>
            <button type="button" class="vault-mini-btn" id="about-open-eq-btn" style="width:100%;justify-content:center;"><span class="jp-btn-ic">${this.ic('sliders', { size: 12 })}<span>${this.escAttr(t('about.tryEq'))}</span></span></button>
          </div>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
          <button type="button" class="sub-fn-btn primary-md" id="about-play-intro-btn" style="flex:1;justify-content:center;"><span class="jp-btn-ic">${this.ic('play', { size: 13 })}<span>${this.escAttr(t('about.watchIntro'))}</span></span></button>
          <button type="button" class="sub-fn-btn tonal-md" id="about-share-app-btn" style="flex:1;justify-content:center;"><span class="jp-btn-ic">${this.ic('share', { size: 13 })}<span>${this.escAttr(t('about.shareApp'))}</span></span></button>
          ${canDownloadIntroSlides() ? `<button type="button" class="sub-fn-btn tonal-md" id="about-download-png-btn" style="width:100%;justify-content:center;"><span class="jp-btn-ic">${this.ic('download', { size: 13 })}<span>Descargar 6 PNG (9:16)</span></span></button>` : ''}
        </div>
        <div style="display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap;margin-top:6px;">
          <button type="button" class="sub-fn-btn tonal-md" id="about-open-rules-btn" style="width:auto;padding:8px 12px;">${this.escAttr(t('about.rulesBtn'))}</button>
          <button type="button" class="sub-fn-btn tonal-md" id="about-open-guide-btn" style="width:auto;padding:8px 12px;">${this.escAttr(t('rules.btnGuide'))}</button>
          <button type="button" class="sub-fn-btn" id="about-close-btn" style="width:auto;padding:8px 14px;">${this.escAttr(t('rules.close'))}</button>
        </div>
        <div style="font-size:0.66rem;color:#70757A;text-align:center;margin-top:6px;padding-top:6px;border-top:1px solid var(--md-outline-subtle);">
          ${CIP_ATTRIBUTION_LONG}
        </div>
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    stack.querySelector('.jp-detail-card')?.addEventListener('click', (e) => e.stopPropagation());
    document.getElementById('about-play-ponder-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenPonderPresentation?.();
    });
    document.getElementById('about-play-eco-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenEconomyPresentation?.();
    });
    document.getElementById('about-open-eq-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenEconomyEqualizer?.();
    });
    document.getElementById('about-play-intro-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenIntroPresentation?.();
    });
    document.getElementById('about-share-app-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onShareApp?.();
    });
    document.getElementById('about-download-png-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      this.onShowToast?.('Generando 6 diapositivas PNG 1080×1920 (9:16)…');
      await downloadAllIntroSlidesPng();
      this.onShowToast?.('6 diapositivas PNG descargadas listas para tu editor de video');
    });
    document.getElementById('about-open-rules-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('rules');
    });
    document.getElementById('about-open-guide-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('guide');
    });
    document.getElementById('about-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  async refreshPayState({ includeAdminQueue = false } = {}) {
    if (this.payState.loading) return;
    this.payState = { ...this.payState, loading: true, error: '' };
    try {
      const [cfg, bal] = await Promise.all([
        paymentService.getConfig(),
        paymentService.getBalance()
      ]);
      let adminQueue = this.payState.adminQueue || [];
      if (includeAdminQueue && isOwnerSessionActive()) {
        const qRes = await paymentService.fetchAdminQueue();
        if (qRes?.success && Array.isArray(qRes.queue)) adminQueue = qRes.queue;
      }
      this.payState = {
        loaded: true,
        loading: false,
        config: cfg?.success ? cfg : (this.payState.config || cfg),
        account: bal?.success ? bal.account : (this.payState.account || null),
        escrows: bal?.success && Array.isArray(bal.escrows) ? bal.escrows : [],
        deposits: bal?.success && Array.isArray(bal.deposits) ? bal.deposits : [],
        withdrawals: bal?.success && Array.isArray(bal.withdrawals) ? bal.withdrawals : [],
        history: bal?.success && Array.isArray(bal.history) ? bal.history : [],
        adminQueue,
        error: (!cfg?.success && !bal?.success) ? (bal?.error || cfg?.error || 'Sin conexión con nodo de pagos') : ''
      };
    } catch (err) {
      this.payState = { ...this.payState, loaded: true, loading: false, error: err?.message || 'Error al consultar saldo' };
    }
    if (this.activeOverlay === 'commercial') this.render();
  }

  renderCommercialModuleOverlay() {
    const allItems = this.state.allItems || [];
    const userUploads = allItems.filter((it) => Boolean(it.isUserUpload));
    const totalAdLocal = allItems.length;
    const ufiStats = this.state.ufiGlobalStats || { connected: false, uniqueNodes: 0, totalGlobalAd: 0 };
    const ufiCfg = getUfiNodeConfig();
    const estimatedUsers = Math.max(1, Number(ufiStats.uniqueNodes || 0) || 1);
    const totalUfiEstimate = Math.max(totalAdLocal, Number(ufiStats.totalGlobalAd || 0));

    let commState = { balanceJpk: 0, heldEscrowJpk: 0, withdrawableJpk: 0, pendingOps: [], history: [] };
    try {
      const saved = JSON.parse(localStorage.getItem('joubipick_commercial_ledger_v1') || 'null');
      if (saved && typeof saved === 'object') commState = { ...commState, ...saved };
    } catch {}

    if (!this.payState.loaded && !this.payState.loading) {
      this.refreshPayState({ includeAdminQueue: isOwnerSessionActive() });
    }

    const acct = this.payState.account;
    const payCfg = this.payState.config;
    const ppBalance = acct ? Number(acct.ppBalanceUsd || 0) : Number(commState.balanceJpk || 0);
    const heldEscrow = acct ? Number(acct.heldEscrowUsd || 0) : Number(commState.heldEscrowJpk || 0);
    const withdrawable = acct ? Number(acct.withdrawableUsd || 0) : Number(commState.withdrawableJpk || 0);
    const minTopUp = Number(payCfg?.minTopUpUsd ?? MIN_PP_TOPUP_USDT);
    const minWithdraw = Number(payCfg?.minWithdrawUsd ?? getPolicyParam('withdrawMinUsdt') ?? 20);
    const treasuryAddr = payCfg?.treasuryAddress || '';
    const treasuryReady = Boolean(payCfg?.treasuryConfigured && treasuryAddr);
    const activeTab = ['topup', 'escrow', 'withdraw'].includes(this.commercialTab) ? this.commercialTab : 'topup';
    const selChain = this.payForm.chain === 'bep20' ? 'bep20' : 'polygon';
    const netMeta = PAYMENT_NETWORKS[selChain] || PAYMENT_NETWORKS.polygon;
    const withdrawAccess = evaluateFeatureAccess(this.userProfile, 'withdrawEarnings');
    const isOwner = isOwnerSessionActive();
    const escrows = Array.isArray(this.payState.escrows) ? this.payState.escrows : [];
    const deposits = Array.isArray(this.payState.deposits) ? this.payState.deposits : [];
    const withdrawals = Array.isArray(this.payState.withdrawals) ? this.payState.withdrawals : [];
    const historyRows = (Array.isArray(this.payState.history) && this.payState.history.length > 0)
      ? this.payState.history.map((h) => ({ date: String(h.at || '').slice(0, 10), type: h.type || 'op', amount: Number(h.amountUsd ?? 0), status: h.status || '' }))
      : (commState.history || []).map((h) => ({ date: h.date || '', type: h.type || 'op', amount: Number(h.amountJpk ?? 0), status: h.status || '' }));

    const canFederate = evaluateFeatureAccess(this.userProfile, 'ufiNodeFederation').allowed;
    const needsUfiSetup = canFederate && !ufiStats.connected;
    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="jp-detail-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <div class="auth-badge" style="display:inline-flex;align-items:center;gap:6px;">${this.renderFlatIcon('market', 0)}<span>${this.escAttr(t('pay.badge'))}</span></div>
          <button type="button" class="vault-mini-btn secondary" id="pay-refresh-btn" style="font-size:0.68rem;">${this.escAttr(this.payState.loading ? t('pay.refreshing') : t('pay.refresh'))}</button>
        </div>
        <div class="auth-title" style="font-size:0.96rem;">${this.escAttr(t('pay.title'))}</div>

        <div class="jp-section">
          <div class="jp-kv-grid">
            <div>${this.escAttr(t('pay.availLabel'))}: <strong>$${ppBalance.toFixed(2)}</strong></div>
            <div>${this.escAttr(t('pay.escrowLabel'))}: <strong>$${heldEscrow.toFixed(2)}</strong></div>
            <div>${this.escAttr(t('pay.withdrawableLabel'))}: <strong>$${withdrawable.toFixed(2)}</strong></div>
            <div>${this.escAttr(t('pay.networksLabel'))}: <strong>Polygon · BEP-20</strong></div>
          </div>
          ${this.payState.error ? `<div style="font-size:0.69rem;color:#B91C1C;margin-top:5px;">Aviso: ${this.escAttr(this.payState.error)}</div>` : ''}
        </div>

        <div style="display:flex;gap:6px;margin-bottom:8px;">
          <button type="button" class="vault-mini-btn ${activeTab === 'topup' ? 'primary' : 'secondary'}" data-pay-tab="topup" style="flex:1;justify-content:center;font-size:0.71rem;">${this.escAttr(t('pay.tabTopup'))}</button>
          <button type="button" class="vault-mini-btn ${activeTab === 'escrow' ? 'primary' : 'secondary'}" data-pay-tab="escrow" style="flex:1;justify-content:center;font-size:0.71rem;">${this.escAttr(t('pay.tabEscrow'))}</button>
          <button type="button" class="vault-mini-btn ${activeTab === 'withdraw' ? 'primary' : 'secondary'}" data-pay-tab="withdraw" style="flex:1;justify-content:center;font-size:0.71rem;">${this.escAttr(t('pay.tabWithdraw'))}</button>
        </div>

        ${activeTab === 'topup' ? `
          <div class="jp-section" style="display:flex;flex-direction:column;gap:6px;">
            <div class="jp-section-title">${this.escAttr(t('pay.topupTitle', { min: minTopUp }))}</div>
            <div style="display:flex;gap:6px;">
              <select id="pay-topup-chain" class="auth-key-input" style="flex:1;">
                <option value="polygon" ${this.payForm.chain === 'polygon' ? 'selected' : ''}>Polygon (PoS)</option>
                <option value="bep20" ${this.payForm.chain === 'bep20' ? 'selected' : ''}>BNB Smart Chain (BEP-20)</option>
              </select>
              <select id="pay-topup-token" class="auth-key-input" style="width:94px;">
                <option value="USDT" ${this.payForm.token === 'USDT' ? 'selected' : ''}>USDT</option>
                <option value="USDC" ${this.payForm.token === 'USDC' ? 'selected' : ''}>USDC</option>
              </select>
            </div>
            <div style="font-size:0.70rem;background:#F1F5F9;border:1px solid #CBD5E1;border-radius:8px;padding:7px 8px;display:flex;flex-direction:column;gap:4px;">
              ${treasuryReady ? `
                <div>${this.escAttr(t('pay.sendToken', { token: this.payForm.token, network: netMeta.label }))}</div>
                <div style="font-family:monospace;font-size:0.68rem;word-break:break-all;color:#0F172A;font-weight:700;">${this.escAttr(treasuryAddr)}</div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:2px;">
                  <button type="button" class="vault-mini-btn secondary" id="pay-copy-treasury" style="font-size:0.67rem;">${this.escAttr(t('pay.copyAddr'))}</button>
                  <a href="${this.escAttr(netMeta.explorerAddrBase + treasuryAddr)}" target="_blank" rel="noopener" class="vault-mini-btn secondary" style="font-size:0.67rem;text-decoration:none;">${this.escAttr(t('pay.viewExplorer'))}</a>
                </div>
              ` : `
                <div style="color:#78350F;">${this.escAttr(t('pay.pendingActivation'))}</div>
              `}
            </div>
            <input id="pay-topup-amount" type="number" min="${minTopUp}" step="0.01" class="auth-key-input" placeholder="${this.escAttr(t('pay.amountPlaceholder', { min: minTopUp }))}" value="${this.escAttr(this.payForm.amountUsd)}" />
            <input id="pay-topup-txhash" type="text" class="auth-key-input" placeholder="${this.escAttr(t('pay.txHashPlaceholder'))}" value="${this.escAttr(this.payForm.txHash)}" />
            <button type="button" class="sub-fn-btn primary-md" id="pay-verify-deposit-btn" style="justify-content:center;">${this.escAttr(t('pay.verifyBtn'))}</button>
            <div style="font-size:0.67rem;color:var(--md-text-secondary);">${this.escAttr(t('pay.noteFeeFree'))}</div>
            ${deposits.length > 0 ? `
              <div style="font-size:0.68rem;border-top:1px solid #DADCE0;padding-top:5px;display:flex;flex-direction:column;gap:3px;">
                <strong>${this.escAttr(t('pay.recentDeposits'))}</strong>
                ${deposits.slice(0, 5).map((d) => `<div>• ${this.escAttr(d.token)} ${this.escAttr(String(d.chain || '').toUpperCase())} · $${Number(d.amountUsd || d.declaredAmountUsd || 0).toFixed(2)} · <em>${this.escAttr(d.status)}</em></div>`).join('')}
              </div>
            ` : ''}
          </div>
        ` : ''}

        ${activeTab === 'escrow' ? `
          <div class="jp-section" style="display:flex;flex-direction:column;gap:6px;">
            <div class="jp-section-title">Escrow activo (solo premios en dinero)</div>
            ${escrows.length > 0 ? escrows.slice(0, 8).map((esc) => `
              <div style="font-size:0.70rem;border:1px solid #DADCE0;border-radius:8px;padding:6px 8px;display:flex;flex-direction:column;gap:4px;">
                <div style="display:flex;justify-content:space-between;gap:6px;">
                  <strong>${this.escAttr(esc.title || esc.referenceId)}</strong>
                  <span>$${Number(esc.amountUsd || 0).toFixed(2)} · <em>${this.escAttr(esc.status)}</em></span>
                </div>
                ${esc.status === 'held' ? `
                  <div style="display:flex;gap:4px;flex-wrap:wrap;align-items:center;">
                    <input type="text" class="auth-key-input" data-esc-recipient="${this.escAttr(esc.id)}" placeholder="NODE-xxxxxxxxxxxxxx ganador" style="flex:1;min-width:140px;font-size:0.67rem;padding:4px 6px;" />
                    <button type="button" class="vault-mini-btn primary" data-esc-release="${this.escAttr(esc.id)}" style="font-size:0.67rem;">Liberar</button>
                    <button type="button" class="vault-mini-btn secondary" data-esc-refund="${this.escAttr(esc.id)}" style="font-size:0.67rem;">Reembolsar</button>
                  </div>
                ` : ''}
              </div>
            `).join('') : `<div style="font-size:0.71rem;color:var(--md-text-secondary);">No tienes fondos retenidos en escrow. Los premios no monetarios no bloquean saldo.</div>`}

            <div class="jp-section-title" style="margin-top:4px;">Movimientos recientes</div>
            ${historyRows.length > 0 ? `
              <div style="font-size:0.69rem;display:flex;flex-direction:column;gap:3px;max-height:110px;overflow-y:auto;">
                ${historyRows.slice(0, 15).map((h) => `<div>• ${this.escAttr(h.date)} · <strong>${this.escAttr(h.type)}</strong> · $${Number(h.amount || 0).toFixed(2)} (${this.escAttr(h.status)})</div>`).join('')}
              </div>
            ` : `<div style="font-size:0.71rem;color:var(--md-text-secondary);">Aún no registras movimientos.</div>`}

            ${isOwner ? `
              <details class="jp-tech-details" style="margin-top:6px;">
                <summary>Revisión Propietario (cola manual: ${this.payState.adminQueue.length})</summary>
                <div class="jp-tech-details-body" style="display:flex;flex-direction:column;gap:5px;">
                  <button type="button" class="vault-mini-btn secondary" id="pay-admin-refresh-q" style="font-size:0.67rem;align-self:flex-start;">Cargar cola</button>
                  ${this.payState.adminQueue.map((q) => `
                    <div style="font-size:0.67rem;border:1px solid #DADCE0;border-radius:6px;padding:5px 7px;display:flex;flex-direction:column;gap:4px;">
                      <div><strong>${q.kind === 'withdraw' ? 'RETIRO' : 'DEPÓSITO'}</strong> · ${this.escAttr(q.nodeId)} · $${Number(q.amountUsd || 0).toFixed(2)} (${this.escAttr(q.token)} ${this.escAttr(q.chain)})</div>
                      ${q.kind === 'deposit' ? `
                        <div style="display:flex;gap:4px;">
                          <button type="button" class="vault-mini-btn primary" data-admin-approve-dep="${this.escAttr(q.txSubKey)}" data-admin-amt="${Number(q.amountUsd || 0)}" style="font-size:0.65rem;">Aprobar</button>
                          <button type="button" class="vault-mini-btn secondary" data-admin-reject-dep="${this.escAttr(q.txSubKey)}" style="font-size:0.65rem;">Rechazar</button>
                        </div>
                      ` : `
                        <div style="display:flex;gap:4px;align-items:center;">
                          <input type="text" class="auth-key-input" data-admin-wd-hash="${this.escAttr(q.withdrawId)}" placeholder="txHash pago 0x..." style="flex:1;font-size:0.65rem;padding:3px 6px;" />
                          <button type="button" class="vault-mini-btn primary" data-admin-pay-wd="${this.escAttr(q.withdrawId)}" style="font-size:0.65rem;">Marcar pagado</button>
                          <button type="button" class="vault-mini-btn secondary" data-admin-reject-wd="${this.escAttr(q.withdrawId)}" style="font-size:0.65rem;">Rechazar</button>
                        </div>
                      `}
                    </div>
                  `).join('')}
                </div>
              </details>
            ` : ''}
          </div>
        ` : ''}

        ${activeTab === 'withdraw' ? `
          <div class="jp-section" style="display:flex;flex-direction:column;gap:6px;">
            <div class="jp-section-title">Retirar ganancias (mínimo ${minWithdraw} USDT/USDC · perfil PE/PP)</div>
            ${withdrawAccess.allowed ? `
              <div style="font-size:0.70rem;">Disponible para retiro: <strong>$${withdrawable.toFixed(2)} USD</strong></div>
              <div style="display:flex;gap:6px;">
                <select id="pay-wd-chain" class="auth-key-input" style="flex:1;">
                  <option value="polygon" ${this.payForm.wdChain === 'polygon' ? 'selected' : ''}>Polygon (PoS)</option>
                  <option value="bep20" ${this.payForm.wdChain === 'bep20' ? 'selected' : ''}>BNB Smart Chain (BEP-20)</option>
                </select>
                <select id="pay-wd-token" class="auth-key-input" style="width:94px;">
                  <option value="USDT" ${this.payForm.wdToken === 'USDT' ? 'selected' : ''}>USDT</option>
                  <option value="USDC" ${this.payForm.wdToken === 'USDC' ? 'selected' : ''}>USDC</option>
                </select>
              </div>
              <input id="pay-wd-amount" type="number" min="${minWithdraw}" step="0.01" class="auth-key-input" placeholder="Monto a retirar (mín. ${minWithdraw})" value="${this.escAttr(this.payForm.wdAmountUsd)}" />
              <input id="pay-wd-address" type="text" class="auth-key-input" placeholder="Tu wallet destino EVM (0x...)" value="${this.escAttr(this.payForm.wdAddress)}" />
              <button type="button" class="sub-fn-btn primary-md" id="pay-wd-submit-btn" style="justify-content:center;">Solicitar retiro</button>
              ${withdrawals.length > 0 ? `
                <div style="font-size:0.68rem;border-top:1px solid #DADCE0;padding-top:5px;display:flex;flex-direction:column;gap:3px;">
                  <strong>Retiros recientes:</strong>
                  ${withdrawals.slice(0, 5).map((w) => `<div>• ${this.escAttr(w.token)} ${this.escAttr(String(w.chain || '').toUpperCase())} · $${Number(w.amountUsd || 0).toFixed(2)} · <em>${this.escAttr(w.status)}</em></div>`).join('')}
                </div>
              ` : ''}
            ` : `
              <div style="font-size:0.72rem;color:var(--md-text-secondary);">Verifica tu perfil a PE o PP para retirar ganancias acumuladas desde ${minWithdraw} USDT/USDC.</div>
              <button type="button" class="sub-fn-btn tonal-md" id="comm-upgrade-pe-btn" style="justify-content:center;"><span class="jp-btn-ic">${this.ic('lock', { size: 13 })}<span>Subir a PE para retirar</span></span></button>
            `}
          </div>
        ` : ''}

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
          <button type="button" class="vault-mini-btn secondary" id="comm-open-eco-slides" style="flex:1;justify-content:center;font-size:0.68rem;">
            <span class="jp-btn-ic">${this.ic('play', { size: 12 })}<span>Cómo funciona (7 diap.)</span></span>
          </button>
          <button type="button" class="vault-mini-btn secondary" id="comm-open-equalizer" style="flex:1;justify-content:center;font-size:0.68rem;">
            <span class="jp-btn-ic">${this.ic('sliders', { size: 12 })}<span>Simulador de precios</span></span>
          </button>
        </div>

        <details class="jp-tech-details" ${needsUfiSetup ? 'open' : ''}>
          <summary>Información de red y opciones de operador</summary>
          <div class="jp-tech-details-body">
            <div class="jp-kv-grid">
              <div>Usuarios estimados: <strong>${estimatedUsers.toLocaleString('es')}</strong></div>
              <div>Aprox. AD en UFI: <strong>${totalUfiEstimate.toLocaleString('es')}</strong></div>
              <div>Tus AD locales: <strong>${userUploads.length} UF</strong></div>
              <div>Red activa: <strong>${ufiStats.connected ? 'Índice UFI conectado' : (this.state.serverConnected ? 'Nodo local' : 'Solo bóveda local')}</strong></div>
            </div>
            ${(() => {
              if (!evaluateFeatureAccess(this.userProfile, 'scaleMonitor').allowed) return '';
              const nodes = Number(ufiStats.uniqueNodes || 0);
              if (totalUfiEstimate >= 4000 || nodes >= 50) {
                return `<div style="margin-top:5px;font-size:0.71rem;background:#FCE8E6;color:#A50E0E;border:1px solid #EA4335;border-radius:8px;padding:6px 8px;">
                  ${this.ic('alert', { size: 13 })} <strong>Escala Fase 4 requerida:</strong> se alcanzó ${totalUfiEstimate.toLocaleString('es')} AD / ${nodes} nodos. Activa <strong>Ajuste #1 (índice invertido D1)</strong> y <strong>Ajuste #3 (miniaturas R2)</strong>.
                </div>`;
              }
              if (totalUfiEstimate >= 2000 || nodes >= 15) {
                return `<div style="margin-top:5px;font-size:0.71rem;background:#FEF3C7;color:#78350F;border:1px solid #F59E0B;border-radius:8px;padding:6px 8px;">
                  ${this.ic('alert', { size: 13 })} <strong>Aviso temprano de escala:</strong> ${totalUfiEstimate.toLocaleString('es')} AD / ${nodes} nodos. Prepara <strong>Ajustes #1 y #3 (D1 + R2)</strong> antes de superar 4.000 AD.
                </div>`;
              }
              return `<div style="margin-top:5px;font-size:0.70rem;background:#E6F4EA;color:#0D652D;border-radius:8px;padding:5px 8px;">
                ✓ <strong>Monitor de escala Fase 4:</strong> capacidad piloto saludable. Alerta automática al superar <strong>2.000 AD / 15 nodos</strong> o <strong>4.000 AD / 50 nodos</strong>.
              </div>`;
            })()}
            ${canFederate ? `
              <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;padding-top:6px;border-top:1px solid #DADCE0;">
                <div style="font-weight:700;color:var(--md-text-primary);">Nodo Índice Global UFI (Federación · Solo PP)</div>
                <input id="ufi-node-url-inp" type="url" class="auth-key-input" placeholder="URL del nodo UFI (ej. https://ufi.tudominio.workers.dev)" value="${this.escAttr(ufiCfg.nodeUrl || '')}" />
                <label style="display:flex;align-items:center;gap:7px;font-size:0.72rem;cursor:pointer;">
                  <input type="checkbox" id="ufi-autopublish-chk" ${ufiCfg.autoPublish ? 'checked' : ''} />
                  <span>Publicar mis fichas firmadas al UFI global (solo JSON + miniatura, sin original HD)</span>
                </label>
                <button type="button" class="sub-fn-btn tonal-md" id="ufi-sync-now-btn" style="justify-content:center;">Guardar y sincronizar UFI</button>
              </div>
            ` : ''}
          </div>
        </details>

        <div style="display:flex;gap:6px;justify-content:flex-end;">
          <button type="button" class="sub-fn-btn" id="comm-close-btn" style="width:auto;padding:8px 14px;">Cerrar</button>
        </div>
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    const adCard = stack.querySelector('.jp-detail-card');
    adCard?.addEventListener('click', (e) => e.stopPropagation());
    this.attachCardSwipeNavigation(adCard);

    stack.querySelectorAll('[data-pay-tab]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.commercialTab = btn.dataset.payTab || 'topup';
        this.render();
      });
    });
    document.getElementById('pay-refresh-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.refreshPayState({ includeAdminQueue: isOwner });
    });

    document.getElementById('pay-topup-chain')?.addEventListener('change', (e) => {
      this.payForm.chain = e.target.value;
      this.render();
    });
    document.getElementById('pay-topup-token')?.addEventListener('change', (e) => {
      this.payForm.token = e.target.value;
      this.render();
    });
    document.getElementById('pay-topup-amount')?.addEventListener('input', (e) => {
      this.payForm.amountUsd = e.target.value;
    });
    document.getElementById('pay-topup-txhash')?.addEventListener('input', (e) => {
      this.payForm.txHash = e.target.value;
    });
    document.getElementById('pay-copy-treasury')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await navigator.clipboard?.writeText(treasuryAddr);
        this.onShowToast?.('Dirección de tesorería copiada');
      } catch {
        this.onShowToast?.('No se pudo copiar automáticamente');
      }
    });
    document.getElementById('pay-verify-deposit-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const check = validateTopUpRequest({
        chain: this.payForm.chain,
        token: this.payForm.token,
        amountUsd: this.payForm.amountUsd,
        txHash: this.payForm.txHash,
        minTopUpUsd: minTopUp
      });
      if (!check.ok) { this.onShowToast?.(check.error); return; }
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Verificando...';
      const res = await paymentService.verifyDeposit({
        chain: check.chain,
        token: check.token,
        amountUsd: check.amountUsd,
        txHash: check.txHash,
        purpose: 'pp_topup'
      });
      if (res?.success && res.status === 'verified') {
        this.payForm.txHash = '';
        this.onShowToast?.(`Recarga verificada: +$${Number(res.deposit?.amountUsd || check.amountUsd).toFixed(2)} PP`);
      } else if (res?.success && res.status === 'pending_manual') {
        this.payForm.txHash = '';
        this.onShowToast?.('Pago registrado en revisión manual del propietario');
      } else {
        this.onShowToast?.(res?.error || 'No se pudo verificar el pago');
      }
      await this.refreshPayState({ includeAdminQueue: isOwner });
    });

    stack.querySelectorAll('[data-esc-release]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const escId = btn.dataset.escRelease;
        const recInp = stack.querySelector(`[data-esc-recipient="${escId}"]`);
        const recipientNodeId = String(recInp?.value || '').trim();
        if (!/^NODE-[a-f0-9]{14}$/.test(recipientNodeId)) {
          this.onShowToast?.('Ingresa un NodeID válido del ganador (NODE-...)');
          return;
        }
        const res = await paymentService.releaseEscrow({ escrowId: escId, recipientNodeId });
        if (res?.success) this.onShowToast?.(`Escrow liberado a ${recipientNodeId}`);
        else this.onShowToast?.(res?.error || 'No se pudo liberar el escrow');
        await this.refreshPayState({ includeAdminQueue: isOwner });
      });
    });
    stack.querySelectorAll('[data-esc-refund]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const escId = btn.dataset.escRefund;
        const res = await paymentService.refundEscrow({ escrowId: escId });
        if (res?.success) this.onShowToast?.('Escrow reembolsado a tu saldo PP');
        else this.onShowToast?.(res?.error || 'No se pudo reembolsar');
        await this.refreshPayState({ includeAdminQueue: isOwner });
      });
    });

    document.getElementById('pay-admin-refresh-q')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.refreshPayState({ includeAdminQueue: true });
    });
    stack.querySelectorAll('[data-admin-approve-dep]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const res = await paymentService.adminSettle({
          action: 'approve_deposit',
          txSubKey: btn.dataset.adminApproveDep,
          amountUsd: Number(btn.dataset.adminAmt || 0)
        });
        this.onShowToast?.(res?.success ? 'Depósito aprobado y acreditado' : (res?.error || 'Error al aprobar'));
        await this.refreshPayState({ includeAdminQueue: true });
      });
    });
    stack.querySelectorAll('[data-admin-reject-dep]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const res = await paymentService.adminSettle({
          action: 'reject_deposit',
          txSubKey: btn.dataset.adminRejectDep
        });
        this.onShowToast?.(res?.success ? 'Depósito rechazado' : (res?.error || 'Error al rechazar'));
        await this.refreshPayState({ includeAdminQueue: true });
      });
    });
    stack.querySelectorAll('[data-admin-pay-wd]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const wdId = btn.dataset.adminPayWd;
        const hashInp = stack.querySelector(`[data-admin-wd-hash="${wdId}"]`);
        const res = await paymentService.adminSettle({
          action: 'mark_withdraw_paid',
          withdrawId: wdId,
          payoutTxHash: String(hashInp?.value || '').trim()
        });
        this.onShowToast?.(res?.success ? 'Retiro marcado como pagado' : (res?.error || 'Pega el txHash de pago'));
        await this.refreshPayState({ includeAdminQueue: true });
      });
    });
    stack.querySelectorAll('[data-admin-reject-wd]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const res = await paymentService.adminSettle({
          action: 'reject_withdraw',
          withdrawId: btn.dataset.adminRejectWd
        });
        this.onShowToast?.(res?.success ? 'Retiro rechazado y devuelto al saldo' : (res?.error || 'Error al rechazar'));
        await this.refreshPayState({ includeAdminQueue: true });
      });
    });

    document.getElementById('pay-wd-chain')?.addEventListener('change', (e) => {
      this.payForm.wdChain = e.target.value;
    });
    document.getElementById('pay-wd-token')?.addEventListener('change', (e) => {
      this.payForm.wdToken = e.target.value;
    });
    document.getElementById('pay-wd-amount')?.addEventListener('input', (e) => {
      this.payForm.wdAmountUsd = e.target.value;
    });
    document.getElementById('pay-wd-address')?.addEventListener('input', (e) => {
      this.payForm.wdAddress = e.target.value;
    });
    document.getElementById('pay-wd-submit-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const check = validateWithdrawRequest({
        amountUsd: this.payForm.wdAmountUsd,
        availableWithdrawableUsd: withdrawable,
        destinationAddress: this.payForm.wdAddress,
        chain: this.payForm.wdChain,
        token: this.payForm.wdToken,
        minWithdrawUsd: minWithdraw
      });
      if (!check.ok) { this.onShowToast?.(check.error); return; }
      const res = await paymentService.requestWithdraw({
        chain: check.chain,
        token: check.token,
        amountUsd: check.amountUsd,
        destinationAddress: check.destinationAddress
      });
      if (res?.success) {
        this.onShowToast?.(`Solicitud de retiro creada: $${check.amountUsd.toFixed(2)} ${check.token}`);
      } else {
        this.onShowToast?.(res?.error || 'No se pudo solicitar el retiro');
      }
      await this.refreshPayState({ includeAdminQueue: isOwner });
    });

    document.getElementById('comm-upgrade-pe-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openProfileUpgrade('PE', `Verifica tu perfil a PE para retirar tus ganancias acumuladas (mínimo ${minWithdraw} USDT/USDC)`);
    });

    document.getElementById('ufi-node-url-inp')?.addEventListener('input', () => this.applyVisualGuideCue());
    document.getElementById('ufi-sync-now-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const nodeUrl = String(document.getElementById('ufi-node-url-inp')?.value || '').trim();
      const autoPublish = Boolean(document.getElementById('ufi-autopublish-chk')?.checked);
      await this.onSyncUfiNode?.({ nodeUrl, autoPublish });
      this.render();
    });

    document.getElementById('comm-open-eco-slides')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenEconomyPresentation?.();
    });
    document.getElementById('comm-open-equalizer')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenEconomyEqualizer?.();
    });
    document.getElementById('comm-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  renderEventsConfigOverlay() {
    let configs = [];
    const settings = getBillboardSettings();
    const metrics = getBillboardMetrics();
    const canAdminBillboard = evaluateFeatureAccess(this.userProfile, 'billboardAdmin').allowed;
    const ownSafeItems = (this.state.allItems || []).filter((it) => it?.isUserUpload && isSafeCoverCandidateItem(it));
    const verified = getProfileVerificationState();
    const localNodeId = String(this.state.localNodeId || '').trim();
    try {
      configs = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
      if (!Array.isArray(configs)) configs = [];
    } catch { configs = []; }

    const ownGlobalBillboards = (Array.isArray(this.state.globalUfiBillboards) ? this.state.globalUfiBillboards : [])
      .filter((b) => b && (!localNodeId || !b.nodeId || b.nodeId === localNodeId));
    const mergedPaid = canAdminBillboard
      ? mergeLocalAndGlobalBillboards(configs, ownGlobalBillboards)
      : [];
    const localContests = configs.filter((c) => c && !BILLBOARD_PAID_KINDS.has(String(c.kind || '')));
    const displayList = [...mergedPaid, ...localContests];

    let selectedCoverDataUrl = '';
    let selectedCoverSourceIdu = null;

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="jp-detail-card">
        <div class="auth-badge" style="display:inline-flex;align-items:center;gap:6px;">${this.renderFlatIcon('target', 1)}<span>${this.escAttr(canAdminBillboard ? t('contests.cfgBadgePp') : t('contests.cfgBadgePe'))}</span></div>
        <div class="auth-title" style="font-size:0.95rem;">${this.escAttr(canAdminBillboard ? t('contests.cfgTitlePp') : t('contests.cfgTitlePe'))}</div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('contests.cfgDataTitle'))}</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <select id="evcfg-kind" class="auth-key-input">
              <option value="Concurso">Concurso fotográfico</option>
              <option value="Evento">Evento programado</option>
              <option value="Misión">Misión fotográfica</option>
              <option value="Investigación">Investigación / Ciencia ciudadana</option>
              ${canAdminBillboard ? '<option value="Patrocinado">Publicidad externa (PATROCINADO)</option>' : ''}
              ${canAdminBillboard ? '<option value="Promoción">Promoción especial (PATROCINADO)</option>' : ''}
            </select>
            <input id="evcfg-title" type="text" class="auth-key-input" placeholder="${this.escAttr(t('contests.cfgTitlePh'))}" />
            <div style="display:flex;gap:6px;" id="evcfg-contest-meta-row">
              <select id="evcfg-access" class="auth-key-input" style="flex:1;">
                <option value="Abierta">${this.escAttr(t('contests.cfgAccessOpen'))}</option>
                <option value="Cerrada">${this.escAttr(t('contests.cfgAccessClosed'))}</option>
              </select>
              <input id="evcfg-region" type="text" class="auth-key-input" style="flex:1;" placeholder="${this.escAttr(t('contests.cfgRegionPh'))}" />
            </div>

            <div id="evcfg-prize-wrap" style="display:flex;flex-direction:column;gap:5px;">
              <div style="display:flex;gap:6px;align-items:center;">
                <select id="evcfg-prize-type" class="auth-key-input" style="flex:1;">
                  <option value="non_money">${this.escAttr(t('contests.cfgPrizeNonMoney'))}</option>
                  <option value="money">${this.escAttr(t('contests.cfgPrizeMoney'))}</option>
                </select>
                <input id="evcfg-prize-usd" type="number" min="1" step="0.01" class="auth-key-input" placeholder="USD" style="width:92px;display:none;" />
              </div>
              <div id="evcfg-prize-hint" style="font-size:0.67rem;color:var(--md-text-secondary);line-height:1.35;">
                ${this.escAttr(t('contests.cfgPrizeHint'))}
              </div>
            </div>

            <div id="evcfg-billboard-meta-wrap" style="display:none;flex-direction:column;gap:5px;">
              <div style="display:flex;gap:6px;align-items:center;">
                <label for="evcfg-duration-days" style="font-size:0.70rem;color:var(--md-text-secondary);white-space:nowrap;">Vigencia:</label>
                <select id="evcfg-duration-days" class="auth-key-input" style="flex:1;">
                  <option value="7">7 días</option>
                  <option value="15" selected>15 días</option>
                  <option value="30">30 días</option>
                  <option value="60">60 días</option>
                </select>
              </div>
              <div style="font-size:0.67rem;color:var(--md-text-secondary);line-height:1.35;">
                Publicación directa en la red global UFI (lista para moderación futura). Destino externo obligatorio HTTPS con pantalla puente de confianza.
              </div>
            </div>
            <input id="evcfg-reward" type="text" class="auth-key-input" placeholder="Descripción del premio o reconocimiento (opcional)..." />
            <input id="evcfg-keywords" type="text" class="auth-key-input" placeholder="Palabras clave (ej. cafe, taza, lago, arquitectura)" />
            <input id="evcfg-rules" type="text" class="auth-key-input" placeholder="Bases o reglas de selección del ganador (opcional)" />

            <div style="border-top:1px solid var(--md-outline-subtle);padding-top:6px;display:flex;flex-direction:column;gap:5px;">
              <label for="evcfg-cover-mode" style="font-size:0.70rem;font-weight:700;color:var(--md-text-primary);">Imagen gancho / ejemplo</label>
              <select id="evcfg-cover-mode" class="auth-key-input">
                <option value="auto">Respaldo automático (mosaico o tarjeta sólida)</option>
                <option value="own_uf">Foto propia UF (&le; 45 KB)</option>
                <option value="url">URL de imagen opcional (https://...)</option>
              </select>
              <div id="evcfg-cover-own-wrap" style="display:none;flex-direction:column;gap:5px;">
                ${ownSafeItems.length > 0 ? `
                  <select id="evcfg-cover-uf" class="auth-key-input">
                    <option value="">Elige una de tus fotos UF válidas...</option>
                    ${ownSafeItems.slice(0, 40).map((it) => `<option value="${this.escAttr(it.id)}">${this.escAttr(formatDisplayTitle(it, { maxLen: 36 }))}</option>`).join('')}
                  </select>
                ` : `<div style="font-size:0.67rem;color:var(--md-text-secondary);">No hay fotos propias válidas cargadas aún. Puedes subir un archivo local abajo.</div>`}
                <input id="evcfg-cover-file" type="file" accept="image/*" style="font-size:0.69rem;" />
                <div id="evcfg-cover-status" style="font-size:0.67rem;color:var(--md-text-secondary);">Se recomprime automáticamente a &le; 45 KB.</div>
              </div>
              <input id="evcfg-img" type="url" class="auth-key-input" placeholder="URL de imagen https://... (opcional)" style="display:none;" />
              <div id="evcfg-cover-preview" class="jp-contest-cover-preview" style="display:none;"></div>
            </div>

            ${canAdminBillboard ? '<input id="evcfg-url" type="url" class="auth-key-input" placeholder="Enlace destino externo (opcional, https://...)" style="display:none;" />' : ''}
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:0.71rem;">
              ${canAdminBillboard ? `
                <label for="evcfg-freq" style="color:var(--md-text-secondary);white-space:nowrap;">Rotación (s):</label>
                <input id="evcfg-freq" type="number" min="3" max="60" value="${settings.freqSec}" class="auth-key-input" style="width:62px;" />
                <label for="evcfg-maxv" style="color:var(--md-text-secondary);white-space:nowrap;">Vallas máx.:</label>
                <select id="evcfg-maxv" class="auth-key-input" style="width:62px;">
                  <option value="1" ${settings.maxVisible === 1 ? 'selected' : ''}>1</option>
                  <option value="2" ${settings.maxVisible === 2 ? 'selected' : ''}>2</option>
                </select>
              ` : ''}
              <button type="button" class="sub-fn-btn primary-md" id="evcfg-save-btn" style="flex:1;justify-content:center;">${canAdminBillboard ? '+ Guardar' : '+ Publicar convocatoria'}</button>
            </div>
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title" style="display:flex;justify-content:space-between;align-items:center;">
            <span>Mis convocatorias y vallas (${displayList.length})</span>
            ${canAdminBillboard && displayList.length > 0 ? `<button type="button" class="vault-mini-btn secondary" id="evcfg-copy-report">Copiar reporte</button>` : ''}
          </div>
          ${displayList.length === 0 ? `
            <div style="font-size:0.72rem;color:var(--md-text-secondary);">
              ${canAdminBillboard
                ? `Aún no hay campañas creadas. La valla rota cada ${settings.freqSec} s con proporción 2 patrocinados · 1 concurso/misión · 1 colección/novedad/difusión.`
                : 'Aún no has creado convocatorias. Puedes publicar con premio no monetario ($0) o con premio en dinero retenido en escrow PP.'}
            </div>
          ` : `
            <div style="display:flex;flex-direction:column;gap:5px;max-height:190px;overflow-y:auto;font-size:0.71rem;">
              ${displayList.map((c, idx) => {
                const cid = c.id || c.title;
                const isPaidItem = BILLBOARD_PAID_KINDS.has(String(c.kind || ''));
                const m = metrics[cid] || { impressions: 0, clicks: 0 };
                const ctr = m.impressions > 0 ? ((m.clicks / m.impressions) * 100).toFixed(1) : '0.0';
                const expMs = c.expiresAt ? Date.parse(String(c.expiresAt)) : 0;
                const isExpired = Boolean(expMs && expMs <= Date.now());
                const rawSt = String(c.status || 'active').toLowerCase();
                const statusTxt = isExpired
                  ? 'Vencida'
                  : (rawSt === 'closed' ? 'Cerrada' : (rawSt === 'paused' || c.paused ? 'Pausada' : (rawSt === 'pending_review' ? 'En revisión' : 'Activa')));
                const expLabel = expMs ? ` · vence ${new Date(expMs).toLocaleDateString('es')}` : '';
                const globalBadge = c.isGlobalUfi ? ' · Global UFI' : '';
                return `
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;background:var(--md-surface);padding:6px 8px;border-radius:8px;border:1px solid var(--md-outline);">
                    <div style="min-width:0;flex:1;">
                      <strong>[${this.escAttr(isPaidItem ? 'PATROCINADO' : c.kind)}] ${this.escAttr(c.title)}</strong>
                      <div style="color:var(--md-text-secondary);">${statusTxt}${globalBadge}${isPaidItem ? expLabel : ` · ${this.escAttr(formatContestPrizeSummary(c))}`}</div>
                      ${canAdminBillboard ? `<div style="color:var(--md-primary);font-size:0.65rem;">Imp: ${m.impressions} · Clics: ${m.clicks} · CTR: ${ctr}%</div>` : ''}
                    </div>
                    <div style="display:flex;gap:4px;flex-shrink:0;">
                      ${isPaidItem ? `
                        <button type="button" class="vault-mini-btn secondary" data-evcfg-toggle="${idx}" style="font-size:0.64rem;padding:4px 6px;">${rawSt === 'paused' || c.paused ? 'Reanudar' : 'Pausar'}</button>
                        <button type="button" class="vault-mini-btn secondary" data-evcfg-preview="${idx}" style="font-size:0.64rem;padding:4px 6px;">Vista</button>
                      ` : `
                        <button type="button" class="vault-mini-btn secondary" data-evcfg-rules="${idx}" style="font-size:0.64rem;padding:4px 6px;">Bases / Cerrar</button>
                        <button type="button" class="vault-mini-btn secondary" data-evcfg-share="${idx}" title="Compartir convocatoria">${this.ic('share', { size: 13 })}</button>
                      `}
                      <button type="button" class="vault-mini-btn secondary" data-evcfg-del="${idx}" title="${isPaidItem ? 'Retirar' : 'Eliminar'}">${this.ic('close', { size: 13 })}</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <div style="display:flex;gap:6px;justify-content:flex-end;">
          <button type="button" class="sub-fn-btn" id="evcfg-close-btn" style="width:auto;padding:8px 14px;">Cerrar</button>
        </div>
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    const adCard = stack.querySelector('.jp-detail-card');
    adCard?.addEventListener('click', (e) => e.stopPropagation());
    this.attachCardSwipeNavigation(adCard);

    document.getElementById('evcfg-title')?.addEventListener('input', () => this.applyVisualGuideCue());

    const evKindEl = document.getElementById('evcfg-kind');
    const evAccessEl = document.getElementById('evcfg-access');
    const evPrizeWrapEl = document.getElementById('evcfg-prize-wrap');
    const evBillboardMetaWrapEl = document.getElementById('evcfg-billboard-meta-wrap');
    const evUrlEl = document.getElementById('evcfg-url');
    const evPrizeTypeEl = document.getElementById('evcfg-prize-type');
    const evPrizeUsdEl = document.getElementById('evcfg-prize-usd');
    const evPrizeHintEl = document.getElementById('evcfg-prize-hint');

    const syncEvcfgKindUi = () => {
      const isPaidKind = BILLBOARD_PAID_KINDS.has(String(evKindEl?.value || ''));
      if (evPrizeWrapEl) evPrizeWrapEl.style.display = isPaidKind ? 'none' : 'flex';
      if (evAccessEl) evAccessEl.style.display = isPaidKind ? 'none' : 'block';
      if (evBillboardMetaWrapEl) evBillboardMetaWrapEl.style.display = isPaidKind ? 'flex' : 'none';
      if (evUrlEl) evUrlEl.style.display = isPaidKind ? 'block' : 'none';
    };
    evKindEl?.addEventListener('change', syncEvcfgKindUi);
    syncEvcfgKindUi();

    evPrizeTypeEl?.addEventListener('change', () => {
      const isMoney = evPrizeTypeEl.value === 'money';
      if (evPrizeUsdEl) evPrizeUsdEl.style.display = isMoney ? 'block' : 'none';
      if (evPrizeHintEl) {
        evPrizeHintEl.textContent = isMoney
          ? 'Retiene el monto en escrow desde tu saldo PP (sin cambiar tu perfil PE) hasta que cierres y liberes al ganador.'
          : 'Se publica de inmediato sin retener saldo. Ideal para menciones, exposiciones o premios físicos.';
      }
    });

    const coverModeEl = document.getElementById('evcfg-cover-mode');
    const coverOwnWrap = document.getElementById('evcfg-cover-own-wrap');
    const coverImgInput = document.getElementById('evcfg-img');
    const coverStatusEl = document.getElementById('evcfg-cover-status');
    const coverPreviewEl = document.getElementById('evcfg-cover-preview');
    const renderPreview = (url) => {
      if (!coverPreviewEl) return;
      if (url) {
        coverPreviewEl.style.display = 'block';
        coverPreviewEl.innerHTML = `<img src="${this.escAttr(url)}" alt="Vista previa portada" />`;
      } else {
        coverPreviewEl.style.display = 'none';
        coverPreviewEl.innerHTML = '';
      }
    };

    coverModeEl?.addEventListener('change', () => {
      const mode = coverModeEl.value;
      if (coverOwnWrap) coverOwnWrap.style.display = mode === 'own_uf' ? 'flex' : 'none';
      if (coverImgInput) coverImgInput.style.display = mode === 'url' ? 'block' : 'none';
      if (mode === 'auto') {
        selectedCoverDataUrl = '';
        selectedCoverSourceIdu = null;
        renderPreview('');
      } else if (mode === 'own_uf') {
        renderPreview(selectedCoverDataUrl);
      } else {
        renderPreview(String(coverImgInput?.value || '').trim());
      }
    });

    document.getElementById('evcfg-cover-uf')?.addEventListener('change', async (ev) => {
      const id = ev.target.value;
      if (!id) {
        selectedCoverDataUrl = '';
        selectedCoverSourceIdu = null;
        if (coverStatusEl) coverStatusEl.textContent = 'Se recomprime automáticamente a <= 45 KB.';
        renderPreview('');
        return;
      }
      const item = ownSafeItems.find((it) => it.id === id);
      if (!item?.thumbnailUrl) return;
      if (coverStatusEl) coverStatusEl.textContent = 'Optimizando imagen gancho...';
      const comp = await this.compressImageToCoverDataUrl(item.thumbnailUrl, CONTEST_COVER_MAX_BYTES);
      if (!comp.ok) {
        if (coverStatusEl) coverStatusEl.textContent = comp.error;
        this.onShowToast?.(comp.error);
        return;
      }
      selectedCoverDataUrl = comp.dataUrl;
      selectedCoverSourceIdu = item.id;
      if (coverStatusEl) coverStatusEl.textContent = `Lista: ${(comp.bytes / 1024).toFixed(1)} KB / 45 KB`;
      renderPreview(selectedCoverDataUrl);
    });

    document.getElementById('evcfg-cover-file')?.addEventListener('change', async (ev) => {
      const file = ev.target.files?.[0];
      if (!file) return;
      if (coverStatusEl) coverStatusEl.textContent = 'Comprimiendo archivo local...';
      const comp = await this.compressImageToCoverDataUrl(file, CONTEST_COVER_MAX_BYTES);
      if (!comp.ok) {
        if (coverStatusEl) coverStatusEl.textContent = comp.error;
        this.onShowToast?.(comp.error);
        return;
      }
      selectedCoverDataUrl = comp.dataUrl;
      selectedCoverSourceIdu = null;
      if (coverStatusEl) coverStatusEl.textContent = `Lista: ${(comp.bytes / 1024).toFixed(1)} KB / 45 KB`;
      renderPreview(selectedCoverDataUrl);
    });

    coverImgInput?.addEventListener('input', () => {
      const v = String(coverImgInput.value || '').trim();
      const check = sanitizeContestCoverImage(v);
      renderPreview(check.ok && check.kind === 'https_url' ? check.url : '');
    });

    document.getElementById('evcfg-save-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const kind = document.getElementById('evcfg-kind')?.value || 'Concurso';
      const isPaidKind = BILLBOARD_PAID_KINDS.has(String(kind));
      const title = String(document.getElementById('evcfg-title')?.value || '').trim();
      const access = document.getElementById('evcfg-access')?.value || 'Abierta';
      const region = String(document.getElementById('evcfg-region')?.value || '').trim() || 'Global';
      const reward = String(document.getElementById('evcfg-reward')?.value || '').trim();
      const prizeType = isPaidKind ? 'non_money' : (evPrizeTypeEl?.value === 'money' ? 'money' : 'non_money');
      const prizeAmountUsd = prizeType === 'money' ? Math.max(0, Number(evPrizeUsdEl?.value) || 0) : 0;
      const keywords = String(document.getElementById('evcfg-keywords')?.value || '').trim();
      const rules = String(document.getElementById('evcfg-rules')?.value || '').trim();
      const rawLinkUrl = String(document.getElementById('evcfg-url')?.value || '').trim();
      const durationDays = Math.max(1, Math.min(90, Number(document.getElementById('evcfg-duration-days')?.value) || 15));
      const coverMode = coverModeEl?.value || 'auto';

      let linkUrl = '';
      if (isPaidKind && rawLinkUrl) {
        const linkCheck = validateBillboardLinkUrl(rawLinkUrl, { allowEmpty: true });
        if (!linkCheck.ok) {
          this.onShowToast?.('El enlace externo de la valla debe usar https:// válido (sin hosts locales).');
          return;
        }
        linkUrl = linkCheck.url;
      }

      if (canAdminBillboard) {
        const nextFreq = Math.max(3, Math.min(60, Number(document.getElementById('evcfg-freq')?.value) || 5));
        const nextMaxV = Number(document.getElementById('evcfg-maxv')?.value) === 2 ? 2 : 1;
        saveBillboardSettings({ freqSec: nextFreq, maxVisible: nextMaxV });
        if (!title) {
          this.onBillboardConfigChange?.();
          this.onShowToast?.(`Valla actualizada: cada ${nextFreq} s · máx. ${nextMaxV} visible(s)`);
          return;
        }
      } else if (!title) {
        this.onShowToast?.('Escribe un título para la convocatoria');
        return;
      }

      if (prizeType === 'money' && prizeAmountUsd <= 0) {
        this.onShowToast?.('Ingresa un monto USD válido mayor a 0 para el premio en dinero');
        return;
      }

      let coverImageUrl = '';
      let coverSourceIdu = null;
      if (coverMode === 'own_uf') {
        if (selectedCoverDataUrl) {
          const chk = sanitizeContestCoverImage(selectedCoverDataUrl);
          if (!chk.ok) {
            this.onShowToast?.('La imagen seleccionada supera 45 KB o no es válida.');
            return;
          }
          coverImageUrl = chk.url;
          coverSourceIdu = selectedCoverSourceIdu;
        }
      } else if (coverMode === 'url') {
        const rawUrl = String(coverImgInput?.value || '').trim();
        if (rawUrl) {
          const chk = sanitizeContestCoverImage(rawUrl);
          if (!chk.ok) {
            this.onShowToast?.('Usa una URL https:// válida para la imagen o deja el respaldo automático.');
            return;
          }
          coverImageUrl = chk.url;
        }
      }

      const id = `cmp_${Date.now().toString(36)}`;
      const policyParams = getActivePolicy().params;
      const escrowReq = evaluateEscrowRequirement(
        { kind: 'contest', prizeType, prizeAmountUsd },
        policyParams
      );
      let escrowId = null;
      if (escrowReq.required) {
        const lockRes = await paymentService.lockEscrow({
          referenceId: id,
          referenceKind: 'contest',
          title,
          prizeType,
          amountUsd: escrowReq.amountUsd,
          prizeEscrowMoneyOnly: policyParams.prizeEscrowMoneyOnly !== false
        });
        if (!lockRes?.success) {
          if (lockRes?.error === 'insufficient_pp_balance') {
            this.onShowToast?.(`Saldo PP insuficiente para bloquear $${escrowReq.amountUsd.toFixed(2)} USD. Recarga en Saldo y Pagos (sin cambiar tu perfil PE).`);
            this.commercialTab = 'topup';
            this.open('commercial');
          } else {
            this.onShowToast?.(lockRes?.error || 'No se pudo bloquear el escrow del premio monetario');
          }
          return;
        }
        escrowId = lockRes.escrow?.id || null;
      }

      const nowIso = new Date().toISOString();
      const newEntry = {
        id,
        kind,
        title,
        sponsorName: verified.displayName || `Comunidad ${this.userProfile}`,
        nodeId: this.state.localNodeId || '',
        access,
        region,
        reward,
        prizeType,
        prizeAmountUsd: escrowReq.required ? escrowReq.amountUsd : 0,
        escrowId,
        escrowStatus: escrowId ? 'held' : null,
        status: 'active',
        paused: false,
        durationDays: isPaidKind ? durationDays : undefined,
        expiresAt: isPaidKind ? computeBillboardExpiresAtIso(durationDays) : undefined,
        keywords,
        rules,
        imageUrl: coverImageUrl,
        coverImageUrl,
        coverSourceIdu,
        linkUrl,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      configs.unshift(newEntry);
      try { localStorage.setItem(EVENTS_CONFIG_KEY, JSON.stringify(configs)); } catch {}
      this.onBillboardConfigChange?.(newEntry);
      if (escrowId) {
        this.onShowToast?.(`Convocatoria publicada con escrow $${escrowReq.amountUsd.toFixed(2)} USD`);
      } else {
        this.onShowToast?.(canAdminBillboard ? `[${kind}] "${title}" publicado` : `Convocatoria "${title}" publicada`);
      }
      this.render();
    });

    document.getElementById('evcfg-copy-report')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const report = formatMetricsReport(displayList);
      try {
        await navigator.clipboard?.writeText(report);
        this.onShowToast?.('Reporte anónimo copiado al portapapeles');
      } catch {
        this.onShowToast?.('Reporte generado (sin acceso al portapapeles)');
      }
    });

    stack.querySelectorAll('[data-evcfg-toggle]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.evcfgToggle);
        if (!Number.isInteger(idx) || idx < 0 || idx >= displayList.length) return;
        const target = displayList[idx];
        const isPaused = String(target.status || '').toLowerCase() === 'paused' || target.paused === true;
        const nextStatus = isPaused ? 'active' : 'paused';
        await this.onBillboardConfigChange?.(null, { type: 'billboard_status', id: target.id, status: nextStatus });
        this.onShowToast?.(nextStatus === 'active' ? 'Valla reanudada' : 'Valla pausada');
        this.render();
      });
    });

    stack.querySelectorAll('[data-evcfg-preview]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.evcfgPreview);
        if (!Number.isInteger(idx) || idx < 0 || idx >= displayList.length) return;
        this.openBillboardPreview(displayList[idx]);
      });
    });

    stack.querySelectorAll('[data-evcfg-rules]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.evcfgRules);
        if (Number.isInteger(idx) && idx >= 0 && idx < displayList.length) {
          this.openContestRules(normalizeContestSlideForModal({ ...displayList[idx], isCustom: true }));
        }
      });
    });

    stack.querySelectorAll('[data-evcfg-share]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.evcfgShare);
        if (Number.isInteger(idx) && idx >= 0 && idx < displayList.length) {
          this.onShareContest?.(normalizeContestSlideForModal(displayList[idx]));
        }
      });
    });

    stack.querySelectorAll('[data-evcfg-del]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.evcfgDel);
        if (!Number.isInteger(idx) || idx < 0 || idx >= displayList.length) return;
        const target = displayList[idx];
        const isPaidItem = BILLBOARD_PAID_KINDS.has(String(target?.kind || ''));
        if (isPaidItem) {
          await this.onBillboardConfigChange?.(null, { type: 'billboard_status', id: target.id, status: 'retired' });
          this.onShowToast?.('Valla retirada del mosaico global');
          this.render();
          return;
        }
        if (target?.prizeType === 'money' && target?.escrowId && target?.escrowStatus === 'held' && target?.status !== 'closed') {
          this.onShowToast?.('Esta convocatoria tiene escrow retenido. Ciérrala o reembolsa el escrow desde "Bases / Cerrar".');
          return;
        }
        const nextLocal = configs.filter((it) => it?.id !== target.id);
        try { localStorage.setItem(EVENTS_CONFIG_KEY, JSON.stringify(nextLocal)); } catch {}
        this.onBillboardConfigChange?.();
        this.render();
      });
    });

    document.getElementById('evcfg-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  renderBillboardPreviewOverlay() {
    const slide = this.activeBillboardSlide || {};
    const trust = evaluateDestinationTrust(slide.linkUrl || '', slide.id || slide.title || 'valla');
    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="jp-detail-card">
        <div class="auth-badge" style="background:#FEF3C7;color:#78350F;border:1px solid #F59E0B;">PATROCINADO · Verificación previa de destino</div>
        <div class="auth-title" style="font-size:0.96rem;">${this.escAttr(slide.title || 'Enlace Patrocinado')}</div>
        <div style="font-size:0.75rem;color:var(--md-text-secondary);margin-bottom:8px;">${this.escAttr(slide.subtitle || 'Enlace externo sugerido por afinidad contextual del mosaico.')}</div>

        ${slide.imageUrl ? `
          <div style="border-radius:10px;overflow:hidden;border:1px solid var(--md-outline);margin-bottom:8px;max-height:160px;">
            <img src="${this.escAttr(slide.imageUrl)}" alt="${this.escAttr(slide.title || 'Valla')}" style="width:100%;height:150px;object-fit:cover;display:block;" />
          </div>
        ` : ''}

        <div class="jp-section">
          <div class="jp-section-title">Confiabilidad y privacidad del destino</div>
          <div style="display:flex;flex-direction:column;gap:5px;font-size:0.73rem;">
            <div><strong>Dominio destino:</strong> ${this.escAttr(trust.host || 'No verificado')}</div>
            <div style="color:${trust.isHttps ? '#0D652D' : '#A50E0E'};">
              ${trust.isHttps ? `${this.ic('check', { size: 13 })} Conexión cifrada HTTPS verificada` : `${this.ic('alert', { size: 13 })} Conexión sin cifrado HTTPS`}
            </div>
            <div style="color:#0D652D;">${this.ic('check', { size: 13 })} Sin rastreo personal ni cookies de JoubiPick (afinidad solo por etiquetas visibles)</div>
            <div style="color:var(--md-text-secondary);">Se abrirá en una pestaña externa; puedes regresar aquí en cualquier momento sin perder tu posición en el mosaico.</div>
            ${trust.warnings.length > 0 ? `<div style="background:#FEF3C7;color:#78350F;border-radius:8px;padding:5px 8px;">${this.ic('alert', { size: 13 })} ${this.escAttr(trust.warnings.join(' · '))}</div>` : ''}
          </div>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="sub-fn-btn" id="bb-prev-back" style="flex:1;justify-content:center;">← Volver al mosaico</button>
          ${trust.valid ? `<button type="button" class="sub-fn-btn primary-md" id="bb-prev-visit" style="flex:1;justify-content:center;">Visitar sitio ↗</button>` : ''}
        </div>
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    stack.querySelector('.jp-detail-card')?.addEventListener('click', (e) => e.stopPropagation());

    document.getElementById('bb-prev-back')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
    document.getElementById('bb-prev-visit')?.addEventListener('click', (e) => {
      e.stopPropagation();
      recordBillboardClick(slide.id || slide.title || 'valla');
      window.open(trust.safeUrl, '_blank', 'noopener,noreferrer');
      this.close();
    });
  }

  renderContestRulesOverlay() {
    const slide = this.activeBillboardSlide || {};
    const ranking = buildContestComparativeRanking(slide, this.state.allItems || [], 10);
    const kwsText = Array.isArray(slide.keywords)
      ? slide.keywords.join(', ')
      : String(slide.keywords || '');
    const cover = resolveContestCover(slide, this.state.allItems || []);
    const isClosed = String(slide.status || '').toLowerCase() === 'closed';
    const isExample = Boolean(slide.isExample || slide.isGuideExample);
    const isOrg = isContestOrganizer(slide, this.state.localNodeId || '');
    const hasActiveEscrow =
      String(slide.prizeType || '').toLowerCase() === 'money' &&
      Boolean(slide.escrowId) &&
      slide.escrowStatus !== 'released' &&
      slide.escrowStatus !== 'refunded';
    const nominatableOwnItems = (this.state.allItems || []).filter(
      (it) => it?.isUserUpload && isSafeCoverCandidateItem(it) && it?.sourceMetadata?.eventId !== slide.id
    );
    let selectedWinnerIdu = '';

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="jp-detail-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <div class="auth-badge" style="margin-bottom:0;display:inline-flex;align-items:center;gap:6px;">
            ${this.renderFlatIcon('target', 4)}<span>${this.escAttr(String(slide.kind || 'CONCURSO').toUpperCase())} · ${isClosed ? 'CERRADA' : 'ACTIVA'}</span>
          </div>
          <span style="font-size:0.67rem;font-weight:700;color:var(--md-primary);">${this.escAttr(formatContestPrizeSummary(slide))}</span>
        </div>

        <div class="jp-contest-cover" style="height:124px;">
          ${cover.url ? `
            <img src="${this.escAttr(cover.url)}" alt="${this.escAttr(slide.title || 'Convocatoria')}" style="height:124px;" />
            ${cover.source === 'auto_mosaic' ? `<span class="jp-contest-cover-tag">Ejemplo del mosaico</span>` : ''}
          ` : `
            <div class="jp-contest-cover-fallback" style="background:${cover.accent};height:124px;">
              ${this.ic('target', { size: 22 })}
              <div style="font-size:0.78rem;font-weight:800;">${this.escAttr(slide.title || 'Convocatoria UFI')}</div>
            </div>
          `}
        </div>

        <div class="auth-title" style="font-size:0.96rem;">${this.escAttr(slide.title || 'Concurso / Misión UFI')}</div>
        <div style="font-size:0.72rem;color:var(--md-text-secondary);">
          Organiza: <strong>${this.escAttr(slide.sponsorName || 'Comunidad JoubiPick')}</strong> · Región: <strong>${this.escAttr(slide.region || 'Global')}</strong> · Acceso: <strong>${this.escAttr(slide.access || 'Abierta')}</strong>
        </div>

        ${isClosed ? `
          <div class="jp-contest-closed-banner">
            ${slide.winnerNodeId
              ? `Ganador declarado: ${this.escAttr(slide.winnerNodeId)}${slide.escrowStatus === 'released' ? ' · Escrow liberado' : ''}`
              : (slide.escrowStatus === 'refunded' ? 'Convocatoria cancelada · Escrow reembolsado al saldo PP' : 'Convocatoria cerrada')}
          </div>
        ` : ''}

        <div class="jp-section">
          <div class="jp-section-title">1. Bases y premio</div>
          <div style="display:flex;flex-direction:column;gap:4px;font-size:0.72rem;line-height:1.42;">
            ${slide.rules ? `<div><strong>Bases:</strong> ${this.escAttr(slide.rules)}</div>` : ''}
            <div><strong>Premio:</strong> ${this.escAttr(formatContestPrizeSummary(slide))}</div>
            <div>• Solo fotos originales sin duplicados.</div>
            <div>• Conservas tus archivos HD y tus derechos de autor.</div>
            <div>• El organizador elige al ganador según las bases publicadas.</div>
          </div>
          <details class="jp-tech-details" style="margin-top:6px;">
            <summary>Ver criterios técnicos y privacidad</summary>
            <div class="jp-tech-details-body">
              <div>• <strong>Autenticidad:</strong> huella criptográfica única (<code>IDU-SHA</code>) sin duplicados ni copias externas.</div>
              <div>• <strong>Privacidad:</strong> el original HD permanece en tu dispositivo (<code>geoExact: null</code>).</div>
              <div>• <strong>Orden del ranking:</strong> participantes directos primero, luego afinidad por etiquetas y singularidad <code>Ω</code>.</div>
            </div>
          </details>
        </div>

        ${!isClosed && !isExample ? `
          <div class="jp-section">
            <div class="jp-section-title">2. Participar en esta convocatoria</div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <button type="button" class="sub-fn-btn primary-md" id="contest-join-upload" style="justify-content:center;">
                <span class="jp-btn-ic">${this.ic('camera', { size: 13 })}<span>Subir o tomar foto para participar</span></span>
              </button>
              ${nominatableOwnItems.length > 0 ? `
                <div style="display:flex;gap:6px;align-items:center;">
                  <select id="contest-nominate-select" class="auth-key-input" style="flex:1;font-size:0.72rem;">
                    <option value="">O postular una foto propia ya subida...</option>
                    ${nominatableOwnItems.slice(0, 40).map((it) => `<option value="${this.escAttr(it.id)}">${this.escAttr(formatDisplayTitle(it, { maxLen: 34 }))}</option>`).join('')}
                  </select>
                  <button type="button" class="vault-mini-btn primary" id="contest-nominate-btn" style="flex-shrink:0;">Postular</button>
                </div>
              ` : `<div style="font-size:0.68rem;color:var(--md-text-secondary);">Sube una foto nueva con el botón superior para vincularla automáticamente a esta convocatoria.</div>`}
            </div>
          </div>
        ` : ''}

        <div class="jp-section">
          <div class="jp-section-title">${isClosed || isExample ? '2.' : '3.'} Ranking de participantes (${ranking.length})</div>
          ${ranking.length === 0 ? `
            <div style="font-size:0.72rem;color:var(--md-text-secondary);">Aún no hay fotos participantes ni coincidentes con las etiquetas de esta convocatoria.</div>
          ` : `
            <div style="display:flex;flex-direction:column;gap:5px;max-height:190px;overflow-y:auto;font-size:0.69rem;">
              ${ranking.map((r, i) => `
                <div class="jp-contest-rank-row">
                  ${r.thumbnailUrl ? `<img class="jp-contest-rank-thumb" src="${this.escAttr(r.thumbnailUrl)}" alt="" />` : `<div class="jp-contest-rank-thumb"></div>`}
                  <div style="min-width:0;flex:1;">
                    <div><strong>#${i + 1} ${this.escAttr(formatDisplayTitle({ title: r.title }, { maxLen: 30 }))}</strong></div>
                    <div style="color:${r.directParticipant ? '#0D652D' : 'var(--md-text-secondary)'};font-weight:${r.directParticipant ? '700' : '500'};">
                      ${r.directParticipant ? 'Participante directo' : 'Afinidad temática'}${r.ownerNodeId ? ` · ${this.escAttr(formatShortNodeId(r.ownerNodeId))}` : ''}
                    </div>
                    <div style="color:var(--md-text-secondary);">Ω ${r.omega.toFixed(3)} · Téc ${r.tecnica.toFixed(2)} · Art ${r.artistica.toFixed(2)}</div>
                  </div>
                  ${isOrg && !isClosed && !isExample ? `
                    <button type="button" class="vault-mini-btn secondary" data-pick-winner-idx="${i}" style="font-size:0.64rem;flex-shrink:0;">Elegir</button>
                  ` : `<strong style="color:var(--md-primary);white-space:nowrap;">Ω ${r.omega.toFixed(2)}</strong>`}
                </div>
              `).join('')}
            </div>
          `}
        </div>

        ${isOrg && !isClosed && !isExample ? `
          <div class="jp-section">
            <div class="jp-section-title">${hasActiveEscrow ? '4. Cierre y liberación de escrow' : '4. Cierre de convocatoria'}</div>
            <div style="display:flex;flex-direction:column;gap:6px;">
              <input id="contest-winner-node" type="text" class="auth-key-input" placeholder="NodeID del ganador (NODE-xxxxxxxxxxxxxx)" />
              <div id="contest-winner-idu-note" style="font-size:0.67rem;color:var(--md-text-secondary);">Pulsa "Elegir" en una fila del ranking o ingresa el NodeID del ganador.</div>
              ${hasActiveEscrow ? `
                <button type="button" class="sub-fn-btn primary-md" id="contest-close-release-btn" style="justify-content:center;">
                  Cerrar y liberar $${Number(slide.prizeAmountUsd || 0).toFixed(2)} al ganador
                </button>
                <button type="button" class="sub-fn-btn" id="contest-close-refund-btn" style="justify-content:center;">
                  Cancelar y reembolsar escrow
                </button>
              ` : `
                <button type="button" class="sub-fn-btn primary-md" id="contest-close-nonmoney-btn" style="justify-content:center;">
                  Cerrar y declarar ganador
                </button>
              `}
            </div>
          </div>
        ` : ''}

        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${kwsText ? `<button type="button" class="sub-fn-btn tonal-md" id="contest-filter-btn" style="flex:1;justify-content:center;">Ver catálogo</button>` : ''}
          <button type="button" class="sub-fn-btn tonal-md" id="contest-share-btn" style="width:auto;padding:8px 12px;"><span class="jp-btn-ic">${this.ic('share', { size: 13 })}<span>Compartir</span></span></button>
          <button type="button" class="sub-fn-btn" id="contest-close-btn" style="width:auto;padding:8px 12px;">Cerrar</button>
        </div>
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    stack.querySelector('.jp-detail-card')?.addEventListener('click', (e) => e.stopPropagation());

    const persistClosedContestLocally = (patch) => {
      const updated = { ...slide, ...patch };
      try {
        const list = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
        if (Array.isArray(list)) {
          const next = list.map((it) => (it?.id === slide.id ? { ...it, ...patch } : it));
          localStorage.setItem(EVENTS_CONFIG_KEY, JSON.stringify(next));
        }
      } catch {}
      this.activeBillboardSlide = updated;
      this.onContestClosed?.(updated);
      this.render();
    };

    document.getElementById('contest-join-upload')?.addEventListener('click', (e) => {
      e.stopPropagation();
      recordBillboardClick(slide.id || slide.title || 'concurso');
      this.close();
      if (this.onParticipateContest) {
        this.onParticipateContest(slide, { mode: 'upload' });
      } else {
        this.onUploadClick?.();
      }
    });

    document.getElementById('contest-nominate-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const itemId = String(document.getElementById('contest-nominate-select')?.value || '').trim();
      if (!itemId) {
        this.onShowToast?.('Selecciona una foto propia para postular');
        return;
      }
      if (!this.onNominateOwnUfToContest) {
        this.onShowToast?.('Acción de postulación no disponible');
        return;
      }
      const res = await this.onNominateOwnUfToContest(slide, itemId);
      if (res?.ok) {
        this.render();
      }
    });

    const winnerInput = document.getElementById('contest-winner-node');
    const winnerNote = document.getElementById('contest-winner-idu-note');
    stack.querySelectorAll('[data-pick-winner-idx]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const r = ranking[Number(btn.dataset.pickWinnerIdx)];
        if (!r) return;
        selectedWinnerIdu = r.id || '';
        const candidateNode = r.ownerNodeId || (r.isUserUpload ? (this.state.localNodeId || '') : '');
        if (winnerInput && candidateNode) winnerInput.value = candidateNode;
        if (winnerNote) {
          winnerNote.textContent = candidateNode
            ? `Seleccionada: ${r.title} (${selectedWinnerIdu})`
            : `Foto seleccionada: ${r.title} (${selectedWinnerIdu}). Ingresa manualmente su NodeID.`;
        }
      });
    });

    document.getElementById('contest-close-release-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const recipientNodeId = String(winnerInput?.value || '').trim();
      const check = evaluateContestCloseAction({
        contest: slide,
        actorNodeId: this.state.localNodeId || '',
        winnerNodeId: recipientNodeId,
        winnerIdu: selectedWinnerIdu,
        mode: 'award'
      });
      if (!check.ok) {
        this.onShowToast?.(check.error === 'invalid_winner_node_id'
          ? 'Ingresa un NodeID válido del ganador (NODE-xxxxxxxxxxxxxx)'
          : 'No se pudo validar el cierre de la convocatoria');
        return;
      }
      const rel = await paymentService.releaseEscrow({ escrowId: check.escrowId, recipientNodeId: check.winnerNodeId });
      if (!rel?.success) {
        this.onShowToast?.(rel?.error || 'No se pudo liberar el escrow al ganador');
        return;
      }
      persistClosedContestLocally({
        status: 'closed',
        escrowStatus: 'released',
        winnerNodeId: check.winnerNodeId,
        winnerIdu: check.winnerIdu || null,
        closedAt: new Date().toISOString()
      });
      this.onShowToast?.(`Convocatoria cerrada y escrow liberado a ${formatShortNodeId(check.winnerNodeId)}`);
    });

    document.getElementById('contest-close-refund-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const check = evaluateContestCloseAction({
        contest: slide,
        actorNodeId: this.state.localNodeId || '',
        mode: 'cancel_refund'
      });
      if (!check.ok || !check.escrowId) {
        this.onShowToast?.('No hay escrow activo para reembolsar');
        return;
      }
      const ref = await paymentService.refundEscrow({ escrowId: check.escrowId });
      if (!ref?.success) {
        this.onShowToast?.(ref?.error || 'No se pudo reembolsar el escrow');
        return;
      }
      persistClosedContestLocally({
        status: 'closed',
        escrowStatus: 'refunded',
        winnerNodeId: null,
        winnerIdu: null,
        closedAt: new Date().toISOString()
      });
      this.onShowToast?.('Convocatoria cancelada y escrow reembolsado a tu saldo PP');
    });

    document.getElementById('contest-close-nonmoney-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const winnerNodeId = String(winnerInput?.value || '').trim();
      const check = evaluateContestCloseAction({
        contest: slide,
        actorNodeId: this.state.localNodeId || '',
        winnerNodeId,
        winnerIdu: selectedWinnerIdu,
        mode: 'award'
      });
      if (!check.ok) {
        this.onShowToast?.('Elige un ganador del ranking o ingresa un NodeID antes de cerrar');
        return;
      }
      persistClosedContestLocally({
        status: 'closed',
        winnerNodeId: check.winnerNodeId || null,
        winnerIdu: check.winnerIdu || null,
        closedAt: new Date().toISOString()
      });
      this.onShowToast?.('Convocatoria cerrada con ganador declarado');
    });

    document.getElementById('contest-filter-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      recordBillboardClick(slide.id || slide.title || 'concurso');
      this.close();
      if (this.onFocusContestInMosaic) this.onFocusContestInMosaic(slide);
      else this.onSearchText?.(kwsText);
    });
    document.getElementById('contest-share-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      recordBillboardClick(slide.id || slide.title || 'concurso');
      this.onShareContest?.(slide);
    });
    document.getElementById('contest-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  renderProfileUpgradeOverlay() {
    const ctx = this.profileUpgradeContext || { targetProfile: 'PE', reason: '' };
    const verified = getProfileVerificationState();
    const target = ctx.targetProfile === 'PP' ? 'PP' : 'PE';
    const validUfCount = Number(this.state.validUserUfCount || 0);
    const refProgress = this.state.referralProgress || { activeCount: 0, invitees: [] };
    const activeReferralsCount = Number(refProgress.activeCount || 0);
    const invitees = Array.isArray(refProgress.invitees) ? refProgress.invitees : [];
    const bypassThresholds = Boolean(isOwnerSessionActive() || isProfileTestModeEnabled());
    const initElig = evaluateProfileUpgradeEligibility({
      targetProfile: target,
      validUfCount,
      activeReferralsCount,
      currentProfile: this.userProfile,
      bypassThresholds
    });
    const inviteeListHtml = invitees.length > 0
      ? `<div id="up-referrals-list" style="display:flex;flex-direction:column;gap:3px;margin:4px 0 6px 0;font-size:0.69rem;color:#3C4043;">${invitees.slice(0, 6).map((inv) => `
          <div style="display:flex;justify-content:space-between;align-items:center;padding:3px 6px;border-radius:6px;background:#F8F9FA;border:1px solid #DADCE0;">
            <span>${this.escAttr(inv.label)} (${this.escAttr(inv.nodeIdShort)})</span>
            <strong style="color:${inv.active ? '#137333' : '#5F6368'};">${inv.validUfCount}/${inv.requiredUfCount} UF${inv.active ? ' · Activo' : ''}</strong>
          </div>`).join('')}</div>`
      : '';
    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="jp-detail-card">
        <div class="auth-badge" style="background:#E8F0FE;color:#041E49;">${this.escAttr(t('upgrade.badge', { tier: target === 'PP' ? t('profile.PP') : t('profile.PE') }))}</div>
        <div class="auth-title" style="font-size:0.96rem;">${this.escAttr(target === 'PP' ? t('upgrade.titlePp') : t('upgrade.titlePe'))}</div>
        ${ctx.reason ? `<div style="font-size:0.74rem;color:var(--md-primary);margin-bottom:6px;"><strong>${this.escAttr(t('upgrade.reason'))}</strong> ${this.escAttr(ctx.reason)}</div>` : ''}

        <div class="jp-section" id="up-threshold-section">
          <div class="jp-section-title">${this.escAttr(t('upgrade.ufReqTitle'))}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.74rem;margin-bottom:4px;">
            <span id="up-threshold-label">${this.escAttr(t('upgrade.progressTo', { tier: initElig.targetProfile }))}</span>
            <strong id="up-threshold-count" style="color:${initElig.ufMet ? '#137333' : '#B3261E'};">${this.escAttr(t('upgrade.ufCount', { current: initElig.validUfCount, required: initElig.requiredUfCount }))}</strong>
          </div>
          <div style="height:8px;border-radius:999px;background:#DADCE0;overflow:hidden;margin-bottom:6px;">
            <div id="up-threshold-bar" style="height:100%;width:${initElig.progressPct}%;background:${initElig.ufMet ? '#137333' : '#0B57D0'};"></div>
          </div>
          <button type="button" class="sub-fn-btn primary-md" id="up-upload-more-btn" style="margin-top:8px;width:100%;justify-content:center;display:${initElig.ufMet ? 'none' : 'flex'};">${this.escAttr(t('upgrade.uploadMore', { missing: initElig.missingUfCount }))}</button>
          ${initElig.requiredReferralsCount === 0 ? `<div style="margin-top:6px;font-size:0.70rem;background:#E6F4EA;color:#0D652D;border-radius:8px;padding:6px 8px;">${this.escAttr(t('upgrade.pilotNote'))}</div>` : ''}
        </div>

        <div class="jp-section" id="up-referrals-section" style="display:${initElig.requiredReferralsCount > 0 ? 'block' : 'none'};">
          <div class="jp-section-title">${this.escAttr(t('upgrade.refsTitle'))}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.74rem;margin-bottom:4px;">
            <span id="up-referrals-label">${this.escAttr(t('upgrade.refsLabel', { minUf: initElig.referralMinValidUf }))}</span>
            <strong id="up-referrals-count" style="color:${initElig.referralsMet ? '#137333' : '#B3261E'};">${this.escAttr(t('upgrade.refsCount', { active: initElig.activeReferralsCount, required: initElig.requiredReferralsCount }))}</strong>
          </div>
          <div style="height:8px;border-radius:999px;background:#DADCE0;overflow:hidden;margin-bottom:6px;">
            <div id="up-referrals-bar" style="height:100%;width:${initElig.referralsProgressPct}%;background:${initElig.referralsMet ? '#137333' : '#0B57D0'};"></div>
          </div>
          <div style="font-size:0.71rem;color:#3C4043;line-height:1.4;margin-bottom:6px;">Invita en etapa pionera: cada fotografía original tiene mayor oportunidad de singularidad (Ω) y permanece siempre bajo la custodia de su autor.</div>
          ${inviteeListHtml}
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;">
            <button type="button" class="sub-fn-btn primary-md" id="up-invite-share-btn" style="flex:1;justify-content:center;gap:6px;">${this.ic('share', { size: 14 })}<span>Compartir invitación</span></button>
            <button type="button" class="sub-fn-btn" id="up-invite-copy-btn" style="flex:1;justify-content:center;gap:6px;">${this.ic('copy', { size: 14 })}<span>Copiar enlace</span></button>
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">Beneficios</div>
          <div style="display:flex;flex-direction:column;gap:4px;font-size:0.72rem;line-height:1.4;">
            <div>• <strong>Inicial (PI):</strong> sube fotos, usa la IA y explora el mapa.</div>
            <div>• <strong>Especial (PE):</strong> retira ganancias, exporta tu copia y crea concursos.</div>
            <div>• <strong>Profesional (PP):</strong> emite certificados, gestiona campañas y colecciones.</div>
          </div>
        </div>

        <details class="jp-tech-details">
          <summary>Ver requisitos y detalles técnicos</summary>
          <div class="jp-tech-details-body">
            <div>Solo suman UF propias comercializables con Ω &gt; 0 y OPOND ≤ 0.50; los documentos bloqueados no suman.</div>
            <div>Cada invitado cuenta al publicar desde su propio nodo al menos ${initElig.referralMinValidUf} UF válidas firmadas mediante tu enlace <code>#ref=</code> (sin autorreferidos; atribución first-touch inmutable).</div>
            <div>Retiros USDT/USDC (≥ 20 USDT) por redes BEP-20 / Polygon. Archivos HD siempre bajo tu custodia (<code>geoExact: null</code>).</div>
            <div>PP incluye certificados ECDSA P-256, Valla Comercial (<code>PATROCINADO</code>) y federación con el Nodo Índice Global UFI.</div>
          </div>
        </details>

        <div class="jp-section">
          <div class="jp-section-title">Tus datos</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            <select id="up-target-level" class="auth-key-input">
              <option value="PE" ${target === 'PE' ? 'selected' : ''}>PE · Especial verificado</option>
              <option value="PP" ${target === 'PP' ? 'selected' : ''}>PP · Profesional / Patrocinante</option>
            </select>
            <input id="up-display-name" type="text" class="auth-key-input" placeholder="Tu nombre público..." value="${this.escAttr(verified.displayName || '')}" />
            <input id="up-contact" type="text" class="auth-key-input" placeholder="Correo electrónico o billetera..." value="${this.escAttr(verified.contact || '')}" />
            <label style="display:flex;align-items:flex-start;gap:7px;font-size:0.71rem;cursor:pointer;">
              <input type="checkbox" id="up-terms-chk" checked />
              <span>Confirmo mis datos y acepto las condiciones de JoubiPick (mis fotos originales siempre son mías).</span>
            </label>
          </div>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="sub-fn-btn" id="up-cancel-btn" style="flex:1;justify-content:center;">Seguir como ${this.userProfile}</button>
          <button type="button" class="sub-fn-btn primary-md" id="up-confirm-btn" style="flex:1;justify-content:center;" ${initElig.allowed ? '' : 'disabled'}>Verificar y activar</button>
        </div>
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    stack.querySelector('.jp-detail-card')?.addEventListener('click', (e) => e.stopPropagation());

    const syncUpgradeThresholdUi = () => {
      const nextTarget = document.getElementById('up-target-level')?.value || 'PE';
      const elig = evaluateProfileUpgradeEligibility({
        targetProfile: nextTarget,
        validUfCount,
        activeReferralsCount,
        currentProfile: this.userProfile,
        bypassThresholds
      });
      const lbl = document.getElementById('up-threshold-label');
      const cnt = document.getElementById('up-threshold-count');
      const bar = document.getElementById('up-threshold-bar');
      const upMoreBtn = document.getElementById('up-upload-more-btn');
      const refSec = document.getElementById('up-referrals-section');
      const refLbl = document.getElementById('up-referrals-label');
      const refCnt = document.getElementById('up-referrals-count');
      const refBar = document.getElementById('up-referrals-bar');
      const confBtn = document.getElementById('up-confirm-btn');
      if (lbl) lbl.textContent = `Progreso hacia ${elig.targetProfile}`;
      if (cnt) {
        cnt.textContent = `${elig.validUfCount} / ${elig.requiredUfCount} UF válidas`;
        cnt.style.color = elig.ufMet ? '#137333' : '#B3261E';
      }
      if (bar) {
        bar.style.width = `${elig.progressPct}%`;
        bar.style.background = elig.ufMet ? '#137333' : '#0B57D0';
      }
      if (upMoreBtn) {
        upMoreBtn.style.display = elig.ufMet ? 'none' : 'flex';
        upMoreBtn.textContent = `Subir fotos (faltan ${elig.missingUfCount} UF)`;
      }
      if (refSec) refSec.style.display = elig.requiredReferralsCount > 0 ? 'block' : 'none';
      if (refLbl) refLbl.textContent = `Pioneros activos (≥ ${elig.referralMinValidUf} UF válidas c/u)`;
      if (refCnt) {
        refCnt.textContent = `${elig.activeReferralsCount} / ${elig.requiredReferralsCount} activos`;
        refCnt.style.color = elig.referralsMet ? '#137333' : '#B3261E';
      }
      if (refBar) {
        refBar.style.width = `${elig.referralsProgressPct}%`;
        refBar.style.background = elig.referralsMet ? '#137333' : '#0B57D0';
      }
      if (confBtn) confBtn.disabled = !elig.allowed;
      this.applyVisualGuideCue();
    };

    document.getElementById('up-target-level')?.addEventListener('change', syncUpgradeThresholdUi);
    document.getElementById('up-upload-more-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onUploadClick?.();
    });
    document.getElementById('up-invite-share-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.shareOrCopyReferralLink({ copyOnly: false });
    });
    document.getElementById('up-invite-copy-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.shareOrCopyReferralLink({ copyOnly: true });
    });
    document.getElementById('up-display-name')?.addEventListener('input', () => this.applyVisualGuideCue());
    document.getElementById('up-contact')?.addEventListener('input', () => this.applyVisualGuideCue());
    document.getElementById('up-terms-chk')?.addEventListener('change', () => this.applyVisualGuideCue());
    document.getElementById('up-cancel-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
    document.getElementById('up-confirm-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!document.getElementById('up-terms-chk')?.checked) {
        this.onShowToast?.('Acepta los términos comerciales soberanos para verificar tu perfil');
        return;
      }
      const nextLevel = document.getElementById('up-target-level')?.value || 'PE';
      const displayName = document.getElementById('up-display-name')?.value || '';
      const contact = document.getElementById('up-contact')?.value || '';
      const res = saveProfileVerification({
        targetProfile: nextLevel,
        displayName,
        contact,
        validUfCount,
        activeReferralsCount,
        currentProfile: this.userProfile,
        bypassThresholds
      });
      if (!res.ok) {
        this.onShowToast?.(res.error);
        return;
      }
      this.userProfile = nextLevel;
      this.syncBarStates();
      this.onProfileChange?.(nextLevel);
      this.onShowToast?.(`Perfil verificado y activado: ${PROFILE_LABELS[nextLevel]}`);
      this.close();
    });
  }

  downloadTextFile(filename, text) {
    try {
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      return true;
    } catch {
      return false;
    }
  }

  renderOwnerGovernanceOverlay() {
    const session = getGovernanceSession();
    const active = getActivePolicy();
    const ownerRegistered = Boolean(OWNER_PUBLIC_KEY_JWK);
    const isOwner = session?.role === GOVERNANCE_ROLES.OWNER;
    if (!isOwner) this.ownerGovDraft = null;
    if (isOwner && !this.ownerGovDraft) {
      this.ownerGovDraft = { delegates: (active.params.delegates || []).map((d) => ({ ...d })) };
    }
    const params = active.params;
    const policyLabel = active.source === 'signed'
      ? `Firmada v${active.version} · ${active.issuedAt ? new Date(active.issuedAt).toLocaleString('es') : ''}`
      : 'Parámetros por defecto (sin firma publicada)';

    const paramRows = POLICY_PARAM_SPECS.map((spec) => {
      const val = params[spec.key];
      if (spec.type === 'boolean') {
        return `
          <label style="display:flex;align-items:center;gap:7px;font-size:0.72rem;cursor:pointer;">
            <input type="checkbox" id="og-p-${spec.key}" ${val ? 'checked' : ''} ${isOwner ? '' : 'disabled'} />
            <span>${this.escAttr(spec.label)}</span>
          </label>`;
      }
      return `
        <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:0.72rem;">
          <span>${this.escAttr(spec.label)}</span>
          <span style="display:inline-flex;align-items:center;gap:4px;">
            <input type="number" id="og-p-${spec.key}" class="auth-key-input" style="width:78px;padding:5px 7px;" min="${spec.min}" max="${spec.max}" step="${spec.step}" value="${this.escAttr(String(val))}" ${isOwner ? '' : 'disabled'} />
            <span style="color:var(--md-text-secondary);min-width:44px;">${this.escAttr(spec.unit || '')}</span>
          </span>
        </label>`;
    }).join('');

    const delegates = isOwner ? (this.ownerGovDraft?.delegates || []) : (params.delegates || []);
    const delegatesHtml = delegates.length === 0
      ? `<div style="font-size:0.7rem;color:var(--md-text-secondary);">Sin delegados autorizados.</div>`
      : delegates.map((d, idx) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;background:var(--md-surface);border:1px solid var(--md-outline);border-radius:8px;padding:5px 7px;font-size:0.7rem;">
            <span><strong>${this.escAttr(d.role)}</strong> · ${this.escAttr(d.label)} · <code>${this.escAttr(d.keyId || '')}</code></span>
            ${isOwner ? `<button type="button" class="vault-mini-btn secondary" data-og-del-idx="${idx}" title="Quitar">${this.ic('close', { size: 12 })}</button>` : ''}
          </div>`).join('');

    const pubBlock = this.ownerGovLastPublic ? `
      <div class="jp-section" style="background:#FEF7E0;border-radius:10px;padding:8px 10px;">
        <div style="font-size:0.72rem;color:#5F4300;margin-bottom:5px;"><strong>Llave pública generada (${this.escAttr(this.ownerGovLastPublicKind === 'delegate' ? 'delegado' : 'propietario')}).</strong> El archivo PRIVADO ya se descargó: guárdalo en tu carpeta <code>/JoubiPick/</code> y en una memoria USB. Nunca lo compartas. Envía solo esta llave pública.</div>
        <textarea id="og-pub-text" readonly class="auth-key-input" style="width:100%;min-height:96px;font-size:0.64rem;font-family:monospace;">${this.escAttr(this.ownerGovLastPublic)}</textarea>
        <button type="button" class="sub-fn-btn tonal-md" id="og-copy-pub" style="justify-content:center;margin-top:5px;">Copiar llave pública</button>
      </div>` : '';

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="jp-detail-card">
        <div class="auth-badge" style="background:#E8F0FE;color:#041E49;">
          <span class="jp-btn-ic">${this.ic('shield', { size: 13 })}<span>Gobernanza JoubiPick · Propietario: ${this.escAttr(OWNER_EMAIL)}</span></span>
        </div>
        <div class="auth-title" style="font-size:0.96rem;">${session ? `Sesión activa: ${this.escAttr(session.role)}` : 'Acceso de propietario y delegados'}</div>
        <div style="font-size:0.7rem;color:var(--md-text-secondary);">Política activa: <strong>${this.escAttr(policyLabel)}</strong></div>

        ${!ownerRegistered ? `
          <div class="jp-section">
            <div class="jp-section-title">1. Registrar la llave del propietario</div>
            <div style="font-size:0.72rem;margin-bottom:6px;">La llave pública del propietario aún no está registrada en la app. Genérala una sola vez en tu dispositivo.</div>
            <button type="button" class="sub-fn-btn primary-md" id="og-gen-owner" style="justify-content:center;">Generar llave de propietario</button>
          </div>
        ` : ''}

        ${pubBlock}

        ${!session ? `
          <div class="jp-section">
            <div class="jp-section-title">${ownerRegistered ? '1' : '2'}. Entrar con mi llave</div>
            <div style="font-size:0.72rem;margin-bottom:6px;">Carga tu archivo de llave PRIVADA (.json). Se usa solo en esta sesión y no se guarda en el navegador.</div>
            <input type="file" id="og-key-file" accept=".json,application/json" style="font-size:0.7rem;" />
            <button type="button" class="sub-fn-btn primary-md" id="og-unlock" style="justify-content:center;margin-top:6px;">Cargar mi llave</button>
            <button type="button" class="sub-fn-btn" id="og-gen-delegate" style="justify-content:center;margin-top:6px;font-size:0.7rem;">Generar llave de delegado (Admin / Auditor)</button>
          </div>
        ` : ''}

        ${session ? `
          <div class="jp-section">
            <div class="jp-section-title">Parámetros de la plataforma ${isOwner ? '(editables · requieren firma)' : '(solo lectura)'}</div>
            <div style="display:flex;flex-direction:column;gap:6px;">${paramRows}</div>
          </div>

          <div class="jp-section">
            <div class="jp-section-title">Delegados autorizados</div>
            <div style="display:flex;flex-direction:column;gap:5px;">${delegatesHtml}</div>
            ${isOwner ? `
              <div style="display:flex;flex-direction:column;gap:5px;margin-top:7px;">
                <div style="display:flex;gap:6px;">
                  <input type="text" id="og-del-label" class="auth-key-input" placeholder="Nombre del delegado" style="flex:1;" />
                  <select id="og-del-role" class="auth-key-input" style="width:110px;">
                    <option value="ADMIN">ADMIN</option>
                    <option value="AUDITOR">AUDITOR</option>
                  </select>
                </div>
                <textarea id="og-del-pub" class="auth-key-input" placeholder="Pega la llave pública del delegado (JSON)" style="min-height:60px;font-size:0.64rem;font-family:monospace;"></textarea>
                <button type="button" class="sub-fn-btn tonal-md" id="og-add-delegate" style="justify-content:center;">Agregar delegado</button>
              </div>
            ` : ''}
          </div>

          ${isOwner ? `
            <button type="button" class="sub-fn-btn primary-md" id="og-sign-apply" style="justify-content:center;">Firmar y aplicar (v${active.version + 1})</button>
            <div style="font-size:0.66rem;color:var(--md-text-secondary);">Al firmar se descarga <code>policy.json</code>. Publícalo en la app para que rija en todos los dispositivos.</div>
          ` : ''}
          <button type="button" class="sub-fn-btn tonal-md" id="og-open-cip-analytics" style="justify-content:center;gap:6px;font-weight:700;">
            ${this.ic('chart', { size: 15 })}
            <span>${this.escAttr(t('analytics.entry.cipBtn'))}</span>
          </button>
          <button type="button" class="sub-fn-btn" id="og-lock" style="justify-content:center;">Cerrar sesión de ${this.escAttr(session.role === 'OWNER' ? 'propietario' : 'delegado')}</button>
        ` : ''}

        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <span style="font-size:0.6rem;color:var(--md-text-secondary);">Centro Integrado de Pensamiento · C.I.P.</span>
          <button type="button" class="sub-fn-btn" id="og-close" style="width:auto;padding:8px 14px;">Cerrar</button>
        </div>
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    stack.querySelector('.jp-detail-card')?.addEventListener('click', (e) => e.stopPropagation());

    const genKey = async (kind) => {
      const keyFile = await generateGovernanceKeyFile({ kind });
      const fname = kind === 'delegate' ? 'joubipick-llave-delegado-PRIVADA.json' : 'joubipick-llave-propietario-PRIVADA.json';
      this.downloadTextFile(fname, JSON.stringify(keyFile, null, 2));
      this.ownerGovLastPublic = buildPublicKeyShare(keyFile);
      this.ownerGovLastPublicKind = kind;
      this.onShowToast?.(`Llave generada: ${keyFile.keyId}. Guarda el archivo PRIVADO en un lugar seguro.`);
      this.render();
    };
    document.getElementById('og-gen-owner')?.addEventListener('click', (e) => { e.stopPropagation(); genKey('owner'); });
    document.getElementById('og-gen-delegate')?.addEventListener('click', (e) => { e.stopPropagation(); genKey('delegate'); });
    document.getElementById('og-open-cip-analytics')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cipHorizonDays = this.cipHorizonDays || 30;
      this.open('cipAnalytics');
    });

    document.getElementById('og-copy-pub')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await navigator.clipboard?.writeText(this.ownerGovLastPublic || '');
        this.onShowToast?.('Llave pública copiada');
      } catch {
        document.getElementById('og-pub-text')?.select();
        this.onShowToast?.('Selecciona y copia el texto de la llave pública');
      }
    });

    document.getElementById('og-key-file')?.addEventListener('change', () => this.applyVisualGuideCue());
    document.getElementById('og-unlock')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const file = document.getElementById('og-key-file')?.files?.[0];
      if (!file) {
        this.onShowToast?.('Selecciona tu archivo de llave (.json)');
        return;
      }
      const reader = new FileReader();
      reader.onload = async () => {
        let parsed = null;
        try { parsed = JSON.parse(String(reader.result || '')); } catch {}
        const res = await unlockGovernanceWithKeyFile(parsed);
        if (!res.ok) {
          this.onShowToast?.(res.error);
          return;
        }
        this.ownerGovLastPublic = null;
        this.onShowToast?.(`Sesión de gobernanza activa: ${res.role} (${res.keyId})`);
        this.render();
      };
      reader.onerror = () => this.onShowToast?.('No se pudo leer el archivo de llave');
      reader.readAsText(file);
    });

    stack.querySelectorAll('[data-og-del-idx]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(btn.dataset.ogDelIdx);
        if (this.ownerGovDraft && Number.isInteger(idx)) {
          this.ownerGovDraft.delegates.splice(idx, 1);
          this.render();
        }
      });
    });

    document.getElementById('og-add-delegate')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      let parsed = null;
      try { parsed = JSON.parse(String(document.getElementById('og-del-pub')?.value || '')); } catch {}
      const pub = normalizePublicJwk(parsed?.publicKeyJwk || parsed);
      if (!pub) {
        this.onShowToast?.('Llave pública inválida (se espera JSON con crv P-256, x, y)');
        return;
      }
      const keyId = await computeKeyId(pub);
      if ((this.ownerGovDraft?.delegates || []).some((d) => d.keyId === keyId)) {
        this.onShowToast?.('Ese delegado ya está en la lista');
        return;
      }
      this.ownerGovDraft.delegates.push({
        label: String(document.getElementById('og-del-label')?.value || 'Delegado').trim().slice(0, 60) || 'Delegado',
        role: document.getElementById('og-del-role')?.value === 'AUDITOR' ? 'AUDITOR' : 'ADMIN',
        keyId,
        publicKeyJwk: pub
      });
      this.onShowToast?.('Delegado agregado al borrador. Firma la política para activarlo.');
      this.render();
    });

    document.getElementById('og-sign-apply')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const next = {};
      POLICY_PARAM_SPECS.forEach((spec) => {
        const el = document.getElementById(`og-p-${spec.key}`);
        if (!el) return;
        next[spec.key] = spec.type === 'boolean' ? Boolean(el.checked) : Number(el.value);
      });
      next.delegates = this.ownerGovDraft?.delegates || [];
      if (Number(next.reposeDays) <= Number(next.inactivityDays)) {
        this.onShowToast?.('Los días de Reposo deben ser mayores que los de Inactivo');
        return;
      }
      if (Number(next.protectedFloorMaxPct) < Number(next.protectedFloorMinPct)) {
        this.onShowToast?.('El piso protegido máximo debe ser mayor o igual al mínimo');
        return;
      }
      const signed = await signPlatformPolicy(next, { version: getActivePolicy().version + 1 });
      if (!signed.ok) {
        this.onShowToast?.(signed.error);
        return;
      }
      const applied = await applySignedPolicy(signed.doc);
      if (!applied.ok) {
        this.onShowToast?.(applied.error);
        return;
      }
      this.downloadTextFile('policy.json', buildPolicyDownloadJson(signed.doc));
      this.ownerGovDraft = null;
      this.onShowToast?.(`Política v${signed.doc.version} firmada y aplicada. Publica policy.json para todos los usuarios.`);
      this.render();
    });

    document.getElementById('og-lock')?.addEventListener('click', (e) => {
      e.stopPropagation();
      lockGovernanceSession();
      this.ownerGovDraft = null;
      this.onShowToast?.('Sesión de gobernanza cerrada');
      this.render();
    });

    document.getElementById('og-close')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  renderDataGovernanceOverlay() {
    if (!canAccessMasterCounter()) {
      this.close();
      return;
    }
    const role = getGovernanceRole();
    const isAuditor = role === GOVERNANCE_ROLES.AUDITOR;
    const canEdit = canEditGovernancePolicy(role);
    const hasKey = hasAuditorPrivateKeyConfigured();
    const counter = getMasterDataCounter();
    const pol = counter.policy || getDataTransferPolicy();

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="jp-detail-card">
        <div class="auth-badge" style="background:${isAuditor ? '#F3E8FF' : '#E8F0FE'};color:${isAuditor ? '#4C1D95' : '#041E49'};">
          <span class="jp-btn-ic">${this.ic(isAuditor ? (canEdit ? 'unlock' : 'eye') : 'shield', { size: 13 })}<span>${role === GOVERNANCE_ROLES.OWNER
            ? `PROPIETARIO · Gobernanza total (${OWNER_EMAIL})`
            : isAuditor
            ? (canEdit ? 'AUDITOR (Figura Máxima) · Modo Edición' : 'AUDITOR (Figura Máxima) · Modo Lectura')
            : 'ADMINISTRADOR · Contador Maestro y Solicitudes AD'}</span></span>
        </div>
        <div class="auth-title" style="font-size:0.96rem;">Control de Exportación / Importación de Data AD</div>

        ${isAuditor ? `
          <div class="jp-section" style="background:${canEdit ? '#E6F4EA' : '#FEF7E0'};border-radius:10px;padding:8px 10px;">
            ${canEdit ? `
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:0.73rem;color:#0D652D;">
                <span><strong>Modo Edición de Auditor activo</strong> (clave privada verificada).</span>
                <button type="button" class="vault-mini-btn secondary" id="gov-lock-auditor"><span class="jp-btn-ic">${this.ic('lock', { size: 12 })}<span>Volver a lectura</span></span></button>
              </div>
            ` : `
              <div style="font-size:0.72rem;color:#5F4300;margin-bottom:6px;">
                Acceso total en <strong>modo solo lectura</strong>. ${hasKey ? 'Ingresa tu clave privada de Auditor para pasar a modo edición.' : 'Define tu clave privada personal de Auditor (mín. 6 caracteres) para habilitar modo edición.'}
              </div>
              <div style="display:flex;gap:6px;">
                <input id="gov-auditor-key-inp" type="password" class="auth-key-input" placeholder="${hasKey ? 'Clave privada del Auditor...' : 'Crear clave privada del Auditor...'}" style="flex:1;" />
                <button type="button" class="vault-mini-btn" id="gov-unlock-auditor"><span class="jp-btn-ic">${this.ic('unlock', { size: 12 })}<span>Editar</span></span></button>
              </div>
            `}
          </div>
        ` : ''}

        <div class="jp-section">
          <div class="jp-section-title">1. Contador Maestro (acceso exclusivo Administrador / Auditor)</div>
          <div class="jp-kv-grid">
            <div>Total solicitudes: <strong>${counter.totalRequests}</strong></div>
            <div>Exportar / Importar: <strong>${counter.totalExports} / ${counter.totalImports}</strong></div>
            <div>Autorizadas: <strong style="color:#0D652D;">${counter.authorizedCount}</strong></div>
            <div>Diferidas (24 h): <strong style="color:#B06000;">${counter.deferredCount}</strong></div>
            <div>Suspendidas: <strong style="color:#A50E0E;">${counter.suspendedCount}</strong></div>
            <div>Bloqueos auto.: <strong style="color:#A50E0E;">${counter.autoBlockedCount}</strong></div>
            <div>Última hora / 24 h: <strong>${counter.lastHourRequests} / ${counter.last24hRequests}</strong></div>
            <div>Volumen total UF: <strong>${counter.totalUfVolume.toLocaleString('es')}</strong></div>
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">2. Configurador de respuestas y bloqueo automático</div>
          <div style="display:flex;flex-direction:column;gap:6px;font-size:0.73rem;">
            <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span>Respuesta para <strong>Exportar AD</strong>:</span>
              <select id="gov-exp-policy" class="auth-key-input" style="width:175px;" ${canEdit ? '' : 'disabled'}>
                <option value="${TRANSFER_POLICIES.AUTHORIZED}" ${pol.exportPolicy === TRANSFER_POLICIES.AUTHORIZED ? 'selected' : ''}>${POLICY_LABELS.authorized}</option>
                <option value="${TRANSFER_POLICIES.DEFERRED_24H}" ${pol.exportPolicy === TRANSFER_POLICIES.DEFERRED_24H ? 'selected' : ''}>${POLICY_LABELS.deferred_24h}</option>
                <option value="${TRANSFER_POLICIES.SUSPENDED}" ${pol.exportPolicy === TRANSFER_POLICIES.SUSPENDED ? 'selected' : ''}>${POLICY_LABELS.suspended}</option>
              </select>
            </label>
            <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span>Respuesta para <strong>Importar AD</strong>:</span>
              <select id="gov-imp-policy" class="auth-key-input" style="width:175px;" ${canEdit ? '' : 'disabled'}>
                <option value="${TRANSFER_POLICIES.AUTHORIZED}" ${pol.importPolicy === TRANSFER_POLICIES.AUTHORIZED ? 'selected' : ''}>${POLICY_LABELS.authorized}</option>
                <option value="${TRANSFER_POLICIES.DEFERRED_24H}" ${pol.importPolicy === TRANSFER_POLICIES.DEFERRED_24H ? 'selected' : ''}>${POLICY_LABELS.deferred_24h}</option>
                <option value="${TRANSFER_POLICIES.SUSPENDED}" ${pol.importPolicy === TRANSFER_POLICIES.SUSPENDED ? 'selected' : ''}>${POLICY_LABELS.suspended}</option>
              </select>
            </label>
            <label style="display:flex;align-items:center;gap:7px;cursor:pointer;">
              <input type="checkbox" id="gov-autoblock-chk" ${pol.autoBlockEnabled ? 'checked' : ''} ${canEdit ? '' : 'disabled'} />
              <span>Bloqueo automático por alta frecuencia (${pol.userMax24hBeforeDefer} req/24h → diferir · ${pol.userMax24hBeforeSuspend}+ → suspender · ${pol.globalMaxPerHour}/h global)</span>
            </label>
            ${canEdit ? `<button type="button" class="sub-fn-btn primary-md" id="gov-save-policy-btn" style="justify-content:center;">Guardar política de autorizaciones</button>` : ''}
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">3. Registro reciente de solicitudes (${counter.recentEntries.length})</div>
          ${counter.recentEntries.length === 0 ? `
            <div style="font-size:0.72rem;color:var(--md-text-secondary);">Sin solicitudes registradas todavía.</div>
          ` : `
            <div style="display:flex;flex-direction:column;gap:4px;max-height:150px;overflow-y:auto;font-size:0.69rem;">
              ${counter.recentEntries.slice(0, 12).map((e) => {
                const isPending = (e.decision === TRANSFER_POLICIES.DEFERRED_24H || e.decision === TRANSFER_POLICIES.SUSPENDED) && !e.claimed && !e.resolvedAt;
                return `
                  <div style="background:var(--md-surface);border:1px solid var(--md-outline);border-radius:8px;padding:5px 7px;">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                      <span><strong>${this.escAttr(e.id)}</strong> · ${e.action === 'import' ? 'Importar' : 'Exportar'} (${e.ufCount} UF) · <strong>${this.escAttr(POLICY_LABELS[e.decision] || e.decision)}</strong>${e.autoBlocked ? ' <span style="color:#A50E0E;">[Auto]</span>' : ''}</span>
                      ${isPending && canEdit ? `
                        <span style="display:inline-flex;gap:4px;">
                          <button type="button" class="vault-mini-btn" data-gov-approve="${this.escAttr(e.id)}" style="padding:2px 7px;font-size:0.64rem;">Autorizar</button>
                          <button type="button" class="vault-mini-btn secondary" data-gov-deny="${this.escAttr(e.id)}" style="padding:2px 7px;font-size:0.64rem;color:#A50E0E;">Denegar</button>
                        </span>
                      ` : ''}
                    </div>
                    <div style="color:var(--md-text-secondary);">${this.escAttr(e.actorId)} · ${this.escAttr(e.reason || '')}</div>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </div>

        <div class="jp-section">
          <div class="jp-section-title">4. Presentaciones y Ecualizador Económico (Admin / Auditor)</div>
          <div style="display:flex;flex-direction:column;gap:7px;font-size:0.72rem;">
            <div style="background:var(--md-surface);border:1px solid var(--md-outline);border-radius:10px;padding:7px 9px;">
              <div style="font-weight:700;color:var(--md-text-primary);margin-bottom:4px;">Presentación Inicial JoubiPick (6 diapositivas)</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="vault-mini-btn" id="gov-open-intro"><span class="jp-btn-ic">${this.ic('play', { size: 12 })}<span>Ver</span></span></button>
                <button type="button" class="vault-mini-btn secondary" id="gov-share-intro"><span class="jp-btn-ic">${this.ic('share', { size: 12 })}<span>Compartir</span></span></button>
                <button type="button" class="vault-mini-btn secondary" id="gov-dl-intro"><span class="jp-btn-ic">${this.ic('download', { size: 12 })}<span>PNGs</span></span></button>
              </div>
            </div>
            <div style="background:var(--md-surface);border:1px solid var(--md-outline);border-radius:10px;padding:7px 9px;">
              <div style="font-weight:700;color:var(--md-text-primary);margin-bottom:4px;">Núcleo Económico JoubiPick (7 diapositivas)</div>
              <div style="color:var(--md-text-secondary);font-size:0.68rem;margin-bottom:5px;">Fórmulas 6D, calidad HD+/HD/STD/REG, puerta Ω=0.50, singularidad, dilución y licencias en lenguaje sencillo.</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="vault-mini-btn" id="gov-open-eco"><span class="jp-btn-ic">${this.ic('play', { size: 12 })}<span>Ver</span></span></button>
                <button type="button" class="vault-mini-btn secondary" id="gov-share-eco"><span class="jp-btn-ic">${this.ic('share', { size: 12 })}<span>Compartir</span></span></button>
                <button type="button" class="vault-mini-btn secondary" id="gov-dl-eco"><span class="jp-btn-ic">${this.ic('download', { size: 12 })}<span>PNGs</span></span></button>
              </div>
            </div>
            <div style="background:var(--md-surface);border:1px solid var(--md-outline);border-radius:10px;padding:7px 9px;">
              <div style="font-weight:700;color:var(--md-text-primary);margin-bottom:4px;">Ponderaciones Dimensionales 6D (7 diapositivas)</div>
              <div style="color:var(--md-text-secondary);font-size:0.68rem;margin-bottom:5px;">Cómo se calculan las 5 POND + OPOND, control del mosaico en vivo y su importancia en el UFI.</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="vault-mini-btn" id="gov-open-ponder"><span class="jp-btn-ic">${this.ic('play', { size: 12 })}<span>Ver</span></span></button>
                <button type="button" class="vault-mini-btn secondary" id="gov-share-ponder"><span class="jp-btn-ic">${this.ic('share', { size: 12 })}<span>Compartir</span></span></button>
                <button type="button" class="vault-mini-btn secondary" id="gov-dl-ponder"><span class="jp-btn-ic">${this.ic('download', { size: 12 })}<span>PNGs</span></span></button>
              </div>
            </div>
            <div style="background:var(--md-surface);border:1px solid var(--md-outline);border-radius:10px;padding:7px 9px;">
              <div style="font-weight:700;color:var(--md-text-primary);margin-bottom:4px;">Ecualizador Interactivo de Valor UF</div>
              <div style="color:var(--md-text-secondary);font-size:0.68rem;margin-bottom:5px;">Simulador en vivo de 5 POND + OPOND, calidad física y singularidad (Kc, N, U).</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="vault-mini-btn" id="gov-open-eq"><span class="jp-btn-ic">${this.ic('sliders', { size: 12 })}<span>Abrir</span></span></button>
                <button type="button" class="vault-mini-btn secondary" id="gov-share-eq"><span class="jp-btn-ic">${this.ic('share', { size: 12 })}<span>Compartir</span></span></button>
              </div>
            </div>
          </div>
        </div>

        <div style="display:flex;justify-content:flex-end;">
          <button type="button" class="sub-fn-btn" id="gov-close-btn" style="width:auto;padding:8px 14px;">Cerrar</button>
        </div>
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    stack.querySelector('.jp-detail-card')?.addEventListener('click', (e) => e.stopPropagation());

    document.getElementById('gov-unlock-auditor')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const secret = document.getElementById('gov-auditor-key-inp')?.value || '';
      const res = await unlockAuditorEditMode(secret);
      if (!res.ok) {
        this.onShowToast?.(res.error);
        return;
      }
      this.onShowToast?.('Modo Edición del Auditor desbloqueado');
      this.render();
    });
    document.getElementById('gov-lock-auditor')?.addEventListener('click', (e) => {
      e.stopPropagation();
      lockAuditorEditMode();
      this.onShowToast?.('Auditor en modo solo lectura');
      this.render();
    });
    document.getElementById('gov-save-policy-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!canEditGovernancePolicy()) {
        this.onShowToast?.('Modo solo lectura: activa edición con tu clave privada');
        return;
      }
      saveDataTransferPolicy({
        exportPolicy: document.getElementById('gov-exp-policy')?.value,
        importPolicy: document.getElementById('gov-imp-policy')?.value,
        autoBlockEnabled: Boolean(document.getElementById('gov-autoblock-chk')?.checked)
      });
      this.onShowToast?.('Política de autorizaciones AD guardada');
      this.render();
    });
    stack.querySelectorAll('[data-gov-approve]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!canEditGovernancePolicy()) return;
        const reqId = btn.dataset.govApprove;
        const res = resolveDataTransferRequest(reqId, 'authorized');
        if (res.ok) {
          this.onShowToast?.(`Solicitud ${reqId} autorizada`);
          this.render();
        }
      });
    });
    stack.querySelectorAll('[data-gov-deny]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!canEditGovernancePolicy()) return;
        const reqId = btn.dataset.govDeny;
        const res = resolveDataTransferRequest(reqId, 'denied');
        if (res.ok) {
          this.onShowToast?.(`Solicitud ${reqId} denegada`);
          this.render();
        }
      });
    });
    document.getElementById('gov-open-intro')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenIntroPresentation?.();
    });
    document.getElementById('gov-share-intro')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onShareIntroSlides?.();
    });
    document.getElementById('gov-dl-intro')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onDownloadIntroSlidesPng?.();
    });
    document.getElementById('gov-open-eco')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenEconomyPresentation?.();
    });
    document.getElementById('gov-share-eco')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onShareEconomySlides?.();
    });
    document.getElementById('gov-dl-eco')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onDownloadEconomySlidesPng?.();
    });
    document.getElementById('gov-open-ponder')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenPonderPresentation?.();
    });
    document.getElementById('gov-share-ponder')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onSharePonderSlides?.();
    });
    document.getElementById('gov-dl-ponder')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onDownloadPonderSlidesPng?.();
    });
    document.getElementById('gov-open-eq')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
      this.onOpenEconomyEqualizer?.();
    });
    document.getElementById('gov-share-eq')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onShareEqualizer?.();
    });
    document.getElementById('gov-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  renderAdDetailOverlay() {
    const item = this.currentCardItem;
    if (!item) return;
    const src = item.sourceMetadata || {};
    const tb = item.technicalBreakdown || {};
    const cm = item.compositionMetrics || {};
    const dims = item.dimensions || {};
    const macro = item.geografia?.macro || {};
    const cardData = this.build6DCardData(item);
    const orderedTags = [...(item.tags || [])]
      .map((t) => (typeof t === 'string' ? { termino: t, peso: 0.8 } : t))
      .filter((t) => Boolean(t?.termino))
      .sort((a, b) => Number(b.peso ?? 0) - Number(a.peso ?? 0));

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="jp-detail-card">
        <div class="auth-badge">${this.escAttr(t('idu.headerBadge'))}</div>
        <div class="auth-title" style="font-size:0.95rem;">${this.escAttr(formatDisplayTitle(item, { fallback: t('canvas.photoFallback'), maxLen: 52 }))}</div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('idu.sec1Title'))}</div>
          ${(() => {
            const warnMeta = getNonPhotoWarningMeta(item);
            const camName = [src.cameraMake, src.cameraModel].filter(Boolean).join(' ').trim();
            const evidenceList = Array.isArray(warnMeta?.forensicSignals) && warnMeta.forensicSignals.length > 0
              ? warnMeta.forensicSignals.join(' · ')
              : '';
            return `
          <div class="jp-kv-grid">
            <div>${this.escAttr(t('idu.idUf'))}: <strong>${this.escAttr(item.id)}</strong></div>
            <div>${this.escAttr(t('idu.calibration'))}: <strong>${this.escAttr(tb.calibrationVersion || 'v3.5')}</strong></div>
            <div>${this.escAttr(t('idu.file'))}: <strong>${this.escAttr(src.originalFilename || 'n/d')}</strong></div>
            <div>${this.escAttr(t('idu.channel'))}: <strong>${this.escAttr(src.sourceChannel || src.namingPattern || 'local')}</strong></div>
            <div>${this.escAttr(t('idu.mediaOrigin'))}: <strong>${this.escAttr(warnMeta ? warnMeta.label : t('idu.realPhoto'))}</strong></div>
            ${camName ? `<div>${this.escAttr(t('idu.exifCamera'))}: <strong>${this.escAttr(camName)}</strong></div>` : ''}
            <div>${this.escAttr(t('idu.adDate'))}: <strong>${this.escAttr(cardData.dateStr || 's/d')}</strong></div>
            ${src.aiAnalyzedAt
              ? `<div>${this.escAttr(t('idu.aiVision'))}: <strong>${this.escAttr(src.aiModel || 'gemini')}</strong></div>`
              : `<div style="background:#FEF3C7;color:#78350F;border:1px solid #F59E0B;border-radius:8px;padding:4px 7px;grid-column:1 / -1;">${this.ic('alert', { size: 13 })} ${this.escAttr(t('idu.aiVision'))}: <strong>${this.state.aiStatus?.lastError ? this.escAttr(t('idu.pendingWithErr', { error: this.state.aiStatus.lastError })) : this.escAttr(t('idu.pending'))}</strong></div>`}
            ${(item.fileHash || src.fileHash) ? `<div>${this.escAttr(t('idu.origHash'))}: <strong>${this.escAttr(String(item.fileHash || src.fileHash).slice(0, 12))}…</strong></div>` : ''}
            ${item._burstCount > 1 ? `<div>${this.escAttr(t('idu.burstGroup'))}: <strong>${this.escAttr(t('idu.burstValue', { count: item._burstCount }))}</strong></div>` : ''}
          </div>
          ${warnMeta ? `<div style="background:${warnMeta.bannerBg};color:${warnMeta.bannerText};border:1px solid ${warnMeta.bannerBorder};border-radius:8px;padding:5px 8px;margin-top:5px;font-size:0.70rem;line-height:1.35;display:flex;align-items:flex-start;gap:6px;"><span style="flex-shrink:0;margin-top:1px;">${this.ic('alert', { size: 13 })}</span><div><span style="display:inline-block;background:${warnMeta.pillBg};color:${warnMeta.pillText};font-weight:700;padding:1px 7px;border-radius:999px;margin-right:5px;">${this.escAttr(warnMeta.shortPill)}</span>${this.escAttr(warnMeta.message)}${evidenceList ? `<div style="margin-top:2px;font-size:0.65rem;opacity:0.88;">${this.escAttr(t('idu.evidence'))}: <code>${this.escAttr(evidenceList)}</code></div>` : ''}</div></div>` : ''}`;
          })()}
          ${src.aiDescription ? `<div style="font-size:0.71rem;color:var(--md-text-primary);margin-top:3px;"><strong>${this.escAttr(t('idu.aiObservation'))}:</strong> ${this.escAttr(src.aiDescription)}</div>` : ''}
          ${(() => {
            const elig = evaluateUfiPublicationEligibility(item, {
              blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi')),
              shieldRadiusKm: Number(getPolicyParam('peopleLocalShieldRadiusKm') ?? 50),
              userDiffusionScope: item.isUserUpload ? getUserDiffusionScope() : undefined
            });
            return `<div style="background:${elig.bannerBg};color:${elig.bannerText};border:1px solid ${elig.bannerBorder};border-radius:8px;padding:5px 8px;margin-top:5px;font-size:0.69rem;line-height:1.35;">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:2px;">
                <span style="display:inline-block;background:${elig.bannerBorder};color:#FFFFFF;font-weight:700;padding:1px 7px;border-radius:999px;">${this.escAttr(elig.badgeLabel)}</span>
                <span>${elig.aiVerified ? `${this.escAttr(t('idu.people'))}: <strong>${elig.containsPeople ? this.escAttr(t('idu.yes')) : this.escAttr(t('idu.no'))}</strong> · ${this.escAttr(t('idu.minors'))}: <strong>${elig.containsMinor ? this.escAttr(t('idu.yes')) : this.escAttr(t('idu.no'))}</strong> · ${this.escAttr(t('idu.sensitiveDoc'))}: <strong>${elig.isSensitiveDoc ? this.escAttr(t('idu.yes')) : this.escAttr(t('idu.no'))}</strong>` : `${this.escAttr(t('idu.privacyStatusLabel'))}: <strong>${this.escAttr(t('idu.privacyStatusPending'))}</strong>`}</span>
              </div>
              <div>${this.escAttr(elig.technicalMessage || elig.message)}</div>
            </div>`;
          })()}
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('idu.sec2Title'))}</div>
          ${(() => {
            const q = classifyImageQualityTier(item);
            return `<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:0.72rem;">
              <span style="background:${q.color};color:#FFFFFF;font-weight:700;padding:2px 9px;border-radius:999px;">${q.tier}</span>
              <span><strong>${this.escAttr(formatImageDimensionsLine(tb))}</strong> · ${this.escAttr(q.usage)}</span>
            </div>`;
          })()}
          <div class="jp-kv-grid">
            <div>${this.escAttr(t('idu.sharpness'))}: <strong>${tb.nitidez ?? 'n/d'}%</strong></div>
            <div>${this.escAttr(t('idu.dynamicRange'))}: <strong>${tb.rangoDinamico ?? 'n/d'}%</strong></div>
            <div>${this.escAttr(t('idu.resolution'))}: <strong>${tb.resolucion ?? 'n/d'}% (${tb.megapixels ?? 'n/d'} MP)</strong></div>
            <div>${this.escAttr(t('idu.cleanliness'))}: <strong>${tb.limpieza ?? 'n/d'}%</strong></div>
            <div>${this.escAttr(t('idu.focalSubject'))}: <strong>${cm.focalSubjectScore ?? 'n/d'}</strong></div>
            <div>${this.escAttr(t('idu.warmCool'))}: <strong>${cm.warmCoolBalance ?? 'n/d'}</strong></div>
            <div>${this.escAttr(t('idu.saturation'))}: <strong>${cm.avgSaturation ?? 'n/d'}</strong></div>
            <div>${this.escAttr(t('idu.techCap'))}: <strong>${tb.antiCheatCapped ? this.escAttr(t('idu.yes')) : this.escAttr(t('idu.no'))}</strong></div>
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('idu.sec3Title'))}</div>
          <div class="jp-kv-grid">
            <div><span class="jp-btn-ic">${renderDimIcon('social', { size: 13 })}<span>${this.escAttr(t('dim.social'))}: <strong>${Number(dims.social ?? 0).toFixed(2)}</strong></span></span></div>
            <div><span class="jp-btn-ic">${renderDimIcon('tecnica', { size: 13 })}<span>${this.escAttr(t('dim.tecnica'))}: <strong>${Number(dims.tecnica ?? 0).toFixed(2)}</strong></span></span></div>
            <div><span class="jp-btn-ic">${renderDimIcon('artistica', { size: 13 })}<span>${this.escAttr(t('dim.artistica'))}: <strong>${Number(dims.artistica ?? 0).toFixed(2)}</strong></span></span></div>
            <div><span class="jp-btn-ic">${renderDimIcon('comercial', { size: 13 })}<span>${this.escAttr(t('dim.comercial'))}: <strong>${Number(dims.comercial ?? 0).toFixed(2)}</strong></span></span></div>
            <div><span class="jp-btn-ic">${renderDimIcon('cultural', { size: 13 })}<span>${this.escAttr(t('dim.cultural'))}: <strong>${Number(dims.cultural ?? 0).toFixed(2)}</strong></span></span></div>
            <div><span class="jp-btn-ic">${renderDimIcon('opond', { size: 13 })}<span>${this.escAttr(t('dim.opond'))}: <strong>${Number(dims.control ?? dims.opond ?? 0).toFixed(2)}</strong></span></span></div>
            <div>Ω (UVF): <strong>${Number(item.omega ?? 0).toFixed(4)}</strong></div>
            <div>JPK / VF: <strong>${Number(item.jpk ?? 0).toFixed(2)} / $${Number(item.vfUsd ?? item.priceUSDT ?? 0).toFixed(2)}</strong></div>
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('idu.sec4Title'))}</div>
          <div class="jp-kv-grid" style="grid-template-columns:1fr;">
            <div>${renderDimIcon('social', { size: 13 })} <strong>${this.escAttr(t('dim.social'))}:</strong> ${this.escAttr(cardData.socialTerms.join(', ') || 'n/d')}</div>
            <div>${renderDimIcon('artistica', { size: 13 })} <strong>${this.escAttr(t('dim.artistica'))}:</strong> ${this.escAttr(cardData.artisticTerms.join(', '))}</div>
            <div>${renderDimIcon('comercial', { size: 13 })} <strong>${this.escAttr(t('dim.comercial'))}:</strong> ${this.escAttr(cardData.industries.join(' · '))}</div>
            <div>${renderDimIcon('cultural', { size: 13 })} <strong>${this.escAttr(t('dim.cultural'))}:</strong> ${this.escAttr(cardData.culturalLine)}</div>
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('idu.sec5Title', { count: orderedTags.length }))}</div>
          <div class="jp-tags-wrap">
            ${orderedTags.map((tag) => `<span class="jp-tag-chip">${this.escAttr(tag.termino)}<small>${Number(tag.peso ?? 0).toFixed(2)}</small></span>`).join('') || `<span class="jp-tag-chip">${this.escAttr(t('idu.noTags'))}</span>`}
          </div>
        </div>

        <div class="jp-section">
          <div class="jp-section-title">${this.escAttr(t('idu.sec6Title'))}</div>
          <div class="jp-kv-grid">
            <div>${this.escAttr(t('idu.countryRegion'))}: <strong>${this.escAttr([macro.region, macro.pais].filter(Boolean).join(', ') || 'n/d')}</strong></div>
            <div>${this.escAttr(t('idu.citySector'))}: <strong>${this.escAttr([macro.sector, macro.ciudad].filter(Boolean).join(', ') || 'n/d')}</strong></div>
            <div>${this.escAttr(t('idu.macroAtlas'))}: <strong>${Number.isFinite(Number(macro.lat)) ? `${Number(macro.lat).toFixed(2)}, ${Number(macro.lng).toFixed(2)}` : 'n/d'}</strong></div>
            <div>geoExact: <strong>${this.escAttr(t('idu.geoIsolated'))}</strong></div>
          </div>
        </div>

        ${this.renderFichaVisualFooter(item, t('idu.sec7Title'))}

        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="sub-fn-btn primary-md" id="ad-analyze-ai-btn" style="flex:1;justify-content:center;">${this.escAttr(src.aiAnalyzedAt ? t('idu.reanalyzeAi') : t('idu.analyzeAi'))}</button>
          <button type="button" class="sub-fn-btn" id="ad-copy-json-btn" style="width:auto;padding:8px 12px;">${this.escAttr(t('idu.copyJson'))}</button>
          ${this.adReturnOverlay !== '6d' ? `<button type="button" class="sub-fn-btn" id="ad-open-6d-btn" style="width:auto;padding:8px 12px;">${this.escAttr(t('idu.view6d'))}</button>` : ''}
          <button type="button" class="sub-fn-btn" id="ad-back-btn" style="width:auto;padding:8px 12px;">${this.escAttr(t('idu.back'))}</button>
        </div>
      </div>
      ${this.renderCardNavBar(item)}
    `;

    this.floatingLayer.appendChild(stack);
    const adCard = stack.querySelector('.jp-detail-card');
    adCard?.addEventListener('click', (e) => e.stopPropagation());
    this.attachCardSwipeNavigation(adCard);

    document.getElementById('ad-analyze-ai-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onAnalyzeItemWithAi?.(item);
    });

    document.getElementById('ad-copy-json-btn')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        const nodeIdentity = await getOrCreateLocalNodeIdentity();
        const portable = buildPortableFicha({ ...item, tags: orderedTags }, { nodeId: nodeIdentity.nodeId });
        const signed = await signPortableFicha(portable, nodeIdentity);
        const text = JSON.stringify(signed, null, 2);
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          this.onShowToast?.(t('idu.copiedSignedToast', { id: item.id, count: orderedTags.length }));
        } else {
          this.onShowToast?.(t('idu.clipboardUnavailableToast'));
        }
      } catch {
        this.onShowToast?.(t('idu.copySignedFailedToast'));
      }
    });

    document.getElementById('ad-open-6d-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.open('6d', null, item);
    });

    document.getElementById('ad-back-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.adReturnOverlay) this.open(this.adReturnOverlay, null, item);
      else this.close();
    });
  }

  renderCollectionsOverlay() {
    const allCols = loadCommercialCollections();
    const canCreate = evaluateFeatureAccess(this.userProfile, 'createCollections').allowed;
    const liveThumbById = new Map();
    for (const it of (this.state.allItems || [])) {
      const u = it?.thumbnailUrl || it?.mediaUrl || '';
      if (it?.id && u) liveThumbById.set(it.id, u);
    }

    const filterKey = ['all', 'active', 'CP', 'CC'].includes(this.collectionsFilter) ? this.collectionsFilter : 'all';
    const filteredCols = allCols.filter((c) => {
      if (!c) return false;
      if (filterKey === 'active') return c.status === 'active';
      if (filterKey === 'CP') return c.kind === 'CP';
      if (filterKey === 'CC') return c.kind === 'CC';
      return true;
    });
    const activeCount = allCols.filter((c) => c && c.status === 'active').length;
    const cpCount = allCols.filter((c) => c && c.kind === 'CP').length;
    const ccCount = allCols.filter((c) => c && c.kind === 'CC').length;

    const renderCollectionCardHtml = (col) => {
      const firstSnap = (col.itemSnapshots || [])[0] || null;
      const thumbSrc = (firstSnap && (liveThumbById.get(firstSnap.id) || firstSnap.thumbnailUrl)) || '';
      const daysLeft = col.status === 'active'
        ? Math.max(0, Math.ceil((Number(col.expiresAtMs || 0) - Date.now()) / 86400000))
        : 0;
      const kindBadge = col.kind === 'CC' ? 'is-cc' : 'is-cp';
      const statusText = col.status === 'sold'
        ? t('cols.sold')
        : (col.status === 'expired' ? t('cols.expired') : `${daysLeft}d`);
      const detailLine = col.description
        ? col.description
        : `${col.iduIds?.length || 0} UF vírgenes · S̄ ${Number(col.avgSingularity || 0).toFixed(2)} · ${(col.topKeywords || []).slice(0, 3).join(', ') || col.id}`;
      const hasOffer = Boolean(col.negotiation?.pendingOffer);

      return `
        <div class="vault-item-row col-stream-card" data-col-focus="${this.escAttr(col.id)}" role="button" tabindex="0">
          ${thumbSrc
            ? `<img class="vault-item-thumb" src="${thumbSrc}" alt="${this.escAttr(col.title)}" />`
            : `<div class="vault-item-thumb" style="display:flex;align-items:center;justify-content:center;background:#E8F0FE;color:#0B57D0;font-weight:700;font-size:0.74rem;">${col.kind}</div>`}
          <div class="vault-item-meta">
            <div class="vault-item-title">${this.escAttr(col.title)}</div>
            <div class="vault-item-sub">${this.escAttr(detailLine)}</div>
            <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-top:2px;">
              <span class="col-pill ${kindBadge}">${col.kind} · ${col.iduIds?.length || 0} UF</span>
              <span class="col-pill ${col.status === 'sold' ? 'is-sold' : (col.status === 'expired' ? 'is-expired' : '')}">${statusText}</span>
              ${col.isSeedGuide ? `<span class="col-pill" style="background:#F1F3F4;color:#5F6368;">${this.escAttr(t('cols.seedGuide'))}</span>` : ''}
              <strong style="font-size:0.70rem;color:#0B57D0;">$${Number(col.currentPriceUsd || 0).toFixed(2)} USD</strong>
              ${hasOffer ? `<span class="col-pill is-expired">${this.escAttr(t('cols.activeOffer'))}</span>` : ''}
            </div>
          </div>
          <div class="vault-item-btns">
            <button type="button" class="vault-mini-btn" data-col-focus-btn="${this.escAttr(col.id)}">${this.escAttr(t('cols.viewPhotos'))}</button>
            <button type="button" class="vault-mini-btn secondary" data-col-open="${this.escAttr(col.id)}">${this.escAttr(t('cols.offer'))}</button>
          </div>
        </div>
      `;
    };

    const visibleSlice = filteredCols.slice(0, this.collectionsVisibleCount);

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="auth-card">
        <div class="auth-badge"><span class="jp-btn-ic">${this.ic('layers')}<span>${this.escAttr(t('cols.badge', { count: allCols.length }))}</span></span></div>
        <div class="auth-title">${this.escAttr(t('cols.title'))}</div>
        <div style="font-size:0.71rem;color:var(--md-text-secondary);line-height:1.38;">
          ${this.escAttr(t('cols.subtitle'))}
        </div>

        <button type="button" class="sub-fn-btn ${canCreate ? 'primary-md' : 'tonal-md'}" id="cols-new-btn" style="justify-content:center;">
          <span class="jp-btn-ic">${this.ic(canCreate ? 'layers' : 'lock', { size: 14 })}<span>${canCreate ? 'Crear / patrocinar CP o CC en el mosaico' : 'Crear CP / CC (exclusivo PP)'}</span></span>
        </button>

        <div class="tag-cloud" style="gap:5px;">
          <button type="button" class="pick-chip ${filterKey === 'all' ? 'active' : ''}" data-cols-filter="all">Todas (${allCols.length})</button>
          <button type="button" class="pick-chip ${filterKey === 'active' ? 'active' : ''}" data-cols-filter="active">Activas (${activeCount})</button>
          <button type="button" class="pick-chip ${filterKey === 'CP' ? 'active' : ''}" data-cols-filter="CP">CP (${cpCount})</button>
          <button type="button" class="pick-chip ${filterKey === 'CC' ? 'active' : ''}" data-cols-filter="CC">CC (${ccCount})</button>
        </div>

        <div class="vault-list col-infinite-list" id="cols-infinite-list">
          ${filteredCols.length === 0 ? `
            <div style="font-size:0.74rem;color:var(--md-text-secondary);padding:14px;text-align:center;background:#F8F9FA;border-radius:12px;">
              Aún no hay colecciones en este filtro.<br/>Los operadores verificados <strong>PP</strong> pueden seleccionar UF vírgenes en el mosaico para publicar conjuntos comerciales.
            </div>
          ` : visibleSlice.map(renderCollectionCardHtml).join('')}
        </div>

        <div style="display:flex;justify-content:flex-end;">
          <button type="button" class="sub-fn-btn" id="cols-close-btn" style="width:auto;padding:8px 14px;">Cerrar</button>
        </div>
      </div>
    `;

    this.floatingLayer.appendChild(stack);
    stack.querySelector('.auth-card')?.addEventListener('click', (e) => e.stopPropagation());

    const bindCollectionListEvents = (rootEl) => {
      rootEl.querySelectorAll('[data-col-open]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openCollectionDetail(btn.dataset.colOpen);
        });
      });
      rootEl.querySelectorAll('[data-col-focus-btn]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (btn.dataset.colFocusBtn) this.onFocusCollectionInMosaic?.(btn.dataset.colFocusBtn);
        });
      });
      rootEl.querySelectorAll('[data-col-focus]').forEach((row) => {
        row.addEventListener('click', (e) => {
          e.stopPropagation();
          if (row.dataset.colFocus) this.onFocusCollectionInMosaic?.(row.dataset.colFocus);
        });
      });
    };

    const listEl = stack.querySelector('#cols-infinite-list');
    if (listEl) {
      bindCollectionListEvents(listEl);
      listEl.addEventListener('scroll', () => {
        if (this.collectionsVisibleCount >= filteredCols.length) return;
        if (listEl.scrollTop + listEl.clientHeight >= listEl.scrollHeight - 60) {
          const prevCount = this.collectionsVisibleCount;
          this.collectionsVisibleCount = Math.min(filteredCols.length, prevCount + 20);
          const nextItems = filteredCols.slice(prevCount, this.collectionsVisibleCount);
          if (nextItems.length > 0) {
            const temp = document.createElement('div');
            temp.innerHTML = nextItems.map(renderCollectionCardHtml).join('');
            bindCollectionListEvents(temp);
            while (temp.firstChild) listEl.appendChild(temp.firstChild);
          }
        }
      });
    }

    stack.querySelectorAll('[data-cols-filter]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.collectionsFilter = btn.dataset.colsFilter || 'all';
        this.collectionsVisibleCount = 20;
        this.render();
      });
    });

    document.getElementById('cols-new-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!canCreate) {
        this.openProfileUpgrade('PP', 'Crear / patrocinar CP o CC');
        return;
      }
      this.close();
      this.onStartCollectionBuilder?.();
    });
    document.getElementById('cols-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  renderCollectionCreateOverlay() {
    const items = Array.isArray(this.pendingCollectionItems) ? this.pendingCollectionItems : [];
    const sponsorName = this.getProfileDisplayName();
    let licenseType = 'exclusiva';
    let curatorFeePct = 0;
    let econ = computeCollectionEconomics(items, { licenseType, sponsorOwnerKey: 'self:local', curatorFeePct });
    let customStartPrice = econ.referenceTotalUsd;
    const maxDays = econ.hasThirdPartyItems ? MAX_THIRD_PARTY_COLLECTION_DAYS : MAX_OWN_COLLECTION_DAYS;
    const defaultDays = econ.hasThirdPartyItems ? 15 : 30;

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    this.floatingLayer.appendChild(stack);

    const paint = () => {
      econ = computeCollectionEconomics(items, { licenseType, sponsorOwnerKey: 'self:local', curatorFeePct });
      const curTitle = stack.querySelector('#cc-title-input')?.value ?? (this.pendingCollectionSuggestedTitle || '');
      const curDesc = stack.querySelector('#cc-desc-input')?.value ?? '';
      const curDays = stack.querySelector('#cc-days-input')?.value ?? String(defaultDays);
      const curValla = stack.querySelector('#cc-valla-chk')?.checked ?? true;
      const floorText = econ.hasThirdPartyItems
        ? `Piso protegido ${Math.round(econ.floorPct * 100)}% ($${econ.protectedFloorUsd.toFixed(2)} USD)`
        : 'Sin piso protegido (100% tu galería · libre oferta y demanda)';
      const typeLabel = econ.kind === 'CC'
        ? 'CC · Colección Colectiva (múltiples galerías)'
        : (econ.isOwnGalleryOnly ? 'CP · Colección Personal (tu galería)' : 'CP · Colección Personal (galería externa)');

      stack.innerHTML = `
        <div class="auth-card">
          <div class="auth-badge"><span class="jp-btn-ic">${this.ic('layers')}<span>Publicar ${econ.kind} · Patrocinante ${this.userProfile}</span></span></div>
          <div class="auth-title">${typeLabel}</div>

          <div class="col-thumb-strip">
            ${items.slice(0, 12).map((it) => (it.thumbnailUrl || it.mediaUrl) ? `<img class="col-thumb-mini" src="${it.thumbnailUrl || it.mediaUrl}" alt="${this.escAttr(it.title || it.id)}" />` : '').join('')}
          </div>

          <details class="jp-tech-details">
            <summary>Ver desglose económico y reparto</summary>
            <div class="jp-tech-details-body">
              <div class="jp-kv-grid">
                <div>UF vírgenes: <strong>${items.length}</strong></div>
                <div>Singularidad S̄: <strong>${econ.avgSingularity.toFixed(2)}</strong></div>
                <div>Valor ref. (V_ref): <strong>$${econ.referenceTotalUsd.toFixed(2)}</strong></div>
                <div>Comisión din.: <strong>$${econ.previewSettlement.protocolCommissionUsd.toFixed(2)}</strong></div>
              </div>
              <div style="font-size:0.69rem;color:#0B57D0;font-weight:600;margin-top:3px;">${floorText}</div>
            </div>
          </details>

          <label style="font-size:0.71rem;font-weight:700;">Título del conjunto</label>
          <input id="cc-title-input" class="entry-input" type="text" placeholder="Ej. 60 tomas de Pastor Belga en parque" value="${this.escAttr(curTitle)}" />

          <label style="font-size:0.71rem;font-weight:700;">Descripción comercial / enfoque</label>
          <input id="cc-desc-input" class="entry-input" type="text" placeholder="Uso editorial, campaña o dataset curado" value="${this.escAttr(curDesc)}" />

          <div class="jp-kv-grid">
            <div>
              <label style="font-size:0.69rem;font-weight:700;display:block;margin-bottom:3px;">Modalidad licencia</label>
              <select id="cc-lic-select" class="entry-input" style="width:100%;">
                ${Object.entries(COLLECTION_LICENSE_LABELS).map(([k, lbl]) => `<option value="${k}" ${licenseType === k ? 'selected' : ''}>${lbl}</option>`).join('')}
              </select>
            </div>
            <div>
              <label style="font-size:0.69rem;font-weight:700;display:block;margin-bottom:3px;">Plazo (1–${maxDays} días)</label>
              <input id="cc-days-input" class="entry-input" type="number" min="1" max="${maxDays}" value="${this.escAttr(curDays)}" style="width:100%;" />
            </div>
          </div>

          ${econ.hasThirdPartyItems ? `
            <div>
              <label style="font-size:0.69rem;font-weight:700;display:block;margin-bottom:3px;">Honorario de curaduría PP (0%–15%): ${curatorFeePct}%</label>
              <input id="cc-curator-range" type="range" min="0" max="15" step="1" value="${curatorFeePct}" style="width:100%;" />
            </div>
          ` : ''}

          <div class="jp-section">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span class="jp-section-title">Precio de publicación</span>
              <strong style="font-size:0.9rem;color:#0B57D0;">$${customStartPrice.toFixed(2)} USD</strong>
            </div>
            <div class="col-neg-row">
              <button type="button" class="vault-mini-btn secondary" id="cc-step-down">−10%</button>
              <button type="button" class="vault-mini-btn secondary" id="cc-step-ref">Referencia</button>
              <button type="button" class="vault-mini-btn secondary" id="cc-step-up">+10%</button>
            </div>
          </div>

          <label class="auth-check-row" style="padding:7px 9px;">
            <input type="checkbox" id="cc-valla-chk" ${curValla ? 'checked' : ''} />
            <span><strong>Promocionar en Valla Comercial:</strong> rotará automáticamente según etiquetas atómicas del conjunto.</span>
          </label>

          <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
            <button type="button" class="sub-fn-btn" id="cc-back-mosaic" style="width:auto;padding:8px 12px;">Seguir eligiendo</button>
            <button type="button" class="sub-fn-btn primary-md" id="cc-publish-submit" style="flex:1;justify-content:center;">Publicar ${econ.kind}</button>
          </div>
        </div>
      `;

      stack.querySelector('.auth-card')?.addEventListener('click', (e) => e.stopPropagation());

      stack.querySelector('#cc-title-input')?.addEventListener('input', () => this.applyVisualGuideCue());
      stack.querySelector('#cc-lic-select')?.addEventListener('change', (e) => {
        licenseType = e.target.value;
        const nextEcon = computeCollectionEconomics(items, { licenseType, sponsorOwnerKey: 'self:local', curatorFeePct });
        customStartPrice = nextEcon.referenceTotalUsd;
        paint();
      });
      stack.querySelector('#cc-curator-range')?.addEventListener('input', (e) => {
        curatorFeePct = Number(e.target.value) || 0;
        paint();
      });
      stack.querySelector('#cc-step-down')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const res = computeNextNegotiationAmount(customStartPrice, 'down', {
          protectedFloorUsd: econ.hasThirdPartyItems ? econ.protectedFloorUsd : 0
        });
        if (!res.allowed) {
          this.onShowToast?.(res.reason);
          return;
        }
        customStartPrice = res.amountUsd;
        paint();
      });
      stack.querySelector('#cc-step-up')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const res = computeNextNegotiationAmount(customStartPrice, 'up', {
          protectedFloorUsd: econ.hasThirdPartyItems ? econ.protectedFloorUsd : 0
        });
        customStartPrice = res.amountUsd;
        paint();
      });
      stack.querySelector('#cc-step-ref')?.addEventListener('click', (e) => {
        e.stopPropagation();
        customStartPrice = econ.referenceTotalUsd;
        paint();
      });
      stack.querySelector('#cc-back-mosaic')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.close();
      });
      stack.querySelector('#cc-publish-submit')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const title = stack.querySelector('#cc-title-input')?.value || '';
        const description = stack.querySelector('#cc-desc-input')?.value || '';
        const durationDays = Number(stack.querySelector('#cc-days-input')?.value || defaultDays);
        const promoteInBillboard = Boolean(stack.querySelector('#cc-valla-chk')?.checked);
        const created = createCommercialCollection({
          title,
          description,
          items,
          sponsorId: this.userProfile,
          sponsorName,
          sponsorOwnerKey: 'self:local',
          sponsorNodeId: this.state.localNodeId || '',
          durationDays,
          licenseType,
          initialPriceUsd: customStartPrice,
          promoteInBillboard,
          curatorFeePct
        });
        if (!created.ok) {
          this.onShowToast?.(created.error || 'No se pudo publicar la colección');
          return;
        }
        this.pendingCollectionItems = [];
        this.pendingCollectionSuggestedTitle = '';
        this.onCollectionsUpdated?.(created.collection);
        this.onShowToast?.(`${created.collection.kind} ${created.collection.id} publicada · notificaciones enviadas`);
        this.openCollectionDetail(created.collection.id);
      });
    };

    paint();
  }

  renderCollectionDetailOverlay() {
    const liveThumbById = new Map();
    for (const it of (this.state.allItems || [])) {
      const u = it?.thumbnailUrl || it?.mediaUrl || '';
      if (it?.id && u) liveThumbById.set(it.id, u);
    }
    const collections = loadCommercialCollections();
    const col = collections.find((c) => c?.id === this.activeCollectionId) || collections[0] || null;
    if (!col) {
      this.openCollections();
      return;
    }
    this.activeCollectionId = col.id;
    const isCreatorOfCollection = isCollectionOwnedByNode(col, this.state.localNodeId);
    const isTestMode = isProfileTestModeEnabled();
    const canActAsSponsor = isCreatorOfCollection || ((this.userProfile === 'PP' || canAccessMasterCounter()) && Boolean(col.isSeedGuide));
    const canActAsBuyer = !isCreatorOfCollection || isTestMode;
    const daysLeft = col.status === 'active'
      ? Math.max(0, Math.ceil((Number(col.expiresAtMs || 0) - Date.now()) / 86400000))
      : 0;
    const fakeItems = (col.itemSnapshots || []).map((s) => ({
      id: s.id,
      ownerId: s.ownerKey,
      vfUsd: s.vfUsd,
      singularity: s.singularity
    }));
    const econ = computeCollectionEconomics(fakeItems, {
      licenseType: col.licenseType,
      sponsorOwnerKey: col.sponsorOwnerKey,
      curatorFeePct: col.curatorFeePct
    });
    const previewSplit = col.settlement || econ.computeSettlement(col.currentPriceUsd);
    const pendingOffer = col.negotiation?.pendingOffer || null;
    const floorLabel = col.hasThirdPartyItems
      ? `Piso protegido ${Math.round(Number(col.floorPct || 0) * 100)}% ($${Number(col.protectedFloorUsd || 0).toFixed(2)} USD)`
      : 'Galería propia del PP · sin piso protegido (libre oferta y demanda)';

    const downPreview = computeNextNegotiationAmount(
      pendingOffer?.amountUsd || col.currentPriceUsd,
      'down',
      { protectedFloorUsd: col.hasThirdPartyItems ? col.protectedFloorUsd : 0 }
    );
    const upPreview = computeNextNegotiationAmount(
      pendingOffer?.amountUsd || col.currentPriceUsd,
      'up',
      { protectedFloorUsd: col.hasThirdPartyItems ? col.protectedFloorUsd : 0 }
    );

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    stack.innerHTML = `
      <div class="auth-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <span class="col-pill ${col.kind === 'CC' ? 'is-cc' : 'is-cp'}">${col.kind === 'CC' ? 'CC Colectiva' : (col.isOwnGalleryOnly ? 'CP Propia' : 'CP Tercero')} · ${this.escAttr(col.id)}</span>
          <span style="display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap;">
            ${col.isSeedGuide ? '<span class="col-pill" style="background:#F1F3F4;color:#5F6368;">Ejemplo UFI</span>' : ''}
            <span class="col-pill ${col.status === 'sold' ? 'is-sold' : (col.status === 'expired' ? 'is-expired' : '')}">
              ${col.status === 'sold' ? 'Vendida' : (col.status === 'expired' ? 'Vencida' : `${daysLeft} días restantes`)}
            </span>
          </span>
        </div>

        <div class="auth-title">${this.escAttr(col.title)}</div>
        ${col.description ? `<div style="font-size:0.71rem;color:var(--md-text-secondary);">${this.escAttr(col.description)}</div>` : ''}

        <div class="col-thumb-strip">
          ${(col.itemSnapshots || []).slice(0, 16).map((s) => {
            const src = liveThumbById.get(s.id) || s.thumbnailUrl || '';
            return src ? `<img class="col-thumb-mini" src="${src}" alt="${this.escAttr(s.title)}" />` : '';
          }).join('')}
        </div>

        <div class="jp-section">
          <div class="jp-kv-grid">
            <div>Organiza: <strong>${this.escAttr(col.sponsorName)}</strong></div>
            <div>Fotos: <strong>${col.iduIds?.length || 0}</strong></div>
            <div>Precio actual: <strong>$${Number(col.currentPriceUsd || 0).toFixed(2)} USD</strong></div>
            <div>Licencia: <strong>${this.escAttr(COLLECTION_LICENSE_LABELS[col.licenseType] || col.licenseType)}</strong></div>
          </div>
        </div>

        ${col.status === 'active' ? `
          <div class="jp-section">
            <div class="jp-section-title">${canActAsSponsor && !canActAsBuyer ? 'Gestión de tu colección' : 'Ofertar o comprar'}</div>
            ${pendingOffer ? `
              <div style="font-size:0.71rem;background:#FEF7E0;color:#78350F;border:1px solid #F59E0B;border-radius:9px;padding:6px 8px;">
                Oferta activa de <strong>${this.escAttr(pendingOffer.buyerName)}</strong>: <strong>$${Number(pendingOffer.amountUsd).toFixed(2)} USD</strong>
              </div>
            ` : ''}
            ${canActAsBuyer ? `
              <div class="col-neg-row">
                <button type="button" class="vault-mini-btn secondary" id="col-offer-down" ${downPreview.allowed ? '' : 'disabled'}>Bajar 10% ($${downPreview.attemptedUsd.toFixed(2)})</button>
                <button type="button" class="vault-mini-btn secondary" id="col-offer-up">Subir 10% ($${upPreview.amountUsd.toFixed(2)})</button>
                <button type="button" class="vault-mini-btn" id="col-buy-now">Comprar ahora ($${Number(col.currentPriceUsd).toFixed(2)})</button>
              </div>
            ` : `
              <div style="font-size:0.69rem;color:var(--md-text-secondary);background:#F8FAFC;border:1px solid var(--md-outline-variant,#E2E8F0);border-radius:8px;padding:6px 8px;line-height:1.35;">
                Eres el organizador de esta colección. Los botones de oferta y compra solo aparecen a otros usuarios; aquí gestionas el precio y las ofertas recibidas.
              </div>
            `}
            ${canActAsSponsor ? `
              <div style="font-size:0.68rem;font-weight:700;color:var(--md-text-secondary);margin-top:4px;">Respuesta del patrocinante PP:</div>
              <div class="col-neg-row">
                ${pendingOffer ? '<button type="button" class="vault-mini-btn" id="col-pp-accept">Aceptar oferta</button>' : ''}
                ${pendingOffer ? '<button type="button" class="vault-mini-btn secondary" id="col-pp-reject">Rechazar</button>' : ''}
                <button type="button" class="vault-mini-btn secondary" id="col-pp-counter-down" ${downPreview.allowed ? '' : 'disabled'}>Contraoferta −10%</button>
                <button type="button" class="vault-mini-btn secondary" id="col-pp-counter-up">Contraoferta +10%</button>
                <button type="button" class="vault-mini-btn secondary" id="col-pp-reset-ref">Restaurar ref.</button>
              </div>
            ` : ''}
            ${this.pendingConfirm?.kind === 'collection' && this.pendingConfirm.collectionId === col.id ? `
              <div class="jp-confirm-box ${this.pendingConfirm.tone === 'accept' ? 'is-accept' : ''}" id="col-confirm-box">
                <div class="jp-confirm-title">${this.escAttr(this.pendingConfirm.title)}</div>
                <div class="jp-confirm-summary">${this.escAttr(this.pendingConfirm.summaryLine)}</div>
                <div class="jp-confirm-note">${this.escAttr(this.pendingConfirm.rightsLine)}</div>
                <div class="jp-confirm-note">${this.escAttr(this.pendingConfirm.billingNote)}</div>
                <div class="jp-confirm-actions">
                  <button type="button" class="vault-mini-btn secondary" id="col-confirm-cancel">${this.escAttr(this.pendingConfirm.cancelLabel)}</button>
                  <button type="button" class="vault-mini-btn jp-confirm-exec" id="col-confirm-exec">${this.escAttr(this.pendingConfirm.confirmLabel)}</button>
                </div>
              </div>
            ` : ''}
          </div>
        ` : ''}

        <details class="jp-tech-details">
          <summary>Ver desglose económico y reparto</summary>
          <div class="jp-tech-details-body">
            <div class="jp-kv-grid">
              <div>Valor ref.: <strong>$${Number(col.referenceTotalUsd || 0).toFixed(2)} USD</strong></div>
              <div>Singularidad S̄: <strong>${Number(col.avgSingularity || 0).toFixed(2)}</strong></div>
              <div>Bruto: <strong>$${Number(previewSplit.grossUsd || 0).toFixed(2)}</strong></div>
              <div>Comisión dinámica: <strong>$${Number(previewSplit.protocolCommissionUsd || 0).toFixed(2)}</strong></div>
              <div>Curaduría PP (${previewSplit.curatorFeePct || 0}%): <strong>$${Number(previewSplit.curatorFeeUsd || 0).toFixed(2)}</strong></div>
              <div>Neto autores: <strong>$${Number(previewSplit.authorsNetUsd || 0).toFixed(2)}</strong></div>
            </div>
            <div style="font-size:0.68rem;color:#0B57D0;font-weight:600;">${floorLabel}</div>
            <div style="font-size:0.67rem;color:var(--md-text-secondary);">
              Reparto proporcional por VF: ${(previewSplit.authorPayouts || []).map((p) => `${p.ownerKey === col.sponsorOwnerKey ? 'PP' : this.escAttr(p.ownerKey)} (${p.itemCount} UF · ${p.sharePct}% = $${p.amountUsd.toFixed(2)})`).join(' · ')}
            </div>
          </div>
        </details>

        <div class="jp-section">
          <div class="jp-section-title">Historial de negociación</div>
          <div class="col-round-list">
            ${(col.negotiation?.rounds || []).slice().reverse().map((r) => `
              <div class="col-round-row">
                <span><strong>${this.escAttr(r.role)}</strong> · ${this.escAttr(r.actor)} (${this.escAttr(r.action)})</span>
                <strong>$${Number(r.amountUsd || 0).toFixed(2)}</strong>
              </div>
            `).join('')}
          </div>
        </div>

        <button type="button" class="sub-fn-btn tonal-md" id="col-view-mosaic" style="justify-content:center;">
          <span class="jp-btn-ic">${this.ic('globe', { size: 13 })}<span>Ver conjunto en el mosaico (${col.iduIds?.length || 0} UF)</span></span>
        </button>

        <div style="display:flex;gap:6px;justify-content:space-between;">
          <button type="button" class="sub-fn-btn" id="col-back-list" style="width:auto;padding:8px 12px;">Todas las colecciones</button>
          <button type="button" class="sub-fn-btn" id="col-close-btn" style="width:auto;padding:8px 14px;">Cerrar</button>
        </div>
      </div>
    `;

    this.floatingLayer.appendChild(stack);
    stack.querySelector('.auth-card')?.addEventListener('click', (e) => e.stopPropagation());

    const buyerLabel = `${this.getProfileDisplayName()} (${this.userProfile})`;
    const refreshAfterAction = (updatedCol = col) => {
      this.onCollectionsUpdated?.(updatedCol);
      this.onSyncNotifFab?.();
      this.render();
    };

    const openColConfirm = (spec) => {
      if (!spec) return;
      this.pendingConfirm = spec;
      this.render();
      document.getElementById('col-confirm-box')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };

    document.getElementById('col-offer-down')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openColConfirm(buildCollectionActionConfirmation({
        action: 'offer_down',
        collection: col,
        amountUsd: downPreview.attemptedUsd
      }));
    });
    document.getElementById('col-offer-up')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openColConfirm(buildCollectionActionConfirmation({
        action: 'offer_up',
        collection: col,
        amountUsd: upPreview.amountUsd
      }));
    });
    document.getElementById('col-buy-now')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openColConfirm(buildCollectionActionConfirmation({
        action: 'buy',
        collection: col,
        amountUsd: col.currentPriceUsd
      }));
    });

    document.getElementById('col-pp-accept')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openColConfirm(buildCollectionActionConfirmation({
        action: 'accept',
        collection: col,
        amountUsd: pendingOffer?.amountUsd || col.currentPriceUsd,
        buyerName: pendingOffer?.buyerName || 'Comprador UFI'
      }));
    });

    document.getElementById('col-confirm-cancel')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.pendingConfirm = null;
      this.render();
    });
    document.getElementById('col-confirm-exec')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      const pending = this.pendingConfirm;
      if (!pending || pending.kind !== 'collection' || pending.collectionId !== col.id) return;
      this.pendingConfirm = null;

      if (pending.action === 'buy') {
        const grossUsd = Number(col.currentPriceUsd || 0);
        if (!col.isSeedGuide && grossUsd > 0) {
          const resolveNode = (key) => {
            const raw = String(key || '').trim();
            const m = raw.match(/node-[a-f0-9]{14}/i);
            if (m) return `NODE-${m[0].slice(5).toLowerCase()}`;
            if ((raw === 'self:local' || raw === col.sponsorOwnerKey) && /^NODE-[a-f0-9]{14}$/i.test(col.sponsorNodeId || '')) {
              return `NODE-${col.sponsorNodeId.slice(5).toLowerCase()}`;
            }
            return '';
          };
          const sponsorNode = /^NODE-[a-f0-9]{14}$/i.test(col.sponsorNodeId || '')
            ? `NODE-${col.sponsorNodeId.slice(5).toLowerCase()}`
            : '';
          const payouts = [];
          const snapItems = Array.isArray(col.itemSnapshots) ? col.itemSnapshots : [];
          const totalRef = snapItems.reduce((s, it) => s + Math.max(0, Number(it?.vfUsd || 0)), 0);
          const netPool = Math.max(0, Math.round((grossUsd - computeMarginalProtocolCommission(grossUsd)) * 10000) / 10000);
          if (snapItems.length > 0 && totalRef > 0) {
            const byNode = new Map();
            for (const s of snapItems) {
              const target = resolveNode(s.ownerKey) || sponsorNode;
              if (!target) continue;
              const share = Math.max(0, Number(s.vfUsd || 0)) / totalRef;
              byNode.set(target, (byNode.get(target) || 0) + netPool * share);
            }
            for (const [nodeId, amt] of byNode.entries()) {
              if (amt > 0) payouts.push({ nodeId, amountUsd: Math.round(amt * 10000) / 10000 });
            }
          } else if (sponsorNode && netPool > 0) {
            payouts.push({ nodeId: sponsorNode, amountUsd: netPool });
          }
          const spendRes = await paymentService.spendBalance({
            amountUsd: grossUsd,
            purpose: 'collection_purchase',
            referenceId: col.id,
            title: col.title || col.id,
            payouts
          });
          if (!spendRes?.success) {
            if (spendRes?.error === 'insufficient_pp_balance') {
              this.onShowToast?.(`Saldo PP insuficiente ($${Number(spendRes.availableUsd || 0).toFixed(2)} USD). Recarga para comprar.`);
              this.commercialTab = 'topup';
              this.open('commercial');
            } else {
              this.onShowToast?.(spendRes?.error || 'No se pudo debitar la compra en saldo PP');
              this.render();
            }
            return;
          }
        }
        const res = completeCollectionSale(col.id, { buyerName: buyerLabel, finalPriceUsd: col.currentPriceUsd });
        if (!res.ok) { this.onShowToast?.(res.error); this.render(); return; }
        this.onShowToast?.(`Conjunto adquirido por $${res.settlement.grossUsd.toFixed(2)} USD · reparto liquidado`);
        refreshAfterAction(res.collection || col);
        return;
      }
      if (pending.action === 'accept') {
        const res = respondToCollectionOffer(col.id, { action: 'accept', sponsorName: this.getProfileDisplayName() });
        if (!res.ok) { this.onShowToast?.(res.error); this.render(); return; }
        this.onShowToast?.('Oferta aceptada · conjunto vendido y liquidado');
        refreshAfterAction(res.collection || col);
        return;
      }
      if (pending.action === 'offer_down' || pending.action === 'offer_up') {
        const direction = pending.action === 'offer_up' ? 'up' : 'down';
        const res = submitCollectionOffer(col.id, { buyerName: buyerLabel, direction });
        if (!res.ok) { this.onShowToast?.(res.error); this.render(); return; }
        this.onShowToast?.(direction === 'down'
          ? `Oferta enviada: $${res.offeredUsd.toFixed(2)} USD (notificado a involucrados)`
          : `Oferta enviada: $${res.offeredUsd.toFixed(2)} USD`);
        refreshAfterAction(res.collection || col);
      }
    });

    document.getElementById('col-pp-reject')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.pendingConfirm = null;
      const res = respondToCollectionOffer(col.id, { action: 'reject', sponsorName: this.getProfileDisplayName() });
      if (!res.ok) { this.onShowToast?.(res.error); return; }
      this.onShowToast?.('Oferta rechazada');
      refreshAfterAction(res.collection || col);
    });
    document.getElementById('col-pp-counter-down')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.pendingConfirm = null;
      const res = respondToCollectionOffer(col.id, { action: 'counter_down', sponsorName: this.getProfileDisplayName() });
      if (!res.ok) { this.onShowToast?.(res.error); return; }
      this.onShowToast?.(`Contraoferta −10% enviada ($${res.collection.currentPriceUsd.toFixed(2)})`);
      refreshAfterAction(res.collection || col);
    });
    document.getElementById('col-pp-counter-up')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.pendingConfirm = null;
      const res = respondToCollectionOffer(col.id, { action: 'counter_up', sponsorName: this.getProfileDisplayName() });
      if (!res.ok) { this.onShowToast?.(res.error); return; }
      this.onShowToast?.(`Contraoferta +10% enviada ($${res.collection.currentPriceUsd.toFixed(2)})`);
      refreshAfterAction(res.collection || col);
    });
    document.getElementById('col-pp-reset-ref')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.pendingConfirm = null;
      const res = respondToCollectionOffer(col.id, { action: 'reset_ref', sponsorName: this.getProfileDisplayName() });
      if (!res.ok) { this.onShowToast?.(res.error); return; }
      this.onShowToast?.('Precio restaurado al valor referencial');
      refreshAfterAction(res.collection || col);
    });

    document.getElementById('col-view-mosaic')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onFocusCollectionInMosaic?.(col.id);
    });
    document.getElementById('col-back-list')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openCollections();
    });
    document.getElementById('col-close-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
  }

  renderDateRangeOverlay() {
    const initial = normalizeDateFilter(this.state.dateFilter || DEFAULT_DATE_FILTER);
    const todayKey = toLocalDateKey(new Date());
    let draftFrom = initial.from || todayKey;
    let draftTo = initial.to || todayKey;
    let draftOrder = initial.order || 'oldest';

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    const card = document.createElement('div');
    card.className = 'jp-detail-card';
    card.addEventListener('click', (e) => e.stopPropagation());
    stack.appendChild(card);
    this.floatingLayer.appendChild(stack);

    const catalog = Array.isArray(this.state.allItems) ? this.state.allItems : [];

    const paint = () => {
      const previewFilter = normalizeDateFilter({
        mode: 'range',
        from: draftFrom,
        to: draftTo,
        order: draftOrder
      });
      const matchCount = catalog.filter((it) => it && matchesDateFilter(it, previewFilter)).length;

      card.innerHTML = `
        <div class="auth-badge">Seguimiento cronológico · Rango preciso</div>
        <div class="auth-title" style="font-size:0.95rem;">Filtro por rango de fechas</div>
        <div style="font-size:0.72rem;color:var(--md-text-secondary);line-height:1.4;">
          Ideal para registro de avance de obra, seguimiento clínico o estudios ambientales. Filtro estricto sobre la fecha real de cada UF.
        </div>

        <div class="jp-kv-grid" style="margin-top:6px;">
          <div>
            <label style="font-size:0.69rem;font-weight:700;display:block;margin-bottom:3px;">Desde</label>
            <input id="dr-from-input" class="entry-input" type="date" value="${this.escAttr(draftFrom)}" style="width:100%;" />
          </div>
          <div>
            <label style="font-size:0.69rem;font-weight:700;display:block;margin-bottom:3px;">Hasta</label>
            <input id="dr-to-input" class="entry-input" type="date" value="${this.escAttr(draftTo)}" style="width:100%;" />
          </div>
        </div>

        <div style="margin-top:6px;">
          <div style="font-size:0.69rem;font-weight:700;margin-bottom:4px;color:var(--md-text-primary);">Atajos rápidos</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="vault-mini-btn secondary" id="dr-preset-month">Este mes</button>
            <button type="button" class="vault-mini-btn secondary" id="dr-preset-prev-month">Mes anterior</button>
            <button type="button" class="vault-mini-btn secondary" id="dr-preset-6m">Últimos 6 meses</button>
          </div>
        </div>

        <div style="margin-top:6px;">
          <div style="font-size:0.69rem;font-weight:700;margin-bottom:4px;color:var(--md-text-primary);">Orden cronológico en el mosaico</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button type="button" class="sub-fn-btn ${draftOrder === 'oldest' ? 'primary-md' : 'tonal-md'}" id="dr-order-oldest" style="justify-content:center;font-size:0.71rem;padding:7px 6px;">Antiguo → Reciente (Evolución)</button>
            <button type="button" class="sub-fn-btn ${draftOrder === 'newest' ? 'primary-md' : 'tonal-md'}" id="dr-order-newest" style="justify-content:center;font-size:0.71rem;padding:7px 6px;">Reciente → Antiguo</button>
          </div>
        </div>

        <div class="jp-section" style="margin-top:6px;">
          <div style="font-size:0.73rem;font-weight:700;color:${matchCount > 0 ? '#0B57D0' : '#B45309'};">
            ${matchCount} UF coinciden entre ${this.escAttr(previewFilter.from || 'inicio')} y ${this.escAttr(previewFilter.to || 'hoy')}
          </div>
        </div>

        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px;flex-wrap:wrap;">
          <button type="button" class="sub-fn-btn" id="dr-reset-btn" style="width:auto;padding:8px 12px;">Restablecer (Todo)</button>
          <button type="button" class="sub-fn-btn" id="dr-close-btn" style="width:auto;padding:8px 12px;">Cerrar</button>
          <button type="button" class="sub-fn-btn primary-md" id="dr-apply-btn" style="width:auto;padding:8px 14px;">Aplicar al mosaico</button>
        </div>
      `;

      const fromInp = stack.querySelector('#dr-from-input');
      const toInp = stack.querySelector('#dr-to-input');
      fromInp?.addEventListener('change', (e) => {
        draftFrom = String(e.target.value || '').trim();
        paint();
      });
      toInp?.addEventListener('change', (e) => {
        draftTo = String(e.target.value || '').trim();
        paint();
      });
      stack.querySelector('#dr-preset-month')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const now = new Date();
        draftFrom = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
        draftTo = toLocalDateKey(now);
        paint();
      });
      stack.querySelector('#dr-preset-prev-month')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const now = new Date();
        const startPrev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const endPrev = new Date(now.getFullYear(), now.getMonth(), 0);
        draftFrom = toLocalDateKey(startPrev);
        draftTo = toLocalDateKey(endPrev);
        paint();
      });
      stack.querySelector('#dr-preset-6m')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const now = new Date();
        const start6m = new Date(now.getTime());
        start6m.setMonth(start6m.getMonth() - 6);
        draftFrom = toLocalDateKey(start6m);
        draftTo = toLocalDateKey(now);
        paint();
      });
      stack.querySelector('#dr-order-oldest')?.addEventListener('click', (e) => {
        e.stopPropagation();
        draftOrder = 'oldest';
        paint();
      });
      stack.querySelector('#dr-order-newest')?.addEventListener('click', (e) => {
        e.stopPropagation();
        draftOrder = 'newest';
        paint();
      });
      stack.querySelector('#dr-apply-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        const finalFilter = normalizeDateFilter({
          mode: 'range',
          from: draftFrom,
          to: draftTo,
          order: draftOrder
        });
        if (!isDateFilterActive(finalFilter)) {
          this.onShowToast?.('Indica al menos una fecha Desde o Hasta');
          return;
        }
        this.onSetDateFilter?.(finalFilter);
        this.close();
      });
      stack.querySelector('#dr-reset-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onSetDateFilter?.({ ...DEFAULT_DATE_FILTER });
        this.close();
      });
      stack.querySelector('#dr-close-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.close();
      });
      this.applyVisualGuideCue();
    };

    paint();
  }

  renderCertificateOverlay() {
    const access = evaluateFeatureAccess(this.userProfile, 'iduCertificates');
    if (!access.allowed) {
      this.openProfileUpgrade('PP', access.label || 'Certificados criptográficos de autenticidad IDU');
      return;
    }

    const catalog = (Array.isArray(this.state.allItems) ? this.state.allItems : [])
      .filter((it) => it && (it.id || it.iduId) && !String(it.thumbnailUrl || '').startsWith('data:image/svg+xml'));
    let selectedItem = this.currentCardItem || catalog[0] || null;
    let activeCert = null;

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';
    const card = document.createElement('div');
    card.className = 'jp-detail-card';
    card.addEventListener('click', (e) => e.stopPropagation());
    stack.appendChild(card);
    this.floatingLayer.appendChild(stack);

    const renderBody = async () => {
      if (!selectedItem) {
        card.innerHTML = `
          <div class="auth-badge">Certificado de Autenticidad UF / IDU (PP)</div>
          <div class="auth-title" style="font-size:0.95rem;">Sin UF disponible para certificar</div>
          <div style="display:flex;justify-content:flex-end;margin-top:8px;">
            <button type="button" class="sub-fn-btn" id="cert-close-btn" style="width:auto;padding:8px 14px;">Cerrar</button>
          </div>
        `;
        stack.querySelector('#cert-close-btn')?.addEventListener('click', (e) => { e.stopPropagation(); this.close(); });
        return;
      }

      card.innerHTML = `
        <div class="auth-badge">Certificado Criptográfico UF / IDU · Perfil PP</div>
        <div class="auth-title" style="font-size:0.95rem;">${this.escAttr(formatDisplayTitle(selectedItem, { fallback: selectedItem.id, maxLen: 52 }))}</div>
        <div style="font-size:0.74rem;color:var(--md-text-secondary);padding:10px 0;">Firmando con ECDSA P-256 + SHA-256…</div>
      `;

      activeCert = await issueSignedIduCertificate(selectedItem, {
        issuerProfile: this.userProfile,
        issuerName: this.getProfileDisplayName()
      });
      const sf = activeCert.signedFicha;
      const q = activeCert.qualityTier;
      const warn = activeCert.warningMeta;
      const thumb = selectedItem.thumbnailUrl || selectedItem.mediaUrl || '';
      const selectableList = catalog.slice(0, 60);

      card.innerHTML = `
        <div class="auth-badge" style="display:inline-flex;align-items:center;gap:6px;">
          ${this.ic('shield', { size: 13 })}<span>Certificado de autenticidad</span>
        </div>
        <div class="auth-title" style="font-size:0.95rem;">${this.escAttr(sf.title || sf.idu)}</div>

        <div style="margin:6px 0;">
          <label style="font-size:0.69rem;font-weight:700;display:block;margin-bottom:3px;">Seleccionar UF del catálogo</label>
          <select id="cert-item-select" class="entry-input" style="width:100%;">
            ${selectableList.map((it) => `<option value="${this.escAttr(it.id)}" ${it.id === selectedItem.id ? 'selected' : ''}>${this.escAttr((it.title || it.id).slice(0, 42))} · ${this.escAttr(it.id.slice(0, 18))}</option>`).join('')}
          </select>
        </div>

        <div style="background:${activeCert.verified ? '#E6F4EA' : '#FCE8E6'};border:1px solid ${activeCert.verified ? '#137333' : '#C5221F'};color:${activeCert.verified ? '#137333' : '#C5221F'};border-radius:10px;padding:7px 9px;font-size:0.73rem;font-weight:700;display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span>${activeCert.verified ? 'Firma ECDSA P-256 verificada · Integridad confirmada' : `Firma inválida (${this.escAttr(activeCert.verificationReason)})`}</span>
          <span>${this.escAttr(activeCert.certificateId)}</span>
        </div>

        <div class="jp-section" style="margin-top:6px;">
          <div style="display:flex;gap:10px;align-items:center;">
            ${thumb ? `<img src="${this.escAttr(thumb)}" alt="" style="width:68px;height:68px;object-fit:cover;border-radius:10px;border:1px solid var(--md-outline);flex-shrink:0;" />` : ''}
            <div style="font-size:0.71rem;line-height:1.4;min-width:0;">
              <div><strong>IDU:</strong> <code>${this.escAttr(sf.idu)}</code></div>
              <div style="display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin-top:3px;">
                <span style="background:${q.color};color:#FFFFFF;font-weight:700;padding:1px 7px;border-radius:999px;">${q.tier}</span>
                ${warn
                  ? `<span style="background:${warn.pillBg};color:${warn.pillText};font-weight:700;padding:1px 7px;border-radius:999px;">${this.escAttr(warn.shortPill)}</span>`
                  : `<span style="background:#E6F4EA;color:#137333;font-weight:700;padding:1px 7px;border-radius:999px;">Fotografía real</span>`}
                <span><strong>${this.escAttr(activeCert.dimensionsLine)}</strong></span>
              </div>
              <div style="margin-top:3px;"><strong>Ω:</strong> ${Number(sf.omega || 0).toFixed(4)} · <strong>VF:</strong> $${Number(sf.vfUsd || 0).toFixed(2)} USD · <strong>geoExact:</strong> <code>null</code></div>
            </div>
          </div>
        </div>

        <details class="jp-tech-details">
          <summary>Ver datos criptográficos (ECDSA P-256)</summary>
          <div class="jp-tech-details-body">
            <div class="jp-kv-grid">
              <div>Nodo emisor: <strong>${this.escAttr(sf.nodeId)}</strong></div>
              <div>Emitido (UTC): <strong>${this.escAttr(String(sf.issuedAt || '').slice(0, 19).replace('T', ' '))}</strong></div>
              <div>Huella H_orig: <code>${this.escAttr(String(sf.fileHash || 'local').slice(0, 16))}…</code></div>
              <div>Hash Ficha: <code>${this.escAttr(String(sf.fichaHash || '').slice(0, 16))}…</code></div>
            </div>
            <div style="font-size:0.67rem;color:var(--md-text-secondary);margin-top:2px;word-break:break-all;">
              <strong>Firma ECDSA:</strong> <code>${this.escAttr(String(sf.signature || '').slice(0, 56))}…</code>
            </div>
          </div>
        </details>

        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin-top:6px;">
          <button type="button" class="sub-fn-btn primary-md" id="cert-dl-png" style="justify-content:center;font-size:0.71rem;padding:8px 6px;">Descargar imagen</button>
          <button type="button" class="sub-fn-btn tonal-md" id="cert-dl-json" style="justify-content:center;font-size:0.71rem;padding:8px 6px;">Comprobante JSON</button>
          <button type="button" class="sub-fn-btn" id="cert-copy-json" style="justify-content:center;font-size:0.71rem;padding:8px 6px;">Copiar JSON</button>
        </div>

        <details id="cert-verify-details" style="margin-top:7px;background:var(--md-surface-variant);border:1px solid var(--md-outline);border-radius:10px;padding:7px 9px;font-size:0.71rem;">
          <summary style="cursor:pointer;font-weight:700;">Verificar certificado JSON externo</summary>
          <textarea id="cert-verify-input" class="entry-input" rows="3" placeholder="Pega aquí el JSON firmado de un certificado o ficha portable…" style="width:100%;margin-top:6px;font-size:0.68rem;font-family:Consolas,monospace;"></textarea>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:5px;">
            <button type="button" class="vault-mini-btn" id="cert-verify-btn">Verificar firma ECDSA</button>
            <span id="cert-verify-result" style="font-size:0.70rem;font-weight:700;"></span>
          </div>
        </details>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;padding-top:6px;border-top:1px solid var(--md-outline-subtle);">
          <span style="font-size:0.65rem;color:var(--md-text-secondary);">Un desarrollo del ${this.escAttr(CIP_DEVELOPED_BY)}</span>
          <button type="button" class="sub-fn-btn" id="cert-close-btn" style="width:auto;padding:7px 14px;">Cerrar</button>
        </div>
      `;

      stack.querySelector('#cert-item-select')?.addEventListener('change', (e) => {
        const nextId = e.target.value;
        const found = catalog.find((it) => it.id === nextId);
        if (found) {
          selectedItem = found;
          this.currentCardItem = found;
          renderBody();
        }
      });

      stack.querySelector('#cert-dl-png')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        await downloadSignedCertificatePng(activeCert, thumb);
        this.onShowToast?.(`Certificado PNG descargado (${activeCert.certificateId})`);
      });

      stack.querySelector('#cert-dl-json')?.addEventListener('click', (e) => {
        e.stopPropagation();
        downloadSignedCertificateJson(activeCert);
        this.onShowToast?.(`JSON firmado descargado (${activeCert.certificateId})`);
      });

      stack.querySelector('#cert-copy-json')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        const jsonTxt = JSON.stringify({
          certificateId: activeCert.certificateId,
          developedBy: activeCert.developedBy,
          issuerProfile: activeCert.issuerProfile,
          signedFicha: activeCert.signedFicha
        }, null, 2);
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(jsonTxt);
            this.onShowToast?.('JSON del certificado copiado al portapapeles');
            return;
          }
        } catch {}
        this.onShowToast?.('Usa "JSON firmado" para descargar el certificado');
      });

      stack.querySelector('#cert-verify-details')?.addEventListener('toggle', () => this.applyVisualGuideCue());
      stack.querySelector('#cert-verify-input')?.addEventListener('input', () => this.applyVisualGuideCue());
      stack.querySelector('#cert-verify-btn')?.addEventListener('click', async (e) => {
        e.stopPropagation();
        const rawText = stack.querySelector('#cert-verify-input')?.value || '';
        const resEl = stack.querySelector('#cert-verify-result');
        const check = await verifySignedCertificateBundle(rawText);
        if (!resEl) return;
        if (check.valid) {
          resEl.style.color = '#137333';
          resEl.textContent = `Válida · IDU ${String(check.idu || '').slice(0, 18)}… (${check.nodeId || 'nodo'})`;
        } else {
          resEl.style.color = '#C5221F';
          resEl.textContent = `Inválida / alterada (${check.reason})`;
        }
      });

      stack.querySelector('#cert-close-btn')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.close();
      });
    };

    renderBody();
  }

  /**
   * Plano A · Analítica de Usuario (`PI`/`PE`/`PP`) — 100 % trilingüe (`ES/EN/PT`).
   * Privacidad estricta: `geoExact: null`, sin conteos bajos globales ni rastreadores.
   */
  renderAnalyticsOverlay() {
    const lang = getLang();
    const tab = this.analyticsTab || 'portfolio';
    const ownNodeId = String(this.state.localNodeId || '').trim();
    const allItems = Array.isArray(this.state.allItems) ? this.state.allItems : [];
    const atlasEvents = Array.isArray(this.state.atlasEvents) ? this.state.atlasEvents : [];
    const collections = loadCommercialCollections();
    const blockedRes = collectRemovableBlockedItems(allItems, {
      activeCollections: collections,
      blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi'))
    });

    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';

    let bodyHtml = '';
    if (tab === 'portfolio') {
      const data = buildUserPortfolioAnalytics({
        allItems,
        ownNodeId,
        userProfile: this.userProfile,
        referralProgress: this.state.referralProgress || null,
        policyParams: { blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi')) },
        blockedRemovableCount: blockedRes.removable.length
      });
      const frameSegs = [
        { value: data.byFrame.yellow, color: '#F5B400', label: t('frame.yellow') },
        { value: data.byFrame.red, color: '#EF4444', label: t('frame.red') },
        { value: data.byFrame.white, color: '#CBD5E1', label: t('frame.white') },
        { value: data.byFrame.green, color: '#16A34A', label: t('frame.green') }
      ];
      const qualSegs = [
        { value: data.byQuality['HD+'], color: '#0B57D0', label: t('quality.hdPlus') },
        { value: data.byQuality.HD, color: '#137333', label: t('quality.hd') },
        { value: data.byQuality.REG, color: '#EA8600', label: t('quality.reg') }
      ];

      bodyHtml = `
        <div class="jp-analytics-kpi-grid cols-3">
          <div class="jp-analytics-kpi">
            <span class="jp-analytics-kpi-label">${this.escAttr(t('analytics.portfolio.ufActive'))}</span>
            <span class="jp-analytics-kpi-val">${formatNumber(data.totalOwn)}</span>
          </div>
          <div class="jp-analytics-kpi">
            <span class="jp-analytics-kpi-label">${this.escAttr(t('analytics.portfolio.avgOmega'))}</span>
            <span class="jp-analytics-kpi-val">${formatNumber(data.avgOmega, { maximumFractionDigits: 2 })}</span>
          </div>
          <div class="jp-analytics-kpi">
            <span class="jp-analytics-kpi-label">${this.escAttr(t('analytics.portfolio.liveVerified'))}</span>
            <span class="jp-analytics-kpi-val">${formatPercent(data.liveVerifiedPct, 0)}</span>
          </div>
        </div>

        <div class="jp-analytics-card">
          <div class="jp-analytics-card-title">
            <span>${this.escAttr(t('analytics.portfolio.framesTitle'))}</span>
            ${renderProvenanceBadge(data.provenance)}
          </div>
          ${renderSegmentedBarSvg(frameSegs, { ariaLabel: t('analytics.portfolio.framesTitle') })}
          <div class="jp-analytics-legend">
            ${frameSegs.map((s) => `<span><span class="jp-analytics-legend-dot" style="background:${s.color};"></span>${this.escAttr(s.label)}: <strong>${formatNumber(s.value)}</strong></span>`).join('')}
          </div>
        </div>

        <div class="jp-analytics-card">
          <div class="jp-analytics-card-title">
            <span>${this.escAttr(t('analytics.portfolio.qualityTitle'))}</span>
          </div>
          ${renderSegmentedBarSvg(qualSegs, { ariaLabel: t('analytics.portfolio.qualityTitle') })}
          <div class="jp-analytics-legend">
            ${qualSegs.map((s) => `<span><span class="jp-analytics-legend-dot" style="background:${s.color};"></span>${this.escAttr(s.label)}: <strong>${formatNumber(s.value)}</strong></span>`).join('')}
          </div>
          ${data.regUpgradeCandidates > 0 ? `<div class="jp-analytics-row" style="border-color:#FCD34D;background:#FEF7E0;color:#78350F;">${this.escAttr(t('analytics.portfolio.regUpgradeAlert', { count: data.regUpgradeCandidates }))}</div>` : ''}
          ${data.blockedRemovableCount > 0 ? `
            <div class="jp-analytics-row" style="border-color:#FCA5A5;background:#FEF2F2;color:#991B1B;">
              <span>${this.escAttr(t('analytics.portfolio.blockedAlert', { count: data.blockedRemovableCount }))}</span>
              <button type="button" class="jp-analytics-chip" id="jpa-clean-blocked" style="border-color:#B3261E;color:#B3261E;">${this.escAttr(t('analytics.portfolio.cleanBlockedBtn'))}</button>
            </div>
          ` : ''}
          ${data.totalOwn === 0 ? `<div class="jp-analytics-kpi-meta">${this.escAttr(t('analytics.portfolio.empty'))}</div>` : (data.regUpgradeCandidates === 0 && data.blockedRemovableCount === 0 ? `<div class="jp-analytics-kpi-meta" style="color:#137333;">${this.escAttr(t('analytics.portfolio.noAlerts'))}</div>` : '')}
        </div>

        <div class="jp-analytics-card">
          <div class="jp-analytics-card-title">
            <span>${this.escAttr(data.tierProgress.isMaxTier ? t('analytics.portfolio.tierMax', { tier: 'PP' }) : t('analytics.portfolio.tierTitle', { tier: data.tierProgress.targetProfile }))}</span>
          </div>
          <div style="display:flex;align-items:center;gap:12px;">
            ${renderProgressRingSvg(data.tierProgress.ufProgressPct, { color: data.tierProgress.ufProgressPct >= 100 ? '#137333' : '#0B57D0' })}
            <div style="display:flex;flex-direction:column;gap:4px;font-size:0.71rem;color:#334155;">
              <div><strong>${this.escAttr(t('analytics.portfolio.tierUf', { current: data.tierProgress.validUfCount, required: data.tierProgress.isMaxTier ? data.tierProgress.validUfCount : data.tierProgress.requiredUf }))}</strong></div>
              ${!data.tierProgress.isMaxTier && data.tierProgress.requiredReferrals > 0 ? `<div>${this.escAttr(t('analytics.portfolio.tierRefs', { minUf: data.tierProgress.referralMinValidUf, current: data.tierProgress.activeReferrals, required: data.tierProgress.requiredReferrals }))}</div>` : ''}
            </div>
          </div>
        </div>
      `;
    } else if (tab === 'radar') {
      const radar = buildOpportunityRadarAnalytics({
        allItems,
        ownNodeId,
        events: atlasEvents,
        blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi'))
      });
      const oppColors = { high: '#137333', medium: '#EA8600', stable: '#0B57D0' };
      const geoRows = (radar.macroGeo.cells || []).map((c) => ({
        label: c.regionKey === ANALYTICS_OTHER_REGION_KEY ? t('analytics.radar.otherZones') : c.regionKey,
        value: c.sharePct,
        valueLabel: formatPercent(c.sharePct, 1),
        color: c.suppressed ? '#94A3B8' : '#0B57D0'
      }));

      bodyHtml = `
        <div class="jp-analytics-card">
          <div class="jp-analytics-card-title">
            <span>${this.escAttr(t('analytics.radar.title'))}</span>
            ${renderProvenanceBadge(radar.provenance)}
          </div>
          <div class="jp-analytics-kpi-meta">${this.escAttr(t('analytics.radar.desc'))}</div>
          ${radar.gaps.length === 0 ? `<div class="jp-analytics-kpi-meta">${this.escAttr(t('analytics.radar.empty'))}</div>` : radar.gaps.map((g) => `
            <div class="jp-analytics-row">
              <strong>${this.escAttr(translateCanonicalTag(g.term, lang))}</strong>
              <span class="jp-analytics-badge" style="background:${oppColors[g.opportunityLevel] || '#0B57D0'}1A;color:${oppColors[g.opportunityLevel] || '#0B57D0'};">${this.escAttr(t(`opportunity.${g.opportunityLevel}`))}</span>
            </div>
          `).join('')}
        </div>

        <div class="jp-analytics-card">
          <div class="jp-analytics-card-title"><span>${this.escAttr(t('analytics.radar.contestsTitle'))}</span></div>
          ${radar.compatibleContests.length === 0 ? `<div class="jp-analytics-kpi-meta">${this.escAttr(t('analytics.radar.contestsEmpty'))}</div>` : radar.compatibleContests.map((c) => `
            <div class="jp-analytics-row">
              <div>
                <div style="font-weight:700;">${this.escAttr(c.title)}</div>
                <div style="font-size:0.62rem;color:#64748B;">${this.escAttr(c.matchedTerms.map((x) => translateCanonicalTag(x, lang)).join(' · '))}</div>
              </div>
              <span class="jp-analytics-badge" style="background:#E8F0FE;color:#0B57D0;">${this.escAttr(t('analytics.radar.contestMatch', { hits: c.hits }))}</span>
            </div>
          `).join('')}
        </div>

        <div class="jp-analytics-card">
          <div class="jp-analytics-card-title"><span>${this.escAttr(t('analytics.radar.geoTitle', { k: radar.macroGeo.kThresholdUf }))}</span></div>
          ${renderHorizontalBarsSvg(geoRows, { maxValue: 100, ariaLabel: t('analytics.radar.geoTitle', { k: radar.macroGeo.kThresholdUf }) })}
          <div class="jp-analytics-kpi-meta">${this.escAttr(t('analytics.radar.geoNote', { other: t('analytics.radar.otherZones') }))}${radar.macroGeo.suppressedCellsCount > 0 ? ` · ${this.escAttr(t('analytics.radar.suppressed', { count: radar.macroGeo.suppressedCellsCount }))}` : ''}</div>
        </div>
      `;
    } else {
      let localBbConfigs = [];
      try {
        const parsedBb = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
        if (Array.isArray(parsedBb)) localBbConfigs = parsedBb;
      } catch {}
      const globalBbList = Array.isArray(this.state.globalUfiBillboards) ? this.state.globalUfiBillboards : [];
      const mergedBillboards = mergeLocalAndGlobalBillboards(localBbConfigs, globalBbList);
      const com = buildCommercialAnalytics({
        userProfile: this.userProfile,
        ownNodeId,
        billboards: mergedBillboards,
        billboardMetrics: getBillboardMetrics(),
        events: atlasEvents,
        collections,
        payAccount: this.payState?.account || null
      });

      if (!com.isCommercialEnabled) {
        bodyHtml = `
          <div class="jp-analytics-card" style="align-items:center;text-align:center;padding:18px 12px;">
            <div style="font-weight:700;font-size:0.86rem;">${this.escAttr(t('analytics.commercial.lockedTitle'))}</div>
            <div class="jp-analytics-kpi-meta">${this.escAttr(t('analytics.commercial.lockedBody'))}</div>
            <button type="button" class="sub-fn-btn primary-md" id="jpa-upgrade-btn" style="margin-top:6px;width:auto;padding:8px 14px;">${this.escAttr(t('analytics.commercial.upgradeBtn'))}</button>
          </div>
        `;
      } else {
        bodyHtml = `
          <div class="jp-analytics-card">
            <div class="jp-analytics-card-title">
              <span>${this.escAttr(t('analytics.commercial.billboardsTitle'))}</span>
              ${renderProvenanceBadge('LOCAL')}
            </div>
            <div class="jp-analytics-kpi-meta">${this.escAttr(t('analytics.commercial.billboardsNote'))}</div>
            ${com.billboards.length === 0 ? `<div class="jp-analytics-kpi-meta">${this.escAttr(t('analytics.commercial.billboardsEmpty'))}</div>` : com.billboards.map((b) => `
              <div class="jp-analytics-row" style="flex-direction:column;align-items:stretch;gap:4px;">
                <div style="display:flex;justify-content:space-between;"><strong>${this.escAttr(b.title)}</strong>${b.daysLeft !== null ? `<span class="jp-analytics-kpi-meta">${this.escAttr(t('analytics.commercial.daysLeft', { days: b.daysLeft }))}</span>` : ''}</div>
                <div style="display:flex;justify-content:space-between;font-size:0.65rem;color:#475569;">
                  <span>${this.escAttr(t('analytics.commercial.impressions'))}: <strong>${formatNumber(b.impressions)}</strong></span>
                  <span>${this.escAttr(t('analytics.commercial.clicks'))}: <strong>${formatNumber(b.clicks)}</strong></span>
                  <span>${this.escAttr(t('analytics.commercial.ctr'))}: <strong>${formatPercent(b.ctr, 1)}</strong></span>
                </div>
              </div>
            `).join('')}
          </div>

          <div class="jp-analytics-card">
            <div class="jp-analytics-card-title"><span>${this.escAttr(t('analytics.commercial.collectionsTitle'))}</span></div>
            <div class="jp-analytics-kpi-grid">
              <div class="jp-analytics-kpi">
                <span class="jp-analytics-kpi-label">${this.escAttr(t('analytics.commercial.cpLabel'))}</span>
                <span class="jp-analytics-kpi-val">${formatNumber(com.collectionsSummary.cpCount)}</span>
              </div>
              <div class="jp-analytics-kpi">
                <span class="jp-analytics-kpi-label">${this.escAttr(t('analytics.commercial.ccLabel'))}</span>
                <span class="jp-analytics-kpi-val">${formatNumber(com.collectionsSummary.ccCount)}</span>
              </div>
            </div>
          </div>

          <div class="jp-analytics-card">
            <div class="jp-analytics-card-title"><span>${this.escAttr(t('analytics.commercial.contestsTitle'))}</span></div>
            ${com.contests.length === 0 ? `<div class="jp-analytics-kpi-meta">${this.escAttr(t('analytics.commercial.contestsEmpty'))}</div>` : com.contests.map((c) => `
              <div class="jp-analytics-row">
                <strong>${this.escAttr(c.title)}</strong>
                <span style="font-size:0.65rem;color:#475569;">${this.escAttr(t('analytics.commercial.entries'))}: <strong>${formatNumber(c.entriesCount)}</strong>${c.escrowUsd > 0 ? ` · ${this.escAttr(t('analytics.commercial.escrow'))}: $${c.escrowUsd.toFixed(2)}` : ''}</span>
              </div>
            `).join('')}
          </div>

          <div class="jp-analytics-card">
            <div class="jp-analytics-card-title"><span>${this.escAttr(t('analytics.commercial.balanceTitle'))}</span></div>
            <div class="jp-analytics-kpi-grid cols-3">
              <div class="jp-analytics-kpi"><span class="jp-analytics-kpi-label">${this.escAttr(t('analytics.commercial.ppBalance'))}</span><span class="jp-analytics-kpi-val" style="font-size:0.9rem;">$${com.balance.ppBalanceUsd.toFixed(2)}</span></div>
              <div class="jp-analytics-kpi"><span class="jp-analytics-kpi-label">${this.escAttr(t('analytics.commercial.withdrawable'))}</span><span class="jp-analytics-kpi-val" style="font-size:0.9rem;">$${com.balance.withdrawableUsd.toFixed(2)}</span></div>
              <div class="jp-analytics-kpi"><span class="jp-analytics-kpi-label">${this.escAttr(t('analytics.commercial.lockedEscrow'))}</span><span class="jp-analytics-kpi-val" style="font-size:0.9rem;">$${com.balance.lockedEscrowUsd.toFixed(2)}</span></div>
            </div>
          </div>
        `;
      }
    }

    stack.innerHTML = `
      <div class="jp-analytics-modal">
        <div class="jp-analytics-head">
          <div>
            <div class="jp-analytics-title">${this.ic('chart', { size: 17, color: '#0B57D0' })}<span>${this.escAttr(t('analytics.title'))}</span></div>
            <div class="jp-analytics-sub">${this.escAttr(t('analytics.subtitle'))}</div>
          </div>
          <button type="button" class="jp-analytics-chip" id="jpa-close">${this.escAttr(t('analytics.close'))}</button>
        </div>

        <div class="jp-analytics-tabs">
          <button type="button" class="jp-analytics-tab ${tab === 'portfolio' ? 'is-active' : ''}" data-jpa-tab="portfolio">${this.escAttr(t('analytics.tab.portfolio'))}</button>
          <button type="button" class="jp-analytics-tab ${tab === 'radar' ? 'is-active' : ''}" data-jpa-tab="radar">${this.escAttr(t('analytics.tab.radar'))}</button>
          <button type="button" class="jp-analytics-tab ${tab === 'commercial' ? 'is-active' : ''}" data-jpa-tab="commercial">${this.escAttr(t('analytics.tab.commercial'))}</button>
        </div>

        ${bodyHtml}
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    stack.querySelector('.jp-analytics-modal')?.addEventListener('click', (e) => e.stopPropagation());
    stack.querySelector('#jpa-close')?.addEventListener('click', (e) => { e.stopPropagation(); this.close(); });
    stack.querySelectorAll('[data-jpa-tab]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.analyticsTab = btn.getAttribute('data-jpa-tab') || 'portfolio';
        this.render();
      });
    });
    stack.querySelector('#jpa-clean-blocked')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.requestCleanBlockedPhotos();
    });
    stack.querySelector('#jpa-upgrade-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.openProfileUpgrade('PE', 'Acceso a Analítica Comercial');
    });
  }

  /**
   * Plano B · Centro de Datos CIP (exclusivo `OWNER / ADMIN / AUDITOR`).
   * 100 % trilingüe (`ES/EN/PT`), series históricas `SNAPSHOT_N`, `TC_disc`/`TC_log`,
   * `pick-UFI` en 2 ejes, OPOND agregado (cero binarios) y exportación verificable SHA-256.
   */
  renderCipAnalyticsOverlay() {
    const lang = getLang();
    const session = getGovernanceSession();
    const stack = document.createElement('div');
    stack.className = 'floating-stack align-center';

    if (!session) {
      stack.innerHTML = `
        <div class="jp-analytics-modal">
          <div class="jp-analytics-head">
            <div class="jp-analytics-title">${this.ic('shield', { size: 17, color: '#B3261E' })}<span>${this.escAttr(t('cip.lockedTitle'))}</span></div>
            <button type="button" class="jp-analytics-chip" id="cip-close">${this.escAttr(t('analytics.close'))}</button>
          </div>
          <div class="jp-analytics-kpi-meta">${this.escAttr(t('cip.lockedBody'))}</div>
          <button type="button" class="sub-fn-btn primary-md" id="cip-open-gov" style="justify-content:center;">${this.escAttr(t('cip.openGovernanceBtn'))}</button>
        </div>
      `;
      this.floatingLayer.appendChild(stack);
      stack.querySelector('.jp-analytics-modal')?.addEventListener('click', (e) => e.stopPropagation());
      stack.querySelector('#cip-close')?.addEventListener('click', (e) => { e.stopPropagation(); this.close(); });
      stack.querySelector('#cip-open-gov')?.addEventListener('click', (e) => { e.stopPropagation(); this.open('ownerGovernance'); });
      return;
    }

    const horizonDays = [7, 30, 90, 365].includes(Number(this.cipHorizonDays)) ? Number(this.cipHorizonDays) : 30;
    const allItems = Array.isArray(this.state.allItems) ? this.state.allItems : [];
    const atlasEvents = Array.isArray(this.state.atlasEvents) ? this.state.atlasEvents : [];
    const collections = loadCommercialCollections();
    let localBbCipConfigs = [];
    try {
      const parsedCipBb = JSON.parse(localStorage.getItem(EVENTS_CONFIG_KEY) || '[]');
      if (Array.isArray(parsedCipBb)) localBbCipConfigs = parsedCipBb;
    } catch {}
    const globalBbCipList = Array.isArray(this.state.globalUfiBillboards) ? this.state.globalUfiBillboards : [];
    const mergedBillboards = mergeLocalAndGlobalBillboards(localBbCipConfigs, globalBbCipList);
    const dailySnaps = Array.isArray(this.cipDailySnapshots) ? this.cipDailySnapshots : [];
    const latestSnapBytes = Number(
      this.cipLiveEstimate?.snapshotFichasBytes ||
      (dailySnaps.length > 0 ? dailySnaps[dailySnaps.length - 1]?.snapshotFichasBytes : 0) ||
      0
    );

    const report = buildCipSystemAnalytics({
      allItems,
      events: atlasEvents,
      collections,
      billboards: mergedBillboards,
      dailySnapshots: dailySnaps,
      horizonDays,
      snapshotBytesEstimate: latestSnapBytes || Math.round(allItems.length * 24500),
      paySummary: { pendingQueueCount: Number(this.cipLiveEstimate?.payPendingQueueCount || 0) },
      blockMinorsInUfi: Boolean(getPolicyParam('blockMinorsInUfi'))
    });

    const scaleColor = report.scaleMonitor.level === 'critical'
      ? '#B3261E'
      : (report.scaleMonitor.level === 'warn' ? '#B06000' : '#137333');
    const scaleText = t(`cip.scale.${report.scaleMonitor.level}`);
    const ufSeries = report.series.map((s) => Number(s.ufCount || 0));
    const userSeries = report.series.map((s) => Number(s.usersCount || 0));
    const canSignWorker = session.role === GOVERNANCE_ROLES.OWNER || session.role === GOVERNANCE_ROLES.ADMIN;
    const geoRows = (report.macroGeo.cells || []).map((c) => ({
      label: c.regionKey === ANALYTICS_OTHER_REGION_KEY ? t('analytics.radar.otherZones') : c.regionKey,
      value: c.sharePct,
      valueLabel: `${formatNumber(c.ufCount)} (${formatPercent(c.sharePct, 1)})`,
      color: c.suppressed ? '#94A3B8' : '#0B57D0'
    }));

    const fmtTc = (val) => `${val >= 0 ? '+' : ''}${(Number(val || 0) * 100).toFixed(1)}%`;

    stack.innerHTML = `
      <div class="jp-analytics-modal">
        <div class="jp-analytics-head">
          <div>
            <div class="jp-analytics-title">${this.ic('shield', { size: 17, color: '#0B57D0' })}<span>${this.escAttr(t('cip.title'))}</span></div>
            <div class="jp-analytics-sub">${this.escAttr(t('cip.subtitle'))}</div>
          </div>
          <button type="button" class="jp-analytics-chip" id="cip-close">${this.escAttr(t('analytics.close'))}</button>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <div class="jp-analytics-horizon">
            ${[7, 30, 90, 365].map((d) => `<button type="button" class="jp-analytics-chip ${horizonDays === d ? 'is-active' : ''}" data-cip-n="${d}">${this.escAttr(t('cip.horizonDays', { days: d }))}</button>`).join('')}
          </div>
          ${renderProvenanceBadge(report.provenance)}
        </div>

        <div class="jp-analytics-card">
          <div class="jp-analytics-card-title"><span>${this.escAttr(t('cip.freshnessTitle'))}</span></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px 8px;font-size:0.64rem;color:#334155;">
            <div>${this.escAttr(t('cip.meta.window'))}: <strong>${report.metadata.windowN} d</strong></div>
            <div>${this.escAttr(t('cip.meta.privacy'))}: <strong>geoExact: null</strong></div>
            <div>${this.escAttr(t('cip.meta.weights'))}: <code>${this.escAttr(report.metadata.weightsHash)}</code></div>
            <div>${this.escAttr(t('cip.meta.opondVer'))}: <code>${this.escAttr(report.metadata.opondRuleVersion)}</code></div>
            <div>${this.escAttr(t('cip.meta.dictVer'))}: <code>${this.escAttr(report.metadata.dictionaryVersion)}</code></div>
            <div>${this.escAttr(t('cip.meta.lastEvent'))}: <strong>${this.escAttr(report.metadata.lastEventTime ? formatDate(report.metadata.lastEventTime) : '—')}</strong></div>
          </div>
        </div>

        <div class="jp-analytics-kpi-grid">
          <div class="jp-analytics-kpi">
            <span class="jp-analytics-kpi-label">${this.escAttr(t('cip.kpi.users'))}</span>
            <span class="jp-analytics-kpi-val">${formatNumber(report.totals.usersCount)}</span>
            <span class="jp-analytics-kpi-meta">${this.escAttr(t('cip.kpi.delta', { val: report.growth.users.deltaAbs }))} · ${this.escAttr(t('cip.kpi.tcDisc', { val: fmtTc(report.growth.users.tcDisc) }))}</span>
            <span class="jp-analytics-kpi-meta">${this.escAttr(t('cip.kpi.tcLog', { val: report.growth.users.tcLog.toFixed(3) }))}</span>
          </div>
          <div class="jp-analytics-kpi">
            <span class="jp-analytics-kpi-label">${this.escAttr(t('cip.kpi.uf'))}</span>
            <span class="jp-analytics-kpi-val">${formatNumber(report.totals.ufCount)}</span>
            <span class="jp-analytics-kpi-meta">${this.escAttr(t('cip.kpi.delta', { val: report.growth.uf.deltaAbs }))} · ${this.escAttr(t('cip.kpi.tcDisc', { val: fmtTc(report.growth.uf.tcDisc) }))}</span>
            <span class="jp-analytics-kpi-meta">${this.escAttr(t('cip.kpi.tcLog', { val: report.growth.uf.tcLog.toFixed(3) }))}</span>
          </div>
          <div class="jp-analytics-kpi">
            <span class="jp-analytics-kpi-label">${this.escAttr(t('cip.kpi.cp'))}</span>
            <span class="jp-analytics-kpi-val">${formatNumber(report.totals.cpCount)}</span>
            <span class="jp-analytics-kpi-meta">${this.escAttr(t('cip.kpi.tcDisc', { val: fmtTc(report.growth.cp.tcDisc) }))}</span>
          </div>
          <div class="jp-analytics-kpi">
            <span class="jp-analytics-kpi-label">${this.escAttr(t('cip.kpi.cc'))}</span>
            <span class="jp-analytics-kpi-val">${formatNumber(report.totals.ccCount)}</span>
            <span class="jp-analytics-kpi-meta">${this.escAttr(t('cip.kpi.tcDisc', { val: fmtTc(report.growth.cc.tcDisc) }))}</span>
          </div>
        </div>

        <div class="jp-analytics-card">
          <div class="jp-analytics-card-title">
            <span>${this.escAttr(t('cip.scale.title'))}</span>
            <span class="jp-analytics-badge" style="background:${scaleColor}1A;color:${scaleColor};">${this.escAttr(report.scaleMonitor.level.toUpperCase())}</span>
          </div>
          <div style="height:8px;border-radius:999px;background:#E2E8F0;overflow:hidden;">
            <div style="height:100%;width:${report.scaleMonitor.ratioPct}%;background:${scaleColor};"></div>
          </div>
          <div class="jp-analytics-kpi-meta">${this.escAttr(t('cip.scale.snapshotLabel', { used: report.scaleMonitor.snapshotMbUsed, cap: report.scaleMonitor.snapshotMbCap }))} · <strong>${this.escAttr(scaleText)}</strong></div>
          <div class="jp-analytics-kpi-meta">${this.escAttr(t('cip.scale.ufThreshold', { current: formatNumber(report.totals.ufCount) }))}</div>
          <div class="jp-analytics-kpi-meta">${this.escAttr(t('cip.scale.nodesThreshold', { current: formatNumber(report.totals.usersCount) }))}</div>
        </div>

        <div class="jp-analytics-card">
          <div class="jp-analytics-card-title">
            <span>${this.escAttr(t('cip.series.title'))}</span>
            ${renderProvenanceBadge('SNAPSHOT_N')}
          </div>
          ${report.series.length < 2 ? `<div class="jp-analytics-kpi-meta">${this.escAttr(t('cip.series.empty'))}</div>` : `
            <div class="jp-analytics-kpi-meta">${this.escAttr(t('cip.kpi.uf'))}</div>
            ${renderSparklineSvg(ufSeries, { strokeColor: '#0B57D0' })}
            <div class="jp-analytics-kpi-meta">${this.escAttr(t('cip.kpi.users'))}</div>
            ${renderSparklineSvg(userSeries, { strokeColor: '#137333' })}
          `}
        </div>

        <div class="jp-analytics-card">
          <div class="jp-analytics-card-title"><span>${this.escAttr(t('cip.pickUfi.title'))}</span></div>
          <div class="jp-analytics-kpi-meta">${this.escAttr(t('cip.pickUfi.desc'))}</div>
          <table class="jp-analytics-table">
            <thead>
              <tr>
                <th>${this.escAttr(t('cip.pickUfi.colTerm'))}</th>
                <th class="num">${this.escAttr(t('cip.pickUfi.colPrev'))}</th>
                <th class="num">${this.escAttr(t('cip.pickUfi.colConc'))}</th>
                <th class="num">${this.escAttr(t('cip.pickUfi.colLq'))}</th>
              </tr>
            </thead>
            <tbody>
              ${report.pickUfi.slice(0, 10).map((r) => `
                <tr>
                  <td><strong>${this.escAttr(translateCanonicalTag(r.term, lang))}</strong></td>
                  <td class="num">${formatPercent(r.globalPrevalencePct, 1)}</td>
                  <td class="num">${formatPercent(r.territorialConcentrationPct, 1)}</td>
                  <td class="num">${r.topRegionLq !== null ? r.topRegionLq.toFixed(2) : '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="jp-analytics-card">
          <div class="jp-analytics-card-title"><span>${this.escAttr(t('cip.geo.title'))}</span></div>
          ${renderHorizontalBarsSvg(geoRows, { maxValue: 100 })}
        </div>

        <div class="jp-analytics-card">
          <div class="jp-analytics-card-title"><span>${this.escAttr(t('cip.opond.title'))}</span></div>
          <div class="jp-analytics-kpi-meta">${this.escAttr(t('cip.opond.desc'))}</div>
          <div class="jp-analytics-kpi-grid cols-3">
            <div class="jp-analytics-kpi"><span class="jp-analytics-kpi-label">${this.escAttr(t('cip.opond.blocked'))}</span><span class="jp-analytics-kpi-val">${formatNumber(report.opondSummary.excludedCount)}</span></div>
            <div class="jp-analytics-kpi"><span class="jp-analytics-kpi-label">${this.escAttr(t('cip.opond.queue'))}</span><span class="jp-analytics-kpi-val">${formatNumber(report.opondSummary.payPendingQueueCount)}</span></div>
            <div class="jp-analytics-kpi"><span class="jp-analytics-kpi-label">${this.escAttr(t('cip.opond.version'))}</span><span class="jp-analytics-kpi-val" style="font-size:0.78rem;">${this.escAttr(report.opondSummary.opondRuleVersion)}</span></div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
          <button type="button" class="sub-fn-btn tonal-md" id="cip-load-history" style="justify-content:center;font-size:0.68rem;">${this.escAttr(t('cip.actions.loadHistory'))}</button>
          <button type="button" class="sub-fn-btn primary-md" id="cip-seal-today" style="justify-content:center;font-size:0.68rem;">${this.escAttr(t('cip.actions.sealToday'))}</button>
          <button type="button" class="sub-fn-btn" id="cip-export-json" style="justify-content:center;font-size:0.68rem;">${this.escAttr(t('cip.actions.exportJson'))}</button>
          <button type="button" class="sub-fn-btn" id="cip-export-csv" style="justify-content:center;font-size:0.68rem;">${this.escAttr(t('cip.actions.exportCsv'))}</button>
        </div>
      </div>
    `;
    this.floatingLayer.appendChild(stack);
    stack.querySelector('.jp-analytics-modal')?.addEventListener('click', (e) => e.stopPropagation());
    stack.querySelector('#cip-close')?.addEventListener('click', (e) => { e.stopPropagation(); this.close(); });
    stack.querySelectorAll('[data-cip-n]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.cipHorizonDays = Number(btn.getAttribute('data-cip-n')) || 30;
        this.render();
      });
    });

    stack.querySelector('#cip-load-history')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!canSignWorker) { this.onShowToast?.(t('cip.actions.authError')); return; }
      const signed = await signGovernanceAction({ action: 'cip_history' });
      if (!signed.ok) { this.onShowToast?.(signed.error || t('cip.actions.authError')); return; }
      this.onShowToast?.(t('cip.actions.loading'));
      const res = await fetchCipAnalyticsHistoryFromUfi(signed);
      if (!res.success) { this.onShowToast?.(res.error || 'Error'); return; }
      this.cipDailySnapshots = res.snapshots;
      this.cipLiveEstimate = res.liveEstimate;
      this.onShowToast?.(t('cip.actions.historyLoaded', { count: res.snapshots.length }));
      this.render();
    });

    stack.querySelector('#cip-seal-today')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      if (!canSignWorker) { this.onShowToast?.(t('cip.actions.authError')); return; }
      const signed = await signGovernanceAction({ action: 'cip_snapshot' });
      if (!signed.ok) { this.onShowToast?.(signed.error || t('cip.actions.authError')); return; }
      this.onShowToast?.(t('cip.actions.loading'));
      const res = await captureCipAnalyticsSnapshotOnUfi(signed);
      if (!res.success || !res.snapshot) { this.onShowToast?.(res.error || 'Error'); return; }
      const existing = Array.isArray(this.cipDailySnapshots) ? [...this.cipDailySnapshots] : [];
      const idx = existing.findIndex((s) => s && s.date === res.snapshot.date);
      if (idx >= 0) existing[idx] = res.snapshot;
      else existing.push(res.snapshot);
      this.cipDailySnapshots = existing;
      this.cipLiveEstimate = res.snapshot;
      this.onShowToast?.(t('cip.actions.sealedOk', { date: res.snapshot.date, hash: String(res.snapshot.manifestHash || '').slice(0, 10) }));
      this.render();
    });

    const triggerExport = async (fmt) => {
      const exp = await buildVerifiableAnalyticsExport(report, { format: fmt });
      this.downloadTextFile(exp.filename, exp.content);
      this.onShowToast?.(t('cip.actions.exportOk', { hash: exp.manifestHash.slice(0, 12) }));
    };
    stack.querySelector('#cip-export-json')?.addEventListener('click', (e) => { e.stopPropagation(); triggerExport('json'); });
    stack.querySelector('#cip-export-csv')?.addEventListener('click', (e) => { e.stopPropagation(); triggerExport('csv'); });
  }
}
