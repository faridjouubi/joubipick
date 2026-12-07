/**
 * Test de compatibilidad del Protocolo v3.0 (glosario canónico + modelo económico).
 *
 * Verifica que:
 *  - la clave histórica `otra` siga funcionando como alias de `opond` (OPOND);
 *  - la penalización OPOND reste en Ω y bloquee por encima de 0.50;
 *  - la privacidad geográfica y los tres niveles de licencia sigan intactos.
 */
import {
  loadEconomicsConfig,
  normalizeAtomicTerm,
  normalizeWeightedTags,
  sanitizePublicGeography,
  evaluateDimensions,
  computeLicensePrices,
  computeValuation,
  computeCommission
} from '../server/validator.js';

console.log('--- INICIANDO VALIDACIÓN DEL PROTOCOLO v2.5 (5 POND + OPOND) ---');

const config = loadEconomicsConfig();
const dims = { social: 0.8, tecnica: 0.9, artistica: 0.85, comercial: 0.4, cultural: 0.95 };
const tags = ['calle', 'farol', 'lluvia'];

// 1. Normalización léxica atómica
console.assert(normalizeAtomicTerm('Luz_difusa') === null, 'Frase con _ debe rechazarse');
console.assert(normalizeAtomicTerm('Árboles') === 'arboles', 'Debe normalizar tildes');
console.log('✓ Normalización atómica: OK');

// 2. `otra` (histórico) y `opond` (canónico) producen el mismo resultado
const legacy = evaluateDimensions({ ...dims, otra: 0.1 }, tags, config);
const canonical = evaluateDimensions({ ...dims, opond: 0.1 }, tags, config);
console.assert(
  Math.abs(legacy.omega - canonical.omega) < 1e-9,
  `Alias roto: otra=${legacy.omega} vs opond=${canonical.omega}`
);
console.assert(
  Math.abs(canonical.omega - (0.8075 - 2.0 * 0.1)) < 1e-6,
  `Ω debe ser POND - 2·OPOND, se obtuvo ${canonical.omega}`
);
console.log('✓ Alias histórica "otra" → OPOND y fórmula Ω: OK');

// 3. Penalización alta bloquea la UF aunque su POND sea alto
const blocked = evaluateDimensions({ ...dims, opond: 0.85 }, tags, config);
console.assert(blocked.available === false, 'OPOND > 0.50 debe bloquear');
console.assert(blocked.blockedReason === 'control_umbral_excedido', 'Razón debe ser control_umbral_excedido');
console.log('✓ Bloqueo por OPOND > 0.50: OK');

// 4. Privacidad geográfica: coordenadas exactas nunca salen en la vista pública
const geo = sanitizePublicGeography({
  macro: { pais: 'Chile', region: 'Valparaíso', ciudad: 'Valparaíso', sector: 'Playa Ancha' },
  es_espacio_publico: false,
  coordenadas_exif: { lat: -33.024567, lng: -71.634567 }
});
console.assert(geo.reservedData.geoExact === null, 'geoExact debe ser null');
console.assert(geo.coordenadas_exif === undefined, 'No debe exponer coordenadas_exif');
console.log('✓ Protección de privacidad residencial: OK');

// 5. Etiquetas ponderadas dentro de rango y sin duplicados
const weighted = normalizeWeightedTags([
  { termino: 'Montaña', peso: 1.5 },
  { termino: 'montana', peso: 0.8 },
  { termino: 'niebla', peso: -0.2 }
]);
console.assert(weighted.length >= 1, 'Debe conservar al menos una etiqueta');
console.assert(weighted.every((t) => t.peso >= 0 && t.peso <= 1), 'Los pesos deben quedar en [0,1]');
console.log('✓ Etiquetas ponderadas normalizadas: OK');

// 6. Los tres niveles de licencia mantienen su orden
const pricing = computeLicensePrices(
  { omega: canonical.omega, available: true, clusterKc: 1, activeUsers: 6750000, commercialUsers: 0 },
  config
);
const { contemplativa, parcial, total } = pricing.licenses;
console.assert(total.priceUsd > 0, 'Total debe ser mayor a 0');
console.assert(parcial.priceUsd < total.priceUsd, 'Parcial debe ser menor a total');
console.assert(contemplativa.priceUsd < parcial.priceUsd, 'Contemplativa debe ser menor a parcial');
console.log(
  `✓ Tasación: Total $${total.priceUsd} | Parcial $${parcial.priceUsd} | Contemplativa $${contemplativa.priceUsd}`
);
// 7. Valores dorados del modelo económico v3.1 (singularidad relativa + dilución ordinaria)
const golden = computeValuation({ omega: 0.7125, clusterKc: 2, users: 50000, images: 0 }, config);
const near = (a, b, tol = 0.001) => Math.abs(a - b) <= tol;

console.assert(near(golden.singularity, 0.9091), `Singularidad base: ${golden.singularity}`);
console.assert(near(golden.marketScale, 1.175), `Escala de usuarios: ${golden.marketScale}`);
console.assert(near(golden.growthFactor, 0), `Sin universo no hay crecimiento: ${golden.growthFactor}`);
console.assert(near(golden.dilutionFactor, 1), `Sin universo no hay dilución: ${golden.dilutionFactor}`);
console.assert(near(golden.jpk, 300.7096, 0.01), `JPK: ${golden.jpk}`);
console.assert(near(golden.vfUsd, 15.0355), `VF: ${golden.vfUsd}`);
console.assert(near(golden.licenses.total.priceUsd, 15.0355), `Total: ${golden.licenses.total.priceUsd}`);
console.assert(near(golden.licenses.parcial.priceUsd, 1.5036), `Parcial: ${golden.licenses.parcial.priceUsd}`);
console.assert(near(golden.licenses.contemplativa.priceUsd, 0.0752), `Contemplativa: ${golden.licenses.contemplativa.priceUsd}`);

// 8. Reglas de singularidad universal y dilución de foto ordinaria
const ordSmall = computeValuation({ omega: 0.55, clusterKc: 100, users: 5000, images: 50000 }, config);
const ordLarge = computeValuation({ omega: 0.55, clusterKc: 4000, users: 100000, images: 2000000 }, config);
console.assert(ordSmall.growthFactor === 0 && ordLarge.growthFactor === 0, 'Foto ordinaria debe tener crecimiento 0 sobre base');
console.assert(ordSmall.vfUsd < ordSmall.baseVfUsd, `Ordinaria debe caer bajo su VF base (${ordSmall.vfUsd} < ${ordSmall.baseVfUsd})`);
console.assert(ordLarge.vfUsd < ordSmall.vfUsd, `Ordinaria debe bajar al crecer universo (${ordLarge.vfUsd} < ${ordSmall.vfUsd})`);

const rare500k = computeValuation({ omega: 0.92, clusterKc: 4, users: 100000, images: 500000 }, config);
const rare2M = computeValuation({ omega: 0.92, clusterKc: 4, users: 100000, images: 2000000 }, config);
console.assert(rare500k.vfUsd > 50, `Obra rara 4 en 500k supera $50: ${rare500k.vfUsd}`);
console.assert(rare2M.vfUsd > rare500k.vfUsd, `4 en 2M (${rare2M.vfUsd}) debe valer más que 4 en 500k (${rare500k.vfUsd})`);

const lowQUnique = computeValuation({ omega: 0.25, clusterKc: 1, users: 100000, images: 2000000 }, config);
console.assert(lowQUnique.growthFactor === 0 && lowQUnique.vfUsd < lowQUnique.baseVfUsd, 'Mala foto no puede explotar rareza');

// La comisión baja en porcentaje a medida que sube el ticket y nunca confisca
const micro = computeCommission(0.05, config);
const alto = computeCommission(10000, config);
console.assert(near(micro, 0.01, 0.001), `Comisión micro: ${micro}`);
console.assert(near(alto, 323.0, 0.01), `Comisión ticket alto: ${alto}`);
console.assert(alto / 10000 < 0.04, `Porcentaje en ticket alto debe ser bajo: ${alto / 10000}`);

console.log(
  `✓ Modelo v3.1: JPK ${golden.jpk} → VF $${golden.vfUsd} | Ordinaria 50k→2M: $${ordSmall.vfUsd}→$${ordLarge.vfUsd} | 4 en 500k→2M: $${rare500k.vfUsd}→$${rare2M.vfUsd}`
);
console.log('--- TODAS LAS PRUEBAS DEL PROTOCOLO v3.1 PASARON CON ÉXITO ---');
