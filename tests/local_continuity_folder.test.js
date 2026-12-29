import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  NATIVE_CONTINUITY_ROOT,
  ensureLocalFolderStructure,
  writeOriginalToLocalFolder,
  writeIndexToLocalFolder,
  readIndexFromLocalFolder,
  writeOriginalToNativeContinuity,
  writeIndexToNativeContinuity,
  readIndexFromNativeContinuity,
  parseContinuityIndexFile,
  getLocalContinuityStatus
} from '../src/services/localContinuityFolder.js';
import { buildCloudIndexPayload } from '../src/services/cloudDriveSync.js';
import {
  saveFileToNativeVaultFolder,
  readNewFilesFromNativeVaultFolder
} from '../src/services/deviceVault.js';

function createMemoryDirHandle(name = 'JoubiPick') {
  const dirs = new Map();
  const files = new Map();

  const makeFileHandle = (fileName) => ({
    kind: 'file',
    name: fileName,
    async createWritable() {
      const chunks = [];
      return {
        async write(data) {
          chunks.push(typeof data === 'string' ? data : new Uint8Array(data));
        },
        async close() {
          if (chunks.length === 1 && typeof chunks[0] === 'string') {
            files.set(fileName, chunks[0]);
          } else {
            const total = chunks.reduce((acc, c) => acc + c.length, 0);
            const merged = new Uint8Array(total);
            let offset = 0;
            for (const c of chunks) {
              merged.set(c, offset);
              offset += c.length;
            }
            files.set(fileName, merged);
          }
        }
      };
    },
    async getFile() {
      const raw = files.get(fileName);
      return {
        name: fileName,
        async text() {
          return typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
        }
      };
    }
  });

  return {
    kind: 'directory',
    name,
    _files: files,
    _dirs: dirs,
    async getDirectoryHandle(subName, { create = false } = {}) {
      if (dirs.has(subName)) return dirs.get(subName);
      if (!create) throw new Error(`NotFoundError: ${subName}`);
      const sub = createMemoryDirHandle(subName);
      dirs.set(subName, sub);
      return sub;
    },
    async getFileHandle(fileName, { create = false } = {}) {
      if (!files.has(fileName) && !create) {
        throw new Error(`NotFoundError: ${fileName}`);
      }
      return makeFileHandle(fileName);
    }
  };
}

describe('Continuidad soberana en Carpeta Local Sincronizada /JoubiPick/ (Sin OAuth)', () => {
  it('ensureLocalFolderStructure y writeOriginalToLocalFolder respaldan HD y omiten duplicados', async () => {
    const rootDir = createMemoryDirHandle('MiDrive_JoubiPick');
    const struct = await ensureLocalFolderStructure(rootDir);
    assert.equal(struct.ok, true);
    assert.ok(rootDir._dirs.has('originales'));

    const fakeBlob = new Blob([new Uint8Array([10, 20, 30, 40])], { type: 'image/jpeg' });
    const fakeFile = Object.assign(fakeBlob, { name: 'puente sur.jpg' });

    const first = await writeOriginalToLocalFolder({
      dirHandle: rootDir,
      item: { id: 'IDU-LOC-1' },
      file: fakeFile
    });
    assert.equal(first.ok, true);
    assert.equal(first.skippedExisting, false);
    assert.equal(first.name, 'IDU-LOC-1__puente_sur.jpg');
    const storedBytes = rootDir._dirs.get('originales')._files.get('IDU-LOC-1__puente_sur.jpg');
    assert.deepEqual(Array.from(storedBytes), [10, 20, 30, 40]);

    const second = await writeOriginalToLocalFolder({
      dirHandle: rootDir,
      item: { id: 'IDU-LOC-1' },
      file: fakeFile
    });
    assert.equal(second.ok, true);
    assert.equal(second.skippedExisting, true);
  });

  it('writeIndexToLocalFolder y readIndexFromLocalFolder mantienen geoExact: null y reportan notFound', async () => {
    const rootDir = createMemoryDirHandle('Syncthing_JoubiPick');
    const missing = await readIndexFromLocalFolder({ dirHandle: rootDir });
    assert.equal(missing.ok, false);
    assert.equal(missing.notFound, true);

    const payload = buildCloudIndexPayload({
      nodeId: 'NODE-LOCAL-1',
      gpIds: ['IDU-10', 'IDU-20'],
      collections: [{ id: 'COL-LOCAL', title: 'Avance Obra' }],
      items: [
        {
          id: 'IDU-10',
          isUserUpload: true,
          thumbnailUrl: 'data:image/webp;base64,AAAA',
          geografia: { macro: { pais: 'VE' }, geoExact: { lat: 10.5, lng: -66.9 } },
          reservedData: { geoExact: { lat: 10.5, lng: -66.9 } }
        }
      ]
    });

    const wRes = await writeIndexToLocalFolder({ dirHandle: rootDir, payload });
    assert.equal(wRes.ok, true);
    assert.equal(wRes.count, 1);

    const rRes = await readIndexFromLocalFolder({ dirHandle: rootDir });
    assert.equal(rRes.ok, true);
    assert.equal(rRes.payload.count, 1);
    assert.deepEqual(rRes.payload.gpIds, ['IDU-10', 'IDU-20']);
    assert.equal(rRes.payload.items[0].geografia.geoExact, null);
    assert.equal(rRes.payload.items[0].reservedData.geoExact, null);
  });

  it('Operaciones nativas APK Android (Capacitor Filesystem) escriben y restauran /Documents/Galeria JoubiPick con directorio válido', async () => {
    const validCapacitorDirs = new Set(['DOCUMENTS', 'DATA', 'LIBRARY', 'CACHE', 'EXTERNAL', 'EXTERNAL_STORAGE']);
    const assertValidDir = (directory) => {
      if (!validCapacitorDirs.has(directory)) {
        throw new Error(`NullPointerException simulado: directorio Capacitor inválido "${directory}"`);
      }
    };
    const storage = new Map();
    const mockNativeFs = {
      async stat({ path, directory }) {
        assertValidDir(directory);
        if (!storage.has(path)) throw new Error('not found');
        return { uri: path };
      },
      async writeFile({ path, data, directory }) {
        assertValidDir(directory);
        storage.set(path, data);
        return { uri: path };
      },
      async readFile({ path, directory }) {
        assertValidDir(directory);
        if (!storage.has(path)) throw new Error('not found');
        return { data: storage.get(path) };
      }
    };

    const fakeFile = Object.assign(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }), {
      name: 'camara.jpg'
    });
    const w1 = await writeOriginalToNativeContinuity({
      nativeFs: mockNativeFs,
      item: { id: 'IDU-APK-1' },
      file: fakeFile
    });
    assert.equal(w1.skippedExisting, false);
    assert.ok(storage.has(`${NATIVE_CONTINUITY_ROOT}/originales/IDU-APK-1__camara.jpg`));

    const w2 = await writeOriginalToNativeContinuity({
      nativeFs: mockNativeFs,
      item: { id: 'IDU-APK-1' },
      file: fakeFile
    });
    assert.equal(w2.skippedExisting, true);

    const payload = buildCloudIndexPayload({
      items: [{ id: 'IDU-APK-1', isUserUpload: true, thumbnailUrl: 'data:image/webp;base64,AA==' }]
    });
    const idxW = await writeIndexToNativeContinuity({ nativeFs: mockNativeFs, payload });
    assert.equal(idxW.ok, true);

    const idxR = await readIndexFromNativeContinuity({ nativeFs: mockNativeFs });
    assert.equal(idxR.ok, true);
    assert.equal(idxR.payload.items[0].id, 'IDU-APK-1');
    assert.equal(idxR.payload.items[0].geografia.geoExact, null);
  });

  it('parseContinuityIndexFile y getLocalContinuityStatus validan JSON móvil y modos por entorno', async () => {
    const parsed = await parseContinuityIndexFile(JSON.stringify({
      gpIds: ['IDU-M1'],
      collections: [{ id: 'CP-1' }],
      items: [{ id: 'IDU-M1', geografia: { geoExact: { lat: 1, lng: 2 } } }]
    }));
    assert.equal(parsed.ok, true);
    assert.equal(parsed.payload.items[0].geografia.geoExact, null);
    assert.equal(parsed.payload.items[0].reservedData.geoExact, null);

    const stAndroid = getLocalContinuityStatus({ isNativeApp: true });
    assert.equal(stAndroid.mode, 'capacitor-android');
    assert.equal(stAndroid.ready, true);

    const stFsa = getLocalContinuityStatus({
      fsaSupported: true,
      linkedHandle: { name: 'MiCarpeta' },
      permissionState: 'prompt'
    });
    assert.equal(stFsa.mode, 'fsa-folder');
    assert.equal(stFsa.needsPermission, true);
  });

  it('writeIndexToLocalFolder y readIndexFromLocalFolder soportan reinicio limpio con 0 UF', async () => {
    const rootDir = createMemoryDirHandle('CleanReset_JoubiPick');
    const emptyPayload = buildCloudIndexPayload({
      nodeId: 'NODE-EMPTY',
      gpIds: [],
      collections: [],
      items: []
    });
    assert.equal(emptyPayload.count, 0);
    assert.deepEqual(emptyPayload.items, []);

    const wZero = await writeIndexToLocalFolder({ dirHandle: rootDir, payload: emptyPayload });
    assert.equal(wZero.ok, true);
    assert.equal(wZero.count, 0);

    const rZero = await readIndexFromLocalFolder({ dirHandle: rootDir });
    assert.equal(rZero.ok, true);
    assert.equal(rZero.payload.count, 0);
    assert.deepEqual(rZero.payload.items, []);
  });

  it('ningún servicio nativo pasa directory inválido "PICTURES" a Capacitor Filesystem', () => {
    for (const rel of ['src/services/deviceVault.js', 'src/services/localContinuityFolder.js']) {
      const src = readFileSync(rel, 'utf8');
      assert.equal(/directory\s*:\s*['"]PICTURES['"]/.test(src), false, `Directorio inválido encontrado en ${rel}`);
    }
  });

  it('Android 11+ Scoped Storage: si DOCUMENTS lanza "file not created", cae automáticamente a EXTERNAL', async () => {
    const extStorage = new Map();
    const mockScopedFs = {
      async mkdir({ directory }) {
        if (directory === 'DOCUMENTS') throw new Error('file not created');
      },
      async stat({ path, directory }) {
        if (directory === 'DOCUMENTS') throw new Error('file not created');
        if (directory === 'EXTERNAL' && extStorage.has(path)) return { uri: path };
        throw new Error('not found');
      },
      async writeFile({ path, data, directory }) {
        if (directory === 'DOCUMENTS') throw new Error('file not created');
        if (directory === 'EXTERNAL') {
          extStorage.set(path, data);
          return { uri: path };
        }
        throw new Error('unexpected fallback');
      },
      async readFile({ path, directory }) {
        if (directory === 'DOCUMENTS') throw new Error('file not created');
        if (directory === 'EXTERNAL' && extStorage.has(path)) return { data: extStorage.get(path) };
        throw new Error('not found');
      }
    };

    const fakeFile = Object.assign(new Blob([new Uint8Array([9, 8, 7])], { type: 'image/jpeg' }), {
      name: 'foto.jpg'
    });
    const origRes = await writeOriginalToNativeContinuity({
      nativeFs: mockScopedFs,
      item: { id: 'IDU-SCOPED-1' },
      file: fakeFile
    });
    assert.equal(origRes.ok, true);
    assert.equal(origRes.directory, 'EXTERNAL');

    const payload = buildCloudIndexPayload({
      items: [{ id: 'IDU-SCOPED-1', isUserUpload: true, thumbnailUrl: 'data:image/webp;base64,AA==' }]
    });
    const idxRes = await writeIndexToNativeContinuity({ nativeFs: mockScopedFs, payload });
    assert.equal(idxRes.ok, true);
    assert.equal(idxRes.directory, 'EXTERNAL');
    assert.equal(idxRes.folderLabel, '/Android/data/com.joubipick.app/files/Galeria JoubiPick');

    const readRes = await readIndexFromNativeContinuity({ nativeFs: mockScopedFs });
    assert.equal(readRes.ok, true);
    assert.equal(readRes.directory, 'EXTERNAL');
    assert.equal(readRes.payload.items[0].id, 'IDU-SCOPED-1');
  });

  it('v69: bóveda nativa hace fallback DOCUMENTS -> EXTERNAL -> DATA, recupera sin duplicar y main.js usa cameraPickerEl', async () => {
    const extStore = new Map();
    const dataStore = new Map();
    const makeFs = (blockedDirs) => ({
      async mkdir({ directory }) {
        if (blockedDirs.has(directory)) throw new Error('file not created');
      },
      async writeFile({ path, data, directory }) {
        if (blockedDirs.has(directory)) throw new Error('file not created');
        const target = directory === 'EXTERNAL' ? extStore : dataStore;
        target.set(path, data);
        return { uri: path };
      },
      async readdir({ path, directory }) {
        if (blockedDirs.has(directory)) throw new Error('file not created');
        const target = directory === 'EXTERNAL' ? extStore : dataStore;
        const prefix = `${path}/`;
        const files = [];
        for (const k of target.keys()) {
          if (k.startsWith(prefix)) {
            files.push({ name: k.slice(prefix.length), type: 'file', size: target.get(k).length });
          }
        }
        return { files };
      },
      async readFile({ path, directory }) {
        if (blockedDirs.has(directory)) throw new Error('file not created');
        const target = directory === 'EXTERNAL' ? extStore : dataStore;
        if (!target.has(path)) throw new Error('not found');
        return { data: target.get(path) };
      }
    });

    const sampleFile = Object.assign(new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/jpeg' }), {
      name: 'cam_test.jpg'
    });

    const extFs = makeFs(new Set(['DOCUMENTS']));
    const savedExt = await saveFileToNativeVaultFolder(sampleFile, { nativeFs: extFs });
    assert.equal(savedExt.ok, true);
    assert.equal(savedExt.directory, 'EXTERNAL');
    assert.equal(savedExt.pathLabel, '/Android/data/com.joubipick.app/files/Galeria JoubiPick');

    const dataFs = makeFs(new Set(['DOCUMENTS', 'EXTERNAL']));
    const savedData = await saveFileToNativeVaultFolder(sampleFile, { nativeFs: dataFs });
    assert.equal(savedData.ok, true);
    assert.equal(savedData.directory, 'DATA');
    assert.equal(savedData.pathLabel, '/AppData/Galeria JoubiPick');

    const readRes = await readNewFilesFromNativeVaultFolder(new Set(), { nativeFs: extFs });
    assert.equal(readRes.supported, true);
    assert.equal(readRes.files.length, 1);
    assert.equal(readRes.files[0].name, 'cam_test.jpg');

    const mainSrc = readFileSync('src/main.js', 'utf8');
    assert.equal(mainSrc.includes("getElementById('camera-input')"), false);
    assert.ok(mainSrc.includes("if (mode === 'camera') {\n      cameraPickerEl?.click();") || mainSrc.includes("if (mode === 'camera') {\r\n      cameraPickerEl?.click();"));
  });
});
