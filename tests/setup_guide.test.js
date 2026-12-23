import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isVisualGuideEnabled,
  setVisualGuideEnabled,
  computeActiveGuideCue
} from '../src/domain/setupGuide.js';

function withMockStorage(fn) {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  try {
    return fn();
  } finally {
    delete globalThis.localStorage;
  }
}

test('Guía visual: desactivación global y activación por defecto (Opción A)', () => {
  withMockStorage(() => {
    assert.equal(isVisualGuideEnabled(), true);
    setVisualGuideEnabled(false);
    assert.equal(isVisualGuideEnabled(), false);
    assert.equal(computeActiveGuideCue({ enabled: false, overlay: 'auth', consentAccepted: false }), null);

    setVisualGuideEnabled(true);
    assert.equal(isVisualGuideEnabled(), true);
  });
});

test('Secuencia Autorizaciones iniciales: marco rojo en legal -> verde en aprobar -> null', () => {
  const step1 = computeActiveGuideCue({ enabled: true, overlay: 'auth', consentAccepted: false, legalChecked: false });
  assert.deepEqual(step1, { targetSelector: '#chk-auth-legal', tone: 'next', label: 'Paso 1/2', flow: 'auth' });

  const step2 = computeActiveGuideCue({ enabled: true, overlay: 'auth', consentAccepted: false, legalChecked: true });
  assert.deepEqual(step2, { targetSelector: '#btn-auth-approve', tone: 'final', label: 'Finalizar', flow: 'auth' });

  const done = computeActiveGuideCue({ enabled: true, overlay: 'auth', consentAccepted: true, userUploadCount: 3 });
  assert.equal(done, null);
});

test('Secuencia Respaldo /JoubiPick/ PC y Móvil Web: salta al paso pendiente exacto y termina en verde', () => {
  // PC con fotos subidas y panel cerrado -> abre respaldo en rojo
  const openPanel = computeActiveGuideCue({
    enabled: true,
    overlay: 'vault',
    vaultBackupOpen: false,
    userUploadCount: 3
  });
  assert.equal(openPanel.targetSelector, '#vault-toggle-backup-panel');
  assert.equal(openPanel.tone, 'next');

  // PC con panel abierto, FSA sin vincular -> vincular carpeta en rojo
  const linkDir = computeActiveGuideCue({
    enabled: true,
    overlay: 'vault',
    vaultBackupOpen: true,
    writableDirSupported: true,
    userUploadCount: 3,
    localContinuityStatus: { mode: 'fsa-folder', ready: false }
  });
  assert.equal(linkDir.targetSelector, '#vault-local-link-btn');
  assert.equal(linkDir.tone, 'next');

  // PC vinculada sin sincronizar -> Sincronizar ahora en verde
  const syncNow = computeActiveGuideCue({
    enabled: true,
    overlay: 'vault',
    vaultBackupOpen: true,
    writableDirSupported: true,
    userUploadCount: 3,
    localContinuityStatus: { mode: 'fsa-folder', ready: true, lastSyncAt: null, lastIndexCount: 0 }
  });
  assert.equal(syncNow.targetSelector, '#vault-local-sync-btn');
  assert.equal(syncNow.tone, 'final');

  // PC vinculada y sincronizada -> null
  const pcDone = computeActiveGuideCue({
    enabled: true,
    overlay: 'vault',
    vaultBackupOpen: true,
    writableDirSupported: true,
    userUploadCount: 3,
    localContinuityStatus: { mode: 'fsa-folder', ready: true, needsPermission: false, lastSyncAt: '2026-12-16T22:00:00Z', lastIndexCount: 3 }
  });
  assert.equal(pcDone, null);

  // Móvil web / Brave con 0 UF -> Restaurar indice_ad_idu.json en verde
  const mobileRestore = computeActiveGuideCue({
    enabled: true,
    overlay: 'vault',
    vaultBackupOpen: true,
    writableDirSupported: false,
    isNativeApp: false,
    userUploadCount: 0,
    localContinuityStatus: { mode: 'mobile-file', lastRestoreAt: null }
  });
  assert.equal(mobileRestore.targetSelector, '#vault-local-mobile-restore-btn');
  assert.equal(mobileRestore.tone, 'final');
});

test('Secuencias Visión IA, Perfil PE/PP, Nodo UFI y Colecciones CP/CC', () => {
  // Visión IA: pestaña Motor IA -> campo clave -> botón guardar verde -> cola pendientes verde -> null
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'aiHub', aiHubTab: 'ad', isAiReady: false }).targetSelector, '[data-aihub-tab="engine"]');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'aiHub', aiHubTab: 'engine', isAiReady: false, aiKeyInput: '' }).targetSelector, '#aihub-key-input');
  const aiSave = computeActiveGuideCue({ enabled: true, overlay: 'aiHub', aiHubTab: 'engine', isAiReady: false, aiKeyInput: 'AIzaSyTestKey1234567890' });
  assert.equal(aiSave.targetSelector, '#aihub-key-save');
  assert.equal(aiSave.tone, 'final');
  const aiQueueBtn = computeActiveGuideCue({ enabled: true, overlay: 'aiHub', aiHubTab: 'engine', isAiReady: true, pendingAiCount: 2, aiRunning: false });
  assert.equal(aiQueueBtn.targetSelector, '#aihub-queue-action-btn');
  assert.equal(aiQueueBtn.tone, 'final');

  // Perfil
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'profileUpgrade', upDisplayName: '', upContact: '' }).targetSelector, '#up-display-name');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'profileUpgrade', upDisplayName: 'Farid', upContact: '' }).targetSelector, '#up-contact');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'profileUpgrade', upDisplayName: 'Farid', upContact: 'f@x.com', upTermsChecked: true }).tone, 'final');

  // Nodo UFI
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'commercial', hasUfiSection: true, ufiConnected: false, ufiNodeUrlInput: '' }).targetSelector, '#ufi-node-url-inp');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'commercial', hasUfiSection: true, ufiConnected: false, ufiNodeUrlInput: 'https://ufi.example.dev' }).tone, 'final');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'commercial', hasUfiSection: true, ufiConnected: true }), null);

  // Colección
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'collectionCreate', ccTitleInput: 'A' }).targetSelector, '#cc-title-input');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'collectionCreate', ccTitleInput: 'Flota Sur' }).tone, 'final');
});

test('Cobertura ampliada: auth IA, cámara, entrada, fechas, eventos, oferta CP/CC, gobernanza, certificado, mapa y builder', () => {
  // Auth con IA marcada sin clave -> guía al paso 1 (crear clave) -> paso 2 (input) -> válido (aprobar)
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'auth', consentAccepted: false, legalChecked: true, authAiChecked: true, authAiKeyValid: false, authAiKeyInput: '' }).targetSelector, '#btn-auth-create-key');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'auth', consentAccepted: false, legalChecked: true, authAiChecked: true, authAiKeyValid: false, authAiKeyInput: 'bad' }).targetSelector, '#inp-auth-ai-key');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'auth', consentAccepted: false, legalChecked: true, authAiChecked: true, authAiKeyValid: true }).targetSelector, '#btn-auth-approve');

  // Vault cámara con cambios sin guardar
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'vault', vaultCameraOpen: true, vaultCameraDirty: true }).targetSelector, '#btn-save-camcfg');

  // Entrada texto y voz
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'entrada', expandedBoxId: 'texto', entryTextInput: '' }).targetSelector, '#entry-search-input');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'entrada', expandedBoxId: 'texto', entryTextInput: 'playa' }).targetSelector, '#btn-entry-search');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'entrada', expandedBoxId: 'audio', voiceTermCount: 0 }).targetSelector, '#btn-voice-mic');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'entrada', expandedBoxId: 'audio', voiceTermCount: 2 }).targetSelector, '#btn-voice-apply');

  // Rango de fechas
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'dateRange', drFrom: '', drTo: '' }).targetSelector, '#dr-from-input');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'dateRange', drFrom: '2026-12-01', drTo: '' }).targetSelector, '#dr-apply-btn');

  // Eventos / Valla
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'eventsConfig', evcfgTitleInput: 'Hi' }).targetSelector, '#evcfg-title');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'eventsConfig', evcfgTitleInput: 'Concurso Norte' }).targetSelector, '#evcfg-save-btn');

  // Mesa de oferta CP/CC
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'collectionDetail', colHasPendingOffer: true, colIsSponsorPp: true }).targetSelector, '#col-pp-accept');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'collectionDetail', colHasPendingOffer: true, colIsSponsorPp: false }), null);

  // Gobernanza de propietario
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'ownerGovernance', ogSessionActive: false, ogHasKeyFile: false }).targetSelector, '#og-key-file');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'ownerGovernance', ogSessionActive: false, ogHasKeyFile: true }).targetSelector, '#og-unlock');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'ownerGovernance', ogSessionActive: true, ogIsOwner: true }).targetSelector, '#og-sign-apply');

  // Certificado verificación JSON
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'certificate', certVerifyOpen: true, certVerifyInput: '' }).targetSelector, '#cert-verify-input');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'certificate', certVerifyOpen: true, certVerifyInput: '{"ok":1}' }).targetSelector, '#cert-verify-btn');

  // Mapa búsqueda y creación de evento
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'mapSearch', mapHasLocation: false }).targetSelector, '#jp-map-search');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'mapSearch', mapHasLocation: true }).targetSelector, '#jp-map-apply');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'mapCreateEvent', mapEvtTitleInput: '' }).targetSelector, '#evt-title-in');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: 'mapCreateEvent', mapEvtTitleInput: 'Maratón' }).targetSelector, '#evt-submit');

  // Constructor CP/CC con < 2 fotos vs >= 2 fotos
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: null, collectionBuilderActive: true, collectionSelectedCount: 1 }).targetSelector, '#collection-builder-bar');
  assert.equal(computeActiveGuideCue({ enabled: true, overlay: null, collectionBuilderActive: true, collectionSelectedCount: 2 }).targetSelector, '#cb-publish-btn');
});
