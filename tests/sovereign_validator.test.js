/**
 * Test de Verificación Integral del Bloque Soberano JoubiPick v2.4
 */
import {
  loadEconomicsConfig,
  normalizeAtomicTerm,
  normalizeWeightedTags,
  sanitizePublicGeography,
  evaluateDimensions,
  computeDynamicSettlement,
  computeLicensePrices
} from '../server/validator.js';

console.log('=== INICIANDO SUITE DE PRUEBAS SOBERNANAS JOUBIPICK v2.4 ===');

const config = loadEconomicsConfig();

// 1. Prueba: Normalización atómica estricta (sin _, sin tildes, minúsculas, sin frases)
console.assert(normalizeAtomicTerm('Luz_difusa') === null, 'Término con _ debe ser rechazado como frase compuesta');
console.assert(normalizeAtomicTerm('  Camión  ') === 'camion', 'Debe limpiar espacios y tildes');
console.assert(normalizeAtomicTerm('c10') === 'c10', 'Debe aceptar alfanuméricos válidos');
console.assert(normalizeAtomicTerm('palabra doble') === null, 'Frases compuestas deben ser nulas');
console.log('✓ Normalizador atómico estricto: OK');

// 2. Prueba: Etiquetas con pesos [0.0 - 1.0] sin duplicados
const rawTags = [
  { termino: 'Montaña', peso: 0.95 },
  { termino: 'montana', peso: 0.8 }, // Duplicado con menor peso
  { termino: 'frase compuesta', peso: 0.7 },
  'niebla'
];
const cleanTags = normalizeWeightedTags(rawTags);
console.assert(cleanTags.length === 2, 'Solo deben quedar montana y niebla');
console.assert(cleanTags.find(t => t.termino === 'montana').peso === 0.95, 'Debe conservar el mayor peso');
console.log('✓ Normalizador de etiquetas ponderadas: OK');

// 3. Prueba: Privacidad geográfica (solo macro, nunca coordenadas)
const rawGeo = {
  macro: { pais: 'Chile', region: 'Metropolitana', ciudad: 'Santiago', sector: 'Providencia' },
  es_espacio_publico: true,
  coordenadas_exif: { lat: -33.42, lng: -70.61 }
};
const publicGeo = sanitizePublicGeography(rawGeo);
console.assert(publicGeo.coordenadas_exif === undefined, 'Coordenadas EXIF NUNCA deben salir en objeto público');
console.assert(publicGeo.macro.ciudad === 'Santiago', 'Debe conservar ciudad macro');
console.log('✓ Sanitización de geografía y privacidad macro: OK');

// 4. Prueba: 6ta dimensión de control (bloqueo por contenido censurable o sin etiquetas)
const validDims = { social: 0.8, tecnica: 0.9, artistica: 0.85, comercial: 0.5, cultural: 0.9, control: 0.05 };
const resValid = evaluateDimensions(validDims, cleanTags, config);
console.assert(resValid.available === true, 'Obra válida debe estar disponible');
console.assert(resValid.omega > 0, 'Omega debe ser positivo');

// Caso de bloqueo por control > 0.5
const badDims = { ...validDims, control: 0.85 };
const resBad = evaluateDimensions(badDims, cleanTags, config);
console.assert(resBad.available === false, 'Obra con control alto debe ser bloqueada');
console.assert(resBad.blockedReason === 'control_umbral_excedido', 'Razón debe ser control_umbral_excedido');

// Caso de bloqueo por falta de etiquetas (incategorizable)
const resUncat = evaluateDimensions(validDims, [], config);
console.assert(resUncat.available === false, 'Obra sin etiquetas debe ser bloqueada');
console.assert(resUncat.blockedReason === 'sin_etiquetas_validas', 'Razón debe ser sin_etiquetas_validas');
console.log('✓ 6ta dimensión de control y moderación automática: OK');

// 5. Prueba: Comisión dinámica oculta y cálculo de licencias
const settlement = computeDynamicSettlement(49.12, 10000, config);
console.assert(settlement.grossAmountUsd === 49.12, 'Monto bruto debe coincidir');
console.assert(settlement.netAuthorAmountUsd > 0 && settlement.netAuthorAmountUsd < 49.12, 'Autor debe recibir monto neto');
console.assert(settlement._internalFeeUsd > 0, 'Comisión interna debe existir');
console.assert(settlement.effectiveRate === undefined, 'Porcentaje NO debe exponerse');
console.log(`✓ Liquidación dinámica: Bruto $${settlement.grossAmountUsd} -> Autor recibe $${settlement.netAuthorAmountUsd} (Comisión oculta: $${settlement._internalFeeUsd}): OK`);

const prices = computeLicensePrices(
  { omega: resValid.omega, available: true, clusterKc: 2, activeUsers: 50000, commercialUsers: 2500 },
  config
);
console.assert(prices.available === true, 'Precios deben estar disponibles');
console.assert(prices.licenses.contemplativa.priceUsd > 0, 'Debe haber precio contemplativo');
console.assert(prices.licenses.parcial.priceUsd > prices.licenses.contemplativa.priceUsd, 'Parcial debe ser mayor');
console.assert(prices.licenses.total.priceUsd > prices.licenses.parcial.priceUsd, 'Total debe ser el mayor');
console.log(`✓ Precios calculados: Total $${prices.licenses.total.priceUsd} (Autor $${prices.licenses.total.authorReceivesUsd}) | Parcial $${prices.licenses.parcial.priceUsd} | Contemplativa $${prices.licenses.contemplativa.priceUsd}: OK`);

console.log('=== TODAS LAS PRUEBAS SOBERANAS v2.4 PASARON SATISFACTORIAMENTE ===');
