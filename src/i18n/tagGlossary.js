/**
 * Glosario atómico offline `es <-> en <-> pt` — JoubiPick ($0, 0 ms).
 *
 * Mantiene el índice global en espacio canónico único (español normalizado) para
 * que "playa", "beach" y "praia" converjan al mismo concepto en búsqueda, `pick-UFI`,
 * entropía geográfica H_g e Índice de Localización (LQ).
 */

function normKey(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export const CANONICAL_TAG_GLOSSARY = Object.freeze({
  playa: { es: 'playa', en: 'beach', pt: 'praia', aliases: ['beaches', 'praias'] },
  mar: { es: 'mar', en: 'sea', pt: 'mar', aliases: ['ocean', 'oceano'] },
  agua: { es: 'agua', en: 'water', pt: 'agua', aliases: ['waters', 'aguas'] },
  rio: { es: 'rio', en: 'river', pt: 'rio', aliases: ['rivers', 'rios'] },
  lago: { es: 'lago', en: 'lake', pt: 'lago', aliases: ['lagoa'] },
  cascada: { es: 'cascada', en: 'waterfall', pt: 'cachoeira', aliases: ['salto', 'catarata'] },
  montana: { es: 'montaña', en: 'mountain', pt: 'montanha', aliases: ['mountains', 'montanhas', 'serra', 'cerro'] },
  valle: { es: 'valle', en: 'valley', pt: 'vale', aliases: [] },
  bosque: { es: 'bosque', en: 'forest', pt: 'floresta', aliases: ['woods', 'selva', 'mata'] },
  arbol: { es: 'árbol', en: 'tree', pt: 'arvore', aliases: ['trees', 'arvores'] },
  flor: { es: 'flor', en: 'flower', pt: 'flor', aliases: ['flores', 'flowers'] },
  jardin: { es: 'jardín', en: 'garden', pt: 'jardim', aliases: ['gardens', 'jardins'] },
  parque: { es: 'parque', en: 'park', pt: 'parque', aliases: ['parks', 'parques'] },
  desierto: { es: 'desierto', en: 'desert', pt: 'deserto', aliases: [] },
  nieve: { es: 'nieve', en: 'snow', pt: 'neve', aliases: [] },
  cielo: { es: 'cielo', en: 'sky', pt: 'ceu', aliases: ['skies', 'ceus'] },
  nube: { es: 'nube', en: 'cloud', pt: 'nuvem', aliases: ['clouds', 'nuvens'] },
  sol: { es: 'sol', en: 'sun', pt: 'sol', aliases: ['sunny', 'ensolarado'] },
  luna: { es: 'luna', en: 'moon', pt: 'lua', aliases: [] },
  atardecer: { es: 'atardecer', en: 'sunset', pt: 'por do sol', aliases: ['pordosol', 'dusk', 'ocaso'] },
  amanecer: { es: 'amanecer', en: 'sunrise', pt: 'nascer do sol', aliases: ['nascerdosol', 'dawn'] },
  noche: { es: 'noche', en: 'night', pt: 'noite', aliases: ['nocturno', 'noturno'] },
  lluvia: { es: 'lluvia', en: 'rain', pt: 'chuva', aliases: ['rainy', 'chuvoso'] },
  niebla: { es: 'niebla', en: 'fog', pt: 'neblina', aliases: ['mist', 'nevoeiro'] },
  fuego: { es: 'fuego', en: 'fire', pt: 'fogo', aliases: ['llama', 'chama'] },
  luz: { es: 'luz', en: 'light', pt: 'luz', aliases: ['iluminacion', 'lighting'] },
  sombra: { es: 'sombra', en: 'shadow', pt: 'sombra', aliases: ['shadows', 'sombras'] },
  reflejo: { es: 'reflejo', en: 'reflection', pt: 'reflexo', aliases: ['reflections', 'reflexos'] },
  espejo: { es: 'espejo', en: 'mirror', pt: 'espelho', aliases: ['mirrors', 'espelhos'] },
  ciudad: { es: 'ciudad', en: 'city', pt: 'cidade', aliases: ['urban', 'urbano', 'cities', 'cidades'] },
  calle: { es: 'calle', en: 'street', pt: 'rua', aliases: ['streets', 'ruas', 'avenida'] },
  plaza: { es: 'plaza', en: 'square', pt: 'praca', aliases: ['plazas', 'pracas'] },
  puente: { es: 'puente', en: 'bridge', pt: 'ponte', aliases: ['bridges', 'pontes'] },
  edificio: { es: 'edificio', en: 'building', pt: 'edificio', aliases: ['predio', 'buildings'] },
  casa: { es: 'casa', en: 'house', pt: 'casa', aliases: ['home', 'hogar', 'lar'] },
  arquitectura: { es: 'arquitectura', en: 'architecture', pt: 'arquitetura', aliases: ['architectural'] },
  iglesia: { es: 'iglesia', en: 'church', pt: 'igreja', aliases: ['catedral', 'cathedral', 'templo'] },
  museo: { es: 'museo', en: 'museum', pt: 'museu', aliases: [] },
  mercado: { es: 'mercado', en: 'market', pt: 'mercado', aliases: ['feira', 'feria'] },
  tienda: { es: 'tienda', en: 'store', pt: 'loja', aliases: ['shop', 'comercio'] },
  restaurante: { es: 'restaurante', en: 'restaurant', pt: 'restaurante', aliases: ['bistro', 'bar'] },
  cafe: { es: 'café', en: 'coffee', pt: 'cafe', aliases: ['cafeteria', 'coffeeshop', 'espresso'] },
  taza: { es: 'taza', en: 'cup', pt: 'xicara', aliases: ['mug', 'caneca'] },
  mesa: { es: 'mesa', en: 'table', pt: 'mesa', aliases: [] },
  silla: { es: 'silla', en: 'chair', pt: 'cadeira', aliases: [] },
  plato: { es: 'plato', en: 'plate', pt: 'prato', aliases: ['dish'] },
  ventana: { es: 'ventana', en: 'window', pt: 'janela', aliases: ['windows', 'janelas'] },
  puerta: { es: 'puerta', en: 'door', pt: 'porta', aliases: ['doors', 'portas'] },
  escalera: { es: 'escalera', en: 'stairs', pt: 'escada', aliases: ['staircase'] },
  pared: { es: 'pared', en: 'wall', pt: 'parede', aliases: ['muro'] },
  techo: { es: 'techo', en: 'roof', pt: 'teto', aliases: ['telhado'] },
  cocina: { es: 'cocina', en: 'kitchen', pt: 'cozinha', aliases: [] },
  bano: { es: 'baño', en: 'bathroom', pt: 'banheiro', aliases: ['sanitario'] },
  vidrio: { es: 'vidrio', en: 'glass', pt: 'vidro', aliases: ['cristal'] },
  metal: { es: 'metal', en: 'metal', pt: 'metal', aliases: ['acero', 'steel', 'aco'] },
  madera: { es: 'madera', en: 'wood', pt: 'madeira', aliases: ['wooden'] },
  piedra: { es: 'piedra', en: 'stone', pt: 'pedra', aliases: ['rock', 'roca', 'rocha'] },
  persona: { es: 'persona', en: 'person', pt: 'pessoa', aliases: ['people', 'pessoas', 'gente'] },
  hombre: { es: 'hombre', en: 'man', pt: 'homem', aliases: ['men', 'homens'] },
  mujer: { es: 'mujer', en: 'woman', pt: 'mulher', aliases: ['women', 'mulheres'] },
  nino: { es: 'niño', en: 'child', pt: 'crianca', aliases: ['boy', 'menino', 'kids', 'criancas'] },
  nina: { es: 'niña', en: 'girl', pt: 'menina', aliases: ['girls', 'meninas'] },
  familia: { es: 'familia', en: 'family', pt: 'familia', aliases: ['families'] },
  amigo: { es: 'amigo', en: 'friend', pt: 'amigo', aliases: ['friends', 'amigos'] },
  pareja: { es: 'pareja', en: 'couple', pt: 'casal', aliases: [] },
  retrato: { es: 'retrato', en: 'portrait', pt: 'retrato', aliases: ['selfie', 'rosto', 'face'] },
  sonreir: { es: 'sonrisa', en: 'smile', pt: 'sorriso', aliases: ['smiling', 'sorrindo'] },
  mano: { es: 'mano', en: 'hand', pt: 'mao', aliases: ['hands', 'maos'] },
  sentado: { es: 'sentado', en: 'sitting', pt: 'sentado', aliases: ['seated'] },
  reunion: { es: 'reunión', en: 'meeting', pt: 'reuniao', aliases: ['encuentro', 'encontro'] },
  perro: { es: 'perro', en: 'dog', pt: 'cachorro', aliases: ['cao', 'dogs', 'puppy', 'filhote'] },
  gato: { es: 'gato', en: 'cat', pt: 'gato', aliases: ['cats', 'kitten', 'gatinho'] },
  ave: { es: 'ave', en: 'bird', pt: 'passaro', aliases: ['pajaro', 'birds', 'passaros', 'ave'] },
  caballo: { es: 'caballo', en: 'horse', pt: 'cavalo', aliases: ['horses', 'cavalos'] },
  pez: { es: 'pez', en: 'fish', pt: 'peixe', aliases: ['fishes', 'peixes'] },
  auto: { es: 'auto', en: 'car', pt: 'carro', aliases: ['coche', 'automovel', 'cars', 'carros'] },
  camioneta: { es: 'camioneta', en: 'truck', pt: 'caminhao', aliases: ['pickup', 'van'] },
  bicicleta: { es: 'bicicleta', en: 'bicycle', pt: 'bicicleta', aliases: ['bike', 'bici'] },
  moto: { es: 'moto', en: 'motorcycle', pt: 'moto', aliases: ['motorbike'] },
  barco: { es: 'barco', en: 'boat', pt: 'barco', aliases: ['ship', 'navio', 'bote'] },
  avion: { es: 'avión', en: 'airplane', pt: 'aviao', aliases: ['plane', 'aeronave'] },
  tren: { es: 'tren', en: 'train', pt: 'trem', aliases: ['metro', 'subway'] },
  comida: { es: 'comida', en: 'food', pt: 'comida', aliases: ['gastronomia', 'meal', 'alimento'] },
  pan: { es: 'pan', en: 'bread', pt: 'pao', aliases: ['bakery', 'padaria'] },
  fruta: { es: 'fruta', en: 'fruit', pt: 'fruta', aliases: ['fruits', 'frutas'] },
  vino: { es: 'vino', en: 'wine', pt: 'vinho', aliases: [] },
  musica: { es: 'música', en: 'music', pt: 'musica', aliases: ['concierto', 'show', 'concert'] },
  arte: { es: 'arte', en: 'art', pt: 'arte', aliases: ['pintura', 'painting', 'escultura'] },
  deporte: { es: 'deporte', en: 'sport', pt: 'esporte', aliases: ['sports', 'esportes', 'futbol', 'futebol', 'soccer'] },
  libro: { es: 'libro', en: 'book', pt: 'livro', aliases: ['books', 'livros', 'biblioteca', 'library'] },
  trabajo: { es: 'trabajo', en: 'work', pt: 'trabalho', aliases: ['oficina', 'office', 'escritorio'] },
  escuela: { es: 'escuela', en: 'school', pt: 'escola', aliases: ['universidad', 'university'] },
  historia: { es: 'historia', en: 'history', pt: 'historia', aliases: ['historico', 'heritage', 'patrimonio'] },
  cultura: { es: 'cultura', en: 'culture', pt: 'cultura', aliases: ['cultural', 'festival', 'fiesta', 'festa'] },
  naturaleza: { es: 'naturaleza', en: 'nature', pt: 'natureza', aliases: ['landscape', 'paisaje', 'paisagem'] },
  viaje: { es: 'viaje', en: 'travel', pt: 'viagem', aliases: ['turismo', 'tourism', 'trip'] },
  nocturno: { es: 'nocturno', en: 'nocturnal', pt: 'noturno', aliases: ['nightlife'] },
  color: { es: 'color', en: 'color', pt: 'cor', aliases: ['colour', 'colores', 'cores'] },
  negro: { es: 'negro', en: 'black', pt: 'preto', aliases: [] },
  blanco: { es: 'blanco', en: 'white', pt: 'branco', aliases: [] },
  azul: { es: 'azul', en: 'blue', pt: 'azul', aliases: [] },
  rojo: { es: 'rojo', en: 'red', pt: 'vermelho', aliases: [] },
  verde: { es: 'verde', en: 'green', pt: 'verde', aliases: [] },
  amarillo: { es: 'amarillo', en: 'yellow', pt: 'amarelo', aliases: [] },
  naranja: { es: 'naranja', en: 'orange', pt: 'laranja', aliases: [] }
});

let _cachedReverseMap = null;

/**
 * Genera el mapa inverso normalizado `en|pt|alias -> [canonical_es]` para expandir
 * consultas offline en 0 ms dentro de `filters.js`.
 */
export function buildReverseMultilingualMap() {
  if (_cachedReverseMap) return _cachedReverseMap;
  const map = {};
  const add = (foreignRaw, canonical) => {
    const key = normKey(foreignRaw).replace(/\s+/g, '');
    if (!key || key === canonical) return;
    if (!map[key]) map[key] = [];
    if (!map[key].includes(canonical)) map[key].push(canonical);
  };
  for (const [canonical, entry] of Object.entries(CANONICAL_TAG_GLOSSARY)) {
    const c = normKey(canonical);
    if (entry.en) add(entry.en, c);
    if (entry.pt) add(entry.pt, c);
    if (Array.isArray(entry.aliases)) {
      for (const alias of entry.aliases) add(alias, c);
    }
  }
  _cachedReverseMap = Object.freeze(map);
  return _cachedReverseMap;
}

/**
 * Traduce un término canónico para presentación en UI / analítica según idioma activo.
 */
export function translateCanonicalTag(tag, lang = 'es') {
  const safeLang = lang === 'en' || lang === 'pt' ? lang : 'es';
  const raw = String(tag || '').trim();
  if (!raw) return '';
  const key = normKey(raw);
  const direct = CANONICAL_TAG_GLOSSARY[key];
  if (direct && direct[safeLang]) return direct[safeLang];
  return raw;
}
