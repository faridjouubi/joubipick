/**
 * Motor puro de sugerencia sutil de colección CP/CC a partir de búsquedas en el mosaico.
 * - Solo activo para perfiles PP (constructor editable) y PE (aviso de ascenso a PP).
 * - Umbral por defecto: ≥ 3 UF vírgenes elegibles (preselección automática hasta 12).
 * - No modifica el catálogo ni abre nada automáticamente; el usuario decide ignorar o editar.
 */

import { t } from '../i18n/index.js';

export const DEFAULT_SUGGESTION_MIN_UFS = 3;
export const DEFAULT_SUGGESTION_MAX_PRESELECT = 12;

function normalizeKeyText(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatSuggestedCollectionTitle(rawQuery = '', selectedTerms = []) {
  const fromQuery = String(rawQuery || '').trim();
  const fromTerms = Array.isArray(selectedTerms)
    ? selectedTerms.map((t) => String(t || '').trim()).filter(Boolean).slice(0, 2).join(' ')
    : '';
  const base = (fromQuery || fromTerms).replace(/\s+/g, ' ').trim();
  if (!base) return t('suggest.defaultTitle');
  const clipped = base.slice(0, 42).trim();
  return clipped.charAt(0).toUpperCase() + clipped.slice(1);
}

export function evaluateSearchCollectionSuggestion({
  query = '',
  selectedTerms = [],
  matchedItems = [],
  activeCollections = [],
  userProfile = 'PI',
  canCreateDirect = false,
  dismissedKey = '',
  minEligible = DEFAULT_SUGGESTION_MIN_UFS,
  maxPreselect = DEFAULT_SUGGESTION_MAX_PRESELECT,
  evaluateEligibility = null
} = {}) {
  const profile = String(userProfile || 'PI').toUpperCase();
  const isAllowedProfile = profile === 'PP' || profile === 'PE' || Boolean(canCreateDirect);
  if (!isAllowedProfile) return null;

  const displayRaw = String(query || '').trim() || (
    Array.isArray(selectedTerms) ? selectedTerms.map((t) => String(t || '').trim()).filter(Boolean).slice(0, 2).join(' ') : ''
  );
  const suggestionKey = normalizeKeyText(displayRaw);
  if (!suggestionKey) return null;
  if (dismissedKey && normalizeKeyText(dismissedKey) === suggestionKey) return null;

  const seen = new Set();
  const eligible = [];
  for (const it of (Array.isArray(matchedItems) ? matchedItems : [])) {
    if (!it?.id || seen.has(it.id)) continue;
    const thumb = String(it.thumbnailUrl || it.mediaUrl || '').trim();
    if (!thumb || /^data:image\/svg\+xml/i.test(thumb)) continue;
    if (typeof evaluateEligibility === 'function') {
      const check = evaluateEligibility(it, activeCollections);
      if (!check?.eligible) continue;
    }
    seen.add(it.id);
    eligible.push(it);
  }

  const threshold = Math.max(2, Number(minEligible) || DEFAULT_SUGGESTION_MIN_UFS);
  if (eligible.length < threshold) return null;

  const cap = Math.max(threshold, Number(maxPreselect) || DEFAULT_SUGGESTION_MAX_PRESELECT);
  const preselected = eligible.slice(0, cap);
  const shortQuery = displayRaw.length > 16 ? `${displayRaw.slice(0, 15).trim()}…` : displayRaw;
  const mode = (profile === 'PP' || Boolean(canCreateDirect)) ? 'builder' : 'upgrade_hint';

  return {
    key: suggestionKey,
    mode,
    suggestedTitle: formatSuggestedCollectionTitle(query, selectedTerms),
    totalEligibleCount: eligible.length,
    preselectedIds: preselected.map((it) => it.id),
    labelText: t('suggest.labelText', { count: eligible.length, query: shortQuery }),
    actionText: mode === 'builder' ? t('suggest.actionBuilder') : t('suggest.actionUpgrade')
  };
}
