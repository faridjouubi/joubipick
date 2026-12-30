import { renderInlineIcon } from './icons.js';
import { t } from '../i18n/index.js';
import {
  ATLAS_KNOWN_HUBS,
  normalizeAtlasText,
  parseValidAtlasCoord,
  resolveAtlasItemCoords,
  partitionAtlasItems,
  resolveAtlasFrameStyle,
  computeZoomProportionalSpread,
  clusterPointsByScreenGrid,
  countUniqueGalleries,
  computePresenceDotRadius,
  computePresenceDotStyle,
  shouldRenderAtlasThumbnails,
  resolveGlobalViewAction,
  computeBalancedFocusView,
  computeOrganicCellDispersion,
  computeClusterDotRadius,
  mergeAtlasPointsWithCatalog
} from '../domain/atlasPolicy.js';
import {
  isVisualGuideEnabled,
  computeActiveGuideCue,
  applyGuideCueDom
} from '../domain/setupGuide.js';

const KNOWN_HUBS = ATLAS_KNOWN_HUBS;
const ESRI_LIGHT_GRAY_STYLE = {
  version: 8,
  name: 'JoubiPick Esri Light Gray',
  sources: {
    'esri-light-base': {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 15,
      attribution: '&copy; Esri'
    },
    'esri-light-labels': {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 15
    }
  },
  layers: [
    { id: 'esri-light-base-layer', type: 'raster', source: 'esri-light-base', minzoom: 0, maxzoom: 20 },
    { id: 'esri-light-labels-layer', type: 'raster', source: 'esri-light-labels', minzoom: 0, maxzoom: 20 }
  ]
};
const OSM_RASTER_FALLBACK_STYLE = {
  version: 8,
  name: 'JoubiPick OSM Fallback',
  sources: {
    'osm-raster': {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }
  },
  layers: [
    { id: 'osm-raster-layer', type: 'raster', source: 'osm-raster', minzoom: 0, maxzoom: 20 }
  ]
};

let _maplibrePromise = null;
async function loadMapLibre() {
  if (!_maplibrePromise) {
    _maplibrePromise = (async () => {
      const [mod] = await Promise.all([
        import('maplibre-gl'),
        import('maplibre-gl/dist/maplibre-gl.css')
      ]);
      return mod.default || mod;
    })();
  }
  return _maplibrePromise;
}

function normalizeText(value) {
  return normalizeAtlasText(value);
}

function resolveBaseMacro(item) {
  return resolveAtlasItemCoords(item, KNOWN_HUBS);
}

function getStoredVaultInstalledMs() {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = Number(localStorage.getItem('joubipick_vault_installed_at_v1'));
      if (Number.isFinite(raw) && raw > 0) return raw;
    }
  } catch {}
  return 0;
}

function buildLocationSpec({ name = '', street = '', sector = '', city = '', region = '', country = '', lat = null, lng = null }) {
  const parts = [name, street, sector, city, region, country].filter(Boolean);
  const uniqueParts = [];
  const seen = new Set();
  for (const p of parts) {
    const norm = normalizeText(p);
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      uniqueParts.push(p);
    }
  }
  const label = uniqueParts.slice(0, 3).join(', ') || t('atlas.selectedLocation');

  return {
    label,
    name: normalizeText(name),
    street: normalizeText(street),
    sector: normalizeText(sector),
    city: normalizeText(city),
    region: normalizeText(region),
    country: normalizeText(country),
    lat,
    lng,
    tokens: Array.from(seen)
  };
}

/**
 * Vista Unificada de Mapa Interactivo y Atlas Fotográfico (MapLibre GL JS WebGL + Esri Light Gray).
 * Carga diferida (lazy import) para mantener liviano el arranque del mosaico principal.
 * Progresión en 5 niveles proporcionales al zoom: puntos de presencia -> galerías (G) -> sumatorias de fotos -> despliegue individual.
 */
export class MapExplorer {
  constructor(layerEl, {
    onPreviewLocation,
    onApplyLocation,
    onSelectIdu,
    onFocusCollection,
    onOpenCollectionOrEvent,
    onParticipateEvent,
    onShareEvent,
    onCreateEvent,
    onClose,
    onClearText,
    onClearLocation,
    onShowToast
  }) {
    this.layerEl = layerEl;
    this.onPreviewLocation = onPreviewLocation;
    this.onApplyLocation = onApplyLocation;
    this.onSelectIdu = onSelectIdu;
    this.onFocusCollection = onFocusCollection;
    this.onOpenCollectionOrEvent = onOpenCollectionOrEvent;
    this.onParticipateEvent = onParticipateEvent;
    this.onShareEvent = onShareEvent;
    this.onCreateEvent = onCreateEvent;
    this.onClose = onClose;
    this.onClearText = onClearText;
    this.onClearLocation = onClearLocation;
    this.onShowToast = onShowToast;

    this.maplibregl = null;
    this.map = null;
    this.mapInitPromise = null;
    this.mapReady = false;
    this.usedFallbackStyle = false;
    this.mapHost = null;

    this.selectedMarker = null;
    this.userLocationMarker = null;
    this.hubMarkers = [];
    this.thumbMarkers = [];
    this.ccMarkers = [];
    this.eventMarkers = [];
    this.presencePoints = [];
    this.presenceCells = [];
    this.globalAtlasPoints = [];
    this.localNodeId = '';
    this.extraLightweightPoints = [];
    this._dotsRafPending = false;
    this.dotsCanvas = null;

    this.isOpenFlag = false;
    this.mode = 'search'; // 'search' | 'atlas'
    this.atlasFilter = 'all'; // 'all' | 'own' | 'ufi' | 'cc' | 'events'
    this.lastAtlasPartition = { mapped: [], unlocatedCount: 0, excludedBlockedCount: 0, ownCount: 0, ufiCount: 0 };
    this.itemsById = new Map();
    this.renderDebounceTimer = null;

    this.searchTimer = null;
    this.abortCtrl = null;
    this.currentLocation = null;
    this.currentTextQuery = '';
    this.allItems = [];
    this.savedIds = new Set();
    this.atlasCollections = [];
    this.atlasEvents = [];
    this.userProfile = 'PI';
    this.matchCount = 0;
    this.activeDetail = null;
    this.isCreatingEvent = false;
    this._mapGuideState = { el: null, sig: null };
    this.searchActive = false;
    this.focusedItem = null;
    this.focusedItemId = null;
    this.matchedItemIds = null;
    this._piCenteredFocus = false;
    this.hideThumbnails = false;
    this._fittedAllOnce = false;

    this.buildDom();
  }

  applyI18n() {
    if (this.searchInput) this.searchInput.setAttribute('placeholder', t('atlas.searchPlaceholder'));
    if (this.clearInputBtn) this.clearInputBtn.setAttribute('aria-label', t('atlas.clearSearch'));
    if (this.toggleThumbsBtn) {
      const tip = this.hideThumbnails ? t('atlas.dotsOnlyOff') : t('atlas.dotsOnlyOn');
      this.toggleThumbsBtn.setAttribute('title', tip);
      this.toggleThumbsBtn.setAttribute('aria-label', tip);
      const lbl = this.toggleThumbsBtn.querySelector('.jp-map-ctrl-label');
      if (lbl) lbl.textContent = t('atlas.dotsOnlyShort');
    }
    if (this.zoomInBtn) {
      this.zoomInBtn.setAttribute('title', t('atlas.zoomIn'));
      this.zoomInBtn.setAttribute('aria-label', t('atlas.zoomIn'));
    }
    if (this.zoomOutBtn) {
      this.zoomOutBtn.setAttribute('title', t('atlas.zoomOut'));
      this.zoomOutBtn.setAttribute('aria-label', t('atlas.zoomOut'));
    }
    if (this.fitAllBtn) {
      this.fitAllBtn.setAttribute('title', t('atlas.fitAllTitle'));
      this.fitAllBtn.setAttribute('aria-label', t('atlas.fitAllTitle'));
    }
    if (this.locateBtn) {
      this.locateBtn.setAttribute('title', t('atlas.locateTitle'));
      this.locateBtn.setAttribute('aria-label', t('atlas.locateTitle'));
    }
    if (this.clearPinBtn) {
      this.clearPinBtn.setAttribute('title', t('atlas.clearPin'));
      this.clearPinBtn.setAttribute('aria-label', t('atlas.clearPin'));
    }
    if (this.backBtn) this.backBtn.textContent = t('atlas.backToMosaic');
    if (this.mode !== 'atlas' && this.applyBtn) this.applyBtn.textContent = t('atlas.viewMosaic');
    if (this.mode === 'atlas') {
      if (typeof this.renderAtlasFilters === 'function') this.renderAtlasFilters();
      if (typeof this.renderChipsAndSummary === 'function') this.renderChipsAndSummary();
      if (this.isOpen() && typeof this.scheduleOverlayRender === 'function') this.scheduleOverlayRender();
    }
  }

  buildDom() {
    this.layerEl.innerHTML = `
      <div class="map-canvas-host" id="jp-map-host"></div>
      <canvas id="jp-atlas-dots-canvas" class="atlas-dots-canvas" aria-hidden="true"></canvas>

      <div class="map-top-panel">
        <div class="map-search-box">
          ${renderInlineIcon('search', { size: 16, color: '#5F6368' })}
          <input id="jp-map-search" class="map-search-input" type="text" placeholder="${t('atlas.searchPlaceholder')}" autocomplete="off" />
          <button type="button" id="jp-map-clear-input" class="map-clear-btn" aria-label="${t('atlas.clearSearch')}" style="display:none;">
            ${renderInlineIcon('close', { size: 13, color: '#5F6368' })}
          </button>
        </div>
        <div id="jp-map-suggestions" class="map-suggestions" style="display:none;"></div>
        <div id="jp-atlas-filters" class="atlas-filter-strip" style="display:none;"></div>
        <div id="jp-map-chips" class="map-chips-row"></div>
      </div>

      <div id="jp-atlas-detail" class="atlas-detail-card" style="display:none;"></div>

      <div class="map-bottom-panel" id="jp-map-bottom">
        <div class="map-hint" id="jp-map-hint">${t('atlas.loading')}</div>
        <div class="jp-map-controls-rail" id="jp-map-controls-rail" role="group" aria-label="Atlas controls">
          <button type="button" class="jp-map-ctrl-btn is-pill" id="jp-map-toggle-thumbs" aria-pressed="false" title="${t('atlas.dotsOnlyOn')}" aria-label="${t('atlas.dotsOnlyOn')}">
            ${renderInlineIcon('eye', { size: 16, color: 'currentColor' })}
            <span class="jp-map-ctrl-label">${t('atlas.dotsOnlyShort')}</span>
          </button>
          <div class="jp-map-zoom-group">
            <button type="button" class="jp-map-ctrl-btn" id="jp-map-zoom-out" title="${t('atlas.zoomOut')}" aria-label="${t('atlas.zoomOut')}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14"/></svg>
            </button>
            <div class="jp-map-zoom-divider"></div>
            <button type="button" class="jp-map-ctrl-btn" id="jp-map-zoom-in" title="${t('atlas.zoomIn')}" aria-label="${t('atlas.zoomIn')}">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
            </button>
          </div>
          <button type="button" class="jp-map-ctrl-btn" id="jp-map-locate" title="${t('atlas.locateTitle')}" aria-label="${t('atlas.locateTitle')}">
            ${renderInlineIcon('target', { size: 16, color: 'currentColor' })}
          </button>
          <button type="button" class="jp-map-ctrl-btn" id="jp-map-fit-all" title="${t('atlas.fitAllTitle')}" aria-label="${t('atlas.fitAllTitle')}">
            ${renderInlineIcon('globe', { size: 16, color: 'currentColor' })}
          </button>
          <button type="button" class="jp-map-ctrl-btn is-danger" id="jp-map-clear-pin" title="${t('atlas.clearPin')}" aria-label="${t('atlas.clearPin')}" style="display:none;">
            ${renderInlineIcon('close', { size: 15, color: 'currentColor' })}
          </button>
        </div>
        <div class="map-bottom-actions">
          <button type="button" class="sub-fn-btn" id="jp-map-back" style="width:auto;padding:8px 14px;">${t('atlas.backToMosaic')}</button>
          <button type="button" class="sub-fn-btn primary-md" id="jp-map-apply" style="flex:1;">${t('atlas.viewMosaic')}</button>
        </div>
      </div>
    `;

    this.mapHost = this.layerEl.querySelector('#jp-map-host');
    this.dotsCanvas = this.layerEl.querySelector('#jp-atlas-dots-canvas');
    this.searchInput = this.layerEl.querySelector('#jp-map-search');
    this.clearInputBtn = this.layerEl.querySelector('#jp-map-clear-input');
    this.suggestionsEl = this.layerEl.querySelector('#jp-map-suggestions');
    this.atlasFiltersEl = this.layerEl.querySelector('#jp-atlas-filters');
    this.chipsEl = this.layerEl.querySelector('#jp-map-chips');
    this.detailEl = this.layerEl.querySelector('#jp-atlas-detail');
    this.bottomPanelEl = this.layerEl.querySelector('#jp-map-bottom');
    this.hintEl = this.layerEl.querySelector('#jp-map-hint');
    this.applyBtn = this.layerEl.querySelector('#jp-map-apply');
    this.backBtn = this.layerEl.querySelector('#jp-map-back');
    this.toggleThumbsBtn = this.layerEl.querySelector('#jp-map-toggle-thumbs');
    this.zoomInBtn = this.layerEl.querySelector('#jp-map-zoom-in');
    this.zoomOutBtn = this.layerEl.querySelector('#jp-map-zoom-out');
    this.fitAllBtn = this.layerEl.querySelector('#jp-map-fit-all');
    this.locateBtn = this.layerEl.querySelector('#jp-map-locate');
    this.clearPinBtn = this.layerEl.querySelector('#jp-map-clear-pin');

    this.toggleThumbsBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.hideThumbnails = !this.hideThumbnails;
      this.toggleThumbsBtn.classList.toggle('is-active', this.hideThumbnails);
      this.toggleThumbsBtn.setAttribute('aria-pressed', String(this.hideThumbnails));
      const tip = this.hideThumbnails ? t('atlas.dotsOnlyOff') : t('atlas.dotsOnlyOn');
      this.toggleThumbsBtn.setAttribute('title', tip);
      this.toggleThumbsBtn.setAttribute('aria-label', tip);
      this.renderAtlasOverlays();
      this.scheduleDrawPresenceDots();
      this.renderChipsAndSummary();
      this.onShowToast?.(this.hideThumbnails ? t('atlas.dotsOnlyToastOn') : t('atlas.dotsOnlyToastOff'));
    });
    this.zoomInBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._fittedAllOnce = false;
      this.map?.zoomIn({ duration: 220 });
    });
    this.zoomOutBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._fittedAllOnce = false;
      this.map?.zoomOut({ duration: 220 });
    });
    this.fitAllBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.selectedMarker) this.clearSelectionMarker({ notify: true });
      const visibleCount = this.getVisibleFilteredMappedEntries().length;
      const action = resolveGlobalViewAction({
        alreadyFittedAll: this._fittedAllOnce,
        hasPoints: visibleCount > 0
      });
      if (action === 'world_overview' && this.map) {
        this._fittedAllOnce = false;
        this.map.flyTo({ center: [-25, 18], zoom: 1.6, duration: 550 });
        this.onShowToast?.(t('atlas.worldViewToast'));
      } else {
        this._fittedAllOnce = true;
        this.fitAllMappedItems({ animate: true });
        this.onShowToast?.(t('atlas.fitAllToast', { count: visibleCount }));
      }
    });
    this.locateBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this._fittedAllOnce = false;
      this.locateUser();
    });
    this.clearPinBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.clearSelectionMarker({ notify: true });
      this.onShowToast?.(t('atlas.pinClearedToast'));
    });

    this.searchInput.addEventListener('input', () => {
      const val = this.searchInput.value.trim();
      this.clearInputBtn.style.display = val ? 'inline-flex' : 'none';
      this.schedulePlaceSearch(val);
    });

    this.searchInput.addEventListener('focus', () => {
      this.schedulePlaceSearch(this.searchInput.value.trim());
    });

    this.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const firstBtn = this.suggestionsEl.querySelector('.map-suggestion-item');
        if (firstBtn) firstBtn.click();
      }
    });

    this.clearInputBtn.addEventListener('click', () => {
      this.searchInput.value = '';
      this.clearInputBtn.style.display = 'none';
      this.suggestionsEl.style.display = 'none';
      if (this.selectedMarker) {
        this.clearSelectionMarker({ notify: true });
        this.onShowToast?.(t('atlas.pinClearedToast'));
      }
      this.searchInput.focus();
    });

    this.backBtn.addEventListener('click', () => {
      this.close();
      this.onClose?.();
    });

    this.applyBtn.addEventListener('click', () => {
      if (this.mode === 'atlas') {
        if (this.userProfile === 'PE' || this.userProfile === 'PP') {
          this.openCreateEventPrompt();
        } else {
          const focusedEntry = this.focusedItemId
            ? this.lastAtlasPartition?.mapped?.find((e) => e.item?.id === this.focusedItemId)
            : null;
          if (focusedEntry && !this._piCenteredFocus) {
            const view = computeBalancedFocusView(
              focusedEntry.base,
              this.lastAtlasPartition.mapped.map((e) => e.base)
            );
            if (view && this.map) {
              this.map.flyTo({ center: view.center, zoom: view.zoom, duration: 520 });
              this._piCenteredFocus = true;
              this.renderChipsAndSummary();
              return;
            }
          }
          this.fitAllMappedItems({ animate: true });
          this._piCenteredFocus = false;
          this.renderChipsAndSummary();
        }
        return;
      }
      this.close();
      this.onApplyLocation?.(this.currentLocation);
    });
  }

  recomputePartition() {
    this.lastAtlasPartition = partitionAtlasItems(this.allItems, KNOWN_HUBS);
    this.itemsById = new Map();
    for (const entry of this.lastAtlasPartition.mapped) {
      if (entry.item?.id) this.itemsById.set(entry.item.id, entry.item);
    }
  }

  async initMapIfNeeded() {
    if (this.map) return;
    if (this.mapInitPromise) return this.mapInitPromise;

    this.mapInitPromise = (async () => {
      const maplibregl = await loadMapLibre();
      this.maplibregl = maplibregl;

      const map = new maplibregl.Map({
        container: this.mapHost,
        style: ESRI_LIGHT_GRAY_STYLE,
        center: [-64.5, 9.8], // [lng, lat]
        zoom: 4,
        minZoom: 1.5,
        maxZoom: 18,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        attributionControl: { compact: true }
      });

      this.map = map;

      map.on('movestart', (ev) => {
        if (ev?.originalEvent) this._fittedAllOnce = false;
      });

      map.on('error', () => {
        if (!this.mapReady && !this.usedFallbackStyle && this.map) {
          this.usedFallbackStyle = true;
          this.map.setStyle(OSM_RASTER_FALLBACK_STYLE);
        }
      });

      map.on('load', () => {
        this.mapReady = true;
        this.renderCatalogHubs();
        this.syncGpuUfSource();
        this.scheduleDrawPresenceDots();
        this.scheduleRenderDomOverlays(0);
      });

      map.on('style.load', () => {
        this.mapReady = true;
        this.renderCatalogHubs();
        this.syncGpuUfSource();
        this.scheduleDrawPresenceDots();
        this.scheduleRenderDomOverlays(0);
      });

      map.on('move', () => {
        if (this.mode === 'atlas') this.scheduleDrawPresenceDots();
      });

      map.on('zoom', () => {
        if (this.mode === 'atlas') this.scheduleDrawPresenceDots();
      });

      map.on('resize', () => {
        if (this.mode === 'atlas') this.scheduleDrawPresenceDots();
      });

      map.on('moveend', () => {
        if (this.mode === 'atlas') this.scheduleRenderDomOverlays(70);
      });

      map.on('zoomend', () => {
        if (this.mode === 'atlas') this.scheduleRenderDomOverlays(50);
      });

      map.on('mousemove', (e) => {
        if (this.mode === 'atlas' && this.map && (this.hideThumbnails || this.map.getZoom() < 9.5)) {
          const hit = this.findNearestPresencePoint(e.point, 18);
          this.map.getCanvas().style.cursor = hit ? 'pointer' : '';
        }
      });

      map.on('click', async (e) => {
        this.suggestionsEl.style.display = 'none';
        if (this.activeDetail) {
          this.hideAtlasDetail();
          return;
        }
        // En modo Atlas (exploración visual), no fijar un selectedLocation global por tocar el fondo
        if (this.mode === 'atlas') {
          const zoomNow = this.map ? this.map.getZoom() : 0;
          if (this.map && (this.hideThumbnails || zoomNow < 9.5)) {
            const hit = this.findNearestPresencePoint(e.point, 18);
            if (hit) {
              if (this.hideThumbnails && zoomNow >= 12.2 && hit.item) {
                this.onSelectIdu?.(hit.item);
              } else if (this.hideThumbnails && zoomNow >= 12.2 && hit.isLightweightPoint) {
                this.onShowToast?.(t('atlas.macroToast', { label: hit.label || t('atlas.ufiGlobal') }));
              } else {
                const nextZoom = Math.min(13.5, Math.max(10.8, zoomNow + 2.4));
                const targetLng = Number.isFinite(hit.dispLng) ? hit.dispLng : hit.lng;
                const targetLat = Number.isFinite(hit.dispLat) ? hit.dispLat : hit.lat;
                this.map.easeTo({ center: [targetLng, targetLat], zoom: nextZoom, duration: 420 });
              }
            }
          }
          return;
        }
        const { lat, lng } = e.lngLat;
        this.placeSelectionMarker(lat, lng);
        this.hintEl.textContent = 'Identificando sitio, calle o ciudad…';
        const loc = await this.reverseGeocode(lat, lng);
        this.selectLocation(loc, false);
      });
    })();

    return this.mapInitPromise;
  }

  clearMarkerList(list) {
    while (list.length > 0) {
      const m = list.pop();
      try { m.remove(); } catch {}
    }
  }

  syncGpuUfSource() {
    const showUf = this.mode === 'atlas' && (this.atlasFilter === 'all' || this.atlasFilter === 'own' || this.atlasFilter === 'ufi' || this.atlasFilter === 'matched');
    const rawPoints = [];
    const vaultInstalledMs = getStoredVaultInstalledMs();

    this.extraLightweightPoints = (this.mode === 'atlas' && this.globalAtlasPoints.length > 0)
      ? mergeAtlasPointsWithCatalog(this.lastAtlasPartition.mapped, this.globalAtlasPoints, { localNodeId: this.localNodeId })
      : [];

    if (showUf) {
      for (const { item, base } of this.lastAtlasPartition.mapped) {
        const isOwn = Boolean(item.isUserUpload);
        if (this.atlasFilter === 'own' && !isOwn) continue;
        if (this.atlasFilter === 'ufi' && isOwn) continue;
        if (this.atlasFilter === 'matched' && !(this.matchedItemIds && this.matchedItemIds.has(item.id))) continue;
        const isFocused = this.focusedItemId === item.id;
        const style = resolveAtlasFrameStyle(item, {
          isSelected: isFocused,
          vaultInstalledMs
        });
        rawPoints.push({
          id: item.id,
          item,
          lng: base.lng,
          lat: base.lat,
          precision: base.precision || 'macro_coords',
          isFocused,
          color: style.color,
          priority: style.priority
        });
      }

      if (this.atlasFilter !== 'matched' && this.extraLightweightPoints.length > 0) {
        for (const lp of this.extraLightweightPoints) {
          if (this.atlasFilter === 'own' && !lp.isOwn) continue;
          if (this.atlasFilter === 'ufi' && lp.isOwn) continue;
          const color = (lp.isLive || lp.hasExif)
            ? '#137333'
            : (lp.isOwn ? '#0B57D0' : '#007B83');
          const priority = lp.isLive ? 3 : (lp.hasExif ? 2 : 0);
          rawPoints.push({
            id: lp.id,
            item: null,
            lng: lp.lng,
            lat: lp.lat,
            precision: lp.precision || 'macro_coords',
            isFocused: false,
            isLightweightPoint: true,
            label: lp.label || '',
            color,
            priority
          });
        }
      }
    }

    const { points, cells } = computeOrganicCellDispersion(rawPoints);
    // Ordenar ascendente para pintar encima los marcos de mayor prioridad (Seleccionada, cámara en vivo, EXIF GPS...)
    points.sort((a, b) => a.priority - b.priority);
    cells.sort((a, b) => a.priority - b.priority);
    this.presencePoints = points;
    this.presenceCells = cells;
    this.scheduleDrawPresenceDots();
  }

  scheduleDrawPresenceDots() {
    if (this._dotsRafPending) return;
    this._dotsRafPending = true;
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (cb) => setTimeout(cb, 16);
    raf(() => {
      this._dotsRafPending = false;
      this.drawPresenceDots();
    });
  }

  drawPresenceDots() {
    const canvas = this.dotsCanvas;
    const map = this.map;
    if (!canvas) return;
    const rect = this.mapHost?.getBoundingClientRect();
    const cssW = Math.max(0, Math.round(rect?.width || canvas.clientWidth || 0));
    const cssH = Math.max(0, Math.round(rect?.height || canvas.clientHeight || 0));
    if (cssW <= 0 || cssH <= 0) return;

    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const showUf = this.atlasFilter === 'all' || this.atlasFilter === 'own' || this.atlasFilter === 'ufi' || this.atlasFilter === 'matched';
    if (!this.isOpenFlag || this.mode !== 'atlas' || !map || !this.mapReady || !showUf) return;
    const zoom = map.getZoom();
    if ((!this.hideThumbnails && zoom >= 9.5) || !this.presencePoints.length) return;

    const { radius, strokeWidth } = computePresenceDotStyle(zoom, { dotsOnly: this.hideThumbnails });
    const bounds = map.getBounds();
    const padLng = Math.abs(bounds.getEast() - bounds.getWest()) * 0.12;
    const padLat = Math.abs(bounds.getNorth() - bounds.getSouth()) * 0.12;
    const minLng = bounds.getWest() - padLng;
    const maxLng = bounds.getEast() + padLng;
    const minLat = bounds.getSouth() - padLat;
    const maxLat = bounds.getNorth() + padLat;
    const ORGANIC_EXPAND_ZOOM = 8.5;

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = strokeWidth;

    let focusedPt = null;
    if (zoom < ORGANIC_EXPAND_ZOOM && this.presenceCells.length > 0) {
      // Vista global/regional: 1 punto agregado por celda macro (60 fps y lectura clara de densidad)
      for (const cell of this.presenceCells) {
        if (cell.lng < minLng || cell.lng > maxLng || cell.lat < minLat || cell.lat > maxLat) continue;
        const pt = map.project([cell.lng, cell.lat]);
        if (pt.x < -20 || pt.x > cssW + 20 || pt.y < -20 || pt.y > cssH + 20) continue;
        const cellR = computeClusterDotRadius(radius, cell.count);
        if (this.hideThumbnails && cell.hasFocused) {
          focusedPt = { pt, r: cellR };
          continue;
        }
        if (cell.count >= 3) {
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, cellR + 3.5, 0, Math.PI * 2);
          ctx.fillStyle = cell.color;
          ctx.globalAlpha = 0.22;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, cellR, 0, Math.PI * 2);
        ctx.fillStyle = cell.color;
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = strokeWidth;
        ctx.stroke();
      }
    } else {
      // Vista cercana: nube orgánica pre-calculada dentro de la celda macro de cada ficha
      for (const p of this.presencePoints) {
        const lng = Number.isFinite(p.dispLng) ? p.dispLng : p.lng;
        const lat = Number.isFinite(p.dispLat) ? p.dispLat : p.lat;
        if (lng < minLng || lng > maxLng || lat < minLat || lat > maxLat) continue;
        const pt = map.project([lng, lat]);
        if (pt.x < -16 || pt.x > cssW + 16 || pt.y < -16 || pt.y > cssH + 16) continue;
        if (this.hideThumbnails && this.focusedItemId && p.id === this.focusedItemId) {
          focusedPt = { pt, r: radius };
          continue;
        }
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.stroke();
      }
    }

    // En modo Solo puntos, destacar el Foco Central con doble aro azul limpio (sin tarjeta gigante)
    if (focusedPt) {
      const fr = focusedPt.r || radius;
      ctx.beginPath();
      ctx.arc(focusedPt.pt.x, focusedPt.pt.y, fr + 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = '#0B57D0';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(focusedPt.pt.x, focusedPt.pt.y, fr + 1.5, 0, Math.PI * 2);
      ctx.fillStyle = '#0B57D0';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  findNearestPresencePoint(point, maxDistPx = 16) {
    const map = this.map;
    if (!map || !point) return null;
    const zoom = map.getZoom();
    let best = null;
    let bestDist = maxDistPx;
    if (zoom < 8.5 && this.presenceCells.length > 0) {
      for (let i = this.presenceCells.length - 1; i >= 0; i--) {
        const cell = this.presenceCells[i];
        const pt = map.project([cell.lng, cell.lat]);
        const d = Math.hypot(pt.x - point.x, pt.y - point.y);
        if (d <= bestDist) {
          bestDist = d;
          best = cell.leadPoint;
        }
      }
      return best;
    }
    if (!this.presencePoints.length) return null;
    // Recorrer de mayor a menor prioridad usando coordenadas orgánicas dispersas
    for (let i = this.presencePoints.length - 1; i >= 0; i--) {
      const p = this.presencePoints[i];
      const lng = Number.isFinite(p.dispLng) ? p.dispLng : p.lng;
      const lat = Number.isFinite(p.dispLat) ? p.dispLat : p.lat;
      const pt = map.project([lng, lat]);
      const d = Math.hypot(pt.x - point.x, pt.y - point.y);
      if (d <= bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  scheduleRenderDomOverlays(delayMs = 70) {
    clearTimeout(this.renderDebounceTimer);
    if (delayMs <= 0) {
      this.renderAtlasOverlays();
      return;
    }
    this.renderDebounceTimer = setTimeout(() => this.renderAtlasOverlays(), delayMs);
  }

  renderCatalogHubs() {
    this.clearMarkerList(this.hubMarkers);
    if (!this.map || !this.maplibregl || this.mode === 'atlas') return;

    const citiesInCatalog = new Set(
      this.allItems.map((it) => normalizeText(it.geografia?.macro?.ciudad)).filter(Boolean)
    );

    KNOWN_HUBS.forEach((hub) => {
      if (!citiesInCatalog.has(normalizeText(hub.city))) return;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'atlas-icon-pin';
      el.title = `${hub.city}, ${hub.country}`;
      el.style.cssText = 'width:26px;height:26px;border-radius:50%;background:#0B57D0;';
      el.innerHTML = renderInlineIcon('pin', { size: 13, color: '#FFFFFF' });
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const loc = buildLocationSpec({
          city: hub.city,
          region: hub.region,
          country: hub.country,
          lat: hub.lat,
          lng: hub.lng
        });
        this.selectLocation(loc, true);
      });
      const marker = new this.maplibregl.Marker({ element: el })
        .setLngLat([hub.lng, hub.lat])
        .addTo(this.map);
      this.hubMarkers.push(marker);
    });
  }

  renderAtlasOverlays() {
    this.clearMarkerList(this.thumbMarkers);
    this.clearMarkerList(this.ccMarkers);
    this.clearMarkerList(this.eventMarkers);

    const map = this.map;
    if (!map || !this.maplibregl || !this.mapReady || this.mode !== 'atlas') return;

    const zoom = map.getZoom();
    const showUf = this.atlasFilter === 'all' || this.atlasFilter === 'own' || this.atlasFilter === 'ufi' || this.atlasFilter === 'matched';
    const showCc = this.atlasFilter === 'all' || this.atlasFilter === 'cc';
    const showEvents = this.atlasFilter === 'all' || this.atlasFilter === 'events';
    const isPresenceDots = showUf && (this.hideThumbnails || zoom < 9.5);
    const renderThumbs = shouldRenderAtlasThumbnails({ mode: this.mode, hideThumbnails: this.hideThumbnails });
    const isGalleryTotals = renderThumbs && showUf && zoom >= 9.5 && zoom < 12.2;
    const isPhotoTotals = renderThumbs && showUf && zoom >= 12.2 && zoom < 14.2;
    const isUnfoldMode = renderThumbs && showUf && zoom >= 14.2;
    const vaultInstalledMs = getStoredVaultInstalledMs();

    // Puntos de presencia sobre lienzo 2D DPR-aware (< 9.5 en vista normal; todos los zooms en Solo puntos)
    this.scheduleDrawPresenceDots();

    const focusedEntry = this.focusedItemId
      ? this.lastAtlasPartition.mapped.find((e) => {
          if (e.item?.id !== this.focusedItemId) return false;
          const isOwn = Boolean(e.item?.isUserUpload);
          if (this.atlasFilter === 'own' && !isOwn) return false;
          if (this.atlasFilter === 'ufi' && isOwn) return false;
          if (this.atlasFilter === 'matched' && !(this.matchedItemIds && this.matchedItemIds.has(e.item.id))) return false;
          return true;
        })
      : null;

    // Foco Central persistente en vista regional/global solo cuando se permiten miniaturas
    if (renderThumbs && isPresenceDots && focusedEntry) {
      const fItem = focusedEntry.item;
      const thumb = fItem.thumbnailUrl || fItem.mediaUrl || '';
      const rawTag = this.currentTextQuery
        ? t('atlas.focusTagPrefix', { text: this.currentTextQuery.slice(0, 14) })
        : t('atlas.focusCentral');
      const safeTag = rawTag.replace(/[<>&"']/g, '');
      const safeTitle = String(fItem.title || fItem.id || '').replace(/[<>&"']/g, '');
      const rootEl = document.createElement('div');
      rootEl.style.zIndex = '40';
      rootEl.innerHTML = `<div class="atlas-marker-inner"><span class="atlas-selected-tag">${safeTag}</span><div class="atlas-thumb-marker is-selected-focus" style="border-color:#0B57D0;" title="${safeTitle}"><img src="${thumb}" alt="${safeTitle}" /></div></div>`;
      rootEl.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (map.getZoom() < 12) {
          map.easeTo({ center: [focusedEntry.base.lng, focusedEntry.base.lat], zoom: 13.5, duration: 480 });
        } else {
          this.onSelectIdu?.(fItem);
        }
      });
      const focusMarker = new this.maplibregl.Marker({ element: rootEl, anchor: 'center' })
        .setLngLat([focusedEntry.base.lng, focusedEntry.base.lat])
        .addTo(map);
      this.thumbMarkers.push(focusMarker);
    }

    if (isGalleryTotals || isPhotoTotals || isUnfoldMode) {
      const bounds = map.getBounds();
      const padLng = Math.abs(bounds.getEast() - bounds.getWest()) * 0.2;
      const padLat = Math.abs(bounds.getNorth() - bounds.getSouth()) * 0.2;
      const minLng = bounds.getWest() - padLng;
      const maxLng = bounds.getEast() + padLng;
      const minLat = bounds.getSouth() - padLat;
      const maxLat = bounds.getNorth() + padLat;

      const visibleEntries = [];
      for (const { item, base } of this.lastAtlasPartition.mapped) {
        const isOwn = Boolean(item.isUserUpload);
        if (this.atlasFilter === 'own' && !isOwn) continue;
        if (this.atlasFilter === 'ufi' && isOwn) continue;
        if (this.atlasFilter === 'matched' && !(this.matchedItemIds && this.matchedItemIds.has(item.id))) continue;
        if (base.lng < minLng || base.lng > maxLng || base.lat < minLat || base.lat > maxLat) continue;
        visibleEntries.push({ item, lat: base.lat, lng: base.lng, label: base.label });
      }

      const cellPx = isGalleryTotals ? 44 : (isUnfoldMode ? 48 : 46);
      const ufGroups = clusterPointsByScreenGrid(
        visibleEntries,
        (entry) => map.project([entry.lng, entry.lat]),
        cellPx
      );

      let totalThumbsRendered = 0;
      const MAX_THUMBS_ON_SCREEN = 60;

      for (const grp of ufGroups) {
        if (totalThumbsRendered >= MAX_THUMBS_ON_SCREEN) break;
        // Ordenar poniendo primero la UF seleccionada y luego la de mayor prioridad de marco
        const ordered = [...grp.entries].sort((a, b) => {
          const sa = resolveAtlasFrameStyle(a.item, { isSelected: this.focusedItemId === a.item.id, vaultInstalledMs });
          const sb = resolveAtlasFrameStyle(b.item, { isSelected: this.focusedItemId === b.item.id, vaultInstalledMs });
          return sb.priority - sa.priority;
        });

        if (isGalleryTotals) {
          totalThumbsRendered++;
          const lead = ordered[0].item;
          const isSelectedFocus = this.focusedItemId === lead.id;
          const frame = resolveAtlasFrameStyle(lead, { isSelected: isSelectedFocus, vaultInstalledMs });
          const galleryCount = countUniqueGalleries(ordered.map((e) => e.item));
          const ufCount = ordered.length;
          const gLabel = galleryCount === 1 ? t('atlas.gallerySingular') : t('atlas.galleryPlural');

          const rootEl = document.createElement('div');
          rootEl.style.zIndex = isSelectedFocus ? '30' : '5';
          rootEl.innerHTML = `<div class="atlas-marker-inner"><button type="button" class="atlas-gallery-pill" style="background:${frame.color};" title="${t('atlas.galleryPillTitle', { galleries: galleryCount, label: gLabel, count: ufCount, zone: grp.label || t('atlas.thisZone') })}">${galleryCount} G</button></div>`;
          rootEl.addEventListener('click', (ev) => {
            ev.stopPropagation();
            map.easeTo({ center: [grp.lng, grp.lat], zoom: 13.0, duration: 450 });
          });
          const marker = new this.maplibregl.Marker({ element: rootEl, anchor: 'center' })
            .setLngLat([grp.lng, grp.lat])
            .addTo(map);
          this.thumbMarkers.push(marker);
        } else if (!isUnfoldMode || ordered.length === 1) {
          totalThumbsRendered++;
          const lead = ordered[0].item;
          const count = ordered.length;
          const isSelectedFocus = this.focusedItemId === lead.id;
          const frame = resolveAtlasFrameStyle(lead, { isSelected: isSelectedFocus, vaultInstalledMs });
          const thumb = lead.thumbnailUrl || lead.mediaUrl;
          const badgeHtml = count > 1
            ? `<span class="atlas-thumb-count" style="background:${frame.color};">${count}</span>`
            : '';
          const selectedTagHtml = isSelectedFocus ? '<span class="atlas-selected-tag">Seleccionada</span>' : '';

          // NUNCA poner position:relative en el elemento raíz del Marker de MapLibre
          const rootEl = document.createElement('div');
          rootEl.style.zIndex = isSelectedFocus ? '30' : '5';
          rootEl.innerHTML = `<div class="atlas-marker-inner">${selectedTagHtml}<div class="atlas-thumb-marker ${isSelectedFocus ? 'is-selected-focus' : ''}" style="border-color:${frame.color};" title="${lead.title || lead.id}"><img src="${thumb}" alt="${lead.title || ''}" />${badgeHtml}</div></div>`;
          rootEl.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (count > 1) {
              map.easeTo({ center: [grp.lng, grp.lat], zoom: 15.6, duration: 480 });
            } else {
              this.onSelectIdu?.(lead);
            }
          });
          const marker = new this.maplibregl.Marker({ element: rootEl, anchor: 'center' })
            .setLngLat([grp.lng, grp.lat])
            .addTo(map);
          this.thumbMarkers.push(marker);
        } else {
          // Nivel 5 (zoom >= 14.2): desplegar imágenes en abanico concéntrico alrededor del anclaje real
          const maxShow = Math.min(ordered.length, 24, MAX_THUMBS_ON_SCREEN - totalThumbsRendered);
          const offsets = computeZoomProportionalSpread(maxShow, zoom, { minUnfoldZoom: 14.2, maxItems: 24 });
          const anchorPt = map.project([grp.lng, grp.lat]);

          for (let i = 0; i < maxShow && i < offsets.length; i++) {
            totalThumbsRendered++;
            const entry = ordered[i];
            const item = entry.item;
            const isSelectedFocus = this.focusedItemId === item.id;
            const frame = resolveAtlasFrameStyle(item, { isSelected: isSelectedFocus, vaultInstalledMs });
            const thumb = item.thumbnailUrl || item.mediaUrl;
            const selectedTagHtml = isSelectedFocus ? '<span class="atlas-selected-tag">Seleccionada</span>' : '';
            const off = offsets[i];
            const targetLngLat = (off.dx === 0 && off.dy === 0)
              ? [grp.lng, grp.lat]
              : map.unproject([anchorPt.x + off.dx, anchorPt.y + off.dy]);

            const rootEl = document.createElement('div');
            rootEl.style.zIndex = isSelectedFocus ? '30' : '5';
            rootEl.innerHTML = `<div class="atlas-marker-inner">${selectedTagHtml}<div class="atlas-thumb-marker ${isSelectedFocus ? 'is-selected-focus' : ''}" style="border-color:${frame.color};" title="${item.title || item.id}"><img src="${thumb}" alt="${item.title || ''}" /></div></div>`;
            rootEl.addEventListener('click', (ev) => {
              ev.stopPropagation();
              this.onSelectIdu?.(item);
            });
            const marker = new this.maplibregl.Marker({ element: rootEl, anchor: 'center' })
              .setLngLat(targetLngLat)
              .addTo(map);
            this.thumbMarkers.push(marker);
          }

          if (ordered.length > maxShow) {
            const extra = ordered.length - maxShow;
            const overflowLngLat = map.unproject([anchorPt.x, anchorPt.y - 54]);
            const moreBtn = document.createElement('button');
            moreBtn.type = 'button';
            moreBtn.className = 'atlas-overflow-chip';
            moreBtn.textContent = `+${extra} UF`;
            moreBtn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              this.showClusterDrawer(ordered.map((x) => x.item), grp.label);
            });
            const moreMarker = new this.maplibregl.Marker({ element: moreBtn, anchor: 'center' })
              .setLngLat(overflowLngLat)
              .addTo(map);
            this.thumbMarkers.push(moreMarker);
          }
        }
      }
    }

    if (showUf && this.hintEl && !this.activeDetail) {
      const part = this.lastAtlasPartition;
      const extraCount = this.atlasFilter === 'matched' ? 0 : (this.extraLightweightPoints?.length || 0);
      const totalMappedCount = part.mapped.length + extraCount;
      const unlocNote = part.unlocatedCount > 0 ? t('atlas.unlocatedNote', { count: part.unlocatedCount }) : '';
      if (isUnfoldMode) {
        this.hintEl.textContent = t('atlas.hintUnfold');
      } else if (isPhotoTotals) {
        this.hintEl.textContent = t('atlas.hintPhotoGroups', { note: unlocNote });
      } else if (isGalleryTotals) {
        this.hintEl.textContent = t('atlas.hintGalleryGroups', { note: unlocNote });
      } else if (isPresenceDots && this.focusedItem && !focusedEntry) {
        const focusLabel = (this.currentTextQuery || this.focusedItem.title || 'UF').slice(0, 20);
        this.hintEl.textContent = t('atlas.hintFocusUnlocated', { focus: focusLabel, count: totalMappedCount });
      } else if (isPresenceDots && focusedEntry && this.currentTextQuery) {
        this.hintEl.textContent = t('atlas.hintFocusCentered', { focus: this.currentTextQuery.slice(0, 18), count: totalMappedCount });
      } else {
        this.hintEl.textContent = t('atlas.hintMappedPhotos', { count: totalMappedCount, note: unlocNote });
      }
    }

    if (showCc) {
      const isTinyDot = zoom < 8;
      const isCompact = zoom >= 8 && zoom < 11;
      for (const col of this.atlasCollections) {
        const coords = parseValidAtlasCoord(col.macro?.lat, col.macro?.lng);
        if (!coords) continue;
        const shortTitle = String(col.title || col.kind || 'CP').replace(/^(CC|CP)\s*·\s*/i, '').slice(0, 18);
        const rootEl = document.createElement('div');
        if (isTinyDot) {
          rootEl.innerHTML = `<div class="atlas-marker-inner"><button type="button" class="atlas-event-tiny-dot" style="background:#137333;" title="${col.kind || 'CP'} · ${col.title || ''}"></button></div>`;
          rootEl.addEventListener('click', (ev) => {
            ev.stopPropagation();
            map.easeTo({ center: [coords.lng, coords.lat], zoom: 10.6, duration: 450 });
          });
        } else if (isCompact) {
          rootEl.innerHTML = `<div class="atlas-marker-inner"><button type="button" class="atlas-icon-pin" style="width:28px;height:28px;border-radius:50%;background:#137333;" title="${col.kind || 'CP'} · ${col.title || ''}">${renderInlineIcon('layers', { size: 14, color: '#FFFFFF' })}</button></div>`;
          rootEl.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.showAtlasDetail({ kind: 'CC', data: col });
          });
        } else {
          rootEl.innerHTML = `<div class="atlas-marker-inner"><button type="button" class="atlas-pill-marker is-cc">${renderInlineIcon('layers', { size: 12, color: '#FFFFFF' })}<span>${col.kind || 'CP'} · ${shortTitle}</span></button></div>`;
          rootEl.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.showAtlasDetail({ kind: 'CC', data: col });
          });
        }
        const marker = new this.maplibregl.Marker({ element: rootEl, anchor: 'center' })
          .setLngLat([coords.lng, coords.lat])
          .addTo(map);
        this.ccMarkers.push(marker);
      }
    }

    if (showEvents) {
      const eventEntries = [];
      for (const evt of this.atlasEvents) {
        const coords = parseValidAtlasCoord(evt.macro?.lat, evt.macro?.lng);
        if (!coords) continue;
        eventEntries.push({ evt, lat: coords.lat, lng: coords.lng, label: evt.macro?.ciudad || evt.title });
      }
      const isTinyDot = zoom < 8;
      const isCompact = zoom >= 8 && zoom < 11;
      const evtCellPx = isTinyDot ? 22 : (isCompact ? 34 : 18);
      const evtGroups = clusterPointsByScreenGrid(
        eventEntries,
        (entry) => map.project([entry.lng, entry.lat]),
        evtCellPx
      );

      for (const grp of evtGroups) {
        const lead = grp.entries[0].evt;
        const count = grp.entries.length;
        const k = String(lead?.kind || '').toLowerCase();
        const isContest = k.includes('concurso');
        const isMission = k.includes('mision') || k.includes('misión') || k.includes('investig');
        const bg = isContest ? '#7C3AED' : (isMission ? '#137333' : '#EA8600');
        const iconName = isContest ? 'trophy' : (isMission ? 'target' : 'calendar');

        const rootEl = document.createElement('div');
        if (isTinyDot) {
          rootEl.innerHTML = `<div class="atlas-marker-inner"><button type="button" class="atlas-event-tiny-dot" style="background:${bg};" title="${lead.organizerRole || 'PE'} · ${lead.kind || 'Evento'}: ${lead.title || ''}"></button></div>`;
          rootEl.addEventListener('click', (ev) => {
            ev.stopPropagation();
            map.easeTo({ center: [grp.lng, grp.lat], zoom: 9.8, duration: 450 });
          });
        } else if (count > 1) {
          rootEl.innerHTML = `<div class="atlas-marker-inner"><button type="button" class="atlas-icon-pin" style="width:30px;height:30px;border-radius:50%;background:${bg};" title="${count} eventos en esta zona">${renderInlineIcon(iconName, { size: 14, color: '#FFFFFF' })}</button><span class="atlas-thumb-count" style="right:-4px;bottom:-4px;background:${bg};">${count}</span></div>`;
          rootEl.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (isCompact) {
              map.easeTo({ center: [grp.lng, grp.lat], zoom: 12, duration: 450 });
            } else if (zoom < 13) {
              map.easeTo({ center: [grp.lng, grp.lat], zoom: Math.min(14, zoom + 2.5), duration: 450 });
            } else {
              this.showAtlasDetail({ kind: 'EVENT', data: lead });
            }
          });
        } else if (isCompact) {
          rootEl.innerHTML = `<div class="atlas-marker-inner"><button type="button" class="atlas-icon-pin" style="width:30px;height:30px;border-radius:50%;background:${bg};" title="${lead.organizerRole || 'PE'} · ${lead.kind || 'Evento'}: ${lead.title || ''}">${renderInlineIcon(iconName, { size: 14, color: '#FFFFFF' })}</button></div>`;
          rootEl.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.showAtlasDetail({ kind: 'EVENT', data: lead });
          });
        } else {
          rootEl.innerHTML = `<div class="atlas-marker-inner"><button type="button" class="atlas-pill-marker is-event" style="background:${bg};">${renderInlineIcon(iconName, { size: 12, color: '#FFFFFF' })}<span>${lead.organizerRole || 'PE'} · ${lead.kind || 'Evento'}</span></button></div>`;
          rootEl.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.showAtlasDetail({ kind: 'EVENT', data: lead });
          });
        }
        const marker = new this.maplibregl.Marker({ element: rootEl, anchor: 'center' })
          .setLngLat([grp.lng, grp.lat])
          .addTo(map);
        this.eventMarkers.push(marker);
      }
    }
  }

  renderAtlasFilterStrip() {
    if (this.mode !== 'atlas') {
      this.atlasFiltersEl.style.display = 'none';
      return;
    }
    const part = this.lastAtlasPartition;
    const extras = this.globalAtlasPoints.length > 0
      ? mergeAtlasPointsWithCatalog(part.mapped, this.globalAtlasPoints, { localNodeId: this.localNodeId })
      : [];
    let extraOwn = 0;
    let extraUfi = 0;
    for (const lp of extras) {
      if (lp.isOwn) extraOwn++;
      else extraUfi++;
    }
    const filters = [
      { id: 'all', icon: 'globe', label: t('atlas.filterAll', { count: part.mapped.length + extras.length }) }
    ];
    if (this.searchActive && this.matchedItemIds && this.matchedItemIds.size > 0) {
      const matchedMappedCount = part.mapped.filter((e) => this.matchedItemIds.has(e.item?.id)).length;
      filters.push({ id: 'matched', icon: 'search', label: t('atlas.filterMatched', { count: matchedMappedCount }) });
    }
    filters.push(
      { id: 'own', icon: 'camera', label: t('atlas.filterOwn', { count: part.ownCount + extraOwn }) },
      { id: 'ufi', icon: 'globe', label: t('atlas.filterCommunity', { count: part.ufiCount + extraUfi }) },
      { id: 'cc', icon: 'layers', label: t('atlas.filterCols', { count: this.atlasCollections.length }) },
      { id: 'events', icon: 'trophy', label: t('atlas.filterEvents', { count: this.atlasEvents.length }) }
    );
    if (part.unlocatedCount > 0) {
      filters.push({ id: 'unlocated', icon: 'image', label: t('atlas.filterUnlocated', { count: part.unlocatedCount }) });
    }

    this.atlasFiltersEl.style.display = 'flex';
    this.atlasFiltersEl.innerHTML = filters
      .map((f) => {
        const isActive = this.atlasFilter === f.id;
        const icColor = isActive ? '#FFFFFF' : '#5F6368';
        return `<button type="button" class="atlas-filter-chip ${isActive ? 'active' : ''}" data-af="${f.id}">${renderInlineIcon(f.icon, { size: 13, color: icColor })}<span>${f.label}</span></button>`;
      })
      .join('');

    this.atlasFiltersEl.querySelectorAll('.atlas-filter-chip').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextFilter = btn.dataset.af;
        if (nextFilter === 'unlocated') {
          this.showClusterDrawer(part.unlocatedItems || [], t('atlas.unlocatedDrawerLabel'));
          return;
        }
        this.atlasFilter = nextFilter;
        this.hideAtlasDetail();
        this.renderAtlasFilterStrip();
        this.syncGpuUfSource();
        this.renderAtlasOverlays();
      });
    });
  }

  showClusterDrawer(items = [], label = t('atlas.macroZone')) {
    this.activeDetail = { kind: 'CLUSTER', data: items };
    this.detailEl.style.display = 'flex';
    const visible = items.slice(0, 60);
    this.detailEl.innerHTML = `
      <div class="atlas-detail-head">
        <div>
          <span class="atlas-detail-badge">${t('atlas.clusterBadge', { count: items.length, label: label || t('atlas.thisZone') })}</span>
          <div class="atlas-detail-title">${t('atlas.clusterTitle')}</div>
        </div>
        <button type="button" class="g1-link-btn" id="atlas-cluster-close">${t('atlas.close')}</button>
      </div>
      <div class="atlas-cluster-grid">
        ${visible.map((it, i) => `
          <button type="button" class="atlas-cluster-thumb" data-cluster-idx="${i}" title="${it.title || it.id}">
            <img src="${it.thumbnailUrl || it.mediaUrl}" alt="${it.title || ''}" />
          </button>
        `).join('')}
      </div>
    `;
    this.detailEl.querySelector('#atlas-cluster-close')?.addEventListener('click', () => this.hideAtlasDetail());
    this.detailEl.querySelectorAll('[data-cluster-idx]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = visible[Number(btn.dataset.clusterIdx)];
        if (item) this.onSelectIdu?.(item);
      });
    });
  }

  showAtlasDetail(entry) {
    this.activeDetail = entry;
    this.bottomPanelEl.style.display = 'none';
    this.detailEl.style.display = 'flex';

    if (entry.kind === 'CC') {
      const col = entry.data;
      const colKind = col.kind === 'CC' ? 'CC' : (col.kind === 'CP' ? 'CP' : 'CC');
      const priceText = Number(col.currentPriceUsd || 0) > 0 ? ` · $${Number(col.currentPriceUsd).toFixed(2)} USD` : '';
      const countText = Array.isArray(col.iduIds) && col.iduIds.length > 0 ? ` · ${col.iduIds.length} UF` : '';
      this.detailEl.innerHTML = `
        <div class="atlas-detail-head">
          <div>
            <span class="atlas-detail-badge">${t('atlas.colBadge', { kind: colKind, role: col.curatorRole || 'PP' })}</span>
            <div class="atlas-detail-title">${col.title}</div>
          </div>
          <button type="button" class="g1-link-btn" id="atlas-detail-close">${t('atlas.close')}</button>
        </div>
        <div class="atlas-detail-desc">${col.description}</div>
        <div class="atlas-detail-meta">${t('atlas.macroZonePrefix')} ${col.macro?.ciudad || ''}${col.macro?.pais ? `, ${col.macro.pais}` : ''}${countText}${priceText} · ${col.curatorName || t('atlas.sponsorPp')}</div>
        <button type="button" class="sub-fn-btn primary-md" id="atlas-open-cc">${t('atlas.openColMosaic', { kind: colKind })}</button>
      `;

      this.detailEl.querySelector('#atlas-detail-close')?.addEventListener('click', () => this.hideAtlasDetail());
      this.detailEl.querySelector('#atlas-open-cc')?.addEventListener('click', () => {
        this.hideAtlasDetail();
        this.close();
        if (col.isCommercialCollection && col.collectionId && this.onFocusCollection) {
          this.onFocusCollection(col.collectionId);
        } else {
          this.onOpenCollectionOrEvent?.(col.tags || [], col.title);
        }
      });
      return;
    }

    const evt = entry.data;
    this.detailEl.innerHTML = `
      <div class="atlas-detail-head">
        <div>
          <span class="atlas-detail-badge">${t('atlas.evtOrganizes', { kind: evt.kind, role: evt.organizerRole })}</span>
          <div class="atlas-detail-title">${evt.title}</div>
        </div>
        <button type="button" class="g1-link-btn" id="atlas-detail-close">${t('atlas.close')}</button>
      </div>
      <div class="atlas-detail-desc">${evt.description}</div>
      <div class="atlas-detail-meta">${evt.macro?.ciudad || ''}, ${evt.macro?.pais || ''} · ${evt.reward}</div>
      <div class="map-bottom-actions">
        <button type="button" class="sub-fn-btn" id="atlas-view-evt-works" style="width:auto;padding:9px 14px;">${t('atlas.viewWorks')}</button>
        <button type="button" class="sub-fn-btn tonal-md" id="atlas-share-evt" style="width:auto;padding:9px 12px;" title="${t('atlas.shareEventTitle')}">${renderInlineIcon('share', { size: 14 })}</button>
        <button type="button" class="sub-fn-btn primary-md" id="atlas-join-evt" style="flex:1;">${t('atlas.joinEventBtn')}</button>
      </div>
    `;

    this.detailEl.querySelector('#atlas-detail-close')?.addEventListener('click', () => this.hideAtlasDetail());
    this.detailEl.querySelector('#atlas-view-evt-works')?.addEventListener('click', () => {
      this.hideAtlasDetail();
      this.close();
      this.onOpenCollectionOrEvent?.(evt.tags || [], evt.title);
    });
    this.detailEl.querySelector('#atlas-join-evt')?.addEventListener('click', () => {
      this.hideAtlasDetail();
      this.close();
      this.onParticipateEvent?.(evt);
    });
    this.detailEl.querySelector('#atlas-share-evt')?.addEventListener('click', () => {
      this.hideAtlasDetail();
      this.close();
      this.onShareEvent?.(evt);
    });
  }

  applyMapGuideCue() {
    if (!this.layerEl) return;
    if (!this.isOpenFlag) {
      this._mapGuideState = applyGuideCueDom(null, this.layerEl, this._mapGuideState);
      return;
    }
    const overlay = this.isCreatingEvent
      ? 'mapCreateEvent'
      : (this.mode === 'search' ? 'mapSearch' : null);
    const cue = computeActiveGuideCue({
      enabled: isVisualGuideEnabled(),
      overlay,
      mapHasLocation: Boolean(parseValidAtlasCoord(this.currentLocation?.lat, this.currentLocation?.lng)),
      mapEvtTitleInput: this.detailEl?.querySelector('#evt-title-in')?.value || ''
    });
    this._mapGuideState = applyGuideCueDom(cue, this.layerEl, this._mapGuideState);
  }

  hideAtlasDetail() {
    this.activeDetail = null;
    this.isCreatingEvent = false;
    this.detailEl.style.display = 'none';
    this.detailEl.innerHTML = '';
    this.bottomPanelEl.style.display = 'flex';
    this.applyMapGuideCue();
  }

  openCreateEventPrompt() {
    const loc = this.currentLocation;
    const center = this.map?.getCenter();
    const rawLat = loc?.lat ?? center?.lat ?? 9.75;
    const rawLng = loc?.lng ?? center?.lng ?? -63.18;
    const macroCoords = parseValidAtlasCoord(rawLat, rawLng) || { lat: 9.75, lng: -63.18 };
    const lat = macroCoords.lat;
    const lng = macroCoords.lng;

    this.isCreatingEvent = true;
    this.bottomPanelEl.style.display = 'none';
    this.detailEl.style.display = 'flex';
    this.detailEl.innerHTML = `
      <div class="atlas-detail-head">
        <div>
          <span class="atlas-detail-badge">${t('atlas.evtBadge')}</span>
          <div class="atlas-detail-title">${t('atlas.evtHeading')}</div>
        </div>
        <button type="button" class="g1-link-btn" id="evt-cancel">${t('atlas.evtCancel')}</button>
      </div>
      <input id="evt-title-in" class="entry-input" type="text" placeholder="${t('atlas.evtTitlePlaceholder')}" />
      <div style="display:flex;gap:6px;">
        <select id="evt-kind-in" class="entry-input" style="flex:1;">
          <option value="Evento">${t('atlas.evtKindEvent')}</option>
          <option value="Concurso">${t('atlas.evtKindContest')}</option>
          <option value="Misión">${t('atlas.evtKindMission')}</option>
          <option value="Invitación">${t('atlas.evtKindInvite')}</option>
        </select>
        <input id="evt-tags-in" class="entry-input" style="flex:1.3;" type="text" placeholder="${t('atlas.evtTagsPlaceholder')}" />
      </div>
      <input id="evt-reward-in" class="entry-input" type="text" placeholder="${t('atlas.evtRewardPlaceholder')}" />
      <input id="evt-desc-in" class="entry-input" type="text" placeholder="${t('atlas.evtDescPlaceholder')}" />
      <div class="atlas-detail-meta">${t('atlas.evtApproxLoc')}</div>
      <details class="jp-tech-details">
        <summary>${t('atlas.evtPrivacySummary')}</summary>
        <div class="jp-tech-details-body">
          ${t('atlas.evtPrivacyBody', { loc: loc?.label || `${lat}, ${lng}`, profile: this.userProfile })}
        </div>
      </details>
      <button type="button" class="sub-fn-btn primary-md" id="evt-submit">${t('atlas.evtSubmit')}</button>
    `;

    this.detailEl.querySelector('#evt-title-in')?.addEventListener('input', () => this.applyMapGuideCue());
    this.detailEl.querySelector('#evt-cancel')?.addEventListener('click', () => this.hideAtlasDetail());
    this.applyMapGuideCue();
    this.detailEl.querySelector('#evt-submit')?.addEventListener('click', async () => {
      const title = this.detailEl.querySelector('#evt-title-in')?.value.trim();
      const kind = this.detailEl.querySelector('#evt-kind-in')?.value || 'Evento';
      const rawTags = this.detailEl.querySelector('#evt-tags-in')?.value || '';
      const reward = this.detailEl.querySelector('#evt-reward-in')?.value.trim() || '';
      const description = this.detailEl.querySelector('#evt-desc-in')?.value.trim() || '';
      const tags = rawTags.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      if (!title || title.length < 3) {
        this.onShowToast?.(t('atlas.evtTitleInvalidToast'));
        return;
      }
      const created = await this.onCreateEvent?.({
        title,
        kind,
        reward,
        description,
        organizerRole: this.userProfile,
        ciudad: loc?.city || loc?.label || 'Zona macro',
        pais: loc?.country || '',
        lat,
        lng,
        tags
      });
      if (created) {
        if (!this.atlasEvents.some((e) => e.id === created.id)) {
          this.atlasEvents.unshift(created);
        }
        this.hideAtlasDetail();
        this.atlasFilter = 'all';
        this.renderAtlasFilterStrip();
        this.renderAtlasOverlays();
      }
    });
  }

  placeSelectionMarker(lat, lng) {
    const valid = parseValidAtlasCoord(lat, lng);
    if (!this.map || !this.maplibregl || !valid) return;
    if (this.clearPinBtn) this.clearPinBtn.style.display = 'inline-flex';
    if (this.selectedMarker) {
      this.selectedMarker.setLngLat([valid.lng, valid.lat]);
      return;
    }
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'atlas-icon-pin';
    el.title = t('atlas.clearPin');
    el.setAttribute('aria-label', t('atlas.clearPin'));
    el.style.cssText = 'width:30px;height:30px;border-radius:50%;background:#D93025;cursor:pointer;border:2px solid #FFFFFF;';
    el.innerHTML = renderInlineIcon('pin', { size: 15, color: '#FFFFFF' });
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      this.clearSelectionMarker({ notify: true });
      this.onShowToast?.(t('atlas.pinClearedToast'));
    });
    this.selectedMarker = new this.maplibregl.Marker({ element: el })
      .setLngLat([valid.lng, valid.lat])
      .addTo(this.map);
  }

  clearSelectionMarker({ notify = true } = {}) {
    if (this.selectedMarker) {
      try { this.selectedMarker.remove(); } catch {}
      this.selectedMarker = null;
    }
    this.currentLocation = null;
    if (this.clearPinBtn) this.clearPinBtn.style.display = 'none';
    if (notify) {
      this.onClearLocation?.();
    }
    if (typeof this.renderChipsAndSummary === 'function') this.renderChipsAndSummary();
  }

  getVisibleFilteredMappedEntries() {
    const mapped = this.lastAtlasPartition?.mapped || [];
    if (this.atlasFilter === 'own') return mapped.filter((e) => Boolean(e.item?.isUserUpload));
    if (this.atlasFilter === 'ufi') return mapped.filter((e) => !e.item?.isUserUpload);
    if (this.atlasFilter === 'matched' && this.matchedItemIds) {
      return mapped.filter((e) => this.matchedItemIds.has(e.item?.id));
    }
    return mapped;
  }

  locateUser() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.onShowToast?.(t('atlas.geoUnavailableToast'));
      return;
    }
    this.locateBtn?.classList.add('is-locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.locateBtn?.classList.remove('is-locating');
        const lat = Number(pos?.coords?.latitude);
        const lng = Number(pos?.coords?.longitude);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || !this.map || !this.maplibregl) return;

        if (!this.userLocationMarker) {
          const el = document.createElement('div');
          el.className = 'atlas-user-dot';
          el.title = t('atlas.yourLocationTooltip');
          this.userLocationMarker = new this.maplibregl.Marker({ element: el })
            .setLngLat([lng, lat])
            .addTo(this.map);
        } else {
          this.userLocationMarker.setLngLat([lng, lat]);
        }

        this.map.flyTo({ center: [lng, lat], zoom: 14, duration: 650 });
        this.onShowToast?.(t('atlas.centeredOnLocationToast'));
      },
      () => {
        this.locateBtn?.classList.remove('is-locating');
        this.onShowToast?.(t('atlas.gpsErrorToast'));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  }

  fitAllMappedItems({ animate = true } = {}) {
    if (!this.map) return;
    const filteredEntries = this.getVisibleFilteredMappedEntries();
    const sourceEntries = filteredEntries.length > 0 ? filteredEntries : (this.lastAtlasPartition?.mapped || []);
    const pts = [];
    for (const entry of sourceEntries) {
      pts.push([entry.base.lng, entry.base.lat]);
    }
    if (this.atlasFilter !== 'matched' && this.presenceCells?.length > 0) {
      for (const cell of this.presenceCells) {
        pts.push([cell.lng, cell.lat]);
      }
    }
    if (pts.length === 0) {
      for (const ev of this.atlasEvents || []) {
        const c = parseValidAtlasCoord(ev?.macro?.lat, ev?.macro?.lng);
        if (c) pts.push([c.lng, c.lat]);
      }
    }
    if (pts.length === 0) {
      this.map.jumpTo({ center: [-64.5, 9.8], zoom: 5 });
      return;
    }
    let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
    for (const [lng, lat] of pts) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
    if (maxLng - minLng > 0.005 || maxLat - minLat > 0.005) {
      this.map.fitBounds([[minLng, minLat], [maxLng, maxLat]], {
        padding: { top: 124, bottom: 156, left: 28, right: 28 },
        maxZoom: 8.8,
        duration: animate ? 500 : 0
      });
    } else {
      const targetZoom = 10.6;
      if (animate) this.map.flyTo({ center: [minLng, minLat], zoom: targetZoom, duration: 480 });
      else this.map.jumpTo({ center: [minLng, minLat], zoom: targetZoom });
    }
  }

  open({
    mode = 'search',
    allItems = [],
    globalAtlasPoints = null,
    localNodeId = '',
    savedIds = new Set(),
    atlasCollections = [],
    atlasEvents = [],
    userProfile = 'PI',
    textQuery = '',
    selectedLocation = null,
    matchCount = 0,
    searchActive = false,
    focusedItem = null,
    matchedItemIds = null
  }) {
    this.mode = mode;
    this.allItems = allItems;
    if (Array.isArray(globalAtlasPoints)) this.globalAtlasPoints = globalAtlasPoints;
    if (localNodeId !== undefined && localNodeId !== null) this.localNodeId = String(localNodeId);
    this.savedIds = savedIds;
    this.atlasCollections = atlasCollections;
    this.atlasEvents = atlasEvents;
    this.userProfile = userProfile;
    this.currentTextQuery = textQuery;
    this.currentLocation = selectedLocation;
    this.matchCount = matchCount;
    this.searchActive = Boolean(searchActive);
    this.focusedItem = focusedItem || null;
    this.focusedItemId = focusedItem?.id || null;
    this.matchedItemIds = matchedItemIds instanceof Set ? matchedItemIds : null;
    this._piCenteredFocus = false;
    this.atlasFilter = 'all';

    this.recomputePartition();

    this.isOpenFlag = true;
    this.layerEl.classList.add('is-active');
    this.layerEl.setAttribute('aria-hidden', 'false');

    this.hideAtlasDetail();
    this.renderAtlasFilterStrip();
    this.renderChipsAndSummary();
    this.applyMapGuideCue();

    this.initMapIfNeeded().then(() => {
      if (!this.map || !this.isOpenFlag) return;
      this.map.resize();
      this.renderCatalogHubs();
      this.syncGpuUfSource();

      const validLoc = parseValidAtlasCoord(this.currentLocation?.lat, this.currentLocation?.lng);
      const shouldShowPin = Boolean(validLoc && (this.mode === 'search' || this.searchActive));
      if (shouldShowPin) {
        this.placeSelectionMarker(validLoc.lat, validLoc.lng);
        this.map.jumpTo({ center: [validLoc.lng, validLoc.lat], zoom: 11 });
      } else if (this.mode === 'atlas') {
        this.clearSelectionMarker({ notify: false });
        const focusedEntry = this.focusedItemId
          ? this.lastAtlasPartition.mapped.find((e) => e.item?.id === this.focusedItemId)
          : null;
        if (focusedEntry) {
          const focusView = computeBalancedFocusView(
            focusedEntry.base,
            this.lastAtlasPartition.mapped.map((e) => e.base)
          );
          if (focusView) {
            this.map.jumpTo({ center: focusView.center, zoom: focusView.zoom });
            this._piCenteredFocus = true;
            this.renderChipsAndSummary();
          } else {
            this.fitAllMappedItems({ animate: false });
          }
        } else {
          this.fitAllMappedItems({ animate: false });
        }
      }
      this.scheduleRenderDomOverlays(0);
    }).catch(() => {
      if (this.hintEl) this.hintEl.textContent = 'No se pudo cargar el motor del mapa vectorial';
    });
  }

  close() {
    this.isOpenFlag = false;
    this.suggestionsEl.style.display = 'none';
    this.hideAtlasDetail();
    if (this.dotsCanvas) {
      const ctx = this.dotsCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, this.dotsCanvas.width, this.dotsCanvas.height);
    }
    this.layerEl.classList.remove('is-active');
    this.layerEl.setAttribute('aria-hidden', 'true');
    this.applyMapGuideCue();
  }

  isOpen() {
    return this.isOpenFlag;
  }

  updateSummary({ textQuery, selectedLocation, matchCount }) {
    if (textQuery !== undefined) this.currentTextQuery = textQuery;
    if (selectedLocation !== undefined) this.currentLocation = selectedLocation;
    if (matchCount !== undefined) this.matchCount = matchCount;
    this.renderChipsAndSummary();
  }

  refreshAtlasData({ allItems, globalAtlasPoints, localNodeId, atlasCollections, atlasEvents } = {}) {
    if (Array.isArray(allItems)) {
      this.allItems = allItems;
      this.recomputePartition();
    }
    if (Array.isArray(globalAtlasPoints)) this.globalAtlasPoints = globalAtlasPoints;
    if (localNodeId !== undefined && localNodeId !== null) this.localNodeId = String(localNodeId);
    if (Array.isArray(atlasCollections)) this.atlasCollections = atlasCollections;
    if (Array.isArray(atlasEvents)) this.atlasEvents = atlasEvents;
    if (this.mode === 'atlas' && this.isOpenFlag) {
      this.renderAtlasFilterStrip();
      this.syncGpuUfSource();
      this.scheduleRenderDomOverlays(0);
    }
  }

  renderChipsAndSummary() {
    if (this.mode === 'atlas') {
      this.chipsEl.innerHTML = '';
      this.hintEl.textContent = this.hideThumbnails
        ? t('atlas.dotsHint')
        : t('atlas.hintTapThumb');
      const hasFocusedOnMap = Boolean(
        this.focusedItemId && this.lastAtlasPartition?.mapped?.some((e) => e.item?.id === this.focusedItemId)
      );
      this.applyBtn.textContent =
        this.userProfile === 'PE' || this.userProfile === 'PP'
          ? t('atlas.installEventBtn', { profile: this.userProfile })
          : (hasFocusedOnMap && !this._piCenteredFocus ? t('atlas.centerFocus') : t('atlas.viewWorld'));
      return;
    }

    const chips = [];
    if (this.currentTextQuery) {
      chips.push(`
        <span class="map-chip">
          <span>${t('atlas.chipText', { text: this.currentTextQuery })}</span>
          <button type="button" data-clear="text" aria-label="${t('atlas.clearTextAria')}">×</button>
        </span>
      `);
    }
    if (this.currentLocation) {
      chips.push(`
        <span class="map-chip is-loc">
          <span>${t('atlas.chipSite', { label: this.currentLocation.label })}</span>
          <button type="button" data-clear="loc" aria-label="${t('atlas.clearLocationAria')}">×</button>
        </span>
      `);
    }
    this.chipsEl.innerHTML = chips.join('');

    this.chipsEl.querySelectorAll('button[data-clear="text"]').forEach((b) => {
      b.addEventListener('click', () => {
        this.currentTextQuery = '';
        this.onClearText?.();
      });
    });
    this.chipsEl.querySelectorAll('button[data-clear="loc"]').forEach((b) => {
      b.addEventListener('click', () => {
        this.currentLocation = null;
        if (this.selectedMarker) {
          this.selectedMarker.remove();
          this.selectedMarker = null;
        }
        this.onClearLocation?.();
      });
    });

    if (this.currentLocation && this.currentTextQuery) {
      this.hintEl.textContent = t('atlas.combiningHint', { text: this.currentTextQuery, label: this.currentLocation.label });
    } else if (this.currentLocation) {
      this.hintEl.textContent = t('atlas.activeLocation', { label: this.currentLocation.label });
    } else {
      this.hintEl.textContent = t('atlas.pickSiteHint');
    }

    this.applyBtn.textContent = t('atlas.applyToMosaic', { count: this.matchCount });
  }

  getLocalSuggestions(query) {
    const q = normalizeText(query);
    const results = [];
    const seen = new Set();

    for (const item of this.allItems) {
      const m = item.geografia?.macro || {};
      const candidates = [
        { type: t('atlas.placeTypeSector'), spec: { sector: m.sector, city: m.ciudad, region: m.region, country: m.pais } },
        { type: t('atlas.placeTypeCity'), spec: { city: m.ciudad, region: m.region, country: m.pais } },
        { type: t('atlas.placeTypeCountry'), spec: { country: m.pais } }
      ];

      for (const c of candidates) {
        const built = buildLocationSpec(c.spec);
        if (!built.label || built.label === t('atlas.selectedLocation')) continue;
        const key = `${c.type}:${normalizeText(built.label)}`;
        if (seen.has(key)) continue;
        if (q && !normalizeText(built.label).includes(q)) continue;

        const hub = KNOWN_HUBS.find((h) => normalizeText(h.city) === built.city);
        if (hub) {
          built.lat = hub.lat;
          built.lng = hub.lng;
        }
        seen.add(key);
        results.push({ type: c.type, source: 'UFI', loc: built });
      }
    }
    return results.slice(0, 5);
  }

  schedulePlaceSearch(query) {
    clearTimeout(this.searchTimer);
    const local = this.getLocalSuggestions(query);
    this.renderSuggestions(local);

    if (!query || query.length < 2) return;
    this.searchTimer = setTimeout(() => this.fetchRemotePlaces(query, local), 260);
  }

  async fetchRemotePlaces(query, localList) {
    if (this.abortCtrl) this.abortCtrl.abort();
    this.abortCtrl = new AbortController();
    const signal = this.abortCtrl.signal;

    let remote = [];
    try {
      const res = await fetch(
        `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=6`,
        { signal }
      );
      if (res.ok) {
        const data = await res.json();
        remote = (data.features || []).map((f) => {
          const p = f.properties || {};
          const coords = f.geometry?.coordinates || [];
          const loc = buildLocationSpec({
            name: p.name || '',
            street: p.street || '',
            sector: p.district || p.suburb || '',
            city: p.city || p.town || p.village || p.county || '',
            region: p.state || '',
            country: p.country || '',
            lng: Number(coords[0]),
            lat: Number(coords[1])
          });
          const type = p.street ? t('atlas.placeTypeStreet') : p.city ? t('atlas.placeTypeCity') : p.country ? t('atlas.placeTypeCountry') : t('atlas.placeTypePlace');
          return { type, source: 'OSM', loc };
        });
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
    }

    if (remote.length === 0) {
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(query)}`,
          { signal }
        );
        if (res.ok) {
          const arr = await res.json();
          remote = (arr || []).map((r) => {
            const a = r.address || {};
            const loc = buildLocationSpec({
              name: r.name || '',
              street: a.road || '',
              sector: a.neighbourhood || a.suburb || '',
              city: a.city || a.town || a.village || a.state_district || '',
              region: a.state || '',
              country: a.country || '',
              lat: Number(r.lat),
              lng: Number(r.lon)
            });
            const type = a.road ? t('atlas.placeTypeStreet') : a.city || a.town ? t('atlas.placeTypeCity') : a.country ? t('atlas.placeTypeCountry') : t('atlas.placeTypePlace');
            return { type, source: 'OSM', loc };
          });
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }

    const merged = [...localList];
    const seenLabels = new Set(merged.map((m) => normalizeText(m.loc.label)));
    for (const item of remote) {
      const k = normalizeText(item.loc.label);
      if (!seenLabels.has(k)) {
        seenLabels.add(k);
        merged.push(item);
      }
    }
    this.renderSuggestions(merged.slice(0, 8));
  }

  async reverseGeocode(lat, lng) {
    try {
      const res = await fetch(`https://photon.komoot.io/reverse?lon=${lng}&lat=${lat}`);
      if (res.ok) {
        const data = await res.json();
        const feat = data.features?.[0];
        if (feat) {
          const p = feat.properties || {};
          return buildLocationSpec({
            name: p.name || '',
            street: p.street || '',
            sector: p.district || p.suburb || '',
            city: p.city || p.town || p.village || p.county || '',
            region: p.state || '',
            country: p.country || '',
            lat,
            lng
          });
        }
      }
    } catch {}

    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`);
      if (res.ok) {
        const r = await res.json();
        const a = r.address || {};
        return buildLocationSpec({
          name: r.name || '',
          street: a.road || '',
          sector: a.neighbourhood || a.suburb || '',
          city: a.city || a.town || a.village || '',
          region: a.state || '',
          country: a.country || '',
          lat,
          lng
        });
      }
    } catch {}

    return buildLocationSpec({ name: `${lat.toFixed(3)}, ${lng.toFixed(3)}`, lat, lng });
  }

  renderSuggestions(list) {
    if (!list || list.length === 0) {
      this.suggestionsEl.style.display = 'none';
      this.suggestionsEl.innerHTML = '';
      return;
    }

    this.suggestionsEl.innerHTML = list
      .map(
        (entry, idx) => `
        <button type="button" class="map-suggestion-item" data-idx="${idx}">
          <span class="map-sug-badge">${entry.type}</span>
          <span class="map-sug-label">${entry.loc.label}</span>
        </button>
      `
      )
      .join('');
    this.suggestionsEl.style.display = 'flex';

    this.suggestionsEl.querySelectorAll('.map-suggestion-item').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const entry = list[Number(btn.dataset.idx)];
        if (entry) {
          this.searchInput.value = entry.loc.label;
          this.clearInputBtn.style.display = 'inline-flex';
          this.suggestionsEl.style.display = 'none';
          this.selectLocation(entry.loc, true);
        }
      });
    });
  }

  selectLocation(loc, flyTo = true) {
    this.currentLocation = loc;
    if (loc.lat != null && loc.lng != null && this.map) {
      this.placeSelectionMarker(loc.lat, loc.lng);
      if (flyTo) {
        const zoom = loc.street || loc.sector ? 14 : loc.city ? 11 : 5;
        this.map.flyTo({ center: [loc.lng, loc.lat], zoom, duration: 650 });
      }
    }
    this.onPreviewLocation?.(loc);
    this.renderChipsAndSummary();
    this.applyMapGuideCue();
  }
}
