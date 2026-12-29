/**
 * Ficha JSON Portable Firmada y Versionada — JoubiPick Fase 2.
 * Usa Web Crypto API (ECDSA P-256 + SHA-256), compatible con navegador y Node 18+.
 * Mantiene privacidad por diseño (`geoExact: null`) e identidad seudónima del nodo.
 */

const NODE_KEY_STORAGE = 'joubipick_node_identity_v1';

function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}

function bytesToBase64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64) {
  if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, '0');
  return out;
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return bytesToHex(new Uint8Array(digest));
}

export async function generateNodeKeyPair() {
  const pair = await globalThis.crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const [publicKeyJwk, privateKeyJwk] = await Promise.all([
    globalThis.crypto.subtle.exportKey('jwk', pair.publicKey),
    globalThis.crypto.subtle.exportKey('jwk', pair.privateKey)
  ]);
  const pubHash = await sha256Hex(canonicalStringify({ x: publicKeyJwk.x, y: publicKeyJwk.y, crv: publicKeyJwk.crv }));
  return {
    nodeId: `NODE-${pubHash.slice(0, 14)}`,
    publicKeyJwk,
    privateKeyJwk,
    createdAt: new Date().toISOString()
  };
}

export async function getOrCreateLocalNodeIdentity() {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(NODE_KEY_STORAGE);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.nodeId && parsed?.publicKeyJwk && parsed?.privateKeyJwk) {
          return parsed;
        }
      }
      const created = await generateNodeKeyPair();
      localStorage.setItem(NODE_KEY_STORAGE, JSON.stringify(created));
      return created;
    }
  } catch {
    // Fallback efímero en entornos sin localStorage
  }
  return generateNodeKeyPair();
}

import { detectContainsPeople, DIFFUSION_SCOPES } from '../domain/ufiPrivacyPolicy.js';
import { normalizeNodeId, getStoredReferrerNodeId } from '../domain/referrals.js';

export const PORTABLE_FICHA_METADATA_VERSION = 4;

function pickSafeSourceMetadata(raw, item = null) {
  if (!raw || typeof raw !== 'object') {
    if (item && detectContainsPeople(item)) return { containsPeople: true };
    return null;
  }
  const out = {};
  const strKeys = ['capturedOrIngestedDate', 'exifDateTimeOriginal', 'dateOrigin', 'aiAnalyzedAt', 'aiModel', 'aiDescription', 'mediaType', 'sourceChannel', 'eventId'];
  for (const k of strKeys) {
    if (typeof raw[k] === 'string' && raw[k].trim()) {
      out[k] = k === 'aiDescription' ? raw[k].trim().slice(0, 600) : raw[k].trim().slice(0, 120);
    }
  }
  if (Array.isArray(raw.aiIndustries) && raw.aiIndustries.length > 0) {
    out.aiIndustries = raw.aiIndustries.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 64)).slice(0, 12);
  }
  if (Array.isArray(raw.forensicSignals) && raw.forensicSignals.length > 0) {
    out.forensicSignals = raw.forensicSignals.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 64)).slice(0, 12);
  }
  if (Array.isArray(raw.englishTags) && raw.englishTags.length > 0) {
    out.englishTags = raw.englishTags.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().slice(0, 40)).slice(0, 30);
  }
  if (raw.containsMinor === true) out.containsMinor = true;
  if (raw.containsPeople === true || (item && detectContainsPeople(item))) out.containsPeople = true;
  if (raw.isSensitiveDocument === true) out.isSensitiveDocument = true;
  if (raw.isExplicitOrGraphic === true) out.isExplicitOrGraphic = true;
  if (raw.safetyBlocked === true) out.safetyBlocked = true;
  if (raw.hasThirdPartyWatermark === true) out.hasThirdPartyWatermark = true;
  if (raw.fromCamera === true) {
    out.fromCamera = true;
    out.isPostInstallCapture = raw.isPostInstallCapture !== false;
  } else if (raw.isPostInstallCapture === true) {
    out.isPostInstallCapture = true;
  }
  const capturedMs = Number(raw.capturedTimestampMs);
  if (Number.isFinite(capturedMs) && capturedMs > 0) out.capturedTimestampMs = capturedMs;
  return Object.keys(out).length > 0 ? out : null;
}

export function buildPortableFicha(item, { nodeId = 'NODE-anonymous', version = 1, prevFichaHash = null, referredByNodeId } = {}) {
  const vf = Number(item?.vfUsd ?? item?.jpk ?? item?.priceUSDT ?? 0);
  const exclusiveLocked = Boolean(item?.exclusiveLocked || item?.hasPriorNonExclusiveSale || item?.exclusiveSold);
  const rawLic = item?.licenses || {};
  const safeSourceMeta = pickSafeSourceMetadata(item?.sourceMetadata, item);
  const opond = Number(item?.dimensions?.control ?? item?.dimensions?.opond ?? item?.dimensions?.otra ?? 0);
  const omegaVal = Number(item?.omega ?? 0);
  const isAvailable = item?.available !== false && opond <= 0.5 && omegaVal > 0 && !safeSourceMeta?.isSensitiveDocument;
  const rawRef = referredByNodeId !== undefined
    ? referredByNodeId
    : (item?.referredByNodeId ?? getStoredReferrerNodeId(nodeId));
  const normNodeId = normalizeNodeId(nodeId);
  const normRef = normalizeNodeId(rawRef);
  const safeRef = normRef && (!normNodeId || normRef !== normNodeId) ? normRef : null;

  return {
    schema: 'joubipick-ficha-v2',
    metaVersion: PORTABLE_FICHA_METADATA_VERSION,
    developedBy: 'Centro Integrado de Pensamiento · C.I.P.',
    version: Math.max(1, Number(version) || 1),
    prevFichaHash: prevFichaHash || null,
    issuedAt: new Date().toISOString(),
    createdAt: item?.createdAt || null,
    nodeId,
    ...(safeRef ? { referredByNodeId: safeRef } : {}),
    idu: item?.id || item?.iduId || null,
    fileHash: item?.fileHash || item?.sourceMetadata?.fileHash || null,
    perceptualHash: item?.perceptualHash || item?.sourceMetadata?.perceptualHash || null,
    burstGroupId: item?.burstGroupId || item?.sourceMetadata?.burstGroupId || null,
    title: item?.title || item?.id || 'UF',
    aspect: Number.isFinite(Number(item?.aspect)) ? Number(item.aspect) : null,
    baseW: Number(item?.baseW) > 0 ? Number(item.baseW) : null,
    baseH: Number(item?.baseH) > 0 ? Number(item.baseH) : null,
    technicalCapApplied: Boolean(item?.technicalCapApplied),
    technicalBreakdown: item?.technicalBreakdown && typeof item.technicalBreakdown === 'object'
      ? { ...item.technicalBreakdown }
      : null,
    dimensions: item?.dimensions || {},
    omega: omegaVal,
    available: isAvailable,
    jpk: Number((item?.jpk ?? vf).toFixed(4)),
    vfUsd: Number(vf.toFixed(4)),
    parity: '1 JPK = 1 USDT = 1 USDC',
    exclusiveLocked,
    diffusionSettings: {
      visibilityScope: item?.diffusionSettings?.visibilityScope || DIFFUSION_SCOPES.GLOBAL_OUT_OF_LOCALITY
    },
    licenses: {
      contemplativa: {
        available: !item?.exclusiveSold,
        phi: 0.005,
        priceJpk: Number(rawLic.contemplativa?.priceUsd ?? (vf * 0.005).toFixed(4))
      },
      parcial: {
        available: !item?.exclusiveSold,
        phi: 0.09,
        priceJpk: Number(rawLic.parcial?.priceUsd ?? (vf * 0.09).toFixed(4))
      },
      total: {
        available: !exclusiveLocked,
        phi: 1.0,
        priceJpk: Number(rawLic.total?.priceUsd ?? vf.toFixed(4))
      }
    },
    tags: Array.isArray(item?.tags) ? item.tags : [],
    atomicTagsByDimension: item?.atomicTagsByDimension && typeof item.atomicTagsByDimension === 'object'
      ? item.atomicTagsByDimension
      : null,
    sourceMetadata: safeSourceMeta,
    geografia: item?.geografia ? { ...item.geografia, geoExact: null } : { macro: {}, geoExact: null },
    reservedData: { geoExact: null },
    thumbnailUrl: item?.thumbnailUrl || item?.mediaUrl || null
  };
}

export async function signPortableFicha(ficha, nodeIdentity) {
  const payload = { ...ficha };
  delete payload.fichaHash;
  delete payload.signature;
  delete payload.publicKeyJwk;

  const canonical = canonicalStringify(payload);
  const fichaHash = await sha256Hex(canonical);

  const privKey = await globalThis.crypto.subtle.importKey(
    'jwk',
    nodeIdentity.privateKeyJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  const sigBuf = await globalThis.crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privKey,
    new TextEncoder().encode(canonical)
  );

  return {
    ...payload,
    fichaHash,
    signature: bytesToBase64(new Uint8Array(sigBuf)),
    publicKeyJwk: nodeIdentity.publicKeyJwk
  };
}

export async function verifyPortableFicha(signedFicha) {
  if (!signedFicha || typeof signedFicha !== 'object') {
    return { valid: false, reason: 'ficha_invalida' };
  }
  const { fichaHash, signature, publicKeyJwk, ...payload } = signedFicha;
  if (!fichaHash || !signature || !publicKeyJwk) {
    return { valid: false, reason: 'firma_incompleta' };
  }

  const canonical = canonicalStringify(payload);
  const expectedHash = await sha256Hex(canonical);
  if (expectedHash !== fichaHash) {
    return { valid: false, reason: 'hash_alterado' };
  }

  try {
    const pubKey = await globalThis.crypto.subtle.importKey(
      'jwk',
      publicKeyJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const ok = await globalThis.crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pubKey,
      base64ToBytes(signature),
      new TextEncoder().encode(canonical)
    );
    return ok ? { valid: true, reason: 'ok' } : { valid: false, reason: 'firma_invalida' };
  } catch {
    return { valid: false, reason: 'error_verificacion' };
  }
}

function canonicalStringifyNoUndef(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringifyNoUndef).join(',')}]`;
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringifyNoUndef(value[k])}`).join(',')}}`;
}

export async function signNodeActionPayload(payloadFields = {}, nodeIdentity = null) {
  const identity = nodeIdentity || await getOrCreateLocalNodeIdentity();
  const payload = {
    ...payloadFields,
    nodeId: identity.nodeId,
    issuedAt: new Date().toISOString()
  };
  const privKey = await globalThis.crypto.subtle.importKey(
    'jwk',
    identity.privateKeyJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  const sigBuf = await globalThis.crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privKey,
    new TextEncoder().encode(canonicalStringifyNoUndef(payload))
  );
  return {
    payload,
    signature: bytesToBase64(new Uint8Array(sigBuf)),
    publicKeyJwk: identity.publicKeyJwk
  };
}
