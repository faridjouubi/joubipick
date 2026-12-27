/**
 * Matriz central de regulación de accesos por perfil (PI / PE / PP) — Opción A (Híbrida).
 * - PI (Usuario Inicial sin verificación): cómodo para explorar, aportar UF al UFI,
 *   ver AD de sus propias fotos y comprar JPK/licencias; ocultas las herramientas operativas.
 * - PE (Usuario Especial verificado): retiros USDT/USDC, respaldo offline, compartir GP/CP,
 *   análisis AD de cualquier UF y creación/patrocinio de concursos/misiones/colecciones.
 * - PP (Usuario Profesional / Operador verificado): certificados IDU, gestión de Valla
 *   Comercial (PATROCINADO, 1–2 vallas, reportes), Nodo Índice Global UFI y Monitor de Escala.
 */

import { getGovernanceSession, isGovernanceDevOverrideAllowed } from './ownerGovernance.js';
import { evaluateProfileUpgradeEligibility } from './accountLifecycle.js';

export const PROFILE_RANK = Object.freeze({ PI: 1, PE: 2, PP: 3 });

export const PROFILE_LABELS = Object.freeze({
  PI: 'JoubiPick Inicial (PI)',
  PE: 'JoubiPick Especial (PE)',
  PP: 'JoubiPick Plus (PP)'
});

export const PROFILE_VERIFY_KEY = 'joubipick_profile_verification_v1';
export const PROFILE_TEST_MODE_KEY = 'joubipick_profile_test_mode_v1';
export const GOVERNANCE_ROLE_KEY = 'joubipick_governance_role_v1';
export const AUDITOR_KEY_HASH_KEY = 'joubipick_auditor_key_hash_v1';

export const GOVERNANCE_ROLES = Object.freeze({
  USER: 'USER',
  OWNER: 'OWNER', // Propietario (farid.joubi@gmail.com): gobierno total, solo con llave ECDSA
  ADMIN: 'ADMIN',
  AUDITOR: 'AUDITOR' // Figura máxima: acceso total en modo lectura; pasa a modo edición con clave privada
});

let _auditorEditSessionUnlocked = false;

export async function sha256HexText(secret) {
  const bytes = new TextEncoder().encode(String(secret || ''));
  if (globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  const { createHash } = await import('node:crypto');
  return createHash('sha256').update(bytes).digest('hex');
}

export function getGovernanceRole() {
  const session = getGovernanceSession();
  if (session?.role) return session.role;
  // En producción los roles solo se obtienen con llave firmada; el override local es solo para desarrollo/pruebas.
  if (!isGovernanceDevOverrideAllowed()) return GOVERNANCE_ROLES.USER;
  try {
    if (typeof localStorage === 'undefined') return GOVERNANCE_ROLES.USER;
    const raw = String(localStorage.getItem(GOVERNANCE_ROLE_KEY) || '').toUpperCase();
    if (raw === GOVERNANCE_ROLES.ADMIN || raw === GOVERNANCE_ROLES.AUDITOR) return raw;
  } catch {}
  return GOVERNANCE_ROLES.USER;
}

export function setGovernanceRole(role) {
  try {
    if (typeof localStorage === 'undefined') return;
    const norm = String(role || '').toUpperCase();
    const valid = (norm === GOVERNANCE_ROLES.ADMIN || norm === GOVERNANCE_ROLES.AUDITOR)
      ? norm
      : GOVERNANCE_ROLES.USER;
    localStorage.setItem(GOVERNANCE_ROLE_KEY, valid);
    if (valid !== GOVERNANCE_ROLES.AUDITOR) {
      _auditorEditSessionUnlocked = false;
    }
  } catch {}
}

export function hasAuditorPrivateKeyConfigured() {
  try {
    if (typeof localStorage === 'undefined') return false;
    return String(localStorage.getItem(AUDITOR_KEY_HASH_KEY) || '').length === 64;
  } catch {
    return false;
  }
}

export async function setupAuditorPrivateKey(passphrase) {
  const clean = String(passphrase || '').trim();
  if (clean.length < 6) {
    return { ok: false, error: 'La clave privada del Auditor debe tener al menos 6 caracteres.' };
  }
  const hash = await sha256HexText(`joubipick:auditor:${clean}`);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUDITOR_KEY_HASH_KEY, hash);
    }
  } catch {}
  _auditorEditSessionUnlocked = true;
  return { ok: true };
}

export async function unlockAuditorEditMode(passphrase) {
  const clean = String(passphrase || '').trim();
  if (!clean) return { ok: false, error: 'Ingresa tu clave privada de Auditor.' };
  let stored = '';
  try {
    if (typeof localStorage !== 'undefined') stored = String(localStorage.getItem(AUDITOR_KEY_HASH_KEY) || '');
  } catch {}
  if (!stored) {
    return setupAuditorPrivateKey(clean);
  }
  const candidate = await sha256HexText(`joubipick:auditor:${clean}`);
  if (candidate !== stored) {
    _auditorEditSessionUnlocked = false;
    return { ok: false, error: 'Clave privada de Auditor incorrecta.' };
  }
  _auditorEditSessionUnlocked = true;
  return { ok: true };
}

export function lockAuditorEditMode() {
  _auditorEditSessionUnlocked = false;
}

export function isAuditorEditUnlocked() {
  return getGovernanceRole() === GOVERNANCE_ROLES.AUDITOR && _auditorEditSessionUnlocked;
}

function isPrivilegedRole(norm) {
  return norm === GOVERNANCE_ROLES.OWNER || norm === GOVERNANCE_ROLES.ADMIN || norm === GOVERNANCE_ROLES.AUDITOR;
}

export function canDownloadIntroSlides(role = getGovernanceRole()) {
  return isPrivilegedRole(String(role || '').toUpperCase());
}

export function canAccessMasterCounter(role = getGovernanceRole()) {
  return isPrivilegedRole(String(role || '').toUpperCase());
}

export function canAccessAdminPedagogyHub(role = getGovernanceRole()) {
  return isPrivilegedRole(String(role || '').toUpperCase());
}

export function canEditGovernancePolicy(role = getGovernanceRole()) {
  const norm = String(role || '').toUpperCase();
  if (norm === GOVERNANCE_ROLES.OWNER || norm === GOVERNANCE_ROLES.ADMIN) return true;
  if (norm === GOVERNANCE_ROLES.AUDITOR) return _auditorEditSessionUnlocked;
  return false;
}

/**
 * Definición de permisos por función:
 *  - minProfile: 'PI' | 'PE' | 'PP'
 *  - restrictedMode: 'lock' (muestra candado e invita a subir de nivel) | 'hide' (oculto por completo)
 */
export const FEATURE_POLICY = Object.freeze({
  exploreUfi: { minProfile: 'PI', restrictedMode: 'lock' },
  buyJpkLicenses: { minProfile: 'PI', restrictedMode: 'lock' },
  ownAdDetail: { minProfile: 'PI', restrictedMode: 'lock' },
  exportVault: { minProfile: 'PE', restrictedMode: 'lock', label: 'Exportar respaldo offline (.json)' },
  shareCp: { minProfile: 'PE', restrictedMode: 'lock', label: 'Compartir enlace de GP / CP' },
  anyAdDetail: { minProfile: 'PE', restrictedMode: 'lock', label: 'Análisis completo AD de terceros' },
  withdrawEarnings: { minProfile: 'PE', restrictedMode: 'lock', label: 'Retirar ganancias a USDT/USDC' },
  manageContests: { minProfile: 'PE', restrictedMode: 'lock', label: 'Crear / patrocinar Concursos, Eventos y Misiones' },
  createCollections: { minProfile: 'PP', restrictedMode: 'lock', label: 'Crear / patrocinar CP o CC' },
  iduCertificates: { minProfile: 'PP', restrictedMode: 'lock', label: 'Certificados criptográficos de autenticidad IDU' },
  billboardAdmin: { minProfile: 'PP', restrictedMode: 'hide', label: 'Gestión de Valla Comercial (PATROCINADO)' },
  ufiNodeFederation: { minProfile: 'PP', restrictedMode: 'hide', label: 'Nodo Índice Global UFI (Federación)' },
  scaleMonitor: { minProfile: 'PP', restrictedMode: 'hide', label: 'Monitor de Escalas Fase 4' },
  downloadIntroSlides: { minProfile: 'PP', requiredGovernanceRoles: ['OWNER', 'ADMIN', 'AUDITOR'], restrictedMode: 'hide', label: 'Descargar diapositivas PNG (9:16)' },
  masterDataControl: { minProfile: 'PP', requiredGovernanceRoles: ['OWNER', 'ADMIN', 'AUDITOR'], restrictedMode: 'hide', label: 'Contador Maestro y Control de Solicitudes AD' },
  adminPresentationsHub: { minProfile: 'PP', requiredGovernanceRoles: ['OWNER', 'ADMIN', 'AUDITOR'], restrictedMode: 'hide', label: 'Centro de Presentaciones y Ecualizador Económico' }
});

export function hasProfileRank(currentProfile, minProfile = 'PI') {
  const cur = PROFILE_RANK[currentProfile] || 1;
  const req = PROFILE_RANK[minProfile] || 1;
  return cur >= req;
}

export function evaluateFeatureAccess(currentProfile, featureId, { isOwnItem = false, governanceRole = getGovernanceRole() } = {}) {
  const gov = String(governanceRole || '').toUpperCase();
  if (gov === GOVERNANCE_ROLES.OWNER) {
    const rule = FEATURE_POLICY[featureId];
    return {
      allowed: true,
      visible: true,
      readOnly: false,
      minProfile: rule?.minProfile || 'PI',
      restrictedMode: rule?.restrictedMode || 'lock',
      label: rule?.label || featureId
    };
  }
  // Auditor es la figura máxima: tiene acceso a todo cuanto existe en la app (modo lectura por defecto, edición con clave privada)
  if (gov === GOVERNANCE_ROLES.AUDITOR) {
    const rule = FEATURE_POLICY[featureId];
    return {
      allowed: true,
      visible: true,
      readOnly: !_auditorEditSessionUnlocked,
      minProfile: rule?.minProfile || 'PI',
      restrictedMode: rule?.restrictedMode || 'lock',
      label: rule?.label || featureId
    };
  }
  if (featureId === 'anyAdDetail' && isOwnItem) {
    return { allowed: true, visible: true, minProfile: 'PI', restrictedMode: 'lock' };
  }
  const rule = FEATURE_POLICY[featureId];
  if (!rule) {
    return { allowed: true, visible: true, minProfile: 'PI', restrictedMode: 'lock' };
  }
  if (Array.isArray(rule.requiredGovernanceRoles) && rule.requiredGovernanceRoles.length > 0) {
    const allowed = rule.requiredGovernanceRoles.includes(gov);
    return {
      allowed,
      visible: allowed || rule.restrictedMode !== 'hide',
      minProfile: rule.minProfile,
      restrictedMode: rule.restrictedMode,
      label: rule.label || featureId
    };
  }
  const allowed = hasProfileRank(currentProfile, rule.minProfile);
  const visible = allowed || rule.restrictedMode !== 'hide';
  return {
    allowed,
    visible,
    minProfile: rule.minProfile,
    restrictedMode: rule.restrictedMode,
    label: rule.label || featureId
  };
}

export function getProfileVerificationState() {
  try {
    if (typeof localStorage === 'undefined') return { verifiedLevel: 'PI', displayName: '', contact: '', verifiedAt: null };
    const raw = JSON.parse(localStorage.getItem(PROFILE_VERIFY_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        verifiedLevel: PROFILE_RANK[raw.verifiedLevel] ? raw.verifiedLevel : 'PI',
        displayName: String(raw.displayName || '').trim(),
        contact: String(raw.contact || '').trim(),
        verifiedAt: raw.verifiedAt || null
      };
    }
  } catch {}
  return { verifiedLevel: 'PI', displayName: '', contact: '', verifiedAt: null };
}

export function saveProfileVerification({
  targetProfile = 'PE',
  displayName = '',
  contact = '',
  validUfCount,
  activeReferralsCount = 0,
  currentProfile = 'PI',
  bypassThresholds
} = {}) {
  const level = PROFILE_RANK[targetProfile] ? targetProfile : 'PE';
  const cleanName = String(displayName || '').trim().slice(0, 48);
  const cleanContact = String(contact || '').trim().slice(0, 96);
  if (!cleanName || cleanName.length < 2) {
    return { ok: false, error: 'Ingresa un nombre o alias válido (mínimo 2 caracteres).' };
  }
  if (!cleanContact || cleanContact.length < 5) {
    return { ok: false, error: 'Ingresa un correo o dirección de billetera USDT/USDC válida.' };
  }
  if (validUfCount !== undefined && level !== 'PI') {
    const elig = evaluateProfileUpgradeEligibility({
      targetProfile: level,
      validUfCount,
      activeReferralsCount,
      currentProfile,
      bypassThresholds: Boolean(bypassThresholds || isProfileTestModeEnabled())
    });
    if (!elig.allowed) {
      let error = '';
      if (!elig.ufMet && !elig.referralsMet) {
        error = `Para subir a ${elig.targetProfile} necesitas al menos ${elig.requiredUfCount} UF válidas (${elig.validUfCount}/${elig.requiredUfCount}) y ${elig.requiredReferralsCount} invitados activos con ≥ ${elig.referralMinValidUf} UF válidas cada uno (${elig.activeReferralsCount}/${elig.requiredReferralsCount}).`;
      } else if (!elig.referralsMet) {
        error = `Necesitas al menos ${elig.requiredReferralsCount} invitados activos con ≥ ${elig.referralMinValidUf} UF válidas cada uno para subir a ${elig.targetProfile} (tienes ${elig.activeReferralsCount}/${elig.requiredReferralsCount}).`;
      } else {
        error = `Necesitas al menos ${elig.requiredUfCount} UF válidas en tu galería para subir a ${elig.targetProfile} (tienes ${elig.validUfCount}/${elig.requiredUfCount}).`;
      }
      return {
        ok: false,
        error,
        eligibility: elig
      };
    }
  }
  const payload = {
    verifiedLevel: level,
    displayName: cleanName,
    contact: cleanContact,
    verifiedAt: new Date().toISOString()
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PROFILE_VERIFY_KEY, JSON.stringify(payload));
      localStorage.setItem('joubipick_profile_display_name_v1', cleanName);
    }
  } catch {}
  return { ok: true, state: payload };
}

/** Modo prueba de perfiles/roles: solo en desarrollo o con sesión de propietario. */
export function isProfileTestModeAllowed() {
  return isGovernanceDevOverrideAllowed() || getGovernanceSession()?.role === GOVERNANCE_ROLES.OWNER;
}

export function isProfileTestModeEnabled() {
  if (!isProfileTestModeAllowed()) return false;
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(PROFILE_TEST_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setProfileTestMode(enabled) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(PROFILE_TEST_MODE_KEY, enabled ? '1' : '0');
  } catch {}
}
