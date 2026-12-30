/**
 * Motor de Guía Visual Paso a Paso (Opción A · Automática inteligente con micro-etiquetas).
 * - Rojo sólido (#D93025): siguiente paso intermedio o de arranque.
 * - Verde sólido (#137333): último botón que completa el flujo actual.
 * - Foco único: a lo sumo 1 elemento resaltado por pantalla según estado real.
 */

import { t } from '../i18n/index.js';

export const VISUAL_GUIDE_STORAGE_KEY = 'joubipick_visual_guide_enabled_v1';

export function isVisualGuideEnabled() {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(VISUAL_GUIDE_STORAGE_KEY);
      if (raw === '0' || raw === 'false') return false;
    }
  } catch {}
  return true;
}

export function setVisualGuideEnabled(enabled) {
  const val = Boolean(enabled);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(VISUAL_GUIDE_STORAGE_KEY, val ? '1' : '0');
    }
  } catch {}
  return val;
}

/**
 * Calcula qué único botón/campo debe enmarcarse según el overlay activo y el estado real.
 * Devuelve `{ targetSelector, tone: 'next' | 'final', label, flow } | null`.
 */
export function computeActiveGuideCue(ctx = {}) {
  if (ctx.enabled === false) return null;

  const overlay = ctx.overlay || null;
  const userUploadCount = Number(ctx.userUploadCount || 0);
  const consentAccepted = Boolean(ctx.consentAccepted);

  // 1. Autorizaciones iniciales
  if (overlay === 'auth') {
    if (!consentAccepted) {
      if (ctx.legalChecked === false) {
        return { targetSelector: '#chk-auth-legal', tone: 'next', label: t('sguide.step12'), flow: 'auth' };
      }
      if (ctx.authAiChecked === true && ctx.authAiKeyValid === false) {
        const keyStr = String(ctx.authAiKeyInput || '').trim();
        if (!keyStr) {
          return { targetSelector: '#btn-auth-create-key', tone: 'next', label: t('sguide.step13'), flow: 'auth' };
        }
        return { targetSelector: '#inp-auth-ai-key', tone: 'next', label: t('sguide.step23'), flow: 'auth' };
      }
      return { targetSelector: '#btn-auth-approve', tone: 'final', label: t('sguide.finish'), flow: 'auth' };
    }
    if (userUploadCount === 0) {
      return { targetSelector: '#btn-auth-upload', tone: 'final', label: t('sguide.uploadPhoto'), flow: 'auth' };
    }
    return null;
  }

  // 2. Mi Galería JoubiPick, Cámara y Respaldo en nube / cambio de equipo
  if (overlay === 'vault') {
    if (ctx.vaultCameraOpen === true && ctx.vaultCameraDirty === true) {
      return { targetSelector: '#btn-save-camcfg', tone: 'final', label: t('sguide.save'), flow: 'camera' };
    }
    const localSt = ctx.localContinuityStatus || {};
    const localSyncAt = localSt.lastSyncAt || null;
    const driveSt = ctx.driveSyncStatus || {};
    const driveCfg = ctx.driveConfig || {};
    const driveConnected = Boolean(driveSt.connected);
    const driveSyncAt = driveSt.lastSyncAt || null;

    if (ctx.vaultBackupOpen) {
      if (ctx.vaultOAuthDriveOpen) {
        const clientId = String(ctx.driveClientIdInput ?? driveCfg.clientId ?? driveSt.clientId ?? '').trim();
        if (!driveConnected) {
          if (!ctx.vaultCloudOpen && !clientId) {
            return { targetSelector: '#vault-toggle-gdrive-cfg', tone: 'next', label: t('sguide.step13'), flow: 'gdrive' };
          }
          if (!clientId) {
            return { targetSelector: '#gdrive-client-id-input', tone: 'next', label: t('sguide.step23'), flow: 'gdrive' };
          }
          if (ctx.vaultCloudOpen && clientId !== String(driveCfg.clientId || '').trim()) {
            return { targetSelector: '#btn-save-gdrive-cfg', tone: 'next', label: t('sguide.step33'), flow: 'gdrive' };
          }
          return { targetSelector: '#vault-gdrive-connect-btn', tone: 'final', label: t('sguide.connect'), flow: 'gdrive' };
        }
        if (!driveSyncAt) {
          return { targetSelector: '#vault-gdrive-sync-btn', tone: 'final', label: t('sguide.finish'), flow: 'gdrive' };
        }
        return null;
      }

      const mode = localSt.mode || (ctx.isNativeApp ? 'capacitor-android' : (ctx.writableDirSupported ? 'fsa-folder' : 'mobile-file'));
      const lastIdxCount = Number(localSt.lastIndexCount || 0);

      if (mode === 'capacitor-android') {
        if (!localSyncAt || (userUploadCount > 0 && lastIdxCount !== userUploadCount)) {
          return { targetSelector: '#vault-local-sync-btn', tone: 'final', label: t('sguide.finish'), flow: 'continuity' };
        }
        return null;
      }

      if (mode === 'fsa-folder') {
        if (!localSt.ready) {
          return { targetSelector: '#vault-local-link-btn', tone: 'next', label: t('sguide.step12'), flow: 'continuity' };
        }
        if (userUploadCount === 0 && lastIdxCount > 0) {
          return { targetSelector: '#vault-local-restore-btn', tone: 'final', label: t('sguide.restore'), flow: 'continuity' };
        }
        if (localSt.needsPermission || !localSyncAt || (userUploadCount > 0 && lastIdxCount !== userUploadCount)) {
          return { targetSelector: '#vault-local-sync-btn', tone: 'final', label: t('sguide.finish'), flow: 'continuity' };
        }
        return null;
      }

      // Navegador móvil web / Brave (modo archivo portátil)
      if (userUploadCount === 0) {
        if (!localSt.lastRestoreAt) {
          return { targetSelector: '#vault-local-mobile-restore-btn', tone: 'final', label: t('sguide.restore'), flow: 'continuity' };
        }
        return null;
      }
      if (!localSyncAt || lastIdxCount !== userUploadCount) {
        return { targetSelector: '#vault-local-sync-btn', tone: 'final', label: t('sguide.finish'), flow: 'continuity' };
      }
      return null;
    }

    if (userUploadCount === 0) {
      return { targetSelector: '#vault-add-files-btn', tone: 'final', label: t('sguide.uploadPhoto'), flow: 'vault' };
    }
    if (!localSyncAt && !driveSyncAt && !localSt.lastRestoreAt) {
      return { targetSelector: '#vault-toggle-backup-panel', tone: 'next', label: t('sguide.step12'), flow: 'continuity' };
    }
    return null;
  }

  // 3. Centro Joubi AI (Gemini Vision gratuita)
  if (overlay === 'aiHub') {
    const isAiReady = Boolean(ctx.isAiReady);
    const pendingAiCount = Number(ctx.pendingAiCount || 0);
    if (!isAiReady) {
      if (ctx.aiHubTab !== 'engine') {
        return { targetSelector: '[data-aihub-tab="engine"]', tone: 'next', label: t('sguide.step13'), flow: 'ai' };
      }
      const keyVal = String(ctx.aiKeyInput ?? ctx.aiConfig?.apiKey ?? '').trim();
      if (!keyVal.startsWith('AIza') || keyVal.length < 20) {
        return { targetSelector: '#aihub-key-input', tone: 'next', label: t('sguide.step23'), flow: 'ai' };
      }
      return { targetSelector: '#aihub-key-save', tone: 'final', label: t('sguide.finish'), flow: 'ai' };
    }
    if (pendingAiCount > 0 && !ctx.aiRunning) {
      return { targetSelector: '#aihub-queue-action-btn', tone: 'final', label: t('sguide.analyze'), flow: 'ai' };
    }
    return null;
  }

  // 4. Verificación / Cambio de Perfil PI -> PE -> PP
  if (overlay === 'profileUpgrade') {
    if (ctx.upThresholdMet === false) {
      if (ctx.upUfMet === false) {
        return { targetSelector: '#up-upload-more-btn', tone: 'next', label: t('sguide.uploadUf'), flow: 'profile' };
      }
      if (ctx.upReferralsMet === false) {
        return { targetSelector: '#up-invite-share-btn', tone: 'next', label: t('sguide.invite'), flow: 'profile' };
      }
      return { targetSelector: '#up-upload-more-btn', tone: 'next', label: t('sguide.uploadUf'), flow: 'profile' };
    }
    const nameLen = String(ctx.upDisplayName || '').trim().length;
    const contactLen = String(ctx.upContact || '').trim().length;
    if (nameLen < 2) {
      return { targetSelector: '#up-display-name', tone: 'next', label: t('sguide.step13'), flow: 'profile' };
    }
    if (contactLen < 4) {
      return { targetSelector: '#up-contact', tone: 'next', label: t('sguide.step23'), flow: 'profile' };
    }
    if (ctx.upTermsChecked === false) {
      return { targetSelector: '#up-terms-chk', tone: 'next', label: t('sguide.step33'), flow: 'profile' };
    }
    return { targetSelector: '#up-confirm-btn', tone: 'final', label: t('sguide.finish'), flow: 'profile' };
  }

  // 5. Conexión al Nodo Global UFI (Módulo Comercial · solo PP)
  if (overlay === 'commercial') {
    if (ctx.hasUfiSection && !ctx.ufiConnected) {
      const urlVal = String(ctx.ufiNodeUrlInput || '').trim();
      if (!/^https?:\/\/.+/i.test(urlVal)) {
        return { targetSelector: '#ufi-node-url-inp', tone: 'next', label: t('sguide.step12'), flow: 'ufi' };
      }
      return { targetSelector: '#ufi-sync-now-btn', tone: 'final', label: t('sguide.finish'), flow: 'ufi' };
    }
    return null;
  }

  // 6. Creación de Colección Comercial CP / CC (PP)
  if (overlay === 'collectionCreate') {
    const titleLen = String(ctx.ccTitleInput || '').trim().length;
    if (titleLen < 3) {
      return { targetSelector: '#cc-title-input', tone: 'next', label: t('sguide.step12'), flow: 'collection' };
    }
    return { targetSelector: '#cc-publish-submit', tone: 'final', label: t('sguide.finish'), flow: 'collection' };
  }

  // 7. Entrada (búsqueda por texto o voz)
  if (overlay === 'entrada') {
    if (ctx.expandedBoxId === 'texto') {
      if (!String(ctx.entryTextInput || '').trim()) {
        return { targetSelector: '#entry-search-input', tone: 'next', label: t('sguide.type'), flow: 'search' };
      }
      return { targetSelector: '#btn-entry-search', tone: 'final', label: t('sguide.search'), flow: 'search' };
    }
    if (ctx.expandedBoxId === 'audio') {
      if (Number(ctx.voiceTermCount || 0) === 0) {
        return { targetSelector: '#btn-voice-mic', tone: 'next', label: t('sguide.speak'), flow: 'voice' };
      }
      return { targetSelector: '#btn-voice-apply', tone: 'final', label: t('sguide.search'), flow: 'voice' };
    }
    return null;
  }

  // 8. Filtro por rango de fechas
  if (overlay === 'dateRange') {
    if (!ctx.drFrom && !ctx.drTo) {
      return { targetSelector: '#dr-from-input', tone: 'next', label: t('sguide.from'), flow: 'date' };
    }
    return { targetSelector: '#dr-apply-btn', tone: 'final', label: t('sguide.apply'), flow: 'date' };
  }

  // 9. Crear concurso / evento / campaña en Valla
  if (overlay === 'eventsConfig') {
    if (String(ctx.evcfgTitleInput || '').trim().length < 3) {
      return { targetSelector: '#evcfg-title', tone: 'next', label: t('sguide.step12'), flow: 'events' };
    }
    return { targetSelector: '#evcfg-save-btn', tone: 'final', label: t('sguide.save'), flow: 'events' };
  }

  // 10. Mesa de oferta CP / CC (oferta activa para patrocinante PP)
  if (overlay === 'collectionDetail') {
    if (ctx.colHasPendingOffer === true && ctx.colIsSponsorPp === true) {
      return { targetSelector: '#col-pp-accept', tone: 'final', label: t('sguide.accept'), flow: 'collectionOffer' };
    }
    return null;
  }

  // 11. Gobernanza de propietario (llave)
  if (overlay === 'ownerGovernance') {
    if (!ctx.ogSessionActive) {
      if (!ctx.ogHasKeyFile) {
        return { targetSelector: '#og-key-file', tone: 'next', label: t('sguide.step12'), flow: 'governance' };
      }
      return { targetSelector: '#og-unlock', tone: 'final', label: t('sguide.enter'), flow: 'governance' };
    }
    if (ctx.ogIsOwner) {
      return { targetSelector: '#og-sign-apply', tone: 'final', label: t('sguide.sign'), flow: 'governance' };
    }
    return null;
  }

  // 12. Verificar certificado externo (PP)
  if (overlay === 'certificate') {
    if (ctx.certVerifyOpen === true) {
      if (!String(ctx.certVerifyInput || '').trim()) {
        return { targetSelector: '#cert-verify-input', tone: 'next', label: t('sguide.pasteJson'), flow: 'certificate' };
      }
      return { targetSelector: '#cert-verify-btn', tone: 'final', label: t('sguide.verify'), flow: 'certificate' };
    }
    return null;
  }

  // 13. Mapa de búsqueda de ubicación
  if (overlay === 'mapSearch') {
    if (!ctx.mapHasLocation) {
      return { targetSelector: '#jp-map-search', tone: 'next', label: t('sguide.searchPlace'), flow: 'mapSearch' };
    }
    return { targetSelector: '#jp-map-apply', tone: 'final', label: t('sguide.apply'), flow: 'mapSearch' };
  }

  // 14. Instalar evento / concurso desde el Atlas
  if (overlay === 'mapCreateEvent') {
    if (String(ctx.mapEvtTitleInput || '').trim().length < 3) {
      return { targetSelector: '#evt-title-in', tone: 'next', label: t('sguide.step12'), flow: 'mapEvent' };
    }
    return { targetSelector: '#evt-submit', tone: 'final', label: t('sguide.publish'), flow: 'mapEvent' };
  }

  // 15. Menú principal superior izquierdo
  if (overlay === 'menu') {
    if (!consentAccepted) {
      if (ctx.expandedBoxId !== 'principal') {
        return { targetSelector: '[data-menu-group="principal"]', tone: 'next', label: t('sguide.step12'), flow: 'auth' };
      }
      return { targetSelector: '[data-menu-act="openAuth"]', tone: 'next', label: t('sguide.step22'), flow: 'auth' };
    }
    if (userUploadCount === 0) {
      if (ctx.expandedBoxId !== 'principal') {
        return { targetSelector: '[data-menu-group="principal"]', tone: 'next', label: t('sguide.step12'), flow: 'vault' };
      }
      return { targetSelector: '[data-menu-act="openVault"]', tone: 'next', label: t('sguide.step22'), flow: 'vault' };
    }
    return null;
  }

  // 16. Lienzo / Mosaico principal
  if (!overlay) {
    if (ctx.collectionBuilderActive) {
      if (Number(ctx.collectionSelectedCount || 0) >= 2) {
        return { targetSelector: '#cb-publish-btn', tone: 'next', label: t('sguide.next'), flow: 'collection' };
      }
      return { targetSelector: '#collection-builder-bar', tone: 'next', label: t('sguide.pick2Photos'), flow: 'collection' };
    }
    if (!consentAccepted) {
      return { targetSelector: '#btn-top-back', tone: 'next', label: t('sguide.step1'), flow: 'auth' };
    }
    if (userUploadCount === 0) {
      return { targetSelector: '#camera-fab', tone: 'next', label: t('sguide.upload'), flow: 'vault' };
    }
  }

  return null;
}

/**
 * Aplica o limpia el marco rojo/verde y su micro-etiqueta dentro de un contenedor DOM.
 * Reutilizado por ModalManager (`document`) y MapExplorer (`#map-layer`).
 */
export function applyGuideCueDom(cue, root = (typeof document !== 'undefined' ? document : null), prevState = null) {
  if (!root) return { el: null, sig: null };

  const rawTarget = cue?.targetSelector ? root.querySelector(cue.targetSelector) : null;
  const isCheckbox = rawTarget?.tagName === 'INPUT' && rawTarget.type === 'checkbox';
  const visualTarget = isCheckbox ? (rawTarget.closest('label') || rawTarget) : rawTarget;
  const sig = cue ? `${cue.targetSelector}|${cue.tone}|${cue.label || ''}|${cue.flow || ''}` : null;

  if (
    prevState &&
    visualTarget &&
    visualTarget === prevState.el &&
    sig === prevState.sig &&
    (typeof document === 'undefined' || document.contains(visualTarget)) &&
    (visualTarget.tagName !== 'INPUT' || !cue?.label || Boolean(visualTarget.parentElement?.querySelector('.jp-guide-input-pill')))
  ) {
    return prevState;
  }

  root.querySelectorAll('.jp-guide-next, .jp-guide-final').forEach((el) => {
    el.classList.remove('jp-guide-next', 'jp-guide-final');
    delete el.dataset.guideLabel;
  });
  root.querySelectorAll('.jp-guide-input-pill').forEach((el) => el.remove());
  root.querySelectorAll('.jp-guide-input-host').forEach((el) => el.classList.remove('jp-guide-input-host'));
  root.querySelectorAll('.jp-guide-parent, .jp-guide-head-parent').forEach((el) => {
    el.classList.remove('jp-guide-parent', 'jp-guide-head-parent');
  });

  if (!visualTarget) {
    return { el: null, sig: null };
  }

  visualTarget.classList.add(cue.tone === 'final' ? 'jp-guide-final' : 'jp-guide-next');
  const floatBox = visualTarget.closest?.('.float-box');
  if (floatBox) {
    floatBox.classList.add('jp-guide-parent');
    if (visualTarget.classList?.contains('float-box-head')) {
      floatBox.classList.add('jp-guide-head-parent');
    }
  }

  if (visualTarget.tagName === 'INPUT') {
    if (cue.label) {
      const parentEl = visualTarget.parentElement;
      if (parentEl) {
        parentEl.classList.add('jp-guide-input-host');
        const pill = parentEl.ownerDocument.createElement('span');
        pill.className = `jp-guide-input-pill ${cue.tone === 'final' ? 'is-final' : 'is-next'}`;
        pill.setAttribute('aria-hidden', 'true');
        pill.textContent = cue.label;
        if (visualTarget.offsetParent === parentEl) {
          pill.style.top = `${Math.max(-9, visualTarget.offsetTop - 9)}px`;
          pill.style.right = `${Math.max(8, parentEl.clientWidth - (visualTarget.offsetLeft + visualTarget.offsetWidth) + 10)}px`;
        } else {
          pill.style.top = '-9px';
          pill.style.right = '10px';
        }
        parentEl.appendChild(pill);
      }
    }
  } else if (cue.label) {
    visualTarget.dataset.guideLabel = cue.label;
  }

  return { el: visualTarget, sig };
}
