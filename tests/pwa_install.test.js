import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANDROID_APK_DOWNLOAD_URL,
  detectPwaPlatform,
  resolveInstallActionState,
  resolveInstallFabLayout
} from '../src/domain/pwaInstall.js';

test('detectPwaPlatform detects iPhone, iPadOS desktop UA, Android, Desktop and installed states', () => {
  const iphone = detectPwaPlatform({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15'
  });
  assert.deepEqual(iphone, {
    isInstalled: false,
    isNative: false,
    isIos: true,
    isAndroid: false,
    isDesktop: false
  });

  const ipadDesktopUa = detectPwaPlatform({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
    maxTouchPoints: 5
  });
  assert.equal(ipadDesktopUa.isIos, true);
  assert.equal(ipadDesktopUa.isAndroid, false);
  assert.equal(ipadDesktopUa.isDesktop, false);

  const android = detectPwaPlatform({
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0'
  });
  assert.deepEqual(android, {
    isInstalled: false,
    isNative: false,
    isIos: false,
    isAndroid: true,
    isDesktop: false
  });

  const desktop = detectPwaPlatform({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0',
    maxTouchPoints: 0
  });
  assert.deepEqual(desktop, {
    isInstalled: false,
    isNative: false,
    isIos: false,
    isAndroid: false,
    isDesktop: true
  });

  const nativeCap = detectPwaPlatform({
    userAgent: 'Mozilla/5.0 (Linux; Android 14) Capacitor',
    isNativeCapacitor: true
  });
  assert.equal(nativeCap.isNative, true);
  assert.equal(nativeCap.isInstalled, true);

  const standalone = detectPwaPlatform({
    userAgent: 'Mozilla/5.0 (Linux; Android 14)',
    isStandalone: true
  });
  assert.equal(standalone.isNative, false);
  assert.equal(standalone.isInstalled, true);
});

test('resolveInstallActionState handles installed, native prompt, iOS guide and browser fallback guides', () => {
  const installed = resolveInstallActionState({ isInstalled: true });
  assert.equal(installed.visible, false);
  assert.equal(installed.mode, 'installed');
  assert.equal(installed.androidApkUrl, null);

  const native = resolveInstallActionState({ isNative: true, isAndroid: true, hasDeferredPrompt: true });
  assert.equal(native.visible, false);
  assert.equal(native.mode, 'installed');
  assert.equal(native.androidApkUrl, null);

  const promptReady = resolveInstallActionState({ hasDeferredPrompt: true, isAndroid: true });
  assert.equal(promptReady.visible, true);
  assert.equal(promptReady.mode, 'native_prompt');
  assert.equal(promptReady.badge, '1 toque');
  assert.equal(promptReady.instructions, null);
  assert.equal(promptReady.androidApkUrl, ANDROID_APK_DOWNLOAD_URL);

  const ios = resolveInstallActionState({ isIos: true, hasDeferredPrompt: false });
  assert.equal(ios.visible, true);
  assert.equal(ios.mode, 'ios_guide');
  assert.equal(ios.badge, '2 pasos');
  assert.ok(Array.isArray(ios.instructions) && ios.instructions.length === 3);
  assert.equal(ios.androidApkUrl, null);

  const androidFallback = resolveInstallActionState({ isAndroid: true, hasDeferredPrompt: false });
  assert.equal(androidFallback.visible, true);
  assert.equal(androidFallback.mode, 'browser_menu_guide');
  assert.equal(androidFallback.androidApkUrl, ANDROID_APK_DOWNLOAD_URL);
  assert.ok(Array.isArray(androidFallback.instructions) && androidFallback.instructions.length === 3);

  const desktopFallback = resolveInstallActionState({ isAndroid: false, isIos: false, hasDeferredPrompt: false });
  assert.equal(desktopFallback.visible, true);
  assert.equal(desktopFallback.mode, 'browser_menu_guide');
  assert.match(desktopFallback.subtitle, /Instalar JoubiPick/i);
  assert.ok(Array.isArray(desktopFallback.instructions) && desktopFallback.instructions.length === 3);
  assert.equal(desktopFallback.androidTip, null);
  assert.equal(desktopFallback.androidApkUrl, null);
  assert.match(androidFallback.androidTip || '', /App de inicio/i);
});

test('resolveInstallFabLayout positions breathing install FAB and hides when installed or blocked', () => {
  const promptState = resolveInstallActionState({ hasDeferredPrompt: true, isAndroid: true });
  const installedState = resolveInstallActionState({ isInstalled: true });

  assert.deepEqual(
    resolveInstallFabLayout({ installState: installedState, hideTopFabs: false, modalOpen: false, notifFabVisible: false }),
    { visible: false, useTopSlot: true, title: 'Acceso directo activo' }
  );
  assert.equal(
    resolveInstallFabLayout({ installState: promptState, hideTopFabs: true, modalOpen: false, notifFabVisible: false }).visible,
    false
  );
  assert.equal(
    resolveInstallFabLayout({ installState: promptState, hideTopFabs: false, modalOpen: true, notifFabVisible: false }).visible,
    false
  );
  assert.deepEqual(
    resolveInstallFabLayout({ installState: promptState, hideTopFabs: false, modalOpen: false, notifFabVisible: true }),
    { visible: true, useTopSlot: false, title: 'Instalar acceso directo en pantalla (1 toque)' }
  );
  assert.deepEqual(
    resolveInstallFabLayout({ installState: promptState, hideTopFabs: false, modalOpen: false, notifFabVisible: false }),
    { visible: true, useTopSlot: true, title: 'Instalar acceso directo en pantalla (1 toque)' }
  );
});
