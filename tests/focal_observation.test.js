import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FOCAL_OBS_IDLE_MS,
  FOCAL_OBS_DEBOUNCE_MS,
  extractFocalAiObservation,
  shouldShowFocalObsPill
} from '../src/domain/focalObservation.js';

test('FOCAL_OBS_IDLE_MS es exactamente 5000 ms (5 segundos)', () => {
  assert.equal(FOCAL_OBS_IDLE_MS, 5000);
  assert.ok(FOCAL_OBS_DEBOUNCE_MS > 0 && FOCAL_OBS_DEBOUNCE_MS < 500);
});

test('extractFocalAiObservation extrae texto limpio y omite UFs sin Gemini IA', () => {
  assert.equal(
    extractFocalAiObservation({ sourceMetadata: { aiDescription: '  Cocina moderna con iluminación cálida  ' } }),
    'Cocina moderna con iluminación cálida'
  );
  assert.equal(extractFocalAiObservation({ sourceMetadata: { aiDescription: '   ' } }), '');
  assert.equal(extractFocalAiObservation({ sourceMetadata: {} }), '');
  assert.equal(extractFocalAiObservation(null), '');
});

test('shouldShowFocalObsPill solo muestra la píldora en navegación activa con observación IA', () => {
  const baseState = {
    text: 'Automóvil estacionado frente a edificio gris.',
    isIdleHidden: false,
    splashDone: true,
    mapOpen: false,
    modalOpen: false,
    collectionBuilderActive: false,
    hasFocusedCollection: false
  };

  assert.equal(shouldShowFocalObsPill(baseState), true);
  assert.equal(shouldShowFocalObsPill({ ...baseState, text: '' }), false);
  assert.equal(shouldShowFocalObsPill({ ...baseState, isIdleHidden: true }), false);
  assert.equal(shouldShowFocalObsPill({ ...baseState, splashDone: false }), false);
  assert.equal(shouldShowFocalObsPill({ ...baseState, mapOpen: true }), false);
  assert.equal(shouldShowFocalObsPill({ ...baseState, modalOpen: true }), false);
  assert.equal(shouldShowFocalObsPill({ ...baseState, collectionBuilderActive: true }), false);
  assert.equal(shouldShowFocalObsPill({ ...baseState, hasFocusedCollection: true }), false);
});
