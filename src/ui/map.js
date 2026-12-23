import { renderInlineIcon } from './icons.js';
import {
  ATLAS_KNOWN_HUBS,
  normalizeAtlasText,
  parseValidAtlasCoord,
  resolveAtlasItemCoords,
  partitionAtlasItems
} from '../domain/atlasPolicy.js';

const KNOWN_HUBS = ATLAS_KNOWN_HUBS;
const OPENFREEMAP_BRIGHT_STYLE = 'https://tiles.openfreemap.org/styles/bright';
const ESRI_LIGHT_GRAY_FALLBACK_STYLE = {
  version: 8,
  name: 'JoubiPick Light Fallback',
  sources: {
    'esri-light-base': {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      attribution: '&copy; Esri'
    },
    'esri-light-labels': {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256
    }
  },
  layers: [
    { id: 'esri-light-base-layer', type: 'raster', source: 'esri-light-base', minzoom: 0, maxzoom: 19 },
    { id: 'esri-light-labels-layer', type: 'raster', source: 'esri-light-labels', minzoom: 0, maxzoom: 19 }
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

function resolveMacroCoordinates(item, localIndex = 0, baseOverride = null) {
  const base = baseOverride || resolveBaseMacro(item);
  if (!base) return null;
  if (localIndex <= 0) return { lat: base.lat, lng: base.lng };
  const angle = localIndex * 2.39996;
  const radius = Math.min(0.0038, 0.00055 * Math.sqrt(localIndex));
  return {
    lat: base.lat + Math.sin(angle) * radius,
    lng: base.lng + Math.cos(angle) * radius
  };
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
  const label = uniqueParts.slice(0, 3).join(', ') || 'Ubicación seleccionada';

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
 * Vista Unificada de Mapa Interactivo y Atlas Fotográfico (MapLibre GL JS WebGL + OpenFreeMap Bright).
 * Carga diferida (lazy import) para mantener liviano el arranque del mosaico principal.
 * Servicios 100% gratuitos sin clave de pago y estética blanca sólida Material Design 3.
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
    this.searchActive = false;
    this.focusedItem = null;
    this.focusedItemId = null;

    this.buildDom();
  }

  buildDom() {
    this.layerEl.innerHTML = `
      <div class="map-canvas-host" id="jp-map-host"></div>

      <div class="map-top-panel">
        <div class="map-search-box">
          ${renderInlineIcon('search', { size: 16, color: '#5F6368' })}
          <input id="jp-map-search" class="map-search-input" type="text" placeholder="Escribe sitio, calle, ciudad o país…" autocomplete="off" />
          <button type="button" id="jp-map-clear-input" class="map-clear-btn" aria-label="Limpiar búsqueda" style="display:none;">
            ${renderInlineIcon('close', { size: 13, color: '#5F6368' })}
          </button>
        </div>
        <div id="jp-map-suggestions" class="map-suggestions" style="display:none;"></div>
        <div id="jp-atlas-filters" class="atlas-filter-strip" style="display:none;"></div>
        <div id="jp-map-chips" class="map-chips-row"></div>
      </div>

      <div id="jp-atlas-detail" class="atlas-detail-card" style="display:none;"></div>

      <button type="button" class="map-locate-btn" id="jp-map-locate" title="Ir a mi ubicación real" aria-label="Ir a mi ubicación real">
        ${renderInlineIcon('target', { size: 18, color: 'currentColor' })}
      </button>

      <div class="map-bottom-panel" id="jp-map-bottom">
        <div class="map-hint" id="jp-map-hint">Cargando mapa vectorial…</div>
        <div class="map-bottom-actions">
          <button type="button" class="sub-fn-btn" id="jp-map-back" style="width:auto;padding:10px 16px;">Volver al mosaico</button>
          <button type="button" class="sub-fn-btn primary-md" id="jp-map-apply" style="flex:1;">Ver mosaico</button>
        </div>
      </div>
    `;

    this.mapHost = this.layerEl.querySelector('#jp-map-host');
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
    this.locateBtn = this.layerEl.querySelector('#jp-map-locate');

    this.locateBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.locateUser();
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
          this.close();
          this.onClose?.();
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
        style: OPENFREEMAP_BRIGHT_STYLE,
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
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');

      map.on('error', () => {
        if (!this.mapReady && !this.usedFallbackStyle && this.map) {
          this.usedFallbackStyle = true;
          this.map.setStyle(ESRI_LIGHT_GRAY_FALLBACK_STYLE);
        }
      });

      map.on('load', () => {
        this.mapReady = true;
        this.setupGpuUfLayers();
        this.renderCatalogHubs();
        this.syncGpuUfSource();
        this.scheduleRenderDomOverlays(0);
      });

      map.on('style.load', () => {
        if (this.mapReady) {
          this.setupGpuUfLayers();
          this.syncGpuUfSource();
          this.scheduleRenderDomOverlays(0);
        }
      });

      map.on('moveend', () => {
        if (this.mode === 'atlas') this.scheduleRenderDomOverlays(70);
      });

      map.on('zoomend', () => {
        if (this.mode === 'atlas') this.scheduleRenderDomOverlays(50);
      });

      map.on('click', async (e) => {
        this.suggestionsEl.style.display = 'none';
        if (this.activeDetail) {
          this.hideAtlasDetail();
          return;
        }
        // Evitar disparar selección de mapa cuando el clic fue sobre un cluster o punto UF
        if (this.mode === 'atlas' && this.map.getLayer('uf-clusters')) {
          const hits = this.map.queryRenderedFeatures(e.point, {
            layers: ['uf-clusters', 'uf-unclustered-point'].filter((id) => Boolean(this.map.getLayer(id)))
          });
          if (hits.length > 0) return;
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

  setupGpuUfLayers() {
    const map = this.map;
    if (!map || map.getSource('uf-points')) return;

    map.addSource('uf-points', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] },
      cluster: true,
      clusterMaxZoom: 11,
      clusterRadius: 44,
      clusterProperties: {
        ownCount: ['+', ['case', ['==', ['get', 'isOwn'], 1], 1, 0]]
      }
    });

    map.addLayer({
      id: 'uf-clusters',
      type: 'circle',
      source: 'uf-points',
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': ['case', ['>', ['get', 'ownCount'], 0], '#0B57D0', '#007B83'],
        'circle-radius': ['step', ['get', 'point_count'], 15, 10, 19, 100, 23],
        'circle-stroke-width': 2.5,
        'circle-stroke-color': '#FFFFFF'
      }
    });

    map.addLayer({
      id: 'uf-cluster-count',
      type: 'symbol',
      source: 'uf-points',
      filter: ['has', 'point_count'],
      layout: {
        'text-field': ['get', 'point_count_abbreviated'],
        'text-font': ['Noto Sans Bold'],
        'text-size': 11,
        'text-allow-overlap': true
      },
      paint: {
        'text-color': '#FFFFFF'
      }
    });

    map.addLayer({
      id: 'uf-unclustered-point',
      type: 'circle',
      source: 'uf-points',
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': ['case', ['==', ['get', 'isOwn'], 1], '#0B57D0', '#007B83'],
        'circle-radius': 7,
        'circle-stroke-width': 2.2,
        'circle-stroke-color': '#FFFFFF'
      }
    });

    map.on('mouseenter', 'uf-clusters', () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'uf-clusters', () => { map.getCanvas().style.cursor = ''; });
    map.on('mouseenter', 'uf-unclustered-point', () => { map.getCanvas().style.cursor = 'pointer'; });
    map.on('mouseleave', 'uf-unclustered-point', () => { map.getCanvas().style.cursor = ''; });

    map.on('click', 'uf-clusters', async (e) => {
      const feature = e.features?.[0];
      if (!feature) return;
      const clusterId = feature.properties?.cluster_id;
      const coords = feature.geometry?.coordinates;
      const source = map.getSource('uf-points');
      if (!source || !coords) return;
      try {
        const nextZoom = await source.getClusterExpansionZoom(clusterId);
        map.easeTo({ center: coords, zoom: Math.min(14, Number(nextZoom || 12) + 0.5), duration: 420 });
      } catch {
        map.easeTo({ center: coords, zoom: Math.min(14, map.getZoom() + 2), duration: 420 });
      }
    });

    map.on('click', 'uf-unclustered-point', (e) => {
      const feature = e.features?.[0];
      if (!feature) return;
      const coords = feature.geometry?.coordinates;
      const id = feature.properties?.id;
      if (map.getZoom() < 11.5 && coords) {
        map.easeTo({ center: coords, zoom: 13, duration: 420 });
        return;
      }
      const item = id ? this.itemsById.get(id) : null;
      if (item) this.onSelectIdu?.(item);
    });
  }

  clearMarkerList(list) {
    while (list.length > 0) {
      const m = list.pop();
      try { m.remove(); } catch {}
    }
  }

  syncGpuUfSource() {
    const map = this.map;
    if (!map || !this.mapReady) return;
    const source = map.getSource('uf-points');
    if (!source) return;

    const showUf = this.mode === 'atlas' && (this.atlasFilter === 'all' || this.atlasFilter === 'own' || this.atlasFilter === 'ufi');
    const features = [];

    if (showUf) {
      const anchorCounts = new Map();
      for (const { item, base } of this.lastAtlasPartition.mapped) {
        const isOwn = Boolean(item.isUserUpload);
        if (this.atlasFilter === 'own' && !isOwn) continue;
        if (this.atlasFilter === 'ufi' && isOwn) continue;
        const anchorKey = `${base.lat.toFixed(2)},${base.lng.toFixed(2)}`;
        const localIdx = anchorCounts.get(anchorKey) || 0;
        anchorCounts.set(anchorKey, localIdx + 1);
        const coords = resolveMacroCoordinates(item, localIdx, base);
        if (!coords) continue;
        features.push({
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [coords.lng, coords.lat] },
          properties: { id: item.id, isOwn: isOwn ? 1 : 0 }
        });
      }
    }

    source.setData({ type: 'FeatureCollection', features });
    const vis = showUf ? 'visible' : 'none';
    if (map.getLayer('uf-clusters')) map.setLayoutProperty('uf-clusters', 'visibility', vis);
    if (map.getLayer('uf-cluster-count')) map.setLayoutProperty('uf-cluster-count', 'visibility', vis);
    if (map.getLayer('uf-unclustered-point')) {
      const ptVis = showUf && map.getZoom() < 11.5 ? 'visible' : 'none';
      map.setLayoutProperty('uf-unclustered-point', 'visibility', ptVis);
    }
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
    const showUf = this.atlasFilter === 'all' || this.atlasFilter === 'own' || this.atlasFilter === 'ufi';
    const showCc = this.atlasFilter === 'all' || this.atlasFilter === 'cc';
    const showEvents = this.atlasFilter === 'all' || this.atlasFilter === 'events';
    const showThumbnails = showUf && zoom >= 11.5;

    if (map.getLayer('uf-unclustered-point')) {
      map.setLayoutProperty('uf-unclustered-point', 'visibility', showUf && !showThumbnails ? 'visible' : 'none');
    }

    if (showThumbnails) {
      const bounds = map.getBounds();
      const padLng = Math.abs(bounds.getEast() - bounds.getWest()) * 0.15;
      const padLat = Math.abs(bounds.getNorth() - bounds.getSouth()) * 0.15;
      const minLng = bounds.getWest() - padLng;
      const maxLng = bounds.getEast() + padLng;
      const minLat = bounds.getSouth() - padLat;
      const maxLat = bounds.getNorth() + padLat;

      const anchorCounts = new Map();
      const cells = new Map();
      const cellPx = 44;

      for (const { item, base } of this.lastAtlasPartition.mapped) {
        const isOwn = Boolean(item.isUserUpload);
        if (this.atlasFilter === 'own' && !isOwn) continue;
        if (this.atlasFilter === 'ufi' && isOwn) continue;
        if (base.lng < minLng || base.lng > maxLng || base.lat < minLat || base.lat > maxLat) continue;

        const anchorKey = `${base.lat.toFixed(2)},${base.lng.toFixed(2)}`;
        const localIdx = anchorCounts.get(anchorKey) || 0;
        anchorCounts.set(anchorKey, localIdx + 1);
        const coords = resolveMacroCoordinates(item, localIdx, base);
        if (!coords) continue;

        const pt = map.project([coords.lng, coords.lat]);
        const cellKey = `${Math.floor(pt.x / cellPx)}_${Math.floor(pt.y / cellPx)}`;
        let cell = cells.get(cellKey);
        if (!cell) {
          cell = { lat: coords.lat, lng: coords.lng, label: base.label, items: [] };
          cells.set(cellKey, cell);
        }
        cell.items.push(item);
      }

      let renderedThumbs = 0;
      for (const cl of cells.values()) {
        if (renderedThumbs >= 45) break;
        renderedThumbs++;
        const count = cl.items.length;
        const focusedInCluster = this.focusedItemId ? cl.items.find((x) => x.id === this.focusedItemId) : null;
        const lead = focusedInCluster || cl.items[0];
        const isSelectedFocus = Boolean(focusedInCluster);
        const thumb = lead.thumbnailUrl || lead.mediaUrl;
        const badgeHtml = count > 1 ? `<span class="atlas-thumb-count">${count}</span>` : '';
        const selectedTagHtml = isSelectedFocus ? '<span class="atlas-selected-tag">Seleccionada</span>' : '';

        const wrap = document.createElement('div');
        wrap.style.position = 'relative';
        wrap.innerHTML = `${selectedTagHtml}<div class="atlas-thumb-marker ${lead.isUserUpload ? 'is-gp' : ''} ${isSelectedFocus ? 'is-selected-focus' : ''}" title="${lead.title || lead.id}"><img src="${thumb}" alt="${lead.title || ''}" />${badgeHtml}</div>`;
        wrap.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (count > 1) this.showClusterDrawer(cl.items, cl.label);
          else this.onSelectIdu?.(lead);
        });

        const marker = new this.maplibregl.Marker({ element: wrap })
          .setLngLat([cl.lng, cl.lat])
          .addTo(map);
        this.thumbMarkers.push(marker);
      }
    }

    if (showUf && this.hintEl && !this.activeDetail) {
      const part = this.lastAtlasPartition;
      const unlocNote = part.unlocatedCount > 0 ? ` · ${part.unlocatedCount} sin ubicación macro` : '';
      if (this.searchActive) {
        this.hintEl.textContent = showThumbnails
          ? `Búsqueda: ${part.mapped.length} UF en el Atlas${unlocNote} · toca una miniatura para ver 6D`
          : `Búsqueda: ${part.mapped.length} UF en el Atlas${unlocNote} · acércate para ver miniaturas`;
      } else {
        this.hintEl.textContent = showThumbnails
          ? 'Toca una miniatura AD o grupo para abrir su ficha 6D'
          : `${part.mapped.length} UF en el Atlas${unlocNote} · acércate para ver miniaturas`;
      }
    }

    if (showCc) {
      const compact = zoom < 7;
      for (const col of this.atlasCollections) {
        const coords = parseValidAtlasCoord(col.macro?.lat, col.macro?.lng);
        if (!coords) continue;
        const el = document.createElement('button');
        el.type = 'button';
        const shortTitle = String(col.title || col.kind || 'CP').replace(/^(CC|CP)\s*·\s*/i, '').slice(0, 18);
        if (compact) {
          el.className = 'atlas-icon-pin';
          el.style.cssText = 'width:28px;height:28px;border-radius:50%;background:#137333;';
          el.title = `${col.kind || 'CP'} · ${col.title || ''}`;
          el.innerHTML = renderInlineIcon('layers', { size: 14, color: '#FFFFFF' });
        } else {
          el.className = 'atlas-pill-marker is-cc';
          el.innerHTML = `${renderInlineIcon('layers', { size: 12, color: '#FFFFFF' })}<span>${col.kind || 'CP'} · ${shortTitle}</span>`;
        }
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.showAtlasDetail({ kind: 'CC', data: col });
        });
        const marker = new this.maplibregl.Marker({ element: el })
          .setLngLat([coords.lng, coords.lat])
          .addTo(map);
        this.ccMarkers.push(marker);
      }
    }

    if (showEvents) {
      const compact = zoom < 7;
      for (const evt of this.atlasEvents) {
        const coords = parseValidAtlasCoord(evt.macro?.lat, evt.macro?.lng);
        if (!coords) continue;
        const k = String(evt?.kind || '').toLowerCase();
        const isContest = k.includes('concurso');
        const isMission = k.includes('mision') || k.includes('misión') || k.includes('investig');
        const bg = isContest ? '#7C3AED' : (isMission ? '#137333' : '#EA8600');
        const iconName = isContest ? 'trophy' : (isMission ? 'target' : 'calendar');

        const el = document.createElement('button');
        el.type = 'button';
        if (compact) {
          el.className = 'atlas-icon-pin';
          el.style.cssText = `width:28px;height:28px;border-radius:50%;background:${bg};`;
          el.title = `${evt.organizerRole || 'PE'} · ${evt.kind || 'Evento'}: ${evt.title || ''}`;
          el.innerHTML = renderInlineIcon(iconName, { size: 14, color: '#FFFFFF' });
        } else {
          el.className = 'atlas-pill-marker is-event';
          el.style.background = bg;
          el.innerHTML = `${renderInlineIcon(iconName, { size: 12, color: '#FFFFFF' })}<span>${evt.organizerRole || 'PE'} · ${evt.kind || 'Evento'}</span>`;
        }
        el.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.showAtlasDetail({ kind: 'EVENT', data: evt });
        });
        const marker = new this.maplibregl.Marker({ element: el })
          .setLngLat([coords.lng, coords.lat])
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
    const filters = [
      { id: 'all', icon: 'globe', label: `Todo (${part.mapped.length})` },
      { id: 'own', icon: 'camera', label: `Mis UF (${part.ownCount})` },
      { id: 'ufi', icon: 'globe', label: `UFI terceros (${part.ufiCount})` },
      { id: 'cc', icon: 'layers', label: `CP / CC (${this.atlasCollections.length})` },
      { id: 'events', icon: 'trophy', label: `Eventos (${this.atlasEvents.length})` }
    ];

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
        this.atlasFilter = btn.dataset.af;
        this.hideAtlasDetail();
        this.renderAtlasFilterStrip();
        this.syncGpuUfSource();
        this.renderAtlasOverlays();
      });
    });
  }

  showClusterDrawer(items = [], label = 'Zona macro') {
    this.activeDetail = { kind: 'CLUSTER', data: items };
    this.detailEl.style.display = 'flex';
    const visible = items.slice(0, 60);
    this.detailEl.innerHTML = `
      <div class="atlas-detail-head">
        <div>
          <span class="atlas-detail-badge">${items.length} UF en ${label || 'esta zona'}</span>
          <div class="atlas-detail-title">Selecciona una miniatura para ver su ficha 6D</div>
        </div>
        <button type="button" class="g1-link-btn" id="atlas-cluster-close">Cerrar</button>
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
            <span class="atlas-detail-badge">Colección ${colKind} · ${col.curatorRole || 'PP'}</span>
            <div class="atlas-detail-title">${col.title}</div>
          </div>
          <button type="button" class="g1-link-btn" id="atlas-detail-close">Cerrar</button>
        </div>
        <div class="atlas-detail-desc">${col.description}</div>
        <div class="atlas-detail-meta">Zona macro: ${col.macro?.ciudad || ''}${col.macro?.pais ? `, ${col.macro.pais}` : ''}${countText}${priceText} · ${col.curatorName || 'Patrocinante PP'}</div>
        <button type="button" class="sub-fn-btn primary-md" id="atlas-open-cc">Ver colección ${colKind} en el mosaico</button>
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
          <span class="atlas-detail-badge">${evt.kind} · Organiza ${evt.organizerRole}</span>
          <div class="atlas-detail-title">${evt.title}</div>
        </div>
        <button type="button" class="g1-link-btn" id="atlas-detail-close">Cerrar</button>
      </div>
      <div class="atlas-detail-desc">${evt.description}</div>
      <div class="atlas-detail-meta">${evt.macro?.ciudad || ''}, ${evt.macro?.pais || ''} · ${evt.reward}</div>
      <div class="map-bottom-actions">
        <button type="button" class="sub-fn-btn" id="atlas-view-evt-works" style="width:auto;padding:9px 14px;">Ver obras</button>
        <button type="button" class="sub-fn-btn tonal-md" id="atlas-share-evt" style="width:auto;padding:9px 12px;" title="Compartir evento">${renderInlineIcon('share', { size: 14 })}</button>
        <button type="button" class="sub-fn-btn primary-md" id="atlas-join-evt" style="flex:1;">Participar con UF / AD</button>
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

  hideAtlasDetail() {
    this.activeDetail = null;
    this.detailEl.style.display = 'none';
    this.detailEl.innerHTML = '';
    this.bottomPanelEl.style.display = 'flex';
  }

  openCreateEventPrompt() {
    const loc = this.currentLocation;
    const center = this.map?.getCenter();
    const rawLat = loc?.lat ?? center?.lat ?? 9.75;
    const rawLng = loc?.lng ?? center?.lng ?? -63.18;
    const macroCoords = parseValidAtlasCoord(rawLat, rawLng) || { lat: 9.75, lng: -63.18 };
    const lat = macroCoords.lat;
    const lng = macroCoords.lng;

    this.bottomPanelEl.style.display = 'none';
    this.detailEl.style.display = 'flex';
    this.detailEl.innerHTML = `
      <div class="atlas-detail-head">
        <div>
          <span class="atlas-detail-badge">Perfil ${this.userProfile} · Nuevo punto en Atlas</span>
          <div class="atlas-detail-title">Instalar evento, concurso o misión</div>
        </div>
        <button type="button" class="g1-link-btn" id="evt-cancel">Cancelar</button>
      </div>
      <input id="evt-title-in" class="entry-input" type="text" placeholder="Título (ej. Concurso Fotografía Nocturna)" />
      <div style="display:flex;gap:6px;">
        <select id="evt-kind-in" class="entry-input" style="flex:1;">
          <option value="Evento">Evento</option>
          <option value="Concurso">Concurso</option>
          <option value="Misión">Misión</option>
          <option value="Invitación">Invitación</option>
        </select>
        <input id="evt-tags-in" class="entry-input" style="flex:1.3;" type="text" placeholder="Etiquetas (ej. urbano, noche)" />
      </div>
      <input id="evt-reward-in" class="entry-input" type="text" placeholder="Premio o reconocimiento (opcional, ej. 150 JPK)" />
      <input id="evt-desc-in" class="entry-input" type="text" placeholder="Descripción breve (opcional)" />
      <div class="atlas-detail-meta">Ubicación macro (~1.1 km · geoExact: null): ${loc?.label || `${lat}, ${lng}`}</div>
      <button type="button" class="sub-fn-btn primary-md" id="evt-submit">Publicar en el Atlas y UFI</button>
    `;

    this.detailEl.querySelector('#evt-cancel')?.addEventListener('click', () => this.hideAtlasDetail());
    this.detailEl.querySelector('#evt-submit')?.addEventListener('click', async () => {
      const title = this.detailEl.querySelector('#evt-title-in')?.value.trim();
      const kind = this.detailEl.querySelector('#evt-kind-in')?.value || 'Evento';
      const rawTags = this.detailEl.querySelector('#evt-tags-in')?.value || '';
      const reward = this.detailEl.querySelector('#evt-reward-in')?.value.trim() || '';
      const description = this.detailEl.querySelector('#evt-desc-in')?.value.trim() || '';
      const tags = rawTags.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      if (!title || title.length < 3) {
        this.onShowToast?.('Escribe un título válido (mínimo 3 caracteres)');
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
    if (!this.map || !this.maplibregl || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (this.selectedMarker) {
      this.selectedMarker.setLngLat([lng, lat]);
      return;
    }
    const el = document.createElement('div');
    el.className = 'atlas-icon-pin';
    el.style.cssText = 'width:30px;height:30px;border-radius:50%;background:#D93025;';
    el.innerHTML = renderInlineIcon('pin', { size: 15, color: '#FFFFFF' });
    this.selectedMarker = new this.maplibregl.Marker({ element: el })
      .setLngLat([lng, lat])
      .addTo(this.map);
  }

  locateUser() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      this.onShowToast?.('Geolocalización no disponible en este dispositivo');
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
          el.title = 'Tu ubicación (solo visible para ti · no se comparte)';
          this.userLocationMarker = new this.maplibregl.Marker({ element: el })
            .setLngLat([lng, lat])
            .addTo(this.map);
        } else {
          this.userLocationMarker.setLngLat([lng, lat]);
        }

        this.map.flyTo({ center: [lng, lat], zoom: 14, duration: 650 });
        this.onShowToast?.('Mapa centrado en tu ubicación real');
      },
      () => {
        this.locateBtn?.classList.remove('is-locating');
        this.onShowToast?.('No se pudo obtener tu GPS (verifica permisos o HTTPS)');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  }

  open({
    mode = 'search',
    allItems = [],
    savedIds = new Set(),
    atlasCollections = [],
    atlasEvents = [],
    userProfile = 'PI',
    textQuery = '',
    selectedLocation = null,
    matchCount = 0,
    searchActive = false,
    focusedItem = null
  }) {
    this.mode = mode;
    this.allItems = allItems;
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
    this.atlasFilter = 'all';

    this.recomputePartition();

    this.isOpenFlag = true;
    this.layerEl.classList.add('is-active');
    this.layerEl.setAttribute('aria-hidden', 'false');

    this.hideAtlasDetail();
    this.renderAtlasFilterStrip();
    this.renderChipsAndSummary();

    this.initMapIfNeeded().then(() => {
      if (!this.map || !this.isOpenFlag) return;
      this.map.resize();
      this.renderCatalogHubs();
      this.syncGpuUfSource();

      if (this.mode === 'atlas' && this.focusedItem) {
        const focusCoords = resolveBaseMacro(this.focusedItem);
        if (focusCoords) {
          this.map.jumpTo({ center: [focusCoords.lng, focusCoords.lat], zoom: 13 });
          this.scheduleRenderDomOverlays(0);
          return;
        }
      }
      if (this.currentLocation?.lat != null && this.currentLocation?.lng != null) {
        this.placeSelectionMarker(this.currentLocation.lat, this.currentLocation.lng);
        this.map.jumpTo({ center: [this.currentLocation.lng, this.currentLocation.lat], zoom: 11 });
      } else if (this.mode === 'atlas') {
        const firstMapped = this.lastAtlasPartition?.mapped?.[0]?.base;
        const firstEvt = this.atlasEvents?.find((ev) => parseValidAtlasCoord(ev?.macro?.lat, ev?.macro?.lng));
        const target = firstMapped || (firstEvt ? { lat: Number(firstEvt.macro.lat), lng: Number(firstEvt.macro.lng) } : { lat: 9.75, lng: -63.18 });
        this.map.jumpTo({ center: [target.lng, target.lat], zoom: 6 });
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
    this.layerEl.classList.remove('is-active');
    this.layerEl.setAttribute('aria-hidden', 'true');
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

  refreshAtlasData({ allItems, atlasCollections, atlasEvents } = {}) {
    if (Array.isArray(allItems)) {
      this.allItems = allItems;
      this.recomputePartition();
    }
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
      this.hintEl.textContent = 'Toca una miniatura AD para ver sus 5 POND + OPOND, o una CP/CC o Evento para participar';
      this.applyBtn.textContent =
        this.userProfile === 'PE' || this.userProfile === 'PP'
          ? `+ Instalar evento (${this.userProfile})`
          : 'Ver mosaico UFI';
      return;
    }

    const chips = [];
    if (this.currentTextQuery) {
      chips.push(`
        <span class="map-chip">
          <span>Texto: "${this.currentTextQuery}"</span>
          <button type="button" data-clear="text" aria-label="Quitar texto">×</button>
        </span>
      `);
    }
    if (this.currentLocation) {
      chips.push(`
        <span class="map-chip is-loc">
          <span>Sitio: ${this.currentLocation.label}</span>
          <button type="button" data-clear="loc" aria-label="Quitar ubicación">×</button>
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
      this.hintEl.textContent = `Combinando "${this.currentTextQuery}" + ${this.currentLocation.label}`;
    } else if (this.currentLocation) {
      this.hintEl.textContent = `Ubicación activa: ${this.currentLocation.label}`;
    } else {
      this.hintEl.textContent = 'Escribe un sitio arriba o toca el mapa para seleccionarlo';
    }

    this.applyBtn.textContent = `Aplicar al mosaico (${this.matchCount} UF)`;
  }

  getLocalSuggestions(query) {
    const q = normalizeText(query);
    const results = [];
    const seen = new Set();

    for (const item of this.allItems) {
      const m = item.geografia?.macro || {};
      const candidates = [
        { type: 'Sector', spec: { sector: m.sector, city: m.ciudad, region: m.region, country: m.pais } },
        { type: 'Ciudad', spec: { city: m.ciudad, region: m.region, country: m.pais } },
        { type: 'País', spec: { country: m.pais } }
      ];

      for (const c of candidates) {
        const built = buildLocationSpec(c.spec);
        if (!built.label || built.label === 'Ubicación seleccionada') continue;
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
          const type = p.street ? 'Calle' : p.city ? 'Ciudad' : p.country ? 'País' : 'Sitio';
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
            const type = a.road ? 'Calle' : a.city || a.town ? 'Ciudad' : a.country ? 'País' : 'Sitio';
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
  }
}
