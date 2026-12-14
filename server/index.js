import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import {
  loadEconomicsConfig,
  loadMasterSchema,
  normalizeWeightedTags,
  enforceMaxAtomicTags,
  collectAtomicTagsByDimension,
  computeDimensionalScoresFromK,
  evaluateSetAndSingularity,
  sanitizePublicGeography,
  evaluateDimensions,
  computeLicensePrices,
  runPreIngestGate,
  applyControlIntegrityState,
  matchesDiffusionScope,
  executeResearchStudioQuery,
  CONTROL_SYMBOL,
  CONTROL_STATES
} from './validator.js';
import { validateSignedFichaForUfi } from '../src/services/ufiIndex.js';

const __serverDir = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_USER_GALLERY_PATH = path.resolve(__serverDir, '..', 'data', 'galeria-joubipick', 'user-gallery.json');

function loadPersistedUserItems(vaultFilePath) {
  if (!vaultFilePath) return [];
  try {
    if (!fs.existsSync(vaultFilePath)) return [];
    const raw = JSON.parse(fs.readFileSync(vaultFilePath, 'utf8'));
    return Array.isArray(raw) ? raw.map((it) => ({ ...it, isUserUpload: true })) : [];
  } catch {
    return [];
  }
}

function savePersistedUserItems(vaultFilePath, items) {
  if (!vaultFilePath) return;
  try {
    fs.mkdirSync(path.dirname(vaultFilePath), { recursive: true });
    const userOnly = items.filter((it) => Boolean(it.isUserUpload));
    fs.writeFileSync(vaultFilePath, JSON.stringify(userOnly, null, 2), 'utf8');
  } catch {
    // Error no fatal de escritura local
  }
}

export function createInitialServerState(schemaPath, options = {}) {
  const config = loadEconomicsConfig();
  const masterSchema = loadMasterSchema(schemaPath);
  const maxAtomicTagsPerIdu = masterSchema.calibrationConfig?.maxAtomicTagsPerIdu || 180;
  const setMatchThreshold = masterSchema.calibrationConfig?.atomicSetMatchThreshold || 5;
  const vaultFilePath = options.persistGallery ? (options.vaultFilePath || DEFAULT_USER_GALLERY_PATH) : null;
  const persistedUserItems = loadPersistedUserItems(vaultFilePath);

  const schemaItems = masterSchema.iduRecords.map((rec, idx) => {
    const dimTags = rec.publicData?.atomicTagsByDimension || {};
    const flatTags = Object.values(dimTags).flat().map(t => ({ termino: t, peso: 0.85 }));
    const scores = rec.publicData?.scores || {};
    const controlState = rec.publicData?.control?.state || 'verificado';

    return {
      id: rec.iduId,
      iduId: rec.iduId,
      collectionId: rec.collectionId || null,
      setId: rec.setId || null,
      title: rec.sourceMetadata?.originalFilename || rec.iduId,
      authorRole: 'PI',
      userId: 'usr-p0-farid-001',
      thumbnailUrl: '',
      mediaUrl: '',
      x: (idx + 1) * 140,
      y: 0,
      clusterKc: 1,
      ruleSetVersion: rec.ruleSetVersion || masterSchema.ruleSetVersion,
      rawDimensions: {
        social: scores.social ?? 0,
        tecnica: scores.tecnica ?? 0,
        artistica: scores.artistica ?? 0,
        comercial: scores.comercial ?? 0,
        cultural: scores.cultural ?? 0,
        control: controlState === 'verificado' ? 0.01 : 0.99
      },
      rawTags: flatTags,
      atomicTagsByDimension: dimTags,
      atomicTagsCount: rec.publicData?.atomicTagsCount ?? flatTags.length,
      belongsToAnySet: Boolean(rec.publicData?.belongsToAnySet),
      highSingularityByUnsetStatus: Boolean(rec.publicData?.highSingularityByUnsetStatus),
      controlState,
      diffusionSettings: { visibilityScope: 'global_out_of_locality' },
      rawGeo: {
        macro: { pais: null, region: null, ciudad: null, sector: null },
        label: rec.publicData?.geoMacro || 'pendiente-confirmacion-usuario',
        es_espacio_publico: true
      },
      reservedData: { geoExact: null }
    };
  });

  const baseSeeds = [
    {
      id: 'idu-seed-001',
      iduId: 'idu-seed-001',
      title: 'Cumbre de Niebla Andina',
      authorRole: 'PE',
      userId: 'usr-seed-001',
      thumbnailUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=280&q=65&auto=format&fit=crop',
      mediaUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&q=80',
      x: 0,
      y: 0,
      clusterKc: 3,
      controlState: 'verificado',
      belongsToAnySet: false,
      highSingularityByUnsetStatus: true,
      diffusionSettings: { visibilityScope: 'global_out_of_locality' },
      rawDimensions: { social: 0.2, tecnica: 0.95, artistica: 0.9, comercial: 0.65, cultural: 0.7, control: 0.02 },
      rawTags: [
        { termino: 'montana', peso: 1.0 },
        { termino: 'niebla', peso: 0.9 },
        { termino: 'amanecer', peso: 0.85 },
        { termino: 'cordillera', peso: 0.7 }
      ],
      rawGeo: {
        macro: { pais: 'Chile', region: 'Metropolitana', ciudad: 'Santiago', sector: 'Cordillera' },
        es_espacio_publico: true,
        coordenadas_exif: { lat: -33.4489, lng: -70.6693 }
      },
      reservedData: { geoExact: null }
    },
    {
      id: 'idu-c10-1976',
      iduId: 'idu-c10-1976',
      title: 'Chevrolet C10 1976',
      authorRole: 'PE',
      userId: 'usr-seed-002',
      thumbnailUrl: 'https://images.unsplash.com/photo-1559416523-140ddc3d238c?w=280&q=65&auto=format&fit=crop',
      mediaUrl: 'https://images.unsplash.com/photo-1559416523-140ddc3d238c?w=900&q=80',
      x: 0,
      y: 0,
      clusterKc: 1,
      controlState: 'verificado',
      belongsToAnySet: false,
      highSingularityByUnsetStatus: true,
      diffusionSettings: { visibilityScope: 'global_out_of_locality' },
      rawDimensions: { social: 0.33, tecnica: 0.99, artistica: 0.99, comercial: 0.99, cultural: 0.99, control: 0.01 },
      rawTags: [
        { termino: 'chevrolet', peso: 1.0 },
        { termino: 'c10', peso: 1.0 },
        { termino: 'camioneta', peso: 0.95 },
        { termino: 'offroad', peso: 0.9 },
        { termino: 'militar', peso: 0.9 },
        { termino: 'verde', peso: 0.85 }
      ],
      rawGeo: {
        macro: { pais: 'Estados Unidos', region: 'Texas', ciudad: 'Austin', sector: 'Rural' },
        es_espacio_publico: true
      },
      reservedData: { geoExact: null }
    },
    {
      id: 'IDU-RASCACIELOS-VERTICAL',
      iduId: 'IDU-RASCACIELOS-VERTICAL',
      title: 'Arquitectura Angular Vertical',
      authorRole: 'PE',
      userId: 'usr-seed-003',
      aspect: 0.67, baseW: 125, baseH: 186, rot: 0.05,
      thumbnailUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=280&q=65&auto=format&fit=crop',
      mediaUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=900&q=80',
      x: 0, y: 0, clusterKc: 2,
      controlState: 'verificado',
      belongsToAnySet: false,
      highSingularityByUnsetStatus: true,
      diffusionSettings: { visibilityScope: 'global_out_of_locality' },
      rawDimensions: { social: 0.30, tecnica: 0.98, artistica: 0.93, comercial: 0.88, cultural: 0.60, control: 0.01 },
      rawTags: [
        { termino: 'arquitectura', peso: 1.0 },
        { termino: 'rascacielos', peso: 0.95 },
        { termino: 'lineas', peso: 0.9 },
        { termino: 'urbano', peso: 0.85 },
        { termino: 'moderno', peso: 0.8 }
      ],
      rawGeo: { macro: { sector: 'Las Mercedes', ciudad: 'Caracas', region: 'Miranda', pais: 'Venezuela' }, es_espacio_publico: true },
      reservedData: { geoExact: null }
    },
    {
      id: 'IDU-BODEGON-FLORAL-BARROCO',
      iduId: 'IDU-BODEGON-FLORAL-BARROCO',
      title: 'Bodegón de Flores Barroco',
      authorRole: 'PP',
      userId: 'usr-seed-004',
      aspect: 0.80, baseW: 140, baseH: 175, rot: -0.06,
      thumbnailUrl: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=280&q=65&auto=format&fit=crop',
      mediaUrl: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=900&q=80',
      x: 0, y: 0, clusterKc: 1,
      controlState: 'verificado',
      belongsToAnySet: false,
      highSingularityByUnsetStatus: true,
      diffusionSettings: { visibilityScope: 'global_out_of_locality' },
      rawDimensions: { social: 0.75, tecnica: 0.96, artistica: 0.99, comercial: 0.50, cultural: 0.98, control: 0.01 },
      rawTags: [
        { termino: 'arte', peso: 1.0 },
        { termino: 'flores', peso: 0.95 },
        { termino: 'bodegon', peso: 0.9 },
        { termino: 'pintura', peso: 0.85 },
        { termino: 'clasico', peso: 0.8 },
        { termino: 'cultural', peso: 0.85 }
      ],
      rawGeo: { macro: { sector: 'Museo del Prado', ciudad: 'Madrid', region: 'Madrid', pais: 'España' }, es_espacio_publico: true },
      reservedData: { geoExact: null }
    },
    {
      id: 'IDU-CAMARO-BLUE-DESERT',
      iduId: 'IDU-CAMARO-BLUE-DESERT',
      title: 'Chevrolet Camaro SS Azul',
      authorRole: 'PP',
      userId: 'usr-seed-005',
      aspect: 1.35, baseW: 195, baseH: 144, rot: 0.02,
      thumbnailUrl: 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=280&q=65&auto=format&fit=crop',
      mediaUrl: 'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=900&q=80',
      x: 0, y: 0, clusterKc: 2,
      controlState: 'verificado',
      belongsToAnySet: false,
      highSingularityByUnsetStatus: true,
      diffusionSettings: { visibilityScope: 'global_out_of_locality' },
      rawDimensions: { social: 0.55, tecnica: 0.98, artistica: 0.94, comercial: 0.98, cultural: 0.70, control: 0.01 },
      rawTags: [
        { termino: 'deportivo', peso: 1.0 },
        { termino: 'azul', peso: 0.9 },
        { termino: 'velocidad', peso: 0.85 },
        { termino: 'clasico', peso: 0.85 },
        { termino: 'carretera', peso: 0.8 }
      ],
      rawGeo: { macro: { sector: 'Mojave', ciudad: 'Barstow', region: 'California', pais: 'Estados Unidos' }, es_espacio_publico: true },
      reservedData: { geoExact: null }
    },
    {
      id: 'IDU-CASTILLO-NIEBLA-HIST',
      iduId: 'IDU-CASTILLO-NIEBLA-HIST',
      title: 'Fortaleza Medieval en la Niebla',
      authorRole: 'PE',
      userId: 'usr-seed-006',
      aspect: 1.25, baseW: 180, baseH: 144, rot: -0.03,
      thumbnailUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=280&q=65&auto=format&fit=crop',
      mediaUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=900&q=80',
      x: 0, y: 0, clusterKc: 1,
      controlState: 'verificado',
      belongsToAnySet: false,
      highSingularityByUnsetStatus: true,
      diffusionSettings: { visibilityScope: 'global_out_of_locality' },
      rawDimensions: { social: 0.80, tecnica: 0.92, artistica: 0.97, comercial: 0.35, cultural: 0.99, control: 0.01 },
      rawTags: [
        { termino: 'castillo', peso: 1.0 },
        { termino: 'niebla', peso: 0.9 },
        { termino: 'historia', peso: 0.9 },
        { termino: 'arquitectura', peso: 0.85 },
        { termino: 'patrimonio', peso: 0.85 }
      ],
      rawGeo: { macro: { sector: 'Tierras Altas', ciudad: 'Inverness', region: 'Escocia', pais: 'Reino Unido' }, es_espacio_publico: true },
      reservedData: { geoExact: null }
    },
    {
      id: 'IDU-BODEGA-LOGISTICA-IND',
      iduId: 'IDU-BODEGA-LOGISTICA-IND',
      title: 'Centro de Carga y Logística',
      authorRole: 'PI',
      userId: 'usr-seed-007',
      aspect: 1.40, baseW: 195, baseH: 139, rot: 0.04,
      thumbnailUrl: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=280&q=65&auto=format&fit=crop',
      mediaUrl: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=900&q=80',
      x: 0, y: 0, clusterKc: 12,
      controlState: 'verificado',
      belongsToAnySet: false,
      highSingularityByUnsetStatus: true,
      diffusionSettings: { visibilityScope: 'global_out_of_locality' },
      rawDimensions: { social: 0.20, tecnica: 0.85, artistica: 0.40, comercial: 0.95, cultural: 0.30, control: 0.01 },
      rawTags: [
        { termino: 'industria', peso: 1.0 },
        { termino: 'almacen', peso: 0.9 },
        { termino: 'trabajo', peso: 0.85 },
        { termino: 'logistica', peso: 0.85 }
      ],
      rawGeo: { macro: { sector: 'Puerto Cabello', ciudad: 'Carabobo', region: 'Central', pais: 'Venezuela' }, es_espacio_publico: true },
      reservedData: { geoExact: null }
    },
    {
      id: 'IDU-LAMBORGHINI-YELLOW',
      iduId: 'IDU-LAMBORGHINI-YELLOW',
      title: 'Superdeportivo Amarillo Urbano',
      authorRole: 'PP',
      userId: 'usr-seed-008',
      aspect: 1.35, baseW: 190, baseH: 140, rot: -0.05,
      thumbnailUrl: 'https://images.unsplash.com/photo-1544829099-b9a0c07fad1a?w=280&q=65&auto=format&fit=crop',
      mediaUrl: 'https://images.unsplash.com/photo-1544829099-b9a0c07fad1a?w=900&q=80',
      x: 0, y: 0, clusterKc: 3,
      controlState: 'verificado',
      belongsToAnySet: false,
      highSingularityByUnsetStatus: true,
      diffusionSettings: { visibilityScope: 'global_out_of_locality' },
      rawDimensions: { social: 0.60, tecnica: 0.99, artistica: 0.95, comercial: 0.99, cultural: 0.45, control: 0.01 },
      rawTags: [
        { termino: 'superdeportivo', peso: 1.0 },
        { termino: 'amarillo', peso: 0.9 },
        { termino: 'lujo', peso: 0.9 },
        { termino: 'velocidad', peso: 0.85 },
        { termino: 'urbano', peso: 0.8 }
      ],
      rawGeo: { macro: { sector: 'Chacao', ciudad: 'Caracas', region: 'Miranda', pais: 'Venezuela' }, es_espacio_publico: true },
      reservedData: { geoExact: null }
    },
    {
      id: 'IDU-PAISAJE-LAGO-PINOS',
      iduId: 'IDU-PAISAJE-LAGO-PINOS',
      title: 'Amanecer en el Valle Lacustre',
      authorRole: 'PE',
      userId: 'usr-seed-009',
      aspect: 1.48, baseW: 205, baseH: 138, rot: 0.03,
      thumbnailUrl: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=280&q=65&auto=format&fit=crop',
      mediaUrl: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=900&q=80',
      x: 0, y: 0, clusterKc: 2,
      controlState: 'verificado',
      belongsToAnySet: false,
      highSingularityByUnsetStatus: true,
      diffusionSettings: { visibilityScope: 'global_out_of_locality' },
      rawDimensions: { social: 0.45, tecnica: 0.94, artistica: 0.98, comercial: 0.30, cultural: 0.85, control: 0.01 },
      rawTags: [
        { termino: 'naturaleza', peso: 1.0 },
        { termino: 'bosque', peso: 0.9 },
        { termino: 'lago', peso: 0.9 },
        { termino: 'amanecer', peso: 0.85 },
        { termino: 'niebla', peso: 0.8 }
      ],
      rawGeo: { macro: { sector: 'Mérida', ciudad: 'Mérida', region: 'Los Andes', pais: 'Venezuela' }, es_espacio_publico: true },
      reservedData: { geoExact: null }
    }
  ];

  return {
    config,
    masterSchema,
    maxAtomicTagsPerIdu,
    setMatchThreshold,
    activeUsers: 1200,
    commercialUsers: 85,
    processedIdempotencyKeys: new Map(),
    auditLogs: [],
    sets: [...masterSchema.collectionsAndSets],
    atlasCollections: [
      {
        id: 'cc-arquitectura-urbana',
        type: 'CC',
        title: 'CC · Geometrías Urbanas',
        curatorRole: 'PE',
        curatorName: 'Curaduría PE',
        description: 'Colección colectiva de arquitectura, rascacielos y líneas urbanas.',
        tags: ['arquitectura', 'rascacielos', 'urbano', 'moderno'],
        macro: { ciudad: 'Caracas', pais: 'Venezuela', lat: 10.489, lng: -66.885 }
      },
      {
        id: 'cc-patrimonio-historia',
        type: 'CC',
        title: 'CC · Memoria y Patrimonio',
        curatorRole: 'PP',
        curatorName: 'Archivo PP',
        description: 'Obras culturales, castillos, bodegones y registros históricos reales.',
        tags: ['patrimonio', 'historia', 'castillo', 'arte', 'cultural'],
        macro: { ciudad: 'Madrid', pais: 'España', lat: 40.4168, lng: -3.7038 }
      }
    ],
    atlasEvents: [
      {
        id: 'evt-concurso-andes-01',
        kind: 'Concurso',
        organizerRole: 'PE',
        title: 'Concurso · Paisaje Real de Altura',
        description: 'Convocatoria abierta para UF de montaña, niebla y amaneceres sin edición IA.',
        reward: '500 JPK + Sello Curador PE',
        tags: ['naturaleza', 'montana', 'niebla', 'amanecer', 'lago'],
        macro: { ciudad: 'Mérida', pais: 'Venezuela', lat: 8.5897, lng: -71.1561 }
      },
      {
        id: 'evt-invitacion-clasicos-02',
        kind: 'Invitación',
        organizerRole: 'PP',
        title: 'Invitación PP · Motores y Oficio',
        description: 'Documentación comercial de vehículos clásicos, todoterreno y logística real.',
        reward: 'Licenciamiento prioritario PP',
        tags: ['camioneta', 'deportivo', 'clasico', 'offroad', 'logistica'],
        macro: { ciudad: 'Austin', pais: 'Estados Unidos', lat: 30.2672, lng: -97.7431 }
      },
      {
        id: 'evt-encuentro-caracas-03',
        kind: 'Evento',
        organizerRole: 'PE',
        title: 'Evento Fotográfico · Luz de Ciudad',
        description: 'Recorrido presencial para capturar arquitectura y vida urbana real.',
        reward: 'Inclusión en CC destacada',
        tags: ['urbano', 'arquitectura', 'superdeportivo', 'calle'],
        macro: { ciudad: 'Caracas', pais: 'Venezuela', lat: 10.495, lng: -66.855 }
      }
    ],
    items: [...persistedUserItems, ...baseSeeds, ...schemaItems],
    vaultFilePath
  };
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Idempotency-Key'
  });
  res.end(JSON.stringify(payload));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 1_000_000) {
        reject(new Error('Payload demasiado grande'));
      }
    });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('JSON inválido'));
      }
    });
    req.on('error', reject);
  });
}

export function serializePublicItem(item, state) {
  const maxTags = state.maxAtomicTagsPerIdu || 180;
  const controlState = item.controlState || item.publicData?.control?.state || 'verificado';
  const tags = normalizeWeightedTags(item.rawTags, maxTags);
  const evalResult = evaluateDimensions(item.rawDimensions, tags, state.config, {
    maxAtomicTagsPerIdu: maxTags,
    controlState
  });
  const pricing = computeLicensePrices(
    {
      omega: evalResult.omega,
      available: evalResult.available,
      clusterKc: item.clusterKc,
      activeUsers: state.activeUsers,
      totalImages: state.totalImages ?? state.items.length,
      commercialUsers: state.commercialUsers
    },
    state.config
  );

  const isVerified = controlState === 'verificado';
  const belongsToAnySet = Boolean(item.belongsToAnySet);
  const geoSanitized = sanitizePublicGeography(item.rawGeo);

  return {
    id: item.id,
    iduId: item.iduId || item.id,
    collectionId: item.collectionId || null,
    setId: item.setId || null,
    ruleSetVersion: item.ruleSetVersion || state.masterSchema.ruleSetVersion,
    title: controlState === 'retirado_anonimizado' ? 'IDU Retirado (Anonimizado)' : item.title,
    authorRole: item.authorRole,
    isUserUpload: Boolean(item.isUserUpload),
    sourceSignature: item.sourceSignature || null,
    thumbnailUrl: isVerified && !String(item.thumbnailUrl || '').startsWith('blob:') ? item.thumbnailUrl : null,
    x: item.x,
    y: item.y,
    aspect: item.aspect || 1.33,
    baseW: item.baseW || 185,
    baseH: item.baseH || 140,
    rot: item.rot ?? 0,
    clusterKc: item.clusterKc ?? 1,
    available: pricing.available,
    blockedReason: evalResult.blockedReason,
    omega: evalResult.omega,
    technicalCapApplied: Boolean(evalResult.technicalCapApplied),
    technicalBreakdown: item.technicalBreakdown || null,
    dimensions: evalResult.dimensions,
    tags,
    atomicTagsCount: item.atomicTagsCount ?? tags.length,
    geografia: geoSanitized,
    publicData: {
      geoMacro: item.rawGeo?.label || geoSanitized.macro,
      belongsToAnySet,
      highSingularityByUnsetStatus: !belongsToAnySet,
      control: {
        symbol: CONTROL_SYMBOL,
        state: controlState
      },
      binaryPublicAccess: isVerified,
      atomicTagsCount: item.atomicTagsCount ?? tags.length,
      atomicTagsByDimension: item.atomicTagsByDimension || {},
      scores: evalResult.dimensions
    },
    reservedData: {
      geoExact: null
    },
    jpk: pricing.jpk ?? 0,
    vfUsd: pricing.vfUsd ?? 0,
    baseVfUsd: pricing.baseVfUsd ?? 0,
    licenses: pricing.licenses
  };
}

export function createSovereignServer(customSchemaPath, options = {}) {
  const state = createInitialServerState(customSchemaPath, options);

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      return sendJson(res, 204, {});
    }

    const port = Number(process.env.PORT || 3000);
    const url = new URL(req.url, `http://localhost:${port}`);

    try {
      if (req.method === 'GET' && url.pathname === '/api/health') {
        return sendJson(res, 200, {
          success: true,
          status: 'ok',
          version: state.masterSchema.ruleSetVersion,
          maxAtomicTagsPerIdu: state.maxAtomicTagsPerIdu
        });
      }

      if (req.method === 'GET' && url.pathname === '/api/feed') {
        const viewer = {
          sector: url.searchParams.get('sector') || null
        };
        const items = state.items
          .filter(it => (it.controlState || 'verificado') !== 'cuarentena_judicial')
          .filter(it => matchesDiffusionScope(it, viewer))
          .map(it => serializePublicItem(it, state));
        return sendJson(res, 200, { success: true, items });
      }

      if (req.method === 'GET' && url.pathname === '/api/atlas') {
        return sendJson(res, 200, {
          success: true,
          collections: state.atlasCollections,
          events: state.atlasEvents,
          reservedData: { geoExact: null }
        });
      }

      if (req.method === 'POST' && url.pathname === '/api/atlas/events') {
        const body = await readBody(req);
        const role = ['PE', 'PP'].includes(body.organizerRole) ? body.organizerRole : null;
        if (!role) {
          return sendJson(res, 403, { success: false, error: 'Solo perfiles PE o PP pueden instalar eventos en el Atlas' });
        }
        const title = String(body.title || '').trim().slice(0, 80);
        if (!title) {
          return sendJson(res, 400, { success: false, error: 'Falta el título del evento o concurso' });
        }
        const lat = Number(body.lat);
        const lng = Number(body.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          return sendJson(res, 400, { success: false, error: 'Coordenadas macro inválidas' });
        }
        const newEvent = {
          id: `evt-${crypto.randomBytes(4).toString('hex')}`,
          kind: ['Evento', 'Concurso', 'Invitación'].includes(body.kind) ? body.kind : 'Evento',
          organizerRole: role,
          title,
          description: String(body.description || 'Convocatoria abierta en el Atlas Fotográfico').slice(0, 180),
          reward: String(body.reward || 'Visibilidad en CC y JPK').slice(0, 80),
          tags: Array.isArray(body.tags) && body.tags.length > 0 ? body.tags.slice(0, 8) : ['atlas', 'fotografia'],
          macro: {
            ciudad: String(body.ciudad || 'Zona macro'),
            pais: String(body.pais || ''),
            lat: Math.round(lat * 100) / 100,
            lng: Math.round(lng * 100) / 100
          }
        };
        state.atlasEvents.unshift(newEvent);
        return sendJson(res, 200, { success: true, event: newEvent });
      }

      if (req.method === 'POST' && url.pathname === '/api/ingest/evaluate') {
        const body = await readBody(req);

        // Compuerta previa (consentimiento adulto + tolerancia cero)
        const gatePayload = {
          ...body,
          adultLegalConsentConfirmed: body.adultLegalConsentConfirmed ?? (body.strictCompliance ? false : true)
        };
        const gate = runPreIngestGate(gatePayload, state.masterSchema.moderationPolicy);
        if (gate.auditLog) {
          state.auditLogs.push(gate.auditLog);
        }

        if (!gate.allowed && gate.controlState === 'cuarentena_judicial') {
          return sendJson(res, 403, {
            success: false,
            error: gate.reason,
            control: { symbol: CONTROL_SYMBOL, state: 'cuarentena_judicial' },
            reservedData: { geoExact: null },
            auditLog: gate.auditLog
          });
        }

        if (!gate.allowed) {
          return sendJson(res, 400, {
            success: false,
            error: gate.reason,
            auditLog: gate.auditLog
          });
        }

        // Validación estricta del tope de 180 etiquetas atómicas
        let tags = [];
        let atomicTagsByDimension = body.atomicTagsByDimension || {};
        let computedScores = body.dimensions || {};

        if (body.atomicTagsByDimension && typeof body.atomicTagsByDimension === 'object') {
          const dimCheck = collectAtomicTagsByDimension(
            body.atomicTagsByDimension,
            state.maxAtomicTagsPerIdu,
            { strict: true }
          );
          if (!dimCheck.valid) {
            return sendJson(res, 400, {
              success: false,
              error: dimCheck.error,
              maxAtomicTagsPerIdu: state.maxAtomicTagsPerIdu,
              receivedUniqueTags: dimCheck.totalUniqueCount
            });
          }
          atomicTagsByDimension = dimCheck.atomicTagsByDimension;
          const weightHint = new Map();
          if (Array.isArray(body.tags)) {
            for (const rt of enforceMaxAtomicTags(body.tags, state.maxAtomicTagsPerIdu).tags) {
              weightHint.set(rt.termino, rt.peso);
            }
          }
          tags = dimCheck.uniqueTags.map((t) => ({
            termino: t,
            peso: weightHint.get(t) ?? 0.65
          }));
          tags.sort((a, b) => b.peso - a.peso);

          const kComputed = computeDimensionalScoresFromK(atomicTagsByDimension, state.masterSchema.calibrationConfig);
          if (!body.dimensions) {
            computedScores = kComputed;
          } else if (Number.isFinite(Number(body.dimensions.tecnica))) {
            computedScores = {
              ...kComputed,
              ...body.dimensions,
              tecnica: Number(body.dimensions.tecnica)
            };
          }
        } else {
          const tagCheck = enforceMaxAtomicTags(body.tags, state.maxAtomicTagsPerIdu, { strict: true });
          if (!tagCheck.valid) {
            return sendJson(res, 400, {
              success: false,
              error: tagCheck.error,
              maxAtomicTagsPerIdu: state.maxAtomicTagsPerIdu,
              receivedUniqueTags: tagCheck.rawCount
            });
          }
          tags = tagCheck.tags;
        }

        const evalResult = evaluateDimensions(computedScores, tags, state.config, {
          maxAtomicTagsPerIdu: state.maxAtomicTagsPerIdu,
          controlState: gate.controlState
        });

        const setEval = evaluateSetAndSingularity(
          tags.map(t => t.termino),
          state.sets,
          state.setMatchThreshold
        );

        const pricing = computeLicensePrices(
          {
            omega: evalResult.omega,
            available: evalResult.available,
            clusterKc: body.clusterKc || 1,
            activeUsers: state.activeUsers,
            totalImages: state.totalImages ?? state.items.length,
            commercialUsers: state.commercialUsers
          },
          state.config
        );

        const newId = `idu-${crypto.randomBytes(4).toString('hex')}`;
        const record = {
          id: newId,
          iduId: newId,
          collectionId: body.collectionId || null,
          setId: setEval.matchedSetId,
          ruleSetVersion: state.masterSchema.ruleSetVersion,
          title: typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 80) : 'IDU Evaluado',
          authorRole: ['PI', 'PE', 'PP'].includes(body.authorRole) ? body.authorRole : 'PI',
          userId: body.userProfileId || 'usr-anonymous',
          thumbnailUrl: typeof body.thumbnailUrl === 'string' && !body.thumbnailUrl.startsWith('blob:') ? body.thumbnailUrl : '',
          aspect: Number(body.aspect) || 1.33,
          baseW: Number(body.baseW) || 185,
          baseH: Number(body.baseH) || 140,
          x: Number(body.x) || 0,
          y: Number(body.y) || 0,
          clusterKc: Math.max(1, Number(body.clusterKc) || 1),
          rawDimensions: evalResult.dimensions,
          rawTags: tags,
          atomicTagsByDimension,
          atomicTagsCount: tags.length,
          belongsToAnySet: setEval.belongsToAnySet,
          highSingularityByUnsetStatus: setEval.highSingularityByUnsetStatus,
          controlState: gate.controlState,
          diffusionSettings: body.diffusionSettings || { visibilityScope: 'global_out_of_locality' },
          rawGeo: body.geografia || {},
          sourceSignature: typeof body.sourceSignature === 'string' ? body.sourceSignature : null,
          technicalBreakdown: body.technicalBreakdown && typeof body.technicalBreakdown === 'object' ? body.technicalBreakdown : null,
          reservedData: { geoExact: null },
          isUserUpload: true
        };

        if (pricing.available) {
          state.items.unshift(record);
          savePersistedUserItems(state.vaultFilePath, state.items);
        }

        return sendJson(res, 200, {
          success: true,
          item: serializePublicItem(record, state)
        });
      }

      if (req.method === 'POST' && url.pathname === '/api/gallery/clear') {
        state.items = state.items.filter((it) => !it.isUserUpload);
        savePersistedUserItems(state.vaultFilePath, state.items);
        return sendJson(res, 200, { success: true, cleared: true });
      }

      if (req.method === 'POST' && url.pathname === '/api/gallery/technical') {
        const body = await readBody(req);
        const target = state.items.find((i) => i.id === body.iduId || i.iduId === body.iduId);
        if (!target) {
          return sendJson(res, 404, { success: false, error: 'IDU no encontrado' });
        }
        const tech = Number(body.tecnica);
        if (Number.isFinite(tech)) {
          target.rawDimensions = {
            ...(target.rawDimensions || {}),
            tecnica: Number(Math.max(0, Math.min(1, tech)).toFixed(2))
          };
        }
        if (body.technicalBreakdown && typeof body.technicalBreakdown === 'object') {
          target.technicalBreakdown = body.technicalBreakdown;
        }
        savePersistedUserItems(state.vaultFilePath, state.items);
        return sendJson(res, 200, { success: true, item: serializePublicItem(target, state) });
      }

      if (req.method === 'POST' && url.pathname === '/api/gallery/geo') {
        const body = await readBody(req);
        const target = state.items.find((i) => i.id === body.iduId || i.iduId === body.iduId);
        if (!target) {
          return sendJson(res, 404, { success: false, error: 'IDU no encontrado' });
        }
        if (body.geografia && typeof body.geografia === 'object') {
          target.rawGeo = body.geografia;
        }
        if (Array.isArray(body.geoTerms) && body.geoTerms.length > 0) {
          const geoNorm = enforceMaxAtomicTags(
            body.geoTerms.map((t) => ({ termino: t, peso: 0.72 })),
            state.maxAtomicTagsPerIdu
          ).tags;
          const existing = Array.isArray(target.rawTags) ? target.rawTags : [];
          const merged = enforceMaxAtomicTags([...existing, ...geoNorm], state.maxAtomicTagsPerIdu).tags;
          target.rawTags = merged;
          if (target.atomicTagsByDimension && typeof target.atomicTagsByDimension === 'object') {
            const curCult = Array.isArray(target.atomicTagsByDimension.cultural) ? target.atomicTagsByDimension.cultural : [];
            const cultSet = new Set(curCult);
            for (const g of geoNorm) cultSet.add(g.termino);
            target.atomicTagsByDimension.cultural = Array.from(cultSet);
            const dimScores = computeDimensionalScoresFromK(target.atomicTagsByDimension, state.masterSchema.calibrationConfig);
            target.rawDimensions = {
              ...(target.rawDimensions || {}),
              cultural: Math.max(Number(target.rawDimensions?.cultural || 0), dimScores.cultural || 0)
            };
          }
          target.atomicTagsCount = Math.max(Number(target.atomicTagsCount || 0), target.rawTags.length);
        }
        savePersistedUserItems(state.vaultFilePath, state.items);
        return sendJson(res, 200, { success: true, item: serializePublicItem(target, state) });
      }

      if (req.method === 'POST' && url.pathname === '/api/gallery/tags') {
        return sendJson(res, 403, {
          success: false,
          error: 'Las etiquetas estructuradas del IDU son inmutables para evitar manipulación de búsqueda'
        });
      }

      if (req.method === 'POST' && url.pathname === '/api/control/transition') {
        const body = await readBody(req);
        if (!CONTROL_STATES.includes(body.targetState)) {
          return sendJson(res, 400, { success: false, error: 'Estado de control (&) inválido' });
        }

        const idx = state.items.findIndex(i => i.id === body.iduId || i.iduId === body.iduId);
        if (idx === -1) {
          return sendJson(res, 404, { success: false, error: 'IDU no encontrado' });
        }

        const { record: updated, auditLog } = applyControlIntegrityState(state.items[idx], body.targetState, {
          triggerSource: body.triggerSource || 'api_control_transition',
          ruleSetVersion: state.masterSchema.ruleSetVersion
        });

        updated.controlState = updated.publicData.control.state;
        state.items[idx] = updated;
        state.auditLogs.push(auditLog);

        return sendJson(res, 200, {
          success: true,
          item: serializePublicItem(updated, state),
          auditLog
        });
      }

      if (req.method === 'POST' && url.pathname === '/api/enterprise/research-studio') {
        const body = await readBody(req);
        const studioRecords = state.items.map(it => serializePublicItem(it, state));
        const result = executeResearchStudioQuery(studioRecords, body, state.masterSchema.researchStudio);
        if (result.auditLog) {
          state.auditLogs.push(result.auditLog);
        }
        return sendJson(res, result.statusCode || 200, result);
      }

      if (req.method === 'POST' && url.pathname === '/api/licenses/quote') {
        const body = await readBody(req);
        const target = state.items.find((i) => i.id === body.iduId || i.iduId === body.iduId);
        if (!target) {
          return sendJson(res, 404, { success: false, error: 'IDU no encontrado' });
        }
        const serialized = serializePublicItem(target, state);
        const licenseType = body.licenseType || 'contemplativa';
        const selected = serialized.licenses[licenseType];

        if (!serialized.available || !selected) {
          return sendJson(res, 400, { success: false, error: 'Licencia no disponible para este archivo' });
        }

        return sendJson(res, 200, {
          success: true,
          iduId: serialized.id,
          licenseType,
          amountUsd: selected.priceUsd,
          reservedData: { geoExact: null }
        });
      }

      if (req.method === 'POST' && url.pathname === '/api/payments/confirm') {
        const idempotencyKey = req.headers['x-idempotency-key'];
        if (!idempotencyKey || typeof idempotencyKey !== 'string') {
          return sendJson(res, 400, { success: false, error: 'Falta cabecera X-Idempotency-Key' });
        }

        if (state.processedIdempotencyKeys.has(idempotencyKey)) {
          return sendJson(res, 200, {
            success: true,
            idempotentReplay: true,
            receipt: state.processedIdempotencyKeys.get(idempotencyKey)
          });
        }

        const body = await readBody(req);
        const target = state.items.find((i) => i.id === body.iduId || i.iduId === body.iduId);
        if (!target) {
          return sendJson(res, 404, { success: false, error: 'IDU no encontrado' });
        }

        const serialized = serializePublicItem(target, state);
        const licenseType = body.licenseType || 'contemplativa';
        const selected = serialized.licenses[licenseType];
        if (!serialized.available || !selected) {
          return sendJson(res, 400, { success: false, error: 'Archivo no disponible para liquidación' });
        }

        const receipt = {
          receiptId: `tx_${crypto.randomUUID()}`,
          iduId: serialized.id,
          licenseType,
          currency: body.currency === 'USDC' ? 'USDC' : 'USDT',
          chargedAmountUsd: selected.priceUsd,
          status: 'confirmed',
          reservedData: { geoExact: null },
          timestamp: new Date().toISOString()
        };

        state.processedIdempotencyKeys.set(idempotencyKey, receipt);
        return sendJson(res, 200, { success: true, receipt });
      }

      if (req.method === 'GET' && url.pathname === '/api/ufi/feed') {
        if (!state.ufiFichas) state.ufiFichas = new Map();
        const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 250));
        const items = Array.from(state.ufiFichas.values()).slice(0, limit);
        const uniqueNodes = new Set(items.map((x) => x.nodeId).filter(Boolean)).size;
        return sendJson(res, 200, {
          success: true,
          nodeVersion: 'ufi-index-v1',
          totalGlobalAd: state.ufiFichas.size,
          uniqueNodes,
          items
        });
      }

      if (req.method === 'POST' && url.pathname === '/api/ufi/fichas') {
        if (!state.ufiFichas) state.ufiFichas = new Map();
        const ficha = await readBody(req);
        const check = await validateSignedFichaForUfi(ficha);
        if (!check.ok) {
          return sendJson(res, 400, { success: false, error: check.reason });
        }
        const existing = state.ufiFichas.get(ficha.idu);
        if (existing && existing.nodeId !== ficha.nodeId) {
          return sendJson(res, 409, { success: false, error: 'external_copy_conflict' });
        }
        state.ufiFichas.set(ficha.idu, ficha);
        const uniqueNodes = new Set(Array.from(state.ufiFichas.values()).map((x) => x.nodeId).filter(Boolean)).size;
        return sendJson(res, 201, {
          success: true,
          idu: ficha.idu,
          totalGlobalAd: state.ufiFichas.size,
          uniqueNodes
        });
      }

      return sendJson(res, 404, { success: false, error: 'Ruta no encontrada' });
    } catch (err) {
      return sendJson(res, 500, { success: false, error: err.message || 'Error interno del servidor' });
    }
  });

  return { server, state };
}

const isDirectEntry = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectEntry) {
  const PORT = Number(process.env.PORT || 3000);
  const { server } = createSovereignServer(undefined, { persistGallery: true });
  server.listen(PORT, () => {
    console.log(`Servidor soberano Joubipick escuchando en http://localhost:${PORT}`);
  });
}
