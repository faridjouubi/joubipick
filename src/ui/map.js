import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { renderInlineIcon } from './icons.js';

const KNOWN_HUBS = [
  { city: 'Caracas', region: 'Capital', country: 'Venezuela', lat: 10.4806, lng: -66.9036 },
  { city: 'Maturín', region: 'Monagas', country: 'Venezuela', lat: 9.7457, lng: -63.1832 },
  { city: 'Lechería', region: 'Anzoátegui', country: 'Venezuela', lat: 10.1930, lng: -64.6950 },
  { city: 'Barcelona', region: 'Anzoátegui', country: 'Venezuela', lat: 10.1333, lng: -64.6860 },
  { city: 'Puerto La Cruz', region: 'Anzoátegui', country: 'Venezuela', lat: 10.2140, lng: -64.6330 },
  { city: 'Cumaná', region: 'Sucre', country: 'Venezuela', lat: 10.4539, lng: -64.1825 },
  { city: 'Valencia', region: 'Carabobo', country: 'Venezuela', lat: 10.1620, lng: -68.0077 },
  { city: 'Maracay', region: 'Aragua', country: 'Venezuela', lat: 10.2469, lng: -67.5958 },
  { city: 'Barquisimeto', region: 'Lara', country: 'Venezuela', lat: 10.0647, lng: -69.3353 },
  { city: 'Maracaibo', region: 'Zulia', country: 'Venezuela', lat: 10.6427, lng: -71.6125 },
  { city: 'San Cristóbal', region: 'Táchira', country: 'Venezuela', lat: 7.7669, lng: -72.2250 },
  { city: 'Ciudad Bolívar', region: 'Bolívar', country: 'Venezuela', lat: 8.1222, lng: -63.5409 },
  { city: 'Puerto Ordaz', region: 'Bolívar', country: 'Venezuela', lat: 8.2971, lng: -62.7410 },
  { city: 'Coro', region: 'Falcón', country: 'Venezuela', lat: 11.4045, lng: -69.6734 },
  { city: 'Carabobo', region: 'Central', country: 'Venezuela', lat: 10.4731, lng: -68.0125 },
  { city: 'Mérida', region: 'Los Andes', country: 'Venezuela', lat: 8.5897, lng: -71.1561 },
  { city: 'Madrid', region: 'Madrid', country: 'España', lat: 40.4168, lng: -3.7038 },
  { city: 'Barstow', region: 'California', country: 'Estados Unidos', lat: 34.8958, lng: -117.0173 },
  { city: 'Inverness', region: 'Escocia', country: 'Reino Unido', lat: 57.4778, lng: -4.2247 },
  { city: 'Santiago', region: 'Metropolitana', country: 'Chile', lat: -33.4489, lng: -70.6693 },
  { city: 'Austin', region: 'Texas', country: 'Estados Unidos', lat: 30.2672, lng: -97.7431 }
];

const COUNTRY_FALLBACKS = [
  { country: 'Venezuela', lat: 9.8, lng: -67.5 },
  { country: 'España', lat: 40.4, lng: -3.7 },
  { country: 'Estados Unidos', lat: 37.1, lng: -95.7 },
  { country: 'Chile', lat: -33.45, lng: -70.67 },
  { country: 'Reino Unido', lat: 55.3, lng: -3.4 }
];

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function resolveBaseMacro(item) {
  const m = item.geografia?.macro || {};
  const cityNorm = normalizeText(m.ciudad);
  const regionNorm = normalizeText(m.region);
  const countryNorm = normalizeText(m.pais);

  if (Number.isFinite(Number(m.lat)) && Number.isFinite(Number(m.lng))) {
    return { lat: Number(m.lat), lng: Number(m.lng), label: [m.ciudad, m.region, m.pais].filter(Boolean).join(', ') };
  }
  const byCity = KNOWN_HUBS.find((h) => normalizeText(h.city) === cityNorm);
  if (byCity) return { lat: byCity.lat, lng: byCity.lng, label: `${byCity.city}, ${byCity.country}` };
  const byRegion = KNOWN_HUBS.find((h) => regionNorm && normalizeText(h.region) === regionNorm);
  if (byRegion) return { lat: byRegion.lat, lng: byRegion.lng, label: `${byRegion.region}, ${byRegion.country}` };
  if (countryNorm) {
    const byCountry = COUNTRY_FALLBACKS.find((c) => normalizeText(c.country) === countryNorm);
    if (byCountry) return { lat: byCountry.lat, lng: byCountry.lng, label: byCountry.country };
  }
  return { lat: 10.4806, lng: -66.9036, label: 'Caracas, Venezuela' };
}

/**
 * Ubica cada UF sobre su anclaje terrestre real (sin cruzar al mar):
 * micro-dispersión acotada a <= 0.0038° (~400 m) alrededor de la ciudad/sector/EXIF.
 */
function resolveMacroCoordinates(item, localIndex = 0, baseOverride = null) {
  const base = baseOverride || resolveBaseMacro(item);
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
 * Vista Unificada de Mapa Interactivo y Atlas Fotográfico (Leaflet + OpenStreetMap + Photon/Nominatim).
 * Servicios 100% gratuitos sin clave de pago.
 */
export class MapExplorer {
  constructor(layerEl, {
    onPreviewLocation,
    onApplyLocation,
    onSelectIdu,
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
    this.onOpenCollectionOrEvent = onOpenCollectionOrEvent;
    this.onParticipateEvent = onParticipateEvent;
    this.onShareEvent = onShareEvent;
    this.onCreateEvent = onCreateEvent;
    this.onClose = onClose;
    this.onClearText = onClearText;
    this.onClearLocation = onClearLocation;
    this.onShowToast = onShowToast;

    this.map = null;
    this.mapHost = null;
    this.selectedMarker = null;
    this.userLocationMarker = null;
    this.hubLayer = null;
    this.atlasLayer = null;

    this.isOpenFlag = false;
    this.mode = 'search'; // 'search' | 'atlas'
    this.atlasFilter = 'all'; // 'all' | 'uf' | 'gp' | 'cc' | 'events'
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

    this.buildDom();
  }

  buildDom() {
    this.layerEl.innerHTML = `
      <div class="map-canvas-host" id="jp-map-host"></div>

      <div class="map-top-panel">
        <div class="map-search-box">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#5F6368" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input id="jp-map-search" class="map-search-input" type="text" placeholder="Escribe sitio, calle, ciudad o país…" autocomplete="off" />
          <button type="button" id="jp-map-clear-input" class="map-clear-btn" aria-label="Limpiar búsqueda" style="display:none;">✕</button>
        </div>
        <div id="jp-map-suggestions" class="map-suggestions" style="display:none;"></div>
        <div id="jp-atlas-filters" class="atlas-filter-strip" style="display:none;"></div>
        <div id="jp-map-chips" class="map-chips-row"></div>
      </div>

      <div id="jp-atlas-detail" class="atlas-detail-card" style="display:none;"></div>

      <button type="button" class="map-locate-btn" id="jp-map-locate" title="Ir a mi ubicación real" aria-label="Ir a mi ubicación real">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="3.5"/>
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>
          <circle cx="12" cy="12" r="8" stroke-opacity="0.35"/>
        </svg>
      </button>

      <div class="map-bottom-panel" id="jp-map-bottom">
        <div class="map-hint" id="jp-map-hint">Navega o toca un punto del mapa para sumar la ubicación a tu búsqueda</div>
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

  initMapIfNeeded() {
    if (this.map) return;

    this.map = L.map(this.mapHost, {
      zoomControl: false,
      attributionControl: true,
      preferCanvas: true
    }).setView([15, -35], 3);

    L.control.zoom({ position: 'bottomright' }).addTo(this.map);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(this.map);

    this.hubLayer = L.layerGroup().addTo(this.map);
    this.atlasLayer = L.layerGroup().addTo(this.map);

    this.map.on('zoomend moveend', () => {
      if (this.mode === 'atlas') this.renderAtlasMarkers();
    });

    this.map.on('click', async (e) => {
      this.suggestionsEl.style.display = 'none';
      if (this.activeDetail) {
        this.hideAtlasDetail();
        return;
      }
      const { lat, lng } = e.latlng;
      this.placeSelectionMarker(lat, lng);
      this.hintEl.textContent = 'Identificando sitio, calle o ciudad…';
      const loc = await this.reverseGeocode(lat, lng);
      this.selectLocation(loc, false);
    });
  }

  renderCatalogHubs() {
    if (!this.hubLayer) return;
    this.hubLayer.clearLayers();
    if (this.mode === 'atlas') return;

    const citiesInCatalog = new Set(
      this.allItems.map((it) => normalizeText(it.geografia?.macro?.ciudad)).filter(Boolean)
    );

    KNOWN_HUBS.forEach((hub) => {
      if (!citiesInCatalog.has(normalizeText(hub.city))) return;
      const circle = L.circleMarker([hub.lat, hub.lng], {
        radius: 8,
        color: '#0B57D0',
        weight: 2,
        fillColor: '#D3E3FD',
        fillOpacity: 0.9
      });
      circle.bindTooltip(`${hub.city}, ${hub.country}`, { direction: 'top' });
      circle.on('click', (ev) => {
        L.DomEvent.stopPropagation(ev);
        const loc = buildLocationSpec({
          city: hub.city,
          region: hub.region,
          country: hub.country,
          lat: hub.lat,
          lng: hub.lng
        });
        this.selectLocation(loc, true);
      });
      circle.addTo(this.hubLayer);
    });
  }

  renderAtlasMarkers() {
    if (!this.atlasLayer) return;
    this.atlasLayer.clearLayers();
    if (this.mode !== 'atlas') return;

    const showUf = this.atlasFilter === 'all' || this.atlasFilter === 'uf' || this.atlasFilter === 'gp';
    const showCc = this.atlasFilter === 'all' || this.atlasFilter === 'cc';
    const showEvents = this.atlasFilter === 'all' || this.atlasFilter === 'events';

    if (showUf) {
      const zoom = this.map ? this.map.getZoom() : 3;
      const bounds = this.map ? this.map.getBounds()?.pad(0.25) : null;
      const showThumbnails = zoom >= 12;

      const anchorCounts = new Map();
      const clusters = new Map();
      const cellPx = showThumbnails ? 44 : 38;

      for (let idx = 0; idx < this.allItems.length; idx++) {
        const item = this.allItems[idx];
        const isGp = this.savedIds.has(item.id);
        if (this.atlasFilter === 'gp' && !isGp) continue;
        const thumb = item.thumbnailUrl || item.mediaUrl;
        if (!thumb) continue;

        const base = resolveBaseMacro(item);
        const anchorKey = `${base.lat.toFixed(3)},${base.lng.toFixed(3)}`;
        const localIdx = anchorCounts.get(anchorKey) || 0;
        anchorCounts.set(anchorKey, localIdx + 1);

        const coords = resolveMacroCoordinates(item, localIdx, base);
        if (bounds && !bounds.contains([coords.lat, coords.lng])) continue;

        const pt = this.map ? this.map.latLngToContainerPoint([coords.lat, coords.lng]) : { x: 0, y: 0 };
        const cellKey = `${Math.floor(pt.x / cellPx)}_${Math.floor(pt.y / cellPx)}`;
        let cluster = clusters.get(cellKey);
        if (!cluster) {
          cluster = { lat: coords.lat, lng: coords.lng, label: base.label, items: [], hasGp: false };
          clusters.set(cellKey, cluster);
        }
        cluster.items.push(item);
        if (isGp) cluster.hasGp = true;
      }

      let renderedThumbs = 0;
      for (const cl of clusters.values()) {
        const count = cl.items.length;
        if (!showThumbnails || renderedThumbs >= 60) {
          const pointColor = cl.hasGp ? '#FBBF24' : '#22D3EE';
          if (count === 1) {
            const dot = L.circleMarker([cl.lat, cl.lng], {
              radius: zoom <= 6 ? 4.5 : 5.5,
              color: '#0D1117',
              weight: 1.2,
              opacity: 0.95,
              fillColor: pointColor,
              fillOpacity: 0.95
            });
            dot.on('click', (ev) => {
              L.DomEvent.stopPropagation(ev);
              if (zoom < 12) this.map.flyTo([cl.lat, cl.lng], 13, { duration: 0.6 });
              else this.onSelectIdu?.(cl.items[0]);
            });
            dot.addTo(this.atlasLayer);
          } else {
            const size = count >= 500 ? 34 : count >= 50 ? 28 : 24;
            const icon = L.divIcon({
              className: 'atlas-marker-wrap',
              html: `<div class="atlas-cluster-dot ${cl.hasGp ? 'is-gp' : ''}" style="width:${size}px;height:${size}px;">${count}</div>`,
              iconSize: [size, size],
              iconAnchor: [size / 2, size / 2]
            });
            const m = L.marker([cl.lat, cl.lng], { icon });
            m.on('click', (ev) => {
              L.DomEvent.stopPropagation(ev);
              if (zoom < 13) this.map.flyTo([cl.lat, cl.lng], 13, { duration: 0.6 });
              else this.showClusterDrawer(cl.items, cl.label);
            });
            m.addTo(this.atlasLayer);
          }
          continue;
        }

        renderedThumbs++;
        const focusedInCluster = this.focusedItemId ? cl.items.find((x) => x.id === this.focusedItemId) : null;
        const lead = focusedInCluster || cl.items[0];
        const isSelectedFocus = Boolean(focusedInCluster);
        const thumb = lead.thumbnailUrl || lead.mediaUrl;
        const badgeHtml = count > 1 ? `<span class="atlas-thumb-count">${count}</span>` : '';
        const selectedTagHtml = isSelectedFocus ? '<span class="atlas-selected-tag">Seleccionada</span>' : '';
        const icon = L.divIcon({
          className: 'atlas-marker-wrap',
          html: `<div style="position:relative;">${selectedTagHtml}<div class="atlas-thumb-marker ${isSelectedFocus ? 'is-selected-focus' : ''}" title="${lead.title || lead.id}"><img src="${thumb}" alt="${lead.title || ''}" />${badgeHtml}</div></div>`,
          iconSize: isSelectedFocus ? [58, 58] : [42, 42],
          iconAnchor: isSelectedFocus ? [29, 29] : [21, 21]
        });

        const marker = L.marker([cl.lat, cl.lng], { icon, zIndexOffset: isSelectedFocus ? 2000 : 0 });
        marker.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          if (count > 1) this.showClusterDrawer(cl.items, cl.label);
          else this.onSelectIdu?.(lead);
        });
        marker.addTo(this.atlasLayer);
      }

      if (this.hintEl && !this.activeDetail) {
        if (this.searchActive) {
          this.hintEl.textContent = showThumbnails
            ? `Búsqueda activa: ${this.allItems.length} UF coincidentes · toca una miniatura para ver su ficha 6D`
            : `Búsqueda activa: ${this.allItems.length} UF en tierra firme · acércate para ver miniaturas`;
        } else {
          this.hintEl.textContent = showThumbnails
            ? 'Toca una miniatura AD (o grupo) para abrir su ficha IDU y análisis 6D'
            : 'Vista oscura sobre terreno · acércate o toca un punto para separar y ver miniaturas AD';
        }
      }
    }

    // Registro de cajas en pantalla para colapsar etiquetas superpuestas a puntos de color
    const placedBoxes = [];
    const overlapsExisting = (pt, w, h) => {
      const halfW = w / 2;
      const halfH = h / 2;
      for (const b of placedBoxes) {
        if (Math.abs(pt.x - b.x) < (halfW + b.halfW + 6) && Math.abs(pt.y - b.y) < (halfH + b.halfH + 4)) {
          return true;
        }
      }
      return false;
    };
    const eventColorFor = (evt) => {
      const k = String(evt?.kind || '').toLowerCase();
      if (k.includes('concurso')) return '#9334E6';
      if (k.includes('mision') || k.includes('misión')) return '#137333';
      if (k.includes('promo') || k.includes('comercial')) return '#D93025';
      return '#EA8600';
    };

    if (showCc) {
      this.atlasCollections.forEach((col) => {
        const lat = Number(col.macro?.lat);
        const lng = Number(col.macro?.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

        const pt = this.map ? this.map.latLngToContainerPoint([lat, lng]) : null;
        const shouldCollapse = !pt || zoom <= 5 || overlapsExisting(pt, 140, 28);
        if (shouldCollapse) {
          const dot = L.circleMarker([lat, lng], {
            radius: 6.5,
            color: '#FFFFFF',
            weight: 2,
            fillColor: '#0B57D0',
            fillOpacity: 0.96
          });
          dot.bindTooltip(`CC · ${col.title.replace(/^CC · /, '')}`, { direction: 'top', opacity: 0.92 });
          dot.on('click', (ev) => {
            L.DomEvent.stopPropagation(ev);
            this.showAtlasDetail({ kind: 'CC', data: col });
          });
          dot.addTo(this.atlasLayer);
          return;
        }

        placedBoxes.push({ x: pt.x, y: pt.y, halfW: 70, halfH: 14 });
        const icon = L.divIcon({
          className: 'atlas-marker-wrap',
          html: `<div class="atlas-pill-marker is-cc">CC · ${col.title.replace(/^CC · /, '')}</div>`,
          iconSize: [140, 28],
          iconAnchor: [70, 14]
        });
        const marker = L.marker([lat, lng], { icon });
        marker.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          this.showAtlasDetail({ kind: 'CC', data: col });
        });
        marker.addTo(this.atlasLayer);
      });
    }

    if (showEvents) {
      this.atlasEvents.forEach((evt) => {
        const lat = Number(evt.macro?.lat);
        const lng = Number(evt.macro?.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

        const pt = this.map ? this.map.latLngToContainerPoint([lat, lng]) : null;
        const shouldCollapse = !pt || zoom <= 6 || overlapsExisting(pt, 124, 28);
        if (shouldCollapse) {
          const fillColor = eventColorFor(evt);
          const dot = L.circleMarker([lat, lng], {
            radius: 6.5,
            color: '#FFFFFF',
            weight: 2,
            fillColor,
            fillOpacity: 0.96
          });
          dot.bindTooltip(`${evt.organizerRole || 'PE'} · ${evt.kind || 'Evento'}`, { direction: 'top', opacity: 0.92 });
          dot.on('click', (ev) => {
            L.DomEvent.stopPropagation(ev);
            this.showAtlasDetail({ kind: 'EVENT', data: evt });
          });
          dot.addTo(this.atlasLayer);
          return;
        }

        placedBoxes.push({ x: pt.x, y: pt.y, halfW: 62, halfH: 14 });
        const icon = L.divIcon({
          className: 'atlas-marker-wrap',
          html: `<div class="atlas-pill-marker is-event">${evt.organizerRole} · ${evt.kind}</div>`,
          iconSize: [120, 28],
          iconAnchor: [60, 14]
        });
        const marker = L.marker([lat, lng], { icon });
        marker.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          this.showAtlasDetail({ kind: 'EVENT', data: evt });
        });
        marker.addTo(this.atlasLayer);
      });
    }
  }

  renderAtlasFilterStrip() {
    if (this.mode !== 'atlas') {
      this.atlasFiltersEl.style.display = 'none';
      return;
    }
    const filters = [
      { id: 'all', label: this.searchActive ? `Búsqueda (${this.allItems.length})` : 'Todo el Atlas' },
      { id: 'uf', label: 'Miniaturas AD' },
      { id: 'gp', label: `Mi GP / CP (${this.savedIds.size})` },
      { id: 'cc', label: `Colecciones CC (${this.atlasCollections.length})` },
      { id: 'events', label: `Eventos (${this.atlasEvents.length})` }
    ];

    this.atlasFiltersEl.style.display = 'flex';
    this.atlasFiltersEl.innerHTML = filters
      .map(
        (f) =>
          `<button type="button" class="atlas-filter-chip ${this.atlasFilter === f.id ? 'active' : ''}" data-af="${f.id}">${f.label}</button>`
      )
      .join('');

    this.atlasFiltersEl.querySelectorAll('.atlas-filter-chip').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.atlasFilter = btn.dataset.af;
        this.hideAtlasDetail();
        this.renderAtlasFilterStrip();
        this.renderAtlasMarkers();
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
      this.detailEl.innerHTML = `
        <div class="atlas-detail-head">
          <div>
            <span class="atlas-detail-badge">Colección Colectiva · ${col.curatorRole}</span>
            <div class="atlas-detail-title">${col.title}</div>
          </div>
          <button type="button" class="g1-link-btn" id="atlas-detail-close">Cerrar</button>
        </div>
        <div class="atlas-detail-desc">${col.description}</div>
        <div class="atlas-detail-meta">Zona macro: ${col.macro?.ciudad || ''}, ${col.macro?.pais || ''} · Curador: ${col.curatorName}</div>
        <button type="button" class="sub-fn-btn primary-md" id="atlas-open-cc">Explorar obras de esta CC en el mosaico</button>
      `;

      this.detailEl.querySelector('#atlas-detail-close')?.addEventListener('click', () => this.hideAtlasDetail());
      this.detailEl.querySelector('#atlas-open-cc')?.addEventListener('click', () => {
        this.hideAtlasDetail();
        this.close();
        this.onOpenCollectionOrEvent?.(col.tags || [], col.title);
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
    const lat = loc?.lat ?? this.map?.getCenter()?.lat ?? 10.48;
    const lng = loc?.lng ?? this.map?.getCenter()?.lng ?? -66.9;

    this.bottomPanelEl.style.display = 'none';
    this.detailEl.style.display = 'flex';
    this.detailEl.innerHTML = `
      <div class="atlas-detail-head">
        <div>
          <span class="atlas-detail-badge">Perfil ${this.userProfile} · Nuevo punto en Atlas</span>
          <div class="atlas-detail-title">Instalar evento, concurso o invitación</div>
        </div>
        <button type="button" class="g1-link-btn" id="evt-cancel">Cancelar</button>
      </div>
      <input id="evt-title-in" class="entry-input" type="text" placeholder="Título (ej. Concurso Fotografía Nocturna)" />
      <div style="display:flex;gap:6px;">
        <select id="evt-kind-in" class="entry-input" style="flex:1;">
          <option value="Evento">Evento</option>
          <option value="Concurso">Concurso</option>
          <option value="Invitación">Invitación</option>
        </select>
        <input id="evt-tags-in" class="entry-input" style="flex:1.3;" type="text" placeholder="Etiquetas (ej. urbano, noche)" />
      </div>
      <div class="atlas-detail-meta">Ubicación macro: ${loc?.label || 'Centro actual del mapa'}</div>
      <button type="button" class="sub-fn-btn primary-md" id="evt-submit">Publicar en el Atlas</button>
    `;

    this.detailEl.querySelector('#evt-cancel')?.addEventListener('click', () => this.hideAtlasDetail());
    this.detailEl.querySelector('#evt-submit')?.addEventListener('click', async () => {
      const title = this.detailEl.querySelector('#evt-title-in')?.value.trim();
      const kind = this.detailEl.querySelector('#evt-kind-in')?.value || 'Evento';
      const rawTags = this.detailEl.querySelector('#evt-tags-in')?.value || '';
      const tags = rawTags.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      if (!title) {
        this.onShowToast?.('Escribe un título para el evento o concurso');
        return;
      }
      const created = await this.onCreateEvent?.({
        title,
        kind,
        organizerRole: this.userProfile,
        ciudad: loc?.city || loc?.label || 'Zona macro',
        pais: loc?.country || '',
        lat,
        lng,
        tags
      });
      if (created) {
        this.atlasEvents.unshift(created);
        this.hideAtlasDetail();
        this.atlasFilter = 'all';
        this.renderAtlasFilterStrip();
        this.renderAtlasMarkers();
      }
    });
  }

  placeSelectionMarker(lat, lng) {
    if (!this.map || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (this.selectedMarker) this.map.removeLayer(this.selectedMarker);
    this.selectedMarker = L.circleMarker([lat, lng], {
      radius: 9,
      color: '#FFFFFF',
      weight: 3,
      fillColor: '#0B57D0',
      fillOpacity: 1
    }).addTo(this.map);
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
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || !this.map) return;

        if (this.userLocationMarker) this.map.removeLayer(this.userLocationMarker);
        this.userLocationMarker = L.circleMarker([lat, lng], {
          radius: 8,
          color: '#FFFFFF',
          weight: 2.5,
          fillColor: '#3B82F6',
          fillOpacity: 1
        }).bindTooltip('Tu ubicación actual', { direction: 'top' }).addTo(this.map);

        this.map.flyTo([lat, lng], 14, { duration: 0.75 });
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

    this.isOpenFlag = true;
    this.layerEl.classList.add('is-active');
    this.layerEl.setAttribute('aria-hidden', 'false');

    this.initMapIfNeeded();
    this.hideAtlasDetail();
    this.renderCatalogHubs();
    this.renderAtlasFilterStrip();
    this.renderAtlasMarkers();
    this.renderChipsAndSummary();

    setTimeout(() => {
      this.map?.invalidateSize();
      if (this.mode === 'atlas' && this.focusedItem) {
        const focusCoords = resolveBaseMacro(this.focusedItem);
        this.map?.setView([focusCoords.lat, focusCoords.lng], 13);
        this.renderAtlasMarkers();
      } else if (this.currentLocation?.lat != null && this.currentLocation?.lng != null) {
        this.placeSelectionMarker(this.currentLocation.lat, this.currentLocation.lng);
        this.map?.setView([this.currentLocation.lat, this.currentLocation.lng], 11);
      } else if (this.mode === 'atlas') {
        const first = this.allItems[0] ? resolveBaseMacro(this.allItems[0]) : { lat: 9.74, lng: -63.18 };
        this.map?.setView([first.lat, first.lng], 6);
      }
    }, 60);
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

  renderChipsAndSummary() {
    if (this.mode === 'atlas') {
      this.chipsEl.innerHTML = '';
      this.hintEl.textContent = 'Toca una miniatura AD para ver sus 5 POND + OPOND, o una CC / Evento para participar';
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
        if (this.selectedMarker && this.map) {
          this.map.removeLayer(this.selectedMarker);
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
        this.map.flyTo([loc.lat, loc.lng], zoom, { duration: 0.75 });
      }
    }
    this.onPreviewLocation?.(loc);
    this.renderChipsAndSummary();
  }
}
