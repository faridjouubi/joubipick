/**
 * Servicio de reconocimiento de voz y extracción atómica de términos útiles:
 * conserva sustantivos, verbos descriptivos, adjetivos y lugares;
 * descarta artículos, conectores, preposiciones, pronombres y verbos muletilla.
 */

const SPANISH_NON_CONTENT_WORDS = new Set([
  // Artículos y contracciones
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'lo', 'al', 'del',
  // Preposiciones y conectores
  'a', 'ante', 'bajo', 'cabe', 'con', 'contra', 'de', 'desde', 'durante', 'en',
  'entre', 'hacia', 'hasta', 'junto', 'mediante', 'para', 'por', 'segun', 'sin', 'sobre',
  'tras', 'versus', 'via', 'y', 'e', 'o', 'u', 'ni', 'que', 'como', 'cuando',
  'donde', 'mientras', 'porque', 'pero', 'sino', 'aunque', 'pues', 'luego',
  'entonces', 'ademas', 'tambien', 'tampoco', 'asi', 'si', 'no', 'ya', 'aun',
  'todavia', 'muy', 'mas', 'menos', 'tan', 'tanto', 'tanta', 'tantos', 'tantas',
  // Pronombres y determinantes
  'yo', 'tu', 'vos', 'usted', 'ustedes', 'ella', 'ellos', 'ellas', 'nosotros',
  'nosotras', 'me', 'te', 'se', 'nos', 'os', 'le', 'les', 'mi', 'mis', 'su', 'sus',
  'nuestro', 'nuestra', 'nuestros', 'nuestras', 'este', 'esta', 'estos', 'estas',
  'esto', 'ese', 'esa', 'esos', 'esas', 'eso', 'aquel', 'aquella', 'aquellos',
  'aquellas', 'aquello', 'cual', 'cuales', 'quien', 'quienes', 'cuyo', 'cuya',
  'algo', 'alguien', 'nada', 'nadie', 'todo', 'toda', 'todos', 'todas',
  'otro', 'otra', 'otros', 'otras', 'mismo', 'misma', 'mismos', 'mismas',
  'cada', 'algun', 'alguna', 'algunos', 'algunas', 'ningun', 'ninguna',
  // Verbos/frases auxiliares o de comando (no describen la imagen)
  'quiero', 'queria', 'quisiera', 'busca', 'buscar', 'buscame', 'busco',
  'encuentra', 'encontrar', 'muestra', 'muestrame', 'mostrar', 'ver', 'mira',
  'dame', 'pon', 'ponme', 'poner', 'abre', 'abrir', 'agrega', 'agregar',
  'hay', 'tiene', 'tienen', 'tengo', 'esta', 'estan', 'estaba', 'estaban',
  'ser', 'es', 'son', 'era', 'eran', 'fue', 'fueron', 'sea', 'sido',
  'haber', 'he', 'ha', 'han', 'habia', 'hacer', 'hace', 'hacen', 'puede',
  'pueden', 'puedo', 'porfavor', 'favor', 'hola', 'imagen', 'imagenes', 'foto', 'fotos',
  // Metadatos temporales/archivo sin valor descriptivo + conectores en inglés
  'am', 'pm', 'at', 'by', 'on', 'in', 'to', 'of', 'the', 'an', 'and', 'or', 'for', 'with',
  'from', 'is', 'are', 'show', 'find', 'search', 'screenshot', 'scaled', 'edited', 'whatsapp', 'copy', 'copia',
  'image', 'photo', 'pic', 'picture', 'file', 'archivo', 'media', 'unnamed', 'download', 'descarga', 'captura'
]);

export function isNonContentWord(term) {
  return SPANISH_NON_CONTENT_WORDS.has(String(term || '').toLowerCase().trim());
}

export function isHashOrGarbageToken(term) {
  const s = String(term || '').toLowerCase().trim();
  if (!s || s.length < 2) return true;
  if (/^[0-9a-f]{8,}$/.test(s) && !/^\d{4}$/.test(s)) return true; // hashes hexadecimales o IDs largos
  if (s.length >= 10 && /\d/.test(s) && /[a-z]/.test(s)) return true; // códigos mixtos largos (wa0058..., 101611...)
  if (/^[a-z]{1,2}\d{1,3}$/.test(s)) return true; // códigos cortos de archivo (a06, v2, p01)
  return false;
}

function normalizeToken(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Extrae únicamente sustantivos, verbos descriptivos, adjetivos y términos útiles
 * en formato atómico (a-z0-9, sin tildes ni conectores/artículos).
 */
export function extractContentKeywordsFromSpeech(transcript = '') {
  const words = String(transcript || '')
    .split(/[\s,.;:!?¿¡"'()\[\]/\\-]+/)
    .map(normalizeToken)
    .filter(Boolean);

  const result = [];
  for (const w of words) {
    if (w.length < 2) continue;
    if (isNonContentWord(w) || isHashOrGarbageToken(w)) continue;
    if (!/^[a-z0-9]+$/.test(w)) continue;
    if (!result.includes(w)) result.push(w);
  }
  return result;
}

export function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function isVoiceSearchSupported() {
  return Boolean(getSpeechRecognitionCtor());
}

/**
 * Inicia el enlace con el micrófono y el servicio de reconocimiento de voz del dispositivo.
 * Se invoca de forma síncrona dentro del clic para conservar el gesto de usuario en escritorio.
 */
export function startVoiceKeywordCapture({
  lang = 'es-ES',
  onInterim,
  onResult,
  onError,
  onEnd
} = {}) {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    onError?.('Este navegador no incluye reconocimiento de voz nativo; usa Chrome, Edge o la app Android.');
    onEnd?.(false);
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = lang || (typeof navigator !== 'undefined' ? navigator.language : 'es-ES') || 'es-ES';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let delivered = false;
  let errorHandled = false;
  recognition.onresult = (event) => {
    let interimText = '';
    let finalText = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const chunk = event.results[i][0]?.transcript || '';
      if (event.results[i].isFinal) finalText += ` ${chunk}`;
      else interimText += ` ${chunk}`;
    }

    const combined = (finalText || interimText).trim();
    if (combined) {
      const keywords = extractContentKeywordsFromSpeech(combined);
      onInterim?.(combined, keywords);
    }

    if (finalText.trim()) {
      delivered = true;
      const finalKeywords = extractContentKeywordsFromSpeech(finalText);
      onResult?.(finalText.trim(), finalKeywords);
    }
  };

  recognition.onerror = async (event) => {
    const code = event?.error || '';
    if (code === 'aborted') return;
    errorHandled = true;

    if (code === 'not-allowed' || code === 'service-not-allowed') {
      onError?.('Permiso de micrófono denegado. Autorízalo en el icono del candado del navegador o en Windows.');
      return;
    }
    if (code === 'audio-capture') {
      onError?.('No se detectó un micrófono disponible en este equipo (revisa configuración de audio en Windows).');
      return;
    }
    if (code === 'no-speech') {
      onError?.('No se detectó voz; intenta hablar más cerca del micrófono.');
      return;
    }
    if (code === 'network') {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        onError?.('Sin conexión a internet para el servicio de voz.');
        return;
      }
      let isBrave = false;
      try {
        isBrave = Boolean(navigator?.brave && (await navigator.brave.isBrave()));
      } catch {
        isBrave = false;
      }
      if (isBrave) {
        onError?.('Brave bloquea en escritorio el servicio en la nube de reconocimiento de voz. Usa Chrome o Edge en este equipo (en celular ya funciona directo) o busca por Texto.');
      } else {
        onError?.('El navegador bloqueó o no pudo alcanzar el servicio de reconocimiento de voz. Verifica permisos de red/firewall o prueba en Chrome/Edge.');
      }
      return;
    }
    onError?.(`Error de reconocimiento de voz (${code || 'desconocido'}).`);
  };

  recognition.onend = () => {
    onEnd?.(delivered, errorHandled);
  };

  try {
    recognition.start();
    return recognition;
  } catch {
    onError?.('No se pudo iniciar la escucha de voz en este navegador.');
    onEnd?.(false, true);
    return null;
  }
}
