/**
 * Puente local y bóveda offline "Galeria JoubiPick".
 * - En PWA web: persiste miniaturas, IDUs y consentimiento legal en IndexedDB (+ OPFS si hay contexto seguro).
 * - En Android nativo (Capacitor APK): preparado para crear /Pictures/Galeria JoubiPick automáticamente como WhatsApp/Instagram.
 */

export const VAULT_FOLDER_NAME = 'Galeria JoubiPick';
const ALT_NATIVE_FOLDER_NAME = 'JoubiPick';
const DB_NAME = 'joubipick_galeria_v1';
const DB_VERSION = 1;
const STORE_ITEMS = 'items';
const STORE_META = 'meta';
const CONSENT_KEY = 'joubipick_consent_v1';
const CAMERA_CFG_KEY = 'joubipick_camera_cfg_v1';
const LINKED_DIR_KEY = 'joubipick_linked_dir_handle_v1';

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

export async function ensureVaultFolder() {
  const nativeFs = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.Filesystem : null;
  if (nativeFs?.mkdir) {
    try {
      const perm = await nativeFs.checkPermissions?.();
      if (perm && perm.publicStorage !== 'granted') {
        await nativeFs.requestPermissions?.();
      }
      await nativeFs.mkdir({
        path: VAULT_FOLDER_NAME,
        directory: 'PICTURES',
        recursive: true
      });
      return { folderName: VAULT_FOLDER_NAME, mode: 'capacitor-android', isNativeFolder: true };
    } catch {
      // Continuar con bóveda web si el permiso nativo aún no fue concedido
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
    technicalBreakdown: item.technicalBreakdown || null,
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
    await plugin.scanMediaFile({ relativePath: `Pictures/${VAULT_FOLDER_NAME}/${filename}` });
  } catch {
    // Opcional en entornos sin plugin nativo
  }
}

export async function saveFileToNativeVaultFolder(file) {
  const nativeFs = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.Filesystem : null;
  if (!nativeFs?.writeFile || !file) return false;
  try {
    await ensureVaultFolder();
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('No se pudo leer archivo'));
      reader.readAsDataURL(file);
    });
    const base64 = dataUrl.split(',')[1] || '';
    const safeName = String(file.name || `uf_${Date.now()}.jpg`).replace(/[^a-zA-Z0-9._-]/g, '_');
    await nativeFs.writeFile({
      path: `${VAULT_FOLDER_NAME}/${safeName}`,
      data: base64,
      directory: 'PICTURES',
      recursive: true
    });
    await ensureNativeGalleryMediaScan(safeName);
    return true;
  } catch {
    return false;
  }
}

export async function readNewFilesFromNativeVaultFolder(existingSignatures = new Set()) {
  const nativeFs = typeof window !== 'undefined' ? window.Capacitor?.Plugins?.Filesystem : null;
  if (!nativeFs?.readdir || !nativeFs?.readFile) {
    return { supported: false, files: [], folderName: VAULT_FOLDER_NAME };
  }
  await ensureVaultFolder();
  const files = [];
  const foldersToCheck = [VAULT_FOLDER_NAME, ALT_NATIVE_FOLDER_NAME];
  for (const folder of foldersToCheck) {
    try {
      const res = await nativeFs.readdir({ path: folder, directory: 'PICTURES' });
      const entries = Array.isArray(res?.files) ? res.files : [];
      for (const entry of entries) {
        const name = typeof entry === 'string' ? entry : entry?.name;
        if (!name || (entry?.type && entry.type !== 'file')) continue;
        if (!/\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(name)) continue;
        const sizeHint = Number(entry?.size || 0);
        if (sizeHint > 0 && existingSignatures.has(`${name}::${sizeHint}`)) continue;
        try {
          const fileData = await nativeFs.readFile({ path: `${folder}/${name}`, directory: 'PICTURES' });
          if (!fileData?.data) continue;
          const file = base64ToFile(fileData.data, name, guessMimeFromFilename(name));
          const sig = `${file.name}::${file.size}`;
          if (!existingSignatures.has(sig)) {
            files.push(file);
          }
        } catch {
          // Omitir archivo ilegible
        }
      }
    } catch {
      // Carpeta alternativa puede no existir aún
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

/**
 * Analizador objetivo local de calidad técnica fotográfica (POND/):
 *   35% Nitidez (Laplaciano focal + bordes)
 * + 25% Rango dinámico y exposición (histograma P2..P98 + recorte luces/sombras)
 * + 20% Resolución útil y compresión limpia (MP reales + bytes/píxel)
 * + 20% Limpieza de ruido e integridad de captura (ruido en zonas planas + franjas)
 */
export function measureTechnicalQuality(img, { fileSizeBytes = 0, isThumbnailOnly = false } = {}) {
  const natW = Math.max(1, img?.naturalWidth || img?.width || 1);
  const natH = Math.max(1, img?.naturalHeight || img?.height || 1);
  const maxAnalysisSide = 240;
  const scale = Math.min(1, maxAnalysisSide / Math.max(natW, natH));
  const aw = Math.max(16, Math.round(natW * scale));
  const ah = Math.max(16, Math.round(natH * scale));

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

  // 1. Nitidez (35%): Laplaciano ponderado al centro focal
  let globalLap = 0;
  let centerLap = 0;
  let centerCount = 0;
  let detailCount = 0;
  let interiorCount = 0;
  let flatNoiseSum = 0;
  let flatCount = 0;

  const x0 = Math.floor(aw * 0.2);
  const x1 = Math.ceil(aw * 0.8);
  const y0 = Math.floor(ah * 0.2);
  const y1 = Math.ceil(ah * 0.8);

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
  const focalLap = 0.65 * centerMeanLap + 0.35 * meanLap;
  const detailRatio = detailCount / Math.max(1, interiorCount);
  const nitidez = clamp01Local((focalLap / 26) * 0.65 + (detailRatio / 0.28) * 0.35);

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

  let clipped = 0;
  for (let b = 0; b <= 6; b++) clipped += hist[b];
  for (let b = 250; b <= 255; b++) clipped += hist[b];
  const clipPenalty = Math.max(0, clipped / totalPx - 0.06) * 1.4;
  const rangoDinamico = clamp01Local(spanScore * 0.65 + exposureScore * 0.35 - clipPenalty);

  // 3. Resolución real y compresión limpia (20%)
  const mp = (natW * natH) / 1_000_000;
  let resBase;
  if (isThumbnailOnly) {
    resBase = mp >= 0.08 ? 0.48 : 0.25;
  } else if (mp < 0.3) {
    resBase = 0.18;
  } else if (mp < 1.3) {
    resBase = 0.28 + ((mp - 0.3) / 1.0) * 0.24;
  } else if (mp < 5.0) {
    resBase = 0.52 + ((mp - 1.3) / 3.7) * 0.30;
  } else {
    resBase = Math.min(1, 0.82 + ((mp - 5.0) / 7.0) * 0.18);
  }
  if (!isThumbnailOnly && fileSizeBytes > 0) {
    const bpp = fileSizeBytes / (natW * natH);
    if (bpp < 0.10) resBase *= 0.72;
    else if (bpp < 0.20) resBase *= 0.86;
  }
  const resolucion = clamp01Local(resBase);

  // 4. Limpieza de ruido e integridad de captura (20%)
  const avgFlatNoise = flatCount > 20 ? flatNoiseSum / flatCount : 2.5;
  const noiseScore = clamp01Local(1 - Math.max(0, avgFlatNoise - 2.2) / 9.5);

  const checkFlatBorder = (startX, endX, startY, endY) => {
    let dark = 0;
    let bright = 0;
    let cnt = 0;
    for (let y = startY; y < endY; y++) {
      for (let x = startX; x < endX; x++) {
        const v = lum[y * aw + x];
        if (v < 16) dark++;
        if (v > 246) bright++;
        cnt++;
      }
    }
    const r = Math.max(dark, bright) / Math.max(1, cnt);
    return r > 0.88 ? 1 : 0;
  };
  const bPad = Math.max(2, Math.floor(Math.min(aw, ah) * 0.04));
  const bars =
    checkFlatBorder(0, aw, 0, bPad) +
    checkFlatBorder(0, aw, ah - bPad, ah) +
    checkFlatBorder(0, bPad, 0, ah) +
    checkFlatBorder(aw - bPad, aw, 0, ah);
  const borderPenalty = bars >= 2 ? 0.35 : bars === 1 ? 0.12 : 0;
  const limpieza = clamp01Local(noiseScore - borderPenalty);

  const tecnica = Number(
    clamp01Local(0.35 * nitidez + 0.25 * rangoDinamico + 0.20 * resolucion + 0.20 * limpieza).toFixed(2)
  );

  // 5. Extracción de atributos cromáticos y lumínicos observables desde píxeles
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let redCount = 0;
  let blueCount = 0;
  let yellowCount = 0;
  let greenCount = 0;
  for (let i = 0; i < totalPx; i += 2) {
    const o = i * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    rSum += r;
    gSum += g;
    bSum += b;
    if (r > g + 35 && r > b + 35) redCount++;
    else if (b > r + 25 && b > g + 15) blueCount++;
    else if (r > 150 && g > 130 && b < 110) yellowCount++;
    else if (g > r + 20 && g > b + 20) greenCount++;
  }
  const sampled = Math.max(1, Math.ceil(totalPx / 2));
  const avgR = rSum / sampled;
  const avgB = bSum / sampled;
  const visualTags = [];
  visualTags.push(natH >= natW ? 'vertical' : 'horizontal');
  visualTags.push(meanY < 85 ? 'oscuro' : meanY > 175 ? 'claro' : 'neutro');
  visualTags.push(avgR > avgB + 14 ? 'calido' : avgB > avgR + 14 ? 'frio' : 'beige');
  if (redCount / sampled > 0.03) visualTags.push('rojo');
  if (blueCount / sampled > 0.03) visualTags.push('azul');
  if (yellowCount / sampled > 0.04) visualTags.push('amarillo');
  if (greenCount / sampled > 0.04) visualTags.push('verde');
  visualTags.push(nitidez >= 0.6 ? 'nitida' : 'difusa');
  visualTags.push(rangoDinamico >= 0.6 ? 'contraste' : 'suave');

  return {
    tecnica,
    antiCheatCapped: tecnica < 0.35,
    visualTags,
    technicalBreakdown: {
      nitidez: Math.round(nitidez * 100),
      rangoDinamico: Math.round(rangoDinamico * 100),
      resolucion: Math.round(resolucion * 100),
      limpieza: Math.round(limpieza * 100),
      megapixels: Number(mp.toFixed(2)),
      width: natW,
      height: natH,
      antiCheatCapped: tecnica < 0.35
    }
  };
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
  technicalBreakdown = null
}) {
  const cleanTags = Array.isArray(tags) ? tags.slice(0, 180) : [];
  const kFactor = Math.min(1, cleanTags.length / 18);
  const dims = dimensions || {
    social: Number((0.45 + kFactor * 0.45).toFixed(2)),
    tecnica: Number((technicalBreakdown ? (0.35 * technicalBreakdown.nitidez + 0.25 * technicalBreakdown.rangoDinamico + 0.20 * technicalBreakdown.resolucion + 0.20 * technicalBreakdown.limpieza) / 100 : (aspect >= 1 ? 0.62 : 0.65)).toFixed(2)),
    artistica: Number((0.55 + kFactor * 0.25).toFixed(2)),
    comercial: Number((0.48 + kFactor * 0.32).toFixed(2)),
    cultural: Number((0.50 + kFactor * 0.32).toFixed(2)),
    control: 0
  };
  const weightedSum =
    0.15 * clamp01Local(dims.social) +
    0.25 * clamp01Local(dims.tecnica) +
    0.25 * clamp01Local(dims.artistica) +
    0.15 * clamp01Local(dims.comercial) +
    0.20 * clamp01Local(dims.cultural);
  const rawOmega = weightedSum - 2.0 * clamp01Local(dims.control);
  const technicalCapApplied = clamp01Local(dims.tecnica) < 0.35 && rawOmega > 0.5;
  const omega = Number(Math.max(0, clamp01Local(dims.tecnica) < 0.35 ? Math.min(rawOmega, 0.5) : rawOmega).toFixed(4));
  const jpk = Number((500 * Math.pow(omega, 1.5)).toFixed(2));
  const vfUsd = Number((jpk * 0.05).toFixed(2));
  const uid = id || `IDU-GP-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    id: uid,
    iduId: uid,
    title: title || 'UF Dispositivo',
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
    clusterKc: 1,
    jpk,
    vfUsd,
    available: (dims.control || 0) <= 0.5 && omega > 0,
    licenses: {
      total: { priceUsd: vfUsd },
      parcial: { priceUsd: Number((vfUsd * 0.1).toFixed(4)) },
      contemplativa: { priceUsd: Number((vfUsd * 0.005).toFixed(4)) }
    },
    tags: cleanTags,
    atomicTagsCount: cleanTags.length,
    geografia: geografia || { macro: { ciudad: 'Dispositivo Local', pais: 'Galeria JoubiPick' }, es_espacio_publico: true },
    reservedData: { geoExact: null },
    isUserUpload: true
  };
}
