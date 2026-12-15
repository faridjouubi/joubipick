import test from 'node:test';
import assert from 'node:assert/strict';
import { ECONOMY_SLIDES, INTRO_SLIDES, PONDER_SLIDES } from '../src/ui/introPresentation.js';
import {
  GOVERNANCE_ROLES,
  canAccessAdminPedagogyHub,
  evaluateFeatureAccess
} from '../src/domain/profileAccess.js';

test('ECONOMY_SLIDES contiene 7 diapositivas válidas con estética sólida y temas clave', () => {
  assert.equal(ECONOMY_SLIDES.length, 7);
  assert.equal(INTRO_SLIDES.length, 6);

  ECONOMY_SLIDES.forEach((s, i) => {
    assert.ok(s.id && s.title && s.lead && s.badge);
    assert.equal(s.step, `0${i + 1} / 07`);
    assert.match(s.accent, /^#[0-9A-Fa-f]{6}$/);
    assert.equal(s.highlights.length, 3);
  });

  const fullText = ECONOMY_SLIDES.map((s) => `${s.title} ${s.lead} ${s.highlights.map((h) => h.text).join(' ')}`).join(' ').toLowerCase();
  assert.match(fullText, /pond/);
  assert.match(fullText, /opond/);
  assert.match(fullText, /hd\+/);
  assert.match(fullText, /0\.50/);
  assert.match(fullText, /singularidad|escasa/);
  assert.match(fullText, /1 jpk = 1 usdt/);
  assert.match(fullText, /ecualizador/);
});

test('Centro de Presentaciones y Ecualizador está restringido a ADMIN y AUDITOR', () => {
  assert.equal(canAccessAdminPedagogyHub(GOVERNANCE_ROLES.USER), false);
  assert.equal(canAccessAdminPedagogyHub(GOVERNANCE_ROLES.ADMIN), true);
  assert.equal(canAccessAdminPedagogyHub(GOVERNANCE_ROLES.AUDITOR), true);

  const userPP = evaluateFeatureAccess('PP', 'adminPresentationsHub', { governanceRole: GOVERNANCE_ROLES.USER });
  assert.equal(userPP.allowed, false);
  assert.equal(userPP.visible, false);

  const admin = evaluateFeatureAccess('PP', 'adminPresentationsHub', { governanceRole: GOVERNANCE_ROLES.ADMIN });
  assert.equal(admin.allowed, true);
  assert.equal(admin.visible, true);

  const auditor = evaluateFeatureAccess('PI', 'adminPresentationsHub', { governanceRole: GOVERNANCE_ROLES.AUDITOR });
  assert.equal(auditor.allowed, true);
  assert.equal(auditor.visible, true);
});

test('PONDER_SLIDES contiene 7 diapositivas válidas sobre 5 POND + OPOND y control del mosaico', () => {
  assert.equal(PONDER_SLIDES.length, 7);
  PONDER_SLIDES.forEach((s, i) => {
    assert.ok(s.id && s.title && s.lead && s.badge);
    assert.equal(s.step, `0${i + 1} / 07`);
    assert.match(s.accent, /^#[0-9A-Fa-f]{6}$/);
    assert.equal(s.highlights.length, 3);
  });
  const text = PONDER_SLIDES.map((s) => `${s.title} ${s.lead} ${s.highlights.map((h) => h.text).join(' ')}`).join(' ').toLowerCase();
  assert.match(text, /5 pond/);
  assert.match(text, /opond/);
  assert.match(text, /geoexact: null/);
  assert.match(text, /hd\+/);
  assert.match(text, /mosaico/);
});
