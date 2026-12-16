import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_DATE_FILTER,
  normalizeDateFilter,
  isDateFilterActive,
  matchesDateFilter,
  sortItemsByDate,
  formatDateFilterSummary
} from '../src/domain/dateFilter.js';
import { inspectImageBinaryForensics } from '../src/domain/mediaIntegrity.js';
import { extractExifGpsFromFile } from '../src/services/geoRelative.js';
import {
  recordInternalAnalyticsTelemetry,
  getInternalAnalyticsRecord,
  clearInternalAnalyticsVault
} from '../src/services/internalAnalyticsVault.js';
import { IDU } from '../src/domain/idu.js';
import { buildPortableFicha } from '../src/services/signedFicha.js';

function makeDatedItem(id, dateStr, exifDt = null) {
  return {
    id,
    sourceMetadata: {
      capturedOrIngestedDate: dateStr,
      exifDateTimeOriginal: exifDt
    }
  };
}

test('dateFilter: predeterminado Todo y Opción A estricta para plazos rápidos y rangos invertidos', () => {
  assert.equal(DEFAULT_DATE_FILTER.mode, 'all');
  assert.equal(isDateFilterActive(DEFAULT_DATE_FILTER), false);
  assert.equal(formatDateFilterSummary(DEFAULT_DATE_FILTER), 'Todo');

  const now = new Date(2026, 11, 16, 15, 0, 0); // 2026-12-16
  const itemToday = makeDatedItem('UF-HOY', '2026-12-16');
  const item5d = makeDatedItem('UF-5D', '2026-12-11');
  const item25d = makeDatedItem('UF-25D', '2026-11-21');
  const item2025 = makeDatedItem('UF-2025', '2025-08-01');
  const itemNoDate = { id: 'UF-NODATE', sourceMetadata: {} };

  assert.equal(matchesDateFilter(itemNoDate, DEFAULT_DATE_FILTER, now), true);

  assert.equal(matchesDateFilter(itemToday, { mode: 'today' }, now), true);
  assert.equal(matchesDateFilter(item5d, { mode: 'today' }, now), false);
  assert.equal(matchesDateFilter(itemNoDate, { mode: 'today' }, now), false);

  assert.equal(matchesDateFilter(item5d, { mode: '7d' }, now), true);
  assert.equal(matchesDateFilter(item25d, { mode: '7d' }, now), false);

  assert.equal(matchesDateFilter(item25d, { mode: '30d' }, now), true);
  assert.equal(matchesDateFilter(item2025, { mode: 'year' }, now), false);

  // Rango preciso invertido se normaliza automáticamente
  const invRange = normalizeDateFilter({ mode: 'range', from: '2026-12-12', to: '2026-12-01', order: 'oldest' });
  assert.equal(invRange.from, '2026-12-01');
  assert.equal(invRange.to, '2026-12-12');
  assert.equal(matchesDateFilter(item5d, invRange, now), true);
  assert.equal(matchesDateFilter(itemToday, invRange, now), false);

  const sortedOldest = sortItemsByDate([itemToday, item2025, item5d], 'oldest');
  assert.deepEqual(sortedOldest.map((x) => x.id), ['UF-2025', 'UF-5D', 'UF-HOY']);
});

function buildJpegWithExifDateTimeAndGps() {
  const tiff = new Uint8Array(320);
  const tv = new DataView(tiff.buffer);
  // TIFF Big-endian "MM", magic 0x002A, IFD0 at 8
  tv.setUint16(0, 0x4D4D, false);
  tv.setUint16(2, 0x002A, false);
  tv.setUint32(4, 8, false);

  // IFD0: 3 entries (0x010F Make, 0x8769 ExifIFD, 0x8825 GPSIFD)
  const ifd0Start = 8;
  tv.setUint16(ifd0Start, 3, false);
  const dataCursorStart = ifd0Start + 2 + 3 * 12 + 4; // 48
  const makeBytes = new TextEncoder().encode('Canon\0');
  const makeOff = dataCursorStart; // 48
  tiff.set(makeBytes, makeOff);

  const exifSubStart = 64;
  const gpsIfdStart = 128;

  // IFD0 Entry 0: Make
  tv.setUint16(10, 0x010F, false);
  tv.setUint16(12, 2, false);
  tv.setUint32(14, makeBytes.length, false);
  tv.setUint32(18, makeOff, false);

  // IFD0 Entry 1: ExifIFDPointer (0x8769)
  tv.setUint16(22, 0x8769, false);
  tv.setUint16(24, 4, false);
  tv.setUint32(26, 1, false);
  tv.setUint32(30, exifSubStart, false);

  // IFD0 Entry 2: GPSIFDPointer (0x8825)
  tv.setUint16(34, 0x8825, false);
  tv.setUint16(36, 4, false);
  tv.setUint32(38, 1, false);
  tv.setUint32(42, gpsIfdStart, false);

  // Exif SubIFD at 64: 2 entries (0x9003 DateTimeOriginal, 0x9011 OffsetTimeOriginal)
  tv.setUint16(exifSubStart, 2, false);
  const dtBytes = new TextEncoder().encode('2026:04:10 09:22:17\0');
  const offBytes = new TextEncoder().encode('-04:00\0');
  const dtDataOff = 96;
  const offDataOff = 116;
  tiff.set(dtBytes, dtDataOff);
  tiff.set(offBytes, offDataOff);

  tv.setUint16(exifSubStart + 2, 0x9003, false);
  tv.setUint16(exifSubStart + 4, 2, false);
  tv.setUint32(exifSubStart + 6, dtBytes.length, false);
  tv.setUint32(exifSubStart + 10, dtDataOff, false);

  tv.setUint16(exifSubStart + 14, 0x9011, false);
  tv.setUint16(exifSubStart + 16, 2, false);
  tv.setUint32(exifSubStart + 18, offBytes.length, false);
  tv.setUint32(exifSubStart + 22, offDataOff, false);

  // GPS IFD at 128: 6 entries (1 LatRef 'N', 2 Lat, 3 LngRef 'W', 4 Lng, 5 AltRef 0, 6 Alt)
  tv.setUint16(gpsIfdStart, 6, false);
  const gpsBase = gpsIfdStart + 2;
  const latValOff = 216;
  const lngValOff = 240;
  const altValOff = 264;

  // Tag 1 LatRef 'N'
  tv.setUint16(gpsBase, 1, false);
  tv.setUint16(gpsBase + 2, 2, false);
  tv.setUint32(gpsBase + 4, 2, false);
  tiff[gpsBase + 8] = 'N'.charCodeAt(0);
  // Tag 2 Lat (10 deg 13 min 12 sec = 10.22)
  tv.setUint16(gpsBase + 12, 2, false);
  tv.setUint16(gpsBase + 14, 5, false);
  tv.setUint32(gpsBase + 16, 3, false);
  tv.setUint32(gpsBase + 20, latValOff, false);
  // Tag 3 LngRef 'W'
  tv.setUint16(gpsBase + 24, 3, false);
  tv.setUint16(gpsBase + 26, 2, false);
  tv.setUint32(gpsBase + 28, 2, false);
  tiff[gpsBase + 32] = 'W'.charCodeAt(0);
  // Tag 4 Lng (64 deg 42 min 36 sec = -64.71)
  tv.setUint16(gpsBase + 36, 4, false);
  tv.setUint16(gpsBase + 38, 5, false);
  tv.setUint32(gpsBase + 40, 3, false);
  tv.setUint32(gpsBase + 44, lngValOff, false);
  // Tag 5 AltRef 0
  tv.setUint16(gpsBase + 48, 5, false);
  tv.setUint16(gpsBase + 50, 1, false);
  tv.setUint32(gpsBase + 52, 1, false);
  tiff[gpsBase + 56] = 0;
  // Tag 6 Alt 42.5m
  tv.setUint16(gpsBase + 60, 6, false);
  tv.setUint16(gpsBase + 62, 5, false);
  tv.setUint32(gpsBase + 64, 1, false);
  tv.setUint32(gpsBase + 68, altValOff, false);

  const writeRat = (pos, num, den) => {
    tv.setUint32(pos, num, false);
    tv.setUint32(pos + 4, den, false);
  };
  writeRat(latValOff, 10, 1);
  writeRat(latValOff + 8, 13, 1);
  writeRat(latValOff + 16, 12, 1);

  writeRat(lngValOff, 64, 1);
  writeRat(lngValOff + 8, 42, 1);
  writeRat(lngValOff + 16, 36, 1);

  writeRat(altValOff, 425, 10);

  const app1Payload = new Uint8Array(6 + tiff.length);
  app1Payload.set(new TextEncoder().encode('Exif\0\0'), 0);
  app1Payload.set(tiff, 6);

  const jpeg = new Uint8Array(2 + 4 + app1Payload.length + 2);
  const jv = new DataView(jpeg.buffer);
  jv.setUint16(0, 0xFFD8, false);
  jv.setUint16(2, 0xFFE1, false);
  jv.setUint16(4, app1Payload.length + 2, false);
  jpeg.set(app1Payload, 6);
  jv.setUint16(jpeg.length - 2, 0xFFD9, false);
  return jpeg;
}

test('EXIF DateTimeOriginal + GPS exacto + altitud en bóveda interna aislada (sin exponer geoExact)', async () => {
  clearInternalAnalyticsVault();
  const jpegBytes = buildJpegWithExifDateTimeAndGps();

  const forensics = inspectImageBinaryForensics(jpegBytes, 'obra_avance.jpg');
  assert.equal(forensics.hasCameraExif, true);
  assert.equal(forensics.cameraMake, 'Canon');
  assert.equal(forensics.exifDate, '2026-04-10');
  assert.equal(forensics.exifDateTimeOriginal, '2026-04-10T09:22:17-04:00');

  const fakeFile = new Blob([jpegBytes], { type: 'image/jpeg' });
  const gps = await extractExifGpsFromFile(fakeFile);
  assert.ok(gps);
  assert.ok(Math.abs(gps.lat - 10.22) < 0.001);
  assert.ok(Math.abs(gps.lng - (-64.71)) < 0.001);
  assert.equal(gps.altitudeMeters, 42.5);

  const rec = recordInternalAnalyticsTelemetry({
    iduId: 'IDU-SHA-TESTGEO01',
    exactGeo: gps,
    exifDateTimeOriginal: forensics.exifDateTimeOriginal,
    exifTimeZoneOffset: forensics.exifTimeZoneOffset,
    dateOrigin: 'exif_datetime_original',
    cameraMake: forensics.cameraMake,
    fileExt: 'jpg'
  });
  assert.equal(rec.exactGeo.altitudeMeters, 42.5);
  const fetched = getInternalAnalyticsRecord('IDU-SHA-TESTGEO01');
  assert.equal(fetched.exactGeo.lat, gps.lat);
  assert.equal(fetched.exifDateTimeOriginal, '2026-04-10T09:22:17-04:00');

  // El objeto IDU público y ficha portable jamás exponen geoExact ni exactGeo
  const publicIdu = new IDU({
    id: 'IDU-SHA-TESTGEO01',
    geografia: { macro: { ciudad: 'Lechería', pais: 'Venezuela', lat: 10.22, lng: -64.71 }, geoExact: gps }
  });
  assert.equal(publicIdu.reservedData.geoExact, null);
  const ficha = buildPortableFicha(publicIdu);
  assert.equal(ficha.geografia.geoExact, null);
  assert.equal(ficha.reservedData.geoExact, null);

  clearInternalAnalyticsVault();
});
