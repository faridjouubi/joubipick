/**
 * Servicio singleton para capturar y disparar el acceso directo / instalación PWA
 * en Android, PC (beforeinstallprompt / appinstalled) y guía manual en iOS / navegadores sin prompt.
 */
import { detectPwaPlatform, resolveInstallActionState } from '../domain/pwaInstall.js';

let deferredPrompt = null;
let installedViaEvent = false;
let isNativeApp = false;
let initialized = false;
const listeners = new Set();

function notifyListeners() {
  const snapshot = getPwaInstallState();
  for (const fn of listeners) {
    try {
      fn(snapshot);
    } catch {
      // ignore listener errors
    }
  }
}

export function initPwaInstallMonitor({ isNative = false } = {}) {
  isNativeApp = Boolean(isNative);
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  if (window.__jpDeferredInstallPrompt && !deferredPrompt) {
    deferredPrompt = window.__jpDeferredInstallPrompt;
    window.__jpDeferredInstallPrompt = null;
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    window.__jpDeferredInstallPrompt = null;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    window.__jpDeferredInstallPrompt = null;
    installedViaEvent = true;
    notifyListeners();
  });

  const mq = window.matchMedia?.('(display-mode: standalone)');
  if (mq && typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', () => notifyListeners());
  }
}

export function getPwaInstallState() {
  const win = typeof window !== 'undefined' ? window : null;
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const isStandalone = Boolean(
    installedViaEvent ||
    win?.matchMedia?.('(display-mode: standalone)')?.matches ||
    nav?.standalone === true
  );
  const platform = detectPwaPlatform({
    userAgent: nav?.userAgent || '',
    maxTouchPoints: nav?.maxTouchPoints || 0,
    isNativeCapacitor: isNativeApp,
    isStandalone
  });
  const action = resolveInstallActionState({
    isInstalled: platform.isInstalled,
    isNative: platform.isNative,
    hasDeferredPrompt: Boolean(deferredPrompt),
    isIos: platform.isIos,
    isAndroid: platform.isAndroid
  });
  return { ...platform, ...action };
}

export function subscribePwaInstallState(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function triggerPwaInstallPrompt() {
  if (!deferredPrompt) {
    return {
      ok: false,
      outcome: 'manual_guide',
      ...getPwaInstallState()
    };
  }
  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    const outcome = choice?.outcome || 'dismissed';
    if (outcome === 'accepted') {
      installedViaEvent = true;
    }
    notifyListeners();
    return {
      ok: outcome === 'accepted',
      outcome,
      mode: 'native_prompt'
    };
  } catch {
    notifyListeners();
    return {
      ok: false,
      outcome: 'error',
      ...getPwaInstallState()
    };
  }
}
