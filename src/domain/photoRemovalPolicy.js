/**
 * Política pura de eliminación individual de fotos propias y limpieza de UF
 * bloqueadas por seguridad o privacidad (JoubiPick v55).
 * - Sin dependencias de DOM ni localStorage.
 * - Nunca elimina archivos físicos originales HD del dispositivo; solo desincorpora
 *   la UF del catálogo/bóveda local y solicita su retiro firmado del Índice Global UFI.
 */

import { t } from '../i18n/index.js';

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
      message: t('removal.notOwner')
    };
  }
  if (item.exclusiveSold === true || item.hasPriorNonExclusiveSale === true || item.exclusiveLocked === true) {
    return {
      allowed: false,
      reason: 'license_sold',
      message: t('removal.licenseSold')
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
      message: t('removal.inActiveCollection', { title: blockingCol.title || blockingCol.id })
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
    title: t('removal.singleTitle'),
    summaryLine: `${label} (${item.id})`,
    rightsLine: t('removal.singleRights'),
    billingNote: wasPublishedToUfi ? t('removal.singleBillingUfi') : t('removal.singleBillingLocal'),
    confirmLabel: t('removal.singleConfirm'),
    cancelLabel: t('removal.cancel'),
    tone: 'danger'
  };
}

export function buildCleanBlockedPhotosConfirmation({ count = 0, skippedProtectedCount = 0 } = {}) {
  const n = Math.floor(Number(count) || 0);
  if (n <= 0) return null;
  return {
    kind: 'clean_blocked',
    count: n,
    skippedProtectedCount: Math.max(0, Math.floor(Number(skippedProtectedCount) || 0)),
    title: t('removal.cleanTitle'),
    summaryLine: n === 1
      ? t('removal.cleanSummarySingular')
      : t('removal.cleanSummaryPlural', { count: n }),
    rightsLine: t('removal.cleanRights'),
    billingNote: skippedProtectedCount > 0
      ? t('removal.cleanBillingSkipped', { count: skippedProtectedCount })
      : t('removal.cleanBillingUfi'),
    confirmLabel: t('removal.cleanConfirm', { count: n }),
    cancelLabel: t('removal.cancel'),
    tone: 'danger'
  };
}
