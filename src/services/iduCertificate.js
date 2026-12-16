/**
 * Emisión, verificación criptográfica (ECDSA P-256) y exportación PNG/JSON
 * de Certificados de Autenticidad UF / IDU para el perfil Profesional (PP).
 */
import {
  getOrCreateLocalNodeIdentity,
  buildPortableFicha,
  signPortableFicha,
  verifyPortableFicha
} from './signedFicha.js';
import { classifyImageQualityTier, formatImageDimensionsLine } from './deviceVault.js';
import { detectContentOrigin, getNonPhotoWarningMeta } from '../domain/mediaIntegrity.js';

export const CIP_DEVELOPED_BY = 'Centro Integrado de Pensamiento · C.I.P.';

/**
 * Emite y verifica en vivo un Certificado de Autenticidad UF / IDU firmado con ECDSA P-256.
 * @param {object} item
 * @param {object} options
 */
export async function issueSignedIduCertificate(item, {
  issuerProfile = 'PP',
  issuerName = '',
  nodeIdentity = null
} = {}) {
  if (!item || (!item.id && !item.iduId)) {
    throw new Error('Se requiere una UF / IDU válida para emitir el certificado');
  }
  const identity = nodeIdentity || await getOrCreateLocalNodeIdentity();
  const ficha = buildPortableFicha(item, { nodeId: identity.nodeId });
  const signedFicha = await signPortableFicha(ficha, identity);
  const verif = await verifyPortableFicha(signedFicha);
  const qTier = classifyImageQualityTier(item);
  const dimensionsLine = formatImageDimensionsLine(item?.technicalBreakdown);
  const origin = detectContentOrigin(item);
  const warningMeta = getNonPhotoWarningMeta(item);

  return {
    certificateId: `CERT-${String(signedFicha.fichaHash || '').slice(0, 12).toUpperCase()}`,
    issuedAt: signedFicha.issuedAt,
    issuerProfile: String(issuerProfile || 'PP'),
    issuerName: String(issuerName || '').trim(),
    verified: Boolean(verif.valid),
    verificationReason: verif.reason || 'ok',
    signedFicha,
    qualityTier: qTier,
    dimensionsLine,
    origin,
    warningMeta,
    developedBy: CIP_DEVELOPED_BY
  };
}

/**
 * Verifica un certificado externo (cadena JSON o bundle/ficha) comprobando firma ECDSA y `geoExact: null`.
 * @param {string|object} input
 */
export async function verifySignedCertificateBundle(input) {
  let parsed = input;
  if (typeof input === 'string') {
    const clean = input.trim();
    if (!clean) return { valid: false, reason: 'json_vacio' };
    try {
      parsed = JSON.parse(clean);
    } catch {
      return { valid: false, reason: 'json_invalido' };
    }
  }
  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, reason: 'formato_invalido' };
  }

  const ficha = parsed.signedFicha && typeof parsed.signedFicha === 'object'
    ? parsed.signedFicha
    : parsed;

  if (ficha.geografia?.geoExact !== null && ficha.geografia?.geoExact !== undefined) {
    return { valid: false, reason: 'geoExact_no_aislado' };
  }
  if (ficha.reservedData?.geoExact !== null && ficha.reservedData?.geoExact !== undefined) {
    return { valid: false, reason: 'geoExact_no_aislado' };
  }

  const verif = await verifyPortableFicha(ficha);
  return {
    valid: Boolean(verif.valid),
    reason: verif.reason || 'firma_invalida',
    idu: ficha.idu || null,
    nodeId: ficha.nodeId || null,
    fichaHash: ficha.fichaHash || null,
    issuedAt: ficha.issuedAt || null,
    title: ficha.title || null
  };
}

/**
 * Descarga el certificado completo en JSON firmado (ECDSA P-256).
 * @param {object} certBundle
 */
export function downloadSignedCertificateJson(certBundle) {
  if (!certBundle?.signedFicha || typeof document === 'undefined') return false;
  const payload = {
    certificateId: certBundle.certificateId,
    developedBy: certBundle.developedBy || CIP_DEVELOPED_BY,
    issuerProfile: certBundle.issuerProfile,
    issuerName: certBundle.issuerName || undefined,
    verifiedAtIssue: certBundle.verified,
    signedFicha: certBundle.signedFicha
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const safeIdu = String(certBundle.signedFicha.idu || 'IDU').replace(/[^a-zA-Z0-9_-]/g, '_');
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeIdu}-certificado-ecdsa.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return true;
}

function loadImageOptional(url) {
  return new Promise((resolve) => {
    if (!url || typeof Image === 'undefined') return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function wrapCanvasText(ctx, text, x, y, maxW, lineH, maxLines = 3) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  let line = '';
  let cy = y;
  let count = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      count++;
      if (count >= maxLines) {
        ctx.fillText(`${line}…`, x, cy);
        return cy + lineH;
      }
      ctx.fillText(line, x, cy);
      line = words[i];
      cy += lineH;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, cy);
    cy += lineH;
  }
  return cy;
}

/**
 * Genera y descarga el Certificado Visual PNG (1080×1520) con estética sólida Material Design 3.
 * @param {object} certBundle
 * @param {string} thumbnailUrl
 */
export async function downloadSignedCertificatePng(certBundle, thumbnailUrl = '') {
  if (!certBundle?.signedFicha || typeof document === 'undefined') return false;
  const sf = certBundle.signedFicha;
  const W = 1080;
  const H = 1520;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Fondo blanco sólido Material Design 3
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Marco perimetral doble sólido
  ctx.strokeStyle = '#0B57D0';
  ctx.lineWidth = 6;
  ctx.strokeRect(28, 28, W - 56, H - 56);
  ctx.strokeStyle = '#DADCE0';
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 42, W - 84, H - 84);

  // Cabecera: Lockup JoubiPick + Sello de verificación
  const brand = [
    ['J', '#0B57D0'], ['o', '#D93025'], ['u', '#F5B400'],
    ['b', '#0B57D0'], ['i', '#137333'], ['Pick', '#1F1F1F']
  ];
  ctx.font = '800 50px "Outfit", "Segoe UI", sans-serif';
  let bx = 76;
  for (const [ch, col] of brand) {
    ctx.fillStyle = col;
    ctx.fillText(ch, bx, 118);
    bx += ctx.measureText(ch).width;
  }

  const stampBg = certBundle.verified ? '#E6F4EA' : '#FCE8E6';
  const stampFg = certBundle.verified ? '#137333' : '#C5221F';
  const stampTxt = certBundle.verified ? 'FIRMA ECDSA P-256 VÁLIDA' : 'FIRMA NO VERIFICADA';
  ctx.font = '800 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  const stW = ctx.measureText(stampTxt).width + 36;
  ctx.fillStyle = stampBg;
  ctx.beginPath();
  ctx.roundRect(W - 76 - stW, 78, stW, 48, 24);
  ctx.fill();
  ctx.strokeStyle = stampFg;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = stampFg;
  ctx.fillText(stampTxt, W - 76 - stW + 18, 110);

  // Título oficial
  ctx.fillStyle = '#5F6368';
  ctx.font = '700 21px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText('CERTIFICADO CRIPTOGRÁFICO DE AUTENTICIDAD UF / IDU', 76, 174);
  ctx.fillStyle = '#1F1F1F';
  ctx.font = '800 34px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  wrapCanvasText(ctx, String(sf.title || sf.idu || 'Unidad Fotográfica'), 76, 224, W - 152, 42, 2);

  ctx.fillStyle = '#DADCE0';
  ctx.fillRect(76, 286, W - 152, 2);

  // Tarjeta de miniatura + Metadatos principales
  ctx.fillStyle = '#F8F9FA';
  ctx.strokeStyle = '#DADCE0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(76, 312, W - 152, 276, 18);
  ctx.fill();
  ctx.stroke();

  const img = await loadImageOptional(thumbnailUrl || sf.thumbnailUrl || '');
  ctx.fillStyle = '#16191F';
  ctx.beginPath();
  ctx.roundRect(96, 332, 300, 236, 12);
  ctx.fill();
  if (img && img.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(96, 332, 300, 236, 12);
    ctx.clip();
    const scale = Math.min(300 / img.naturalWidth, 236 / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, 96 + (300 - dw) / 2, 332 + (236 - dh) / 2, dw, dh);
    ctx.restore();
  }

  let ry = 362;
  const rx = 424;
  const drawMetaRow = (lbl, val, valCol = '#1F1F1F') => {
    ctx.fillStyle = '#5F6368';
    ctx.font = '700 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(lbl, rx, ry);
    ctx.fillStyle = valCol;
    ctx.font = '700 21px Consolas, "Courier New", monospace';
    ctx.fillText(String(val || 'n/d').slice(0, 34), rx, ry + 26);
    ry += 56;
  };
  drawMetaRow('CERTIFICADO ID', certBundle.certificateId, '#0B57D0');
  drawMetaRow('IDENTIFICADOR ÚNICO (IDU)', sf.idu, '#1F1F1F');
  drawMetaRow('EMITIDO (ISO UTC)', sf.issuedAt, '#3C4043');
  drawMetaRow('PERFIL EMISOR', `${certBundle.issuerProfile}${certBundle.issuerName ? ` · ${certBundle.issuerName}` : ''}`, '#137333');

  // Insignias de calidad y origen del medio
  let cy = 626;
  const q = certBundle.qualityTier || classifyImageQualityTier(sf);
  ctx.font = '800 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  const qW = ctx.measureText(q.tier).width + 32;
  ctx.fillStyle = q.color;
  ctx.beginPath();
  ctx.roundRect(76, cy, qW, 42, 21);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(q.tier, 92, cy + 28);

  let chipX = 76 + qW + 14;
  if (certBundle.warningMeta) {
    const wTxt = certBundle.warningMeta.shortPill;
    const wW = ctx.measureText(wTxt).width + 32;
    ctx.fillStyle = certBundle.warningMeta.pillBg;
    ctx.beginPath();
    ctx.roundRect(chipX, cy, wW, 42, 21);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(wTxt, chipX + 16, cy + 28);
    chipX += wW + 14;
  } else {
    const phTxt = 'Fotografía real';
    const phW = ctx.measureText(phTxt).width + 32;
    ctx.fillStyle = '#E6F4EA';
    ctx.beginPath();
    ctx.roundRect(chipX, cy, phW, 42, 21);
    ctx.fill();
    ctx.fillStyle = '#137333';
    ctx.fillText(phTxt, chipX + 16, cy + 28);
    chipX += phW + 14;
  }

  ctx.fillStyle = '#3C4043';
  ctx.font = '600 20px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText(String(certBundle.dimensionsLine || q.label).slice(0, 44), chipX, cy + 28);

  // Ponderaciones 6D y Valoración Económica
  cy = 700;
  ctx.fillStyle = '#F8F9FA';
  ctx.strokeStyle = '#DADCE0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(76, cy, W - 152, 228, 18);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0B57D0';
  ctx.font = '800 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText('VALORACIÓN DIMENSIONAL 6D Y PARIDAD ECONÓMICA', 102, cy + 40);

  const dims = sf.dimensions || {};
  const dimItems = [
    ['Social', dims.social],
    ['Técnica', dims.tecnica],
    ['Artística', dims.artistica],
    ['Comercial', dims.comercial],
    ['Cultural', dims.cultural],
    ['OPOND', dims.control]
  ];
  dimItems.forEach(([label, val], idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const dx = 102 + col * 305;
    const dy = cy + 84 + row * 46;
    ctx.fillStyle = '#5F6368';
    ctx.font = '600 20px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(`${label}:`, dx, dy);
    ctx.fillStyle = '#1F1F1F';
    ctx.font = '800 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(Number(val || 0).toFixed(2), dx + 135, dy);
  });

  ctx.fillStyle = '#137333';
  ctx.font = '800 24px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText(
    `Ω (UVF): ${Number(sf.omega || 0).toFixed(4)}   ·   JPK: ${Number(sf.jpk || 0).toFixed(2)}   ·   VF: $${Number(sf.vfUsd || 0).toFixed(2)} USD   ·   ${sf.parity}`,
    102,
    cy + 198
  );

  // Bloque criptográfico ECDSA + Privacidad geoExact: null
  cy = 960;
  ctx.fillStyle = '#16191F';
  ctx.beginPath();
  ctx.roundRect(76, cy, W - 152, 396, 18);
  ctx.fill();

  ctx.fillStyle = '#D3E3FD';
  ctx.font = '800 22px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText('PRUEBA CRIPTOGRÁFICA ECDSA P-256 + SHA-256', 104, cy + 44);

  const cryptoRows = [
    ['Nodo Emisor:', sf.nodeId || 'n/d'],
    ['Huella Original (H_orig):', sf.fileHash || 'local / n/d'],
    ['Hash Canónico de Ficha:', sf.fichaHash || 'n/d'],
    ['Firma ECDSA (Base64):', String(sf.signature || '').slice(0, 56) + '…'],
    ['Privacidad Territorial:', 'geoExact: null (coordenadas exactas aisladas por diseño)'],
    ['Ubicación Macro:', [sf.geografia?.macro?.ciudad, sf.geografia?.macro?.region, sf.geografia?.macro?.pais].filter(Boolean).join(', ') || 'Sin ubicación macro']
  ];
  let ky = cy + 90;
  for (const [kLbl, kVal] of cryptoRows) {
    ctx.fillStyle = '#9AA0A6';
    ctx.font = '700 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
    ctx.fillText(kLbl, 104, ky);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '500 19px Consolas, "Courier New", monospace';
    ctx.fillText(String(kVal || 'n/d').slice(0, 66), 104, ky + 25);
    ky += 50;
  }

  // Pie institucional sobrio C.I.P. en dos líneas centradas sin solapamiento
  ctx.fillStyle = '#DADCE0';
  ctx.fillRect(76, 1384, W - 152, 2);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5F6368';
  ctx.font = '600 18px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText('Verificable offline/online mediante JSON firmado ECDSA P-256', W / 2, 1420);
  ctx.fillStyle = '#3C4043';
  ctx.font = '700 19px "Plus Jakarta Sans", "Segoe UI", sans-serif';
  ctx.fillText(`Un desarrollo del ${CIP_DEVELOPED_BY}`, W / 2, 1454);
  ctx.textAlign = 'left';

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) return resolve(false);
      const url = URL.createObjectURL(blob);
      const safeIdu = String(sf.idu || 'IDU').replace(/[^a-zA-Z0-9_-]/g, '_');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeIdu}-certificado-joubipick.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      resolve(true);
    }, 'image/png');
  });
}
