import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  normalizeLangCode,
  getDictionaryKeys,
  getRawDictionary,
  getSpeechLocale,
  t,
  setLang,
  formatNumber
} from '../src/i18n/index.js';
import { translateCanonicalTag } from '../src/i18n/tagGlossary.js';
import { expandMultilingualSearchTokens } from '../src/domain/filters.js';
import { filterAndSortPickTerms } from '../src/domain/pickEngine.js';
import { getUpdateInstructionsForPlatform } from '../src/domain/appUpdatePolicy.js';
import { evaluateUfiPublicationEligibility } from '../src/domain/ufiPrivacyPolicy.js';
import { buildRemoveSinglePhotoConfirmation } from '../src/domain/photoRemovalPolicy.js';
import { validateTopUpRequest } from '../src/domain/paymentsPolicy.js';
import { buildNotificationsAndNewsFeed } from '../src/services/notificationsFeed.js';
import { ACCOUNT_STATE_LABELS } from '../src/domain/accountLifecycle.js';
import { resolveInstallActionState } from '../src/domain/pwaInstall.js';
import { DATE_PRESET_OPTIONS, formatDateFilterSummary } from '../src/domain/dateFilter.js';
import { getNonPhotoWarningMeta } from '../src/domain/mediaIntegrity.js';
import { computeActiveGuideCue } from '../src/domain/setupGuide.js';
import { classifyImageQualityTier } from '../src/services/deviceVault.js';
import { buildCollectionActionConfirmation } from '../src/domain/purchaseConfirmation.js';
import { PROFILE_LABELS } from '../src/domain/profileAccess.js';
import { formatContestPrizeSummary } from '../src/domain/contestPolicy.js';
import { evaluateSearchCollectionSuggestion } from '../src/domain/collectionSuggestion.js';
import { COLLECTION_LICENSE_LABELS } from '../src/services/collectionsEngine.js';
import { evaluateDestinationTrust } from '../src/services/billboardEngine.js';
import { POLICY_LABELS } from '../src/services/dataTransferControl.js';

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

test('i18n Paquete A: getSpeechLocale, atributos data-i18n* de index.html, pick labelResolver y updates multilingües', () => {
  assert.equal(getSpeechLocale('es'), 'es-ES');
  assert.equal(getSpeechLocale('en'), 'en-US');
  assert.equal(getSpeechLocale('pt'), 'pt-BR');

  const html = fs.readFileSync('index.html', 'utf8');
  const attrRegex = /data-i18n(?:-(?:aria|title|placeholder))?="([^"]+)"/g;
  const htmlKeys = new Set();
  let match;
  while ((match = attrRegex.exec(html)) !== null) {
    htmlKeys.add(match[1]);
  }
  assert.ok(htmlKeys.size >= 25, `index.html debe declarar atributos data-i18n* (encontrados: ${htmlKeys.size})`);
  const esDict = getRawDictionary('es');
  const enDict = getRawDictionary('en');
  const ptDict = getRawDictionary('pt');
  for (const key of htmlKeys) {
    assert.ok(Object.prototype.hasOwnProperty.call(esDict, key), `falta clave de index.html en es.js: ${key}`);
    assert.ok(Object.prototype.hasOwnProperty.call(enDict, key), `falta clave de index.html en en.js: ${key}`);
    assert.ok(Object.prototype.hasOwnProperty.call(ptDict, key), `falta clave de index.html en pt.js: ${key}`);
  }

  const pickEntries = [
    { term: 'playa', count: 5, dims: ['social'] },
    { term: 'perro', count: 3, dims: ['social'] }
  ];
  const enRes = filterAndSortPickTerms(pickEntries, {
    mode: 'az',
    filterText: 'beach',
    labelResolver: (x) => translateCanonicalTag(x, 'en')
  });
  assert.equal(enRes.visible.length, 1);
  assert.equal(enRes.visible[0].term, 'playa');

  const ptRes = filterAndSortPickTerms(pickEntries, {
    mode: 'az',
    filterText: 'cachorro',
    labelResolver: (x) => translateCanonicalTag(x, 'pt')
  });
  assert.equal(ptRes.visible.length, 1);
  assert.equal(ptRes.visible[0].term, 'perro');

  assert.equal(getUpdateInstructionsForPlatform('android_apk', { lang: 'en' }).actionLabel, 'Download update');
  assert.equal(getUpdateInstructionsForPlatform('android_apk', { lang: 'pt' }).actionLabel, 'Baixar melhoria');
  assert.equal(getUpdateInstructionsForPlatform('android_apk').actionLabel, 'Descargar mejora');
});

test('i18n Paquete B, C y D: todas las claves estáticas t(...) de UI/políticas/main existen en es, en y pt', () => {
  const files = [
    'src/main.js',
    'src/ui/modals.js',
    'src/ui/map.js',
    'src/ui/canvas.js',
    'src/ui/introPresentation.js',
    'src/ui/economyEqualizerModal.js',
    'src/domain/ufiPrivacyPolicy.js',
    'src/domain/photoRemovalPolicy.js',
    'src/domain/paymentsPolicy.js',
    'src/domain/ownerGovernance.js',
    'src/domain/accountLifecycle.js',
    'src/domain/pwaInstall.js',
    'src/domain/dateFilter.js',
    'src/domain/mediaIntegrity.js',
    'src/domain/setupGuide.js',
    'src/services/deviceVault.js',
    'src/services/notificationsFeed.js',
    'src/domain/purchaseConfirmation.js',
    'src/domain/profileAccess.js',
    'src/domain/contestPolicy.js',
    'src/domain/collectionSuggestion.js',
    'src/services/collectionsEngine.js',
    'src/services/billboardEngine.js',
    'src/services/iduCertificate.js',
    'src/services/payments.js',
    'src/services/dataTransferControl.js'
  ];
  const keyRegex = /\bt\(\s*'([a-zA-Z0-9_.-]+)'/g;
  const usedKeys = new Set();
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    let m;
    while ((m = keyRegex.exec(src)) !== null) {
      usedKeys.add(m[1]);
    }
  }
  assert.ok(usedKeys.size >= 400, `Se esperaban >= 400 claves estáticas t() en la app (encontradas: ${usedKeys.size})`);
  const esDict = getRawDictionary('es');
  const enDict = getRawDictionary('en');
  const ptDict = getRawDictionary('pt');
  const missing = [];
  for (const key of usedKeys) {
    if (!Object.prototype.hasOwnProperty.call(esDict, key)) missing.push(`es:${key}`);
    if (!Object.prototype.hasOwnProperty.call(enDict, key)) missing.push(`en:${key}`);
    if (!Object.prototype.hasOwnProperty.call(ptDict, key)) missing.push(`pt:${key}`);
  }
  assert.deepEqual(missing, [], `Claves faltantes en diccionarios i18n: ${missing.join(', ')}`);
});

test('i18n Paquete C: privacidad OPOND y borrado cambian dinámicamente entre ES, EN y PT', () => {
  const sampleUnverified = { id: 'IDU-I18N-1', omega: 0.8, available: true, dimensions: { control: 0 }, sourceMetadata: {} };
  const sampleItem = { id: 'IDU-I18N-1', title: 'Prueba' };
  try {
    setLang('en');
    assert.equal(evaluateUfiPublicationEligibility(sampleUnverified).badgeLabel, 'Only in My Photos (unanalyzed)');
    assert.equal(buildRemoveSinglePhotoConfirmation({ item: sampleItem }).title, 'Delete this photo from JoubiPick?');

    setLang('pt');
    assert.equal(evaluateUfiPublicationEligibility(sampleUnverified).badgeLabel, 'Apenas em Minhas fotos (sem análise)');
    assert.equal(buildRemoveSinglePhotoConfirmation({ item: sampleItem }).title, 'Remover esta foto do JoubiPick?');
  } finally {
    setLang('es');
  }
  assert.equal(evaluateUfiPublicationEligibility(sampleUnverified).badgeLabel, 'Solo en Mis fotos (sin analizar)');
  assert.equal(buildRemoveSinglePhotoConfirmation({ item: sampleItem }).title, '¿Eliminar esta foto de JoubiPick?');
});

test('i18n Paquete D: pagos y notificaciones/novedades cambian dinámicamente entre ES, EN y PT', () => {
  try {
    setLang('en');
    assert.equal(validateTopUpRequest({ chain: 'solana', token: 'USDT', amountUsd: 10, txHash: '0x' + 'a'.repeat(64) }).error, 'Unsupported network. Use Polygon or BEP-20.');
    const feedEn = buildNotificationsAndNewsFeed({ profile: 'PI' });
    assert.ok(feedEn.notifications.some((n) => n.title.includes('Water Sources & Wetlands')));

    setLang('pt');
    assert.equal(validateTopUpRequest({ chain: 'solana', token: 'USDT', amountUsd: 10, txHash: '0x' + 'a'.repeat(64) }).error, 'Rede não suportada. Use Polygon ou BEP-20.');
    const feedPt = buildNotificationsAndNewsFeed({ profile: 'PI' });
    assert.ok(feedPt.notifications.some((n) => n.title.includes('Fontes de Água e Áreas Úmidas')));
  } finally {
    setLang('es');
  }
  assert.equal(validateTopUpRequest({ chain: 'solana', token: 'USDT', amountUsd: 10, txHash: '0x' + 'a'.repeat(64) }).error, 'Red no soportada. Usa Polygon o BEP-20.');
  const feedEs = buildNotificationsAndNewsFeed({ profile: 'PI' });
  assert.ok(feedEs.notifications.some((n) => n.title.includes('Fuentes de Agua y Humedales')));
});

test('i18n v73: ACCOUNT_STATE_LABELS cambia dinámicamente entre ES, EN y PT', () => {
  try {
    setLang('en');
    assert.equal(ACCOUNT_STATE_LABELS.active, 'Active');
    setLang('pt');
    assert.equal(ACCOUNT_STATE_LABELS.active, 'Ativo');
  } finally {
    setLang('es');
  }
  assert.equal(ACCOUNT_STATE_LABELS.active, 'Activo');
});

test('i18n Paquete E: pwaInstall, dateFilter, mediaIntegrity, deviceVault y setupGuide cambian dinámicamente ES/EN/PT', () => {
  try {
    setLang('en');
    assert.equal(resolveInstallActionState({ isAndroid: true }).badge, 'APK App');
    assert.equal(formatDateFilterSummary({ mode: '7d' }), 'Last 7 days');
    assert.equal(DATE_PRESET_OPTIONS[1].label, 'Today');
    assert.equal(getNonPhotoWarningMeta({ sourceMetadata: { mediaType: 'render_3d' } }).label, '3D Render / Design');
    assert.equal(classifyImageQualityTier({ megapixels: 16, nitidez: 85, tecnica: 0.9 }).label, 'Ultra / Professional (HD+)');
    assert.equal(computeActiveGuideCue({ overlay: 'auth', consentAccepted: true, userUploadCount: 0 }).label, 'Upload photo');

    setLang('pt');
    assert.equal(resolveInstallActionState({ isAndroid: true }).badge, 'App APK');
    assert.equal(formatDateFilterSummary({ mode: '7d' }), 'Últimos 7 dias');
    assert.equal(DATE_PRESET_OPTIONS[1].label, 'Hoje');
    assert.equal(getNonPhotoWarningMeta({ sourceMetadata: { mediaType: 'render_3d' } }).label, 'Render 3D / Design');
    assert.equal(classifyImageQualityTier({ megapixels: 16, nitidez: 85, tecnica: 0.9 }).label, 'Ultra / Profissional (HD+)');
    assert.equal(computeActiveGuideCue({ overlay: 'auth', consentAccepted: true, userUploadCount: 0 }).label, 'Enviar foto');
  } finally {
    setLang('es');
  }
  assert.equal(formatDateFilterSummary({ mode: '7d' }), 'Últimos 7 días');
  assert.equal(DATE_PRESET_OPTIONS[1].label, 'Hoy');
  assert.equal(computeActiveGuideCue({ overlay: 'auth', consentAccepted: true, userUploadCount: 0 }).label, 'Subir foto');
});

test('i18n Paquete F: comercio, gobernanza, colecciones, concursos y certificados cambian dinámicamente ES/EN/PT', () => {
  const sampleCol = { id: 'COL-1', title: 'Set', iduIds: ['A', 'B'], licenseType: 'exclusiva', currentPriceUsd: 10 };
  const sampleContest = { status: 'closed', escrowStatus: 'refunded' };
  const sampleItems = [
    { id: '1', thumbnailUrl: 'https://example.com/1.jpg' },
    { id: '2', thumbnailUrl: 'https://example.com/2.jpg' },
    { id: '3', thumbnailUrl: 'https://example.com/3.jpg' }
  ];
  try {
    setLang('en');
    assert.equal(buildCollectionActionConfirmation({ action: 'buy', collection: sampleCol }).title, 'Confirm purchase of this collection?');
    assert.equal(formatContestPrizeSummary(sampleContest), 'Closed · Escrow refunded');
    assert.equal(evaluateSearchCollectionSuggestion({ query: 'beach', matchedItems: sampleItems, userProfile: 'PP' }).actionText, 'Build collection');
    assert.equal(COLLECTION_LICENSE_LABELS.exclusiva, 'Full Exclusive (100%)');
    assert.equal(PROFILE_LABELS.PP, 'JoubiPick Plus (PP)');
    assert.equal(POLICY_LABELS.authorized, 'Authorized (immediate)');
    assert.equal(evaluateDestinationTrust('').warnings[0], 'No external link configured');

    setLang('pt');
    assert.equal(buildCollectionActionConfirmation({ action: 'buy', collection: sampleCol }).title, 'Confirmar compra desta coleção?');
    assert.equal(formatContestPrizeSummary(sampleContest), 'Fechado · Escrow reembolsado');
    assert.equal(evaluateSearchCollectionSuggestion({ query: 'praia', matchedItems: sampleItems, userProfile: 'PP' }).actionText, 'Montar coleção');
    assert.equal(COLLECTION_LICENSE_LABELS.exclusiva, 'Exclusiva Total (100%)');
    assert.equal(PROFILE_LABELS.PP, 'JoubiPick Plus (PP)');
    assert.equal(POLICY_LABELS.authorized, 'Autorizado (imediato)');
    assert.equal(evaluateDestinationTrust('').warnings[0], 'Sem link externo configurado');
  } finally {
    setLang('es');
  }
  assert.equal(buildCollectionActionConfirmation({ action: 'buy', collection: sampleCol }).title, '¿Confirmar compra de esta colección?');
  assert.equal(formatContestPrizeSummary(sampleContest), 'Cerrado · Escrow reembolsado');
  assert.equal(evaluateSearchCollectionSuggestion({ query: 'playa', matchedItems: sampleItems, userProfile: 'PP' }).actionText, 'Armar colección');
  assert.equal(POLICY_LABELS.authorized, 'Autorizado (inmediato)');
  assert.equal(evaluateDestinationTrust('').warnings[0], 'Sin enlace externo configurado');
});
