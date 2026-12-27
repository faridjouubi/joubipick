/**
 * Identidad Determinística (H_orig SHA-256), Huella Perceptual (H_perc dHash 64-bit),
 * Detección de Copias Idénticas / Derivadas Recomprimidas / Conjuntos de Ráfagas
 * y Selección Automática de Representante — JoubiPick Fase 1.
 */

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

/**
 * Calcula la huella exacta SHA-256 hex (`H_orig`) de un archivo o buffer.
 * Compatible con navegador (Web Crypto API) y Node.js (`node:crypto`).
 */
export async function computeFileHash(input) {
  let bytes;
  if (typeof Blob !== 'undefined' && input instanceof Blob) {
    bytes = new Uint8Array(await input.arrayBuffer());
  } else if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input);
  } else if (ArrayBuffer.isView(input)) {
    bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  } else if (typeof input === 'string') {
    bytes = new TextEncoder().encode(input);
  } else {
    throw new TypeError('computeFileHash requiere File, Blob, ArrayBuffer, TypedArray o string');
  }

  if (globalThis.crypto?.subtle?.digest) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return bytesToHex(new Uint8Array(digest));
  }

  // Fallback para Node.js sin crypto.subtle (por seguridad en tests antiguos)
  const { createHash } = await import('node:crypto');
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Deriva un IDU determinístico a partir de la huella exacta `H_orig`.
 * Mismo archivo = mismo IDU en cualquier dispositivo.
 */
export function deriveDeterministicIdu(fileHashHex) {
  const clean = String(fileHashHex || '').trim().toLowerCase().replace(/[^0-9a-f]/g, '');
  if (clean.length < 16) {
    throw new Error('Huella SHA-256 inválida para derivar IDU determinístico');
  }
  return `IDU-SHA-${clean.slice(0, 16)}`;
}

/**
 * Calcula huella perceptual dHash 64-bit (16 dígitos hex) a partir de una matriz RGBA de 9x8.
 * Es resistente a cambios de nombre, redimensionado y recompresión moderada.
 */
export function computePerceptualHashFromRgba(rgba, width = 9, height = 8) {
  if (!rgba || width < 9 || height < 8) return null;
  const lum = new Float32Array(9 * 8);
  for (let y = 0; y < 8; y++) {
    const srcY = Math.min(height - 1, Math.floor((y * height) / 8));
    for (let x = 0; x < 9; x++) {
      const srcX = Math.min(width - 1, Math.floor((x * width) / 9));
      const idx = (srcY * width + srcX) * 4;
      lum[y * 9 + x] = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
    }
  }
  let hex = '';
  let nibble = 0;
  let bitCount = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const bit = lum[y * 9 + x] > lum[y * 9 + x + 1] ? 1 : 0;
      nibble = (nibble << 1) | bit;
      bitCount++;
      if (bitCount === 4) {
        hex += nibble.toString(16);
        nibble = 0;
        bitCount = 0;
      }
    }
  }
  return hex;
}

/**
 * Calcula la huella perceptual (`H_perc`) en navegador desde un HTMLImageElement o HTMLCanvasElement.
 */
export function computePerceptualHashFromImage(imgOrCanvas) {
  try {
    if (typeof document === 'undefined' || !imgOrCanvas) return null;
    const c = document.createElement('canvas');
    c.width = 9;
    c.height = 8;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(imgOrCanvas, 0, 0, 9, 8);
    const { data } = ctx.getImageData(0, 0, 9, 8);
    return computePerceptualHashFromRgba(data, 9, 8);
  } catch {
    return null;
  }
}

/**
 * Distancia de Hamming entre dos hashes hexadecimales de 64 bits (0 = idénticos, 64 = opuestos).
 */
export function hammingDistanceHex64(hashA, hashB) {
  const a = String(hashA || '').trim().toLowerCase();
  const b = String(hashB || '').trim().toLowerCase();
  if (a.length !== 16 || b.length !== 16) return Infinity;
  let dist = 0;
  for (let i = 0; i < 16; i++) {
    const xor = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    if (Number.isNaN(xor)) return Infinity;
    // Popcount de 4 bits
    dist += ((xor & 1) + ((xor >> 1) & 1) + ((xor >> 2) & 1) + ((xor >> 3) & 1));
  }
  return dist;
}

function parseTimestampMs(item) {
  const raw = item?.capturedAt || item?.sourceMetadata?.capturedOrIngestedDate || item?.createdAt || null;
  if (!raw) return null;
  const ms = Date.parse(String(raw));
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Clasifica una foto entrante frente a los registros existentes:
 * - `identical_copy`: misma huella exacta `H_orig` -> un solo IDU, agrega ubicación.
 * - `recompressed_derivative`: mismo autor + `hamming <= 5` -> derivada no vendible bajo el original.
 * - `external_copy_conflict`: otro autor + (`H_orig` igual o `hamming <= 5`) -> prevalece primer registro.
 * - `burst_series`: mismo autor + `6 <= hamming <= 12` (y cercanía temporal si aplica) -> conjunto de ráfaga.
 * - `unique`: foto independiente.
 */
function isSameOwner(exItem, candOwner, ownNodeId = null) {
  const exOwner = String(exItem?.ownerId || exItem?.nodeId || exItem?.authorId || 'local').trim();
  if (exOwner === candOwner) return true;
  const candIsSelf = candOwner === 'local' || (ownNodeId && candOwner === ownNodeId);
  const exIsSelf = Boolean(exItem?.isUserUpload) || exOwner === 'local' || (ownNodeId && exOwner === ownNodeId);
  return candIsSelf && exIsSelf;
}

export function shouldPromotePhotoQuality(existingItem, candidateInfo = {}) {
  if (!existingItem || typeof existingItem !== 'object') {
    return { promote: false, reason: 'keep_existing' };
  }
  const exSrc = existingItem.sourceMetadata || {};
  const exName = exSrc.originalFilename || existingItem.title || '';
  const exIsWhatsApp = /(?:[-_]WA\d{3,}|^whatsapp|^img_\d{8}_wa)/i.test(String(exName));
  if (candidateInfo.isWhatsApp === true && !exIsWhatsApp) {
    return { promote: false, reason: 'whatsapp_candidate' };
  }

  const exW = Number(existingItem.technicalBreakdown?.width || existingItem.baseW || 0);
  const exH = Number(existingItem.technicalBreakdown?.height || existingItem.baseH || 0);
  const exPixels = (exW > 0 && exH > 0) ? exW * exH : 0;

  const candW = Number(candidateInfo.width || 0);
  const candH = Number(candidateInfo.height || 0);
  const candPixels = (candW > 0 && candH > 0) ? candW * candH : 0;

  const exTech = Number(existingItem.dimensions?.tecnica ?? 0);
  const candTech = Number(candidateInfo.tecnica ?? 0);
  const exHasExifGps = String(existingItem.geografia?.macro?.source || '') === 'exif_imagen';
  const candHasExifGps = Boolean(candidateInfo.hasExifGps);

  if (exPixels > 0 && candPixels >= exPixels * 1.35) {
    return { promote: true, reason: 'higher_resolution' };
  }
  if (candHasExifGps && !exHasExifGps && (exPixels === 0 || candPixels >= exPixels * 0.9)) {
    return { promote: true, reason: 'exif_gps_upgrade' };
  }
  if (candTech >= exTech + 0.12 && (exPixels === 0 || candPixels >= exPixels * 0.95)) {
    return { promote: true, reason: 'higher_technical_quality' };
  }
  return { promote: false, reason: 'keep_existing' };
}

export function classifyDuplicateOrBurst(candidate, existingItems = [], {
  derivativeMaxHamming = 5,
  burstMaxHamming = 12,
  burstMaxDeltaMs = 15 * 60 * 1000,
  ownNodeId = null
} = {}) {
  const candHash = String(candidate?.fileHash || candidate?.sourceMetadata?.fileHash || '').toLowerCase();
  const candPerc = String(candidate?.perceptualHash || candidate?.sourceMetadata?.perceptualHash || '').toLowerCase();
  const candOwner = String(candidate?.ownerId || candidate?.authorId || ownNodeId || 'local').trim();
  const candTs = parseTimestampMs(candidate);

  // 1. Coincidencia exacta por huella SHA-256 (H_orig)
  if (candHash) {
    for (const ex of existingItems) {
      const exHash = String(ex?.fileHash || ex?.sourceMetadata?.fileHash || '').toLowerCase();
      if (exHash && exHash === candHash) {
        if (!isSameOwner(ex, candOwner, ownNodeId)) {
          return { kind: 'external_copy_conflict', match: ex, hamming: 0 };
        }
        return { kind: 'identical_copy', match: ex, hamming: 0 };
      }
    }
  }

  // 2. Coincidencia perceptual (H_perc)
  if (candPerc && candPerc.length === 16) {
    let bestDerivative = null;
    let bestExternal = null;
    let bestBurst = null;

    for (const ex of existingItems) {
      if (ex?.isDerivative) continue;
      const exPerc = String(ex?.perceptualHash || ex?.sourceMetadata?.perceptualHash || '').toLowerCase();
      if (!exPerc || exPerc.length !== 16) continue;

      const dist = hammingDistanceHex64(candPerc, exPerc);
      const sameOwner = isSameOwner(ex, candOwner, ownNodeId);

      if (dist <= derivativeMaxHamming) {
        if (!sameOwner) {
          if (!bestExternal || dist < bestExternal.hamming) {
            bestExternal = { kind: 'external_copy_conflict', match: ex, hamming: dist };
          }
        } else if (!bestDerivative || dist < bestDerivative.hamming) {
          bestDerivative = { kind: 'recompressed_derivative', match: ex, hamming: dist };
        }
      } else if (dist <= burstMaxHamming && sameOwner) {
        const exTs = parseTimestampMs(ex);
        const withinTime = (candTs === null || exTs === null) ? true : Math.abs(candTs - exTs) <= burstMaxDeltaMs;
        if (withinTime && (!bestBurst || dist < bestBurst.hamming)) {
          bestBurst = { kind: 'burst_series', match: ex, hamming: dist };
        }
      }
    }

    if (bestExternal) return bestExternal;
    if (bestDerivative) return bestDerivative;
    if (bestBurst) return bestBurst;
  }

  return { kind: 'unique', match: null, hamming: Infinity };
}

/**
 * Regla fija oficial para elegir la representante de un conjunto de ráfagas:
 * 1) Mayor puntuación técnica (`dimensions.tecnica`)
 * 2) Más antigua (`capturedAt` / `capturedOrIngestedDate` / `createdAt`)
 * 3) Menor `id` lexicográfico
 * Excluye automáticamente fotos retiradas o vendidas en exclusiva.
 */
export function selectBurstRepresentative(items = []) {
  const eligible = items.filter((it) => {
    if (!it || it.isDerivative) return false;
    if (it.exclusiveSold || it.retired) return false;
    if (it.controlState === 'retirado_anonimizado' || it.controlState === 'cuarentena_judicial') return false;
    return true;
  });
  if (eligible.length === 0) return null;

  const sorted = [...eligible].sort((a, b) => {
    const techA = Number(a?.dimensions?.tecnica ?? 0);
    const techB = Number(b?.dimensions?.tecnica ?? 0);
    if (Math.abs(techB - techA) > 1e-6) return techB - techA;

    const tsA = parseTimestampMs(a) ?? Number.MAX_SAFE_INTEGER;
    const tsB = parseTimestampMs(b) ?? Number.MAX_SAFE_INTEGER;
    if (tsA !== tsB) return tsA - tsB;

    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });

  return sorted[0];
}

/**
 * Colapsa un catálogo para el mosaico:
 * - Excluye copias derivadas (`isDerivative`).
 * - De cada conjunto de ráfagas (`burstGroupId`), deja únicamente 1 foto representante
 *   elegida por `selectBurstRepresentative`, conservando `_burstCount` y `_burstMemberIds`
 *   para acceder a todas las fotos del conjunto con venta individual por ID.
 */
export function applyBurstCollapseForMosaic(items = []) {
  const groups = new Map();
  const singles = [];

  for (const it of items) {
    if (!it || it.isDerivative) continue;
    const gid = it.burstGroupId || it.sourceMetadata?.burstGroupId || null;
    if (!gid) {
      singles.push(it);
      continue;
    }
    if (!groups.has(gid)) groups.set(gid, []);
    groups.get(gid).push(it);
  }

  const chosenByGroup = new Map();
  for (const [gid, members] of groups.entries()) {
    const rep = selectBurstRepresentative(members);
    if (rep) {
      chosenByGroup.set(gid, {
        rep,
        count: members.length,
        memberIds: members.map((m) => m.id)
      });
    }
  }

  const emittedGroups = new Set();
  const out = [];
  for (const it of items) {
    if (!it || it.isDerivative) continue;
    const gid = it.burstGroupId || it.sourceMetadata?.burstGroupId || null;
    if (!gid) {
      out.push(it);
      continue;
    }
    if (emittedGroups.has(gid)) continue;
    const entry = chosenByGroup.get(gid);
    if (!entry) continue;
    emittedGroups.add(gid);
    if (entry.count > 1) {
      entry.rep._burstCount = entry.count;
      entry.rep._burstMemberIds = entry.memberIds;
    }
    out.push(entry.rep);
  }
  return out;
}
