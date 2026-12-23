import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSupportedImageFile,
  snapshotFilesToMemory,
  runResilientBatch
} from '../src/domain/batchIngest.js';

test('batchIngest: isSupportedImageFile acepta imágenes reales y rechaza PDF/TXT/SVG', () => {
  assert.equal(isSupportedImageFile({ name: 'foto1.jpg', type: 'image/jpeg' }), true);
  assert.equal(isSupportedImageFile({ name: 'foto2.PNG', type: '' }), true);
  assert.equal(isSupportedImageFile({ name: 'img.heic', type: '' }), true);
  assert.equal(isSupportedImageFile({ name: 'captura.webp', type: 'image/webp' }), true);
  assert.equal(isSupportedImageFile({ name: 'doc.pdf', type: 'application/pdf' }), false);
  assert.equal(isSupportedImageFile({ name: 'notas.txt', type: 'text/plain' }), false);
  assert.equal(isSupportedImageFile({ name: 'icono.svg', type: 'image/svg+xml' }), false);
  assert.equal(isSupportedImageFile(null), false);
});

test('batchIngest: snapshotFilesToMemory clona imágenes válidas y cuenta omitidas/ilegibles', async () => {
  const good1 = new File([new Uint8Array([1, 2, 3])], 'a.jpg', { type: 'image/jpeg' });
  const good2 = new File([new Uint8Array([4, 5, 6])], 'b.png', { type: 'image/png' });
  const nonImg = new File([new Uint8Array([7])], 'readme.txt', { type: 'text/plain' });
  const broken = {
    name: 'corrupta.jpg',
    type: 'image/jpeg',
    size: 100,
    arrayBuffer: async () => { throw new Error('Permission revoked'); }
  };

  const snap = await snapshotFilesToMemory([good1, nonImg, broken, good2]);
  assert.equal(snap.imageFiles.length, 2);
  assert.equal(snap.imageFiles[0].name, 'a.jpg');
  assert.equal(snap.imageFiles[1].name, 'b.png');
  assert.equal(snap.ignoredNonImageCount, 1);
  assert.equal(snap.unreadableCount, 1);
});

test('batchIngest: runResilientBatch no se detiene si falla un archivo intermedio', async () => {
  const items = [{ name: '1.jpg' }, { name: '2.jpg' }, { name: '3.jpg' }, { name: '4.jpg' }];
  const seen = [];
  const progress = [];

  const res = await runResilientBatch(items, async (item) => {
    if (item.name === '2.jpg') throw new Error('content:// revocado');
    seen.push(item.name);
  }, {
    onProgress: ({ index, total }) => progress.push(`${index + 1}/${total}`)
  });

  assert.deepEqual(seen, ['1.jpg', '3.jpg', '4.jpg']);
  assert.deepEqual(progress, ['1/4', '2/4', '3/4', '4/4']);
  assert.equal(res.processed, 3);
  assert.equal(res.failed, 1);
  assert.equal(res.errors.length, 1);
  assert.equal(res.errors[0].name, '2.jpg');
});
