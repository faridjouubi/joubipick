/**
 * Lógica pura de detección de plataforma y estado del acceso directo PWA (instalar en pantalla).
 * Sin dependencias DOM para garantizar pruebas unitarias determinísticas.
 */

import { t } from '../i18n/index.js';

export function detectPwaPlatform({
  userAgent = '',
  maxTouchPoints = 0,
  isNativeCapacitor = false,
  isStandalone = false
} = {}) {
  const ua = String(userAgent || '');
  const isNative = Boolean(isNativeCapacitor);
  const isInstalled = Boolean(isNative || isStandalone);
  const isIos = /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && Number(maxTouchPoints) > 1);
  const isAndroid = !isIos && /android/i.test(ua);
  const isDesktop = !isIos && !isAndroid;

  return { isInstalled, isNative, isIos, isAndroid, isDesktop };
}

export const ANDROID_APK_DOWNLOAD_URL = 'https://github.com/faridjouubi/joubipick/releases/download/android-latest/JoubiPick.apk';

export function resolveInstallActionState({
  isInstalled = false,
  isNative = false,
  hasDeferredPrompt = false,
  isIos = false,
  isAndroid = false
} = {}) {
  const androidApkUrl = (!isInstalled && !isNative && isAndroid) ? ANDROID_APK_DOWNLOAD_URL : null;

  if (isInstalled || isNative) {
    return {
      visible: false,
      isInstalled: true,
      mode: 'installed',
      label: t('pwa.installedLabel'),
      subtitle: t('pwa.installedSub'),
      badge: t('pwa.installedBadge'),
      instructions: null,
      androidApkUrl: null
    };
  }

  if (hasDeferredPrompt) {
    return {
      visible: true,
      isInstalled: false,
      mode: 'native_prompt',
      label: t('pwa.createLabel'),
      subtitle: t('pwa.nativeSub'),
      badge: t('pwa.nativeBadge'),
      instructions: null,
      androidApkUrl
    };
  }

  if (isIos) {
    return {
      visible: true,
      isInstalled: false,
      mode: 'ios_guide',
      label: t('pwa.iosLabel'),
      subtitle: t('pwa.iosSub'),
      badge: t('pwa.iosBadge'),
      instructions: [
        t('pwa.iosStep1'),
        t('pwa.iosStep2'),
        t('pwa.iosStep3')
      ],
      androidApkUrl: null
    };
  }

  const instructions = isAndroid
    ? [
        t('pwa.androidStep1'),
        t('pwa.androidStep2'),
        t('pwa.androidStep3')
      ]
    : [
        t('pwa.desktopStep1'),
        t('pwa.desktopStep2'),
        t('pwa.desktopStep3')
      ];

  return {
    visible: true,
    isInstalled: false,
    mode: 'browser_menu_guide',
    label: t('pwa.createLabel'),
    subtitle: isAndroid ? t('pwa.androidSub') : t('pwa.desktopSub'),
    badge: isAndroid ? t('pwa.androidBadge') : t('pwa.desktopBadge'),
    instructions,
    androidTip: isAndroid ? t('pwa.androidTip') : null,
    androidApkUrl
  };
}

export function resolveInstallFabLayout({
  installState = null,
  hideTopFabs = false,
  modalOpen = false,
  notifFabVisible = false
} = {}) {
  const visible = Boolean(
    installState?.visible &&
    !installState?.isInstalled &&
    !hideTopFabs &&
    !modalOpen
  );
  const useTopSlot = !notifFabVisible;
  const title = installState?.mode === 'native_prompt'
    ? t('pwa.fabNativeTitle')
    : (installState?.label || t('pwa.createLabel'));
  return { visible, useTopSlot, title };
}
