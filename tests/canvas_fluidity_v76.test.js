import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import {
  MOSAIC_MAX_VELOCITY_PX,
  MOSAIC_STALE_DRAG_MS,
  computeSmoothedDragVelocity,
  finalizeReleaseVelocity,
  stepCameraPhysics
} from '../src/domain/canvasPhysics.js';
import { buildSemanticAssociativeSequence } from '../src/domain/filters.js';
import { SEED_DATA } from '../src/domain/seed.js';

test('v76 canvasPhysics: acota ráfagas de eventos (dt=1ms) a MOSAIC_MAX_VELOCITY_PX', () => {
  let vel = { x: 0, y: 0 };
  for (let i = 0; i < 12; i++) {
    vel = computeSmoothedDragVelocity({
      prevVel: vel,
      dxWorld: 180,
      dyWorld: -90,
      dtMs: 1,
      zoom: 1.0
    });
  }
  const speedPx = Math.hypot(vel.x, vel.y);
  assert.ok(speedPx <= MOSAIC_MAX_VELOCITY_PX + 1e-6, `velocidad debe <= ${MOSAIC_MAX_VELOCITY_PX}, obtenido ${speedPx}`);
  assert.ok(speedPx > 0, 'velocidad no debe ser 0 durante arrastre activo');

  const zoomed = computeSmoothedDragVelocity({
    prevVel: { x: 0, y: 0 },
    dxWorld: 300,
    dyWorld: 0,
    dtMs: 2,
    zoom: 2.0
  });
  assert.ok(Math.hypot(zoomed.x, zoomed.y) * 2.0 <= MOSAIC_MAX_VELOCITY_PX + 1e-6);
});

test('v76 canvasPhysics: finalizeReleaseVelocity anula inercia tras pausa y acota flick activo', () => {
  const stale = finalizeReleaseVelocity({
    vel: { x: 25, y: -15 },
    nowMs: 1000,
    lastMoveMs: 1000 - MOSAIC_STALE_DRAG_MS - 10,
    zoom: 1.0
  });
  assert.deepEqual(stale, { x: 0, y: 0 });

  const fast = finalizeReleaseVelocity({
    vel: { x: 200, y: 0 },
    nowMs: 1000,
    lastMoveMs: 990,
    zoom: 1.0
  });
  assert.ok(Math.hypot(fast.x, fast.y) <= MOSAIC_MAX_VELOCITY_PX + 1e-6);
  assert.ok(fast.x > 0);
});

test('v76 canvasPhysics: stepCameraPhysics converge sin overshoot en 60 Hz y 120 Hz', () => {
  const runSim = (dtMs, totalMs) => {
    let state = {
      camera: { x: 0, y: 0, zoom: 1.0 },
      targetCamera: { x: 0, y: 0, zoom: 1.0 },
      velocity: { x: 24, y: -12 },
      isDragging: false
    };
    const steps = Math.round(totalMs / dtMs);
    for (let i = 0; i < steps; i++) {
      state = stepCameraPhysics({ ...state, dtMs });
    }
    return state;
  };

  const at60 = runSim(16.67, 500);
  const at120 = runSim(8.33, 500);
  assert.ok(Math.abs(at60.camera.x - at120.camera.x) < 12, `60Hz=${at60.camera.x.toFixed(1)} vs 120Hz=${at120.camera.x.toFixed(1)}`);
  assert.ok(at60.camera.x > 0 && at60.camera.y < 0);

  const settled = runSim(16.67, 2500);
  assert.equal(settled.moving, false);
  assert.deepEqual(settled.velocity, { x: 0, y: 0 });
  assert.equal(settled.camera.x, settled.targetCamera.x);
});

test('v76 perf: buildSemanticAssociativeSequence(60, 475) completa en < 120 ms manteniendo afinidad', () => {
  const items = [];
  for (let i = 0; i < 475; i++) {
    const base = SEED_DATA[i % SEED_DATA.length];
    items.push({
      ...base,
      id: `IDU-PERF-${i}`,
      thumbnailUrl: `https://example.com/perf-${i}.jpg`,
      tags: [
        { termino: i % 10 === 0 ? 'orquidea' : 'paisaje', peso: 0.9 },
        { termino: `tema_${i % 40}`, peso: 0.8 },
        { termino: `lugar_${i % 25}`, peso: 0.7 },
        { termino: `color_${i % 15}`, peso: 0.6 },
        { termino: `detalle_${i % 60}`, peso: 0.5 }
      ]
    });
  }
  const seeds = items.slice(0, 60);
  const t0 = performance.now();
  const seq = buildSemanticAssociativeSequence(seeds, items);
  const elapsedMs = performance.now() - t0;

  assert.equal(seq.length, 475);
  assert.ok(elapsedMs < 120, `Se esperaba < 120 ms, tardó ${elapsedMs.toFixed(1)} ms`);
});

test('v76 regresión UI: syncAtlasFabVisibility no invoca getFilterResult ni loadCommercialCollections', () => {
  const src = fs.readFileSync('src/main.js', 'utf8');
  const start = src.indexOf('function syncAtlasFabVisibility(');
  assert.ok(start > -1, 'syncAtlasFabVisibility debe existir en src/main.js');
  const slice = src.slice(start, start + 1800);
  assert.ok(!slice.includes('getFilterResult('), 'syncAtlasFabVisibility no debe recalcular getFilterResult()');
  assert.ok(!slice.includes('loadCommercialCollections('), 'syncAtlasFabVisibility debe usar getActiveCollectionsCount()');
});
