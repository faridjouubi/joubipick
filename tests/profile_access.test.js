import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateFeatureAccess,
  saveProfileVerification,
  getProfileVerificationState,
  canDownloadIntroSlides
} from '../src/domain/profileAccess.js';

test('Descarga de diapositivas PNG: exclusiva de Administrador y Auditor', () => {
  assert.equal(canDownloadIntroSlides('USER'), false);
  assert.equal(canDownloadIntroSlides(''), false);
  assert.equal(canDownloadIntroSlides('AUDITOR'), true);
  assert.equal(canDownloadIntroSlides('ADMIN'), true);

  assert.equal(evaluateFeatureAccess('PP', 'downloadIntroSlides', { governanceRole: 'USER' }).visible, false);
  assert.equal(evaluateFeatureAccess('PI', 'downloadIntroSlides', { governanceRole: 'AUDITOR' }).allowed, true);
  assert.equal(evaluateFeatureAccess('PI', 'downloadIntroSlides', { governanceRole: 'ADMIN' }).allowed, true);
});

test('Matriz de perfiles (Opción A Híbrida): PI cómodo para explorar/comprar pero sin herramientas operativas', () => {
  // PI puede explorar, comprar JPK y ver Análisis AD de sus propias fotos
  assert.equal(evaluateFeatureAccess('PI', 'exploreUfi').allowed, true);
  assert.equal(evaluateFeatureAccess('PI', 'buyJpkLicenses').allowed, true);
  assert.equal(evaluateFeatureAccess('PI', 'anyAdDetail', { isOwnItem: true }).allowed, true);

  // PI ve candado (visible=true, allowed=false) en funciones aspiracionales PE/PP
  const withdrawPi = evaluateFeatureAccess('PI', 'withdrawEarnings');
  assert.equal(withdrawPi.allowed, false);
  assert.equal(withdrawPi.visible, true);
  assert.equal(withdrawPi.minProfile, 'PE');

  const foreignAdPi = evaluateFeatureAccess('PI', 'anyAdDetail', { isOwnItem: false });
  assert.equal(foreignAdPi.allowed, false);
  assert.equal(foreignAdPi.visible, true);

  // PI tiene OCULTAS por completo las herramientas operativas (valla, nodo UFI, monitor de escala)
  assert.equal(evaluateFeatureAccess('PI', 'billboardAdmin').visible, false);
  assert.equal(evaluateFeatureAccess('PI', 'ufiNodeFederation').visible, false);
  assert.equal(evaluateFeatureAccess('PI', 'scaleMonitor').visible, false);
});

test('Matriz de perfiles: PE verificado opera retiros y concursos; PP desbloquea todo', () => {
  assert.equal(evaluateFeatureAccess('PE', 'withdrawEarnings').allowed, true);
  assert.equal(evaluateFeatureAccess('PE', 'manageContests').allowed, true);
  assert.equal(evaluateFeatureAccess('PE', 'exportVault').allowed, true);
  assert.equal(evaluateFeatureAccess('PE', 'anyAdDetail', { isOwnItem: false }).allowed, true);
  // PE sigue sin ver herramientas administrativas de operador (PP)
  assert.equal(evaluateFeatureAccess('PE', 'billboardAdmin').visible, false);
  assert.equal(evaluateFeatureAccess('PE', 'ufiNodeFederation').visible, false);
  assert.equal(evaluateFeatureAccess('PE', 'iduCertificates').allowed, false);

  // PP tiene acceso completo
  assert.equal(evaluateFeatureAccess('PP', 'billboardAdmin').allowed, true);
  assert.equal(evaluateFeatureAccess('PP', 'ufiNodeFederation').allowed, true);
  assert.equal(evaluateFeatureAccess('PP', 'scaleMonitor').allowed, true);
  assert.equal(evaluateFeatureAccess('PP', 'iduCertificates').allowed, true);
});

test('Verificación de perfil: valida datos y persiste nivel PE/PP', () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  };

  const bad = saveProfileVerification({ targetProfile: 'PE', displayName: 'A', contact: 'x' });
  assert.equal(bad.ok, false);

  const ok = saveProfileVerification({ targetProfile: 'PE', displayName: 'Farid', contact: 'farid@joubipick.org' });
  assert.equal(ok.ok, true);
  const state = getProfileVerificationState();
  assert.equal(state.verifiedLevel, 'PE');
  assert.equal(state.displayName, 'Farid');

  delete globalThis.localStorage;
});
