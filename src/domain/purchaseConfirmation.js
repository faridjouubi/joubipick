/**
 * Módulo puro para construir advertencias de confirmación en 2 pasos
 * antes de ejecutar compras, licencias individuales, ofertas vinculantes o cierres PP.
 */

export const LICENSE_RIGHTS_PLAIN = {
  exclusiva: 'Uso comercial exclusivo (100 %): retira la(s) foto(s) del mercado para otros compradores.',
  total: 'Uso comercial exclusivo (100 %): retira la(s) foto(s) del mercado para otros compradores.',
  compartida: 'Uso comercial compartido (9 %): permite uso comercial no exclusivo.',
  parcial: 'Uso comercial compartido (9 %): permite uso comercial no exclusivo.',
  recreativa: 'Uso recreativo/personal (0.5 %): visualización y colección personal sin uso comercial.',
  contemplativa: 'Uso recreativo/personal (0.5 %): visualización y colección personal sin uso comercial.'
};

const INDIVIDUAL_LICENSE_LABELS = {
  total: 'Licencia comercial exclusiva',
  parcial: 'Licencia comercial compartida',
  contemplativa: 'Licencia recreativa'
};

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
      title: '¿Confirmar compra de esta colección?',
      summaryLine: `${titleText} · ${ufCount} UF · $${usdText} USD`,
      rightsLine: LICENSE_RIGHTS_PLAIN[collection.licenseType] || LICENSE_RIGHTS_PLAIN.compartida,
      amountUsd: usd,
      billingNote: 'Acción irreversible. En Fase 4 se debita desde tu saldo PP (recarga USDT/USDC BEP-20 o Polygon) y acredita ganancias al autor.',
      confirmLabel: `Confirmar compra ($${usdText} USD)`,
      cancelLabel: 'Cancelar',
      tone: 'purchase'
    };
  }

  if (action === 'accept') {
    const buyer = String(buyerName || 'Comprador UFI').trim();
    return {
      kind: 'collection',
      collectionId: collection.id,
      action: 'accept',
      title: '¿Aceptar oferta y cerrar venta?',
      summaryLine: `Oferta de ${buyer} por «${titleText}» (${ufCount} UF) · $${usdText} USD`,
      rightsLine: 'Al aceptar, la colección queda vendida definitivamente y se calcula el reparto proporcional de autores.',
      amountUsd: usd,
      billingNote: 'Acción irreversible. Se notificará al comprador y a los autores relacionados.',
      confirmLabel: `Confirmar venta ($${usdText} USD)`,
      cancelLabel: 'Cancelar',
      tone: 'accept'
    };
  }

  if (action === 'offer_down' || action === 'offer_up') {
    const dirLabel = action === 'offer_down' ? '−10%' : '+10%';
    return {
      kind: 'collection',
      collectionId: collection.id,
      action,
      title: '¿Enviar oferta vinculante?',
      summaryLine: `Oferta de $${usdText} USD por «${titleText}» (${dirLabel})`,
      rightsLine: 'Si el patrocinante PP acepta esta oferta, la compra quedará cerrada a este precio.',
      amountUsd: usd,
      billingNote: 'Puedes cancelar ahora sin enviar nada.',
      confirmLabel: `Enviar oferta ($${usdText} USD)`,
      cancelLabel: 'Cancelar',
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
    title: '¿Confirmar compra de licencia?',
    summaryLine: `${item.title || item.id} · ${label} · $${priceStr} USD`,
    rightsLine: LICENSE_RIGHTS_PLAIN[licenseType] || '',
    amountUsd: usd,
    billingNote: 'Acción irreversible. En Fase 4 se debita desde tu saldo PP (recarga USDT/USDC BEP-20 o Polygon) y emite recibo.',
    confirmLabel: `Confirmar licencia ($${priceStr} USD)`,
    cancelLabel: 'Cancelar',
    tone: 'purchase'
  };
}

export function buildClearGalleryConfirmation({ photoCount = 0 } = {}) {
  const n = Math.floor(Number(photoCount) || 0);
  if (n <= 0) return null;
  const plural = n === 1 ? '' : 's';
  return {
    kind: 'clear_gallery',
    photoCount: n,
    title: '¿Borrar toda tu galería local?',
    summaryLine: `Se eliminarán definitivamente tus ${n} foto${plural} propia${plural} guardada${plural} en este dispositivo y volverás a las fotos de ejemplo.`,
    warningLine: 'Esta acción es irreversible. Tu saldo PP y tus ganancias no se pierden, pero te recomendamos exportar una copia de seguridad antes.',
    checkboxLabel: `Confirmo que deseo borrar definitivamente mis ${n} foto${plural} local${n === 1 ? '' : 'es'}.`,
    confirmLabel: `Sí, borrar galería (${n})`,
    cancelLabel: 'Cancelar'
  };
}
