import test from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyDuplicateOrBurst,
  shouldPromotePhotoQuality
} from '../src/services/identity.js';
import {
  isWhatsAppOrDownloadedFilename,
  isLiveCameraGpsPostInstall
} from '../src/domain/atlasPolicy.js';
import { buildUniqueSpiralCoords } from '../src/domain/filters.js';

const OWN_NODE = 'NODE-11111111111111';
const OTHER_NODE = 'NODE-22222222222222';

test('classifyDuplicateOrBurst reconoce ownNodeId en UFI vs conflicto externo', () => {
  const ownUfiItem = {
    id: 'IDU-OWN-1',
    nodeId: OWN_NODE,
    ownerId: OWN_NODE,
    isUserUpload: false,
    fileHash: 'aaa111',
    perceptualHash: '0123456789abcdef'
  };
  const otherUfiItem = {
    id: 'IDU-EXT-1',
    nodeId: OTHER_NODE,
    ownerId: OTHER_NODE,
    isUserUpload: false,
    fileHash: 'bbb222',
    perceptualHash: 'fedcba9876543210'
  };

  const ownMatch = classifyDuplicateOrBurst(
    { fileHash: 'aaa111', perceptualHash: '0123456789abcdef', ownerId: OWN_NODE },
    [ownUfiItem, otherUfiItem],
    { ownNodeId: OWN_NODE }
  );
  assert.equal(ownMatch.kind, 'identical_copy');
  assert.equal(ownMatch.match.id, 'IDU-OWN-1');

  const extMatch = classifyDuplicateOrBurst(
    { fileHash: 'bbb222', perceptualHash: 'fedcba9876543210', ownerId: OWN_NODE },
    [ownUfiItem, otherUfiItem],
    { ownNodeId: OWN_NODE }
  );
  assert.equal(extMatch.kind, 'external_copy_conflict');
  assert.equal(extMatch.match.id, 'IDU-EXT-1');
});

test('shouldPromotePhotoQuality promueve REG WhatsApp a HD/HD+ o con EXIF GPS', () => {
  const waReg = {
    id: 'IDU-WA',
    title: 'IMG-20260308-WA0125',
    sourceMetadata: { originalFilename: 'IMG-20260308-WA0125.jpg' },
    technicalBreakdown: { width: 800, height: 600 },
    dimensions: { tecnica: 0.48 },
    geografia: { macro: { source: 'none' } }
  };

  const upRes = shouldPromotePhotoQuality(waReg, {
    width: 4000,
    height: 3000,
    tecnica: 0.85,
    hasExifGps: true,
    isWhatsApp: false
  });
  assert.equal(upRes.promote, true);
  assert.equal(upRes.reason, 'higher_resolution');

  const hdOriginal = {
    id: 'IDU-HD',
    title: 'DSC_1024',
    sourceMetadata: { originalFilename: 'DSC_1024.jpg' },
    technicalBreakdown: { width: 4000, height: 3000 },
    dimensions: { tecnica: 0.85 },
    geografia: { macro: { source: 'exif_imagen' } }
  };
  const downRes = shouldPromotePhotoQuality(hdOriginal, {
    width: 800,
    height: 600,
    tecnica: 0.45,
    hasExifGps: false,
    isWhatsApp: true
  });
  assert.equal(downRes.promote, false);
  assert.equal(downRes.reason, 'whatsapp_candidate');

  const exifUpgrade = shouldPromotePhotoQuality(
    { ...waReg, technicalBreakdown: { width: 1200, height: 900 }, dimensions: { tecnica: 0.65 } },
    { width: 1200, height: 900, tecnica: 0.65, hasExifGps: true, isWhatsApp: false }
  );
  assert.equal(exifUpgrade.promote, true);
  assert.equal(exifUpgrade.reason, 'exif_gps_upgrade');
});

test('Guardia WA evita marco amarillo en WhatsApp incluso con fromCamera: true', () => {
  assert.equal(isWhatsAppOrDownloadedFilename('IMG-20260308-WA0125.jpg'), true);
  assert.equal(isWhatsAppOrDownloadedFilename('WhatsApp Image 2026.jpeg'), true);
  assert.equal(isWhatsAppOrDownloadedFilename('Screenshot_20260101.png'), true);
  assert.equal(isWhatsAppOrDownloadedFilename('DSC_0452.jpg'), false);

  const waItem = {
    isUserUpload: true,
    title: 'IMG-20260308-WA0125',
    sourceMetadata: {
      originalFilename: 'IMG-20260308-WA0125.jpg',
      fromCamera: true,
      isPostInstallCapture: true
    },
    geografia: { macro: { source: 'gps_dispositivo' } }
  };
  assert.equal(isLiveCameraGpsPostInstall(waItem, 0), false);

  const realCamItem = {
    isUserUpload: true,
    title: 'Captura Cámara',
    sourceMetadata: {
      originalFilename: 'camera_1798390000.jpg',
      fromCamera: true,
      isPostInstallCapture: true
    },
    geografia: { macro: { source: 'gps_dispositivo' } }
  };
  assert.equal(isLiveCameraGpsPostInstall(realCamItem, 0), true);
});

test('buildUniqueSpiralCoords produce coordenadas únicas centradas para vistas estrictas', () => {
  assert.deepEqual(buildUniqueSpiralCoords(0), []);
  assert.deepEqual(buildUniqueSpiralCoords(1), [{ row: 0, col: 0 }]);

  const five = buildUniqueSpiralCoords(5);
  assert.equal(five.length, 5);
  assert.deepEqual(five[0], { row: 0, col: 0 });
  const keys = new Set(five.map((c) => `${c.row},${c.col}`));
  assert.equal(keys.size, 5);
});
