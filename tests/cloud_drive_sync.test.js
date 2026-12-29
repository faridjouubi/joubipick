import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DRIVE_FILE_SCOPE,
  DRIVE_ROOT_FOLDER_NAME,
  DRIVE_ORIGINALS_FOLDER_NAME,
  DRIVE_INDEX_FILENAME,
  CLOUD_INDEX_SCHEMA,
  buildDriveOriginalFilename,
  buildCloudIndexPayload,
  ensureDriveJoubiPickStructure,
  uploadOriginalToDrive,
  syncIndexToDrive,
  restoreIndexFromDrive,
  runCloudToUfiBridge
} from '../src/services/cloudDriveSync.js';

function makeMockResponse({ ok = true, status = 200, body = {} }) {
  const textVal = typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok,
    status,
    async text() {
      return textVal;
    }
  };
}

describe('Conector Google Drive /JoubiPick/ <-> UFI (arquitectura costo cero)', () => {
  it('buildCloudIndexPayload fuerza geoExact: null y excluye placeholders SVG', () => {
    const payload = buildCloudIndexPayload({
      nodeId: 'NODE-TEST-01',
      gpIds: ['IDU-1', 'IDU-1', 'IDU-2'],
      collections: [{ id: 'COL-1', title: 'Obra Norte' }],
      items: [
        {
          id: 'IDU-1',
          isUserUpload: true,
          thumbnailUrl: 'data:image/webp;base64,AAAA',
          geografia: { macro: { ciudad: 'Caracas' }, geoExact: { lat: 10.5, lng: -66.9 } },
          reservedData: { geoExact: { lat: 10.5, lng: -66.9 }, note: 'keep' }
        },
        {
          id: 'IDU-SVG',
          isUserUpload: true,
          thumbnailUrl: 'data:image/svg+xml;utf8,<svg></svg>'
        },
        {
          id: 'IDU-SEED',
          isUserUpload: false,
          thumbnailUrl: 'data:image/webp;base64,BBBB'
        }
      ]
    });

    assert.equal(DRIVE_FILE_SCOPE, 'https://www.googleapis.com/auth/drive.file');
    assert.equal(payload.schema, CLOUD_INDEX_SCHEMA);
    assert.equal(payload.folder, DRIVE_ROOT_FOLDER_NAME);
    assert.match(payload.developedBy, /Centro Integrado de Pensamiento/i);
    assert.equal(payload.count, 1);
    assert.deepEqual(payload.gpIds, ['IDU-1', 'IDU-2']);
    assert.equal(payload.collections.length, 1);
    assert.equal(payload.items[0].id, 'IDU-1');
    assert.equal(payload.items[0].geografia.geoExact, null);
    assert.equal(payload.items[0].reservedData.geoExact, null);
  });

  it('ensureDriveJoubiPickStructure crea /JoubiPick/ y /JoubiPick/originales/ y luego los reutiliza', async () => {
    const calls = [];
    const createdMockFetch = async (url, opts = {}) => {
      calls.push({ url, method: opts.method || 'GET', body: opts.body });
      if ((opts.method || 'GET') === 'GET' && url.includes('files?q=')) {
        return makeMockResponse({ body: { files: [] } });
      }
      if (opts.method === 'POST') {
        const parsed = JSON.parse(opts.body);
        if (parsed.name === DRIVE_ROOT_FOLDER_NAME) {
          return makeMockResponse({ body: { id: 'fld-root-1', name: DRIVE_ROOT_FOLDER_NAME } });
        }
        if (parsed.name === DRIVE_ORIGINALS_FOLDER_NAME) {
          assert.deepEqual(parsed.parents, ['fld-root-1']);
          return makeMockResponse({ body: { id: 'fld-orig-1', name: DRIVE_ORIGINALS_FOLDER_NAME } });
        }
      }
      return makeMockResponse({ ok: false, status: 400 });
    };

    const res1 = await ensureDriveJoubiPickStructure({
      accessToken: 'tok-123',
      config: {},
      fetchImpl: createdMockFetch
    });
    assert.equal(res1.rootFolderId, 'fld-root-1');
    assert.equal(res1.originalsFolderId, 'fld-orig-1');
    assert.equal(res1.createdRoot, true);
    assert.equal(res1.createdOriginals, true);

    const reuseMockFetch = async (url, opts = {}) => {
      if ((opts.method || 'GET') === 'GET' && url.includes('/files/fld-root-1')) {
        return makeMockResponse({ body: { id: 'fld-root-1', trashed: false } });
      }
      if ((opts.method || 'GET') === 'GET' && url.includes('/files/fld-orig-1')) {
        return makeMockResponse({ body: { id: 'fld-orig-1', trashed: false } });
      }
      throw new Error(`Unexpected call: ${url}`);
    };

    const res2 = await ensureDriveJoubiPickStructure({
      accessToken: 'tok-123',
      config: { rootFolderId: 'fld-root-1', originalsFolderId: 'fld-orig-1' },
      fetchImpl: reuseMockFetch
    });
    assert.equal(res2.rootFolderId, 'fld-root-1');
    assert.equal(res2.originalsFolderId, 'fld-orig-1');
    assert.equal(res2.createdRoot, false);
    assert.equal(res2.createdOriginals, false);
  });

  it('uploadOriginalToDrive omite existentes por IDU y sube binarios nuevos vía multipart', async () => {
    const fakeBlob = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'image/jpeg' });
    const fakeFile = Object.assign(fakeBlob, { name: 'fachada norte.jpg' });

    const skipRes = await uploadOriginalToDrive({
      accessToken: 'tok',
      originalsFolderId: 'fld-orig-1',
      item: { id: 'IDU-SHA-001', fileHash: 'hash001' },
      file: fakeFile,
      fetchImpl: async () => makeMockResponse({
        body: { files: [{ id: 'drv-existing-1', name: 'IDU-SHA-001__fachada_norte.jpg' }] }
      })
    });
    assert.equal(skipRes.skippedExisting, true);
    assert.equal(skipRes.fileId, 'drv-existing-1');

    let uploadedBodyText = '';
    const uploadRes = await uploadOriginalToDrive({
      accessToken: 'tok',
      originalsFolderId: 'fld-orig-1',
      item: { id: 'IDU-SHA-002', fileHash: 'hash002' },
      file: fakeFile,
      fetchImpl: async (url, opts = {}) => {
        if ((opts.method || 'GET') === 'GET') {
          return makeMockResponse({ body: { files: [] } });
        }
        uploadedBodyText = new TextDecoder().decode(opts.body);
        assert.match(url, /uploadType=multipart/);
        return makeMockResponse({
          body: { id: 'drv-new-2', name: buildDriveOriginalFilename('IDU-SHA-002', 'fachada norte.jpg') }
        });
      }
    });
    assert.equal(uploadRes.skippedExisting, false);
    assert.equal(uploadRes.fileId, 'drv-new-2');
    assert.equal(uploadRes.name, 'IDU-SHA-002__fachada_norte.jpg');
    assert.match(uploadedBodyText, /"joubipickIdu":"IDU-SHA-002"/);
  });

  it('syncIndexToDrive crea indice_ad_idu.json con POST y actualiza incrementos con PATCH', async () => {
    const payload = buildCloudIndexPayload({
      nodeId: 'NODE-X',
      items: [{ id: 'IDU-A', isUserUpload: true, thumbnailUrl: 'data:image/webp;base64,QQ==' }]
    });

    const createRes = await syncIndexToDrive({
      accessToken: 'tok',
      rootFolderId: 'fld-root',
      payload,
      fetchImpl: async (url, opts = {}) => {
        if ((opts.method || 'GET') === 'GET') return makeMockResponse({ body: { files: [] } });
        assert.equal(opts.method, 'POST');
        return makeMockResponse({ body: { id: 'idx-file-1', name: DRIVE_INDEX_FILENAME } });
      }
    });
    assert.equal(createRes.created, true);
    assert.equal(createRes.fileId, 'idx-file-1');

    const patchRes = await syncIndexToDrive({
      accessToken: 'tok',
      rootFolderId: 'fld-root',
      indexFileId: 'idx-file-1',
      payload,
      fetchImpl: async (url, opts = {}) => {
        assert.equal(opts.method, 'PATCH');
        assert.match(url, /idx-file-1\?uploadType=media/);
        return makeMockResponse({ body: { id: 'idx-file-1', name: DRIVE_INDEX_FILENAME } });
      }
    });
    assert.equal(patchRes.created, false);
    assert.equal(patchRes.count, 1);
  });

  it('restoreIndexFromDrive reporta notFound y sanitiza geoExact al restaurar', async () => {
    const missing = await restoreIndexFromDrive({
      accessToken: 'tok',
      rootFolderId: 'fld-root',
      fetchImpl: async () => makeMockResponse({ body: { files: [] } })
    });
    assert.equal(missing.ok, false);
    assert.equal(missing.notFound, true);

    const restored = await restoreIndexFromDrive({
      accessToken: 'tok',
      rootFolderId: 'fld-root',
      fetchImpl: async (url) => {
        if (url.includes('files?q=')) {
          return makeMockResponse({ body: { files: [{ id: 'idx-file-99' }] } });
        }
        return makeMockResponse({
          body: {
            app: 'JoubiPick',
            gpIds: ['IDU-R1'],
            collections: [{ id: 'COL-9', title: 'Prueba' }],
            items: [
              {
                id: 'IDU-R1',
                thumbnailUrl: 'data:image/webp;base64,AA==',
                geografia: { macro: { pais: 'VE' }, geoExact: { lat: 10.1, lng: -66.1 } }
              }
            ]
          }
        });
      }
    });
    assert.equal(restored.ok, true);
    assert.equal(restored.fileId, 'idx-file-99');
    assert.equal(restored.payload.items[0].geografia.geoExact, null);
    assert.equal(restored.payload.items[0].reservedData.geoExact, null);
    assert.deepEqual(restored.payload.gpIds, ['IDU-R1']);
  });

  it('runCloudToUfiBridge firma y publica únicamente UF pendientes no derivadas', async () => {
    const saved = [];
    const items = [
      { id: 'IDU-PEND', isUserUpload: true, omega: 0.72, dimensions: { control: 0 }, sourceMetadata: { aiAnalyzedAt: '2026-12-28T20:00:00Z' }, thumbnailUrl: 'data:image/webp;base64,AA==' },
      { id: 'IDU-DERIV', isUserUpload: true, isDerivative: true, omega: 0.72, thumbnailUrl: 'data:image/webp;base64,BB==' },
      {
        id: 'IDU-DONE',
        isUserUpload: true,
        omega: 0.72,
        thumbnailUrl: 'data:image/webp;base64,CC==',
        sourceMetadata: { publishedToUfiAt: '2026-12-01T00:00:00.000Z' }
      }
    ];

    const bridge = await runCloudToUfiBridge({
      items,
      ufiConfig: { nodeUrl: 'https://ufi.example.org' },
      getNodeIdentity: async () => ({ nodeId: 'NODE-BRIDGE-1' }),
      buildFicha: (it, { nodeId }) => ({
        idu: it.id,
        nodeId,
        geografia: { geoExact: { lat: 99, lng: 99 } },
        reservedData: { geoExact: { lat: 99, lng: 99 } }
      }),
      signFicha: async (ficha) => ({ ...ficha, signature: 'sig-ok' }),
      publishFicha: async (signed) => {
        assert.equal(signed.idu, 'IDU-PEND');
        assert.equal(signed.geografia.geoExact, null);
        assert.equal(signed.reservedData.geoExact, null);
        return { success: true };
      },
      saveItem: async (it) => saved.push(it.id)
    });

    assert.equal(bridge.attempted, 1);
    assert.equal(bridge.published, 1);
    assert.deepEqual(saved, ['IDU-PEND']);
    assert.ok(items[0].sourceMetadata?.publishedToUfiAt);
  });
});
