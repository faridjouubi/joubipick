/**
 * Diccionario Canónico de Datos — JoubiPick · Centro Integrado de Pensamiento (C.I.P.)
 *
 * Única fuente de verdad ejecutable para entidades, ponderaciones 6D, reglas de
 * privacidad OPOND, etiquetado de procedencia y hashes de integridad en todo el
 * ecosistema (PWA, APK y Centro de Analítica CIP).
 */

export const DATA_DICTIONARY_VERSION = 'jp-dict-v1.0';
export const OPOND_RULE_VERSION = 'opond-v2.0';
export const ANALYTICS_K_MIN_UF = 5;
export const ANALYTICS_K_MIN_NODES = 3;
export const OPOND_BLOCK_THRESHOLD = 0.5;

export const CANONICAL_6D_WEIGHTS = Object.freeze({
  social: 0.15,
  tecnica: 0.25,
  artistica: 0.25,
  comercial: 0.15,
  cultural: 0.20,
  opondPenalty: -2.0
});

export const DATA_PROVENANCE_TAGS = Object.freeze({
  LIVE: 'LIVE',
  SNAPSHOT_N: 'SNAPSHOT_N',
  LOCAL: 'LOCAL',
  SIMULADO: 'SIMULADO',
  PENDIENTE_DEFINICION: 'PENDIENTE_DEFINICION'
});

function canonicalSerialize(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalSerialize).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalSerialize(value[k])}`).join(',')}}`;
}

/**
 * Hash síncrono determinista (FNV-1a 32-bit, hex) de las ponderaciones 6D activas.
 * Permite verificar al instante que dos cortes comparan el mismo modelo.
 */
export function computeCanonicalWeightsHash(weights = CANONICAL_6D_WEIGHTS) {
  const input = canonicalSerialize({
    dictionaryVersion: DATA_DICTIONARY_VERSION,
    opondRuleVersion: OPOND_RULE_VERSION,
    weights
  });
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `w6d-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

export const WEIGHTS_HASH = computeCanonicalWeightsHash(CANONICAL_6D_WEIGHTS);

/**
 * Calcula SHA-256 hex (asíncrono) usando Web Crypto API para manifiestos verificables.
 */
export async function sha256Hex(text) {
  const raw = new TextEncoder().encode(String(text || ''));
  const digest = await globalThis.crypto.subtle.digest('SHA-256', raw);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const CANONICAL_ENTITIES = Object.freeze({
  UF: Object.freeze({
    code: 'UF',
    name: Object.freeze({
      es: 'Unidad Fotográfica',
      en: 'Photographic Unit',
      pt: 'Unidade Fotográfica'
    }),
    definition: Object.freeze({
      es: 'Registro fotográfico indexado con metadatos 6D, procedencia verificada y miniatura optimizada.',
      en: 'Indexed photographic record with 6D metadata, verified provenance, and optimized thumbnail.',
      pt: 'Registro fotográfico indexado com metadados 6D, procedência verificada e miniatura otimizada.'
    })
  }),
  IDU: Object.freeze({
    code: 'IDU',
    name: Object.freeze({
      es: 'Identificador Digital Único',
      en: 'Unique Digital Identifier',
      pt: 'Identificador Digital Único'
    }),
    definition: Object.freeze({
      es: 'Identidad criptográfica portable de cada UF firmada con ECDSA P-256 para trazabilidad de autor.',
      en: 'Portable cryptographic identity for each UF signed with ECDSA P-256 for author traceability.',
      pt: 'Identidade criptográfica portátil de cada UF assinada com ECDSA P-256 para rastreabilidade de autor.'
    })
  }),
  UFI: Object.freeze({
    code: 'UFI',
    name: Object.freeze({
      es: 'Universo Fotográfico Infinito',
      en: 'Infinite Photographic Universe',
      pt: 'Universo Fotográfico Infinito'
    }),
    definition: Object.freeze({
      es: 'Índice global federado y mosaico navegable de UF públicas con privacidad geoExact: null.',
      en: 'Federated global index and navigable mosaic of public UFs enforcing geoExact: null privacy.',
      pt: 'Índice global federado e mosaico navegável de UFs públicas com privacidade geoExact: null.'
    })
  }),
  PI: Object.freeze({
    code: 'PI',
    name: Object.freeze({
      es: 'Perfil Inicial',
      en: 'Initial Profile',
      pt: 'Perfil Inicial'
    }),
    definition: Object.freeze({
      es: 'Acceso base para explorar el UFI, subir UF propias y construir reputación verificable.',
      en: 'Base tier to explore UFI, upload own UFs, and build verifiable reputation.',
      pt: 'Nível inicial para explorar o UFI, enviar UFs próprias e construir reputação verificável.'
    })
  }),
  PE: Object.freeze({
    code: 'PE',
    name: Object.freeze({
      es: 'Perfil Estándar',
      en: 'Standard Profile',
      pt: 'Perfil Padrão'
    }),
    definition: Object.freeze({
      es: 'Perfil verificado que habilita convocatorias, colecciones y participación comercial supervisada.',
      en: 'Verified profile enabling contests, collections, and supervised commercial participation.',
      pt: 'Perfil verificado que habilita concursos, coleções e participação comercial supervisionada.'
    })
  }),
  PP: Object.freeze({
    code: 'PP',
    name: Object.freeze({
      es: 'Perfil Profesional',
      en: 'Professional Profile',
      pt: 'Perfil Profissional'
    }),
    definition: Object.freeze({
      es: 'Perfil comercial verificado con acceso a vallas globales, certificados, colecciones comerciales y pagos.',
      en: 'Verified commercial profile with access to global billboards, certificates, commercial collections, and payments.',
      pt: 'Perfil comercial verificado com acesso a outdoors globais, certificados, coleções comerciais e pagamentos.'
    })
  }),
  CP: Object.freeze({
    code: 'CP',
    name: Object.freeze({
      es: 'Colección Personal',
      en: 'Personal Collection',
      pt: 'Coleção Pessoal'
    }),
    definition: Object.freeze({
      es: 'Conjunto de UF con un mismo propietario o autor.',
      en: 'Set of UFs belonging to a single owner or author.',
      pt: 'Conjunto de UFs com um mesmo proprietário ou autor.'
    })
  }),
  CC: Object.freeze({
    code: 'CC',
    name: Object.freeze({
      es: 'Colección Colectiva',
      en: 'Collective Collection',
      pt: 'Coleção Coletiva'
    }),
    definition: Object.freeze({
      es: 'Conjunto de UF de múltiples autores.',
      en: 'Set of UFs contributed by multiple authors.',
      pt: 'Conjunto de UFs de múltiplos autores.'
    })
  }),
  OPOND: Object.freeze({
    code: 'OPOND',
    name: Object.freeze({
      es: 'Módulo de Privacidad y Tolerancia Cero',
      en: 'Zero-Tolerance Privacy & Safety Module',
      pt: 'Módulo de Privacidade e Tolerância Zero'
    }),
    definition: Object.freeze({
      es: 'Filtro estricto Fail-Closed: exige verificación visual previa (Visión IA). Tolerancia cero para menores identificables, contenido explícito/violento y documentos sensibles (> 0.50); excluye marcas de agua de terceros. Nunca retiene binarios en servidor.',
      en: 'Strict Fail-Closed filter: requires prior visual check (AI Vision). Zero tolerance for identifiable minors, explicit/violent content, and sensitive documents (> 0.50); excludes third-party watermarks. Never retains binaries on server.',
      pt: 'Filtro rigoroso Fail-Closed: exige verificação visual prévia (Visão IA). Tolerância zero para menores identificáveis, conteúdo explícito/violento e documentos sensíveis (> 0,50); exclui marcas d\'água de terceiros. Nunca retém binários no servidor.'
    })
  }),
  geoExact: Object.freeze({
    code: 'geoExact',
    name: Object.freeze({
      es: 'Privacidad Espacial Estricta',
      en: 'Strict Spatial Privacy',
      pt: 'Privacidade Espacial Estrita'
    }),
    definition: Object.freeze({
      es: 'Siempre null en todo payload público, snapshot UFI y reporte analítico; solo se agregan macro-celdas con k >= 5 UF y >= 3 nodos.',
      en: 'Always null in every public payload, UFI snapshot, and analytics report; only macro-cells with k >= 5 UFs and >= 3 nodes are aggregated.',
      pt: 'Sempre null em todo payload público, snapshot UFI e relatório analítico; agregam-se apenas macro-células com k >= 5 UFs e >= 3 nós.'
    })
  }),
  OMEGA: Object.freeze({
    code: 'Ω',
    name: Object.freeze({
      es: 'Índice de Singularidad y Oportunidad',
      en: 'Singularity & Opportunity Index',
      pt: 'Índice de Singularidade e Oportunidade'
    }),
    definition: Object.freeze({
      es: 'Valor relativo de rareza temática y calidad verificada dentro del UFI observable.',
      en: 'Relative thematic rarity and verified quality score within the observable UFI.',
      pt: 'Valor relativo de raridade temática e qualidade verificada dentro do UFI observável.'
    })
  })
});

export function getCanonicalEntity(code, lang = 'es') {
  const ent = CANONICAL_ENTITIES[code];
  if (!ent) return null;
  const safeLang = lang === 'en' || lang === 'pt' ? lang : 'es';
  return {
    code: ent.code,
    name: ent.name[safeLang] || ent.name.es,
    definition: ent.definition[safeLang] || ent.definition.es
  };
}
