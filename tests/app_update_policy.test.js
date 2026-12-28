import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  CURRENT_PWA_VERSION,
  CURRENT_APK_VERSION_CODE,
  CURRENT_APK_VERSION_NAME,
  UPDATE_MANIFEST_FALLBACK_URL,
  UPDATE_CHECK_COOLDOWN_MS,
  UPDATE_HOME_COOLDOWN_MS,
  parsePwaVersionNumber,
  shouldCheckAppUpdate,
  detectUpdatePlatform,
  evaluateRemoteUpdate,
  selectNewestRemoteManifest,
  getUpdateInstructionsForPlatform,
  isUpdateVersionDismissed,
  dismissUpdateVersion
} from '../src/domain/appUpdatePolicy.js';

function createMemStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); }
  };
}

test('parsePwaVersionNumber y shouldCheckAppUpdate respetan enfriamientos sin polling', () => {
  assert.equal(parsePwaVersionNumber('v46'), 46);
  assert.equal(parsePwaVersionNumber('joubipick-v47'), 47);
  assert.equal(parsePwaVersionNumber(48), 48);
  assert.equal(parsePwaVersionNumber('invalido'), 0);

  assert.equal(shouldCheckAppUpdate({ trigger: 'boot', inFlight: false }), true);
  assert.equal(shouldCheckAppUpdate({ trigger: 'manual', inFlight: false }), true);
  assert.equal(shouldCheckAppUpdate({ trigger: 'boot', inFlight: true }), false);

  assert.equal(shouldCheckAppUpdate({ trigger: 'visibility', nowMs: 1000, lastCheckAtMs: 0 }), false);
  assert.equal(
    shouldCheckAppUpdate({ trigger: 'visibility', nowMs: UPDATE_CHECK_COOLDOWN_MS + 10, lastCheckAtMs: 0 }),
    true
  );
  assert.equal(
    shouldCheckAppUpdate({ trigger: 'home', nowMs: UPDATE_HOME_COOLDOWN_MS - 1, lastCheckAtMs: 0 }),
    false
  );
  assert.equal(
    shouldCheckAppUpdate({ trigger: 'home', nowMs: UPDATE_HOME_COOLDOWN_MS, lastCheckAtMs: 0 }),
    true
  );
});

test('evaluateRemoteUpdate detecta mejoras PWA y Android APK por separado', () => {
  const samePwa = evaluateRemoteUpdate(
    { pwaVersion: CURRENT_PWA_VERSION, apkVersionCode: CURRENT_APK_VERSION_CODE + 1, apkVersionName: '1.11' },
    { isNativeAndroid: false }
  );
  assert.equal(samePwa.updateAvailable, false);
  assert.equal(samePwa.channel, 'pwa');

  const nextPwaVer = `v${parsePwaVersionNumber(CURRENT_PWA_VERSION) + 1}`;
  const newerPwa = evaluateRemoteUpdate(
    { pwaVersion: nextPwaVer, notes: 'Mejoras de rendimiento' },
    { isNativeAndroid: false }
  );
  assert.equal(newerPwa.updateAvailable, true);
  assert.equal(newerPwa.latestVersion, nextPwaVer);
  assert.equal(newerPwa.versionKey, `pwa:${nextPwaVer}`);

  const newerApk = evaluateRemoteUpdate(
    { pwaVersion: CURRENT_PWA_VERSION, apkVersionCode: CURRENT_APK_VERSION_CODE + 1, apkVersionName: '1.12' },
    { isNativeAndroid: true }
  );
  assert.equal(newerApk.updateAvailable, true);
  assert.equal(newerApk.channel, 'apk');
  assert.equal(newerApk.latestVersion, '1.12');
});

test('detectUpdatePlatform y getUpdateInstructionsForPlatform cubren las 4 plataformas', () => {
  assert.equal(detectUpdatePlatform({ isNativeAndroid: true }), 'android_apk');
  assert.equal(detectUpdatePlatform({ isStandalonePwa: true }), 'pwa_standalone');
  assert.equal(detectUpdatePlatform({ userAgent: 'Mozilla/5.0 (Linux; Android 14)' }), 'mobile_browser');
  assert.equal(detectUpdatePlatform({ userAgent: 'Mozilla/5.0 (Windows NT 10.0)' }), 'desktop_browser');

  const desktop = getUpdateInstructionsForPlatform('desktop_browser', { latestVersion: 'v47' });
  assert.match(desktop.steps.join(' '), /Ctrl \+ Shift \+ R/);

  const apk = getUpdateInstructionsForPlatform('android_apk', { latestVersion: '1.11' });
  assert.match(apk.reassurance, /No desinstales/i);

  const mobile = getUpdateInstructionsForPlatform('mobile_browser', { latestVersion: 'v47' });
  assert.match(mobile.steps.join(' '), /dos veces/i);

  const pwa = getUpdateInstructionsForPlatform('pwa_standalone', { latestVersion: 'v47' });
  assert.match(pwa.steps.join(' '), /cierra la app/i);
});

test('dismissUpdateVersion recuerda el descarte solo para la versión indicada', () => {
  const st = createMemStorage();
  assert.equal(isUpdateVersionDismissed('pwa:v47', st), false);
  dismissUpdateVersion('pwa:v47', st);
  assert.equal(isUpdateVersionDismissed('pwa:v47', st), true);
  assert.equal(isUpdateVersionDismissed('pwa:v48', st), false);
});

test('paridad exacta de versiones entre appUpdatePolicy, version.json, sw.js y build.gradle', () => {
  const versionJson = JSON.parse(fs.readFileSync(new URL('../public/version.json', import.meta.url), 'utf8'));
  const swJs = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  const buildGradle = fs.readFileSync(new URL('../android/app/build.gradle', import.meta.url), 'utf8');

  assert.equal(CURRENT_PWA_VERSION, versionJson.pwaVersion);
  assert.equal(CURRENT_APK_VERSION_CODE, versionJson.apkVersionCode);
  assert.equal(CURRENT_APK_VERSION_NAME, versionJson.apkVersionName);
  assert.ok(swJs.includes(`CACHE_NAME = 'joubipick-${CURRENT_PWA_VERSION}'`));
  assert.ok(buildGradle.includes(`versionCode ${CURRENT_APK_VERSION_CODE}`));
  assert.ok(buildGradle.includes(`versionName "${CURRENT_APK_VERSION_NAME}"`));

  assert.equal(evaluateRemoteUpdate(versionJson, { isNativeAndroid: false }).updateAvailable, false);
  assert.equal(evaluateRemoteUpdate(versionJson, { isNativeAndroid: true }).updateAvailable, false);
});

test('selectNewestRemoteManifest prioriza la versión más reciente entre Cloudflare Pages y GitHub Pages', () => {
  assert.equal(UPDATE_MANIFEST_FALLBACK_URL, 'https://faridjouubi.github.io/joubipick/version.json');

  const staleCf = { pwaVersion: 'v56', apkVersionCode: 21, apkVersionName: '1.20' };
  const freshGh = { pwaVersion: 'v63', apkVersionCode: 28, apkVersionName: '1.27' };

  const androidPick = selectNewestRemoteManifest([staleCf, freshGh], { isNativeAndroid: true });
  assert.equal(androidPick.apkVersionCode, 28);
  assert.equal(androidPick.pwaVersion, 'v63');

  const fallbackOnly = selectNewestRemoteManifest([null, undefined, freshGh], { isNativeAndroid: true });
  assert.equal(fallbackOnly.apkVersionCode, 28);

  const pwaPick = selectNewestRemoteManifest([staleCf, freshGh], { isNativeAndroid: false });
  assert.equal(pwaPick.pwaVersion, 'v63');

  assert.equal(selectNewestRemoteManifest([], { isNativeAndroid: true }), null);
  assert.equal(selectNewestRemoteManifest([null, undefined], { isNativeAndroid: false }), null);
});
