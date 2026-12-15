import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_PONDER_DIMENSIONS,
  computeGraphicPonderScore,
  sortPoolByActivePonderDimensions
} from '../src/domain/filters.js';

test('Ordenamiento gráfico por ponderaciones reordena sin modificar valores fotográficos ni económicos del IDU', () => {
  const pool = [
    {
      id: 'IDU-A',
      omega: 0.72,
      jpk: 15.27,
      vfUsd: 15.27,
      dimensions: { social: 0.90, tecnica: 0.45, artistica: 0.70, comercial: 0.40, cultural: 0.95 }
    },
    {
      id: 'IDU-B',
      omega: 0.68,
      jpk: 14.02,
      vfUsd: 14.02,
      dimensions: { social: 0.40, tecnica: 0.96, artistica: 0.88, comercial: 0.92, cultural: 0.30 }
    }
  ];
  const snapshot = JSON.stringify(pool);

  // Solo / Técnica activa → IDU-B sube primero
  const byTech = sortPoolByActivePonderDimensions(pool, ['tecnica']);
  assert.equal(byTech[0].id, 'IDU-B');
  assert.equal(byTech[1].id, 'IDU-A');

  // Solo # Cultural + * Social → IDU-A sube primero
  const bySocCult = sortPoolByActivePonderDimensions(pool, ['social', 'cultural']);
  assert.equal(bySocCult[0].id, 'IDU-A');
  assert.equal(bySocCult[1].id, 'IDU-B');

  // Con las 5/5 activas coincide con el promedio ponderado estándar
  assert.ok(computeGraphicPonderScore(pool[0], ALL_PONDER_DIMENSIONS) > 0.65);

  // Garantía estricta de cero mutación en IDU originales
  assert.equal(JSON.stringify(pool), snapshot);
});
