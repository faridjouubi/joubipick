import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createNavSnapshot,
  pushNavHistory,
  popNavHistory,
  resolveTopBackAction,
  getTopBackButtonState
} from '../src/domain/navHistory.js';

test('createNavSnapshot returns null for empty mode and preserves valid fields', () => {
  assert.equal(createNavSnapshot({}), null);
  assert.equal(createNavSnapshot({ mode: '' }), null);
  assert.equal(createNavSnapshot({ mode: null }), null);

  const item = { id: 'IDU-1' };
  const snap = createNavSnapshot({
    mode: 'collectionDetail',
    expandedBoxId: 'cfg',
    currentCardItem: item,
    activeCollectionId: 'COL-9',
    adReturnOverlay: '6d',
    sharePayload: { kind: 'idu' }
  });
  assert.deepEqual(snap, {
    mode: 'collectionDetail',
    expandedBoxId: 'cfg',
    currentCardItem: item,
    activeCollectionId: 'COL-9',
    adReturnOverlay: '6d',
    sharePayload: { kind: 'idu' }
  });
});

test('pushNavHistory records multi-level flows without mutating input and skips same-mode', () => {
  const s0 = [];
  const menuSnap = createNavSnapshot({ mode: 'menu', expandedBoxId: 'commercial' });
  const s1 = pushNavHistory(s0, menuSnap, 'collections');
  assert.deepEqual(s0, []);
  assert.equal(s1.length, 1);
  assert.equal(s1[0].mode, 'menu');

  const colsSnap = createNavSnapshot({ mode: 'collections' });
  const s2 = pushNavHistory(s1, colsSnap, 'collectionDetail');
  assert.equal(s1.length, 1);
  assert.deepEqual(s2.map((e) => e.mode), ['menu', 'collections']);

  // Same mode transition leaves stack unchanged
  const sSame = pushNavHistory(s2, createNavSnapshot({ mode: 'collectionDetail' }), 'collectionDetail');
  assert.deepEqual(sSame.map((e) => e.mode), ['menu', 'collections']);
});

test('pushNavHistory unwinds cycles cleanly when returning to an earlier mode', () => {
  const stack = [
    createNavSnapshot({ mode: 'menu', expandedBoxId: 'sec' }),
    createNavSnapshot({ mode: 'collections' })
  ];
  const unwoundToCols = pushNavHistory(
    stack,
    createNavSnapshot({ mode: 'collectionDetail', activeCollectionId: 'C1' }),
    'collections'
  );
  assert.deepEqual(unwoundToCols.map((e) => e.mode), ['menu']);

  const unwoundToMenu = pushNavHistory(
    [createNavSnapshot({ mode: 'menu' })],
    createNavSnapshot({ mode: 'ownerGovernance' }),
    'menu'
  );
  assert.deepEqual(unwoundToMenu, []);
});

test('pushNavHistory replaces matching top snapshot and caps maxDepth', () => {
  const initial = [createNavSnapshot({ mode: 'menu', expandedBoxId: 'a' })];
  const updated = pushNavHistory(initial, createNavSnapshot({ mode: 'menu', expandedBoxId: 'b' }), 'vault');
  assert.equal(updated.length, 1);
  assert.equal(updated[0].expandedBoxId, 'b');

  let deep = [];
  for (let i = 0; i < 6; i++) {
    deep = pushNavHistory(deep, createNavSnapshot({ mode: `m${i}` }), `m${i + 1}`, { maxDepth: 3 });
  }
  assert.deepEqual(deep.map((e) => e.mode), ['m3', 'm4', 'm5']);
});

test('popNavHistory steps back cleanly until empty without mutating input', () => {
  const stack = [createNavSnapshot({ mode: 'menu' }), createNavSnapshot({ mode: 'collections' })];
  const r1 = popNavHistory(stack);
  assert.equal(r1.entry.mode, 'collections');
  assert.deepEqual(r1.stack.map((e) => e.mode), ['menu']);
  assert.equal(stack.length, 2);

  const r2 = popNavHistory(r1.stack);
  assert.equal(r2.entry.mode, 'menu');
  assert.deepEqual(r2.stack, []);

  const r3 = popNavHistory(r2.stack);
  assert.equal(r3.entry, null);
  assert.deepEqual(r3.stack, []);
});

test('resolveTopBackAction implements Option B and Atlas return state', () => {
  // Idle mosaic -> open menu
  assert.deepEqual(resolveTopBackAction({ mapOpen: false, activeOverlay: null, historyStack: [] }), {
    action: 'open_menu'
  });

  // Main menu (empty stack) -> close straight to mosaic even if accordion is open
  assert.deepEqual(resolveTopBackAction({ mapOpen: false, activeOverlay: 'menu', historyStack: [] }), {
    action: 'close_all'
  });

  // Nested collectionDetail -> pop collections -> pop menu -> close_all
  const stack2 = [createNavSnapshot({ mode: 'menu' }), createNavSnapshot({ mode: 'collections' })];
  const step1 = resolveTopBackAction({ mapOpen: false, activeOverlay: 'collectionDetail', historyStack: stack2 });
  assert.equal(step1.action, 'pop_overlay');
  assert.equal(step1.entry.mode, 'collections');
  assert.deepEqual(step1.nextStack.map((e) => e.mode), ['menu']);

  const step2 = resolveTopBackAction({ mapOpen: false, activeOverlay: 'collections', historyStack: step1.nextStack });
  assert.equal(step2.action, 'pop_overlay');
  assert.equal(step2.entry.mode, 'menu');
  assert.deepEqual(step2.nextStack, []);

  const step3 = resolveTopBackAction({ mapOpen: false, activeOverlay: 'menu', historyStack: step2.nextStack });
  assert.deepEqual(step3, { action: 'close_all' });

  // Atlas opened from pick -> restore pick
  const pickReturn = { snapshot: createNavSnapshot({ mode: 'pick' }), history: [] };
  assert.deepEqual(
    resolveTopBackAction({ mapOpen: true, activeOverlay: null, historyStack: [], atlasReturnState: pickReturn }),
    { action: 'close_map', restoreState: pickReturn }
  );

  // Atlas opened from mosaic -> close straight to mosaic
  assert.deepEqual(
    resolveTopBackAction({ mapOpen: true, activeOverlay: null, historyStack: [], atlasReturnState: null }),
    { action: 'close_map', restoreState: null }
  );
});

test('getTopBackButtonState toggles menu and play_back states accurately', () => {
  assert.deepEqual(getTopBackButtonState({ mapOpen: false, activeOverlay: null, historyDepth: 0 }), {
    isBackMode: false,
    icon: 'menu',
    ariaLabel: 'Abrir menú',
    title: 'Menú'
  });

  assert.deepEqual(getTopBackButtonState({ mapOpen: false, activeOverlay: 'menu', historyDepth: 0 }), {
    isBackMode: true,
    icon: 'play_back',
    ariaLabel: 'Salir al mosaico',
    title: 'Atrás (volver al mosaico)'
  });

  assert.deepEqual(getTopBackButtonState({ mapOpen: false, activeOverlay: 'collectionDetail', historyDepth: 2 }), {
    isBackMode: true,
    icon: 'play_back',
    ariaLabel: 'Volver al paso anterior',
    title: 'Atrás (paso anterior)'
  });

  assert.deepEqual(getTopBackButtonState({ mapOpen: true, activeOverlay: null, historyDepth: 0 }), {
    isBackMode: true,
    icon: 'play_back',
    ariaLabel: 'Volver atrás desde el Atlas',
    title: 'Atrás (salir del Atlas)'
  });
});
