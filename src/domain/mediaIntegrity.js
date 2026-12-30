/**
 * Coherencia de origen de medio, auditoría forense de archivo (Capas 1 + 2),
 * calidad de imagen (HD+ / HD / STD / REG), Marco Verde y valoración económica.
 */
import { classifyImageQualityTier } from '../services/deviceVault.js';
import { t } from '../i18n/index.js';

const VALID_MEDIA_TYPES = new Set([
  'fotografia',
  'render_3d',
  'ilustracion',
  'grafico',
  'documento',
  'captura',
  'generada_ia'
]);

const AI_FILENAME_RE = /(?:^|[^a-z0-9])(copilot|chatgpt|openai|dall[-_ ]?e|midjourney|gemini[_-]?generated|imagen[234]?|imagefx|leonardo(?:[_-]?ai)?|firefly|ideogram|stablediffusion|stable[-_ ]?diffusion|sdxl|flux|bing[_-]?image|meta[_-]?ai|grok[_-]?imagine|whisk|recraft|playground[_-]?ai|comfyui)(?:[^a-z0-9]|$)/i;
const RENDER_3D_FILENAME_RE = /(?:^|[^a-z0-9])(sketchup|lumion|v[-_]?ray|enscape|twinmotion|blender|autocad|revit|archicad|rhino3d|3dsmax|cinema4d|c4d|keyshot|render(?:ed)?)(?:[^a-z0-9]|$)/i;
const GRAPHIC_FILENAME_RE = /(?:^|[^a-z0-9])(canva|figma|illustrator|coreldraw|infografia|flyer|afiche|poster)(?:[^a-z0-9]|$)/i;
const CAPTURE_FILENAME_RE = /(?:^|[^a-z0-9])(screenshot|captura|screen[-_ ]?shot|snipping)(?:[^a-z0-9]|$)/i;

const CANONICAL_AI_RESOLUTIONS = new Set([
  '1024x1024',
  '1536x1024',
  '1024x1536',
  '1792x1024',
  '1024x1792',
  '1344x768',
  '768x1344',
  '1408x768',
  '768x1408',
  '1280x896',
  '896x1280',
  '1152x896',
  '896x1152',
  '1344x896',
  '896x1344',
  '1216x832',
  '832x1216',
  '1536x1536',
  '2048x2048'
]);

const BINARY_C2PA_RE = /(c2pa|jumb|trainedalgorithmicmedia|compositewithtrainedalgorithmicmedia|digitalSourceType)/i;
const BINARY_AI_SOFTWARE_RE = /(openai|gpt[-_ ]?image|dall[-_ ]?e|microsoft\s*copilot|copilot|adobe\s*firefly|midjourney|stable\s*diffusion|comfyui|automatic1111|google\s*generative|imagefx|leonardo\.ai|ideogram|recraft|flux)/i;
const BINARY_3D_SOFTWARE_RE = /(sketchup|trimble|lumion|v-ray|vray|enscape|twinmotion|blender|autodesk|autocad|revit|archicad|cinema\s*4d|keyshot|chaos\s*group)/i;

/**
 * Normaliza `tipo_medio` preservando guion bajo (`generada_ia`, `render_3d`).
 * @param {string} raw
 * @returns {string}
 */
export function normalizeMediaType(raw) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (!cleaned) return '';
  if (VALID_MEDIA_TYPES.has(cleaned)) return cleaned;
  if (cleaned === 'ai' || cleaned === 'ia' || cleaned === 'sintetica' || cleaned === 'generada') {
    return 'generada_ia';
  }
  if (cleaned === 'render' || cleaned === 'render3d' || cleaned === 'cgi' || cleaned === '3d' || cleaned === 'sketchup') {
    return 'render_3d';
  }
  if (cleaned === 'foto' || cleaned === 'photo') return 'fotografia';
  if (cleaned === 'screenshot') return 'captura';
  return '';
}

/**
 * Extrae extensión de archivo en minúsculas sin punto.
 * @param {string} filename
 * @returns {string}
 */
export function extractFileExtension(filename = '') {
  const m = String(filename || '').trim().match(/\.([a-zA-Z0-9]{2,6})$/);
  return m ? m[1].toLowerCase() : '';
}

/**
 * Capa 1A: Detecta origen sintético o de diseño por nombre de archivo.
 * @param {string} filename
 * @returns {{ mediaType: string, signal: string } | null}
 */
export function detectFilenameOriginHint(filename = '') {
  const clean = String(filename || '').replace(/\.[^.]+$/, '');
  if (!clean) return null;
  const aiMatch = clean.match(AI_FILENAME_RE);
  if (aiMatch) {
    return { mediaType: 'generada_ia', signal: `filename_ai:${aiMatch[1].toLowerCase()}` };
  }
  const renderMatch = clean.match(RENDER_3D_FILENAME_RE);
  if (renderMatch) {
    return { mediaType: 'render_3d', signal: `filename_3d:${renderMatch[1].toLowerCase()}` };
  }
  const graphMatch = clean.match(GRAPHIC_FILENAME_RE);
  if (graphMatch) {
    return { mediaType: 'grafico', signal: `filename_grafico:${graphMatch[1].toLowerCase()}` };
  }
  const capMatch = clean.match(CAPTURE_FILENAME_RE);
  if (capMatch) {
    return { mediaType: 'captura', signal: `filename_captura:${capMatch[1].toLowerCase()}` };
  }
  return null;
}

/**
 * Capa 1B: Comprueba si las dimensiones coinciden exactamente con resoluciones canónicas de generadores IA.
 * @param {number} width
 * @param {number} height
 * @returns {boolean}
 */
export function isCanonicalAiResolution(width, height) {
  const w = Math.round(Number(width) || 0);
  const h = Math.round(Number(height) || 0);
  if (w <= 0 || h <= 0) return false;
  return CANONICAL_AI_RESOLUTIONS.has(`${w}x${h}`);
}

function decodeAsciiBytes(bytes, start, length) {
  const end = Math.min(bytes.length, start + length);
  let out = '';
  for (let i = start; i < end; i++) {
    const ch = bytes[i];
    if (ch === 0) break;
    if (ch >= 32 && ch <= 126) out += String.fromCharCode(ch);
  }
  return out.trim();
}

function decodePrintableText(bytes, start, length) {
  const end = Math.min(bytes.length, start + length);
  let out = '';
  for (let i = start; i < end; i++) {
    const ch = bytes[i];
    if (ch >= 32 && ch <= 126) out += String.fromCharCode(ch);
    else if (ch === 0 || ch === 10 || ch === 13) out += ' ';
  }
  return out;
}

function parseExifDateString(raw) {
  const m = String(raw || '').trim().match(/^(\d{4}):(\d{2}):(\d{2})(?:\s+(\d{2}):(\d{2}):(\d{2}))?/);
  if (!m) return { date: '', isoLocal: '' };
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1970 || month < 1 || month > 12 || day < 1 || day > 31) {
    return { date: '', isoLocal: '' };
  }
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  const isoLocal = m[4] ? `${date}T${m[4]}:${m[5]}:${m[6]}` : date;
  return { date, isoLocal };
}

function parseExifCameraAndSoftware(view, bytes, tiffStart, endLimit) {
  const out = {
    cameraMake: '',
    cameraModel: '',
    softwareTag: '',
    exifDate: '',
    exifDateTimeOriginal: '',
    exifTimeZoneOffset: ''
  };
  if (tiffStart + 8 > endLimit) return out;
  const endian = view.getUint16(tiffStart, false);
  const littleEndian = endian === 0x4949 ? true : endian === 0x4D4D ? false : null;
  if (littleEndian === null) return out;
  if (view.getUint16(tiffStart + 2, littleEndian) !== 0x002A) return out;

  const ifd0Rel = view.getUint32(tiffStart + 4, littleEndian);
  const ifd0Pos = tiffStart + ifd0Rel;
  if (ifd0Pos + 2 > endLimit) return out;

  let ifdDateRaw = '';
  let origDateRaw = '';
  let digiDateRaw = '';
  let exifSubIfdPos = null;

  const entryCount = Math.min(180, view.getUint16(ifd0Pos, littleEndian));
  for (let i = 0; i < entryCount; i++) {
    const entryOffset = ifd0Pos + 2 + i * 12;
    if (entryOffset + 12 > endLimit) break;
    const tag = view.getUint16(entryOffset, littleEndian);
    const fieldType = view.getUint16(entryOffset + 2, littleEndian);
    const numValues = view.getUint32(entryOffset + 4, littleEndian);
    if (tag === 0x8769 && (fieldType === 4 || fieldType === 3) && numValues === 1) {
      const subRel = fieldType === 4
        ? view.getUint32(entryOffset + 8, littleEndian)
        : view.getUint16(entryOffset + 8, littleEndian);
      if (subRel > 0 && tiffStart + subRel + 2 <= endLimit) {
        exifSubIfdPos = tiffStart + subRel;
      }
      continue;
    }
    if (tag !== 0x010F && tag !== 0x0110 && tag !== 0x0131 && tag !== 0x0132) continue;
    if (fieldType !== 2 || numValues === 0 || numValues > 256) continue;
    const valOffset = numValues <= 4
      ? (entryOffset + 8)
      : (tiffStart + view.getUint32(entryOffset + 8, littleEndian));
    if (valOffset < 0 || valOffset >= endLimit) continue;
    const text = decodeAsciiBytes(bytes, valOffset, Math.min(numValues, endLimit - valOffset));
    if (!text) continue;
    if (tag === 0x010F) out.cameraMake = text;
    else if (tag === 0x0110) out.cameraModel = text;
    else if (tag === 0x0131) out.softwareTag = text;
    else if (tag === 0x0132) ifdDateRaw = text;
  }

  if (exifSubIfdPos && exifSubIfdPos + 2 <= endLimit) {
    const subCount = Math.min(200, view.getUint16(exifSubIfdPos, littleEndian));
    for (let i = 0; i < subCount; i++) {
      const eOff = exifSubIfdPos + 2 + i * 12;
      if (eOff + 12 > endLimit) break;
      const tag = view.getUint16(eOff, littleEndian);
      if (tag !== 0x9003 && tag !== 0x9004 && tag !== 0x9011) continue;
      const fieldType = view.getUint16(eOff + 2, littleEndian);
      const numValues = view.getUint32(eOff + 4, littleEndian);
      if (fieldType !== 2 || numValues === 0 || numValues > 64) continue;
      const valOffset = numValues <= 4
        ? (eOff + 8)
        : (tiffStart + view.getUint32(eOff + 8, littleEndian));
      if (valOffset < 0 || valOffset >= endLimit) continue;
      const text = decodeAsciiBytes(bytes, valOffset, Math.min(numValues, endLimit - valOffset));
      if (!text) continue;
      if (tag === 0x9003) origDateRaw = text;
      else if (tag === 0x9004) digiDateRaw = text;
      else if (tag === 0x9011) out.exifTimeZoneOffset = text;
    }
  }

  const parsedDate = parseExifDateString(origDateRaw || digiDateRaw || ifdDateRaw);
  out.exifDate = parsedDate.date;
  out.exifDateTimeOriginal = parsedDate.isoLocal
    ? (out.exifTimeZoneOffset && /^[+-]\d{2}:\d{2}$/.test(out.exifTimeZoneOffset)
      ? `${parsedDate.isoLocal}${out.exifTimeZoneOffset}`
      : parsedDate.isoLocal)
    : '';
  return out;
}

function classifyMetadataTextSignals(textBlob, signals, currentOrigin) {
  if (!textBlob) return { origin: currentOrigin, hasC2pa: false };
  let origin = currentOrigin;
  let hasC2pa = false;

  if (BINARY_C2PA_RE.test(textBlob)) {
    hasC2pa = true;
    if (!signals.includes('binary_c2pa')) signals.push('binary_c2pa');
  }
  const aiMatch = textBlob.match(BINARY_AI_SOFTWARE_RE);
  if (aiMatch) {
    signals.push(`binary_ai:${aiMatch[1].toLowerCase().replace(/\s+/g, '_')}`);
    origin = 'generada_ia';
  }
  const r3dMatch = textBlob.match(BINARY_3D_SOFTWARE_RE);
  if (r3dMatch) {
    signals.push(`binary_3d:${r3dMatch[1].toLowerCase().replace(/\s+/g, '_')}`);
    if (!origin) origin = 'render_3d';
  }
  if (hasC2pa && /trainedalgorithmicmedia|compositewithtrainedalgorithmicmedia/i.test(textBlob)) {
    origin = 'generada_ia';
  }
  return { origin, hasC2pa };
}

/**
 * Capa 2: Inspección forense binaria pura (JPEG EXIF IFD0 / XMP / APP11 C2PA y PNG chunks tEXt/iTXt/c2pa/eXIf).
 * @param {ArrayBuffer|Uint8Array} bufferInput
 * @param {string} filename
 */
export function inspectImageBinaryForensics(bufferInput, filename = '') {
  const fileExt = extractFileExtension(filename);
  const result = {
    fileExt,
    hasCameraExif: false,
    cameraMake: '',
    cameraModel: '',
    softwareTag: '',
    exifDate: '',
    exifDateTimeOriginal: '',
    exifTimeZoneOffset: '',
    hasC2pa: false,
    forensicOrigin: '',
    forensicSignals: []
  };
  if (!bufferInput) return result;

  const bytes = bufferInput instanceof Uint8Array
    ? bufferInput
    : new Uint8Array(bufferInput);
  if (bytes.byteLength < 12) return result;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Caso A: JPEG (FFD8)
  if (view.getUint16(0, false) === 0xFFD8) {
    let offset = 2;
    const textParts = [];
    while (offset + 4 < bytes.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xFFDA || marker === 0xFFD9) break;
      if ((marker & 0xFF00) !== 0xFF00) break;
      const segLen = view.getUint16(offset, false);
      if (segLen < 2 || offset + segLen > bytes.byteLength) break;
      const payloadStart = offset + 2;
      const payloadLen = segLen - 2;
      const segEnd = offset + segLen;

      if (marker === 0xFFE1 && payloadLen >= 6) {
        const hdr = decodeAsciiBytes(bytes, payloadStart, 6);
        if (hdr === 'Exif') {
          const exif = parseExifCameraAndSoftware(view, bytes, payloadStart + 6, segEnd);
          if (exif.cameraMake && !result.cameraMake) result.cameraMake = exif.cameraMake;
          if (exif.cameraModel && !result.cameraModel) result.cameraModel = exif.cameraModel;
          if (exif.softwareTag && !result.softwareTag) result.softwareTag = exif.softwareTag;
          if (exif.exifDate && !result.exifDate) result.exifDate = exif.exifDate;
          if (exif.exifDateTimeOriginal && !result.exifDateTimeOriginal) result.exifDateTimeOriginal = exif.exifDateTimeOriginal;
          if (exif.exifTimeZoneOffset && !result.exifTimeZoneOffset) result.exifTimeZoneOffset = exif.exifTimeZoneOffset;
        } else {
          textParts.push(decodePrintableText(bytes, payloadStart, Math.min(payloadLen, 32768)));
        }
      } else if (marker === 0xFFEB || marker === 0xFFED || marker === 0xFFFE || (marker >= 0xFFE2 && marker <= 0xFFEF)) {
        textParts.push(decodePrintableText(bytes, payloadStart, Math.min(payloadLen, 32768)));
      }
      offset = segEnd;
    }

    if (result.softwareTag) textParts.push(result.softwareTag);
    const { origin, hasC2pa } = classifyMetadataTextSignals(textParts.join(' '), result.forensicSignals, '');
    if (hasC2pa) result.hasC2pa = true;
    if (origin) result.forensicOrigin = origin;

    const makeModelCombined = `${result.cameraMake} ${result.cameraModel}`.trim();
    if (makeModelCombined && !BINARY_AI_SOFTWARE_RE.test(makeModelCombined) && !BINARY_3D_SOFTWARE_RE.test(makeModelCombined)) {
      result.hasCameraExif = true;
    }
    result.forensicSignals = Array.from(new Set(result.forensicSignals));
    return result;
  }

  // Caso B: PNG (89 50 4E 47 0D 0A 1A 0A)
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47
    && bytes[4] === 0x0D && bytes[5] === 0x0A && bytes[6] === 0x1A && bytes[7] === 0x0A;
  if (isPng) {
    if (!result.fileExt) result.fileExt = 'png';
    let offset = 8;
    const textParts = [];
    while (offset + 12 <= bytes.byteLength) {
      const len = view.getUint32(offset, false);
      const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
      const dataStart = offset + 8;
      const dataEnd = dataStart + len;
      if (dataEnd + 4 > bytes.byteLength) break;

      if (type === 'IEND') break;
      if (type === 'eXIf' && len >= 8) {
        const exif = parseExifCameraAndSoftware(view, bytes, dataStart, dataEnd);
        if (exif.cameraMake) result.cameraMake = exif.cameraMake;
        if (exif.cameraModel) result.cameraModel = exif.cameraModel;
        if (exif.exifDate && !result.exifDate) result.exifDate = exif.exifDate;
        if (exif.exifDateTimeOriginal && !result.exifDateTimeOriginal) result.exifDateTimeOriginal = exif.exifDateTimeOriginal;
        if (exif.exifTimeZoneOffset && !result.exifTimeZoneOffset) result.exifTimeZoneOffset = exif.exifTimeZoneOffset;
        if (exif.softwareTag) {
          result.softwareTag = exif.softwareTag;
          textParts.push(exif.softwareTag);
        }
      } else if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt' || type === 'caBX' || type === 'c2pa' || type === 'jumb') {
        if (type === 'caBX' || type === 'c2pa' || type === 'jumb') {
          result.hasC2pa = true;
          result.forensicSignals.push('binary_c2pa');
        }
        textParts.push(decodePrintableText(bytes, dataStart, Math.min(len, 32768)));
      }
      offset = dataEnd + 4;
    }

    const { origin, hasC2pa } = classifyMetadataTextSignals(textParts.join(' '), result.forensicSignals, result.forensicOrigin);
    if (hasC2pa) result.hasC2pa = true;
    if (origin) result.forensicOrigin = origin;

    const makeModelCombined = `${result.cameraMake} ${result.cameraModel}`.trim();
    if (makeModelCombined && !BINARY_AI_SOFTWARE_RE.test(makeModelCombined) && !BINARY_3D_SOFTWARE_RE.test(makeModelCombined)) {
      result.hasCameraExif = true;
    }
    result.forensicSignals = Array.from(new Set(result.forensicSignals));
    return result;
  }

  return result;
}

/**
 * Helper async seguro para navegador/Node que lee solo los primeros 512 KB del File.
 * @param {File|Blob|null|undefined} file
 */
export async function inspectFileBinaryForensics(file) {
  const filename = file?.name || '';
  if (!file || typeof file.slice !== 'function') {
    return inspectImageBinaryForensics(null, filename);
  }
  try {
    const buf = await file.slice(0, 524288).arrayBuffer();
    return inspectImageBinaryForensics(buf, filename);
  } catch {
    return inspectImageBinaryForensics(null, filename);
  }
}

function extractNormalizedTagSet(tags = []) {
  const out = new Set();
  for (const entry of Array.isArray(tags) ? tags : []) {
    const rawTerm = typeof entry === 'string'
      ? entry
      : (entry?.termino ?? entry?.term ?? entry?.label ?? '');
    const cleaned = String(rawTerm || '')
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    if (!cleaned) continue;
    for (const part of cleaned.split(/[^a-z0-9_]+/)) {
      if (part) out.add(part);
    }
  }
  return out;
}

/**
 * Detecta el origen real del medio con precedencia forense (Capas 1 + 2 + Gemini + etiquetas).
 * @param {object|null|undefined} item
 */
export function detectContentOrigin(item = {}) {
  const src = item?.sourceMetadata || {};
  const tb = item?.technicalBreakdown || {};
  const tagSet = extractNormalizedTagSet(item?.tags);
  const hasOwnExifGps = String(item?.geografia?.macro?.source || '') === 'exif_imagen';
  const isCameraVerified = Boolean(src.fromCamera || src.hasCameraExif || hasOwnExifGps);
  const forensicSignals = Array.isArray(src.forensicSignals) ? [...src.forensicSignals] : [];

  const pushSig = (s) => {
    if (s && !forensicSignals.includes(s)) forensicSignals.push(s);
  };

  let mediaType = '';
  let detectionSource = 'default_photo';

  // Prioridad 1: Forense binario explícito (C2PA / PNG chunks / EXIF Software)
  const binOrigin = normalizeMediaType(src.forensicOrigin || '');
  if (binOrigin && binOrigin !== 'fotografia') {
    mediaType = binOrigin;
    detectionSource = 'binary_forensics';
  }

  // Prioridad 2: Nombre de archivo sin cámara verificada (ej. Copilot_..., SketchUp_...)
  const filenameHint = !isCameraVerified
    ? detectFilenameOriginHint(src.originalFilename || item?.title || '')
    : null;
  if (!mediaType && filenameHint) {
    mediaType = filenameHint.mediaType;
    detectionSource = 'filename_forensics';
    pushSig(filenameHint.signal);
  }

  // Prioridad 3: PNG/WebP sin cámara verificada + resolución canónica exacta de generador IA
  const fileExt = String(src.fileExt || extractFileExtension(src.originalFilename || '')).toLowerCase();
  if (!mediaType && !isCameraVerified && (fileExt === 'png' || fileExt === 'webp') && isCanonicalAiResolution(tb.width, tb.height)) {
    mediaType = 'generada_ia';
    detectionSource = 'canonical_ai_resolution';
    pushSig(`canonical_ai_${fileExt}_${Math.round(tb.width)}x${Math.round(tb.height)}`);
  }

  // Prioridad 4: Clasificación explícita de Gemini Vision
  const aiMediaType = normalizeMediaType(src.mediaType || '');
  const hasAiTagMarkers = (tagSet.has('generada') && tagSet.has('ia'))
    || tagSet.has('generada_ia')
    || tagSet.has('midjourney')
    || tagSet.has('dalle')
    || tagSet.has('stablediffusion');

  if (!mediaType && aiMediaType && !(aiMediaType === 'fotografia' && hasAiTagMarkers && !isCameraVerified)) {
    mediaType = aiMediaType;
    detectionSource = src.aiAnalyzedAt ? 'ai_vision' : 'stored_media_type';
  }

  // Prioridad 5: Respaldo en etiquetas atómicas
  if (!mediaType) {
    if (hasAiTagMarkers) {
      mediaType = 'generada_ia';
      detectionSource = 'atomic_tags';
    } else if ((tagSet.has('render') && (tagSet.has('3d') || tagSet.has('arquitectonico') || tagSet.has('sketchup'))) || tagSet.has('sketchup')) {
      mediaType = 'render_3d';
      detectionSource = 'atomic_tags';
    } else if ((tagSet.has('captura') || tagSet.has('screenshot')) && !hasOwnExifGps) {
      mediaType = 'captura';
      detectionSource = 'atomic_tags';
    } else if (
      tagSet.has('ilustracion')
      || tagSet.has('anime')
      || tagSet.has('animacion')
      || tagSet.has('caricatura')
      || tagSet.has('comic')
      || tagSet.has('dibujo')
      || tagSet.has('vector')
    ) {
      mediaType = 'ilustracion';
      detectionSource = 'atomic_tags';
    } else if (
      tagSet.has('documento')
      || tagSet.has('factura')
      || tagSet.has('recibo')
      || tagSet.has('plano')
      || tagSet.has('diagrama')
      || tagSet.has('esquema')
    ) {
      mediaType = 'documento';
      detectionSource = 'atomic_tags';
    } else if (tagSet.has('grafico') || tagSet.has('infografia') || tagSet.has('logo')) {
      mediaType = 'grafico';
      detectionSource = 'atomic_tags';
    } else {
      mediaType = 'fotografia';
    }
  }

  return {
    mediaType,
    isSyntheticOrNonPhoto: mediaType !== 'fotografia',
    isAiGenerated: mediaType === 'generada_ia',
    isCameraVerified,
    detectionSource,
    forensicSignals
  };
}

/**
 * Regla estricta del Marco Verde en el mosaico (Ajuste 1 + Ajuste 3):
 * Exige Ω >= 0.75, análisis Gemini IA completado, calidad HD o HD+, y ser fotografía real.
 * @param {object|null|undefined} item
 * @returns {boolean}
 */
export function isEligibleForGreenFrame(item = {}) {
  if (!item) return false;
  const src = item.sourceMetadata || {};
  if (Number(item.omega ?? 0) < 0.75) return false;
  if (!src.aiAnalyzedAt) return false;
  const { tier } = classifyImageQualityTier(item);
  if (tier !== 'HD' && tier !== 'HD+') return false;
  const origin = detectContentOrigin(item);
  if (origin.isSyntheticOrNonPhoto) return false;
  return true;
}

/**
 * Aplica alineación congruente entre calidad física (REG/STD/HD/HD+), tipo de medio
 * y cálculo final de dimensiones, Ω, JPK y VF (Ajustes 2 + 3).
 */
export function applyQualityValuationAlignment({
  dimensions = {},
  technicalBreakdown = null,
  technicalCapApplied = false,
  mediaType = '',
  tags = [],
  sourceMetadata = null,
  geografia = null,
  title = ''
} = {}) {
  const dims = {
    social: Number(dimensions.social ?? 0),
    tecnica: Number(dimensions.tecnica ?? 0.5),
    artistica: Number(dimensions.artistica ?? 0.5),
    comercial: Number(dimensions.comercial ?? 0),
    cultural: Number(dimensions.cultural ?? 0),
    control: Number(dimensions.control ?? dimensions.opond ?? 0)
  };

  const { tier } = classifyImageQualityTier({
    dimensions: dims,
    technicalBreakdown,
    technicalCapApplied
  });
  const origin = detectContentOrigin({
    title,
    sourceMetadata: { ...(sourceMetadata || {}), mediaType: mediaType || sourceMetadata?.mediaType || '' },
    technicalBreakdown,
    tags,
    geografia
  });

  let alignmentApplied = false;
  if (tier === 'REG' && dims.comercial > 0.40) {
    dims.comercial = 0.40;
    alignmentApplied = true;
  }
  const isCappedOrigin = origin.mediaType === 'generada_ia' || origin.mediaType === 'captura' || origin.mediaType === 'render_3d';
  if (isCappedOrigin && dims.comercial > 0.45) {
    dims.comercial = 0.45;
    alignmentApplied = true;
  }

  const weightedSum = 0.15 * dims.social
    + 0.25 * dims.tecnica
    + 0.25 * dims.artistica
    + 0.15 * dims.comercial
    + 0.20 * dims.cultural;
  const rawOmega = weightedSum - 2.0 * dims.control;
  let cappedOmega = rawOmega;

  if (dims.tecnica < 0.35 && cappedOmega > 0.50) {
    cappedOmega = 0.50;
  }
  if (tier === 'REG' && cappedOmega > 0.62) {
    cappedOmega = 0.62;
    alignmentApplied = true;
  }
  if (isCappedOrigin && cappedOmega > 0.65) {
    cappedOmega = 0.65;
    alignmentApplied = true;
  }

  const omega = Number(Math.max(0, cappedOmega).toFixed(4));
  const jpk = Number((25 * Math.pow(omega, 1.5)).toFixed(2));
  const vfUsd = jpk;

  return {
    dimensions: dims,
    omega,
    jpk,
    vfUsd,
    qualityTier: tier,
    origin,
    alignmentApplied
  };
}

/**
 * Realinea UFs de usuario ya persistidas en bóveda local si presentan desajuste
 * previo entre categoría REG / medio sintético (o nombre forense) y valoración Ω/VF.
 * @param {object} raw
 * @returns {object}
 */
export function realignStoredUserItem(raw) {
  if (!raw || typeof raw !== 'object' || !raw.isUserUpload || !raw.technicalBreakdown) {
    return raw;
  }
  const aligned = applyQualityValuationAlignment({
    dimensions: raw.dimensions || {},
    technicalBreakdown: raw.technicalBreakdown,
    technicalCapApplied: Boolean(raw.technicalCapApplied),
    mediaType: raw.sourceMetadata?.mediaType || '',
    tags: raw.tags || [],
    sourceMetadata: raw.sourceMetadata || null,
    geografia: raw.geografia || null,
    title: raw.title || ''
  });

  const prevComercial = Number(raw.dimensions?.comercial ?? 0);
  const prevOmega = Number(raw.omega ?? 0);
  const prevMediaType = normalizeMediaType(raw.sourceMetadata?.mediaType || '');
  const needsUpdate = aligned.alignmentApplied
    || aligned.dimensions.comercial !== prevComercial
    || Math.abs(aligned.omega - prevOmega) > 0.0005
    || (aligned.origin.isSyntheticOrNonPhoto && prevMediaType !== aligned.origin.mediaType);

  if (!needsUpdate) return raw;

  const exclusiveLocked = Boolean(raw.exclusiveLocked || raw.hasPriorNonExclusiveSale || raw.exclusiveSold);
  const prevLicenses = raw.licenses || {};

  return {
    ...raw,
    dimensions: aligned.dimensions,
    omega: aligned.omega,
    jpk: aligned.jpk,
    vfUsd: aligned.vfUsd,
    available: aligned.dimensions.control <= 0.5 && aligned.omega > 0,
    licenses: {
      ...prevLicenses,
      total: {
        ...(prevLicenses.total || {}),
        priceUsd: aligned.vfUsd,
        available: prevLicenses.total ? Boolean(prevLicenses.total.available && !exclusiveLocked) : !exclusiveLocked
      },
      parcial: {
        ...(prevLicenses.parcial || {}),
        priceUsd: Number((aligned.vfUsd * 0.09).toFixed(4)),
        available: !raw.exclusiveSold
      },
      contemplativa: {
        ...(prevLicenses.contemplativa || {}),
        priceUsd: Number((aligned.vfUsd * 0.005).toFixed(4)),
        available: !raw.exclusiveSold
      }
    },
    sourceMetadata: {
      ...(raw.sourceMetadata || {}),
      mediaType: aligned.origin.mediaType,
      forensicSignals: aligned.origin.forensicSignals
    }
  };
}

const NON_PHOTO_WARNING_SPECS = Object.freeze({
  generada_ia: {
    shortPill: 'IA · No foto',
    label: 'Generada por IA',
    pillBg: '#C2410C',
    pillText: '#FFFFFF',
    bannerBg: '#FFF7ED',
    bannerBorder: '#EA580C',
    bannerText: '#9A3412',
    message: 'Contenido generado o retocado con IA · No corresponde a una fotografía de la realidad ni registro óptico de cámara.'
  },
  render_3d: {
    shortPill: 'Render · 3D',
    label: 'Render 3D / Diseño',
    pillBg: '#B45309',
    pillText: '#FFFFFF',
    bannerBg: '#FEF3C7',
    bannerBorder: '#D97706',
    bannerText: '#78350F',
    message: 'Render 3D o diseño arquitectónico/digital · No corresponde a una fotografía de la realidad.'
  },
  ilustracion: {
    shortPill: 'Ilustración',
    label: 'Ilustración / Animación',
    pillBg: '#B45309',
    pillText: '#FFFFFF',
    bannerBg: '#FEF3C7',
    bannerBorder: '#D97706',
    bannerText: '#78350F',
    message: 'Contenido no fotográfico (ilustración o animación) · No corresponde a una fotografía de la realidad.'
  },
  captura: {
    shortPill: 'Captura',
    label: 'Captura de pantalla',
    pillBg: '#B45309',
    pillText: '#FFFFFF',
    bannerBg: '#FEF3C7',
    bannerBorder: '#D97706',
    bannerText: '#78350F',
    message: 'Captura de pantalla · No corresponde a una fotografía de la realidad ni captura óptica directa.'
  },
  grafico: {
    shortPill: 'Gráfico',
    label: 'Gráfico / Diseño',
    pillBg: '#B45309',
    pillText: '#FFFFFF',
    bannerBg: '#FEF3C7',
    bannerBorder: '#D97706',
    bannerText: '#78350F',
    message: 'Archivo gráfico o diseño digital · No corresponde a una fotografía de la realidad.'
  },
  documento: {
    shortPill: 'Documento',
    label: 'Documento / Esquema',
    pillBg: '#B45309',
    pillText: '#FFFFFF',
    bannerBg: '#FEF3C7',
    bannerBorder: '#D97706',
    bannerText: '#78350F',
    message: 'Documento o esquema digital · No corresponde a una fotografía escénica de la realidad.'
  }
});

/**
 * Metadatos visuales de advertencia para toda UF que no corresponda a fotografía real.
 * Retorna `null` si el origen es fotografía real.
 * @param {object|null|undefined} item
 */
export function getNonPhotoWarningMeta(item = {}) {
  if (!item) return null;
  const origin = detectContentOrigin(item);
  if (!origin.isSyntheticOrNonPhoto) return null;
  const mediaKey = NON_PHOTO_WARNING_SPECS[origin.mediaType] ? origin.mediaType : 'ilustracion';
  const spec = NON_PHOTO_WARNING_SPECS[mediaKey];
  return {
    mediaType: origin.mediaType,
    detectionSource: origin.detectionSource,
    forensicSignals: origin.forensicSignals,
    ...spec,
    shortPill: t(`integrity.${mediaKey}.shortPill`),
    label: t(`integrity.${mediaKey}.label`),
    message: t(`integrity.${mediaKey}.message`)
  };
}
