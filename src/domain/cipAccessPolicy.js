/**
 * Política Canónica de Acceso Multinivel y Licencias Criptográficas · CD CIP (Fase 0)
 *
 * - 100 % funciones puras (navegador + Node 18+ vía Web Crypto API).
 * - Sin DOM, sin red, sin almacenamiento persistente de llaves privadas.
 * - Licencias de patrocinantes (`cip-sponsor-license-v1`) firmadas con ECDSA P-256
 *   por la llave `OWNER`, verificables en < 1 ms en el Worker Edge (`$0/mes`).
 */
import {
  OWNER_PUBLIC_KEY_JWK,
  canonicalStringify,
  computeKeyId
} from './ownerGovernance.js';

export const CIP_API_VERSION = 'cip-v2-multitier';
export const CIP_LICENSE_SCHEMA = 'cip-sponsor-license-v1';

export const CIP_ROLES = Object.freeze({
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  AUDITOR: 'AUDITOR',
  SPONSOR_PRO: 'SPONSOR_PRO',
  ENTERPRISE: 'ENTERPRISE'
});

export const CIP_SPONSOR_PLANS = Object.freeze({
  SPONSOR_PRO: 'SPONSOR_PRO',
  ENTERPRISE: 'ENTERPRISE'
});

export const CIP_ALLOWED_SCOPES = Object.freeze([
  'observatory',
  'trends',
  'dossiers',
  'ai_exports'
]);

export const CIP_DEFAULT_SCOPES_BY_PLAN = Object.freeze({
  SPONSOR_PRO: Object.freeze(['observatory', 'trends', 'dossiers']),
  ENTERPRISE: Object.freeze(['observatory', 'trends', 'dossiers', 'ai_exports'])
});

export const CIP_K_MIN_UF = 5;
export const CIP_K_MIN_NODES = 3;

const SUBSCRIPTION_ID_RE = /^[A-Za-z0-9_-]{4,64}$/;
const KEY_ID_RE = /^KEY-[a-f0-9]{14}$/;
const MAX_FUTURE_SKEW_MS = 15 * 60 * 1000;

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

function normRegionToken(raw) {
  return String(raw || '').trim().slice(0, 64);
}

export function normalizeRegionList(raw) {
  const source = Array.isArray(raw)
    ? raw
    : (typeof raw === 'string' && raw.trim() ? raw.split(/[,;]+/) : []);
  const out = [];
  const seen = new Set();
  for (const entry of source) {
    const clean = normRegionToken(entry);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 32) break;
  }
  return out.length > 0 ? out : ['*'];
}

function normalizeScopes(raw, plan) {
  if (!Array.isArray(raw) || raw.length === 0) {
    return [...(CIP_DEFAULT_SCOPES_BY_PLAN[plan] || CIP_DEFAULT_SCOPES_BY_PLAN.SPONSOR_PRO)];
  }
  const allowed = new Set(CIP_ALLOWED_SCOPES);
  const out = Array.from(new Set(raw.map((s) => String(s || '').trim()).filter((s) => allowed.has(s))));
  return out.length > 0
    ? out
    : [...(CIP_DEFAULT_SCOPES_BY_PLAN[plan] || CIP_DEFAULT_SCOPES_BY_PLAN.SPONSOR_PRO)];
}

export function buildSponsorLicensePayload({
  subscriptionId,
  orgName,
  plan = 'SPONSOR_PRO',
  durationDays = 365,
  expiresAt = null,
  ownerKeyId,
  allowedRegions = ['*'],
  allowedScopes = null,
  exportQuotaMonth = null,
  issuedAt = null
} = {}) {
  const cleanSubId = String(subscriptionId || '').trim();
  if (!SUBSCRIPTION_ID_RE.test(cleanSubId)) {
    return { ok: false, error: 'invalid_subscription_id' };
  }

  const cleanOrg = String(orgName || '').trim().slice(0, 80);
  if (cleanOrg.length < 2) {
    return { ok: false, error: 'invalid_org_name' };
  }

  const cleanPlan = String(plan || '').trim().toUpperCase();
  if (!(cleanPlan in CIP_SPONSOR_PLANS)) {
    return { ok: false, error: 'invalid_sponsor_plan' };
  }

  const cleanOwnerKeyId = String(ownerKeyId || '').trim();
  if (!KEY_ID_RE.test(cleanOwnerKeyId)) {
    return { ok: false, error: 'invalid_owner_key_id' };
  }

  const issuedMs = issuedAt ? Date.parse(String(issuedAt)) : Date.now();
  if (!Number.isFinite(issuedMs)) {
    return { ok: false, error: 'invalid_issued_at' };
  }

  let expiresMs;
  if (expiresAt) {
    expiresMs = Date.parse(String(expiresAt));
    if (!Number.isFinite(expiresMs)) {
      return { ok: false, error: 'invalid_expires_at' };
    }
  } else {
    const days = Math.max(1, Math.min(3650, Math.floor(Number(durationDays) || 365)));
    expiresMs = issuedMs + days * 86400000;
  }

  if (expiresMs <= issuedMs) {
    return { ok: false, error: 'expires_before_issued' };
  }

  const defaultQuota = cleanPlan === 'ENTERPRISE' ? 250 : 30;
  const parsedQuota = exportQuotaMonth === null || exportQuotaMonth === undefined
    ? defaultQuota
    : Math.max(0, Math.min(100000, Math.floor(Number(exportQuotaMonth))));
  const safeQuota = Number.isFinite(parsedQuota) ? parsedQuota : defaultQuota;

  return {
    ok: true,
    payload: {
      schema: CIP_LICENSE_SCHEMA,
      subscriptionId: cleanSubId,
      orgName: cleanOrg,
      plan: cleanPlan,
      ownerKeyId: cleanOwnerKeyId,
      allowedRegions: normalizeRegionList(allowedRegions),
      allowedScopes: normalizeScopes(allowedScopes, cleanPlan),
      exportQuotaMonth: safeQuota,
      issuedAt: new Date(issuedMs).toISOString(),
      expiresAt: new Date(expiresMs).toISOString()
    }
  };
}

export async function signSponsorLicense(payload, privateKeyJwk) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('invalid_sponsor_license_payload');
  }
  if (!privateKeyJwk || typeof privateKeyJwk !== 'object' || !privateKeyJwk.d) {
    throw new Error('invalid_private_key_jwk');
  }
  const unsigned = { ...payload };
  delete unsigned.signature;

  const privKey = await globalThis.crypto.subtle.importKey(
    'jwk',
    privateKeyJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  const sigBuf = await globalThis.crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privKey,
    new TextEncoder().encode(canonicalStringify(unsigned))
  );
  return {
    ...unsigned,
    signature: bytesToBase64(new Uint8Array(sigBuf))
  };
}

export async function verifySponsorLicenseDocument(
  licenseDoc,
  { ownerPublicKeyJwk = OWNER_PUBLIC_KEY_JWK, nowMs = Date.now(), revokedIds = [] } = {}
) {
  if (!licenseDoc || typeof licenseDoc !== 'object' || licenseDoc.schema !== CIP_LICENSE_SCHEMA) {
    return { ok: false, code: 400, error: 'invalid_sponsor_license_schema' };
  }
  const subscriptionId = String(licenseDoc.subscriptionId || '').trim();
  if (!SUBSCRIPTION_ID_RE.test(subscriptionId)) {
    return { ok: false, code: 400, error: 'invalid_subscription_id' };
  }
  const orgName = String(licenseDoc.orgName || '').trim();
  if (orgName.length < 2 || orgName.length > 80) {
    return { ok: false, code: 400, error: 'invalid_org_name' };
  }
  const plan = String(licenseDoc.plan || '').trim().toUpperCase();
  if (!(plan in CIP_SPONSOR_PLANS)) {
    return { ok: false, code: 400, error: 'invalid_sponsor_plan' };
  }
  const signature = String(licenseDoc.signature || '').trim();
  if (!signature) {
    return { ok: false, code: 401, error: 'invalid_sponsor_license_signature' };
  }
  if (!ownerPublicKeyJwk || typeof ownerPublicKeyJwk !== 'object') {
    return { ok: false, code: 500, error: 'owner_public_key_missing' };
  }

  const expectedOwnerKeyId = await computeKeyId(ownerPublicKeyJwk);
  if (!expectedOwnerKeyId || licenseDoc.ownerKeyId !== expectedOwnerKeyId) {
    return { ok: false, code: 403, error: 'sponsor_license_wrong_owner' };
  }

  const issuedMs = Date.parse(String(licenseDoc.issuedAt || ''));
  const expiresMs = Date.parse(String(licenseDoc.expiresAt || ''));
  if (!Number.isFinite(issuedMs) || !Number.isFinite(expiresMs)) {
    return { ok: false, code: 400, error: 'invalid_license_dates' };
  }
  if (issuedMs > nowMs + MAX_FUTURE_SKEW_MS) {
    return { ok: false, code: 401, error: 'sponsor_license_future_dated' };
  }
  if (expiresMs <= nowMs) {
    return { ok: false, code: 403, error: 'sponsor_license_expired' };
  }

  const unsigned = { ...licenseDoc };
  delete unsigned.signature;

  try {
    const pubKey = await globalThis.crypto.subtle.importKey(
      'jwk',
      { kty: 'EC', crv: ownerPublicKeyJwk.crv, x: ownerPublicKeyJwk.x, y: ownerPublicKeyJwk.y, ext: true },
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const valid = await globalThis.crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pubKey,
      base64ToBytes(signature),
      new TextEncoder().encode(canonicalStringify(unsigned))
    );
    if (!valid) {
      return { ok: false, code: 401, error: 'invalid_sponsor_license_signature' };
    }
  } catch {
    return { ok: false, code: 401, error: 'invalid_sponsor_license_signature' };
  }

  const revokedSet = new Set(
    (Array.isArray(revokedIds) ? revokedIds : []).map((entry) =>
      typeof entry === 'string' ? entry.trim() : String(entry?.subscriptionId || '').trim()
    ).filter(Boolean)
  );
  if (revokedSet.has(subscriptionId)) {
    return { ok: false, code: 403, error: 'sponsor_license_revoked' };
  }

  return {
    ok: true,
    role: plan,
    license: {
      subscriptionId,
      orgName,
      plan,
      ownerKeyId: expectedOwnerKeyId,
      allowedRegions: normalizeRegionList(licenseDoc.allowedRegions),
      allowedScopes: normalizeScopes(licenseDoc.allowedScopes, plan),
      exportQuotaMonth: Math.max(0, Math.floor(Number(licenseDoc.exportQuotaMonth) || 0)),
      issuedAt: new Date(issuedMs).toISOString(),
      expiresAt: new Date(expiresMs).toISOString()
    }
  };
}

export function canRoleAccessGovernance(role) {
  return role === CIP_ROLES.OWNER;
}

export function canRoleSeeMasterCorpus(role) {
  return role === CIP_ROLES.OWNER || role === CIP_ROLES.ADMIN || role === CIP_ROLES.AUDITOR;
}

export function canRoleCaptureSnapshot(role) {
  return role === CIP_ROLES.OWNER || role === CIP_ROLES.ADMIN;
}
