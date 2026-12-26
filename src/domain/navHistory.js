/**
 * Lógica pura de pila de navegación y estado visual del botón superior izquierdo (#btn-top-back).
 * Sin dependencias DOM para garantizar pruebas unitarias determinísticas.
 */

export function createNavSnapshot({
  mode,
  expandedBoxId = null,
  currentCardItem = null,
  activeCollectionId = null,
  adReturnOverlay = null,
  sharePayload = null
} = {}) {
  if (!mode || typeof mode !== 'string') return null;
  return {
    mode,
    expandedBoxId: expandedBoxId ?? null,
    currentCardItem: currentCardItem ?? null,
    activeCollectionId: activeCollectionId ?? null,
    adReturnOverlay: adReturnOverlay ?? null,
    sharePayload: sharePayload ?? null
  };
}

export function pushNavHistory(stack = [], currentSnapshot, nextMode, { maxDepth = 16 } = {}) {
  const base = Array.isArray(stack) ? [...stack] : [];
  if (!nextMode || typeof nextMode !== 'string') return base;

  // Desenrolla ciclos si se navega de vuelta a una pantalla que ya estaba en la pila.
  const existingIdx = base.findIndex((entry) => entry?.mode === nextMode);
  if (existingIdx !== -1) {
    return base.slice(0, existingIdx);
  }

  if (!currentSnapshot?.mode || currentSnapshot.mode === nextMode) {
    return base;
  }

  if (base.length > 0 && base[base.length - 1]?.mode === currentSnapshot.mode) {
    base[base.length - 1] = currentSnapshot;
  } else {
    base.push(currentSnapshot);
  }

  const limit = Number.isFinite(maxDepth) && maxDepth > 0 ? Math.floor(maxDepth) : 16;
  if (base.length > limit) {
    return base.slice(base.length - limit);
  }
  return base;
}

export function popNavHistory(stack = []) {
  if (!Array.isArray(stack) || stack.length === 0) {
    return { entry: null, stack: [] };
  }
  return {
    entry: stack[stack.length - 1],
    stack: stack.slice(0, -1)
  };
}

export function resolveTopBackAction({
  mapOpen = false,
  activeOverlay = null,
  historyStack = [],
  atlasReturnState = null
} = {}) {
  if (mapOpen) {
    return {
      action: 'close_map',
      restoreState: atlasReturnState?.snapshot?.mode ? atlasReturnState : null
    };
  }

  if (activeOverlay) {
    // Opción B: desde pantallas hijas se retrocede paso a paso; desde el Menú principal
    // (aunque tenga un acordeón desplegado) un toque devuelve directo al mosaico.
    const { entry, stack } = popNavHistory(historyStack);
    if (entry?.mode) {
      return { action: 'pop_overlay', entry, nextStack: stack };
    }
    return { action: 'close_all' };
  }

  return { action: 'open_menu' };
}

export function getTopBackButtonState({
  mapOpen = false,
  activeOverlay = null,
  historyDepth = 0
} = {}) {
  const isBackMode = Boolean(mapOpen || activeOverlay);
  const icon = isBackMode ? 'play_back' : 'menu';

  let ariaLabel = 'Abrir menú';
  let title = 'Menú';

  if (isBackMode) {
    if (mapOpen) {
      ariaLabel = 'Volver atrás desde el Atlas';
      title = 'Atrás (salir del Atlas)';
    } else if (historyDepth > 0) {
      ariaLabel = 'Volver al paso anterior';
      title = 'Atrás (paso anterior)';
    } else {
      ariaLabel = 'Salir al mosaico';
      title = 'Atrás (volver al mosaico)';
    }
  }

  return { isBackMode, icon, ariaLabel, title };
}
