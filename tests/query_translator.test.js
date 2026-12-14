import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeQueryKey,
  sanitizeCanonicalTokens,
  parseTranslationJsonResponse,
  cacheQueryTranslation,
  getCachedQueryTranslation
} from '../src/services/queryTranslator.js';

test('Traductor universal: normaliza diacríticos rumanos y limpia tokens canónicos', () => {
  const key = normalizeQueryKey('apă, lac, baltă, eleșteu, dig, baraj');
  assert.equal(key, 'apa lac balta elesteu dig baraj');

  const cleaned = sanitizeCanonicalTokens(['Agua', 'Lago', 'laguna,', 'el', 'de', 'Estanque', 'dique', 'represa', 'agua']);
  assert.deepEqual(cleaned, ['agua', 'lago', 'laguna', 'estanque', 'dique', 'represa']);
});

test('Traductor universal: parsea JSON de Gemini y texto plano con respaldo', () => {
  const parsedJson = parseTranslationJsonResponse('```json\n{"es":["agua","lago","laguna","estanque","dique","represa"],"en":["water","lake","pond","dam"]}\n```');
  assert.deepEqual(parsedJson.es, ['agua', 'lago', 'laguna', 'estanque', 'dique', 'represa']);
  assert.deepEqual(parsedJson.en, ['water', 'lake', 'pond', 'dam']);

  const parsedText = parseTranslationJsonResponse('agua, lago, represa');
  assert.deepEqual(parsedText.es, ['agua', 'lago', 'represa']);
});

test('Traductor universal: guarda y recupera traducción en caché local', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  };

  cacheQueryTranslation('apă, lac, baltă, eleșteu, dig, baraj', {
    es: ['agua', 'lago', 'laguna', 'estanque', 'dique', 'represa'],
    en: ['water', 'lake', 'pond', 'dam'],
    source: 'gemini_usuario'
  });

  const hit = getCachedQueryTranslation('APĂ, lac, baltă, eleșteu, dig, baraj');
  assert.ok(hit);
  assert.deepEqual(hit.es, ['agua', 'lago', 'laguna', 'estanque', 'dique', 'represa']);
  assert.equal(hit.source, 'gemini_usuario');

  delete globalThis.localStorage;
});
