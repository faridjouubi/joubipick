/**
 * Módulo puro para construir advertencias de confirmación en 2 pasos
 * antes de ejecutar compras, licencias individuales, ofertas vinculantes o cierres PP.
 */

import { t } from '../i18n/index.js';

export const LICENSE_RIGHTS_PLAIN = Object.freeze({
  get exclusiva() { return t('confirm.rightsExcl'); },
  get total() { return t('confirm.rightsExcl'); },
  get compartida() { return t('confirm.rightsShared'); },
  get parcial() { return t('confirm.rightsShared'); },
  get recreativa() { return t('confirm.rightsRec'); },
  get contemplativa() { return t('confirm.rightsRec'); }
});

const INDIVIDUAL_LICENSE_LABELS = Object.freeze({
  get total() { return t('confirm.licExcl'); },
  get parcial() { return t('confirm.licShared'); },
  get contemplativa() { return t('confirm.licRec'); }
});

export function buildCollectionActionConfirmation({ action, collection, amountUsd, buyerName = '' } = {}) {
  if (!collection?.id) return null;
  const usd = Math.max(0, Number(amountUsd ?? collection.currentPriceUsd ?? 0));
  const usdText = usd.toFixed(2);
  const ufCount = Array.isArray(collection.iduIds) ? collection.iduIds.length : 0;
  const titleText = String(collection.title || collection.id).trim();

  if (action === 'buy') {
    return {
      kind: 'collection',
      collectionId: collection.id,
      action: 'buy',
      title: t('confirm.colBuyTitle'),
      summaryLine: `${titleText} · ${ufCount} UF · $${usdText} USD`,
      rightsLine: LICENSE_RIGHTS_PLAIN[collection.licenseType] || LICENSE_RIGHTS_PLAIN.compartida,
      amountUsd: usd,
      billingNote: t('confirm.colBuyBilling'),
      confirmLabel: t('confirm.colBuyConfirm', { usd: usdText }),
      cancelLabel: t('confirm.cancel'),
      tone: 'purchase'
    };
  }

  if (action === 'accept') {
    const buyer = String(buyerName || t('cols.buyerFallback')).trim();
    return {
      kind: 'collection',
      collectionId: collection.id,
      action: 'accept',
      title: t('confirm.colAcceptTitle'),
      summaryLine: t('confirm.colAcceptSummary', { buyer, title: titleText, count: ufCount, usd: usdText }),
      rightsLine: t('confirm.colAcceptRights'),
      amountUsd: usd,
      billingNote: t('confirm.colAcceptBilling'),
      confirmLabel: t('confirm.colAcceptConfirm', { usd: usdText }),
      cancelLabel: t('confirm.cancel'),
      tone: 'accept'
    };
  }

  if (action === 'offer_down' || action === 'offer_up') {
    const dirLabel = action === 'offer_down' ? '−10%' : '+10%';
    return {
      kind: 'collection',
      collectionId: collection.id,
      action,
      title: t('confirm.colOfferTitle'),
      summaryLine: t('confirm.colOfferSummary', { usd: usdText, title: titleText, dir: dirLabel }),
      rightsLine: t('confirm.colOfferRights'),
      amountUsd: usd,
      billingNote: t('confirm.colOfferBilling'),
      confirmLabel: t('confirm.colOfferConfirm', { usd: usdText }),
      cancelLabel: t('confirm.cancel'),
      tone: 'offer'
    };
  }

  return null;
}

export function buildIndividualLicenseConfirmation({ item, licenseType, priceUsd } = {}) {
  if (!item?.id || !INDIVIDUAL_LICENSE_LABELS[licenseType]) return null;
  const usd = Math.max(0, Number(priceUsd) || 0);
  const priceStr = usd > 0 && usd < 0.05 ? usd.toFixed(3) : usd.toFixed(2);
  const label = INDIVIDUAL_LICENSE_LABELS[licenseType];
  return {
    kind: 'license',
    itemId: item.id,
    licenseType,
    title: t('confirm.licTitle'),
    summaryLine: `${item.title || item.id} · ${label} · $${priceStr} USD`,
    rightsLine: LICENSE_RIGHTS_PLAIN[licenseType] || '',
    amountUsd: usd,
    billingNote: t('confirm.licBilling'),
    confirmLabel: t('confirm.licConfirm', { usd: priceStr }),
    cancelLabel: t('confirm.cancel'),
    tone: 'purchase'
  };
}

export function buildClearGalleryConfirmation({ photoCount = 0 } = {}) {
  const n = Math.floor(Number(photoCount) || 0);
  if (n <= 0) return null;
  return {
    kind: 'clear_gallery',
    photoCount: n,
    title: t('confirm.clearTitle'),
    summaryLine: n === 1 ? t('confirm.clearSummaryOne') : t('confirm.clearSummaryMany', { count: n }),
    warningLine: t('confirm.clearWarning'),
    checkboxLabel: n === 1 ? t('confirm.clearCheckOne') : t('confirm.clearCheckMany', { count: n }),
    confirmLabel: t('confirm.clearConfirm', { count: n }),
    cancelLabel: t('confirm.cancel')
  };
}
