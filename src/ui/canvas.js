/**
 * Lienzo Omnidireccional Oficial JoubiPick (UFI) — Estilo Material Design 3
 * Fondo aireado claro (#F8F9FA) con malla sutil, tarjetas redondeadas (16px),
 * elevación suave, efecto lente focal y control de solapamiento en el foco central.
 */
import {
  pickSemanticTileIndex,
  organizeDirectionalPool,
  MOSAIC_STEP_X,
  MOSAIC_STEP_Y,
  computeLatticeCellPosition
} from '../domain/filters.js';
import { classifyImageQualityTier } from '../services/deviceVault.js';
import { isLiveCameraGpsPostInstall } from '../domain/atlasPolicy.js';
import { isEligibleForGreenFrame, getNonPhotoWarningMeta } from '../domain/mediaIntegrity.js';
import { formatDisplayTitle } from '../domain/shortLinks.js';
import { t } from '../i18n/index.js';
import {
  isBillboardLatticeSlot,
  selectVisibleBillboardAssignments
} from '../domain/billboardPolicy.js';
import {
  MOSAIC_TAP_THRESHOLD_TOUCH_PX,
  MOSAIC_TAP_THRESHOLD_MOUSE_PX,
  computeSmoothedDragVelocity,
  finalizeReleaseVelocity,
  stepCameraPhysics
} from '../domain/canvasPhysics.js';

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.2;

export class Canvas {
  constructor(container, onItemClick = null, { isInteractionBlocked = null, onCameraChange = null, onFocalItemChange = null, onMosaicActivity = null } = {}) {
    this.container = container;
    this.onItemClick = onItemClick;
    this.isInteractionBlocked = isInteractionBlocked;
    this.onCameraChange = onCameraChange;
    this.onFocalItemChange = onFocalItemChange;
    this.onMosaicActivity = onMosaicActivity;
    this._lastFocalKey = '';
    this.lastFocalItem = null;
    this._wasMoving = false;

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'canvas-element';
    this.ctx = this.canvas.getContext('2d');
    this.container.insertBefore(this.canvas, this.container.firstChild);

    this.items = [];
    this.pool = [];
    this.seedCount = 1;
    this.imageCache = new Map();
    this.pendingUrls = new Set();
    this.failedUrls = new Set();
    this.retryCounts = new Map();
    this.camera = { x: 0, y: 0, zoom: 1.0 };
    this.targetCamera = { x: 0, y: 0, zoom: 1.0 };

    this.isDragging = false;
    this.dragStart = { x: 0, y: 0 };
    this._dragOriginScreen = { x: 0, y: 0 };
    this._dragIsTouch = false;
    this._lastTouchMs = 0;
    this._lastFrameMs = 0;
    this._lastRenderCamKey = '';
    this._lastVisible = [];
    this._tileMetaCache = new Map();
    this.dragMoved = false;

    this.velocity = { x: 0, y: 0 };
    this.lastMoveTime = 0;
    this.initialPinchDistance = null;
    this.initialZoom = 1.0;

    this.rafId = null;
    this.dirty = true;
    this.billboardSlides = [
      { id: 'jpk_diffusion_commercial', kind: 'JOUBIPICK', title: 'JPK · UFI', subtitleKey: 'canvas.commercialSubtitle', action: 'commercial', colorA: '#0B57D0', colorB: '#137333' },
      { id: 'jpk_diffusion_contest', kindKey: 'canvas.contestKind', titleKey: 'canvas.contestTitle', subtitleKey: 'canvas.contestSubtitle', action: 'contestRules', colorA: '#7C3AED', colorB: '#0B57D0' },
      { id: 'jpk_diffusion_mission', kindKey: 'canvas.missionKind', titleKey: 'canvas.missionTitle', subtitleKey: 'canvas.missionSubtitle', action: 'contestRules', colorA: '#137333', colorB: '#007B83' }
    ];
    this.billboardIndex = 0;
    this.billboardIntervalMs = 5000;
    this.maxVisibleBillboards = 1;
    this.onBillboardImpression = null;
    this._lastImpressionKey = '';
    this._lastImpressionIndex = -1;
    this._recordedImpressionsForIndex = new Set();
    this.billboardTimer = null;
    this.collectionBuilder = null;
    this.activeCollectionByItemId = new Map();
    this.searchMatchContext = { active: false, query: '', matchedIds: null };

    this.init();
  }

  setBillboardConfig({ slides = null, intervalMs = 5000, maxVisibleBillboards = 1, onImpression = null } = {}) {
    if (Array.isArray(slides) && slides.length > 0) {
      this.billboardSlides = slides;
      this.billboardIndex = this.billboardIndex % slides.length;
      for (const s of slides) {
        if (s?.imageUrl) this.loadImageUrl(s.imageUrl, false);
      }
    }
    const nextMs = Math.max(2500, Math.min(60000, Number(intervalMs) || 5000));
    this.billboardIntervalMs = nextMs;
    this.maxVisibleBillboards = maxVisibleBillboards === 2 ? 2 : 1;
    if (typeof onImpression === 'function') this.onBillboardImpression = onImpression;
    if (this.billboardTimer) clearInterval(this.billboardTimer);
    this._lastImpressionIndex = -1;
    this._recordedImpressionsForIndex = new Set();
    if (this.billboardSlides.length > 1) {
      this.billboardTimer = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        if (typeof this.isInteractionBlocked === 'function' && this.isInteractionBlocked()) return;
        this.billboardIndex = (this.billboardIndex + 1) % this.billboardSlides.length;
        this.requestRender();
      }, this.billboardIntervalMs);
    }
    this.requestRender();
  }

  setCollectionBuilderState(state = null) {
    this.collectionBuilder = state?.active ? state : null;
    this.requestRender();
  }

  setActiveCollectionMap(map) {
    this.activeCollectionByItemId = map instanceof Map ? map : new Map();
    this.requestRender();
  }

  setSearchMatchContext({ active = false, query = '', matchedIds = null } = {}) {
    this.searchMatchContext = {
      active: Boolean(active),
      query: String(query || '').trim(),
      matchedIds: matchedIds instanceof Set ? matchedIds : null
    };
    this.requestRender();
  }

  getActiveBillboardSlide() {
    if (!this.billboardSlides.length) {
      return { kindKey: 'dim.comercial', title: 'JPK · UFI', subtitleKey: 'canvas.commercialSubtitle', action: 'commercial', colorA: '#0B57D0', colorB: '#137333' };
    }
    return this.billboardSlides[this.billboardIndex % this.billboardSlides.length];
  }

  init() {
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.attachEvents();
    this.requestRender();
  }

  requestRender() {
    this.dirty = true;
    if (this.rafId === null) {
      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }
  }

  resize() {
    const rect = this.container.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    this.width = rect.width;
    this.height = rect.height;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.requestRender();
  }

  clearRenderCaches() {
    this._tileMetaCache.clear();
    this._lastRenderCamKey = '';
    this.requestRender();
  }

  getCachedTileMeta(item) {
    const key = item?.id || item?.tileKey;
    if (key && this._tileMetaCache.has(key)) return this._tileMetaCache.get(key);
    const meta = {
      frameStyle: this.resolveTileFrameStyle(item, false),
      quality: classifyImageQualityTier(item),
      warnMeta: getNonPhotoWarningMeta(item),
      displayTitle: formatDisplayTitle(item, { fallback: t('canvas.photoFallback'), maxLen: 38 }),
      noSignalTitle: formatDisplayTitle(item, { fallback: t('canvas.noSignalFallback'), maxLen: 34 })
    };
    if (key) {
      if (this._tileMetaCache.size > 1500) this._tileMetaCache.clear();
      this._tileMetaCache.set(key, meta);
    }
    return meta;
  }

  setItems(items) {
    this.items = items || [];
    this._tileMetaCache.clear();
    this._lastRenderCamKey = '';
    const isSearchActive = Boolean(this.searchMatchContext?.active);
    const rawSeedCount = Number(items?._seedCount) || 1;
    if (Array.isArray(items?._sourcePool) && items._sourcePool.length > 0) {
      const lockedPrefixCount = isSearchActive
        ? Math.max(1, Math.min(items._sourcePool.length, rawSeedCount))
        : 1;
      this.pool = organizeDirectionalPool(items._sourcePool, { lockedPrefixCount });
    } else {
      const seen = new Set();
      const unique = [];
      for (const it of this.items) {
        const key = it.id || it.tileKey;
        if (key && seen.has(key)) continue;
        if (key) seen.add(key);
        unique.push(it);
      }
      this.pool = organizeDirectionalPool(unique);
    }
    this.seedCount = Math.max(1, Math.min(this.pool.length || 1, Number(items?._seedCount) || this.pool.length || 1));
    this.preload(this.pool.length > 0 ? this.pool : this.items);
    this.requestRender();
  }

  loadImageUrl(url, highPriority = false) {
    if (!url || this.imageCache.has(url) || this.pendingUrls.has(url)) return;
    this.pendingUrls.add(url);

    const img = new Image();
    img.decoding = 'async';
    if (highPriority) img.fetchPriority = 'high';

    img.onload = () => {
      this.pendingUrls.delete(url);
      this.failedUrls.delete(url);
      this.imageCache.set(url, img);
      this.requestRender();
    };

    img.onerror = () => {
      this.pendingUrls.delete(url);
      const retries = this.retryCounts.get(url) || 0;
      if (retries < 1 && !url.startsWith('blob:') && !url.startsWith('data:')) {
        this.retryCounts.set(url, retries + 1);
        setTimeout(() => this.loadImageUrl(url, false), 2200);
      } else {
        this.failedUrls.add(url);
        this.requestRender();
      }
    };

    img.src = url;
  }

  preload(items) {
    const seen = new Set();
    let idx = 0;
    for (const item of items) {
      const url = item.thumbnailUrl || item.mediaUrl;
      if (!url || seen.has(url)) continue;
      seen.add(url);
      this.loadImageUrl(url, idx < 10);
      idx++;
      if (idx >= 42) break;
    }
  }

  setCameraImmediate(cam) {
    if (!cam) return;
    const x = Number.isFinite(Number(cam.x)) ? Number(cam.x) : 0;
    const y = Number.isFinite(Number(cam.y)) ? Number(cam.y) : 0;
    const zoom = Number.isFinite(Number(cam.zoom)) ? Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(cam.zoom))) : 1.0;
    this.camera = { x, y, zoom };
    this.targetCamera = { x, y, zoom };
    this.velocity = { x: 0, y: 0 };
    this.requestRender();
  }

  focusOn(item, { zoom = 1.0 } = {}) {
    if (!item) return;
    const clampedZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number(zoom) || 1.0));
    this.targetCamera = { x: -item.x, y: -item.y, zoom: clampedZoom };
    this.velocity = { x: 0, y: 0 };
    this.onCameraChange?.(this.targetCamera);
    this.requestRender();
  }

  getCardBaseDimensions(item) {
    const url = item?.thumbnailUrl || item?.mediaUrl;
    const cachedImg = url ? this.imageCache.get(url) : null;
    const tbW = Number(item?.technicalBreakdown?.width || 0);
    const tbH = Number(item?.technicalBreakdown?.height || 0);
    const rawAspect = Number(item?.aspect || 0);

    let ratio = 0;
    if (cachedImg && cachedImg.complete && cachedImg.naturalWidth > 0 && cachedImg.naturalHeight > 0) {
      ratio = cachedImg.naturalWidth / cachedImg.naturalHeight;
    } else if (tbW > 0 && tbH > 0) {
      ratio = tbW / tbH;
    } else if (rawAspect >= 0.15 && rawAspect <= 6) {
      ratio = rawAspect;
    } else {
      const rawW = Math.max(1, Number(item?.baseW || item?.w || 185));
      const rawH = Math.max(1, Number(item?.baseH || item?.h || 140));
      ratio = rawW / rawH;
    }

    const clampedRatio = Math.max(0.55, Math.min(1.85, ratio || 1.33));
    const targetArea = 162 * 124;
    let w = Math.sqrt(targetArea * clampedRatio);
    let h = w / clampedRatio;

    if (w < 118) {
      w = 118;
      h = w / clampedRatio;
    }
    if (h < 104) {
      h = 104;
      w = h * clampedRatio;
    }
    const fitScale = Math.min(1, 210 / w, 190 / h);
    return { baseW: w * fitScale, baseH: h * fitScale };
  }

  getVisibleLatticeTiles(cam = this.camera) {
    const pool = this.pool;
    if (!pool || pool.length === 0) return this.items || [];

    const zoom = Math.max(MIN_ZOOM, cam.zoom || 1.0);
    const cx = (this.width || 390) / 2;
    const cy = (this.height || 844) / 2;
    const marginWorld = 280;

    const minWX = -cx / zoom - cam.x - marginWorld;
    const maxWX = cx / zoom - cam.x + marginWorld;
    const minWY = -cy / zoom - cam.y - marginWorld;
    const maxWY = cy / zoom - cam.y + marginWorld;

    const rowMin = Math.floor(minWY / MOSAIC_STEP_Y);
    const rowMax = Math.ceil(maxWY / MOSAIC_STEP_Y);
    const colMin = Math.floor(minWX / MOSAIC_STEP_X) - 1;
    const colMax = Math.ceil(maxWX / MOSAIC_STEP_X) + 1;

    const tiles = [];
    for (let row = rowMin; row <= rowMax; row++) {
      for (let col = colMin; col <= colMax; col++) {
        const idx = pickSemanticTileIndex(row, col, this.seedCount, pool.length);
        const src = pool[idx];
        const { x, y, jitterRot } = computeLatticeCellPosition(row, col);
        // Valla publicitaria / enlace comercial fija en la malla (cadencia 6x5, nunca en 0,0)
        // resolveVisibleEntries() garantiza máximo 1 ó 2 visibles y paridad exacta render <-> tap
        const isPromoCandidate = isBillboardLatticeSlot(row, col);

        tiles.push({
          ...src,
          tileKey: `${src.id}_${row}_${col}`,
          x,
          y,
          rot: isPromoCandidate ? 0 : (src.rot || 0) + jitterRot,
          isCommercialSlot: isPromoCandidate,
          billboardSlide: null
        });
      }
    }
    return tiles;
  }

  /**
   * Transformación visual compartida (render + tap): aplica zoom de lente en el foco
   * y una repulsión radial suave para que la tarjeta ampliada no tape a sus vecinas.
   */
  getTileScreenTransform(item, camera, cx, cy, maxDist) {
    const rawSx = cx + (item.x + camera.x) * camera.zoom;
    const rawSy = cy + (item.y + camera.y) * camera.zoom;
    const rawDist = Math.hypot(rawSx - cx, rawSy - cy);
    const normDist = Math.min(1.0, rawDist / (maxDist * 0.72));
    const focalPower = Math.pow(1 - normDist, 2.1);

    let sx = rawSx;
    let sy = rawSy;
    if (rawDist > 1) {
      const lensZone = Math.min(1, rawDist / (245 * camera.zoom));
      const push = 52 * Math.sin(lensZone * Math.PI) * (1 - normDist * 0.42) * camera.zoom;
      sx += ((rawSx - cx) / rawDist) * push;
      sy += ((rawSy - cy) / rawDist) * push;
    }

    const scale = (0.96 + 0.78 * focalPower) * camera.zoom;
    const { baseW, baseH } = this.getCardBaseDimensions(item);
    return {
      sx,
      sy,
      dist: Math.hypot(sx - cx, sy - cy),
      normDist,
      w: baseW * scale,
      h: baseH * scale
    };
  }

  getActiveFocalItem() {
    return this.lastFocalItem || this.getCenterFocalItem();
  }

  getCenterFocalItem() {
    const tiles = this.getVisibleLatticeTiles(this.camera);
    if (!tiles.length) return null;
    const cx = this.width / 2;
    const cy = this.height / 2;
    let best = null;
    let bestDist = Infinity;

    for (const item of tiles) {
      const sx = cx + (item.x + this.camera.x) * this.camera.zoom;
      const sy = cy + (item.y + this.camera.y) * this.camera.zoom;
      const d = Math.hypot(sx - cx, sy - cy);
      if (d < bestDist) {
        bestDist = d;
        best = item;
      }
    }
    return best;
  }

  attachEvents() {
    const blocked = () => (typeof this.isInteractionBlocked === 'function' ? this.isInteractionBlocked() : false);

    const onStart = (clientX, clientY, isTouch = false) => {
      if (blocked()) return;
      this.onMosaicActivity?.('touch');
      this.isDragging = true;
      this.dragMoved = false;
      this._dragOriginScreen = { x: clientX, y: clientY };
      this._dragIsTouch = isTouch;
      const z = Math.max(MIN_ZOOM, this.targetCamera.zoom || 1.0);
      this.dragStart = { x: clientX / z - this.targetCamera.x, y: clientY / z - this.targetCamera.y };
      this.velocity = { x: 0, y: 0 };
      this.lastMoveTime = performance.now();
      this.requestRender();
    };

    const onMove = (clientX, clientY) => {
      if (!this.isDragging || blocked()) return;
      const now = performance.now();
      const dt = now - this.lastMoveTime;
      const z = Math.max(MIN_ZOOM, this.targetCamera.zoom || 1.0);
      const prevX = this.targetCamera.x;
      const prevY = this.targetCamera.y;

      this.targetCamera.x = clientX / z - this.dragStart.x;
      this.targetCamera.y = clientY / z - this.dragStart.y;

      const dx = this.targetCamera.x - prevX;
      const dy = this.targetCamera.y - prevY;
      const threshold = this._dragIsTouch ? MOSAIC_TAP_THRESHOLD_TOUCH_PX : MOSAIC_TAP_THRESHOLD_MOUSE_PX;
      if (!this.dragMoved && Math.hypot(clientX - this._dragOriginScreen.x, clientY - this._dragOriginScreen.y) > threshold) {
        this.dragMoved = true;
      }

      this.velocity = computeSmoothedDragVelocity({
        prevVel: this.velocity,
        dxWorld: dx,
        dyWorld: dy,
        dtMs: dt,
        zoom: z
      });
      this.lastMoveTime = now;
      this.requestRender();
    };

    const onEnd = (clientX, clientY) => {
      if (!this.isDragging) return;
      this.isDragging = false;
      if (!this.dragMoved && this.onItemClick && !blocked()) {
        this.velocity = { x: 0, y: 0 };
        this.handleTap(clientX, clientY);
      } else {
        this.velocity = finalizeReleaseVelocity({
          vel: this.velocity,
          nowMs: performance.now(),
          lastMoveMs: this.lastMoveTime,
          zoom: this.targetCamera.zoom
        });
      }
      this.onMosaicActivity?.('end');
      this.onCameraChange?.(this.targetCamera);
      this.requestRender();
    };

    this.canvas.addEventListener('mousedown', (e) => {
      if (performance.now() - this._lastTouchMs < 450) return;
      onStart(e.clientX, e.clientY, false);
    });
    window.addEventListener('mousemove', (e) => {
      if (performance.now() - this._lastTouchMs < 450) return;
      onMove(e.clientX, e.clientY);
    });
    window.addEventListener('mouseup', (e) => {
      if (performance.now() - this._lastTouchMs < 450) return;
      onEnd(e.clientX, e.clientY);
    });

    this.canvas.addEventListener('touchstart', (e) => {
      this._lastTouchMs = performance.now();
      if (blocked()) return;
      if (e.touches.length === 1) {
        onStart(e.touches[0].clientX, e.touches[0].clientY, true);
      } else if (e.touches.length === 2) {
        this.onMosaicActivity?.('touch');
        this.isDragging = false;
        this.velocity = { x: 0, y: 0 };
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        this.initialPinchDistance = Math.hypot(dx, dy);
        this.initialZoom = this.targetCamera.zoom;
      }
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      this._lastTouchMs = performance.now();
      if (blocked()) return;
      if (e.touches.length === 1 && this.isDragging) {
        onMove(e.touches[0].clientX, e.touches[0].clientY);
      } else if (e.touches.length === 2 && this.initialPinchDistance) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const scale = Math.hypot(dx, dy) / this.initialPinchDistance;
        this.targetCamera.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.initialZoom * scale));
        this.requestRender();
      }
    }, { passive: true });

    window.addEventListener('touchend', (e) => {
      this._lastTouchMs = performance.now();
      if (e.touches.length === 0) {
        this.initialPinchDistance = null;
        if (this.isDragging) {
          onEnd(e.changedTouches[0]?.clientX || 0, e.changedTouches[0]?.clientY || 0);
        }
      }
    });

    window.addEventListener('touchcancel', () => {
      this.initialPinchDistance = null;
      this.isDragging = false;
      this.velocity = { x: 0, y: 0 };
    }, { passive: true });

    this.canvas.addEventListener('wheel', (e) => {
      if (blocked()) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      this.targetCamera.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.targetCamera.zoom * factor));
      this.onCameraChange?.(this.targetCamera);
      this.requestRender();
    }, { passive: false });
  }

  resolveVisibleEntries(camera, width, height) {
    const cx = width / 2;
    const cy = height / 2;
    const maxDist = Math.hypot(cx, cy) || 1;
    const tiles = this.getVisibleLatticeTiles(camera);

    const visible = [];
    for (const item of tiles) {
      const { sx, sy, dist, normDist, w, h } = this.getTileScreenTransform(item, camera, cx, cy, maxDist);
      if (sx < -w || sx > width + w || sy < -h || sy > height + h) continue;
      visible.push({ item, sx, sy, dist, normDist, w, h, billboardSlotIndex: -1 });
    }

    const billboardWinners = selectVisibleBillboardAssignments(visible, {
      width,
      height,
      maxVisible: this.maxVisibleBillboards,
      slides: this.billboardSlides,
      activeIndex: this.billboardIndex
    });

    visible.sort((a, b) => b.dist - a.dist);
    return { visible, billboardWinners };
  }

  handleTap(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const tapX = clientX - rect.left;
    const tapY = clientY - rect.top;

    const camKey = `${this.camera.x.toFixed(2)}|${this.camera.y.toFixed(2)}|${this.camera.zoom.toFixed(4)}|${this.width}|${this.height}|${this.billboardIndex}`;
    const visible = (camKey === this._lastRenderCamKey && this._lastVisible.length > 0)
      ? this._lastVisible
      : this.resolveVisibleEntries(this.camera, this.width, this.height).visible;
    const sorted = [...visible].sort((a, b) => a.dist - b.dist);

    for (const { item, sx, sy, w, h } of sorted) {
      if (tapX >= sx - w / 2 && tapX <= sx + w / 2 && tapY >= sy - h / 2 && tapY <= sy + h / 2) {
        this.onItemClick(item);
        return;
      }
    }
  }

  loop(frameNow = performance.now()) {
    this.rafId = null;

    const dtMs = this._lastFrameMs > 0 ? Math.min(64, Math.max(4, frameNow - this._lastFrameMs)) : 16.67;
    this._lastFrameMs = frameNow;

    const next = stepCameraPhysics({
      camera: this.camera,
      targetCamera: this.targetCamera,
      velocity: this.velocity,
      isDragging: this.isDragging,
      dtMs
    });
    this.camera = next.camera;
    this.targetCamera = next.targetCamera;
    this.velocity = next.velocity;
    const moving = next.moving;

    if (moving) {
      this._wasMoving = true;
    }

    if (this.dirty || moving) {
      this.dirty = false;
      this.render();
    }

    if (!moving && this._wasMoving) {
      this._wasMoving = false;
      this.onMosaicActivity?.('settled');
    }

    if (moving) {
      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    } else {
      this._lastFrameMs = 0;
    }
  }

  drawFittedText(text, x, y, maxWidth) {
    const ctx = this.ctx;
    if (ctx.measureText(text).width <= maxWidth) {
      ctx.fillText(text, x, y);
      return;
    }
    let trimmed = text;
    while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
      trimmed = trimmed.slice(0, -1);
    }
    ctx.fillText(`${trimmed}…`, x, y);
  }

  drawDotGrid(ctx, width, height, camera) {
    const step = 44 * Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, camera.zoom));
    const cx = width / 2;
    const cy = height / 2;
    const offsetX = (((cx + camera.x * camera.zoom) % step) + step) % step;
    const offsetY = (((cy + camera.y * camera.zoom) % step) + step) % step;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.beginPath();
    for (let x = offsetX; x < width; x += step) {
      for (let y = offsetY; y < height; y += step) {
        ctx.rect(x - 1.1, y - 1.1, 2.2, 2.2);
      }
    }
    ctx.fill();
  }

  getVaultInstalledMs() {
    if (this._vaultInstalledMs) return this._vaultInstalledMs;
    try {
      const raw = localStorage.getItem('joubipick_vault_installed_at_v1');
      if (raw) {
        const ms = Date.parse(raw);
        if (Number.isFinite(ms)) {
          this._vaultInstalledMs = ms;
          return ms;
        }
      }
    } catch {}
    this._vaultInstalledMs = Date.now();
    return this._vaultInstalledMs;
  }

  resolveTileFrameStyle(item, isFocal) {
    if (isFocal) return { stroke: '#3B82F6', width: 2.6, isColored: true };
    const src = item?.sourceMetadata || {};
    const macro = item?.geografia?.macro || {};
    const geoSrc = String(macro.source || '');
    const hasOwnExifGps = geoSrc === 'exif_imagen';

    // 1. Amarillo: captura en vivo con cámara post-instalación + GPS
    if (isLiveCameraGpsPostInstall(item, this.getVaultInstalledMs())) {
      return { stroke: '#F5B400', width: 2.1, isColored: true };
    }
    // 2. Rojo: únicamente imágenes con GPS propio incrustado en el archivo (EXIF)
    if (hasOwnExifGps) {
      return { stroke: '#EF4444', width: 2.0, isColored: true };
    }
    // 3. Púrpura: participante en Evento / Concurso / Misión
    if (src.eventId || item?.eventId) {
      return { stroke: '#A855F7', width: 2.0, isColored: true };
    }
    // 4. Verde: alta valoración + análisis IA completado + calidad HD/HD+ en fotografía real
    if (isEligibleForGreenFrame(item)) {
      return { stroke: '#22C55E', width: 2.0, isColored: true };
    }
    // 5. Cian: representante de conjunto de ráfaga
    if ((item?._burstCount || 0) > 1 || Boolean(item?.burstGroupId || src.burstGroupId)) {
      return { stroke: '#06B6D4', width: 2.0, isColored: true };
    }
    // Base: neutro limpio sobre grafito oscuro
    return { stroke: '#E8EAED', width: 1, isColored: false };
  }

  render() {
    const { ctx, width, height, camera } = this;
    ctx.fillStyle = '#16191F';
    ctx.fillRect(0, 0, width, height);
    this.drawDotGrid(ctx, width, height, camera);

    const { visible, billboardWinners } = this.resolveVisibleEntries(camera, width, height);
    this._lastVisible = visible;
    this._lastRenderCamKey = `${camera.x.toFixed(2)}|${camera.y.toFixed(2)}|${camera.zoom.toFixed(4)}|${width}|${height}|${this.billboardIndex}`;

    if (this._lastImpressionIndex !== this.billboardIndex) {
      this._lastImpressionIndex = this.billboardIndex;
      this._recordedImpressionsForIndex = new Set();
    }
    for (const winner of billboardWinners) {
      const slide = winner.slide;
      const impKey = `${slide?.id || slide?.title || 'slide'}|${winner.slotIndex}`;
      if (!this._recordedImpressionsForIndex.has(impKey)) {
        this._recordedImpressionsForIndex.add(impKey);
        this._lastImpressionKey = `${impKey}|${this.billboardIndex}`;
        this.onBillboardImpression?.(slide);
      }
    }

    // Garantía de foco único: solo la foto más cercana al centro recibe borde azul de Foco Central
    let focalTileKey = null;
    let focalItem = null;
    for (let i = visible.length - 1; i >= 0; i--) {
      const candidate = visible[i];
      if (!candidate.item.isCommercialSlot && candidate.normDist < 0.22) {
        focalTileKey = candidate.item.tileKey || candidate.item.id;
        focalItem = candidate.item;
        break;
      }
    }

    this.lastFocalItem = focalItem || null;
    const nextFocalKey = focalItem
      ? `${focalItem.id}|${String(focalItem.sourceMetadata?.aiDescription || '').trim()}`
      : '';
    if (nextFocalKey !== this._lastFocalKey) {
      this._lastFocalKey = nextFocalKey;
      this.onFocalItemChange?.(focalItem);
    }

    for (const { item, sx, sy, normDist, w, h } of visible) {
      const halfW = w / 2;
      const halfH = h / 2;
      const isFocal = !item.isCommercialSlot && (item.tileKey || item.id) === focalTileKey;
      const cardRadius = Math.max(3, Math.min(14, (isFocal ? 12 : 8) * Math.min(1.15, camera.zoom)));

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(isFocal || item.isCommercialSlot ? 0 : (item.rot || 0));

      const cbActive = Boolean(this.collectionBuilder?.active);
      const cbSelectedIdx = (!item.isCommercialSlot && cbActive && Array.isArray(this.collectionBuilder.selectedIds))
        ? this.collectionBuilder.selectedIds.indexOf(item.id)
        : -1;
      const cbIneligible = (!item.isCommercialSlot && cbActive && this.collectionBuilder.ineligibleIds instanceof Set)
        ? this.collectionBuilder.ineligibleIds.has(item.id)
        : false;
      if (cbIneligible) {
        ctx.globalAlpha = 0.28;
      }

      if (item.isCommercialSlot) {
        const slide = item.billboardSlide || this.getActiveBillboardSlide();
        const slideImg = slide?.imageUrl ? this.imageCache.get(slide.imageUrl) : null;

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(-halfW, -halfH, w, h, cardRadius);
        ctx.clip();

        if (slideImg && slideImg.complete && slideImg.naturalWidth > 0) {
          const natW = slideImg.naturalWidth;
          const natH = slideImg.naturalHeight;
          const targetRatio = w / Math.max(1, h);
          const srcRatio = natW / Math.max(1, natH);
          let srcX = 0;
          let srcY = 0;
          let srcW = natW;
          let srcH = natH;
          if (srcRatio > targetRatio) {
            srcW = natH * targetRatio;
            srcX = (natW - srcW) / 2;
          } else {
            srcH = natW / targetRatio;
            srcY = (natH - srcH) / 2;
          }
          ctx.drawImage(slideImg, srcX, srcY, srcW, srcH, -halfW, -halfH, w, h);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.fillRect(-halfW, halfH - h * 0.42, w, h * 0.42);
        } else {
          ctx.fillStyle = slide.solidColor || slide.colorA || '#0B57D0';
          ctx.fillRect(-halfW, -halfH, w, h);
        }

        // Etiqueta superior de categoría (Valla / Concurso / Evento / Misión)
        const tagText = String(slide.kindKey ? t(slide.kindKey) : (slide.kind || t('dim.comercial'))).toUpperCase();
        ctx.textAlign = 'center';
        if (w > 58) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
          const pillW = Math.min(w - 10, Math.max(36, tagText.length * 5.2 + 12));
          ctx.beginPath();
          ctx.roundRect(-pillW / 2, -halfH + 6, pillW, 13, 6);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = `700 ${Math.max(6, Math.min(8, Math.round(w * 0.08)))}px "Plus Jakarta Sans", -apple-system, sans-serif`;
          ctx.fillText(tagText, 0, -halfH + 15);
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${Math.max(7, Math.min(13, Math.round(w * 0.115)))}px "Plus Jakarta Sans", -apple-system, sans-serif`;
        const rawTitle = String(slide.titleKey ? t(slide.titleKey) : (slide.title || 'JPK · UFI'));
        const titleTxt = rawTitle.length > 20 ? `${rawTitle.slice(0, 19)}…` : rawTitle;
        ctx.fillText(titleTxt, 0, slideImg ? halfH - 22 : -h * 0.04);

        ctx.font = `600 ${Math.max(6, Math.min(10, Math.round(w * 0.09)))}px "Plus Jakarta Sans", -apple-system, sans-serif`;
        ctx.fillStyle = '#D3E3FD';
        const rawSub = String(slide.subtitleKey ? t(slide.subtitleKey) : (slide.subtitle || '↗'));
        const subTxt = rawSub.length > 28 ? `${rawSub.slice(0, 27)}…` : rawSub;
        ctx.fillText(subTxt, 0, slideImg ? halfH - 10 : h * 0.18);

        // Indicadores de secuencia de diapositivas
        const totalSlides = Math.min(5, this.billboardSlides.length);
        if (totalSlides > 1 && w > 56) {
          const activeDot = this.billboardIndex % totalSlides;
          const dotSpan = (totalSlides - 1) * 7;
          for (let di = 0; di < totalSlides; di++) {
            ctx.beginPath();
            ctx.arc(-dotSpan / 2 + di * 7, halfH - 5, di === activeDot ? 2.2 : 1.5, 0, Math.PI * 2);
            ctx.fillStyle = di === activeDot ? '#FFFFFF' : 'rgba(255,255,255,0.45)';
            ctx.fill();
          }
        }
        ctx.textAlign = 'left';
        ctx.restore();

        ctx.beginPath();
        ctx.roundRect(-halfW, -halfH, w, h, cardRadius);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.restore();
        continue;
      }

      // Sombra vectorial ligera (sin shadowBlur CPU) para 60 FPS fluidos en móvil
      ctx.fillStyle = isFocal ? 'rgba(59, 130, 246, 0.28)' : 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH + (isFocal ? 5 : 3) * Math.min(1, camera.zoom), w, h, cardRadius);
      ctx.fill();

      const tileMeta = this.getCachedTileMeta(item);
      const frameStyle = isFocal ? { stroke: '#3B82F6', width: 2.6, isColored: true } : tileMeta.frameStyle;
      const borderThick = isFocal
        ? Math.max(2.0, 2.6 * Math.min(1, camera.zoom))
        : (frameStyle.isColored
          ? Math.max(1.8, 2.2 * Math.min(1, camera.zoom))
          : Math.max(1, 1.8 * Math.min(1, camera.zoom)));
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH, w, h, cardRadius);
      ctx.fillStyle = frameStyle.isColored ? frameStyle.stroke : '#FFFFFF';
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-halfW + borderThick, -halfH + borderThick, w - borderThick * 2, h - borderThick * 2, Math.max(2, cardRadius - borderThick));
      ctx.clip();

      const url = item.thumbnailUrl || item.mediaUrl;
      const img = url ? this.imageCache.get(url) : null;
      if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
        const dstX = -halfW + borderThick;
        const dstY = -halfH + borderThick;
        const dstW = w - borderThick * 2;
        const dstH = h - borderThick * 2;
        const natW = img.naturalWidth;
        const natH = img.naturalHeight;
        const srcAspect = natW / natH;
        const dstAspect = dstW / Math.max(1, dstH);
        let sx = 0;
        let sy = 0;
        let sw = natW;
        let sh = natH;
        if (srcAspect > dstAspect) {
          sw = natH * dstAspect;
          sx = (natW - sw) * 0.5;
        } else if (srcAspect < dstAspect) {
          sh = natW / dstAspect;
          sy = (natH - sh) * 0.5;
        }
        ctx.drawImage(img, sx, sy, sw, sh, dstX, dstY, dstW, dstH);
      } else {
        if (url && !this.pendingUrls.has(url) && !this.failedUrls.has(url)) {
          this.loadImageUrl(url, false);
        }
        ctx.fillStyle = '#E8EAED';
        ctx.fillRect(-halfW + borderThick, -halfH + borderThick, w - borderThick * 2, h - borderThick * 2);
        if (w > 95) {
          ctx.fillStyle = '#5F6368';
          ctx.font = '500 10px "Plus Jakarta Sans", -apple-system, sans-serif';
          const statusLabel = this.failedUrls.has(url)
            ? tileMeta.noSignalTitle
            : t('canvas.loadingUf');
          this.drawFittedText(statusLabel, -halfW + 10, 4, w - 20);
        }
      }

      if (isFocal && w > 115) {
        const grad = ctx.createLinearGradient(0, halfH * 0.15, 0, halfH);
        grad.addColorStop(0, 'rgba(32,33,36,0)');
        grad.addColorStop(1, 'rgba(32,33,36,0.84)');
        ctx.fillStyle = grad;
        ctx.fillRect(-halfW, halfH * 0.15, w, halfH * 0.85);
      }
      ctx.restore();

      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH, w, h, cardRadius);
      ctx.strokeStyle = cbSelectedIdx !== -1 ? '#0B57D0' : (cbIneligible ? '#5F6368' : frameStyle.stroke);
      ctx.lineWidth = cbSelectedIdx !== -1
        ? 3.2
        : (frameStyle.isColored ? Math.max(1.2, frameStyle.width * 0.65) : frameStyle.width);
      ctx.stroke();

      if (cbSelectedIdx !== -1 && w > 38) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#0B57D0';
        ctx.beginPath();
        ctx.arc(halfW - 14, -halfH + 14, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 10px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(cbSelectedIdx + 1), halfW - 14, -halfH + 17.5);
        ctx.textAlign = 'left';
      } else if (cbIneligible && w > 64) {
        ctx.globalAlpha = 0.92;
        ctx.fillStyle = '#303134';
        ctx.beginPath();
        ctx.roundRect(halfW - 42, -halfH + 7, 36, 16, 8);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 8px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(t('canvas.blockedShort'), halfW - 24, -halfH + 17.5);
        ctx.textAlign = 'left';
      }

      let focalLeftRow2Used = false;
      if (isFocal && w > 115) {
        // Insignia de calidad confiable (HD+ / HD / STD / REG) en esquina superior izquierda del Foco Central
        const qInfo = tileMeta.quality;
        ctx.font = '700 9px "Plus Jakarta Sans", -apple-system, sans-serif';
        const qText = qInfo.tier;
        const qW = ctx.measureText(qText).width + 14;
        ctx.fillStyle = qInfo.color;
        ctx.beginPath();
        ctx.roundRect(-halfW + 9, -halfH + 9, qW, 18, 9);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(qText, -halfW + 16, -halfH + 21);

        const badgeText = t('canvas.focusBadge');
        ctx.font = '600 9px "Plus Jakarta Sans", -apple-system, sans-serif';
        const badgeW = ctx.measureText(badgeText).width + 14;
        const badgeLeft = halfW - badgeW - 9;
        ctx.fillStyle = '#D3E3FD';
        ctx.beginPath();
        ctx.roundRect(badgeLeft, -halfH + 9, badgeW, 18, 9);
        ctx.fill();
        ctx.fillStyle = '#041E49';
        ctx.fillText(badgeText, halfW - badgeW - 2, -halfH + 21);

        // Pastilla de advertencia para contenido no fotográfico (IA, ilustración, captura, gráfico, documento)
        const warnMeta = tileMeta.warnMeta;
        if (warnMeta) {
          ctx.font = '700 8.5px "Plus Jakarta Sans", -apple-system, sans-serif';
          const warnW = ctx.measureText(warnMeta.shortPill).width + 12;
          const inlineX = -halfW + 9 + qW + 5;
          const fitsInline = (inlineX + warnW) <= (badgeLeft - 4);
          const warnX = fitsInline ? inlineX : (-halfW + 9);
          const warnY = fitsInline ? (-halfH + 9) : (-halfH + 31);
          const warnH = fitsInline ? 18 : 16;
          if (!fitsInline) focalLeftRow2Used = true;
          ctx.fillStyle = warnMeta.pillBg;
          ctx.beginPath();
          ctx.roundRect(warnX, warnY, warnW, warnH, warnH / 2);
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = warnMeta.pillText;
          ctx.fillText(warnMeta.shortPill, warnX + 6, warnY + (fitsInline ? 12 : 11));
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 11px "Plus Jakarta Sans", -apple-system, sans-serif';
        this.drawFittedText(tileMeta.displayTitle, -halfW + 12, halfH - 12, w - 24);
      }

      const colBadge = !cbActive ? this.activeCollectionByItemId.get(item.id) : null;
      if (colBadge && (isFocal ? w > 115 : w > 46)) {
        const badgeBg = colBadge.kind === 'CC' ? '#007B83' : '#0B57D0';
        const colLabel = isFocal
          ? `${colBadge.kind} · $${Number(colBadge.currentPriceUsd || 0).toFixed(2)}`
          : colBadge.kind;
        ctx.font = '700 8.5px "Plus Jakarta Sans", -apple-system, sans-serif';
        const pillW = Math.min(w - 10, ctx.measureText(colLabel).width + 11);
        const pillX = isFocal ? (-halfW + 9) : (-halfW + 5);
        const pillY = isFocal ? (focalLeftRow2Used ? (-halfH + 51) : (-halfH + 31)) : (halfH - 19);
        ctx.fillStyle = badgeBg;
        ctx.beginPath();
        ctx.roundRect(pillX, pillY, pillW, 15, 7.5);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(colLabel, pillX + 5.5, pillY + 10.5);
      }

      ctx.restore();
    }
  }
}
