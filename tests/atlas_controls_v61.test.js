import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  shouldRenderAtlasThumbnails,
  computePresenceDotStyle,
  resolveGlobalViewAction
} from '../src/domain/atlasPolicy.js';

test('atlasPolicy v61: shouldRenderAtlasThumbnails y computePresenceDotStyle', () => {
  assert.equal(shouldRenderAtlasThumbnails({ mode: 'atlas', hideThumbnails: false }), true);
  assert.equal(shouldRenderAtlasThumbnails({ mode: 'atlas', hideThumbnails: true }), false);
  assert.equal(shouldRenderAtlasThumbnails({ mode: 'search', hideThumbnails: false }), false);

  const dotsLow = computePresenceDotStyle(3, { dotsOnly: true });
  const dotsHigh = computePresenceDotStyle(14, { dotsOnly: true });
  assert.ok(dotsLow.radius >= 5.5 && dotsLow.strokeWidth >= 2, 'Puntos visibles en zoom bajo');
  assert.ok(dotsHigh.radius >= 5.5 && dotsHigh.strokeWidth >= 2, 'Puntos visibles en zoom alto');
  assert.ok(dotsHigh.radius >= dotsLow.radius, 'Radio nunca se reduce al acercar');

  const normalLow = computePresenceDotStyle(3, { dotsOnly: false });
  assert.ok(normalLow.radius >= 4.2 && normalLow.strokeWidth >= 1.6);
});

test('atlasPolicy v61: resolveGlobalViewAction en 2 tiempos (fit_all -> world_overview)', () => {
  assert.equal(resolveGlobalViewAction({ alreadyFittedAll: false, hasPoints: true }), 'fit_all');
  assert.equal(resolveGlobalViewAction({ alreadyFittedAll: true, hasPoints: true }), 'world_overview');
  assert.equal(resolveGlobalViewAction({ alreadyFittedAll: false, hasPoints: false }), 'world_overview');
});

test('map.js v61: riel MD3 unificado sin NavigationControl y con clearSelectionMarker', () => {
  const mapJs = fs.readFileSync('src/ui/map.js', 'utf8');
  assert.equal(mapJs.includes('NavigationControl'), false, 'Debe reemplazarse NavigationControl genérico de MapLibre');
  assert.ok(mapJs.includes('clearSelectionMarker('), 'Debe existir clearSelectionMarker()');
  assert.ok(mapJs.includes('id="jp-map-toggle-thumbs"'));
  assert.ok(mapJs.includes('id="jp-map-zoom-in"'));
  assert.ok(mapJs.includes('id="jp-map-zoom-out"'));
  assert.ok(mapJs.includes('id="jp-map-clear-pin"'));

  const css = fs.readFileSync('src/ui/modals.css', 'utf8');
  assert.ok(css.includes('.jp-map-controls-rail'));
  assert.equal(/\.ad-[a-zA-Z0-9_-]+/.test(css), false, 'Cero clases .ad-*');

  // v66: controles integrados en dock inferior de 2 filas (sin riel lateral flotante)
  const panelStart = mapJs.indexOf('id="jp-map-bottom"');
  const railStart = mapJs.indexOf('id="jp-map-controls-rail"');
  const actionsStart = mapJs.indexOf('class="map-bottom-actions"');
  assert.ok(panelStart >= 0 && railStart > panelStart && actionsStart > railStart, 'Los controles deben vivir dentro del dock inferior encima de las acciones');

  const railCssStart = css.indexOf('.jp-map-controls-rail {');
  const railCssBlock = css.slice(railCssStart, railCssStart + 220);
  assert.equal(railCssBlock.includes('position: absolute'), false, 'No debe flotar sobre el costado del mapa');
  assert.ok(railCssBlock.includes('flex-direction: row'), 'Fila 1 horizontal');
});
