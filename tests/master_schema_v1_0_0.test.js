/**
 * Suite de Verificación Integral contra data/joubipick-master-schema-v1.0.0.ndjson
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadMasterSchema,
  enforceMaxAtomicTags,
  collectAtomicTagsByDimension,
  computeDimensionalScoresFromK,
  evaluateSetAndSingularity,
  runPreIngestGate,
  applyControlIntegrityState,
  sanitizeIduForPublicOutput,
  executeResearchStudioQuery,
  CONTROL_STATES
} from '../server/validator.js';
import { createSovereignServer } from '../server/index.js';
import { IDU, MAX_ATOMIC_TAGS_PER_IDU } from '../src/domain/idu.js';
import { SearchFilters } from '../src/domain/filters.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SCHEMA_PATH = path.resolve(__dirname, '..', 'data', 'joubipick-master-schema-v1.0.0.ndjson');

async function runTests() {
  console.log('=== INICIANDO PRUEBAS MASTER SCHEMA v1.0.0 ===');

  // 1. Cargar data/joubipick-master-schema-v1.0.0.ndjson
  const schema = loadMasterSchema(SCHEMA_PATH);
  assert.equal(schema.rawRecords.length, 7, 'Debe cargar exactamente 7 registros del NDJSON');
  assert.equal(schema.ruleSetVersion, 'v1.0.0');
  assert.equal(schema.calibrationConfig.maxAtomicTagsPerIdu, 180);
  assert.equal(MAX_ATOMIC_TAGS_PER_IDU, 180);
  assert.deepEqual(schema.calibrationConfig.controlIntegrity.states, CONTROL_STATES);
  console.log('✓ Carga de data/joubipick-master-schema-v1.0.0.ndjson (7 registros): OK');

  // 2. Validar IDUs de muestra del NDJSON, calibración K y conjunto (>= 5 tokens compartidos)
  assert.equal(schema.iduRecords.length, 2, 'Debe haber 2 idu_record en el lote de prueba');
  for (const rec of schema.iduRecords) {
    assert.equal(rec.reservedData.geoExact, null, `${rec.iduId} debe mantener geoExact: null`);
    assert.equal(rec.publicData.control.symbol, '&');
    assert.equal(rec.publicData.control.state, 'verificado');

    const dimCheck = collectAtomicTagsByDimension(
      rec.publicData.atomicTagsByDimension,
      schema.calibrationConfig.maxAtomicTagsPerIdu,
      { strict: true }
    );
    assert.equal(dimCheck.valid, true, `${rec.iduId} no debe exceder 180 etiquetas`);
    assert.equal(dimCheck.totalUniqueCount, rec.publicData.atomicTagsCount);

    const kScores = computeDimensionalScoresFromK(rec.publicData.atomicTagsByDimension, schema.calibrationConfig);
    assert.deepEqual(kScores, rec.publicData.scores, `${rec.iduId} debe coincidir con POND = n/K`);

    const setEval = evaluateSetAndSingularity(
      dimCheck.uniqueTags,
      schema.collectionsAndSets,
      schema.calibrationConfig.atomicSetMatchThreshold,
      rec.iduId
    );
    assert.equal(setEval.belongsToAnySet, rec.publicData.belongsToAnySet);
    assert.equal(setEval.highSingularityByUnsetStatus, rec.publicData.highSingularityByUnsetStatus);
  }
  console.log('✓ Calibración K (42/30/24/22/20) y conjuntos (>= 5 tokens) sobre lote NDJSON: OK');

  // 3. Validar tope estricto maxAtomicTagsPerIdu = 180
  const tags180 = Array.from({ length: 180 }, (_, i) => `tag${i}`);
  const ok180 = enforceMaxAtomicTags(tags180, 180, { strict: true });
  assert.equal(ok180.valid, true);
  assert.equal(ok180.tags.length, 180);

  const tags181 = Array.from({ length: 181 }, (_, i) => `tag${i}`);
  const fail181 = enforceMaxAtomicTags(tags181, 180, { strict: true });
  assert.equal(fail181.valid, false);
  assert.equal(fail181.error, 'max_atomic_tags_exceeded');
  assert.equal(fail181.exceedsLimit, true);
  console.log('✓ Tope estricto maxAtomicTagsPerIdu = 180 (180 OK / 181 rechazado): OK');

  // 4. Validar estados de & (verificado, retirado_anonimizado, cuarentena_judicial) y singularidad independiente
  const baseIdu = schema.iduRecords[0];
  const { record: retired, auditLog: retiredLog } = applyControlIntegrityState(baseIdu, 'retirado_anonimizado');
  assert.equal(retired.publicData.control.state, 'retirado_anonimizado');
  assert.equal(retired.binaryPublicAccess, false);
  assert.equal(retired.userIdPurged, true);
  assert.equal(retired.geoExactPurged, true);
  assert.equal(retired.reservedData.geoExact, null);
  assert.ok(retiredLog.auditSignature);

  const { record: quarantined, auditLog: qLog } = applyControlIntegrityState(
    { ...baseIdu, publicData: { ...baseIdu.publicData, belongsToAnySet: false } },
    'cuarentena_judicial'
  );
  assert.equal(quarantined.publicData.control.state, 'cuarentena_judicial');
  assert.equal(quarantined.binaryPublicAccess, false);
  assert.equal(quarantined.commercialAnalyticsAccess, false);
  assert.equal(quarantined.commercialMonetizationAllowed, false);
  assert.deepEqual(quarantined.quarantineRetention.allowedRoles, ['AUD', 'judicial_authority']);
  assert.equal(quarantined.publicData.highSingularityByUnsetStatus, true, 'Singularidad es independiente de &');
  assert.ok(qLog.auditSignature);

  const gateBlocked = runPreIngestGate(
    { iduId: 'IDU-ILLICIT-TEST', adultLegalConsentConfirmed: true, detectedProhibitedActs: ['human_trafficking'] },
    schema.moderationPolicy
  );
  assert.equal(gateBlocked.allowed, false);
  assert.equal(gateBlocked.controlState, 'cuarentena_judicial');
  assert.equal(gateBlocked.commercialMonetizationAllowed, false);

  const publicSanitized = sanitizeIduForPublicOutput(retired);
  assert.equal(publicSanitized.publicData.binaryPublicAccess, false);
  assert.equal(publicSanitized.reservedData.geoExact, null);
  console.log('✓ Estados de & (verificado, retirado_anonimizado, cuarentena_judicial) y singularidad independiente: OK');

  // 5. Validar modelo src/domain (IDU y SearchFilters) con registros del esquema NDJSON
  const clientIdus = schema.iduRecords.map(r => new IDU(r));
  const retiredClient = new IDU(retired);
  const quarantinedClient = new IDU(quarantined);
  const filters = new SearchFilters();
  assert.equal(filters.matches(clientIdus[0]), true);
  assert.equal(filters.matches(retiredClient), false, 'retirado_anonimizado no pasa filtro por defecto verificado');
  assert.equal(filters.matches(quarantinedClient), false, 'cuarentena_judicial nunca pasa SearchFilters');
  assert.equal(clientIdus[0].reservedData.geoExact, null);
  console.log('✓ Modelos src/domain (IDU + SearchFilters): OK');

  // 6. Validar Research Studio (k-anonimato >= 5, exposeGeoExact: false, exclusión de cuarentena)
  const syntheticBucket = [
    ...Array.from({ length: 5 }, (_, i) => ({
      iduId: `IDU-K-${i}`,
      setId: 'set-20261203-retrato-interior-01',
      publicData: {
        geoMacro: 'sector-chacao',
        control: { symbol: '&', state: 'verificado' },
        atomicTagsByDimension: { social: ['arepa', 'desayuno', 'familia'] },
        scores: { social: 0.4, tecnica: 0.8, artistica: 0.7, comercial: 0.5, cultural: 0.9 }
      }
    })),
    {
      iduId: 'IDU-Q-EXCLUDED',
      publicData: {
        geoMacro: 'sector-chacao',
        control: { symbol: '&', state: 'cuarentena_judicial' },
        atomicTagsByDimension: { social: ['arepa'] },
        scores: { social: 1, tecnica: 1, artistica: 1, comercial: 1, cultural: 1 }
      }
    }
  ];
  const deniedStudio = executeResearchStudioQuery(syntheticBucket, { role: 'PI' }, schema.researchStudio);
  assert.equal(deniedStudio.success, false);
  assert.equal(deniedStudio.statusCode, 403);

  const okStudio = executeResearchStudioQuery(
    syntheticBucket,
    { role: 'PP', presetId: 'preset-cultura-gastronomia-01' },
    schema.researchStudio
  );
  assert.equal(okStudio.success, true);
  assert.equal(okStudio.exposeGeoExact, false);
  assert.equal(okStudio.reservedData.geoExact, null);
  assert.equal(okStudio.numericalTraceability.totalIduEvaluated, 5, 'Debe excluir el registro en cuarentena_judicial');
  assert.equal(okStudio.buckets[0].count, 5);
  console.log('✓ Enterprise & Research Studio (k>=5, exposeGeoExact=false, exclusión cuarentena): OK');

  // 7. Prueba HTTP de endpoints reales en server/index.js
  const { server } = createSovereignServer(SCHEMA_PATH);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`).then(r => r.json());
    assert.equal(healthRes.maxAtomicTagsPerIdu, 180);

    const feedRes = await fetch(`${baseUrl}/api/feed`).then(r => r.json());
    assert.equal(feedRes.success, true);
    assert.ok(feedRes.items.some(i => i.iduId === 'IDU-20261203-WA0048'));
    assert.ok(feedRes.items.every(i => i.reservedData?.geoExact === null));

    const overLimitRes = await fetch(`${baseUrl}/api/ingest/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adultLegalConsentConfirmed: true, tags: tags181 })
    });
    assert.equal(overLimitRes.status, 400);
    const overLimitJson = await overLimitRes.json();
    assert.equal(overLimitJson.error, 'max_atomic_tags_exceeded');

    const illicitRes = await fetch(`${baseUrl}/api/ingest/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        iduId: 'IDU-HTTP-ILLICIT',
        adultLegalConsentConfirmed: true,
        detectedProhibitedActs: ['severe_illegal_acts'],
        tags: ['prueba']
      })
    });
    assert.equal(illicitRes.status, 403);
    const illicitJson = await illicitRes.json();
    assert.equal(illicitJson.control.state, 'cuarentena_judicial');
    assert.equal(illicitJson.reservedData.geoExact, null);

    const transRes = await fetch(`${baseUrl}/api/control/transition`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ iduId: 'IDU-20261203-WA0048', targetState: 'retirado_anonimizado' })
    }).then(r => r.json());
    assert.equal(transRes.success, true);
    assert.equal(transRes.item.publicData.control.state, 'retirado_anonimizado');
    assert.equal(transRes.item.available, false);
    assert.equal(transRes.item.reservedData.geoExact, null);

    const studioHttp = await fetch(`${baseUrl}/api/enterprise/research-studio`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'PP', presetId: 'preset-seguridad-riesgo-01' })
    });
    assert.equal(studioHttp.status, 403, 'PP sin PE_dataConfirmed/AUD no puede consultar preset de seguridad');

    console.log('✓ Endpoints HTTP (/api/health, /api/feed, /api/ingest/evaluate, /api/control/transition, /api/enterprise/research-studio): OK');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }

  console.log('=== TODAS LAS PRUEBAS MASTER SCHEMA v1.0.0 PASARON SATISFACTORIAMENTE ===');
}

runTests().catch((err) => {
  console.error('ERROR EN PRUEBAS:', err);
  process.exit(1);
});
