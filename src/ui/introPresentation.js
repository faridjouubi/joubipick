/**
 * Presentación animada de inicio JoubiPick (6 diapositivas · ~27 s · 9:16 vertical)
 * + Exportador nativo de diapositivas en PNG Full HD (1080×1920) para montaje de video externo.
 * Estética: fondo gris grafito oscuro (#16191F), tarjetas modernas e íconos planos multicolores.
 */

const INTRO_SEEN_KEY = 'joubipick_intro_seen_v1';

export const INTRO_SLIDES = Object.freeze([
  {
    id: 'slide-1-problema',
    step: '01 / 06',
    badge: 'RAZÓN DE EXISTIR',
    accent: '#EF4444',
    accentSoft: 'rgba(239, 68, 68, 0.16)',
    title: 'Tu mirada vale.\nHoy está aislada.',
    lead: 'Cada día se capturan miles de millones de fotos que quedan encerradas o son monetizadas por plataformas sin retribución justa.',
    highlights: [
      { icon: 'camera', color: '#EF4444', text: 'Miles de millones de fotos cotidianas sin valor reconocido' },
      { icon: 'lock', color: '#F5B400', text: 'Plataformas centralizadas concentran datos y ganancias' },
      { icon: 'globe', color: '#3B82F6', text: 'La memoria visual del planeta merece libertad y ética' }
    ]
  },
  {
    id: 'slide-2-que-es',
    step: '02 / 06',
    badge: 'OBSERVATORIO GLOBAL',
    accent: '#3B82F6',
    accentSoft: 'rgba(59, 130, 246, 0.18)',
    title: 'Un Observatorio Vivo\nsin dueño único.',
    lead: 'JoubiPick conecta miradas de todo el planeta en un Universo Fotográfico Infinito (UFI), descentralizado y abierto.',
    highlights: [
      { icon: 'globe', color: '#3B82F6', text: 'Mosaico omnidireccional vivo e interconectado' },
      { icon: 'ai', color: '#A855F7', text: 'Visión IA distribuida: busca en cualquier idioma' },
      { icon: 'layers', color: '#22C55E', text: 'Valoración objetiva en 6 dimensiones (5 POND + OPOND)' }
    ]
  },
  {
    id: 'slide-3-soberania',
    step: '03 / 06',
    badge: 'SOBERANÍA Y PRIVACIDAD',
    accent: '#22C55E',
    accentSoft: 'rgba(34, 197, 94, 0.16)',
    title: 'Tus originales HD\njamás salen de ti.',
    lead: 'Conservas la propiedad absoluta de tus archivos. Solo viaja tu ficha ligera con privacidad por diseño.',
    highlights: [
      { icon: 'shield', color: '#22C55E', text: 'Archivo original HD siempre en tu dispositivo o nube' },
      { icon: 'pin', color: '#06B6D4', text: 'Ubicación macro segura (geoExact: null · RGPD)' },
      { icon: 'check', color: '#3B82F6', text: 'Huella criptográfica IDU-SHA y filtro ético estricto' }
    ]
  },
  {
    id: 'slide-4-ciencia',
    step: '04 / 06',
    badge: 'CIENCIA Y CULTURA',
    accent: '#A855F7',
    accentSoft: 'rgba(168, 85, 247, 0.18)',
    title: 'Al servicio del\nconocimiento abierto.',
    lead: 'Un bien público digital para la ciencia ciudadana, la preservación cultural, la educación y el periodismo verificado.',
    highlights: [
      { icon: 'target', color: '#22C55E', text: 'Misiones científicas: clima, ecología y urbanismo' },
      { icon: 'book', color: '#A855F7', text: 'Patrimonio, tradiciones e identidad en el Atlas' },
      { icon: 'spark', color: '#F5B400', text: 'IA responsable entrenada con respeto y trazabilidad' }
    ]
  },
  {
    id: 'slide-5-economia',
    step: '05 / 06',
    badge: 'ECONOMÍA DIGITAL JUSTA',
    accent: '#F5B400',
    accentSoft: 'rgba(245, 180, 0, 0.16)',
    title: 'Valor real para\ncada fotógrafo.',
    lead: 'Aficionados y profesionales reciben compensación directa y transparente sin intermediarios abusivos.',
    highlights: [
      { icon: 'market', color: '#F5B400', text: 'Paridad clara: 1 JPK = 1 USDT = 1 USDC' },
      { icon: 'layers', color: '#3B82F6', text: 'Licencias recreativas, comerciales compartidas y exclusivas' },
      { icon: 'globe', color: '#06B6D4', text: 'Liquidación global rápida en redes de bajo costo' }
    ]
  },
  {
    id: 'slide-6-cta',
    step: '06 / 06',
    badge: 'BIENVENIDO AL UFI',
    accent: '#06B6D4',
    accentSoft: 'rgba(6, 182, 212, 0.18)',
    title: 'Donde cada mirada\ncuenta en libertad.',
    lead: 'Explora el mosaico infinito, comparte tu galería soberana y construyamos juntos la memoria viva de la humanidad.',
    highlights: [
      { icon: 'camera', color: '#22C55E', text: 'Comienza gratis como PI sin fricción' },
      { icon: 'globe', color: '#3B82F6', text: 'Descubre fotos del mundo en tiempo real' },
      { icon: 'shield', color: '#A855F7', text: 'Privacidad intacta · Propiedad siempre tuya' }
    ],
    isFinal: true
  }
]);

const ICON_PATHS = {
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  ai: '<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M9 9h6v6H9zM9 1v4M15 1v4M9 19v4M15 19v4M1 9h4M1 15h4M19 9h4M19 15h4"/>',
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  spark: '<polygon points="12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9 12 2"/>',
  market: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.5a2.5 2.5 0 0 0-5 0c0 2 5 1.5 5 4a2.5 2.5 0 0 1-5 0"/><path d="M12 6v1.5M12 16.5V18"/>'
};

export function hasSeenIntroPresentation() {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(INTRO_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

export function markIntroPresentationSeen() {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(INTRO_SEEN_KEY, '1');
  } catch {}
}

function renderFlatSvgIcon(iconName, bgColor, size = 34) {
  const path = ICON_PATHS[iconName] || ICON_PATHS.globe;
  return `<span style="width:${size}px;height:${size}px;min-width:${size}px;border-radius:11px;background:${bgColor};color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,0.32);">
    <svg width="${Math.round(size * 0.54)}" height="${Math.round(size * 0.54)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${path}</svg>
  </span>`;
}

function wrapCanvasLines(ctx, text, maxWidth) {
  const paragraphs = String(text || '').split('\n');
  const lines = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
  }
  return lines;
}

/**
 * Renderiza una diapositiva en PNG 9:16 de alta resolución (1080×1920) lista para video.
 */
export async function renderIntroSlidePngBlob(slideIndex = 0, { width = 1080, height = 1920 } = {}) {
  const slide = INTRO_SLIDES[slideIndex] || INTRO_SLIDES[0];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Fondo gris grafito oscuro (#16191F) con resplandor sutil del color de acento
  ctx.fillStyle = '#16191F';
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width * 0.8, height * 0.16, 40, width * 0.8, height * 0.16, 760);
  glow.addColorStop(0, slide.accentSoft);
  glow.addColorStop(1, 'rgba(22, 25, 31, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Retícula sutil estilo mosaico JoubiPick
  ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
  for (let x = 36; x < width; x += 52) {
    for (let y = 36; y < height; y += 52) {
      ctx.fillRect(x, y, 3, 3);
    }
  }

  // Barra superior de progreso (6 segmentos)
  const barGap = 14;
  const barW = (width - 140 - barGap * 5) / 6;
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i <= slideIndex ? slide.accent : 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.roundRect(70 + i * (barW + barGap), 76, barW, 10, 5);
    ctx.fill();
  }

  // Logo multicolor JoubiPick
  const logoParts = [
    { ch: 'J', c: '#3B82F6' }, { ch: 'o', c: '#EF4444' }, { ch: 'u', c: '#F5B400' },
    { ch: 'b', c: '#3B82F6' }, { ch: 'i', c: '#22C55E' }, { ch: ' Pick', c: '#E8EAED' }
  ];
  ctx.font = '700 54px "Outfit", "Plus Jakarta Sans", sans-serif';
  let lx = 74;
  for (const p of logoParts) {
    ctx.fillStyle = p.c;
    ctx.fillText(p.ch, lx, 185);
    lx += ctx.measureText(p.ch).width;
  }

  // Paso (01 / 06)
  ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = 'rgba(232,234,237,0.58)';
  ctx.textAlign = 'right';
  ctx.fillText(slide.step, width - 74, 182);
  ctx.textAlign = 'left';

  // Insignia de categoría
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  const badgeW = ctx.measureText(slide.badge).width + 54;
  ctx.fillStyle = slide.accentSoft;
  ctx.strokeStyle = slide.accent;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(74, 250, badgeW, 58, 29);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(slide.badge, 101, 289);

  // Título grande de alto impacto
  ctx.font = '800 84px "Outfit", "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#FFFFFF';
  const titleLines = wrapCanvasLines(ctx, slide.title, width - 148);
  let y = 420;
  for (const line of titleLines) {
    ctx.fillText(line, 74, y);
    y += 98;
  }

  // Subtítulo explicativo sintetizado
  y += 24;
  ctx.font = '400 38px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#CBD5E1';
  const leadLines = wrapCanvasLines(ctx, slide.lead, width - 148);
  for (const line of leadLines) {
    ctx.fillText(line, 74, y);
    y += 54;
  }

  // Tarjetas de 3 frases clave con ícono plano multicolor
  y = Math.max(y + 64, 860);
  for (const h of slide.highlights) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(74, y, width - 148, 178, 28);
    ctx.fill();
    ctx.stroke();

    // Pastilla de color del ícono
    ctx.fillStyle = h.color;
    ctx.beginPath();
    ctx.roundRect(108, y + 43, 92, 92, 24);
    ctx.fill();

    // Símbolo minimalista blanco en el centro del ícono
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(154, y + 89, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = h.color;
    ctx.beginPath();
    ctx.arc(154, y + 89, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.font = '600 35px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#F8FAFC';
    const hLines = wrapCanvasLines(ctx, h.text, width - 320);
    let hy = y + (hLines.length === 1 ? 100 : 76);
    for (const hl of hLines.slice(0, 2)) {
      ctx.fillText(hl, 228, hy);
      hy += 46;
    }
    y += 208;
  }

  // Pie institucional
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(74, height - 170, width - 148, 2);
  ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('JoubiPick · Observatorio Fotográfico Global Descentralizado', 74, height - 102);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

export async function downloadAllIntroSlidesPng(onProgress = null) {
  for (let i = 0; i < INTRO_SLIDES.length; i++) {
    onProgress?.(i + 1, INTRO_SLIDES.length);
    const blob = await renderIntroSlidePngBlob(i);
    if (!blob) continue;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `joubipick-intro-0${i + 1}-${INTRO_SLIDES[i].id}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    await new Promise((r) => setTimeout(r, 260));
  }
}

export class IntroPresentationPlayer {
  constructor({ onClose, onShowToast } = {}) {
    this.onClose = onClose;
    this.onShowToast = onShowToast;
    this.root = null;
    this.index = 0;
    this.paused = false;
    this.durationMs = 4600;
    this.timer = null;
    this.touchStartX = null;
  }

  open(startIndex = 0) {
    this.close({ silent: true });
    this.index = Math.max(0, Math.min(INTRO_SLIDES.length - 1, startIndex));
    this.paused = false;

    const overlay = document.createElement('div');
    overlay.id = 'joubipick-intro-overlay';
    overlay.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:9999',
      'background:#0F1116', 'display:flex', 'align-items:center', 'justify-content:center',
      'padding:10px', 'backdrop-filter:blur(8px)'
    ].join(';');
    document.body.appendChild(overlay);
    this.root = overlay;
    this.renderSlide();
    this.scheduleNext();
  }

  close({ silent = false } = {}) {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.root) {
      this.root.remove();
      this.root = null;
    }
    markIntroPresentationSeen();
    if (!silent) this.onClose?.();
  }

  scheduleNext() {
    if (this.timer) clearTimeout(this.timer);
    if (this.paused || !this.root) return;
    if (this.index >= INTRO_SLIDES.length - 1) return;
    this.timer = setTimeout(() => {
      if (!this.root || this.paused) return;
      this.index++;
      this.renderSlide();
      this.scheduleNext();
    }, this.durationMs);
  }

  renderSlide() {
    if (!this.root) return;
    const slide = INTRO_SLIDES[this.index];
    this.root.innerHTML = `
      <div id="intro-stage" style="position:relative;width:100%;max-width:420px;height:min(92vh,760px);background:#16191F;border:1px solid rgba(255,255,255,0.12);border-radius:24px;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;padding:18px 18px 16px;box-shadow:0 24px 60px rgba(0,0,0,0.65);color:#F8FAFC;font-family:'Plus Jakarta Sans',system-ui,sans-serif;">
        <div style="position:absolute;top:-70px;right:-70px;width:240px;height:240px;border-radius:50%;background:${slide.accentSoft};filter:blur(42px);pointer-events:none;"></div>

        <div>
          <div style="display:flex;gap:5px;margin-bottom:14px;">
            ${INTRO_SLIDES.map((s, i) => `
              <div style="flex:1;height:4px;border-radius:4px;background:${i <= this.index ? slide.accent : 'rgba(255,255,255,0.16)'};transition:background 0.25s;"></div>
            `).join('')}
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">
            <div style="font-family:'Outfit',sans-serif;font-weight:700;font-size:1.15rem;letter-spacing:-0.02em;">
              <span style="color:#3B82F6;">J</span><span style="color:#EF4444;">o</span><span style="color:#F5B400;">u</span><span style="color:#3B82F6;">b</span><span style="color:#22C55E;">i</span><span style="color:#E8EAED;"> Pick</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <span style="font-size:0.70rem;color:#94A3B8;font-weight:600;">${slide.step}</span>
              <button type="button" id="intro-skip-btn" style="background:rgba(255,255,255,0.10);color:#E2E8F0;border:1px solid rgba(255,255,255,0.16);border-radius:999px;padding:4px 11px;font-size:0.72rem;font-weight:600;cursor:pointer;">Saltar ✕</button>
            </div>
          </div>

          <div style="display:inline-block;padding:4px 11px;border-radius:999px;background:${slide.accentSoft};border:1px solid ${slide.accent};color:#FFFFFF;font-size:0.66rem;font-weight:700;letter-spacing:0.06em;margin-bottom:12px;">
            ${slide.badge}
          </div>

          <h2 style="margin:0 0 10px;font-family:'Outfit',sans-serif;font-size:1.68rem;line-height:1.12;font-weight:800;color:#FFFFFF;white-space:pre-line;">
            ${slide.title}
          </h2>

          <p style="margin:0 0 16px;font-size:0.84rem;line-height:1.45;color:#CBD5E1;">
            ${slide.lead}
          </p>

          <div style="display:flex;flex-direction:column;gap:9px;">
            ${slide.highlights.map((h) => `
              <div style="display:flex;align-items:center;gap:11px;background:rgba(255,255,255,0.055);border:1px solid rgba(255,255,255,0.10);border-radius:14px;padding:10px 11px;">
                ${renderFlatSvgIcon(h.icon, h.color, 34)}
                <span style="font-size:0.79rem;line-height:1.32;font-weight:500;color:#F1F5F9;">${h.text}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;margin-top:14px;">
          ${slide.isFinal ? `
            <button type="button" id="intro-start-btn" style="width:100%;padding:12px 16px;border-radius:999px;border:none;background:linear-gradient(90deg,#0B57D0,#137333);color:#FFFFFF;font-weight:700;font-size:0.88rem;cursor:pointer;">
              Explorar JoubiPick →
            </button>
            <button type="button" id="intro-export-png-btn" style="width:100%;padding:9px 14px;border-radius:999px;border:1px solid rgba(255,255,255,0.18);background:rgba(255,255,255,0.06);color:#E2E8F0;font-weight:600;font-size:0.75rem;cursor:pointer;">
              ⬇ Descargar las 6 diapositivas PNG (9:16 · 1080×1920)
            </button>
          ` : `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <button type="button" id="intro-prev-btn" style="flex:1;padding:9px 12px;border-radius:999px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);color:#E2E8F0;font-size:0.76rem;font-weight:600;cursor:pointer;${this.index === 0 ? 'opacity:0.4;' : ''}">‹ Anterior</button>
              <button type="button" id="intro-pause-btn" style="padding:9px 14px;border-radius:999px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.08);color:#F8FAFC;font-size:0.76rem;font-weight:600;cursor:pointer;">${this.paused ? '▶ Seguir' : '⏸ Pausa'}</button>
              <button type="button" id="intro-next-btn" style="flex:1;padding:9px 12px;border-radius:999px;border:none;background:${slide.accent};color:#FFFFFF;font-size:0.76rem;font-weight:700;cursor:pointer;">Siguiente ›</button>
            </div>
          `}
        </div>
      </div>
    `;

    const stage = this.root.querySelector('#intro-stage');
    stage?.addEventListener('touchstart', (e) => {
      this.touchStartX = e.touches?.[0]?.clientX ?? null;
    }, { passive: true });
    stage?.addEventListener('touchend', (e) => {
      if (this.touchStartX === null) return;
      const dx = (e.changedTouches?.[0]?.clientX ?? this.touchStartX) - this.touchStartX;
      this.touchStartX = null;
      if (dx < -45 && this.index < INTRO_SLIDES.length - 1) {
        this.index++;
        this.renderSlide();
        this.scheduleNext();
      } else if (dx > 45 && this.index > 0) {
        this.index--;
        this.renderSlide();
        this.scheduleNext();
      }
    }, { passive: true });

    this.root.querySelector('#intro-skip-btn')?.addEventListener('click', () => this.close());
    this.root.querySelector('#intro-start-btn')?.addEventListener('click', () => this.close());
    this.root.querySelector('#intro-prev-btn')?.addEventListener('click', () => {
      if (this.index > 0) {
        this.index--;
        this.renderSlide();
        this.scheduleNext();
      }
    });
    this.root.querySelector('#intro-next-btn')?.addEventListener('click', () => {
      if (this.index < INTRO_SLIDES.length - 1) {
        this.index++;
        this.renderSlide();
        this.scheduleNext();
      }
    });
    this.root.querySelector('#intro-pause-btn')?.addEventListener('click', () => {
      this.paused = !this.paused;
      this.renderSlide();
      if (this.paused && this.timer) clearTimeout(this.timer);
      else this.scheduleNext();
    });
    this.root.querySelector('#intro-export-png-btn')?.addEventListener('click', async () => {
      this.paused = true;
      this.onShowToast?.('Generando 6 diapositivas PNG 1080×1920 (9:16)…');
      await downloadAllIntroSlidesPng();
      this.onShowToast?.('6 diapositivas PNG descargadas listas para tu editor de video');
    });
  }
}
