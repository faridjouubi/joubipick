/**
 * Continuidad Soberana en Carpeta Local Sincronizada (/JoubiPick/) — Cero OAuth, Cero Google Cloud ($0/mes).
 * Disponible en Venezuela y cualquier país del mundo:
 * - PC / Chrome / Edge: vincula una carpeta elegida por el usuario (ej. sincronizada con Drive, MEGA, Dropbox, OneDrive o Syncthing)
 *   para mantener /originales/ (<IDU>__<archivo>) + indice_ad_idu.json (geoExact: null).
 * - APK Android nativo (Capacitor Filesystem): mantiene /Documents/Galeria JoubiPick/originales/ + indice_ad_idu.json.
 * - Navegador móvil web (sin showDirectoryPicker): permite guardar/restaurar indice_ad_idu.json directamente.
 */

import {
  DRIVE_ORIGINALS_FOLDER_NAME,
  DRIVE_INDEX_FILENAME,
  buildDriveOriginalFilename,
  sanitizeItemForCloudIndex
} from './cloudDriveSync.js';

export const LOCAL_CONTINUITY_CFG_KEY = 'joubipick_local_continuity_cfg_v1';
export const NATIVE_CONTINUITY_ROOT = 'Galeria JoubiPick';
export const NATIVE_CONTINUITY_DIRECTORY = 'DOCUMENTS';
export const NATIVE_CONTINUITY_FALLBACK_DIRECTORIES = Object.freeze(['DOCUMENTS', 'EXTERNAL', 'DATA']);

export function resolveNativeContinuityPathLabel(directory) {
  if (directory === 'EXTERNAL') return `/Android/data/com.joubipick.app/files/${NATIVE_CONTINUITY_ROOT}`;
  if (directory === 'DATA') return `/AppData/${NATIVE_CONTINUITY_ROOT}`;
  return `/Documents/${NATIVE_CONTINUITY_ROOT}`;
}

const _localSession = {
  busy: false,
  busyMessage: ''
};

export function getLocalContinuityConfig() {
  const defaults = {
    folderName: '',
    autoBackupOriginals: true,
    autoSyncIndex: true,
    autoBridgeUfi: true,
    lastSyncAt: null,
    lastRestoreAt: null,
    syncedOriginalsCount: 0,
    lastIndexCount: 0,
    lastError: ''
  };
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(LOCAL_CONTINUITY_CFG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...defaults,
          ...parsed,
          folderName: String(parsed?.folderName || ''),
          autoBackupOriginals: parsed?.autoBackupOriginals !== false,
          autoSyncIndex: parsed?.autoSyncIndex !== false,
          autoBridgeUfi: parsed?.autoBridgeUfi !== false,
          syncedOriginalsCount: Number(parsed?.syncedOriginalsCount || 0) || 0,
          lastIndexCount: Number(parsed?.lastIndexCount || 0) || 0,
          lastError: String(parsed?.lastError || '')
        };
      }
    }
  } catch {}
  return defaults;
}

export function saveLocalContinuityConfig(partial = {}) {
  const current = getLocalContinuityConfig();
  const next = {
    ...current,
    ...partial,
    folderName: partial.folderName !== undefined ? String(partial.folderName || '') : current.folderName,
    autoBackupOriginals: partial.autoBackupOriginals !== undefined ? Boolean(partial.autoBackupOriginals) : current.autoBackupOriginals,
    autoSyncIndex: partial.autoSyncIndex !== undefined ? Boolean(partial.autoSyncIndex) : current.autoSyncIndex,
    autoBridgeUfi: partial.autoBridgeUfi !== undefined ? Boolean(partial.autoBridgeUfi) : current.autoBridgeUfi
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCAL_CONTINUITY_CFG_KEY, JSON.stringify(next));
    }
  } catch {}
  return next;
}

export function setLocalContinuityBusy(busy, busyMessage = '') {
  _localSession.busy = Boolean(busy);
  _localSession.busyMessage = busy ? String(busyMessage || 'Sincronizando carpeta local…') : '';
}

export function getLocalContinuityStatus({
  linkedHandle = null,
  permissionState = 'none',
  isNativeApp = false,
  fsaSupported = false
} = {}) {
  const cfg = getLocalContinuityConfig();
  let mode = 'mobile-file';
  let ready = false;
  let needsPermission = false;
  let folderName = cfg.folderName || '';

  if (isNativeApp) {
    mode = 'capacitor-android';
    ready = true;
    folderName = `/Documents/${NATIVE_CONTINUITY_ROOT}`;
  } else if (fsaSupported) {
    mode = 'fsa-folder';
    if (linkedHandle) {
      folderName = linkedHandle.name || folderName || 'JoubiPick';
      needsPermission = permissionState !== 'granted';
      ready = true;
    }
  }

  return {
    ...cfg,
    mode,
    ready,
    needsPermission,
    permissionState,
    folderName,
    busy: Boolean(_localSession.busy),
    busyMessage: _localSession.busyMessage || ''
  };
}

export async function ensureLocalFolderPermission(dirHandle, { interactive = false } = {}) {
  if (!dirHandle) return { granted: false, state: 'none' };
  try {
    let state = typeof dirHandle.queryPermission === 'function'
      ? await dirHandle.queryPermission({ mode: 'readwrite' })
      : 'granted';
    if (state !== 'granted' && interactive && typeof dirHandle.requestPermission === 'function') {
      state = await dirHandle.requestPermission({ mode: 'readwrite' });
    }
    return { granted: state === 'granted', state: state || 'prompt' };
  } catch {
    return { granted: false, state: 'denied' };
  }
}

export async function ensureLocalFolderStructure(dirHandle) {
  if (!dirHandle || typeof dirHandle.getDirectoryHandle !== 'function') {
    throw new Error('Se requiere un FileSystemDirectoryHandle válido.');
  }
  const originalsDir = await dirHandle.getDirectoryHandle(DRIVE_ORIGINALS_FOLDER_NAME, { create: true });
  return {
    ok: true,
    folderName: dirHandle.name || 'JoubiPick',
    originalsDir
  };
}

export async function writeOriginalToLocalFolder({ dirHandle, item, file } = {}) {
  if (!dirHandle || !item?.id || !file) {
    throw new Error('Se requiere dirHandle, item.id y file para respaldar original HD.');
  }
  const { originalsDir } = await ensureLocalFolderStructure(dirHandle);
  const targetName = buildDriveOriginalFilename(item.id, file.name || `${item.id}.jpg`);

  try {
    const existingHandle = await originalsDir.getFileHandle(targetName, { create: false });
    if (existingHandle) {
      return { ok: true, name: targetName, skippedExisting: true };
    }
  } catch {
    // No existe aún: continuar para escribir el original
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const fileHandle = await originalsDir.getFileHandle(targetName, { create: true });
  const writable = await fileHandle.createWritable();
  try {
    await writable.write(bytes);
  } finally {
    await writable.close();
  }
  return { ok: true, name: targetName, skippedExisting: false };
}

export async function writeIndexToLocalFolder({ dirHandle, payload } = {}) {
  if (!dirHandle || !payload || typeof payload !== 'object') {
    throw new Error('Se requiere dirHandle y payload válido.');
  }
  const safePayload = {
    ...payload,
    reservedDataNotice: 'geoExact siempre aislado (null)',
    items: (Array.isArray(payload.items) ? payload.items : []).map(sanitizeItemForCloudIndex).filter(Boolean)
  };
  safePayload.count = safePayload.items.length;

  const fileHandle = await dirHandle.getFileHandle(DRIVE_INDEX_FILENAME, { create: true });
  const writable = await fileHandle.createWritable();
  try {
    await writable.write(JSON.stringify(safePayload, null, 2));
  } finally {
    await writable.close();
  }
  return {
    ok: true,
    fileName: DRIVE_INDEX_FILENAME,
    count: safePayload.count,
    updatedAt: safePayload.updatedAt
  };
}

export async function readIndexFromLocalFolder({ dirHandle } = {}) {
  if (!dirHandle || typeof dirHandle.getFileHandle !== 'function') {
    throw new Error('Se requiere dirHandle válido para restaurar.');
  }
  let fileHandle;
  try {
    fileHandle = await dirHandle.getFileHandle(DRIVE_INDEX_FILENAME, { create: false });
  } catch {
    return {
      ok: false,
      notFound: true,
      error: `No se encontró ${DRIVE_INDEX_FILENAME} dentro de "${dirHandle.name || 'la carpeta vinculada'}".`
    };
  }
  const file = await fileHandle.getFile();
  const text = await file.text();
  return parseContinuityIndexFile(text);
}

export function uint8ToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(arr).toString('base64');
  }
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < arr.length; i += chunk) {
    bin += String.fromCharCode(...arr.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export async function writeOriginalToNativeContinuity({ nativeFs, item, file } = {}) {
  if (!nativeFs?.writeFile || !item?.id || !file) {
    return { ok: false, skipped: true };
  }
  const targetName = buildDriveOriginalFilename(item.id, file.name || `${item.id}.jpg`);
  const relPath = `${NATIVE_CONTINUITY_ROOT}/${DRIVE_ORIGINALS_FOLDER_NAME}/${targetName}`;

  const bytes = new Uint8Array(await file.arrayBuffer());
  const base64 = uint8ToBase64(bytes);
  let lastErr = null;

  for (const directory of NATIVE_CONTINUITY_FALLBACK_DIRECTORIES) {
    if (typeof nativeFs.stat === 'function') {
      try {
        const st = await nativeFs.stat({ path: relPath, directory });
        if (st) return { ok: true, name: targetName, directory, skippedExisting: true };
      } catch {
        // No existe aún en este directorio
      }
    }
    try {
      if (typeof nativeFs.mkdir === 'function') {
        await nativeFs.mkdir({
          path: `${NATIVE_CONTINUITY_ROOT}/${DRIVE_ORIGINALS_FOLDER_NAME}`,
          directory,
          recursive: true
        }).catch(() => {});
      }
      await nativeFs.writeFile({
        path: relPath,
        data: base64,
        directory,
        recursive: true
      });
      return { ok: true, name: targetName, directory, skippedExisting: false };
    } catch (err) {
      lastErr = err;
    }
  }
  if (lastErr) throw lastErr;
  return { ok: false, skipped: true };
}

export async function writeIndexToNativeContinuity({ nativeFs, payload } = {}) {
  if (!nativeFs?.writeFile || !payload || typeof payload !== 'object') {
    throw new Error('Filesystem nativo no disponible.');
  }
  const safePayload = {
    ...payload,
    reservedDataNotice: 'geoExact siempre aislado (null)',
    items: (Array.isArray(payload.items) ? payload.items : []).map(sanitizeItemForCloudIndex).filter(Boolean)
  };
  safePayload.count = safePayload.items.length;
  const serialized = JSON.stringify(safePayload, null, 2);
  let lastErr = null;

  for (const directory of NATIVE_CONTINUITY_FALLBACK_DIRECTORIES) {
    try {
      if (typeof nativeFs.mkdir === 'function') {
        await nativeFs.mkdir({
          path: NATIVE_CONTINUITY_ROOT,
          directory,
          recursive: true
        }).catch(() => {});
      }
      await nativeFs.writeFile({
        path: `${NATIVE_CONTINUITY_ROOT}/${DRIVE_INDEX_FILENAME}`,
        data: serialized,
        directory,
        encoding: 'utf8',
        recursive: true
      });
      return {
        ok: true,
        fileName: DRIVE_INDEX_FILENAME,
        directory,
        folderLabel: resolveNativeContinuityPathLabel(directory),
        count: safePayload.count,
        updatedAt: safePayload.updatedAt
      };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('No se pudo guardar el respaldo en ningún directorio nativo.');
}

export async function readIndexFromNativeContinuity({ nativeFs } = {}) {
  if (!nativeFs?.readFile) {
    return { ok: false, notFound: true, error: 'Filesystem nativo no disponible.' };
  }
  for (const directory of NATIVE_CONTINUITY_FALLBACK_DIRECTORIES) {
    try {
      const res = await nativeFs.readFile({
        path: `${NATIVE_CONTINUITY_ROOT}/${DRIVE_INDEX_FILENAME}`,
        directory,
        encoding: 'utf8'
      });
      if (res?.data) {
        const parsed = await parseContinuityIndexFile(res.data);
        if (parsed.ok) return { ...parsed, directory, folderLabel: resolveNativeContinuityPathLabel(directory) };
      }
    } catch {
      // Probar siguiente directorio de respaldo (DOCUMENTS -> EXTERNAL -> DATA)
    }
  }
  return {
    ok: false,
    notFound: true,
    error: `Aún no existe ${DRIVE_INDEX_FILENAME} en la carpeta de respaldo de JoubiPick.`
  };
}

export function downloadContinuityIndexFile(payload) {
  const safePayload = {
    ...(payload || {}),
    reservedDataNotice: 'geoExact siempre aislado (null)',
    items: (Array.isArray(payload?.items) ? payload.items : []).map(sanitizeItemForCloudIndex).filter(Boolean)
  };
  safePayload.count = safePayload.items.length;
  const blob = new Blob([JSON.stringify(safePayload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = DRIVE_INDEX_FILENAME;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return {
    ok: true,
    fileName: DRIVE_INDEX_FILENAME,
    count: safePayload.count,
    updatedAt: safePayload.updatedAt || new Date().toISOString()
  };
}

export async function parseContinuityIndexFile(input) {
  let rawText = '';
  if (typeof input === 'string') {
    rawText = input;
  } else if (input && typeof input.text === 'function') {
    rawText = await input.text();
  }
  let parsed = null;
  try {
    parsed = JSON.parse(rawText || '{}');
  } catch {
    return { ok: false, notFound: false, error: `Archivo ${DRIVE_INDEX_FILENAME} no contiene JSON válido.` };
  }
  const rawItems = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.items) ? parsed.items : null);
  if (!rawItems) {
    return { ok: false, notFound: false, error: `El archivo no contiene el arreglo de fichas AD/IDU.` };
  }
  const sanitizedItems = rawItems.map(sanitizeItemForCloudIndex).filter(Boolean);
  return {
    ok: true,
    payload: {
      ...(Array.isArray(parsed) ? { app: 'JoubiPick' } : parsed),
      reservedDataNotice: 'geoExact siempre aislado (null)',
      count: sanitizedItems.length,
      gpIds: Array.isArray(parsed?.gpIds) ? parsed.gpIds.filter(Boolean) : [],
      collections: Array.isArray(parsed?.collections) ? parsed.collections : [],
      items: sanitizedItems
    }
  };
}
