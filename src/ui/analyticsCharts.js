/**
 * Gráficos SVG planos Material Design 3 para el Centro de Analítica JoubiPick.
 * Cero librerías externas, cero degradados CSS, cero emojis.
 */
import { t } from '../i18n/index.js';

function esc(val) {
  return String(val ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function renderSegmentedBarSvg(segments = [], { height = 14, ariaLabel = '' } = {}) {
  const safeSegs = (Array.isArray(segments) ? segments : []).filter((s) => Number(s.value) > 0);
  const total = safeSegs.reduce((acc, s) => acc + Number(s.value || 0), 0);
  if (total <= 0) {
    return `<svg viewBox="0 0 320 ${height}" width="100%" height="${height}" role="img" aria-label="${esc(ariaLabel)}"><rect x="0" y="0" width="320" height="${height}" rx="${Math.round(height / 2)}" fill="#E2E8F0"/></svg>`;
  }
  let x = 0;
  const rects = safeSegs.map((s) => {
    const w = (Number(s.value) / total) * 320;
    const out = `<rect x="${x.toFixed(2)}" y="0" width="${Math.max(1, w).toFixed(2)}" height="${height}" fill="${esc(s.color || '#0B57D0')}"/>`;
    x += w;
    return out;
  }).join('');
  const clipId = `jpSeg${Math.random().toString(36).slice(2, 8)}`;
  return `<svg viewBox="0 0 320 ${height}" width="100%" height="${height}" role="img" aria-label="${esc(ariaLabel)}"><defs><clipPath id="${clipId}"><rect x="0" y="0" width="320" height="${height}" rx="${Math.round(height / 2)}"/></clipPath></defs><g clip-path="url(#${clipId})">${rects}</g></svg>`;
}

export function renderHorizontalBarsSvg(rows = [], { barColor = '#0B57D0', maxValue = null, ariaLabel = '' } = {}) {
  const list = (Array.isArray(rows) ? rows : []).slice(0, 10);
  if (list.length === 0) return '';
  const max = maxValue !== null && Number(maxValue) > 0
    ? Number(maxValue)
    : Math.max(1, ...list.map((r) => Number(r.value) || 0));
  const rowH = 22;
  const totalH = list.length * rowH;
  const body = list.map((r, i) => {
    const y = i * rowH;
    const val = Math.max(0, Number(r.value) || 0);
    const barW = Math.max(val > 0 ? 4 : 0, (val / max) * 165);
    const color = r.color || barColor;
    return `
      <text x="0" y="${y + 14}" font-size="10.5" fill="#1E293B" font-family="system-ui,sans-serif">${esc(String(r.label || '').slice(0, 18))}</text>
      <rect x="112" y="${y + 5}" width="165" height="10" rx="5" fill="#E2E8F0"/>
      <rect x="112" y="${y + 5}" width="${barW.toFixed(1)}" height="10" rx="5" fill="${esc(color)}"/>
      <text x="318" y="${y + 14}" font-size="10" text-anchor="end" fill="#475569" font-family="system-ui,sans-serif" font-weight="600">${esc(r.valueLabel ?? String(val))}</text>
    `;
  }).join('');
  return `<svg viewBox="0 0 320 ${totalH}" width="100%" height="${totalH}" role="img" aria-label="${esc(ariaLabel)}">${body}</svg>`;
}

export function renderSparklineSvg(points = [], { strokeColor = '#0B57D0', height = 44, ariaLabel = '' } = {}) {
  const nums = (Array.isArray(points) ? points : []).map((p) => Number(p) || 0);
  if (nums.length < 2) {
    return `<svg viewBox="0 0 260 ${height}" width="100%" height="${height}" role="img" aria-label="${esc(ariaLabel)}"><line x1="6" y1="${height / 2}" x2="254" y2="${height / 2}" stroke="#CBD5E1" stroke-width="2" stroke-dasharray="4 4"/></svg>`;
  }
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const span = Math.max(1, max - min);
  const padX = 6;
  const padY = 6;
  const innerW = 260 - padX * 2;
  const innerH = height - padY * 2;
  const coords = nums.map((v, idx) => {
    const x = padX + (idx / (nums.length - 1)) * innerW;
    const y = padY + innerH - ((v - min) / span) * innerH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const lastCoord = coords[coords.length - 1].split(',');
  return `<svg viewBox="0 0 260 ${height}" width="100%" height="${height}" role="img" aria-label="${esc(ariaLabel)}"><polyline fill="none" stroke="${esc(strokeColor)}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="${coords.join(' ')}"/><circle cx="${lastCoord[0]}" cy="${lastCoord[1]}" r="3.5" fill="${esc(strokeColor)}"/></svg>`;
}

export function renderProgressRingSvg(pct, { color = '#0B57D0', size = 48, label = '' } = {}) {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const r = 19;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamped / 100);
  return `<svg width="${size}" height="${size}" viewBox="0 0 48 48" role="img" aria-label="${esc(label)}"><circle cx="24" cy="24" r="${r}" fill="none" stroke="#E2E8F0" stroke-width="5"/><circle cx="24" cy="24" r="${r}" fill="none" stroke="${esc(color)}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" transform="rotate(-90 24 24)"/><text x="24" y="28" text-anchor="middle" font-size="11" font-weight="700" fill="#0F172A" font-family="system-ui,sans-serif">${Math.round(clamped)}%</text></svg>`;
}

export function renderProvenanceBadge(tag) {
  const key = String(tag || 'LIVE').toUpperCase();
  const palette = {
    LIVE: { bg: '#E6F4EA', fg: '#137333' },
    SNAPSHOT_N: { bg: '#E8F0FE', fg: '#0B57D0' },
    LOCAL: { bg: '#FEF7E0', fg: '#9A6700' },
    SIMULADO: { bg: '#F3E8FF', fg: '#6D28D9' },
    PENDIENTE_DEFINICION: { bg: '#F1F5F9', fg: '#475569' }
  };
  const style = palette[key] || palette.LIVE;
  const text = t(`provenance.${key}`, {}, null);
  return `<span class="jp-analytics-badge" style="background:${style.bg};color:${style.fg};">${esc(text)}</span>`;
}
