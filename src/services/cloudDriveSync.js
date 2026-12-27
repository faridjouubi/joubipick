/**
 * Conector de Continuidad Soberana en la Nube del Usuario:
 * Carpeta /JoubiPick/ en Google Drive <-> Índice UFI (Arquitectura Costo Cero, $0/mes).
 *
 * Principios inviolables:
 * 1. Alcance OAuth mínimo: `https://www.googleapis.com/auth/drive.file`
 *    (la app solo ve y administra los archivos/carpetas que ella misma crea en /JoubiPick/).
 * 2. Soberanía de originales: /JoubiPick/originales/ guarda cada fotografía HD original.
 * 3. Índice incremental: /JoubiPick/indice_ad_idu.json guarda fichas AD/IDU, favoritos GP y colecciones.
 * 4. Privacidad estricta: geoExact siempre null en todo objeto persistido o compartido en nube / UFI.
 */

import { evaluateUfiPublicationEligibility } from '../domain/ufiPrivacyPolicy.js';

export const DRIVE_CONFIG_KEY = 'joubipick_gdrive_config_v1';
export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const DRIVE_ROOT_FOLDER_NAME = 'JoubiPick';
export const DRIVE_ORIGINALS_FOLDER_NAME = 'originales';
export const DRIVE_INDEX_FILENAME = 'indice_ad_idu.json';
export const CLOUD_INDEX_SCHEMA = 'joubipick-cloud-index-v1';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

const _session = {
  accessToken: '',
  expiresAtMs: 0,
  busy: false,
  busyMessage: ''
};

let _gisLoadPromise = null;

function getDefaultEnvClientId() {
  try {
    return String(
      (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GOOGLE_DRIVE_CLIENT_ID) || ''
    ).trim();
  } catch {
    return '';
  }
}

export function getDriveConfig() {
  const defaults = {
    clientId: getDefaultEnvClientId(),
    autoBackupOriginals: true,
    autoSyncIndex: true,
    autoBridgeUfi: true,
    rootFolderId: '',
    originalsFolderId: '',
    indexFileId: '',
    lastSyncAt: null,
    lastRestoreAt: null,
    syncedOriginalsCount: 0,
    lastIndexCount: 0,
    lastError: ''
  };
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(DRIVE_CONFIG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const mergedClientId = String(parsed?.clientId ?? '').trim() || defaults.clientId;
        return {
          ...defaults,
          ...parsed,
          clientId: mergedClientId,
          autoBackupOriginals: parsed?.autoBackupOriginals !== false,
          autoSyncIndex: parsed?.autoSyncIndex !== false,
          autoBridgeUfi: parsed?.autoBridgeUfi !== false,
          rootFolderId: String(parsed?.rootFolderId || ''),
          originalsFolderId: String(parsed?.originalsFolderId || ''),
          indexFileId: String(parsed?.indexFileId || ''),
          syncedOriginalsCount: Number(parsed?.syncedOriginalsCount || 0) || 0,
          lastIndexCount: Number(parsed?.lastIndexCount || 0) || 0,
          lastError: String(parsed?.lastError || '')
        };
      }
    }
  } catch {}
  return defaults;
}

export function saveDriveConfig(partial = {}) {
  const current = getDriveConfig();
  const next = {
    ...current,
    ...partial,
    clientId: partial.clientId !== undefined ? String(partial.clientId || '').trim() : current.clientId,
    autoBackupOriginals: partial.autoBackupOriginals !== undefined ? Boolean(partial.autoBackupOriginals) : current.autoBackupOriginals,
    autoSyncIndex: partial.autoSyncIndex !== undefined ? Boolean(partial.autoSyncIndex) : current.autoSyncIndex,
    autoBridgeUfi: partial.autoBridgeUfi !== undefined ? Boolean(partial.autoBridgeUfi) : current.autoBridgeUfi
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(DRIVE_CONFIG_KEY, JSON.stringify(next));
    }
  } catch {}
  return next;
}

export function isDriveSessionActive(nowMs = Date.now()) {
  return Boolean(_session.accessToken) && Number(_session.expiresAtMs || 0) > nowMs + 15000;
}

export function getDriveAccessToken(nowMs = Date.now()) {
  return isDriveSessionActive(nowMs) ? _session.accessToken : '';
}

export function setDriveBusyState(busy, busyMessage = '') {
  _session.busy = Boolean(busy);
  _session.busyMessage = busy ? String(busyMessage || 'Sincronizando con Google Drive…') : '';
}

export function getDriveSyncStatus() {
  const cfg = getDriveConfig();
  return {
    ...cfg,
    connected: isDriveSessionActive(),
    expiresAtMs: _session.expiresAtMs || 0,
    busy: Boolean(_session.busy),
    busyMessage: _session.busyMessage || ''
  };
}

export function loadGoogleIdentityScript() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google Identity Services requiere entorno de navegador.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve(window.google.accounts.oauth2);
  }
  if (_gisLoadPromise) return _gisLoadPromise;

  _gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google?.accounts?.oauth2));
      existing.addEventListener('error', () => reject(new Error('No se pudo cargar Google Identity Services.')));
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.oauth2) {
        resolve(window.google.accounts.oauth2);
      } else {
        _gisLoadPromise = null;
        reject(new Error('Google Identity Services no inicializó oauth2.'));
      }
    };
    script.onerror = () => {
      _gisLoadPromise = null;
      reject(new Error('Sin conexión o bloqueado al cargar Google Identity Services.'));
    };
    document.head.appendChild(script);
  });

  return _gisLoadPromise;
}

export async function requestDriveAccessToken({ clientId = '', prompt = '' } = {}) {
  const cleanClientId = String(clientId || getDriveConfig().clientId || '').trim();
  if (!cleanClientId) {
    return {
      ok: false,
      error: 'Falta el Google Cloud OAuth Client ID (configúralo gratis en 4 pasos debajo).'
    };
  }
  try {
    const oauth2 = await loadGoogleIdentityScript();
    return await new Promise((resolve) => {
      let settled = false;
      const tokenClient = oauth2.initTokenClient({
        client_id: cleanClientId,
        scope: DRIVE_FILE_SCOPE,
        callback: (resp) => {
          if (settled) return;
          settled = true;
          if (!resp || resp.error || !resp.access_token) {
            const errMsg = resp?.error_description || resp?.error || 'Autorización cancelada';
            saveDriveConfig({ lastError: String(errMsg) });
            resolve({ ok: false, error: String(errMsg) });
            return;
          }
          const expiresIn = Math.max(60, Number(resp.expires_in) || 3500);
          _session.accessToken = resp.access_token;
          _session.expiresAtMs = Date.now() + expiresIn * 1000;
          saveDriveConfig({ lastError: '' });
          resolve({
            ok: true,
            accessToken: resp.access_token,
            expiresIn
          });
        },
        error_callback: (err) => {
          if (settled) return;
          settled = true;
          const errMsg = err?.message || err?.type || 'No se pudo abrir la ventana de Google OAuth';
          saveDriveConfig({ lastError: String(errMsg) });
          resolve({ ok: false, error: String(errMsg) });
        }
      });
      tokenClient.requestAccessToken({ prompt });
    });
  } catch (err) {
    const msg = err?.message || 'Error al iniciar OAuth con Google Drive';
    saveDriveConfig({ lastError: msg });
    return { ok: false, error: msg };
  }
}

export function disconnectDriveSession() {
  const token = _session.accessToken;
  _session.accessToken = '';
  _session.expiresAtMs = 0;
  _session.busy = false;
  _session.busyMessage = '';
  try {
    if (token && typeof window !== 'undefined' && window.google?.accounts?.oauth2?.revoke) {
      window.google.accounts.oauth2.revoke(token, () => {});
    }
  } catch {}
  return getDriveSyncStatus();
}

export function sanitizeDriveFilename(name = 'archivo.jpg') {
  const cleaned = String(name || 'archivo.jpg')
    .replace(/[\\/:*?"<>|\u0000-\u001F]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return (cleaned || 'archivo.jpg').slice(0, 120);
}

export function buildDriveOriginalFilename(iduId, originalName = 'imagen.jpg') {
  const cleanId = sanitizeDriveFilename(String(iduId || 'IDU-LOCAL')).slice(0, 48);
  const cleanName = sanitizeDriveFilename(originalName);
  return `${cleanId}__${cleanName}`;
}

function isSvgPlaceholderItem(item) {
  const url = String(item?.thumbnailUrl || item?.mediaUrl || '');
  if (/^data:image\/svg\+xml/i.test(url)) return true;
  if (item?.sourceMetadata?.unreadableFormat) return true;
  return false;
}

export function sanitizeItemForCloudIndex(item) {
  if (!item || typeof item !== 'object') return null;
  const plain = typeof item.toJSON === 'function' ? item.toJSON() : { ...item };
  const safeGeo = plain.geografia && typeof plain.geografia === 'object'
    ? { ...plain.geografia, geoExact: null }
    : { macro: {}, es_espacio_publico: true, geoExact: null };
  const safeReserved = plain.reservedData && typeof plain.reservedData === 'object'
    ? { ...plain.reservedData, geoExact: null }
    : { geoExact: null };
  return {
    ...plain,
    isUserUpload: true,
    geografia: safeGeo,
    reservedData: safeReserved
  };
}

export function buildCloudIndexPayload({
  items = [],
  gpIds = [],
  collections = [],
  nodeId = '',
  consent = null,
  accountActivity = null,
  referralAttribution = null
} = {}) {
  const seenIds = new Set();
  const sanitizedItems = [];
  for (const raw of Array.isArray(items) ? items : []) {
    if (!raw || raw.isUserUpload === false) continue;
    if (isSvgPlaceholderItem(raw)) continue;
    if (!raw.id || (!raw.thumbnailUrl && !raw.mediaUrl)) continue;
    if (seenIds.has(raw.id)) continue;
    seenIds.add(raw.id);
    const clean = sanitizeItemForCloudIndex(raw);
    if (clean) sanitizedItems.push(clean);
  }

  return {
    app: 'JoubiPick',
    schema: CLOUD_INDEX_SCHEMA,
    folder: DRIVE_ROOT_FOLDER_NAME,
    developedBy: 'Centro Integrado de Pensamiento · C.I.P.',
    updatedAt: new Date().toISOString(),
    nodeId: String(nodeId || ''),
    consent: consent || null,
    reservedDataNotice: 'geoExact siempre aislado (null)',
    count: sanitizedItems.length,
    gpIds: Array.from(new Set(Array.from(gpIds || []).filter(Boolean))),
    collections: Array.isArray(collections) ? collections : [],
    accountActivity: accountActivity || null,
    referralAttribution: referralAttribution || null,
    items: sanitizedItems
  };
}

export function buildMultipartRelatedBody(metadataObj, binaryBytes, contentType = 'application/octet-stream') {
  const boundary = `joubipick_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const enc = new TextEncoder();
  const metaHeader = enc.encode(
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadataObj)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${contentType || 'application/octet-stream'}\r\n\r\n`
  );
  const payloadBytes = binaryBytes instanceof Uint8Array
    ? binaryBytes
    : new Uint8Array(binaryBytes || 0);
  const footer = enc.encode(`\r\n--${boundary}--`);

  const merged = new Uint8Array(metaHeader.length + payloadBytes.length + footer.length);
  merged.set(metaHeader, 0);
  merged.set(payloadBytes, metaHeader.length);
  merged.set(footer, metaHeader.length + payloadBytes.length);

  return {
    contentType: `multipart/related; boundary=${boundary}`,
    body: merged
  };
}

function escapeDriveQueryValue(val) {
  return String(val || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function driveJsonFetch(fetchImpl, url, accessToken, options = {}) {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    ...(options.headers || {})
  };
  const res = await fetchImpl(url, { ...options, headers });
  const text = await res.text().catch(() => '');
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { ok: res.ok, status: res.status, data };
}

async function findDriveFile({ accessToken, q, fields = 'files(id,name,modifiedTime)', fetchImpl = globalThis.fetch }) {
  const url = `${DRIVE_FILES_API}?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(fields)}&spaces=drive&pageSize=10`;
  const res = await driveJsonFetch(fetchImpl, url, accessToken, { method: 'GET' });
  if (!res.ok) {
    const msg = res.data?.error?.message || `http_${res.status}`;
    throw new Error(`Google Drive query falló: ${msg}`);
  }
  const files = Array.isArray(res.data?.files) ? res.data.files : [];
  return files[0] || null;
}

async function createDriveFolder({ accessToken, name, parentId = '', fetchImpl = globalThis.fetch }) {
  const body = {
    name,
    mimeType: 'application/vnd.google-apps.folder',
    ...(parentId ? { parents: [parentId] } : {})
  };
  const res = await driveJsonFetch(fetchImpl, `${DRIVE_FILES_API}?fields=id,name`, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify(body)
  });
  if (!res.ok || !res.data?.id) {
    const msg = res.data?.error?.message || `http_${res.status}`;
    throw new Error(`No se pudo crear la carpeta "${name}": ${msg}`);
  }
  return res.data;
}

async function verifyFolderExists(accessToken, folderId, fetchImpl) {
  if (!folderId) return false;
  const res = await driveJsonFetch(
    fetchImpl,
    `${DRIVE_FILES_API}/${encodeURIComponent(folderId)}?fields=id,trashed`,
    accessToken,
    { method: 'GET' }
  );
  return Boolean(res.ok && res.data?.id && !res.data?.trashed);
}

export async function ensureDriveJoubiPickStructure({
  accessToken,
  config = {},
  fetchImpl = globalThis.fetch
} = {}) {
  if (!accessToken) throw new Error('Se requiere accessToken de Google Drive.');

  let rootFolderId = String(config.rootFolderId || '');
  let createdRoot = false;
  if (rootFolderId) {
    const valid = await verifyFolderExists(accessToken, rootFolderId, fetchImpl);
    if (!valid) rootFolderId = '';
  }
  if (!rootFolderId) {
    const existingRoot = await findDriveFile({
      accessToken,
      q: `mimeType='application/vnd.google-apps.folder' and name='${escapeDriveQueryValue(DRIVE_ROOT_FOLDER_NAME)}' and 'root' in parents and trashed=false`,
      fetchImpl
    });
    if (existingRoot?.id) {
      rootFolderId = existingRoot.id;
    } else {
      const created = await createDriveFolder({
        accessToken,
        name: DRIVE_ROOT_FOLDER_NAME,
        fetchImpl
      });
      rootFolderId = created.id;
      createdRoot = true;
    }
  }

  let originalsFolderId = String(config.originalsFolderId || '');
  let createdOriginals = false;
  if (originalsFolderId) {
    const validOrig = await verifyFolderExists(accessToken, originalsFolderId, fetchImpl);
    if (!validOrig) originalsFolderId = '';
  }
  if (!originalsFolderId) {
    const existingOrig = await findDriveFile({
      accessToken,
      q: `mimeType='application/vnd.google-apps.folder' and name='${escapeDriveQueryValue(DRIVE_ORIGINALS_FOLDER_NAME)}' and '${escapeDriveQueryValue(rootFolderId)}' in parents and trashed=false`,
      fetchImpl
    });
    if (existingOrig?.id) {
      originalsFolderId = existingOrig.id;
    } else {
      const createdOrig = await createDriveFolder({
        accessToken,
        name: DRIVE_ORIGINALS_FOLDER_NAME,
        parentId: rootFolderId,
        fetchImpl
      });
      originalsFolderId = createdOrig.id;
      createdOriginals = true;
    }
  }

  return {
    ok: true,
    rootFolderId,
    originalsFolderId,
    createdRoot,
    createdOriginals
  };
}

export async function uploadOriginalToDrive({
  accessToken,
  originalsFolderId,
  item,
  file,
  fetchImpl = globalThis.fetch
} = {}) {
  if (!accessToken) throw new Error('Se requiere accessToken de Google Drive.');
  if (!originalsFolderId) throw new Error('Falta originalsFolderId de /JoubiPick/originales/.');
  if (!item?.id || !file) throw new Error('Se requiere item.id y archivo binario original.');

  const existing = await findDriveFile({
    accessToken,
    q: `'${escapeDriveQueryValue(originalsFolderId)}' in parents and appProperties has { key='joubipickIdu' and value='${escapeDriveQueryValue(item.id)}' } and trashed=false`,
    fetchImpl
  });
  if (existing?.id) {
    return {
      ok: true,
      fileId: existing.id,
      name: existing.name || buildDriveOriginalFilename(item.id, file.name),
      skippedExisting: true
    };
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const targetName = buildDriveOriginalFilename(item.id, file.name || `${item.id}.jpg`);
  const metadata = {
    name: targetName,
    parents: [originalsFolderId],
    description: `Original HD soberano JoubiPick · IDU ${item.id}`,
    appProperties: {
      joubipickIdu: String(item.id).slice(0, 120),
      fileHash: String(item.fileHash || '').slice(0, 120)
    }
  };
  const multipart = buildMultipartRelatedBody(metadata, bytes, file.type || 'image/jpeg');
  const res = await driveJsonFetch(
    fetchImpl,
    `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,size`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': multipart.contentType },
      body: multipart.body
    }
  );
  if (!res.ok || !res.data?.id) {
    const msg = res.data?.error?.message || `http_${res.status}`;
    throw new Error(`No se pudo respaldar el original "${targetName}": ${msg}`);
  }
  return {
    ok: true,
    fileId: res.data.id,
    name: res.data.name || targetName,
    skippedExisting: false
  };
}

export async function syncIndexToDrive({
  accessToken,
  rootFolderId,
  indexFileId = '',
  payload,
  fetchImpl = globalThis.fetch
} = {}) {
  if (!accessToken) throw new Error('Se requiere accessToken de Google Drive.');
  if (!rootFolderId) throw new Error('Falta rootFolderId de /JoubiPick/.');
  if (!payload || typeof payload !== 'object') throw new Error('Payload de índice vacío.');

  let targetId = String(indexFileId || '');
  if (!targetId) {
    const existing = await findDriveFile({
      accessToken,
      q: `'${escapeDriveQueryValue(rootFolderId)}' in parents and name='${escapeDriveQueryValue(DRIVE_INDEX_FILENAME)}' and trashed=false`,
      fetchImpl
    });
    if (existing?.id) targetId = existing.id;
  }

  const jsonString = JSON.stringify(payload, null, 2);
  const enc = new TextEncoder();
  const jsonBytes = enc.encode(jsonString);

  if (targetId) {
    const patchRes = await driveJsonFetch(
      fetchImpl,
      `${DRIVE_UPLOAD_API}/${encodeURIComponent(targetId)}?uploadType=media&fields=id,name,modifiedTime`,
      accessToken,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: jsonBytes
      }
    );
    if (patchRes.ok && patchRes.data?.id) {
      return {
        ok: true,
        fileId: patchRes.data.id,
        count: Number(payload.count || 0),
        updatedAt: payload.updatedAt,
        created: false
      };
    }
    if (patchRes.status !== 404) {
      const msg = patchRes.data?.error?.message || `http_${patchRes.status}`;
      throw new Error(`No se pudo actualizar ${DRIVE_INDEX_FILENAME}: ${msg}`);
    }
    targetId = '';
  }

  const metadata = {
    name: DRIVE_INDEX_FILENAME,
    parents: [rootFolderId],
    mimeType: 'application/json',
    description: 'Índice incremental AD/IDU y colecciones de JoubiPick (geoExact: null)'
  };
  const multipart = buildMultipartRelatedBody(metadata, jsonBytes, 'application/json; charset=UTF-8');
  const postRes = await driveJsonFetch(
    fetchImpl,
    `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,modifiedTime`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': multipart.contentType },
      body: multipart.body
    }
  );
  if (!postRes.ok || !postRes.data?.id) {
    const msg = postRes.data?.error?.message || `http_${postRes.status}`;
    throw new Error(`No se pudo crear ${DRIVE_INDEX_FILENAME}: ${msg}`);
  }
  return {
    ok: true,
    fileId: postRes.data.id,
    count: Number(payload.count || 0),
    updatedAt: payload.updatedAt,
    created: true
  };
}

export async function restoreIndexFromDrive({
  accessToken,
  rootFolderId,
  indexFileId = '',
  fetchImpl = globalThis.fetch
} = {}) {
  if (!accessToken) throw new Error('Se requiere accessToken de Google Drive.');
  if (!rootFolderId) throw new Error('Falta rootFolderId de /JoubiPick/.');

  let targetId = String(indexFileId || '');
  if (!targetId) {
    const existing = await findDriveFile({
      accessToken,
      q: `'${escapeDriveQueryValue(rootFolderId)}' in parents and name='${escapeDriveQueryValue(DRIVE_INDEX_FILENAME)}' and trashed=false`,
      fetchImpl
    });
    if (existing?.id) targetId = existing.id;
  }

  if (!targetId) {
    return {
      ok: false,
      notFound: true,
      error: `No se encontró /${DRIVE_ROOT_FOLDER_NAME}/${DRIVE_INDEX_FILENAME} en tu Google Drive.`
    };
  }

  const res = await driveJsonFetch(
    fetchImpl,
    `${DRIVE_FILES_API}/${encodeURIComponent(targetId)}?alt=media`,
    accessToken,
    { method: 'GET' }
  );
  if (!res.ok || !res.data || typeof res.data !== 'object' || !Array.isArray(res.data.items)) {
    const msg = res.data?.error?.message || (res.status === 404 ? 'Archivo no encontrado' : `http_${res.status}`);
    return {
      ok: false,
      notFound: res.status === 404,
      error: `No se pudo leer ${DRIVE_INDEX_FILENAME}: ${msg}`
    };
  }

  const sanitizedItems = res.data.items.map(sanitizeItemForCloudIndex).filter(Boolean);
  return {
    ok: true,
    fileId: targetId,
    payload: {
      ...res.data,
      reservedDataNotice: 'geoExact siempre aislado (null)',
      count: sanitizedItems.length,
      gpIds: Array.isArray(res.data.gpIds) ? res.data.gpIds.filter(Boolean) : [],
      collections: Array.isArray(res.data.collections) ? res.data.collections : [],
      items: sanitizedItems
    }
  };
}

export async function runCloudToUfiBridge({
  items = [],
  ufiConfig = null,
  allowRelativeEndpoint = false,
  getNodeIdentity,
  buildFicha,
  signFicha,
  publishFicha,
  saveItem,
  maxPerCycle = 25,
  blockMinorsInUfi = true,
  userDiffusionScope
} = {}) {
  const nodeUrl = String(ufiConfig?.nodeUrl || '').trim();
  if (!nodeUrl && !allowRelativeEndpoint) {
    return { attempted: 0, published: 0, skippedReason: 'no_ufi_node' };
  }

  const candidates = (Array.isArray(items) ? items : []).filter(
    (it) =>
      Boolean(it?.isUserUpload) &&
      !it?.isDerivative &&
      !isSvgPlaceholderItem(it) &&
      !it?.sourceMetadata?.publishedToUfiAt &&
      evaluateUfiPublicationEligibility(it, { blockMinorsInUfi, userDiffusionScope }).eligible
  );
  if (candidates.length === 0) {
    return { attempted: 0, published: 0, skippedReason: 'nothing_pending' };
  }

  const identity = await getNodeIdentity();
  const limit = Math.max(1, Number(maxPerCycle) || 25);
  let attempted = 0;
  let published = 0;

  for (const item of candidates.slice(0, limit)) {
    attempted++;
    const portable = buildFicha(item, { nodeId: identity.nodeId });
    if (portable?.geografia) portable.geografia.geoExact = null;
    if (portable?.reservedData) portable.reservedData.geoExact = null;
    const signed = await signFicha(portable, identity);
    const res = await publishFicha(signed, nodeUrl);
    if (res?.success) {
      item.sourceMetadata = {
        ...(item.sourceMetadata || {}),
        publishedToUfiAt: new Date().toISOString()
      };
      if (typeof saveItem === 'function') {
        await saveItem(item);
      }
      published++;
    }
  }

  return { attempted, published, skippedReason: null };
}
