import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/ufi-index-worker.js';
import {
  isSecurityOrPrivacyBlockedUf,
  evaluatePhotoRemovalEligibility,
  collectRemovableBlockedItems,
  buildRemoveSinglePhotoConfirmation,
  buildCleanBlockedPhotosConfirmation
} from '../src/domain/photoRemovalPolicy.js';
import {
  generateNodeKeyPair,
  buildPortableFicha,
  signPortableFicha,
  signNodeActionPayload
} from '../src/services/signedFicha.js';

function createMockKv() {
  const map = new Map();
  return {
    _map: map,
    async get(key, opts) {
      if (!map.has(key)) return null;
      const val = map.get(key).value;
      if (opts?.type === 'json') {
        return typeof val === 'string' ? JSON.parse(val) : val;
      }
      return val;
    },
    async put(key, value, opts = {}) {
      map.set(key, { value: String(value), metadata: opts.metadata || {} });
    },
    async delete(key) {
      map.delete(key);
    },
    async list({ prefix = '' } = {}) {
      const keys = [];
      for (const [name, entry] of map.entries()) {
        if (name.startsWith(prefix)) keys.push({ name, metadata: entry.metadata });
      }
      return { keys, list_complete: true };
    }
  };
}

test('photoRemovalPolicy v55: detecta bloqueadas por seguridad/privacidad ignorando placeholders SVG y ajenas', () => {
  const safeOwn = { id: 'IDU-1', isUserUpload: true, thumbnailUrl: 'data:image/jpeg;base64,AAA', omega: 0.7, dimensions: { opond: 0.1 } };
  const docOwn = { id: 'IDU-2', isUserUpload: true, thumbnailUrl: 'data:image/jpeg;base64,BBB', omega: 0.6, sourceMetadata: { isSensitiveDocument: true } };
  const minorOwn = { id: 'IDU-3', isUserUpload: true, thumbnailUrl: 'data:image/jpeg;base64,CCC', omega: 0.6, sourceMetadata: { containsMinor: true } };
  const opondOwn = { id: 'IDU-4', isUserUpload: true, thumbnailUrl: 'data:image/jpeg;base64,DDD', omega: 0.6, dimensions: { opond: 0.75 } };
  const svgOwn = { id: 'IDU-5', isUserUpload: true, thumbnailUrl: 'data:image/svg+xml;base64,PHN2Zz4=', omega: 0, sourceMetadata: { isSensitiveDocument: true } };
  const thirdPartyBlocked = { id: 'IDU-6', isUserUpload: false, thumbnailUrl: 'data:image/jpeg;base64,EEE', omega: 0.2, sourceMetadata: { isSensitiveDocument: true } };

  assert.equal(isSecurityOrPrivacyBlockedUf(safeOwn), false);
  assert.equal(isSecurityOrPrivacyBlockedUf(docOwn), true);
  assert.equal(isSecurityOrPrivacyBlockedUf(minorOwn), true);
  assert.equal(isSecurityOrPrivacyBlockedUf(opondOwn), true);
  assert.equal(isSecurityOrPrivacyBlockedUf(svgOwn), false);
  assert.equal(isSecurityOrPrivacyBlockedUf(thirdPartyBlocked), false);
});

test('photoRemovalPolicy v55: protege fotos con ventas/colecciones activas y construye confirmaciones', () => {
  const cols = [{ id: 'col-1', title: 'Paisajes', status: 'active', iduIds: ['IDU-incol'] }];
  const sold = { id: 'IDU-sold', isUserUpload: true, thumbnailUrl: 'data:image/jpeg;base64,A', omega: 0, exclusiveSold: true };
  const inCol = { id: 'IDU-incol', isUserUpload: true, thumbnailUrl: 'data:image/jpeg;base64,B', omega: 0.5, sourceMetadata: { isSensitiveDocument: true } };
  const okBlocked = { id: 'IDU-blk', isUserUpload: true, thumbnailUrl: 'data:image/jpeg;base64,C', omega: 0.4, dimensions: { control: 0.8 }, sourceMetadata: { publishedToUfiAt: '2026-12-01' } };
  const foreign = { id: 'IDU-for', isUserUpload: false, thumbnailUrl: 'data:image/jpeg;base64,D', omega: 0.7 };

  assert.equal(evaluatePhotoRemovalEligibility(foreign).reason, 'not_owner');
  assert.equal(evaluatePhotoRemovalEligibility(sold).reason, 'license_sold');
  assert.equal(evaluatePhotoRemovalEligibility(inCol, { activeCollections: cols }).reason, 'in_active_collection');
  assert.equal(evaluatePhotoRemovalEligibility(okBlocked, { activeCollections: cols }).allowed, true);
  assert.equal(evaluatePhotoRemovalEligibility(okBlocked, { activeCollections: cols }).wasPublishedToUfi, true);

  const info = collectRemovableBlockedItems([sold, inCol, okBlocked, foreign], { activeCollections: cols });
  assert.equal(info.totalBlocked, 3);
  assert.equal(info.removable.length, 1);
  assert.equal(info.removable[0].id, 'IDU-blk');
  assert.equal(info.skippedProtectedCount, 2);

  const cSingle = buildRemoveSinglePhotoConfirmation({ item: okBlocked, wasPublishedToUfi: true });
  assert.equal(cSingle.kind, 'delete_photo');
  assert.match(cSingle.billingNote, /Índice Global UFI/);

  const cClean = buildCleanBlockedPhotosConfirmation({ count: 1, skippedProtectedCount: 2 });
  assert.equal(cClean.kind, 'clean_blocked');
  assert.match(cClean.billingNote, /2 foto/);
  assert.equal(buildCleanBlockedPhotosConfirmation({ count: 0 }), null);
});

test('Worker v55: POST /api/ufi/fichas/withdraw permite al autor retirar su ficha y bloquea a terceros', async () => {
  const env = { UFI_INDEX: createMockKv() };
  const author = await generateNodeKeyPair();
  const intruder = await generateNodeKeyPair();

  const portable = buildPortableFicha({
    id: 'IDU-SHA-abcdef0123456789',
    title: 'Foto propia prueba',
    omega: 0.75,
    dimensions: { social: 0.6, tecnica: 0.7 },
    tags: [{ termino: 'lago', peso: 0.9 }],
    thumbnailUrl: 'data:image/jpeg;base64,AAAA',
    sourceMetadata: { aiAnalyzedAt: '2026-12-28T20:00:00.000Z' }
  }, { nodeId: author.nodeId });
  const signedFicha = await signPortableFicha(portable, author);

  const pubReq = new Request('https://example.test/api/ufi/fichas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(signedFicha)
  });
  const pubRes = await worker.fetch(pubReq, env);
  assert.equal(pubRes.status, 201);
  assert.ok(env.UFI_INDEX._map.has(`ficha:${signedFicha.idu}`));

  // Sin firma -> 401
  const noSigRes = await worker.fetch(new Request('https://example.test/api/ufi/fichas/withdraw', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({})
  }), env);
  assert.equal(noSigRes.status, 401);

  // Tercero intenta borrar la ficha del autor -> forbidden
  const intrBody = await signNodeActionPayload({ action: 'withdraw_fichas', idus: [signedFicha.idu] }, intruder);
  const intrRes = await worker.fetch(new Request('https://example.test/api/ufi/fichas/withdraw', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(intrBody)
  }), env);
  assert.equal(intrRes.status, 200);
  const intrJson = await intrRes.json();
  assert.deepEqual(intrJson.forbidden, [signedFicha.idu]);
  assert.deepEqual(intrJson.removed, []);
  assert.ok(env.UFI_INDEX._map.has(`ficha:${signedFicha.idu}`));

  // Autor retira su ficha -> removed y desaparece del KV y de /api/ufi/sync
  const authBody = await signNodeActionPayload({ action: 'withdraw_fichas', idus: [signedFicha.idu] }, author);
  const authRes = await worker.fetch(new Request('https://example.test/api/ufi/fichas/withdraw', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(authBody)
  }), env);
  assert.equal(authRes.status, 200);
  const authJson = await authRes.json();
  assert.deepEqual(authJson.removed, [signedFicha.idu]);
  assert.equal(env.UFI_INDEX._map.has(`ficha:${signedFicha.idu}`), false);

  const syncRes = await worker.fetch(new Request('https://example.test/api/ufi/sync'), env);
  const syncJson = await syncRes.json();
  assert.equal((syncJson.fichas || []).some((f) => f.idu === signedFicha.idu), false);
});
