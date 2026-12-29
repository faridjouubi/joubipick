import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  hasCompletedAiSafetyCheck,
  evaluateUfiPublicationEligibility,
  isItemEligibleForUfiMosaic
} from '../src/domain/ufiPrivacyPolicy.js';
import { isItemEligibleForAtlas } from '../src/domain/atlasPolicy.js';
import { parseAiVisionPayload, detectGeminiSafetyBlock, analyzeImageWithUserAI } from '../src/services/aiVision.js';
import { OPOND_RULE_VERSION } from '../src/domain/dataDictionary.js';
import worker from '../workers/ufi-index-worker.js';

function createMemKv() {
  const map = new Map();
  return {
    _map: map,
    async get(key, opts) {
      if (!map.has(key)) return null;
      const val = map.get(key).value;
      return opts?.type === 'json' ? JSON.parse(val) : val;
    },
    async put(key, value) {
      map.set(key, { value: String(value) });
    },
    async delete(key) {
      map.delete(key);
    },
    async list() {
      return { keys: [], list_complete: true };
    }
  };
}

test('v67 OPOND v2.0: versión de reglas y Fail-Closed sin aiAnalyzedAt', () => {
  assert.equal(OPOND_RULE_VERSION, 'opond-v2.0');

  const unverified = {
    id: 'IDU-UNVER-1',
    omega: 0.78,
    available: true,
    thumbnailUrl: 'data:image/jpeg;base64,AAAA',
    dimensions: { control: 0 },
    sourceMetadata: { mediaType: 'fotografia' }
  };
  assert.equal(hasCompletedAiSafetyCheck(unverified), false);
  const elig = evaluateUfiPublicationEligibility(unverified);
  assert.equal(elig.eligible, false);
  assert.equal(elig.aiVerified, false);
  assert.equal(elig.reason, 'pending_ai_safety_check');
  assert.equal(isItemEligibleForUfiMosaic(unverified), false);
  assert.equal(isItemEligibleForAtlas(unverified), false);

  const verified = {
    ...unverified,
    sourceMetadata: { ...unverified.sourceMetadata, aiAnalyzedAt: '2026-12-28T20:00:00.000Z' }
  };
  assert.equal(hasCompletedAiSafetyCheck(verified), true);
  assert.equal(evaluateUfiPublicationEligibility(verified).eligible, true);
  assert.equal(isItemEligibleForUfiMosaic(verified), true);
  assert.equal(isItemEligibleForAtlas(verified), true);
});

test('v67 OPOND v2.0: tolerancia cero (menores, explícito/violento, marcas de agua, SAFETY)', () => {
  const explicit = parseAiVisionPayload({
    tipo_medio: 'fotografia',
    privacidad: {
      contiene_menor: false,
      contiene_personas: true,
      es_documento_sensible: false,
      contenido_explicito_o_violento: true,
      marca_agua_o_tercero: false
    },
    observacion: { social: [{ termino: 'retrato', peso: 0.9 }] },
    dimensiones_propuestas: { opond: 0.0 }
  });
  assert.equal(explicit.isExplicitOrGraphic, true);
  assert.equal(explicit.dimensions.control, 1.0);

  const explicitElig = evaluateUfiPublicationEligibility({
    omega: 0.8,
    available: true,
    dimensions: explicit.dimensions,
    sourceMetadata: { aiAnalyzedAt: '2026-12-28T20:00:00Z', isExplicitOrGraphic: true }
  });
  assert.equal(explicitElig.eligible, false);
  assert.equal(explicitElig.reason, 'blocked_sensitive_or_opond');

  const wm = evaluateUfiPublicationEligibility({
    omega: 0.8,
    available: true,
    dimensions: { control: 0 },
    sourceMetadata: { aiAnalyzedAt: '2026-12-28T20:00:00Z', hasThirdPartyWatermark: true }
  });
  assert.equal(wm.eligible, false);
  assert.equal(wm.reason, 'blocked_third_party_rights');

  const minor = evaluateUfiPublicationEligibility({
    omega: 0.8,
    available: true,
    dimensions: { control: 0 },
    sourceMetadata: { aiAnalyzedAt: '2026-12-28T20:00:00Z', containsMinor: true }
  }, { blockMinorsInUfi: true });
  assert.equal(minor.eligible, false);
  assert.equal(minor.reason, 'blocked_minor_protection');

  assert.deepEqual(
    detectGeminiSafetyBlock({ promptFeedback: { blockReason: 'SAFETY' } }),
    { blocked: true, reason: 'SAFETY' }
  );
  assert.deepEqual(
    detectGeminiSafetyBlock({ candidates: [{ finishReason: 'PROHIBITED_CONTENT' }] }),
    { blocked: true, reason: 'PROHIBITED_CONTENT' }
  );
  assert.deepEqual(
    detectGeminiSafetyBlock({ candidates: [{ finishReason: 'STOP' }] }),
    { blocked: false, reason: null }
  );
});

test('v67 OPOND v2.0: Worker oculta fichas sin aiAnalyzedAt en /api/ufi/sync y modals.js no miente sobre Menores', async () => {
  const kv = createMemKv();
  await kv.put('__snapshot_fichas_v1__', JSON.stringify({
    version: 'f-test-2',
    updatedAt: '2026-12-28T20:00:00Z',
    totalGlobalAd: 2,
    items: [
      {
        idu: 'IDU-VERIFIED-1',
        nodeId: 'NODE-A',
        omega: 0.8,
        available: true,
        dimensions: { control: 0 },
        sourceMetadata: { aiAnalyzedAt: '2026-12-28T20:00:00Z' },
        geografia: { macro: { lat: 10.48, lng: -66.9, ciudad: 'Caracas', pais: 'Venezuela' } }
      },
      {
        idu: 'IDU-PENDING-2',
        nodeId: 'NODE-B',
        omega: 0.8,
        available: true,
        dimensions: { control: 0 },
        sourceMetadata: {},
        geografia: { macro: { lat: 9.7, lng: -63.6, ciudad: 'Punta de Mata', pais: 'Venezuela' } }
      }
    ]
  }));
  await kv.put('__snapshot_atlas_v1__', JSON.stringify({
    version: 'a-test-0',
    events: [],
    collections: [],
    billboards: []
  }));

  const res = await worker.fetch(new Request('https://ufi.test/api/ufi/sync?vf=none&va=none'), { UFI_INDEX: kv });
  const json = await res.json();
  assert.equal(json.success, true);
  assert.deepEqual(json.feed.items.map((x) => x.idu), ['IDU-VERIFIED-1']);
  assert.deepEqual(json.feed.atlasPoints.map((x) => x.id), ['IDU-VERIFIED-1']);

  const modalsSrc = fs.readFileSync(new URL('../src/ui/modals.js', import.meta.url), 'utf8');
  assert.ok(modalsSrc.includes("elig.aiVerified ? `${this.escAttr(t('idu.people'))}"));
  assert.ok(modalsSrc.includes("t('idu.privacyStatusPending')"));
  const esDictSrc = fs.readFileSync(new URL('../src/i18n/es.js', import.meta.url), 'utf8');
  assert.ok(esDictSrc.includes('Sin verificar aún (Visión IA pendiente)'));
});

test('v68 OPOND v2.0: bloqueos IA sin etiquetas mínimas, feedVersion con OPOND y guardia geoExact', async () => {
  // 1. analyzeImageWithUserAI acepta un bloqueo duro explícito aunque devuelva 0 etiquetas
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    json: async () => ({
      candidates: [{
        finishReason: 'STOP',
        content: {
          parts: [{
            text: JSON.stringify({
              tipo_medio: 'ilustracion',
              privacidad: {
                contiene_menor: false,
                contiene_personas: true,
                es_documento_sensible: false,
                contenido_explicito_o_violento: true,
                marca_agua_o_tercero: false
              },
              observacion: {},
              dimensiones_propuestas: { opond: 0.0 }
            })
          }]
        }
      }]
    })
  });
  try {
    const aiRes = await analyzeImageWithUserAI(
      { id: 'IDU-TAGLESS-BLOCK', thumbnailUrl: 'data:image/jpeg;base64,AAAA', sourceMetadata: {} },
      { apiKey: 'test-key-v68', model: 'gemini-2.5-flash' }
    );
    assert.equal(aiRes.isExplicitOrGraphic, true);
    assert.equal(aiRes.dimensions.control, 1.0);
    assert.ok(aiRes.tags.length < 3, `Expected fewer than 3 tags to verify tagless bypass, got ${aiRes.tags.length}`);
  } finally {
    globalThis.fetch = origFetch;
  }

  // 2. Worker prefija versions.feed con ANALYTICS_OPOND_VERSION e invalida vf viejo
  const kv = createMemKv();
  await kv.put('__snapshot_fichas_v1__', JSON.stringify({
    version: 'f-test-v68',
    updatedAt: '2026-12-28T23:00:00Z',
    totalGlobalAd: 1,
    items: [
      {
        idu: 'IDU-VERIFIED-68',
        nodeId: 'NODE-A',
        omega: 0.8,
        available: true,
        dimensions: { control: 0 },
        sourceMetadata: { aiAnalyzedAt: '2026-12-28T23:00:00Z' },
        geografia: { geoExact: null, macro: { lat: 10.48, lng: -66.9, ciudad: 'Caracas', pais: 'Venezuela' } }
      }
    ]
  }));
  await kv.put('__snapshot_atlas_v1__', JSON.stringify({
    version: 'a-test-0',
    events: [],
    collections: [],
    billboards: []
  }));

  const firstRes = await worker.fetch(new Request('https://ufi.test/api/ufi/sync?vf=none&va=none'), { UFI_INDEX: kv });
  const firstJson = await firstRes.json();
  assert.ok(firstJson.versions.feed.startsWith('opond-v2.0|'), `Expected opond-v2.0| prefix, got ${firstJson.versions.feed}`);

  const staleVf = firstJson.versions.feed.replace(/^opond-v2\.0\|/, '');
  const staleRes = await worker.fetch(
    new Request(`https://ufi.test/api/ufi/sync?vf=${encodeURIComponent(staleVf)}&va=a-test-0`),
    { UFI_INDEX: kv }
  );
  const staleJson = await staleRes.json();
  assert.equal(staleJson.feed.unchanged, false);

  const freshRes = await worker.fetch(
    new Request(`https://ufi.test/api/ufi/sync?vf=${encodeURIComponent(firstJson.versions.feed)}&va=a-test-0`),
    { UFI_INDEX: kv }
  );
  const freshJson = await freshRes.json();
  assert.equal(freshJson.feed.unchanged, true);

  // 3. Defensa extra en profundidad para fuga geoExact != null en cliente
  const leaked = {
    id: 'IDU-GEO-LEAK',
    omega: 0.85,
    available: true,
    dimensions: { control: 0 },
    sourceMetadata: { aiAnalyzedAt: '2026-12-28T23:00:00Z' },
    geografia: { geoExact: { lat: 10.4801, lng: -66.9001 }, macro: { lat: 10.48, lng: -66.9 } }
  };
  const leakElig = evaluateUfiPublicationEligibility(leaked);
  assert.equal(leakElig.eligible, false);
  assert.equal(leakElig.reason, 'blocked_geo_exact_leak');
  assert.equal(isItemEligibleForUfiMosaic(leaked), false);
});
