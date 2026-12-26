/**
 * Lógica pura de detección de plataforma y estado del acceso directo PWA (instalar en pantalla).
 * Sin dependencias DOM para garantizar pruebas unitarias determinísticas.
 */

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
      label: 'Acceso directo activo',
      subtitle: 'JoubiPick ya está abierto en modo app',
      badge: 'Instalada',
      instructions: null,
      androidApkUrl: null
    };
  }

  if (hasDeferredPrompt) {
    return {
      visible: true,
      isInstalled: false,
      mode: 'native_prompt',
      label: 'Crear acceso directo en pantalla',
      subtitle: 'Abre JoubiPick en 1 toque y sin barra del navegador',
      badge: '1 toque',
      instructions: null,
      androidApkUrl
    };
  }

  if (isIos) {
    return {
      visible: true,
      isInstalled: false,
      mode: 'ios_guide',
      label: 'Agregar acceso directo (iPhone / iPad)',
      subtitle: 'En Safari: Compartir → Agregar a pantalla de inicio',
      badge: '2 pasos',
      instructions: [
        'Toca el botón Compartir (cuadro con flecha hacia arriba) en la barra de Safari.',
        'Desliza hacia abajo y toca «Agregar a pantalla de inicio».',
        'Pulsa «Agregar» para fijar el ícono de JoubiPick en tu pantalla.'
      ],
      androidApkUrl: null
    };
  }

  const instructions = isAndroid
    ? [
        'Toca el menú del navegador (⋮ o ≡) en la esquina superior o inferior.',
        'Elige «Instalar aplicación» o «Agregar a la pantalla principal».',
        'Confirma para fijar el ícono de JoubiPick en tu pantalla.'
      ]
    : [
        'Haz clic en el ícono de instalar en la barra de direcciones o abre el menú del navegador (⋮).',
        'Selecciona «Instalar JoubiPick» o «Guardar y compartir → Crear acceso directo».',
        'Confirma para abrir JoubiPick directo en su propia ventana.'
      ];

  return {
    visible: true,
    isInstalled: false,
    mode: 'browser_menu_guide',
    label: 'Crear acceso directo en pantalla',
    subtitle: isAndroid
      ? 'Descarga la App Android o agrégala desde tu navegador'
      : 'Menú del navegador → Instalar JoubiPick',
    badge: isAndroid ? 'App APK' : 'Guía rápida',
    instructions,
    androidTip: isAndroid
      ? 'Si en Chrome no aparece la opción en ⋮, verifica Ajustes → App de inicio o prueba abrir el enlace en Brave.'
      : null,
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
    ? 'Instalar acceso directo en pantalla (1 toque)'
    : (installState?.label || 'Crear acceso directo en pantalla');
  return { visible, useTopSlot, title };
}
