/**
 * Gobernanza del Propietario JoubiPick — Centro Integrado de Pensamiento · C.I.P.
 *
 * - El propietario (farid.joubi@gmail.com) se identifica por una llave ECDSA P-256.
 *   La llave pública vive en el código; la privada solo en poder del propietario.
 * - Los parámetros de la plataforma se publican como un documento firmado (policy.json).
 *   Cada copia de la app verifica la firma antes de aplicarlos (anti-alteración y anti-retroceso).
 * - Delegados (ADMIN / AUDITOR) solo existen si el propietario los incluye en la política firmada.
 * - La sesión de gobernanza vive solo en memoria: nunca se guarda la llave privada en el navegador.
 */

export const OWNER_EMAIL = 'farid.joubi@gmail.com';

/**
 * Llave pública del propietario ({ kty, crv, x, y }).
 * Registrada: KEY-c82569283d6dc2 (farid.joubi@gmail.com).
 */
export const OWNER_PUBLIC_KEY_JWK = Object.freeze({
  kty: 'EC',
  crv: 'P-256',
  x: '7cRglT7d_2iXQPBgR9AS02OV1Kb7cqT2nuIufGwfN-s',
  y: 'UMZJDvh4bxIY3kWmIZOBjE7SiYVEUpilPAQ6_NQ1PbI'
});

export const SIGNED_POLICY_STORAGE_KEY = 'joubipick_signed_policy_v1';
export const POLICY_SCHEMA = 'joubipick-policy-v1';
export const KEY_FILE_SCHEMA = 'joubipick-governance-key-v1';

export const DEFAULT_PLATFORM_POLICY = Object.freeze({
  inactivityDays: 30,
  reposeDays: 90,
  minValidUfPE: 50,
  minValidUfPP: 80,
  referralsRequiredPE: 3,
  referralMinValidUf: 5,
  prizeEscrowMoneyOnly: true,
  withdrawMinUsdt: 20,
  protectedFloorMinPct: 20,
  protectedFloorMaxPct: 80,
  billboardDefaultFreqSec: 5,
  peopleLocalShieldRadiusKm: 50,
  blockMinorsInUfi: true,
  delegates: []
});

import { t } from '../i18n/index.js';

export const POLICY_PARAM_SPECS = Object.freeze([
  Object.freeze({ key: 'inactivityDays', get label() { return t('gov.param.inactivityDays'); }, min: 1, max: 365, step: 1, get unit() { return t('gov.unit.days'); } }),
  Object.freeze({ key: 'reposeDays', get label() { return t('gov.param.reposeDays'); }, min: 1, max: 730, step: 1, get unit() { return t('gov.unit.days'); } }),
  Object.freeze({ key: 'minValidUfPE', get label() { return t('gov.param.minValidUfPE'); }, min: 0, max: 1000, step: 1, unit: 'UF' }),
  Object.freeze({ key: 'minValidUfPP', get label() { return t('gov.param.minValidUfPP'); }, min: 0, max: 5000, step: 1, unit: 'UF' }),
  Object.freeze({ key: 'referralsRequiredPE', get label() { return t('gov.param.referralsRequiredPE'); }, min: 0, max: 100, step: 1, get unit() { return t('gov.unit.invitees'); } }),
  Object.freeze({ key: 'referralMinValidUf', get label() { return t('gov.param.referralMinValidUf'); }, min: 0, max: 200, step: 1, unit: 'UF' }),
  Object.freeze({ key: 'withdrawMinUsdt', get label() { return t('gov.param.withdrawMinUsdt'); }, min: 0, max: 10000, step: 1, unit: 'USDT' }),
  Object.freeze({ key: 'protectedFloorMinPct', get label() { return t('gov.param.protectedFloorMinPct'); }, min: 0, max: 100, step: 1, unit: '%' }),
  Object.freeze({ key: 'protectedFloorMaxPct', get label() { return t('gov.param.protectedFloorMaxPct'); }, min: 0, max: 100, step: 1, unit: '%' }),
  Object.freeze({ key: 'billboardDefaultFreqSec', get label() { return t('gov.param.billboardDefaultFreqSec'); }, min: 3, max: 60, step: 1, unit: 's' }),
  Object.freeze({ key: 'peopleLocalShieldRadiusKm', get label() { return t('gov.param.peopleLocalShieldRadiusKm'); }, min: 0, max: 500, step: 5, unit: 'km' }),
  Object.freeze({ key: 'prizeEscrowMoneyOnly', get label() { return t('gov.param.prizeEscrowMoneyOnly'); }, type: 'boolean' }),
  Object.freeze({ key: 'blockMinorsInUfi', get label() { return t('gov.param.blockMinorsInUfi'); }, type: 'boolean' })
]);

export const GOVERNANCE_SESSION_ROLES = Object.freeze({ OWNER: 'OWNER', ADMIN: 'ADMIN', AUDITOR: 'AUDITOR' });

let _session = null;
let _activeSigned = null;
let _activeLoadedFromCache = false;

/* ---------------- utilidades ---------------- */

export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(',')}]`;
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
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

async function sha256Hex(text) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function normalizePublicJwk(jwk) {
  if (!jwk || typeof jwk !== 'object') return null;
  const crv = String(jwk.crv || '');
  const x = String(jwk.x || '');
  const y = String(jwk.y || '');
  if (crv !== 'P-256' || !x || !y) return null;
  return { kty: 'EC', crv, x, y };
}

function samePublicKey(a, b) {
  const na = normalizePublicJwk(a);
  const nb = normalizePublicJwk(b);
  return Boolean(na && nb && na.x === nb.x && na.y === nb.y && na.crv === nb.crv);
}

export async function computeKeyId(publicJwk) {
  const n = normalizePublicJwk(publicJwk);
  if (!n) return null;
  const h = await sha256Hex(canonicalStringify({ crv: n.crv, x: n.x, y: n.y }));
  return `KEY-${h.slice(0, 14)}`;
}

async function importPublic(jwk) {
  return globalThis.crypto.subtle.importKey('jwk', { ...normalizePublicJwk(jwk), ext: true }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
}

async function importPrivate(jwk) {
  return globalThis.crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
}

async function signText(privateKey, text) {
  const sig = await globalThis.crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, new TextEncoder().encode(text));
  return bytesToBase64(new Uint8Array(sig));
}

async function verifyText(publicJwk, text, signatureB64) {
  try {
    const key = await importPublic(publicJwk);
    return await globalThis.crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      key,
      base64ToBytes(String(signatureB64 || '')),
      new TextEncoder().encode(text)
    );
  } catch {
    return false;
  }
}

export function isGovernanceDevOverrideAllowed() {
  if (typeof window === 'undefined') return true;
  try {
    return Boolean(import.meta.env && import.meta.env.DEV === true);
  } catch {
    return false;
  }
}

/* ---------------- llaves ---------------- */

export async function generateGovernanceKeyFile({ kind = 'owner', label = '' } = {}) {
  const normKind = kind === 'delegate' ? 'delegate' : 'owner';
  const pair = await globalThis.crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const [pubRaw, privateKeyJwk] = await Promise.all([
    globalThis.crypto.subtle.exportKey('jwk', pair.publicKey),
    globalThis.crypto.subtle.exportKey('jwk', pair.privateKey)
  ]);
  const publicKeyJwk = normalizePublicJwk(pubRaw);
  const keyId = await computeKeyId(publicKeyJwk);
  return {
    schema: KEY_FILE_SCHEMA,
    kind: normKind,
    label: String(label || (normKind === 'owner' ? 'Propietario JoubiPick' : 'Delegado JoubiPick')).slice(0, 60),
    email: normKind === 'owner' ? OWNER_EMAIL : null,
    keyId,
    publicKeyJwk,
    privateKeyJwk,
    createdAt: new Date().toISOString(),
    warning: t('gov.keyWarning')
  };
}

export function buildPublicKeyShare(keyFile) {
  return JSON.stringify({ kind: keyFile?.kind || 'owner', keyId: keyFile?.keyId || null, publicKeyJwk: normalizePublicJwk(keyFile?.publicKeyJwk) }, null, 2);
}

export async function unlockGovernanceWithKeyFile(fileObj, { ownerPublicKeyJwk = OWNER_PUBLIC_KEY_JWK, policyParams } = {}) {
  if (!fileObj || typeof fileObj !== 'object' || fileObj.schema !== KEY_FILE_SCHEMA) {
    return { ok: false, error: t('gov.err.notKeyFile') };
  }
  const pub = normalizePublicJwk(fileObj.publicKeyJwk);
  const priv = fileObj.privateKeyJwk;
  if (!pub || !priv || !priv.d) return { ok: false, error: t('gov.err.keyIncomplete') };
  if (!samePublicKey(pub, priv)) return { ok: false, error: t('gov.err.keyMismatch') };

  let role = null;
  let label = String(fileObj.label || '');
  if (ownerPublicKeyJwk && samePublicKey(pub, ownerPublicKeyJwk)) {
    role = GOVERNANCE_SESSION_ROLES.OWNER;
    label = label || t('gov.roleOwner');
  } else {
    const params = policyParams || getActivePolicy({ ownerPublicKeyJwk }).params;
    const delegates = Array.isArray(params?.delegates) ? params.delegates : [];
    const match = delegates.find((d) => samePublicKey(d?.publicKeyJwk, pub));
    if (match && (match.role === 'ADMIN' || match.role === 'AUDITOR')) {
      role = match.role;
      label = match.label || label || t('gov.roleDelegate');
    }
  }
  if (!role) {
    return {
      ok: false,
      error: ownerPublicKeyJwk
        ? t('gov.err.keyUnauthorized')
        : t('gov.err.ownerNotRegistered')
    };
  }

  try {
    const privateKey = await importPrivate(priv);
    const challenge = `joubipick:challenge:${Date.now()}:${Math.random()}`;
    const sig = await signText(privateKey, challenge);
    const valid = await verifyText(pub, challenge, sig);
    if (!valid) return { ok: false, error: t('gov.err.keyCryptoFailed') };
    const keyId = await computeKeyId(pub);
    _session = { role, keyId, label, privateKey };
    return { ok: true, role, keyId, label };
  } catch {
    return { ok: false, error: t('gov.err.keyReadFailed') };
  }
}

export function getGovernanceSession() {
  if (!_session) return null;
  return { role: _session.role, keyId: _session.keyId, label: _session.label };
}

export function isOwnerSessionActive() {
  return _session?.role === GOVERNANCE_SESSION_ROLES.OWNER;
}

export function lockGovernanceSession() {
  _session = null;
}

export async function signGovernanceAction(actionPayload = {}) {
  if (!_session || (_session.role !== GOVERNANCE_SESSION_ROLES.OWNER && _session.role !== GOVERNANCE_SESSION_ROLES.ADMIN)) {
    return { ok: false, error: t('gov.err.ownerOrAdminRequired') };
  }
  if (!actionPayload || typeof actionPayload !== 'object') {
    return { ok: false, error: t('gov.err.invalidAction') };
  }
  const envelope = {
    ...actionPayload,
    signerRole: _session.role,
    signerKeyId: _session.keyId,
    issuedAt: new Date().toISOString()
  };
  const signature = await signText(_session.privateKey, canonicalStringify(envelope));
  return { ok: true, envelope, signature };
}

/* ---------------- política firmada ---------------- */

function sanitizeDelegates(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((d) => ({
      label: String(d?.label || 'Delegado').slice(0, 60),
      role: d?.role === 'AUDITOR' ? 'AUDITOR' : 'ADMIN',
      keyId: d?.keyId ? String(d.keyId) : null,
      publicKeyJwk: normalizePublicJwk(d?.publicKeyJwk)
    }))
    .filter((d) => d.publicKeyJwk);
}

export function sanitizePolicyParams(params = {}) {
  const out = { ...DEFAULT_PLATFORM_POLICY };
  for (const spec of POLICY_PARAM_SPECS) {
    if (!(spec.key in (params || {}))) continue;
    if (spec.type === 'boolean') {
      out[spec.key] = Boolean(params[spec.key]);
    } else {
      const n = Number(params[spec.key]);
      if (Number.isFinite(n)) out[spec.key] = Math.min(spec.max, Math.max(spec.min, n));
    }
  }
  out.delegates = sanitizeDelegates(params?.delegates);
  return out;
}

function policySigningPayload(doc) {
  const payload = { ...doc };
  delete payload.signature;
  return canonicalStringify(payload);
}

export async function signPlatformPolicy(params, { version = 1 } = {}) {
  if (!isOwnerSessionActive()) {
    return { ok: false, error: t('gov.err.onlyOwnerCanSign') };
  }
  const doc = {
    schema: POLICY_SCHEMA,
    version: Math.max(1, Math.floor(Number(version) || 1)),
    issuedAt: new Date().toISOString(),
    ownerEmail: OWNER_EMAIL,
    ownerKeyId: _session.keyId,
    params: sanitizePolicyParams(params)
  };
  doc.signature = await signText(_session.privateKey, policySigningPayload(doc));
  return { ok: true, doc };
}

export async function verifyPlatformPolicy(doc, ownerPublicKeyJwk = OWNER_PUBLIC_KEY_JWK) {
  if (!ownerPublicKeyJwk) return { ok: false, error: t('gov.err.ownerKeyMissing') };
  if (!doc || typeof doc !== 'object' || doc.schema !== POLICY_SCHEMA) return { ok: false, error: t('gov.err.invalidPolicyDoc') };
  const ownerKeyId = await computeKeyId(ownerPublicKeyJwk);
  if (doc.ownerKeyId !== ownerKeyId) return { ok: false, error: t('gov.err.policyWrongOwner') };
  const valid = await verifyText(ownerPublicKeyJwk, policySigningPayload(doc), doc.signature);
  return valid ? { ok: true } : { ok: false, error: t('gov.err.policyInvalidSig') };
}

function readCachedPolicy() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = JSON.parse(localStorage.getItem(SIGNED_POLICY_STORAGE_KEY) || 'null');
    return raw && typeof raw === 'object' ? raw : null;
  } catch {
    return null;
  }
}

function writeCachedPolicy(doc) {
  try {
    if (typeof localStorage === 'undefined') return;
    if (doc) localStorage.setItem(SIGNED_POLICY_STORAGE_KEY, JSON.stringify(doc));
    else if (typeof localStorage.removeItem === 'function') localStorage.removeItem(SIGNED_POLICY_STORAGE_KEY);
    else localStorage.setItem(SIGNED_POLICY_STORAGE_KEY, 'null');
  } catch {}
}

export async function applySignedPolicy(doc, { ownerPublicKeyJwk = OWNER_PUBLIC_KEY_JWK } = {}) {
  const check = await verifyPlatformPolicy(doc, ownerPublicKeyJwk);
  if (!check.ok) return check;
  const currentVersion = Number(_activeSigned?.version || 0);
  if (Number(doc.version) < currentVersion) {
    return { ok: false, error: t('gov.err.versionRejected', { incoming: doc.version, current: currentVersion }) };
  }
  _activeSigned = doc;
  _activeLoadedFromCache = true;
  writeCachedPolicy(doc);
  return { ok: true, version: doc.version };
}

let _cachedParamsRef = Symbol('uninitialized');
let _cachedParamsVal = null;

function getCachedSanitizedParams() {
  if (_cachedParamsRef !== _activeSigned || !_cachedParamsVal) {
    _cachedParamsRef = _activeSigned;
    _cachedParamsVal = sanitizePolicyParams(_activeSigned ? _activeSigned.params : {});
  }
  return _cachedParamsVal;
}

export function getActivePolicy() {
  const cached = getCachedSanitizedParams();
  if (_activeSigned) {
    return {
      params: { ...cached },
      version: Number(_activeSigned.version || 0),
      source: 'signed',
      issuedAt: _activeSigned.issuedAt || null
    };
  }
  return { params: { ...cached }, version: 0, source: 'default', issuedAt: null };
}

export function getPolicyParam(key) {
  return getCachedSanitizedParams()[key];
}

export async function loadPlatformPolicy({ url = './policy.json', fetchImpl = globalThis.fetch, ownerPublicKeyJwk = OWNER_PUBLIC_KEY_JWK } = {}) {
  if (!_activeLoadedFromCache) {
    _activeLoadedFromCache = true;
    const cached = readCachedPolicy();
    if (cached) {
      const check = await verifyPlatformPolicy(cached, ownerPublicKeyJwk);
      if (check.ok) _activeSigned = cached;
      else writeCachedPolicy(null);
    }
  }
  if (typeof fetchImpl === 'function' && ownerPublicKeyJwk) {
    try {
      const res = await fetchImpl(url, { cache: 'no-store' });
      if (res && res.ok) {
        const doc = await res.json();
        await applySignedPolicy(doc, { ownerPublicKeyJwk });
      }
    } catch {
      // sin red o sin policy.json publicado: se mantiene la política activa
    }
  }
  return getActivePolicy();
}

export function buildPolicyDownloadJson(doc) {
  return JSON.stringify(doc, null, 2);
}

/** Solo para pruebas: reinicia el estado en memoria. */
export function __resetGovernanceStateForTests() {
  _session = null;
  _activeSigned = null;
  _activeLoadedFromCache = false;
}
