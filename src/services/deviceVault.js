/**
 * Puente local y bóveda offline "Galeria JoubiPick".
 * - En PWA web: persiste miniaturas, IDUs y consentimiento legal en IndexedDB (+ OPFS si hay contexto seguro).
 * - En Android nativo (Capacitor APK): crea /Documents/Galeria JoubiPick automáticamente con @capacitor/filesystem (compatible con Scoped Storage).
 */

import { isNonContentWord, isHashOrGarbageToken } from './speechSearch.js';

export const VAULT_FOLDER_NAME = 'Galeria JoubiPick';
export const CAPACITOR_NATIVE_DIRECTORY = 'DOCUMENTS';
export const CAPACITOR_NATIVE_FALLBACK_DIRECTORIES = Object.freeze(['DOCUMENTS', 'EXTERNAL', 'DATA']);

export function resolveNativeVaultPathLabel(directory = CAPACITOR_NATIVE_DIRECTORY) {
  if (directory === 'EXTERNAL') return `/Android/data/com.joubipick.app/files/${VAULT_FOLDER_NAME}`;
  if (directory === 'DATA') return `/AppData/${VAULT_FOLDER_NAME}`;
  return `/Documents/${VAULT_FOLDER_NAME}`;
}
const VAULT_INSTALLED_AT_KEY = 'joubipick_vault_installed_at_v1';

export function getVaultInstalledAt() {
  try {
    if (typeof localStorage !== 'undefined') {
      const existing = localStorage.getItem(VAULT_INSTALLED_AT_KEY);
      if (existing) return existing;
      const nowIso = new Date().toISOString();
      localStorage.setItem(VAULT_INSTALLED_AT_KEY, nowIso);
      return nowIso;
    }
  } catch {}
  return new Date().toISOString();
}
const ALT_NATIVE_FOLDER_NAME = 'JoubiPick';
const DB_NAME = 'joubipick_galeria_v1';
const DB_VERSION = 1;
const STORE_ITEMS = 'items';
const STORE_META = 'meta';
const CONSENT_KEY = 'joubipick_consent_v1';
const CAMERA_CFG_KEY = 'joubipick_camera_cfg_v1';
const LINKED_DIR_KEY = 'joubipick_linked_dir_handle_v1';
const CONTINUITY_DIR_KEY = 'joubipick_continuity_dir_handle_v1';

function openVaultDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Error abriendo bóveda'));
  });
}

async function idbGetMeta(key) {
  try {
    const db = await openVaultDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(key);
      req.onsuccess = () => resolve(req.result?.value ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbSetMeta(key, value) {
  try {
    const db = await openVaultDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      tx.objectStore(STORE_META).put({ key, value });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    // Fallback cubierto por localStorage
  }
}

export async function ensureVaultFolder({ nativeFs: injectedNativeFs } = {}) {
  getVaultInstalledAt();
  const nativeFs = injectedNativeFs ?? (typeof window !== 'undefined' ? window.Capacitor?.Plugins?.Filesystem : null);
  if (nativeFs?.mkdir) {
    try {
      const perm = await nativeFs.checkPermissions?.();
      if (perm && perm.publicStorage !== 'granted') {
        await nativeFs.requestPermissions?.();
      }
    } catch {
      // Continuar con fallback de directorios Scoped Storage
    }
    for (const directory of CAPACITOR_NATIVE_FALLBACK_DIRECTORIES) {
      try {
        await nativeFs.mkdir({
          path: VAULT_FOLDER_NAME,
          directory,
          recursive: true
        });
        return {
          folderName: VAULT_FOLDER_NAME,
          mode: 'capacitor-android',
          isNativeFolder: true,
          directory,
          pathLabel: resolveNativeVaultPathLabel(directory)
        };
      } catch {
        // Intentar siguiente directorio compatible con Scoped Storage
      }
    }
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.getDirectory) {
      const root = await navigator.storage.getDirectory();
      await root.getDirectoryHandle(VAULT_FOLDER_NAME, { create: true });
      return { folderName: VAULT_FOLDER_NAME, mode: 'opfs', isNativeFolder: false };
    }
  } catch {
    // En HTTP LAN (no HTTPS), OPFS está restringido; IndexedDB sigue disponible y persistente
  }

  return { folderName: VAULT_FOLDER_NAME, mode: 'indexeddb', isNativeFolder: false };
}

export async function getConsent() {
  const idbVal = await idbGetMeta(CONSENT_KEY);
  if (idbVal && typeof idbVal === 'object') return idbVal;
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function saveConsent(consentData) {
  const payload = {
    accepted: Boolean(consentData?.accepted),
    localVault: Boolean(consentData?.localVault),
    cloudBackupSync: Boolean(consentData?.cloudBackupSync),
    locationGeo: consentData?.locationGeo !== false,
    adultLegalConsentConfirmed: Boolean(consentData?.adultLegalConsentConfirmed),
    folderName: VAULT_FOLDER_NAME,
    ruleSetVersion: 'v1.0.0',
    grantedAt: consentData?.grantedAt || new Date().toISOString()
  };
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify(payload));
  } catch {}
  await idbSetMeta(CONSENT_KEY, payload);
  return payload;
}

export async function saveVaultItem(item) {
  if (!item?.id) return false;
  const record = {
    id: item.id,
    iduId: item.iduId || item.id,
    title: item.title || 'UF Local',
    authorRole: item.authorRole || 'PI',
    thumbnailUrl: item.thumbnailUrl || '',
    mediaUrl: item.mediaUrl || item.thumbnailUrl || '',
    x: Number(item.x) || 0,
    y: Number(item.y) || 0,
    aspect: Number(item.aspect) || 1.33,
    baseW: Number(item.baseW) || 185,
    baseH: Number(item.baseH) || 140,
    sourceSignature: item.sourceSignature || null,
    fileHash: item.fileHash || item.sourceMetadata?.fileHash || null,
    perceptualHash: item.perceptualHash || item.sourceMetadata?.perceptualHash || null,
    burstGroupId: item.burstGroupId || item.sourceMetadata?.burstGroupId || null,
    isDerivative: Boolean(item.isDerivative),
    sourceMetadata: item.sourceMetadata || null,
    technicalBreakdown: item.technicalBreakdown || null,
    compositionMetrics: item.compositionMetrics || null,
    technicalCapApplied: Boolean(item.technicalCapApplied),
    rot: Number(item.rot) || 0,
    clusterKc: Number(item.clusterKc) || 1,
    available: item.available !== false,
    omega: Number(item.omega) || 0,
    dimensions: item.dimensions || {},
    tags: Array.isArray(item.tags) ? item.tags : [],
    atomicTagsByDimension: item.atomicTagsByDimension || {},
    atomicTagsCount: Number(item.atomicTagsCount || (Array.isArray(item.tags) ? item.tags.length : 0)),
    geografia: item.geografia || { macro: {}, es_espacio_publico: true },
    publicData: item.publicData || null,
    reservedData: { geoExact: null },
    jpk: Number(item.jpk) || 0,
    vfUsd: Number(item.vfUsd) || 0,
    licenses: item.licenses || {},
    isUserUpload: true,
    savedAt: item.savedAt || new Date().toISOString()
  };

  try {
    const db = await openVaultDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_ITEMS, 'readwrite');
      tx.objectStore(STORE_ITEMS).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
    return true;
  } catch {
    return false;
  }
}

export function isNativeAndroidApp() {
  return typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.() || window.Capacitor?.Plugins?.Filesystem);
}

export function isNativeFolderPickerSupported() {
  return typeof window !== 'undefined' && Boolean(window.Capacitor?.Plugins?.JoubiPickFolder?.pickFolder);
}

export function isDirectoryPickerSupported() {
  return isNativeFolderPickerSupported() || (typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function');
}

export function isWritableDirectoryPickerSupported() {
  return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';
}

export async function saveContinuityDirectoryHandle(handle) {
  await idbSetMeta(CONTINUITY_DIR_KEY, handle || null);
  return handle || null;
}

export async function getContinuityDirectoryHandle() {
  return (await idbGetMeta(CONTINUITY_DIR_KEY)) || null;
}

export async function clearContinuityDirectoryHandle() {
  await idbSetMeta(CONTINUITY_DIR_KEY, null);
  return true;
}

function base64ToFile(base64Data, filename, mimeType = 'image/jpeg') {
  const cleanB64 = String(base64Data || '').replace(/^data:[^;]+;base64,/, '');
  const binStr = atob(cleanB64);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new File([bytes], filename, { type: mimeType, lastModified: Date.now() });
}

function guessMimeFromFilename(name) {
  const low = String(name || '').toLowerCase();
  if (low.endsWith('.png')) return 'image/png';
  if (low.endsWith('.webp')) return 'image/webp';
  if (low.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

export async function ensureNativeGalleryMediaScan(filename) {
  const plugin = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.JoubiPickFolder : null;
  if (!plugin?.scanMediaFile) return;
  try {
    await plugin.scanMediaFile({ relativePath: `Documents/${VAULT_FOLDER_NAME}/${filename}` });
  } catch {
    // Opcional en entornos sin plugin nativo
  }
}

async function fileToBase64(file) {
  if (typeof FileReader !== 'undefined') {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('No se pudo leer archivo'));
      reader.readAsDataURL(file);
    });
    return dataUrl.split(',')[1] || '';
  }
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export async function saveFileToNativeVaultFolder(file, { nativeFs: injectedNativeFs } = {}) {
  const nativeFs = injectedNativeFs ?? (typeof window !== 'undefined' ? window.Capacitor?.Plugins?.Filesystem : null);
  if (!nativeFs?.writeFile || !file) return false;
  let base64 = '';
  try {
    base64 = await fileToBase64(file);
  } catch (err) {
    return { ok: false, error: err?.message || 'file_read_failed' };
  }
  const safeName = String(file.name || `uf_${Date.now()}.jpg`).replace(/[^a-zA-Z0-9._-]/g, '_');
  let lastErr = '';
  for (const directory of CAPACITOR_NATIVE_FALLBACK_DIRECTORIES) {
    try {
      if (nativeFs.mkdir) {
        try {
          await nativeFs.mkdir({ path: VAULT_FOLDER_NAME, directory, recursive: true });
        } catch {
          // La carpeta puede ya existir o fallar en writeFile si no hay permiso
        }
      }
      await nativeFs.writeFile({
        path: `${VAULT_FOLDER_NAME}/${safeName}`,
        data: base64,
        directory,
        recursive: true
      });
      if (directory === CAPACITOR_NATIVE_DIRECTORY) {
        await ensureNativeGalleryMediaScan(safeName);
      }
      return {
        ok: true,
        directory,
        pathLabel: resolveNativeVaultPathLabel(directory),
        fileName: safeName
      };
    } catch (err) {
      lastErr = err?.message || String(err || 'write_failed');
    }
  }
  return { ok: false, error: lastErr || 'write_failed' };
}

export async function readNewFilesFromNativeVaultFolder(existingSignatures = new Set(), { nativeFs: injectedNativeFs } = {}) {
  const nativeFs = injectedNativeFs ?? (typeof window !== 'undefined' ? window.Capacitor?.Plugins?.Filesystem : null);
  if (!nativeFs?.readdir || !nativeFs?.readFile) {
    return { supported: false, files: [], folderName: VAULT_FOLDER_NAME };
  }
  await ensureVaultFolder({ nativeFs });
  const files = [];
  const seenSigs = new Set(existingSignatures);
  const foldersToCheck = [VAULT_FOLDER_NAME, ALT_NATIVE_FOLDER_NAME];
  for (const directory of CAPACITOR_NATIVE_FALLBACK_DIRECTORIES) {
    for (const folder of foldersToCheck) {
      try {
        const res = await nativeFs.readdir({ path: folder, directory });
        const entries = Array.isArray(res?.files) ? res.files : [];
        for (const entry of entries) {
          const name = typeof entry === 'string' ? entry : entry?.name;
          if (!name || (entry?.type && entry.type !== 'file')) continue;
          if (!/\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(name)) continue;
          const sizeHint = Number(entry?.size || 0);
          if (sizeHint > 0 && seenSigs.has(`${name}::${sizeHint}`)) continue;
          try {
            const fileData = await nativeFs.readFile({ path: `${folder}/${name}`, directory });
            if (!fileData?.data) continue;
            const file = base64ToFile(fileData.data, name, guessMimeFromFilename(name));
            const sig = `${file.name}::${file.size}`;
            if (!seenSigs.has(sig)) {
              seenSigs.add(sig);
              files.push(file);
            }
          } catch {
            // Omitir archivo ilegible
          }
        }
      } catch {
        // Carpeta alternativa o directorio puede no existir aún
      }
    }
  }
  return { supported: true, files, folderName: VAULT_FOLDER_NAME };
}

export async function pickNativeFolderAndReadImages(existingSignatures = new Set()) {
  const folderPlugin = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.JoubiPickFolder : null;
  if (!folderPlugin?.pickFolder) {
    return { supported: false, cancelled: false, files: [], folderName: null };
  }
  try {
    const res = await folderPlugin.pickFolder();
    if (res?.cancelled) {
      return { supported: true, cancelled: true, files: [], folderName: null };
    }
    const items = Array.isArray(res?.files) ? res.files : [];
    const files = [];
    for (const item of items) {
      if (!item?.name || !item?.base64) continue;
      const file = base64ToFile(item.base64, item.name, item.mimeType || guessMimeFromFilename(item.name));
      const sig = `${file.name}::${file.size}`;
      if (!existingSignatures.has(sig)) {
        files.push(file);
      }
    }
    return {
      supported: true,
      cancelled: false,
      files,
      folderName: res?.folderName || VAULT_FOLDER_NAME
    };
  } catch (err) {
    return { supported: true, cancelled: false, files: [], folderName: null, error: err?.message || 'No se pudo abrir la carpeta' };
  }
}

export async function linkDeviceDirectory() {
  if (!isDirectoryPickerSupported()) {
    return { supported: false, handle: null, reason: 'Navegador móvil web restringe lectura directa de carpeta; usa el APK nativo o PC.' };
  }
  try {
    const handle = await window.showDirectoryPicker({ mode: 'read' });
    await idbSetMeta(LINKED_DIR_KEY, handle);
    return { supported: true, handle, name: handle.name };
  } catch {
    return { supported: true, handle: null, reason: 'Selección cancelada' };
  }
}

export async function clearLinkedDirectory() {
  await idbSetMeta(LINKED_DIR_KEY, null);
  return true;
}

export async function getLinkedDirectoryStatus() {
  const handle = await idbGetMeta(LINKED_DIR_KEY);
  if (!handle) return { linked: false, name: null, permission: 'none', handle: null };
  try {
    const perm = await handle.queryPermission?.({ mode: 'read' });
    return { linked: true, name: handle.name || VAULT_FOLDER_NAME, permission: perm || 'prompt', handle };
  } catch {
    return { linked: true, name: handle.name || VAULT_FOLDER_NAME, permission: 'prompt', handle };
  }
}

export async function readNewFilesFromLinkedDirectory(existingSignatures = new Set(), { interactive = false } = {}) {
  const status = await getLinkedDirectoryStatus();
  if (!status.linked || !status.handle) {
    return { synced: false, files: [], needsPermission: false, name: null };
  }
  let perm = status.permission;
  if (perm !== 'granted') {
    if (!interactive) {
      return { synced: false, files: [], needsPermission: true, name: status.name };
    }
    try {
      perm = await status.handle.requestPermission?.({ mode: 'read' });
    } catch {
      return { synced: false, files: [], needsPermission: true, name: status.name };
    }
  }
  if (perm !== 'granted') {
    return { synced: false, files: [], needsPermission: true, name: status.name };
  }

  const files = [];
  try {
    for await (const entry of status.handle.values()) {
      if (entry.kind !== 'file') continue;
      const file = await entry.getFile();
      if (!file.type.startsWith('image/') && !/\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(file.name)) continue;
      const sig = `${file.name}::${file.size}`;
      if (!existingSignatures.has(sig)) {
        files.push(file);
      }
    }
    return { synced: true, files, needsPermission: false, name: status.name };
  } catch {
    return { synced: false, files: [], needsPermission: true, name: status.name };
  }
}

export async function getAllVaultItems() {
  try {
    const db = await openVaultDb();
    const rows = await new Promise((resolve) => {
      const tx = db.transaction(STORE_ITEMS, 'readonly');
      const req = tx.objectStore(STORE_ITEMS).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    });
    return rows.sort((a, b) => String(b.savedAt || '').localeCompare(String(a.savedAt || '')));
  } catch {
    return [];
  }
}

export async function clearVaultItems() {
  try {
    const db = await openVaultDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_ITEMS, 'readwrite');
      tx.objectStore(STORE_ITEMS).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
    return true;
  } catch {
    return false;
  }
}

/** Elimina de IndexedDB únicamente los registros cuyos IDs se indican. */
export async function deleteVaultItemsByIds(ids = []) {
  const cleanIds = Array.from(new Set((Array.isArray(ids) ? ids : []).map((x) => String(x || '').trim()).filter(Boolean)));
  if (cleanIds.length === 0) return 0;
  try {
    const db = await openVaultDb();
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_ITEMS, 'readwrite');
      const store = tx.objectStore(STORE_ITEMS);
      for (const id of cleanIds) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
    return cleanIds.length;
  } catch {
    return 0;
  }
}

export async function exportVaultBackup() {
  const [items, consent] = await Promise.all([getAllVaultItems(), getConsent()]);
  const payload = {
    app: 'JoubiPick',
    folder: VAULT_FOLDER_NAME,
    exportedAt: new Date().toISOString(),
    consent: consent || null,
    reservedDataNotice: 'geoExact siempre aislado (null)',
    count: items.length,
    items
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Galeria-JoubiPick-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return items.length;
}

/**
 * Importa y fusiona un respaldo JSON soberano (.json) en la bóveda local sin
 * duplicar IDUs ni sobrescribir análisis de Visión IA ya completados.
 */
export async function importVaultBackup(input) {
  let rawObj = input;
  if (typeof File !== 'undefined' && input instanceof File) {
    rawObj = JSON.parse(await input.text());
  } else if (typeof input === 'string') {
    rawObj = JSON.parse(input);
  }
  const incoming = Array.isArray(rawObj) ? rawObj : (Array.isArray(rawObj?.items) ? rawObj.items : []);
  if (!incoming.length) {
    throw new Error('El archivo no contiene UF válidas para importar.');
  }

  const existing = await getAllVaultItems();
  const byId = new Map();
  const bySig = new Map();
  for (const it of existing) {
    if (it?.id) byId.set(it.id, it);
    if (it?.sourceSignature) bySig.set(it.sourceSignature, it);
  }

  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (const raw of incoming) {
    if (!raw || typeof raw !== 'object') continue;
    const hasMedia = Boolean(raw.thumbnailUrl || raw.mediaUrl);
    if (!raw.id || !hasMedia) {
      skippedCount++;
      continue;
    }

    const sanitized = {
      ...raw,
      isUserUpload: true,
      geografia: raw.geografia ? { ...raw.geografia, geoExact: null } : raw.geografia,
      reservedData: { ...(raw.reservedData || {}), geoExact: null }
    };

    const match = byId.get(sanitized.id) || (sanitized.sourceSignature ? bySig.get(sanitized.sourceSignature) : null);
    if (!match) {
      await saveVaultItem(sanitized);
      byId.set(sanitized.id, sanitized);
      if (sanitized.sourceSignature) bySig.set(sanitized.sourceSignature, sanitized);
      addedCount++;
      continue;
    }

    const matchAi = match.sourceMetadata?.aiAnalyzedAt || '';
    const incAi = sanitized.sourceMetadata?.aiAnalyzedAt || '';
    if (incAi && (!matchAi || incAi > matchAi)) {
      const merged = { ...sanitized, id: match.id };
      await saveVaultItem(merged);
      byId.set(merged.id, merged);
      updatedCount++;
    } else {
      skippedCount++;
    }
  }

  return {
    addedCount,
    updatedCount,
    skippedCount,
    totalAfter: byId.size
  };
}

export async function getCameraConfig() {
  const defaults = {
    directToVault: true,
    autoAnalyze6D: true,
    watchNativeFolders: true,
    defaultTags: 'camara, real'
  };
  const idbVal = await idbGetMeta(CAMERA_CFG_KEY);
  if (idbVal && typeof idbVal === 'object') return { ...defaults, ...idbVal };
  try {
    const raw = localStorage.getItem(CAMERA_CFG_KEY);
    return raw ? { ...defaults, ...JSON.parse(raw) } : defaults;
  } catch {
    return defaults;
  }
}

export async function saveCameraConfig(cfg) {
  const next = {
    directToVault: cfg?.directToVault !== false,
    autoAnalyze6D: cfg?.autoAnalyze6D !== false,
    watchNativeFolders: cfg?.watchNativeFolders !== false,
    defaultTags: String(cfg?.defaultTags || '').slice(0, 120),
    updatedAt: new Date().toISOString()
  };
  try {
    localStorage.setItem(CAMERA_CFG_KEY, JSON.stringify(next));
  } catch {}
  await idbSetMeta(CAMERA_CFG_KEY, next);
  return next;
}

function clamp01Local(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

export function normalizeAtomicTermLocal(rawTerm) {
  if (typeof rawTerm !== 'string') return null;
  const trimmed = rawTerm.trim();
  if (!trimmed || /[\s_-]/.test(trimmed)) return null;
  const cleaned = trimmed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (!cleaned || !/^[a-z0-9]+$/.test(cleaned)) return null;
  return cleaned;
}

const FILENAME_NOISE_RE = /^(img|dsc|pxl|vid|mvimg|dcim|wa\d+|screenshot|captura|photo|foto|image|imagen|pic|picture|file|archivo|media|unnamed|download|descarga)$/i;

export const GENERIC_FILLER_WORDS = new Set([
  'superficie', 'forma', 'escena', 'entorno', 'atencion', 'protagonista', 'presencia',
  'frescura', 'pureza', 'amplitud', 'riqueza', 'uniforme', 'estabilidad', 'objeto',
  'objetos', 'iluminacion', 'fondo', 'ambiente', 'espacio'
]);

export function isGenericFillerWord(term) {
  return GENERIC_FILLER_WORDS.has(normalizeAtomicTermLocal(term));
}

/**
 * Extrae metadatos de nombres tipo mensajería/cámara (ej. IMG-20251013-WA0005.jpg)
 * y separa únicamente palabras descriptivas limpias sin contaminar las etiquetas atómicas.
 */
export function parseMediaFilenameMetadata(filename = '') {
  const baseName = String(filename || '').replace(/\.[^.]+$/, '').trim();
  let inferredDate = null;
  let dateOrigin = 'none';
  let namingPattern = 'descriptive_or_unknown';
  let sourceChannel = 'device';

  const waMatch = baseName.match(/(?:IMG|VID)[_-](\d{4})(\d{2})(\d{2})[_-]WA\d+/i);
  const waDesktopMatch = baseName.match(/WhatsApp\s+(?:Image|Video)\s+(\d{4})[-_](\d{2})[-_](\d{2})/i);
  const camMatch = baseName.match(/(?:IMG|PXL|DSC|MVIMG)[_-](\d{4})(\d{2})(\d{2})(?:[_-]\d+)?/i);
  const bareCamMatch = baseName.match(/^(\d{4})(\d{2})(\d{2})[_-]\d{6}(?:[_-].*)?$/);
  const scrMatch = baseName.match(/Screenshot[_-](\d{4})[-_](\d{2})[-_](\d{2})/i);

  if (waMatch) {
    namingPattern = 'messaging_date_prefix';
    sourceChannel = 'whatsapp';
    dateOrigin = 'filename_inferred';
    inferredDate = `${waMatch[1]}-${waMatch[2]}-${waMatch[3]}`;
  } else if (waDesktopMatch) {
    namingPattern = 'messaging_desktop_date';
    sourceChannel = 'whatsapp';
    dateOrigin = 'filename_inferred';
    inferredDate = `${waDesktopMatch[1]}-${waDesktopMatch[2]}-${waDesktopMatch[3]}`;
  } else if (camMatch) {
    namingPattern = 'camera_date_prefix';
    sourceChannel = 'camera';
    dateOrigin = 'filename_inferred';
    inferredDate = `${camMatch[1]}-${camMatch[2]}-${camMatch[3]}`;
  } else if (bareCamMatch) {
    namingPattern = 'camera_bare_timestamp';
    sourceChannel = 'camera';
    dateOrigin = 'filename_inferred';
    inferredDate = `${bareCamMatch[1]}-${bareCamMatch[2]}-${bareCamMatch[3]}`;
  } else if (scrMatch) {
    namingPattern = 'screenshot_date_prefix';
    sourceChannel = 'screenshot';
    dateOrigin = 'filename_inferred';
    inferredDate = `${scrMatch[1]}-${scrMatch[2]}-${scrMatch[3]}`;
  } else if (/^\d{10,}$/.test(baseName)) {
    namingPattern = 'numeric_timestamp';
    dateOrigin = 'none';
  } else {
    const anyCompactDate = baseName.match(/(?:^|[_-])((?:19|20)\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:[_-]|$)/);
    const anyDashedDate = baseName.match(/(?:^|[_-])((?:19|20)\d{2})[-_](0[1-9]|1[0-2])[-_](0[1-9]|[12]\d|3[01])(?:[_-]|$)/);
    const mDate = anyDashedDate || anyCompactDate;
    if (mDate) {
      dateOrigin = 'filename_inferred';
      inferredDate = `${mDate[1]}-${mDate[2]}-${mDate[3]}`;
    }
  }

  const descriptiveTokens = [];
  const cleanedForTokens = baseName
    .replace(/(?:IMG|VID|PXL|DSC|MVIMG)[_-]\d{4}\d{2}\d{2}(?:[_-](?:WA)?\d+)?/gi, ' ')
    .replace(/WhatsApp\s+(?:Image|Video)\s+\d{4}[-_]\d{2}[-_]\d{2}(?:\s+at\s+\d{1,2}[.:]\d{2}(?:[.:]\d{2})?(?:\s*[AP]M)?)?/gi, ' ')
    .replace(/Screenshot[_-]\d{4}[_-]\d{2}[_-]\d{2}/gi, ' ');
  for (const part of cleanedForTokens.split(/[\s_.-]+/)) {
    const atom = normalizeAtomicTermLocal(part);
    if (!atom || atom.length < 2) continue;
    if (FILENAME_NOISE_RE.test(atom) || /^\d+$/.test(atom)) continue;
    if (isNonContentWord(atom) || isHashOrGarbageToken(atom)) continue;
    if (!descriptiveTokens.includes(atom)) descriptiveTokens.push(atom);
  }

  return {
    title: baseName || 'UF Local',
    originalFilename: String(filename || ''),
    namingPattern,
    sourceChannel,
    inferredDate,
    dateOrigin,
    descriptiveTokens
  };
}

/**
 * Analizador objetivo local de calidad técnica (POND/) y rasgos visuales compositivos (POND+, POND$):
 *   35% Nitidez efectiva (Laplaciano focal acoplado a resolución útil)
 * + 25% Rango dinámico y exposición (histograma P2..P98 + recorte luces/sombras)
 * + 20% Resolución real y compresión limpia (MP reales + bytes/píxel)
 * + 20% Limpieza de ruido e integridad de captura (ruido en zonas planas + franjas simétricas)
 */
export function measureTechnicalQuality(img, { fileSizeBytes = 0, isThumbnailOnly = false, knownWidth = 0, knownHeight = 0 } = {}) {
  const imgW = Math.max(1, img?.naturalWidth || img?.width || 1);
  const imgH = Math.max(1, img?.naturalHeight || img?.height || 1);
  const natW = knownWidth > 0 ? knownWidth : imgW;
  const natH = knownHeight > 0 ? knownHeight : imgH;
  const hasOriginalResolution = !isThumbnailOnly || (knownWidth > 0 && knownHeight > 0);
  const maxAnalysisSide = 240;
  const scale = Math.min(1, maxAnalysisSide / Math.max(imgW, imgH));
  const aw = Math.max(16, Math.round(imgW * scale));
  const ah = Math.max(16, Math.round(imgH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = aw;
  canvas.height = ah;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, aw, ah);
  const rgba = ctx.getImageData(0, 0, aw, ah).data;

  const totalPx = aw * ah;
  const lum = new Float32Array(totalPx);
  const hist = new Uint32Array(256);
  let sumY = 0;

  for (let i = 0; i < totalPx; i++) {
    const o = i * 4;
    const y = 0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2];
    lum[i] = y;
    const b = Math.max(0, Math.min(255, Math.round(y)));
    hist[b]++;
    sumY += y;
  }

  // 1. Nitidez focal vs periferia + ruido en zonas planas
  let globalLap = 0;
  let centerLap = 0;
  let centerCount = 0;
  let outerLap = 0;
  let outerCount = 0;
  let detailCount = 0;
  let interiorCount = 0;
  let flatNoiseSum = 0;
  let flatCount = 0;

  const x0 = Math.floor(aw * 0.22);
  const x1 = Math.ceil(aw * 0.78);
  const y0 = Math.floor(ah * 0.22);
  const y1 = Math.ceil(ah * 0.78);

  for (let y = 1; y < ah - 1; y++) {
    for (let x = 1; x < aw - 1; x++) {
      const idx = y * aw + x;
      const lap = Math.abs(
        4 * lum[idx] - lum[idx - 1] - lum[idx + 1] - lum[idx - aw] - lum[idx + aw]
      );
      globalLap += lap;
      interiorCount++;
      if (lap > 18) detailCount++;
      if (x >= x0 && x <= x1 && y >= y0 && y <= y1) {
        centerLap += lap;
        centerCount++;
      } else {
        outerLap += lap;
        outerCount++;
      }
      if (lap < 7) {
        const localDiff = Math.abs(lum[idx] - lum[idx + 1]) + Math.abs(lum[idx] - lum[idx + aw]);
        flatNoiseSum += localDiff;
        flatCount++;
      }
    }
  }

  const meanLap = globalLap / Math.max(1, interiorCount);
  const centerMeanLap = centerLap / Math.max(1, centerCount);
  const outerMeanLap = outerLap / Math.max(1, outerCount);
  const focalLap = 0.65 * centerMeanLap + 0.35 * meanLap;
  const detailRatio = detailCount / Math.max(1, interiorCount);

  // 2. Rango dinámico y exposición (25%)
  let acc = 0;
  let p2 = 0;
  let p98 = 255;
  let gotP2 = false;
  for (let b = 0; b < 256; b++) {
    acc += hist[b];
    if (!gotP2 && acc >= totalPx * 0.02) {
      p2 = b;
      gotP2 = true;
    }
    if (acc >= totalPx * 0.98) {
      p98 = b;
      break;
    }
  }
  const spanScore = clamp01Local((p98 - p2) / 210);
  const meanY = sumY / Math.max(1, totalPx);
  const expDist = Math.abs(meanY - 127) / 110;
  const exposureScore = clamp01Local(1 - expDist * 0.75);

  let clippedDark = 0;
  let clippedBright = 0;
  for (let b = 0; b <= 5; b++) clippedDark += hist[b];
  for (let b = 250; b <= 255; b++) clippedBright += hist[b];
  const clippedRatio = (clippedDark + clippedBright) / totalPx;
  const brightClipRatio = clippedBright / totalPx;
  const clipPenalty = Math.max(0, clippedRatio - 0.06) * 1.4;
  const rangoDinamico = clamp01Local(spanScore * 0.65 + exposureScore * 0.35 - clipPenalty);

  // 3. Resolución real y compresión limpia (20%)
  const mp = (natW * natH) / 1_000_000;
  let resBase;
  if (!hasOriginalResolution) {
    resBase = mp >= 0.08 ? 0.45 : 0.25;
  } else if (mp < 0.3) {
    resBase = 0.18;
  } else if (mp < 1.3) {
    resBase = 0.28 + ((mp - 0.3) / 1.0) * 0.22;
  } else if (mp < 5.0) {
    resBase = 0.50 + ((mp - 1.3) / 3.7) * 0.32;
  } else {
    resBase = Math.min(1, 0.82 + ((mp - 5.0) / 7.0) * 0.18);
  }
  if (!isThumbnailOnly && fileSizeBytes > 0) {
    const bpp = fileSizeBytes / (natW * natH);
    if (bpp < 0.10) resBase *= 0.72;
    else if (bpp < 0.20) resBase *= 0.86;
  }
  const resolucion = clamp01Local(resBase);

  // Acoplar nitidez efectiva a la resolución útil (evita 100% nitidez en recomprensiones < 1.3 MP)
  const rawNitidez = clamp01Local((focalLap / 26) * 0.65 + (detailRatio / 0.28) * 0.35);
  const resSharpCap = resolucion < 0.50 ? (0.58 + 0.60 * resolucion) : 1.0;
  const nitidez = clamp01Local(rawNitidez * resSharpCap);

  // 4. Limpieza de ruido e integridad de captura (20%) — tolera texturas finas (follaje/trama) sin caer a 0%
  const avgFlatNoise = flatCount > 20 ? flatNoiseSum / flatCount : 2.5;
  const noiseScore = Math.max(0.15, clamp01Local(1 - Math.max(0, avgFlatNoise - 3.2) / 14.5));

  const checkFlatBorder = (startX, endX, startY, endY) => {
    let dark = 0;
    let bright = 0;
    let cnt = 0;
    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        const v = lum[y * aw + x];
        if (v < 8) dark++;
        if (v > 252) bright++;
        cnt++;
      }
    }
    const rDark = dark / Math.max(1, cnt);
    const rBright = bright / Math.max(1, cnt);
    return rDark > 0.92 ? 'dark' : rBright > 0.94 ? 'bright' : null;
  };
  const bPad = Math.max(2, Math.floor(Math.min(aw, ah) * 0.04));
  const topB = checkFlatBorder(0, aw, 0, bPad);
  const botB = checkFlatBorder(0, aw, ah - bPad, ah);
  const leftB = checkFlatBorder(0, bPad, 0, ah);
  const rightB = checkFlatBorder(aw - bPad, aw, 0, ah);
  const hasPairedBars = (topB && topB === botB) || (leftB && leftB === rightB);
  const borderPenalty = hasPairedBars ? 0.35 : 0;
  const limpieza = clamp01Local(noiseScore - borderPenalty);

  const tecnica = Number(
    clamp01Local(0.35 * nitidez + 0.25 * rangoDinamico + 0.20 * resolucion + 0.20 * limpieza).toFixed(2)
  );

  // 5. Atributos cromáticos, contraste centro-fondo, textura y escena observables desde píxeles
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let satSum = 0;
  let redCount = 0;
  let orangeCount = 0;
  let yellowCount = 0;
  let greenCount = 0;
  let cyanCount = 0;
  let blueCount = 0;
  let purpleCount = 0;
  let pinkCount = 0;
  let whitePaperCount = 0;
  let darkInkCount = 0;
  let warmCount = 0;
  let coolCount = 0;
  let topBrightCount = 0;
  let topBlueCount = 0;
  let topCount = 0;
  const topLimit = Math.floor(totalPx * 0.30);

  for (let i = 0; i < totalPx; i += 2) {
    const o = i * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    rSum += r;
    gSum += g;
    bSum += b;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    const sat = mx > 0 ? (mx - mn) / mx : 0;
    satSum += sat;
    if (r > b + 18) warmCount++;
    else if (b > r + 15) coolCount++;

    if (mn > 224 && mx - mn < 22) whitePaperCount++;
    else if (mx < 55 && mx - mn < 22) darkInkCount++;

    if (i < topLimit) {
      topCount++;
      if ((r + g + b) / 3 > 170) topBrightCount++;
      if (b > r + 15 && b >= g) topBlueCount++;
    }

    if (r > g + 35 && r > b + 35) redCount++;
    else if (r > 165 && g > 85 && g < 155 && b < 85) orangeCount++;
    else if (r > 150 && g > 130 && b < 110) yellowCount++;
    else if (g > r + 18 && g > b + 18) greenCount++;
    else if (g > 115 && b > 125 && r < 110 && Math.abs(g - b) < 48) cyanCount++;
    else if (b > r + 25 && b > g + 15) blueCount++;
    else if (r > 110 && b > 115 && g < Math.min(r, b) - 22) purpleCount++;
    else if (r > 175 && b > 130 && g < 150 && r > g + 25) pinkCount++;
  }
  const sampled = Math.max(1, Math.ceil(totalPx / 2));
  const avgR = rSum / sampled;
  const avgB = bSum / sampled;
  const avgSat = satSum / sampled;
  const warmRatio = warmCount / sampled;
  const coolRatio = coolCount / sampled;
  const whitePaperRatio = whitePaperCount / sampled;
  const darkRatio = darkInkCount / sampled;
  const topSkyRatio = topCount > 0 ? topBrightCount / topCount : 0;
  const topSkyBlueRatio = topCount > 0 ? topBlueCount / topCount : 0;

  // Contraste focal sujeto-fondo y balance tonal cálido/frío
  const focalSubjectScore = clamp01Local(
    0.45 + (centerMeanLap - outerMeanLap) / 22
  );
  const warmCoolBalance = clamp01Local(Math.min(warmRatio, coolRatio) * 3.2 + (1 - Math.abs(avgSat - 0.34)) * 0.45);
  const highlightClipPenalty = Math.max(0, brightClipRatio - 0.08) * 1.1;

  const visualTags = [];
  const addVis = (t) => {
    const clean = normalizeAtomicTermLocal(t);
    if (!clean || FILENAME_NOISE_RE.test(clean)) return;
    for (const part of clean.split(/[^a-z0-9]+/)) {
      if (part && part.length >= 2 && !visualTags.includes(part)) visualTags.push(part);
    }
  };

  // Solo datos ópticos objetivos verificables antes de Visión IA (sin palabras abstractas de relleno)
  const ratioWH = natW / natH;
  if (Math.abs(ratioWH - 1) <= 0.12) addVis('cuadrado');
  else if (ratioWH >= 1.65) { addVis('panoramico'); addVis('horizontal'); }
  else addVis(natH > natW ? 'vertical' : 'horizontal');

  if (nitidez >= 0.6) addVis('nitida');
  else addVis('difusa');

  return {
    tecnica,
    antiCheatCapped: tecnica < 0.35,
    visualTags,
    compositionMetrics: {
      focalSubjectScore: Number(focalSubjectScore.toFixed(2)),
      warmCoolBalance: Number(warmCoolBalance.toFixed(2)),
      highlightClipPenalty: Number(highlightClipPenalty.toFixed(2)),
      avgSaturation: Number(avgSat.toFixed(2))
    },
    technicalBreakdown: {
      calibrationVersion: 'v3.9',
      nitidez: Math.round(nitidez * 100),
      rangoDinamico: Math.round(rangoDinamico * 100),
      resolucion: Math.round(resolucion * 100),
      limpieza: Math.round(limpieza * 100),
      megapixels: Number(mp.toFixed(2)),
      width: natW,
      height: natH,
      fileSizeBytes: Math.max(0, Number(fileSizeBytes) || 0),
      antiCheatCapped: tecnica < 0.35,
      qualityTier: classifyImageQualityTier({
        dimensions: { tecnica },
        technicalBreakdown: {
          nitidez: Math.round(nitidez * 100),
          megapixels: Number(mp.toFixed(2)),
          antiCheatCapped: tecnica < 0.35
        }
      }).tier
    }
  };
}

/**
 * Clasificación confiable de calidad de imagen en 4 niveles con doble candado
 * (resolución real + calidad óptica / Técnica + nitidez):
 *   - HD+ : >= 12.0 MP, Técnica >= 0.80, Nitidez >= 70%, sin tope anti-engaño
 *   - HD  : >=  4.0 MP, Técnica >= 0.72, Nitidez >= 65%, sin tope anti-engaño
 *   - STD : >=  1.0 MP, Técnica >= 0.50, sin tope anti-engaño
 *   - REG : <   1.0 MP o Técnica < 0.50 o borrosa/recomprimida
 */
export function classifyImageQualityTier(item = {}) {
  const tb = item?.technicalBreakdown || item || {};
  const dims = item?.dimensions || {};
  const mp = Number(tb.megapixels || 0);
  const nitidez = Number(tb.nitidez ?? 0);
  const tecnica = Number(dims.tecnica ?? item?.tecnica ?? 0);
  const capped = Boolean(tb.antiCheatCapped || item?.technicalCapApplied);

  if (!capped && mp >= 12.0 && tecnica >= 0.80 && nitidez >= 70) {
    return { tier: 'HD+', label: 'Ultra / Profesional (HD+)', color: '#7C3AED', usage: 'Impresión gran formato, publicidad y exclusiva' };
  }
  if (!capped && mp >= 4.0 && tecnica >= 0.72 && nitidez >= 65) {
    return { tier: 'HD', label: 'Alta Definición (HD)', color: '#137333', usage: 'Impresión, editorial profesional y comercial' };
  }
  if (!capped && mp >= 1.0 && tecnica >= 0.50) {
    return { tier: 'STD', label: 'Calidad Estándar (STD)', color: '#0B57D0', usage: 'Web, redes sociales, prensa digital y recreativo' };
  }
  return { tier: 'REG', label: 'Calidad Regular (REG)', color: '#5F6368', usage: 'Referencia visual, testimonio o archivo documental' };
}

export function formatImageDimensionsLine(tb = null) {
  if (!tb || typeof tb !== 'object') return 'Tamaño original no disponible';
  const parts = [];
  if (Number(tb.width) > 0 && Number(tb.height) > 0) {
    parts.push(`${Math.round(tb.width)} × ${Math.round(tb.height)} px`);
  }
  if (Number(tb.megapixels) > 0) {
    parts.push(`${Number(tb.megapixels).toFixed(2)} MP`);
  }
  const bytes = Number(tb.fileSizeBytes || 0);
  if (bytes > 0) {
    parts.push(bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(2)} MB` : `${Math.round(bytes / 1024)} KB`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'Tamaño original no disponible';
}

const COMMERCIAL_HINT_RE = /^(producto|marca|industria|petroleo|maquinaria|vehiculo|camioneta|arquitectura|edificio|alimento|ropa|equipo|construccion|tecnologia|comercial)$/;
const CULTURAL_HINT_RE = /^(paisaje|laguna|rio|mar|montana|bosque|ciudad|pueblo|calle|plaza|arte|escultura|museo|cultura|patrimonio|tradicion|cotidiano|naturaleza|ambiente)$/;

/**
 * Calcula las 5 dimensiones POND de manera independiente y discriminativa a partir de
 * métricas de píxeles, geografía macro validada y etiquetas atómicas saneadas.
 */
export function computeDiscriminativeDimensions({
  tags = [],
  geografia = null,
  technicalBreakdown = null,
  compositionMetrics = null,
  tecnica = null,
  aspect = 1.33,
  isFromEvent = false
} = {}) {
  const cleanTerms = [];
  for (const t of Array.isArray(tags) ? tags : []) {
    const term = normalizeAtomicTermLocal(typeof t === 'string' ? t : t?.termino);
    if (term && !FILENAME_NOISE_RE.test(term) && !/^\d{6,}$/.test(term) && !cleanTerms.includes(term)) {
      cleanTerms.push(term);
    }
  }

  const tech = tecnica !== null && tecnica !== undefined && tecnica !== '' && Number.isFinite(Number(tecnica))
    ? clamp01Local(tecnica)
    : Number((technicalBreakdown
      ? (0.35 * technicalBreakdown.nitidez + 0.25 * technicalBreakdown.rangoDinamico + 0.20 * technicalBreakdown.resolucion + 0.20 * technicalBreakdown.limpieza) / 100
      : (aspect >= 1 ? 0.62 : 0.65)).toFixed(2));

  const resScore = technicalBreakdown ? clamp01Local((technicalBreakdown.resolucion || 0) / 100) : 0.45;
  const cleanScore = technicalBreakdown ? clamp01Local((technicalBreakdown.limpieza || 0) / 100) : 0.55;
  const sharpScore = technicalBreakdown ? clamp01Local((technicalBreakdown.nitidez || 0) / 100) : 0.55;
  const dynScore = technicalBreakdown ? clamp01Local((technicalBreakdown.rangoDinamico || 0) / 100) : 0.55;

  const focalSubj = compositionMetrics?.focalSubjectScore ?? 0.48;
  const warmCool = compositionMetrics?.warmCoolBalance ?? 0.45;
  const clipPen = compositionMetrics?.highlightClipPenalty ?? 0;

  // 1. POND* Social (peso 0.15): densidad de términos descriptivos reales (hacia K=42) + foco/evento
  const semanticRichness = Math.min(1, cleanTerms.length / 24);
  const social = Number(clamp01Local(0.32 + 0.44 * semanticRichness + 0.16 * focalSubj + (isFromEvent ? 0.12 : 0)).toFixed(2));

  // 3. POND+ Artística (peso 0.25): contraste sujeto-fondo, armonía cálido/frío y rango dinámico
  const artistica = Number(clamp01Local(0.24 + 0.30 * focalSubj + 0.24 * warmCool + 0.22 * dynScore - clipPen).toFixed(2));

  // 4. POND$ Comercial (peso 0.15): piso bajo para documental cotidiano; sube por resolución útil >=2MP + limpieza + términos de mercado
  const commercialMatches = cleanTerms.filter((t) => COMMERCIAL_HINT_RE.test(t)).length;
  const commBonus = Math.min(0.22, commercialMatches * 0.08);
  const usableRes = resScore < 0.50 ? resScore * 0.65 : resScore;
  const comercial = Number(clamp01Local(0.08 + 0.48 * usableRes + 0.14 * cleanScore + 0.10 * sharpScore + commBonus).toFixed(2));

  // 5. POND# Cultural (peso 0.20): geografía macro validada + contexto territorial/ambiental
  const macro = geografia?.macro || {};
  const hasPais = Boolean(macro.pais && !/pendiente|local/i.test(macro.pais));
  const hasRegionOrCity = Boolean((macro.ciudad || macro.region) && !/pendiente|dispositivo/i.test(macro.ciudad || macro.region));
  const geoScore = (hasPais ? 0.22 : 0.06) + (hasRegionOrCity ? 0.18 : 0.04);
  const culturalMatches = cleanTerms.filter((t) => CULTURAL_HINT_RE.test(t)).length;
  const cultTagScore = Math.min(0.26, (cleanTerms.length / 18) * 0.16 + culturalMatches * 0.06);
  const cultural = Number(clamp01Local(0.16 + geoScore + cultTagScore + 0.14 * warmCool).toFixed(2));

  return {
    social,
    tecnica: Number(tech.toFixed(2)),
    artistica,
    comercial,
    cultural,
    control: 0
  };
}

/**
 * Clasifica etiquetas atómicas puras en las 5 dimensiones para alinear offline y servidor.
 */
export function classifyAtomicTagsByDimension(tags = [], geoTerms = [], visualTags = []) {
  const toAtoms = (arr) => {
    const out = [];
    for (const raw of Array.isArray(arr) ? arr : []) {
      const term = normalizeAtomicTermLocal(typeof raw === 'string' ? raw : raw?.termino);
      if (term && !FILENAME_NOISE_RE.test(term) && !/^\d{6,}$/.test(term) && !out.includes(term)) {
        out.push(term);
      }
    }
    return out;
  };
  const all = toAtoms(tags);
  const geoSet = new Set(toAtoms(geoTerms));
  const visSet = new Set(toAtoms(visualTags));

  const techVocab = new Set([
    'vertical', 'horizontal', 'cuadrado', 'panoramico', 'nitida', 'definida', 'detalle',
    'difusa', 'resolucion', 'captura', 'encuadre', 'formato', 'brillo', 'exposicion',
    'optica', 'camara', 'movil', 'fotografia', 'digital'
  ]);
  const artVocab = new Set([
    'calido', 'frio', 'beige', 'rojo', 'azul', 'amarillo', 'verde', 'turquesa',
    'cian', 'celeste', 'naranja', 'terroso', 'morado', 'violeta', 'rosa', 'blanco',
    'negro', 'gris', 'monocromo', 'dorado', 'pastel', 'vibrante', 'saturado',
    'composicion', 'armonia', 'contraste', 'suave', 'suavidad', 'tenue', 'mate',
    'uniforme', 'luz', 'sombra', 'sombras', 'reflejo', 'reflejos', 'textura',
    'trama', 'simetria', 'tercio', 'tonal', 'geometria', 'silueta', 'dramatico',
    'dramatismo', 'enfoque', 'desenfoque', 'profundidad', 'diseno', 'grafico',
    'ilustracion', 'arte', 'minimalista', 'misterio', 'intimidad', 'sobriedad',
    'sobrio', 'frescura', 'pureza', 'amplitud', 'serenidad', 'estabilidad',
    'calidez', 'acogedor', 'calma', 'nostalgia', 'energia', 'dinamismo',
    'expresivo', 'delicado', 'relieve', 'riqueza', 'volumen', 'perspectiva',
    'lineas', 'equilibrio', 'luminoso', 'iluminado', 'oscuro', 'nocturno',
    'penumbra', 'claro', 'neutro', 'equilibrado'
  ]);

  const cultural = Array.from(new Set(all.filter((t) => geoSet.has(t) || CULTURAL_HINT_RE.test(t))));
  const culturalSet = new Set(cultural);
  const tecnica = all.filter((t) => !culturalSet.has(t) && (techVocab.has(t) || visSet.has(t) && techVocab.has(t)));
  const techSet = new Set(tecnica);
  const artistica = all.filter((t) => !culturalSet.has(t) && !techSet.has(t) && artVocab.has(t));
  const artSet = new Set(artistica);
  const social = all.filter((t) => !culturalSet.has(t) && !techSet.has(t) && !artSet.has(t));
  const comercial = all.filter((t) => COMMERCIAL_HINT_RE.test(t)).slice(0, 8);

  return { social, tecnica, artistica, comercial, cultural };
}

/**
 * Evaluador offline determinista de IDU + 6D (5 POND + OPOND) + Ω + JPK/VF
 * alineado con server/config/economics.json (incluye tope anti-trampa si POND/ < 0.35).
 */
export function analyzeOfflineIdu({
  id,
  title,
  thumbnailUrl,
  aspect = 1.33,
  baseW = 185,
  baseH = 140,
  tags = [],
  geografia,
  authorRole = 'PI',
  dimensions,
  technicalBreakdown = null,
  compositionMetrics = null,
  atomicTagsByDimension = null,
  sourceMetadata = null
}) {
  const cleanTags = Array.isArray(tags) ? tags.slice(0, 180) : [];
  const dims = dimensions || computeDiscriminativeDimensions({
    tags: cleanTags,
    geografia,
    technicalBreakdown,
    compositionMetrics,
    aspect
  });
  const weightedSum =
    0.15 * clamp01Local(dims.social) +
    0.25 * clamp01Local(dims.tecnica) +
    0.25 * clamp01Local(dims.artistica) +
    0.15 * clamp01Local(dims.comercial) +
    0.20 * clamp01Local(dims.cultural);
  const rawOmega = weightedSum - 2.0 * clamp01Local(dims.control);
  const technicalCapApplied = clamp01Local(dims.tecnica) < 0.35 && rawOmega > 0.5;
  const omega = Number(Math.max(0, clamp01Local(dims.tecnica) < 0.35 ? Math.min(rawOmega, 0.5) : rawOmega).toFixed(4));
  const jpk = Number((25 * Math.pow(omega, 1.5)).toFixed(2));
  const vfUsd = jpk;
  const uid = id || `IDU-GP-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const byDim = atomicTagsByDimension || classifyAtomicTagsByDimension(cleanTags);

  return {
    id: uid,
    iduId: uid,
    title: title || 'UF Dispositivo',
    sourceMetadata: sourceMetadata || null,
    authorRole,
    thumbnailUrl,
    mediaUrl: thumbnailUrl,
    aspect,
    baseW,
    baseH,
    dimensions: dims,
    omega,
    technicalCapApplied,
    technicalBreakdown,
    compositionMetrics,
    clusterKc: 1,
    jpk,
    vfUsd,
    available: (dims.control || 0) <= 0.5 && omega > 0,
    licenses: {
      total: { priceUsd: vfUsd, available: true },
      parcial: { priceUsd: Number((vfUsd * 0.09).toFixed(4)), available: true },
      contemplativa: { priceUsd: Number((vfUsd * 0.005).toFixed(4)), available: true }
    },
    tags: cleanTags,
    atomicTagsByDimension: byDim,
    atomicTagsCount: cleanTags.length,
    geografia: geografia || { macro: { pais: 'pendiente-ubicacion-macro', ciudad: null }, es_espacio_publico: true },
    reservedData: { geoExact: null },
    isUserUpload: true
  };
}
