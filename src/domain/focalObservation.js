/**
 * Lógica pura de la píldora de Observación IA para la UF en Foco Central (marco azul).
 */
export const FOCAL_OBS_IDLE_MS = 5000;
export const FOCAL_OBS_DEBOUNCE_MS = 180;

/**
 * Extrae el texto limpio de observación IA de una UF, o cadena vacía si no posee análisis Gemini IA.
 * @param {object|null|undefined} item
 * @returns {string}
 */
export function extractFocalAiObservation(item) {
  return String(item?.sourceMetadata?.aiDescription || '').trim();
}

/**
 * Determina si la píldora superior de observación IA debe permanecer visible sobre el mosaico.
 * @param {object} params
 * @returns {boolean}
 */
export function shouldShowFocalObsPill({
  text = '',
  isIdleHidden = false,
  splashDone = false,
  mapOpen = false,
  modalOpen = false,
  collectionBuilderActive = false,
  hasFocusedCollection = false
} = {}) {
  return Boolean(String(text || '').trim())
    && !isIdleHidden
    && Boolean(splashDone)
    && !mapOpen
    && !modalOpen
    && !collectionBuilderActive
    && !hasFocusedCollection;
}
