import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCollectionActionConfirmation,
  buildIndividualLicenseConfirmation,
  buildClearGalleryConfirmation
} from '../src/domain/purchaseConfirmation.js';

test('buildCollectionActionConfirmation genera advertencias completas para buy, accept y ofertas', () => {
  const col = {
    id: 'CP-USUARI-1234',
    title: 'Petroleo y su gente',
    licenseType: 'compartida',
    iduIds: ['U1', 'U2', 'U3', 'U4', 'U5', 'U6'],
    currentPriceUsd: 4.56
  };

  const buy = buildCollectionActionConfirmation({ action: 'buy', collection: col, amountUsd: 4.56 });
  assert.equal(buy.kind, 'collection');
  assert.equal(buy.tone, 'purchase');
  assert.equal(buy.confirmLabel, 'Confirmar compra ($4.56 USD)');
  assert.match(buy.summaryLine, /Petroleo y su gente/);
  assert.match(buy.summaryLine, /6 UF/);
  assert.match(buy.rightsLine, /9 %/);
  assert.match(buy.billingNote, /Fase 4/);
  assert.match(buy.billingNote, /USDT\/USDC/);

  const accept = buildCollectionActionConfirmation({
    action: 'accept',
    collection: col,
    amountUsd: 4.10,
    buyerName: 'JPK-2 (PE)'
  });
  assert.equal(accept.tone, 'accept');
  assert.equal(accept.confirmLabel, 'Confirmar venta ($4.10 USD)');
  assert.match(accept.summaryLine, /JPK-2 \(PE\)/);
  assert.match(accept.billingNote, /irreversible/i);

  const down = buildCollectionActionConfirmation({ action: 'offer_down', collection: col, amountUsd: 4.10 });
  assert.equal(down.tone, 'offer');
  assert.match(down.summaryLine, /−10%/);
  assert.equal(down.confirmLabel, 'Enviar oferta ($4.10 USD)');

  const up = buildCollectionActionConfirmation({ action: 'offer_up', collection: col, amountUsd: 5.02 });
  assert.match(up.summaryLine, /\+10%/);
  assert.equal(up.confirmLabel, 'Enviar oferta ($5.02 USD)');

  assert.equal(buildCollectionActionConfirmation({ action: 'unknown', collection: col }), null);
});

test('buildIndividualLicenseConfirmation formatea montos regulares y micro-licencias (< 0.05)', () => {
  const item = { id: 'IDU-1', title: 'Torre' };

  const total = buildIndividualLicenseConfirmation({ item, licenseType: 'total', priceUsd: 10.56 });
  assert.equal(total.confirmLabel, 'Confirmar licencia ($10.56 USD)');
  assert.match(total.rightsLine, /100 %/);

  const parcial = buildIndividualLicenseConfirmation({ item, licenseType: 'parcial', priceUsd: 0.95 });
  assert.equal(parcial.confirmLabel, 'Confirmar licencia ($0.95 USD)');
  assert.match(parcial.rightsLine, /9 %/);

  const contemp = buildIndividualLicenseConfirmation({ item, licenseType: 'contemplativa', priceUsd: 0.025 });
  assert.equal(contemp.confirmLabel, 'Confirmar licencia ($0.025 USD)');
  assert.match(contemp.rightsLine, /0\.5 %/);

  assert.equal(buildIndividualLicenseConfirmation({ item, licenseType: 'invalida', priceUsd: 1 }), null);
});

test('buildClearGalleryConfirmation exige reconfirmación explícita y maneja plurales/cero', () => {
  assert.equal(buildClearGalleryConfirmation({ photoCount: 0 }), null);
  assert.equal(buildClearGalleryConfirmation({ photoCount: -3 }), null);

  const one = buildClearGalleryConfirmation({ photoCount: 1 });
  assert.equal(one.kind, 'clear_gallery');
  assert.equal(one.photoCount, 1);
  assert.match(one.summaryLine, /1 foto propia guardada/);
  assert.match(one.checkboxLabel, /1 foto local\./);
  assert.equal(one.confirmLabel, 'Sí, borrar galería (1)');

  const many = buildClearGalleryConfirmation({ photoCount: 61 });
  assert.equal(many.photoCount, 61);
  assert.match(many.summaryLine, /61 fotos propias guardadas/);
  assert.match(many.checkboxLabel, /61 fotos locales\./);
  assert.match(many.warningLine, /irreversible/i);
  assert.equal(many.confirmLabel, 'Sí, borrar galería (61)');
  assert.equal(many.cancelLabel, 'Cancelar');
});
