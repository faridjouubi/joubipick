/**
 * Política pura de eliminación individual de fotos propias y limpieza de UF
 * bloqueadas por seguridad o privacidad (JoubiPick v55).
 * - Sin dependencias de DOM ni localStorage.
 * - Nunca elimina archivos físicos originales HD del dispositivo; solo desincorpora
 *   la UF del catálogo/bóveda local y solicita su retiro firmado del Índice Global UFI.
 */

export function isSecurityOrPrivacyBlockedUf(item, { blockMinorsInUfi = true } = {}) {
  if (!item || typeof item !== 'object' || !item.isUserUpload) return false;
  const thumb = String(item.thumbnailUrl || item.mediaUrl || '').trim();
  const src = item.sourceMetadata || {};
  // Los placeholders ilegibles (.HEIC sin miniatura) se gestionan aparte en onPurgePlaceholderItems
  if (!thumb || /^data:image\/svg\+xml/i.test(thumb) || src.unreadableFormat === true) {
    return false;
  }
  const dims = item.dimensions || {};
  const opond = Number(dims.control ?? dims.opond ?? dims.otra ?? 0);
  if (src.isSensitiveDocument === true) return true;
  if (blockMinorsInUfi && src.containsMinor === true) return true;
  if (opond > 0.5) return true;
  if (item.available === false) return true;
  if (Number(item.omega ?? 0) <= 0) return true;
  return false;
}

export function evaluatePhotoRemovalEligibility(item, { activeCollections = [] } = {}) {
  if (!item?.id || !item.isUserUpload) {
    return {
      allowed: false,
      reason: 'not_owner',
      message: 'Solo puedes eliminar tus propias fotografías.'
    };
  }
  if (item.exclusiveSold === true || item.hasPriorNonExclusiveSale === true || item.exclusiveLocked === true) {
    return {
      allowed: false,
      reason: 'license_sold',
      message: 'Esta foto ya tiene licencias vendidas y debe conservar su registro.'
    };
  }
  const cols = Array.isArray(activeCollections) ? activeCollections : [];
  const blockingCol = cols.find(
    (c) => c && c.status === 'active' && Array.isArray(c.iduIds) && c.iduIds.includes(item.id)
  );
  if (blockingCol) {
    return {
      allowed: false,
      reason: 'in_active_collection',
      collectionId: blockingCol.id,
      collectionTitle: blockingCol.title || blockingCol.id,
      message: `Esta foto pertenece a la colección activa "${blockingCol.title || blockingCol.id}". Retírala o cierra la colección primero.`
    };
  }
  return {
    allowed: true,
    reason: 'ok',
    wasPublishedToUfi: Boolean(item.sourceMetadata?.publishedToUfiAt || item.isGlobalUfi)
  };
}

export function collectRemovableBlockedItems(items = [], { activeCollections = [], blockMinorsInUfi = true } = {}) {
  const list = Array.isArray(items) ? items : [];
  const removable = [];
  let totalBlocked = 0;
  let skippedProtectedCount = 0;

  for (const it of list) {
    if (!isSecurityOrPrivacyBlockedUf(it, { blockMinorsInUfi })) continue;
    totalBlocked++;
    const elig = evaluatePhotoRemovalEligibility(it, { activeCollections });
    if (elig.allowed) removable.push(it);
    else skippedProtectedCount++;
  }

  return { totalBlocked, removable, skippedProtectedCount };
}

export function buildRemoveSinglePhotoConfirmation({ item, wasPublishedToUfi = false } = {}) {
  if (!item?.id) return null;
  const label = String(item.title || item.id).trim();
  return {
    kind: 'delete_photo',
    itemId: item.id,
    title: '¿Eliminar esta foto de JoubiPick?',
    summaryLine: `${label} (${item.id})`,
    rightsLine: 'Tu fotografía original HD permanece intacta en tu dispositivo.',
    billingNote: wasPublishedToUfi
      ? 'También se retirará su ficha del Índice Global UFI para que deje de mostrarse en otros dispositivos.'
      : 'Se desincorporará de tu mosaico y galería local.',
    confirmLabel: 'Eliminar de JoubiPick',
    cancelLabel: 'Cancelar',
    tone: 'danger'
  };
}

export function buildCleanBlockedPhotosConfirmation({ count = 0, skippedProtectedCount = 0 } = {}) {
  const n = Math.floor(Number(count) || 0);
  if (n <= 0) return null;
  const plural = n === 1 ? '' : 's';
  return {
    kind: 'clean_blocked',
    count: n,
    skippedProtectedCount: Math.max(0, Math.floor(Number(skippedProtectedCount) || 0)),
    title: '¿Limpiar fotos bloqueadas del mosaico?',
    summaryLine: `${n} foto${plural} bloqueada${plural} por seguridad o privacidad`,
    rightsLine: 'Se desincorporan de JoubiPick (documentos sensibles, menores u OPOND > 0.50). Tus originales HD en el dispositivo no se borran.',
    billingNote: skippedProtectedCount > 0
      ? `${skippedProtectedCount} foto(s) con licencia o colección activa se conservarán.`
      : 'Si alguna llegó al Índice Global UFI, también se solicitará su retiro firmado.',
    confirmLabel: `Limpiar bloqueadas (${n})`,
    cancelLabel: 'Cancelar',
    tone: 'danger'
  };
}
