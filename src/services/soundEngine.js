/**
 * Motor de micro-sonidos táctiles Web Audio API — JoubiPick ($0, 0 KB de archivos).
 * - Síntesis ligera en memoria (30–110 ms): no descarga audio ni interrumpe música externa.
 * - Controlado desde Configuración (`ES/EN/PT`) y silenciado automáticamente si la pestaña está oculta.
 */

export const SOUND_PREF_STORAGE_KEY = 'joubipick_sound_fx_v1';
export const SOUND_TYPES = Object.freeze(['focus', 'pick', 'shutter', 'success', 'warn']);

const SOUND_PRESETS = Object.freeze({
  focus: Object.freeze([
    Object.freeze({ wave: 'sine', freqStart: 640, freqEnd: 520, delaySec: 0, durationSec: 0.042, gain: 0.045 })
  ]),
  pick: Object.freeze([
    Object.freeze({ wave: 'triangle', freqStart: 740, freqEnd: 988, delaySec: 0, durationSec: 0.068, gain: 0.055 })
  ]),
  shutter: Object.freeze([
    Object.freeze({ wave: 'triangle', freqStart: 340, freqEnd: 160, delaySec: 0, durationSec: 0.028, gain: 0.055 }),
    Object.freeze({ wave: 'sine', freqStart: 920, freqEnd: 440, delaySec: 0.026, durationSec: 0.032, gain: 0.05 })
  ]),
  success: Object.freeze([
    Object.freeze({ wave: 'sine', freqStart: 587.33, freqEnd: 587.33, delaySec: 0, durationSec: 0.075, gain: 0.05 }),
    Object.freeze({ wave: 'sine', freqStart: 880, freqEnd: 880, delaySec: 0.065, durationSec: 0.11, gain: 0.055 })
  ]),
  warn: Object.freeze([
    Object.freeze({ wave: 'triangle', freqStart: 290, freqEnd: 210, delaySec: 0, durationSec: 0.095, gain: 0.055 })
  ])
});

let sharedAudioCtx = null;
const lastPlayedByType = new Map();

function resolveStorage(storage) {
  if (storage && typeof storage.getItem === 'function') return storage;
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {}
  return null;
}

function getSharedAudioContext() {
  if (sharedAudioCtx) return sharedAudioCtx;
  try {
    const AudioCtx = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) || null;
    if (!AudioCtx) return null;
    sharedAudioCtx = new AudioCtx();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function isSoundEnabled(storage = null) {
  try {
    const store = resolveStorage(storage);
    if (!store) return true;
    const raw = store.getItem(SOUND_PREF_STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled, storage = null) {
  const next = Boolean(enabled);
  try {
    const store = resolveStorage(storage);
    if (store && typeof store.setItem === 'function') {
      store.setItem(SOUND_PREF_STORAGE_KEY, next ? '1' : '0');
    }
  } catch {}
  return next;
}

export function getSoundPresetSpec(type) {
  const key = String(type || '').trim();
  return Object.prototype.hasOwnProperty.call(SOUND_PRESETS, key) ? SOUND_PRESETS[key] : null;
}

export function resetSoundThrottleForTests() {
  lastPlayedByType.clear();
}

export function playUiSound(
  type,
  {
    force = false,
    audioContext = null,
    storage = null,
    nowMs = Date.now(),
    throttleMs = 45
  } = {}
) {
  const spec = getSoundPresetSpec(type);
  if (!spec) return { played: false, reason: 'unknown_type' };

  if (!force && !isSoundEnabled(storage)) {
    return { played: false, reason: 'muted' };
  }
  if (!force && typeof document !== 'undefined' && document.hidden) {
    return { played: false, reason: 'hidden' };
  }
  if (!force && throttleMs > 0) {
    const prev = lastPlayedByType.get(type);
    if (Number.isFinite(prev) && nowMs - prev < throttleMs) {
      return { played: false, reason: 'throttled' };
    }
  }

  const ctx = audioContext || getSharedAudioContext();
  if (!ctx || typeof ctx.createOscillator !== 'function' || typeof ctx.createGain !== 'function') {
    return { played: false, reason: 'unsupported' };
  }

  try {
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      ctx.resume()?.catch?.(() => {});
    }
    const baseTime = Number(ctx.currentTime) || 0;
    for (const note of spec) {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      const t0 = baseTime + note.delaySec;
      const t1 = t0 + note.durationSec;

      osc.type = note.wave;
      osc.frequency?.setValueAtTime?.(note.freqStart, t0);
      if (note.freqEnd !== note.freqStart) {
        osc.frequency?.exponentialRampToValueAtTime?.(Math.max(20, note.freqEnd), t1);
      }

      gainNode.gain?.setValueAtTime?.(0.0001, t0);
      gainNode.gain?.exponentialRampToValueAtTime?.(Math.max(0.0002, note.gain), t0 + Math.min(0.012, note.durationSec * 0.35));
      gainNode.gain?.exponentialRampToValueAtTime?.(0.0001, t1);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.01);
    }
    lastPlayedByType.set(type, nowMs);
    return { played: true, type, notes: spec.length };
  } catch {
    return { played: false, reason: 'error' };
  }
}
