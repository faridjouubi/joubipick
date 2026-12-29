/**
 * Presentación animada de inicio JoubiPick (6 diapositivas · ~27 s · 9:16 vertical)
 * + Exportador nativo de diapositivas en PNG Full HD (1080×1920) para montaje de video externo.
 * Estética: códigos visuales Google / Material Design 3 de JoubiPick — fondo blanco puro (#FFFFFF),
 * tipografía Outfit + Plus Jakarta Sans, íconos circulares planos y colores sólidos (cero degradados).
 */

import { canDownloadIntroSlides } from '../domain/profileAccess.js';
import { FLAT_ICON_PATHS, renderInlineIcon, renderCircularIcon, CIP_ATTRIBUTION_LONG } from './icons.js';
import { t } from '../i18n/index.js';

const INTRO_SLIDE_I18N_MAP = Object.freeze({
  'slide-1-problema': 'intro.s1',
  'slide-2-que-es': 'intro.s2',
  'slide-3-soberania': 'intro.s3',
  'slide-4-ciencia': 'intro.s4',
  'slide-5-economia': 'intro.s5',
  'slide-6-cta': 'intro.s6'
});

function localizeIntroSlide(slide) {
  const prefix = slide?.id && INTRO_SLIDE_I18N_MAP[slide.id];
  if (!prefix) return slide;
  return {
    ...slide,
    badge: t(`${prefix}.badge`),
    title: t(`${prefix}.title`),
    lead: t(`${prefix}.lead`),
    highlights: (slide.highlights || []).map((h, i) => ({
      ...h,
      text: t(`${prefix}.h${i + 1}`)
    }))
  };
}

const INTRO_SEEN_KEY = 'joubipick_intro_seen_v1';

export const INTRO_SLIDES = Object.freeze([
  {
    id: 'slide-1-problema',
    step: '01 / 06',
    badge: 'RAZÓN DE EXISTIR',
    accent: '#D93025',
    badgeBg: '#FCE8E6',
    title: 'Tu mirada vale.\nHoy está aislada.',
    lead: 'Cada día se capturan miles de millones de fotos que quedan encerradas o son monetizadas por plataformas sin retribución justa.',
    highlights: [
      { icon: 'camera', color: '#D93025', text: 'Miles de millones de fotos cotidianas sin valor reconocido' },
      { icon: 'lock', color: '#EA8600', text: 'Plataformas centralizadas concentran datos y ganancias' },
      { icon: 'globe', color: '#0B57D0', text: 'La memoria visual del planeta merece libertad y ética' }
    ]
  },
  {
    id: 'slide-2-que-es',
    step: '02 / 06',
    badge: 'OBSERVATORIO GLOBAL',
    accent: '#0B57D0',
    badgeBg: '#E8F0FE',
    title: 'Un Observatorio Vivo\nsin dueño único.',
    lead: 'JoubiPick conecta miradas de todo el planeta en un Universo Fotográfico Infinito (UFI), descentralizado y abierto.',
    highlights: [
      { icon: 'globe', color: '#0B57D0', text: 'Mosaico omnidireccional vivo e interconectado' },
      { icon: 'ai', color: '#7C3AED', text: 'Visión IA distribuida: busca en cualquier idioma' },
      { icon: 'layers', color: '#137333', text: 'Valoración objetiva en 6 dimensiones (5 POND + OPOND)' }
    ]
  },
  {
    id: 'slide-3-soberania',
    step: '03 / 06',
    badge: 'SOBERANÍA Y PRIVACIDAD',
    accent: '#137333',
    badgeBg: '#E6F4EA',
    title: 'Tus originales HD\njamás salen de ti.',
    lead: 'Conservas la propiedad absoluta de tus archivos. Solo viaja tu ficha ligera con privacidad por diseño.',
    highlights: [
      { icon: 'shield', color: '#137333', text: 'Archivo original HD siempre en tu dispositivo o nube' },
      { icon: 'pin', color: '#007B83', text: 'Ubicación macro segura (geoExact: null · RGPD)' },
      { icon: 'check', color: '#0B57D0', text: 'Huella criptográfica IDU-SHA y filtro ético estricto' }
    ]
  },
  {
    id: 'slide-4-ciencia',
    step: '04 / 06',
    badge: 'CIENCIA Y CULTURA',
    accent: '#7C3AED',
    badgeBg: '#F3E8FF',
    title: 'Al servicio del\nconocimiento abierto.',
    lead: 'Un bien público digital para la ciencia ciudadana, la preservación cultural, la educación y el periodismo verificado.',
    highlights: [
      { icon: 'target', color: '#137333', text: 'Misiones científicas: clima, ecología y urbanismo' },
      { icon: 'book', color: '#7C3AED', text: 'Patrimonio, tradiciones e identidad en el Atlas' },
      { icon: 'spark', color: '#EA8600', text: 'IA responsable entrenada con respeto y trazabilidad' }
    ]
  },
  {
    id: 'slide-5-economia',
    step: '05 / 06',
    badge: 'ECONOMÍA DIGITAL JUSTA',
    accent: '#EA8600',
    badgeBg: '#FEF7E0',
    title: 'Valor real para\ncada fotógrafo.',
    lead: 'Aficionados y profesionales reciben compensación directa y transparente sin intermediarios abusivos.',
    highlights: [
      { icon: 'market', color: '#EA8600', text: 'Paridad clara: 1 JPK = 1 USDT = 1 USDC' },
      { icon: 'layers', color: '#0B57D0', text: 'Licencias recreativas, comerciales compartidas y exclusivas' },
      { icon: 'globe', color: '#007B83', text: 'Liquidación global rápida en redes de bajo costo' }
    ]
  },
  {
    id: 'slide-6-cta',
    step: '06 / 06',
    badge: 'BIENVENIDO AL UFI',
    accent: '#0B57D0',
    badgeBg: '#E8F0FE',
    title: 'Donde cada mirada\ncuenta en libertad.',
    lead: 'Explora el mosaico infinito, comparte tu galería soberana y construyamos juntos la memoria viva de la humanidad.',
    highlights: [
      { icon: 'camera', color: '#137333', text: 'Comienza gratis como PI sin fricción' },
      { icon: 'globe', color: '#0B57D0', text: 'Descubre fotos del mundo en tiempo real' },
      { icon: 'shield', color: '#7C3AED', text: 'Privacidad intacta · Propiedad siempre tuya' }
    ],
    isFinal: true
  }
]);

export const ECONOMY_SLIDES = Object.freeze([
  {
    id: 'eco-1-como-se-valora',
    step: '01 / 07',
    badge: 'NÚCLEO ECONÓMICO',
    accent: '#0B57D0',
    badgeBg: '#E8F0FE',
    title: '¿Cómo se calcula\nel valor de tu foto?',
    lead: 'En JoubiPick el precio no lo inventa un algoritmo opaco. Nace de una cadena clara y verificable: calidad 6D, escasez real y mercado.',
    highlights: [
      { icon: 'layers', color: '#0B57D0', text: 'Paso 1 · Se miden 5 dimensiones positivas (POND) y el filtro ético (OPOND)' },
      { icon: 'spark', color: '#137333', text: 'Paso 2 · Se obtiene el puntaje compuesto Ω (UVF) entre 0.00 y 1.00' },
      { icon: 'market', color: '#EA8600', text: 'Paso 3 · La singularidad en el universo UFI ajusta el valor final en JPK / USDT' }
    ]
  },
  {
    id: 'eco-2-cinco-dimensiones',
    step: '02 / 07',
    badge: 'FÓRMULA 6D (POND)',
    accent: '#137333',
    badgeBg: '#E6F4EA',
    title: 'Cinco miradas,\nun puntaje justo.',
    lead: 'Cada fotografía suma aportes de 5 dimensiones complementarias: ninguna sola domina el 100%, premiando obras completas.',
    highlights: [
      { icon: 'aperture', color: '#137333', text: 'Técnica (25%) y Artística (25%): nitidez, luz, encuadre y armonía visual' },
      { icon: 'landmark', color: '#007B83', text: 'Cultural (20%) y Social (15%): contexto territorial, historia y descriptores' },
      { icon: 'market', color: '#EA8600', text: 'Comercial (15%): utilidad real de mercado, resolución y limpieza óptica' }
    ]
  },
  {
    id: 'eco-3-calidad-y-candados',
    step: '03 / 07',
    badge: 'CALIDAD Y CONTROL',
    accent: '#7C3AED',
    badgeBg: '#F3E8FF',
    title: 'Calidad verificable,\ncero trampas.',
    lead: 'El doble candado clasifica la aptitud real (HD+, HD, STD, REG) y protege al comprador contra imágenes borrosas o indebidas.',
    highlights: [
      { icon: 'check', color: '#7C3AED', text: 'HD+ (≥12 MP) · HD (≥4 MP) · STD (≥1 MP) · REG (referencia/documental)' },
      { icon: 'aperture', color: '#EA8600', text: 'Tope anti-engaño: si Técnica < 0.35, Ω se frena en 0.50 (crecimiento = 0)' },
      { icon: 'shield', color: '#D93025', text: 'Filtro OPOND: penaliza al doble (−2.0×) y bloquea contenido irregular' }
    ]
  },
  {
    id: 'eco-4-puerta-excelencia',
    step: '04 / 07',
    badge: 'VALOR BASE Y PUERTA',
    accent: '#EA8600',
    badgeBg: '#FEF7E0',
    title: 'La puerta de\nexcelencia: Ω = 0.50.',
    lead: 'El valor base crece en curva (JPK_base = 25 · Ω^1.5). Superar Ω = 0.50 abre la puerta para multiplicar valor por escasez.',
    highlights: [
      { icon: 'sliders', color: '#0B57D0', text: 'Con Ω = 0.50 la base es ~8.84 JPK; con Ω = 0.85 sube a ~19.59 JPK' },
      { icon: 'target', color: '#137333', text: 'Debajo de Ω = 0.50 la puerta queda cerrada: una foto floja nunca se infla' },
      { icon: 'spark', color: '#EA8600', text: 'Arriba de Ω = 0.50 cada punto extra potencia el multiplicador de singularidad' }
    ]
  },
  {
    id: 'eco-5-singularidad-dilucion',
    step: '05 / 07',
    badge: 'SINGULARIDAD VS DILUCIÓN',
    accent: '#007B83',
    badgeBg: '#E4F7FB',
    title: 'Lo escaso crece.\nLo común se diluye.',
    lead: 'Comparamos el tamaño del universo (N) contra cuántas fotos similares existen (Kc): E = N / ((Kc + 3) · 1000).',
    highlights: [
      { icon: 'spark', color: '#7C3AED', text: 'Si E > 1 y Ω > 0.50: tu foto es escasa y puede multiplicar hasta ×25 su base' },
      { icon: 'layers', color: '#EA8600', text: 'Si E ≤ 1 (muchas fotos iguales): crecimiento = 0 y baja hasta piso ×0.25' },
      { icon: 'globe', color: '#007B83', text: 'Más usuarios activos (U) amplifican la demanda real hasta ×1.35' }
    ]
  },
  {
    id: 'eco-6-licencias-paridad',
    step: '06 / 07',
    badge: 'LICENCIAS Y PARIDAD',
    accent: '#0B57D0',
    badgeBg: '#E8F0FE',
    title: '1 JPK = 1 USDT.\nTres usos claros.',
    lead: 'El Valor Fotográfico (VF) corresponde a la licencia exclusiva total. Las demás son fracciones transparentes del mismo valor.',
    highlights: [
      { icon: 'market', color: '#137333', text: 'Recreativa (0.5% del VF): disfrute personal, colección y uso no comercial' },
      { icon: 'book', color: '#0B57D0', text: 'Comercial Compartida (9% del VF): medios, web, campañas y uso editorial' },
      { icon: 'shield', color: '#7C3AED', text: 'Comercial Exclusiva (100%): derechos únicos · comisión decreciente por tramos' }
    ]
  },
  {
    id: 'eco-7-conclusiones-usuario',
    step: '07 / 07',
    badge: 'GUÍA PRÁCTICA',
    accent: '#137333',
    badgeBg: '#E6F4EA',
    title: 'Conclusiones para\nel usuario común.',
    lead: 'No necesitas equipos costosos para destacar, pero sí cuidar la autenticidad, la nitidez y la originalidad de tu mirada.',
    highlights: [
      { icon: 'camera', color: '#137333', text: 'Sube el archivo original (evita reenvíos de WhatsApp) para lograr HD / HD+' },
      { icon: 'pin', color: '#0B57D0', text: 'Captura momentos únicos con ubicación propia: menos similares (Kc) = más valor' },
      { icon: 'sliders', color: '#EA8600', text: 'Prueba el Ecualizador de Valor UF para simular cada factor en tiempo real' }
    ],
    isFinal: true
  }
]);

export const PONDER_SLIDES = Object.freeze([
  {
    id: 'pond-1-seis-miradas',
    step: '01 / 07',
    badge: 'PONDERACIONES 6D',
    accent: '#0B57D0',
    badgeBg: '#E8F0FE',
    title: 'Más allá de un "me gusta".\nSeis miradas justas.',
    lead: 'En JoubiPick una fotografía no vale por seguidores, sino por un análisis objetivo en 5 dimensiones de valor y 1 escudo ético.',
    highlights: [
      { icon: 'layers', color: '#0B57D0', text: 'Igualdad real: la foto de un principiante compite de tú a tú con la de un profesional' },
      { icon: 'spark', color: '#137333', text: '5 POND suman: cada dimensión mide una cualidad distinta para que ninguna domine todo' },
      { icon: 'shield', color: '#D93025', text: '1 OPOND protege: el control ético resguarda calidad, privacidad y confianza en el UFI' }
    ]
  },
  {
    id: 'pond-2-tecnica-artistica',
    step: '02 / 07',
    badge: 'TÉCNICA Y ARTÍSTICA',
    accent: '#137333',
    badgeBg: '#E6F4EA',
    title: 'Cómo está capturada\ny qué transmite.',
    lead: 'Juntas representan el 50% del puntaje (25% + 25%), equilibrando precisión óptica con sensibilidad visual.',
    highlights: [
      { icon: 'aperture', color: '#137333', text: 'Técnica (25%): mide nitidez real, luz (rango dinámico), resolución MP y limpieza' },
      { icon: 'check', color: '#7C3AED', text: 'Calidad verificable: respalda HD+, HD, STD y REG y frena imágenes borrosas (< 0.35)' },
      { icon: 'spark', color: '#7C3AED', text: 'Artística (25%): evalúa foco en el sujeto, contraste centro-fondo y armonía tonal' }
    ]
  },
  {
    id: 'pond-3-social-cultural',
    step: '03 / 07',
    badge: 'SOCIAL Y CULTURAL',
    accent: '#007B83',
    badgeBg: '#E4F7FB',
    title: 'Lo que ocurre y\nel lugar que preserva.',
    lead: 'Aportan el 35% del puntaje (15% + 20%), conectando cada imagen con la vida cotidiana, la memoria y el territorio.',
    highlights: [
      { icon: 'users', color: '#0B57D0', text: 'Social (15%): valora la riqueza de elementos reales observables (personas, acciones, eventos)' },
      { icon: 'landmark', color: '#007B83', text: 'Cultural (20%): reconoce patrimonio, paisaje, arquitectura e identidad regional en el Atlas' },
      { icon: 'shield', color: '#137333', text: 'Privacidad intacta: ubica a nivel macro (ciudad/región/país) manteniendo geoExact: null' }
    ]
  },
  {
    id: 'pond-4-comercial-opond',
    step: '04 / 07',
    badge: 'COMERCIAL Y OPOND',
    accent: '#EA8600',
    badgeBg: '#FEF7E0',
    title: 'Utilidad real de mercado\ny tolerancia cero.',
    lead: 'Completan el modelo con el potencial comercial (15%) y la barrera ética (OPOND) que garantiza un universo sano.',
    highlights: [
      { icon: 'market', color: '#EA8600', text: 'Comercial (15%): mide utilidad en medios, catálogos o campañas (resolución + limpieza)' },
      { icon: 'shield', color: '#D93025', text: 'OPOND (−2.0×): no suma; resta el doble ante contenido irregular, fraude o falta de derechos' },
      { icon: 'check', color: '#0B57D0', text: 'Protección al comprador: licencias limpias, originales trazables (IDU-SHA) y cero engaños' }
    ]
  },
  {
    id: 'pond-5-como-se-calculan',
    step: '05 / 07',
    badge: 'CÓMO SE CALCULAN',
    accent: '#7C3AED',
    badgeBg: '#F3E8FF',
    title: 'De tu foto a la ficha 6D\nen pocos segundos.',
    lead: 'Todo ocurre de forma automática y auditable sin que tu archivo original HD salga jamás de tu dispositivo.',
    highlights: [
      { icon: 'sliders', color: '#0B57D0', text: 'Paso 1 · Lectura óptica local: mide píxeles reales, nitidez, luz, contraste y huella única' },
      { icon: 'ai', color: '#7C3AED', text: 'Paso 2 · Visión IA atómica: identifica objetos, acciones y contexto en cualquier idioma' },
      { icon: 'chart', color: '#137333', text: 'Paso 3 · Puntaje compuesto Ω: suma los 5 pesos (15+25+25+15+20%) menos 2 × OPOND' }
    ]
  },
  {
    id: 'pond-6-control-mosaico',
    step: '06 / 07',
    badge: 'TU CONTROL EN EL MOSAICO',
    accent: '#0B57D0',
    badgeBg: '#E8F0FE',
    title: 'Combina las 5 POND\npara explorar a tu manera.',
    lead: 'Las 5 dimensiones ordenan el mosaico por defecto, pero puedes desactivar las que quieras para descubrir otras miradas.',
    highlights: [
      { icon: 'layers', color: '#0B57D0', text: 'Todas activas (5/5): al buscar en entrada ves el equilibrio general del universo fotográfico' },
      { icon: 'target', color: '#7C3AED', text: 'Mezcla en vivo: apaga dimensiones para subir al centro solo las mejores en Técnica o Arte' },
      { icon: 'shield', color: '#137333', text: 'Valores intactos: tus filtros solo reordenan el mosaico visualmente; nunca alteran los IDU' }
    ]
  },
  {
    id: 'pond-7-importancia-ufi',
    step: '07 / 07',
    badge: 'IMPORTANCIA EN EL UFI',
    accent: '#137333',
    badgeBg: '#E6F4EA',
    title: 'El corazón que ordena\ny da sentido al UFI.',
    lead: 'Sin ponderaciones dimensionales, millones de fotos serían ruido; con ellas, son conocimiento y valor compartido.',
    highlights: [
      { icon: 'globe', color: '#0B57D0', text: 'Para quien busca: encuentra en segundos la foto exacta por calidad, tema o cultura' },
      { icon: 'camera', color: '#137333', text: 'Para quien fotografía: reconocimiento justo y transparente por el mérito real de su mirada' },
      { icon: 'book', color: '#7C3AED', text: 'Para ciencia y sociedad: organiza la memoria visual del planeta para educación y patrimonio' }
    ],
    isFinal: true
  }
]);

const ICON_PATHS = FLAT_ICON_PATHS;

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

function renderCircularFlatIcon(iconName, bgColor, size = 38) {
  return renderCircularIcon(iconName, bgColor, size);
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

function loadSvgIconImage(iconName) {
  const path = ICON_PATHS[iconName] || ICON_PATHS.globe;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

/**
 * Renderiza una diapositiva en PNG 9:16 Full HD (1080×1920) con estética blanca sólida
 * Google / Material Design 3, íconos circulares planos y cero degradados.
 */
function getDeckSlides(deck = 'intro') {
  if (deck === 'economy') return ECONOMY_SLIDES;
  if (deck === 'ponder') return PONDER_SLIDES;
  return INTRO_SLIDES;
}

export async function renderIntroSlidePngBlob(slideIndex = 0, { width = 1080, height = 1920, deck = 'intro' } = {}) {
  const slides = getDeckSlides(deck);
  const slide = localizeIntroSlide(slides[slideIndex] || slides[0]);
  const total = slides.length;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Fondo blanco puro sólido (#FFFFFF) — cero degradados
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  // Barra superior de progreso (segmentos sólidos)
  const barGap = 16;
  const barW = (width - 140 - barGap * (total - 1)) / total;
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i <= slideIndex ? slide.accent : '#E8EAED';
    ctx.beginPath();
    ctx.roundRect(70 + i * (barW + barGap), 76, barW, 12, 6);
    ctx.fill();
  }

  // Logo multicolor sólido JoubiPick
  const logoParts = [
    { ch: 'J', c: '#0B57D0' }, { ch: 'o', c: '#D93025' }, { ch: 'u', c: '#F5B400' },
    { ch: 'b', c: '#0B57D0' }, { ch: 'i', c: '#137333' }, { ch: 'Pick', c: '#444746' }
  ];
  ctx.font = '700 56px "Outfit", "Plus Jakarta Sans", sans-serif';
  let lx = 74;
  for (const p of logoParts) {
    ctx.fillStyle = p.c;
    ctx.fillText(p.ch, lx, 194);
    lx += ctx.measureText(p.ch).width;
  }

  // Paso (01 / 06)
  ctx.font = '600 32px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#5F6368';
  ctx.textAlign = 'right';
  ctx.fillText(slide.step, width - 74, 190);
  ctx.textAlign = 'left';

  // Línea divisoria sutil estilo Material 3
  ctx.fillStyle = '#E8EAED';
  ctx.fillRect(0, 240, width, 2);

  // Píldora de categoría en color sólido suave
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  const badgeW = ctx.measureText(slide.badge).width + 58;
  ctx.fillStyle = slide.badgeBg;
  ctx.beginPath();
  ctx.roundRect(74, 310, badgeW, 60, 30);
  ctx.fill();
  ctx.fillStyle = slide.accent;
  ctx.fillText(slide.badge, 103, 350);

  // Título principal en carbón oscuro (#1F1F1F)
  ctx.font = '800 84px "Outfit", "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#1F1F1F';
  const titleLines = wrapCanvasLines(ctx, slide.title, width - 148);
  let y = 480;
  for (const line of titleLines) {
    ctx.fillText(line, 74, y);
    y += 98;
  }

  // Texto descriptivo en gris Google (#5F6368)
  y += 26;
  ctx.font = '400 38px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#5F6368';
  const leadLines = wrapCanvasLines(ctx, slide.lead, width - 148);
  for (const line of leadLines) {
    ctx.fillText(line, 74, y);
    y += 56;
  }

  // 3 tarjetas Material Design 3 con íconos circulares planos sólidos
  const iconImgs = await Promise.all(slide.highlights.map((h) => loadSvgIconImage(h.icon)));
  y = Math.max(y + 72, 920);
  for (let idx = 0; idx < slide.highlights.length; idx++) {
    const h = slide.highlights[idx];
    ctx.fillStyle = '#F8F9FA';
    ctx.strokeStyle = '#DADCE0';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(74, y, width - 148, 178, 30);
    ctx.fill();
    ctx.stroke();

    // Ícono circular sólido
    const cx = 158;
    const cy = y + 89;
    ctx.fillStyle = h.color;
    ctx.beginPath();
    ctx.arc(cx, cy, 48, 0, Math.PI * 2);
    ctx.fill();

    if (iconImgs[idx]) {
      ctx.drawImage(iconImgs[idx], cx - 26, cy - 26, 52, 52);
    }

    ctx.font = '600 35px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#1F1F1F';
    const hLines = wrapCanvasLines(ctx, h.text, width - 332);
    let hy = y + (hLines.length === 1 ? 100 : 76);
    for (const hl of hLines.slice(0, 2)) {
      ctx.fillText(hl, 236, hy);
      hy += 46;
    }
    y += 208;
  }

  // Pie institucional limpio
  ctx.fillStyle = '#E8EAED';
  ctx.fillRect(74, height - 160, width - 148, 2);
  ctx.font = '600 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#5F6368';
  ctx.fillText(t('intro.footerLabel'), 74, height - 114);
  ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#70757A';
  ctx.fillText(CIP_ATTRIBUTION_LONG, 74, height - 72);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

export async function downloadAllIntroSlidesPng(onProgress = null, deck = 'intro') {
  const slides = getDeckSlides(deck);
  const prefix = deck === 'economy' ? 'joubipick-economia' : (deck === 'ponder' ? 'joubipick-ponderaciones' : 'joubipick-intro');
  for (let i = 0; i < slides.length; i++) {
    onProgress?.(i + 1, slides.length);
    const blob = await renderIntroSlidePngBlob(i, { deck });
    if (!blob) continue;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${prefix}-0${i + 1}-${slides[i].id}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    await new Promise((r) => setTimeout(r, 260));
  }
}

export async function downloadAllEconomySlidesPng(onProgress = null) {
  return downloadAllIntroSlidesPng(onProgress, 'economy');
}

export async function downloadAllPonderSlidesPng(onProgress = null) {
  return downloadAllIntroSlidesPng(onProgress, 'ponder');
}

export class IntroPresentationPlayer {
  constructor({ onClose, onShowToast, onShareDeck, onOpenEqualizer } = {}) {
    this.onClose = onClose;
    this.onShowToast = onShowToast;
    this.onShareDeck = onShareDeck;
    this.onOpenEqualizer = onOpenEqualizer;
    this.root = null;
    this.deck = 'intro';
    this.index = 0;
    this.paused = false;
    this.durationMs = 4600;
    this.timer = null;
    this.touchStartX = null;
  }

  getSlides() {
    return getDeckSlides(this.deck);
  }

  open(startIndex = 0, deck = 'intro') {
    this.close({ silent: true });
    this.deck = deck === 'economy' ? 'economy' : (deck === 'ponder' ? 'ponder' : 'intro');
    const slides = this.getSlides();
    this.index = Math.max(0, Math.min(slides.length - 1, startIndex));
    this.paused = this.deck !== 'intro';

    const overlay = document.createElement('div');
    overlay.id = 'joubipick-intro-overlay';
    overlay.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:9999',
      'background:#FFFFFF', 'display:flex', 'align-items:center', 'justify-content:center',
      'padding:10px'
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
    if (this.deck === 'intro') markIntroPresentationSeen();
    if (!silent) this.onClose?.();
  }

  scheduleNext() {
    if (this.timer) clearTimeout(this.timer);
    if (this.paused || !this.root) return;
    if (this.index >= this.getSlides().length - 1) return;
    this.timer = setTimeout(() => {
      if (!this.root || this.paused) return;
      this.index++;
      this.renderSlide();
      this.scheduleNext();
    }, this.durationMs);
  }

  renderSlide() {
    if (!this.root) return;
    const slides = this.getSlides();
    const slide = localizeIntroSlide(slides[this.index]);
    const canAdminTools = canDownloadIntroSlides();
    const chapters = [
      { id: 'intro', label: t('intro.ch1') },
      { id: 'ponder', label: t('intro.ch2') },
      { id: 'economy', label: t('intro.ch3') }
    ];
    this.root.innerHTML = `
      <div id="intro-stage" style="position:relative;width:100%;max-width:420px;height:min(94vh,780px);background:#FFFFFF;border:1px solid #DADCE0;border-radius:24px;overflow:hidden;display:flex;flex-direction:column;justify-content:space-between;padding:16px 18px 14px;box-shadow:0 10px 30px rgba(60,64,67,0.12);color:#1F1F1F;font-family:'Plus Jakarta Sans',system-ui,sans-serif;">
        <div>
          <div style="display:flex;gap:5px;margin-bottom:10px;">
            ${slides.map((s, i) => `
              <div style="flex:1;height:5px;border-radius:999px;background:${i <= this.index ? slide.accent : '#E8EAED'};transition:background 0.25s;"></div>
            `).join('')}
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:10px;margin-bottom:10px;border-bottom:1px solid #E8EAED;">
            <div style="font-family:'Outfit',sans-serif;font-weight:700;font-size:1.18rem;letter-spacing:-0.02em;">
              <span style="color:#0B57D0;">J</span><span style="color:#D93025;">o</span><span style="color:#F5B400;">u</span><span style="color:#0B57D0;">b</span><span style="color:#137333;">i</span><span style="color:#444746;">Pick</span>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <span style="font-size:0.72rem;color:#5F6368;font-weight:600;">${slide.step}</span>
              ${this.onShareDeck ? `<button type="button" id="intro-share-btn" style="background:#E8F0FE;color:#0B57D0;border:none;border-radius:999px;padding:5px 10px;font-size:0.70rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;">${renderInlineIcon('share', { size: 12 })}<span>${t('intro.share')}</span></button>` : ''}
              <button type="button" id="intro-skip-btn" style="background:#FFFFFF;color:#1F1F1F;border:1px solid #DADCE0;border-radius:999px;padding:5px 10px;font-size:0.72rem;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:4px;"><span>${t('intro.close')}</span>${renderInlineIcon('close', { size: 12 })}</button>
            </div>
          </div>

          <div style="display:flex;gap:6px;margin-bottom:12px;">
            ${chapters.map((ch) => {
              const active = ch.id === this.deck;
              return `<button type="button" data-intro-chapter="${ch.id}" style="flex:1;padding:5px 6px;border-radius:999px;font-size:0.68rem;font-weight:700;cursor:pointer;${active ? `background:${slide.accent};color:#FFFFFF;border:1px solid ${slide.accent};` : 'background:#F8F9FA;color:#5F6368;border:1px solid #DADCE0;'}">${ch.label}</button>`;
            }).join('')}
          </div>

          <div style="display:inline-block;padding:5px 13px;border-radius:999px;background:${slide.badgeBg};color:${slide.accent};font-size:0.67rem;font-weight:700;letter-spacing:0.05em;margin-bottom:10px;">
            ${slide.badge}
          </div>

          <h2 style="margin:0 0 8px;font-family:'Outfit',sans-serif;font-size:1.54rem;line-height:1.12;font-weight:800;color:#1F1F1F;white-space:pre-line;">
            ${slide.title}
          </h2>

          <p style="margin:0 0 13px;font-size:0.81rem;line-height:1.44;color:#5F6368;">
            ${slide.lead}
          </p>

          <div style="display:flex;flex-direction:column;gap:9px;">
            ${slide.highlights.map((h) => `
              <div style="display:flex;align-items:center;gap:11px;background:#F8F9FA;border:1px solid #DADCE0;border-radius:16px;padding:10px 11px;">
                ${renderCircularFlatIcon(h.icon, h.color, 36)}
                <span style="font-size:0.78rem;line-height:1.32;font-weight:600;color:#1F1F1F;">${h.text}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:7px;margin-top:12px;">
          ${slide.isFinal ? `
            ${this.deck === 'intro' ? `
              <button type="button" id="intro-start-btn" style="width:100%;padding:11px 16px;border-radius:999px;border:none;background:#0B57D0;color:#FFFFFF;font-weight:700;font-size:0.86rem;cursor:pointer;">
                ${t('intro.exploreCta')}
              </button>
              <button type="button" id="intro-next-chapter-btn" data-next-chapter="ponder" style="width:100%;padding:10px 14px;border-radius:999px;border:1px solid #0B57D0;background:#E8F0FE;color:#0B57D0;font-weight:700;font-size:0.80rem;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;">
                ${renderInlineIcon('layers', { size: 14 })}<span>${t('intro.nextPonderCta')}</span>
              </button>
            ` : this.deck === 'ponder' ? `
              <button type="button" id="intro-next-chapter-btn" data-next-chapter="economy" style="width:100%;padding:11px 16px;border-radius:999px;border:none;background:#0B57D0;color:#FFFFFF;font-weight:700;font-size:0.84rem;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;">
                ${renderInlineIcon('market', { size: 14 })}<span>${t('intro.nextEconomyCta')}</span>
              </button>
              <button type="button" id="intro-start-btn" style="width:100%;padding:9px 14px;border-radius:999px;border:1px solid #DADCE0;background:#FFFFFF;color:#1F1F1F;font-weight:600;font-size:0.78rem;cursor:pointer;">
                ${t('intro.exploreCta')}
              </button>
            ` : `
              ${this.onOpenEqualizer ? `
                <button type="button" id="intro-open-eq-btn" style="width:100%;padding:11px 16px;border-radius:999px;border:none;background:#137333;color:#FFFFFF;font-weight:700;font-size:0.85rem;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;">
                  ${renderInlineIcon('sliders', { size: 14 })}<span>${t('intro.openEqualizerCta')}</span>
                </button>
              ` : ''}
              <button type="button" id="intro-start-btn" style="width:100%;padding:9px 14px;border-radius:999px;border:1px solid #DADCE0;background:#FFFFFF;color:#1F1F1F;font-weight:600;font-size:0.78rem;cursor:pointer;">
                ${t('intro.exploreCta')}
              </button>
            `}
            <div style="display:flex;gap:8px;">
              <button type="button" id="intro-prev-btn" style="flex:1;padding:8px 12px;border-radius:999px;border:1px solid #DADCE0;background:#FFFFFF;color:#1F1F1F;font-size:0.74rem;font-weight:600;cursor:pointer;">${t('intro.prev')}</button>
              ${this.onShareDeck ? `<button type="button" id="intro-share-bottom-btn" style="flex:1;padding:8px 12px;border-radius:999px;border:none;background:#E8F0FE;color:#0B57D0;font-size:0.74rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;">${renderInlineIcon('share', { size: 12 })}<span>${t('intro.share')}</span></button>` : ''}
            </div>
            ${canAdminTools ? `
              <button type="button" id="intro-export-png-btn" style="width:100%;padding:8px 14px;border-radius:999px;border:1px solid #DADCE0;background:#F8F9FA;color:#1F1F1F;font-weight:600;font-size:0.72rem;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;">
                ${renderInlineIcon('download', { size: 12 })}<span>${t('intro.downloadPng', { count: slides.length })}</span>
              </button>
            ` : ''}
          ` : `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <button type="button" id="intro-prev-btn" style="flex:1;padding:10px 12px;border-radius:999px;border:1px solid #DADCE0;background:#FFFFFF;color:#1F1F1F;font-size:0.78rem;font-weight:600;cursor:pointer;${this.index === 0 ? 'opacity:0.4;' : ''}">${t('intro.prev')}</button>
              <button type="button" id="intro-pause-btn" style="padding:10px 14px;border-radius:999px;border:none;background:#F1F3F4;color:#1F1F1F;font-size:0.78rem;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;gap:5px;">${renderInlineIcon(this.paused ? 'play' : 'pause', { size: 12 })}<span>${this.paused ? t('intro.auto') : t('intro.pause')}</span></button>
              <button type="button" id="intro-next-btn" style="flex:1;padding:10px 12px;border-radius:999px;border:none;background:${slide.accent};color:#FFFFFF;font-size:0.78rem;font-weight:700;cursor:pointer;">${t('intro.next')}</button>
            </div>
          `}
          <div style="font-size:0.64rem;color:#70757A;text-align:center;margin-top:4px;letter-spacing:0.01em;">
            ${CIP_ATTRIBUTION_LONG}
          </div>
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
      if (dx < -45 && this.index < slides.length - 1) {
        this.index++;
        this.renderSlide();
        this.scheduleNext();
      } else if (dx > 45 && this.index > 0) {
        this.index--;
        this.renderSlide();
        this.scheduleNext();
      }
    }, { passive: true });

    this.root.querySelectorAll('[data-intro-chapter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetDeck = btn.dataset.introChapter;
        if (!targetDeck || targetDeck === this.deck) return;
        this.deck = targetDeck;
        this.index = 0;
        this.paused = targetDeck !== 'intro';
        this.renderSlide();
        this.scheduleNext();
      });
    });

    this.root.querySelector('#intro-next-chapter-btn')?.addEventListener('click', (e) => {
      const nextDeck = e.currentTarget?.dataset?.nextChapter;
      if (!nextDeck) return;
      this.deck = nextDeck;
      this.index = 0;
      this.paused = true;
      this.renderSlide();
    });

    this.root.querySelector('#intro-skip-btn')?.addEventListener('click', () => this.close());
    this.root.querySelector('#intro-start-btn')?.addEventListener('click', () => this.close());
    this.root.querySelector('#intro-open-eq-btn')?.addEventListener('click', () => {
      this.close({ silent: true });
      this.onOpenEqualizer?.();
    });
    this.root.querySelector('#intro-share-btn')?.addEventListener('click', () => this.onShareDeck?.(this.deck));
    this.root.querySelector('#intro-share-bottom-btn')?.addEventListener('click', () => this.onShareDeck?.(this.deck));
    this.root.querySelector('#intro-prev-btn')?.addEventListener('click', () => {
      if (this.index > 0) {
        this.index--;
        this.renderSlide();
        this.scheduleNext();
      }
    });
    this.root.querySelector('#intro-next-btn')?.addEventListener('click', () => {
      if (this.index < slides.length - 1) {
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
      this.onShowToast?.(t('intro.generatingPngToast', { count: slides.length }));
      await downloadAllIntroSlidesPng(null, this.deck);
      this.onShowToast?.(t('intro.downloadedPngToast', { count: slides.length }));
    });
  }
}
