import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  SOUND_PREF_STORAGE_KEY,
  SOUND_TYPES,
  isSoundEnabled,
  setSoundEnabled,
  getSoundPresetSpec,
  playUiSound,
  resetSoundThrottleForTests
} from '../src/services/soundEngine.js';

function createMemStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); }
  };
}

function createMockAudioContext() {
  const started = [];
  return {
    state: 'running',
    currentTime: 1.0,
    destination: { kind: 'dest' },
    started,
    createOscillator() {
      const osc = {
        type: 'sine',
        frequency: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() {}
        },
        connect() {},
        start(t) { started.push({ type: osc.type, start: t }); },
        stop() {}
      };
      return osc;
    },
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() {}
        },
        connect() {}
      };
    }
  };
}

test('v70 soundEngine: persistencia de preferencia, presets y playback seguro', () => {
  const store = createMemStorage();
  assert.equal(isSoundEnabled(store), true);
  assert.equal(setSoundEnabled(false, store), false);
  assert.equal(store.getItem(SOUND_PREF_STORAGE_KEY), '0');
  assert.equal(isSoundEnabled(store), false);
  assert.equal(setSoundEnabled(true, store), true);
  assert.equal(store.getItem(SOUND_PREF_STORAGE_KEY), '1');
  assert.equal(isSoundEnabled(store), true);

  for (const type of SOUND_TYPES) {
    const spec = getSoundPresetSpec(type);
    assert.ok(Array.isArray(spec) && spec.length >= 1, `Missing preset for ${type}`);
  }
  assert.equal(getSoundPresetSpec('invalid_type'), null);

  resetSoundThrottleForTests();
  const ctx = createMockAudioContext();

  const first = playUiSound('pick', { audioContext: ctx, storage: store, nowMs: 1000 });
  assert.equal(first.played, true);
  assert.equal(first.notes, 1);
  assert.equal(ctx.started.length, 1);

  const throttled = playUiSound('pick', { audioContext: ctx, storage: store, nowMs: 1020 });
  assert.deepEqual(throttled, { played: false, reason: 'throttled' });

  const afterThrottle = playUiSound('success', { audioContext: ctx, storage: store, nowMs: 1020 });
  assert.equal(afterThrottle.played, true);
  assert.equal(afterThrottle.notes, 2);

  setSoundEnabled(false, store);
  const muted = playUiSound('focus', { audioContext: ctx, storage: store, nowMs: 2000 });
  assert.deepEqual(muted, { played: false, reason: 'muted' });

  const forced = playUiSound('focus', { force: true, audioContext: ctx, storage: store, nowMs: 2005 });
  assert.equal(forced.played, true);

  const unsupported = playUiSound('warn', { force: true, audioContext: null, storage: store, nowMs: 3000 });
  assert.deepEqual(unsupported, { played: false, reason: 'unsupported' });

  const modalsSrc = fs.readFileSync(new URL('../src/ui/modals.js', import.meta.url), 'utf8');
  assert.ok(modalsSrc.includes('data-jp-sound'));
  assert.ok(modalsSrc.includes("t('sound.label')"));
});
