import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolveRelativeLocation } from '../src/services/geoRelative.js';

test('geoRelative: filtro selectedLocation jamás contamina una foto de galería sin EXIF GPS', async () => {
  const res = await resolveRelativeLocation({
    file: null,
    selectedLocation: {
      city: 'Punta de Mata',
      region: 'Monagas State',
      country: 'Venezuela',
      lat: 9.7,
      lng: -63.6
    },
    locationAuthorized: true,
    allowPrompt: false,
    allowDeviceGpsFallback: false
  });

  assert.equal(res.macro.source, 'sin_gps_propio');
  assert.equal(res.macro.pais, null);
  assert.equal(res.macro.region, null);
  assert.equal(res.macro.ciudad, null);
  assert.equal(res.macro.lat, null);
  assert.equal(res.macro.lng, null);
});

test('geoRelative: manualLocation explícita sí resuelve como mapa_usuario redondeada macro', async () => {
  const res = await resolveRelativeLocation({
    file: null,
    manualLocation: {
      city: 'London',
      region: 'Greater London',
      country: 'United Kingdom',
      lat: 51.5074,
      lng: -0.1278
    },
    allowDeviceGpsFallback: false
  });

  assert.equal(res.macro.source, 'mapa_usuario');
  assert.equal(res.macro.ciudad, 'London');
  assert.equal(res.macro.country ?? res.macro.pais, 'United Kingdom');
  assert.equal(res.macro.lat, 51.51);
  assert.equal(res.macro.lng, -0.13);
});

test('main.js y map.js: aislamiento estático contra contaminación desde exploración del mapa', () => {
  const mainJs = fs.readFileSync('src/main.js', 'utf8');
  const calls = mainJs.match(/resolveRelativeLocation\(\{[\s\S]*?\}\)/g) || [];
  assert.ok(calls.length >= 2, `Se esperaban >= 2 llamadas a resolveRelativeLocation en main.js (encontradas: ${calls.length})`);
  for (const callBlock of calls) {
    assert.equal(
      /\bselectedLocation\b/.test(callBlock),
      false,
      `Ninguna llamada a resolveRelativeLocation debe pasar selectedLocation: ${callBlock}`
    );
  }

  const mapJs = fs.readFileSync('src/ui/map.js', 'utf8');
  const atlasGuardIdx = mapJs.indexOf("if (this.mode === 'atlas') {");
  const reverseIdx = mapJs.indexOf('const loc = await this.reverseGeocode(lat, lng);');
  assert.ok(atlasGuardIdx > 0 && reverseIdx > atlasGuardIdx, 'El modo atlas debe retornar antes de reverseGeocode');
  const guardSlice = mapJs.slice(atlasGuardIdx, reverseIdx);
  assert.ok(guardSlice.includes('return;'), 'El bloque de clic en modo atlas debe hacer return sin reverseGeocode');
});
