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

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.2;

export class Canvas {
  constructor(container, onItemClick = null, { isInteractionBlocked = null, onCameraChange = null } = {}) {
    this.container = container;
    this.onItemClick = onItemClick;
    this.isInteractionBlocked = isInteractionBlocked;
    this.onCameraChange = onCameraChange;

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
    this.dragMoved = false;

    this.velocity = { x: 0, y: 0 };
    this.lastMoveTime = 0;
    this.initialPinchDistance = null;
    this.initialZoom = 1.0;

    this.rafId = null;
    this.dirty = true;

    this.init();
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
      this.rafId = requestAnimationFrame(() => this.loop());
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

  setItems(items) {
    this.items = items || [];
    if (Array.isArray(items?._sourcePool) && items._sourcePool.length > 0) {
      this.pool = organizeDirectionalPool(items._sourcePool);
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

  focusOn(item) {
    if (!item) return;
    this.targetCamera = { x: -item.x, y: -item.y, zoom: 1.0 };
    this.velocity = { x: 0, y: 0 };
    this.onCameraChange?.(this.targetCamera);
    this.requestRender();
  }

  getCardBaseDimensions(item) {
    const rawW = Math.max(1, item.baseW || item.w || 185);
    const rawH = Math.max(1, item.baseH || item.h || 140);
    const ratio = rawW / rawH;
    const normFactor = Math.sqrt((162 * 124) / (rawW * rawH));
    let w = rawW * normFactor;
    let h = rawH * normFactor;
    if (w < 126) {
      w = 126;
      h = w / ratio;
    }
    if (h < 108) {
      h = 108;
      w = h * ratio;
    }
    return { baseW: Math.min(210, w), baseH: Math.min(185, h) };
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
        // Valla publicitaria / enlace comercial fija en la malla a cualquier nivel de zoom
        // (nunca ocupa el foco inicial 0,0 y render() garantiza máximo 1 visible en pantalla)
        const isPromoCandidate = (((row % 16) + 16) % 16 === 3)
          && (((col % 12) + 12) % 12 === 2);

        tiles.push({
          ...src,
          tileKey: `${src.id}_${row}_${col}`,
          x,
          y,
          rot: isPromoCandidate ? 0 : (src.rot || 0) + jitterRot,
          isCommercialSlot: isPromoCandidate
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

    const onStart = (clientX, clientY) => {
      if (blocked()) return;
      this.isDragging = true;
      this.dragMoved = false;
      const z = Math.max(MIN_ZOOM, this.targetCamera.zoom || 1.0);
      this.dragStart = { x: clientX / z - this.targetCamera.x, y: clientY / z - this.targetCamera.y };
      this.velocity = { x: 0, y: 0 };
      this.lastMoveTime = performance.now();
      this.requestRender();
    };

    const onMove = (clientX, clientY) => {
      if (!this.isDragging || blocked()) return;
      const now = performance.now();
      const dt = Math.max(1, now - this.lastMoveTime);
      const z = Math.max(MIN_ZOOM, this.targetCamera.zoom || 1.0);
      const prevX = this.targetCamera.x;
      const prevY = this.targetCamera.y;

      this.targetCamera.x = clientX / z - this.dragStart.x;
      this.targetCamera.y = clientY / z - this.dragStart.y;

      const dx = this.targetCamera.x - prevX;
      const dy = this.targetCamera.y - prevY;
      if (Math.hypot(dx * z, dy * z) > 4) this.dragMoved = true;

      this.velocity = { x: (dx / dt) * 16, y: (dy / dt) * 16 };
      this.lastMoveTime = now;
      this.requestRender();
    };

    const onEnd = (clientX, clientY) => {
      if (!this.isDragging) return;
      if (!this.dragMoved && this.onItemClick && !blocked()) {
        this.handleTap(clientX, clientY);
      }
      this.isDragging = false;
      this.onCameraChange?.(this.targetCamera);
      this.requestRender();
    };

    this.canvas.addEventListener('mousedown', (e) => onStart(e.clientX, e.clientY));
    window.addEventListener('mousemove', (e) => onMove(e.clientX, e.clientY));
    window.addEventListener('mouseup', (e) => onEnd(e.clientX, e.clientY));

    this.canvas.addEventListener('touchstart', (e) => {
      if (blocked()) return;
      if (e.touches.length === 1) {
        onStart(e.touches[0].clientX, e.touches[0].clientY);
      } else if (e.touches.length === 2) {
        this.isDragging = false;
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        this.initialPinchDistance = Math.hypot(dx, dy);
        this.initialZoom = this.targetCamera.zoom;
      }
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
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
      if (e.touches.length === 0) {
        this.initialPinchDistance = null;
        if (this.isDragging) {
          onEnd(e.changedTouches[0]?.clientX || 0, e.changedTouches[0]?.clientY || 0);
        }
      }
    });

    this.canvas.addEventListener('wheel', (e) => {
      if (blocked()) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.08 : 0.92;
      this.targetCamera.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.targetCamera.zoom * factor));
      this.onCameraChange?.(this.targetCamera);
      this.requestRender();
    }, { passive: false });
  }

  handleTap(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const tapX = clientX - rect.left;
    const tapY = clientY - rect.top;
    const cx = this.width / 2;
    const cy = this.height / 2;
    const maxDist = Math.hypot(cx, cy) || 1;

    const tiles = this.getVisibleLatticeTiles(this.camera);
    const sorted = tiles
      .map((item) => ({ item, ...this.getTileScreenTransform(item, this.camera, cx, cy, maxDist) }))
      .sort((a, b) => a.dist - b.dist);

    for (const { item, sx, sy, w, h } of sorted) {
      if (tapX >= sx - w / 2 && tapX <= sx + w / 2 && tapY >= sy - h / 2 && tapY <= sy + h / 2) {
        this.onItemClick(item);
        return;
      }
    }
  }

  loop() {
    this.rafId = null;

    if (!this.isDragging) {
      this.targetCamera.x += this.velocity.x;
      this.targetCamera.y += this.velocity.y;
      this.velocity.x *= 0.91;
      this.velocity.y *= 0.91;
      if (Math.abs(this.velocity.x) < 0.05) this.velocity.x = 0;
      if (Math.abs(this.velocity.y) < 0.05) this.velocity.y = 0;
    }

    const follow = this.isDragging ? 0.85 : 0.22;
    this.camera.x += (this.targetCamera.x - this.camera.x) * follow;
    this.camera.y += (this.targetCamera.y - this.camera.y) * follow;
    this.camera.zoom += (this.targetCamera.zoom - this.camera.zoom) * follow;

    const deltaX = Math.abs(this.targetCamera.x - this.camera.x);
    const deltaY = Math.abs(this.targetCamera.y - this.camera.y);
    const deltaZoom = Math.abs(this.targetCamera.zoom - this.camera.zoom);
    const moving =
      this.isDragging ||
      this.velocity.x !== 0 ||
      this.velocity.y !== 0 ||
      deltaX > 0.2 ||
      deltaY > 0.2 ||
      deltaZoom > 0.001;

    if (!moving) {
      this.camera.x = this.targetCamera.x;
      this.camera.y = this.targetCamera.y;
      this.camera.zoom = this.targetCamera.zoom;
    }

    if (this.dirty || moving) {
      this.dirty = false;
      this.render();
    }

    if (moving) {
      this.rafId = requestAnimationFrame(() => this.loop());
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
    ctx.fillStyle = '#DFE3E8';
    ctx.beginPath();
    for (let x = offsetX; x < width; x += step) {
      for (let y = offsetY; y < height; y += step) {
        ctx.rect(x - 1.1, y - 1.1, 2.2, 2.2);
      }
    }
    ctx.fill();
  }

  render() {
    const { ctx, width, height, camera } = this;
    ctx.fillStyle = '#F8F9FA';
    ctx.fillRect(0, 0, width, height);
    this.drawDotGrid(ctx, width, height, camera);

    const cx = width / 2;
    const cy = height / 2;
    const maxDist = Math.hypot(cx, cy) || 1;
    const tiles = this.getVisibleLatticeTiles(camera);

    const visible = [];
    for (const item of tiles) {
      const { sx, sy, dist, normDist, w, h } = this.getTileScreenTransform(item, camera, cx, cy, maxDist);
      if (sx < -w || sx > width + w || sy < -h || sy > height + h) continue;
      visible.push({ item, sx, sy, dist, normDist, w, h });
    }

    visible.sort((a, b) => b.dist - a.dist);

    // Garantía estricta: en zoom-out máximo nunca se muestran 2 accesos comerciales a la vez en pantalla
    let promoRenderedInViewport = false;
    for (const entry of visible) {
      if (entry.item.isCommercialSlot) {
        const insideScreen = entry.sx >= 0 && entry.sx <= width && entry.sy >= 0 && entry.sy <= height;
        if (insideScreen && !promoRenderedInViewport) {
          promoRenderedInViewport = true;
        } else {
          entry.item.isCommercialSlot = false;
        }
      }
    }

    for (const { item, sx, sy, normDist, w, h } of visible) {
      const halfW = w / 2;
      const halfH = h / 2;
      const isFocal = normDist < 0.14;
      const cardRadius = Math.max(3, Math.min(14, (isFocal ? 12 : 8) * Math.min(1.15, camera.zoom)));

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(isFocal || item.isCommercialSlot ? 0 : (item.rot || 0));

      if (item.isCommercialSlot) {
        const grad = ctx.createLinearGradient(-halfW, -halfH, halfW, halfH);
        grad.addColorStop(0, '#0B57D0');
        grad.addColorStop(1, '#137333');
        ctx.beginPath();
        ctx.roundRect(-halfW, -halfH, w, h, cardRadius);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.font = `700 ${Math.max(7, Math.round(w * 0.13))}px "Plus Jakarta Sans", -apple-system, sans-serif`;
        ctx.fillText('JPK · UFI', 0, -h * 0.08);
        ctx.font = `600 ${Math.max(6, Math.round(w * 0.105))}px "Plus Jakarta Sans", -apple-system, sans-serif`;
        ctx.fillStyle = '#D3E3FD';
        ctx.fillText('Comercial ↗', 0, h * 0.18);
        ctx.textAlign = 'left';
        ctx.restore();
        continue;
      }

      // Sombra vectorial ligera (sin shadowBlur CPU) para 60 FPS fluidos en móvil
      ctx.fillStyle = isFocal ? 'rgba(11, 87, 208, 0.14)' : 'rgba(60, 64, 67, 0.08)';
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH + (isFocal ? 5 : 3) * Math.min(1, camera.zoom), w, h, cardRadius);
      ctx.fill();

      const borderThick = isFocal ? Math.max(1.2, 2.2 * Math.min(1, camera.zoom)) : Math.max(1, 1.8 * Math.min(1, camera.zoom));
      ctx.beginPath();
      ctx.roundRect(-halfW, -halfH, w, h, cardRadius);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(-halfW + borderThick, -halfH + borderThick, w - borderThick * 2, h - borderThick * 2, Math.max(2, cardRadius - borderThick));
      ctx.clip();

      const url = item.thumbnailUrl || item.mediaUrl;
      const img = url ? this.imageCache.get(url) : null;
      if (img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, -halfW + borderThick, -halfH + borderThick, w - borderThick * 2, h - borderThick * 2);
      } else {
        ctx.fillStyle = '#EEF1F4';
        ctx.fillRect(-halfW + borderThick, -halfH + borderThick, w - borderThick * 2, h - borderThick * 2);
        if (w > 95) {
          ctx.fillStyle = '#747775';
          ctx.font = '500 10px "Plus Jakarta Sans", -apple-system, sans-serif';
          const statusLabel = this.failedUrls.has(url) ? (item.title || 'UF sin señal') : 'Cargando UF…';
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
      ctx.strokeStyle = isFocal ? '#0B57D0' : '#DADCE0';
      ctx.lineWidth = isFocal ? 2.5 : 1;
      ctx.stroke();

      if (isFocal && w > 115) {
        const badgeText = 'Foco Central';
        ctx.font = '600 9px "Plus Jakarta Sans", -apple-system, sans-serif';
        const badgeW = ctx.measureText(badgeText).width + 14;
        ctx.fillStyle = '#D3E3FD';
        ctx.beginPath();
        ctx.roundRect(halfW - badgeW - 9, -halfH + 9, badgeW, 18, 9);
        ctx.fill();
        ctx.fillStyle = '#041E49';
        ctx.fillText(badgeText, halfW - badgeW - 2, -halfH + 21);

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '600 11px "Plus Jakarta Sans", -apple-system, sans-serif';
        this.drawFittedText(item.title || item.id, -halfW + 12, halfH - 12, w - 24);
      }

      ctx.restore();
    }
  }
}
