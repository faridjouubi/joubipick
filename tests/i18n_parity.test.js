import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeLangCode,
  getDictionaryKeys,
  getRawDictionary,
  t,
  setLang,
  formatNumber
} from '../src/i18n/index.js';
import { translateCanonicalTag } from '../src/i18n/tagGlossary.js';
import { expandMultilingualSearchTokens } from '../src/domain/filters.js';

function extractPlaceholders(str) {
  const matches = String(str || '').match(/\{[a-zA-Z0-9_]+\}/g) || [];
  return Array.from(new Set(matches)).sort();
}

test('i18n: paridad 100% de claves y placeholders entre es, en y pt', () => {
  const esKeys = getDictionaryKeys('es').sort();
  const enKeys = getDictionaryKeys('en').sort();
  const ptKeys = getDictionaryKeys('pt').sort();

  assert.deepEqual(enKeys, esKeys, 'en.js debe tener exactamente las mismas claves que es.js');
  assert.deepEqual(ptKeys, esKeys, 'pt.js debe tener exactamente las mismas claves que es.js');

  const esDict = getRawDictionary('es');
  const enDict = getRawDictionary('en');
  const ptDict = getRawDictionary('pt');

  for (const key of esKeys) {
    assert.ok(String(esDict[key]).trim().length > 0, `clave vacía en es: ${key}`);
    assert.ok(String(enDict[key]).trim().length > 0, `clave vacía en en: ${key}`);
    assert.ok(String(ptDict[key]).trim().length > 0, `clave vacía en pt: ${key}`);
    const phEs = extractPlaceholders(esDict[key]);
    assert.deepEqual(extractPlaceholders(enDict[key]), phEs, `placeholders distintos en en para ${key}`);
    assert.deepEqual(extractPlaceholders(ptDict[key]), phEs, `placeholders distintos en pt para ${key}`);
  }
});

test('i18n: normalización de idioma, interpolación y formato', () => {
  assert.equal(normalizeLangCode('pt-BR'), 'pt');
  assert.equal(normalizeLangCode('pt-PT'), 'pt');
  assert.equal(normalizeLangCode('en-US'), 'en');
  assert.equal(normalizeLangCode('es-VE'), 'es');
  assert.equal(normalizeLangCode('fr-FR'), 'es');

  setLang('pt');
  assert.equal(t('analytics.tab.portfolio'), 'Meu Portfólio');
  assert.equal(t('cip.horizonDays', { days: 30 }), '30 d');
  setLang('en');
  assert.equal(t('analytics.tab.portfolio'), 'My Portfolio');
  assert.ok(formatNumber(1234.5, {}, 'en').includes(','));
  setLang('es');
  assert.equal(t('analytics.tab.portfolio'), 'Mi Portafolio');
});

test('i18n: glosario offline converge PT/EN/ES al índice canónico', () => {
  const ptBeach = expandMultilingualSearchTokens(['praia']);
  assert.ok(ptBeach.includes('playa'), `praia debe mapear a playa: ${ptBeach}`);

  const ptDog = expandMultilingualSearchTokens(['cachorro']);
  assert.ok(ptDog.includes('perro'), `cachorro debe mapear a perro: ${ptDog}`);

  const enBeach = expandMultilingualSearchTokens(['beach']);
  assert.ok(enBeach.includes('playa'), `beach debe mapear a playa: ${enBeach}`);

  const enChild = expandMultilingualSearchTokens(['child']);
  assert.ok(enChild.includes('nino'), `child debe mapear a nino: ${enChild}`);

  assert.equal(translateCanonicalTag('playa', 'pt'), 'praia');
  assert.equal(translateCanonicalTag('playa', 'en'), 'beach');
  assert.equal(translateCanonicalTag('playa', 'es'), 'playa');
});
