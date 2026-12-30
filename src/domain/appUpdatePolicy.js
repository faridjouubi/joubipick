/**
 * Política de aviso y actualización en 1 clic — JoubiPick ($0 costo, sin polling).
 *
 * - Lee un archivo estático minúsculo (`version.json`, ~180 bytes) servido por
 *   Cloudflare Pages (0 invocaciones al Worker, 0 lecturas KV).
 * - Nunca fuerza recargas automáticas ni interrumpe subidas de fotos en curso.
 */

export const CURRENT_PWA_VERSION = 'v74';
export const CURRENT_APK_VERSION_CODE = 39;
export const CURRENT_APK_VERSION_NAME = '1.38';
export const UPDATE_MANIFEST_PUBLIC_URL = 'https://joubipick.pages.dev/version.json';
export const UPDATE_MANIFEST_FALLBACK_URL = 'https://faridjouubi.github.io/joubipick/version.json';
export const APK_PUBLIC_DOWNLOAD_URL = 'https://joubipick.pages.dev/apk';
export const APK_FALLBACK_DOWNLOAD_URL = 'https://github.com/faridjouubi/joubipick/releases/download/android-latest/JoubiPick.apk';
export const UPDATE_CHECK_COOLDOWN_MS = 10 * 60 * 1000;
export const UPDATE_HOME_COOLDOWN_MS = 2 * 60 * 1000;
export const UPDATE_DISMISSED_KEY = 'joubipick_update_dismissed_v1';

export function parsePwaVersionNumber(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.floor(raw);
  }
  const clean = String(raw || '').trim();
  const match = /(?:joubipick-)?v?(\d+)$/i.exec(clean);
  if (!match) return 0;
  const n = Number(match[1]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/**
 * Elige el manifiesto remoto más reciente entre varias fuentes (p. ej. Cloudflare Pages y GitHub Pages).
 */
export function selectNewestRemoteManifest(manifests = [], { isNativeAndroid = false } = {}) {
  const valid = (Array.isArray(manifests) ? manifests : []).filter((m) => m && typeof m === 'object');
  if (valid.length === 0) return null;
  let best = valid[0];
  for (let i = 1; i < valid.length; i++) {
    const cand = valid[i];
    const bestApk = Number(best.apkVersionCode || 0);
    const candApk = Number(cand.apkVersionCode || 0);
    const bestPwa = parsePwaVersionNumber(best.pwaVersion);
    const candPwa = parsePwaVersionNumber(cand.pwaVersion);
    if (isNativeAndroid) {
      if (candApk > bestApk || (candApk === bestApk && candPwa > bestPwa)) {
        best = cand;
      }
    } else {
      if (candPwa > bestPwa || (candPwa === bestPwa && candApk > bestApk)) {
        best = cand;
      }
    }
  }
  return best;
}

export function shouldCheckAppUpdate({
  trigger = 'boot',
  nowMs = Date.now(),
  lastCheckAtMs = 0,
  inFlight = false
} = {}) {
  if (inFlight) return false;
  if (trigger === 'boot' || trigger === 'manual') return true;
  const elapsed = Math.max(0, Number(nowMs) - Number(lastCheckAtMs || 0));
  if (trigger === 'home') return elapsed >= UPDATE_HOME_COOLDOWN_MS;
  return elapsed >= UPDATE_CHECK_COOLDOWN_MS;
}

export function detectUpdatePlatform({
  isNativeAndroid = false,
  isStandalonePwa = false,
  userAgent = ''
} = {}) {
  if (isNativeAndroid) return 'android_apk';
  if (isStandalonePwa) return 'pwa_standalone';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(String(userAgent || ''))) return 'mobile_browser';
  return 'desktop_browser';
}

export function evaluateRemoteUpdate(
  remoteManifest,
  {
    currentPwaVersion = CURRENT_PWA_VERSION,
    currentApkVersionCode = CURRENT_APK_VERSION_CODE,
    currentApkVersionName = CURRENT_APK_VERSION_NAME,
    isNativeAndroid = false
  } = {}
) {
  const safeRemote = remoteManifest && typeof remoteManifest === 'object' ? remoteManifest : {};
  const apkUrl = String(safeRemote.apkUrl || APK_PUBLIC_DOWNLOAD_URL).trim() || APK_PUBLIC_DOWNLOAD_URL;
  const notes = String(safeRemote.notes || '').trim().slice(0, 180);

  if (isNativeAndroid) {
    const remoteCode = Math.floor(Number(safeRemote.apkVersionCode) || 0);
    const curCode = Math.floor(Number(currentApkVersionCode) || 0);
    const latestVersion = String(safeRemote.apkVersionName || (remoteCode > 0 ? `código ${remoteCode}` : '')).trim();
    return {
      updateAvailable: remoteCode > curCode,
      channel: 'apk',
      currentVersion: String(currentApkVersionName || ''),
      latestVersion,
      versionKey: latestVersion ? `apk:${latestVersion}:${remoteCode}` : '',
      apkUrl,
      notes
    };
  }

  const remoteNum = parsePwaVersionNumber(safeRemote.pwaVersion);
  const curNum = parsePwaVersionNumber(currentPwaVersion);
  const latestVersion = remoteNum > 0 ? `v${remoteNum}` : '';
  return {
    updateAvailable: remoteNum > 0 && remoteNum > curNum,
    channel: 'pwa',
    currentVersion: curNum > 0 ? `v${curNum}` : String(currentPwaVersion || ''),
    latestVersion,
    versionKey: latestVersion ? `pwa:${latestVersion}` : '',
    apkUrl,
    notes
  };
}

export function getUpdateInstructionsForPlatform(
  platform,
  { latestVersion = '', apkUrl = APK_PUBLIC_DOWNLOAD_URL, lang = 'es' } = {}
) {
  const verSuffix = latestVersion ? ` (${latestVersion})` : '';
  const safeLang = lang === 'en' || lang === 'pt' ? lang : 'es';
  if (safeLang === 'en') {
    if (platform === 'android_apk') {
      return {
        title: `Android update${verSuffix}`,
        actionLabel: 'Download update',
        steps: [
          `Tap "Download update" to get the new version from ${apkUrl}.`,
          'Open the downloaded file and select "Update" to install over the existing app.'
        ],
        reassurance: 'Do not uninstall the previous app so your local photos and account remain intact.'
      };
    }
    if (platform === 'pwa_standalone') {
      return {
        title: `Update available${verSuffix}`,
        actionLabel: 'Update now',
        steps: [
          'Tap "Update now" to apply the new version in one click.',
          'If you still see the old version, close the installed app completely and reopen it.'
        ],
        reassurance: 'Your local photos, collections and account stay intact.'
      };
    }
    if (platform === 'mobile_browser') {
      return {
        title: `Update available${verSuffix}`,
        actionLabel: 'Update now',
        steps: [
          'Tap "Update now" to reload with the new version.',
          'If your browser keeps the cached copy, pull down to refresh twice (wait 3 seconds).'
        ],
        reassurance: 'Your local photos, collections and account stay intact.'
      };
    }
    return {
      title: `Update available${verSuffix}`,
      actionLabel: 'Update now',
      steps: [
        'Tap "Update now" to load the new version in one click.',
        'You can also press Ctrl + Shift + R on your keyboard.'
      ],
      reassurance: 'Your local photos, collections and account stay intact.'
    };
  }
  if (safeLang === 'pt') {
    if (platform === 'android_apk') {
      return {
        title: `Atualização Android${verSuffix}`,
        actionLabel: 'Baixar melhoria',
        steps: [
          `Toque em "Baixar melhoria" para baixar a nova versão em ${apkUrl}.`,
          'Abra o arquivo baixado e selecione "Atualizar" para instalar por cima.'
        ],
        reassurance: 'Não desinstale o app anterior: assim suas fotos locais e sua conta permanecem intactas.'
      };
    }
    if (platform === 'pwa_standalone') {
      return {
        title: `Melhoria disponível${verSuffix}`,
        actionLabel: 'Atualizar agora',
        steps: [
          'Toque em "Atualizar agora" para aplicar a nova versão em um clique.',
          'Se ainda vir a versão antiga, feche o app instalado por completo e abra novamente.'
        ],
        reassurance: 'Suas fotos locais, coleções e conta permanecem intactas.'
      };
    }
    if (platform === 'mobile_browser') {
      return {
        title: `Melhoria disponível${verSuffix}`,
        actionLabel: 'Atualizar agora',
        steps: [
          'Toque em "Atualizar agora" para recarregar com a nova versão.',
          'Se o navegador mantiver a versão anterior, puxe para baixo para recarregar duas vezes (aguarde 3 segundos).'
        ],
        reassurance: 'Suas fotos locais, coleções e conta permanecem intactas.'
      };
    }
    return {
      title: `Melhoria disponível${verSuffix}`,
      actionLabel: 'Atualizar agora',
      steps: [
        'Toque em "Atualizar agora" para carregar a nova versão em um clique.',
        'Você também pode pressionar Ctrl + Shift + R no teclado.'
      ],
      reassurance: 'Suas fotos locais, coleções e conta permanecem intactas.'
    };
  }
  if (platform === 'android_apk') {
    return {
      title: `Actualización Android${verSuffix}`,
      actionLabel: 'Descargar mejora',
      steps: [
        `Toca "Descargar mejora" para bajar la nueva versión desde ${apkUrl}.`,
        'Abre el archivo descargado y selecciona "Actualizar" para instalarlo encima.'
      ],
      reassurance: 'No desinstales la app anterior: así conservas intactas tus fotos locales y tu cuenta.'
    };
  }
  if (platform === 'pwa_standalone') {
    return {
      title: `Mejora disponible${verSuffix}`,
      actionLabel: 'Actualizar ahora',
      steps: [
        'Toca "Actualizar ahora" para aplicar la nueva versión en un clic.',
        'Si aún ves la versión anterior, cierra la app instalada por completo y ábrela de nuevo.'
      ],
      reassurance: 'Tus fotos locales, colecciones y cuenta permanecen intactas.'
    };
  }
  if (platform === 'mobile_browser') {
    return {
      title: `Mejora disponible${verSuffix}`,
      actionLabel: 'Actualizar ahora',
      steps: [
        'Toca "Actualizar ahora" para recargar con la nueva versión.',
        'Si tu navegador conserva la copia anterior, desliza hacia abajo para recargar dos veces (espera 3 segundos).'
      ],
      reassurance: 'Tus fotos locales, colecciones y cuenta permanecen intactas.'
    };
  }
  return {
    title: `Mejora disponible${verSuffix}`,
    actionLabel: 'Actualizar ahora',
    steps: [
      'Toca "Actualizar ahora" para cargar la nueva versión en un clic.',
      'También puedes pulsar Ctrl + Shift + R en tu teclado.'
    ],
    reassurance: 'Tus fotos locales, colecciones y cuenta permanecen intactas.'
  };
}

export function isUpdateVersionDismissed(versionKey, storage = globalThis.sessionStorage) {
  const clean = String(versionKey || '').trim();
  if (!clean) return false;
  try {
    if (!storage || typeof storage.getItem !== 'function') return false;
    return storage.getItem(UPDATE_DISMISSED_KEY) === clean;
  } catch {
    return false;
  }
}

export function dismissUpdateVersion(versionKey, storage = globalThis.sessionStorage) {
  const clean = String(versionKey || '').trim();
  if (!clean) return false;
  try {
    if (!storage || typeof storage.setItem !== 'function') return false;
    storage.setItem(UPDATE_DISMISSED_KEY, clean);
    return true;
  } catch {
    return false;
  }
}
