/**
 * Núcleo económico JoubiPick v3.1 — única fuente de cálculo.
 *
 * Cadena canónica:
 *   POND/OPOND → Ω (UVF) → JPK_base(Ω) → Singularidad Relativa (Kc vs N) y Dilución Ordinaria → JPK → VF en USDT → comisión dinámica → neto del autor
 *
 * Reglas:
 *  - No hay reparto fijo 85/15.
 *  - La falta de singularidad anula a cero el crecimiento sobre el valor base.
 *  - Una UF ordinaria baja de precio conforme crece el universo N (hasta el piso operativo).
 *  - El cliente nunca calcula dinero: solo muestra lo que devuelve el servidor.
 *  - Todos los parámetros viven en server/config/economics.json.
 */

const DEFAULT_VALUATION = Object.freeze({
  jpkBase: 25,
  jpkToUsdt: 1.0,
  omegaGamma: 1.5,
  excellenceMinOmega: 0.5,
  excellencePower: 1.4,
  singularity: Object.freeze({
    clusterSmoothK: 3,
    densityScale: 1000,
    rarityExponent: 0.28,
    growthWeight: 3.1,
    lackDecay: 0.25,
    maxGrowthMultiplier: 25
  }),
  dilution: Object.freeze({
    floor: 0.25,
    halfUniverse: 450000,
    universeExponent: 0.65
  }),
  market: Object.freeze({
    userWeight: 0.35,
    userHalf: 50000
  }),
  licensePhi: Object.freeze({ contemplativa: 0.005, parcial: 0.09, total: 1.0 })
});

const DEFAULT_COMMISSION = Object.freeze({
  minimumFeeUsd: 0.01,
  maxFeeShare: 0.5,
  brackets: Object.freeze([
    { upToUsd: 5, rate: 0.15 },
    { upToUsd: 25, rate: 0.1 },
    { upToUsd: 100, rate: 0.07 },
    { upToUsd: 1000, rate: 0.05 },
    { upToUsd: null, rate: 0.03 }
  ])
});

const DEFAULT_WEIGHTS = Object.freeze({
  social: 0.15,
  tecnica: 0.25,
  artistica: 0.25,
  comercial: 0.15,
  cultural: 0.2
});

export function clamp01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

export function round4(value) {
  return Math.round((Number(value) + Number.EPSILON) * 1e4) / 1e4;
}

function resolveValuationConfig(config = {}) {
  const raw = config.valuation || {};
  return {
    ...DEFAULT_VALUATION,
    ...raw,
    singularity: { ...DEFAULT_VALUATION.singularity, ...(raw.singularity || {}) },
    dilution: { ...DEFAULT_VALUATION.dilution, ...(raw.dilution || {}) },
    market: { ...DEFAULT_VALUATION.market, ...(raw.market || {}) },
    licensePhi: { ...DEFAULT_VALUATION.licensePhi, ...(raw.licensePhi || {}) }
  };
}

/* ───────────────────────────── 1. POND / OPOND / Ω ───────────────────────────── */

/**
 * POND = Σ w_i · POND_i (cinco ponderaciones positivas).
 * OPOND es una penalización: se resta, no se pondera.
 */
export function computePond(dimensions = {}, weights = DEFAULT_WEIGHTS) {
  const w = { ...DEFAULT_WEIGHTS, ...(weights || {}) };
  const d = {
    social: clamp01(dimensions.social),
    tecnica: clamp01(dimensions.tecnica),
    artistica: clamp01(dimensions.artistica),
    comercial: clamp01(dimensions.comercial),
    cultural: clamp01(dimensions.cultural)
  };
  const pond =
    w.social * d.social +
    w.tecnica * d.tecnica +
    w.artistica * d.artistica +
    w.comercial * d.comercial +
    w.cultural * d.cultural;

  return { dimensions: d, pond: round4(pond) };
}

/** Ω = POND − λ·OPOND, nunca por debajo de 0. Se expresa en UVF. */
export function computeOmega(pond, opond, config = {}) {
  const lambda = Number(config.dimensions?.controlPenaltyLambda ?? 2.0);
  const raw = Number(pond) - lambda * clamp01(opond);
  return round4(Math.max(0, raw));
}

/* ───────────────────────────── 2. JPK (unidad propia) ───────────────────────────── */

/** Valor base dimensional en JPK antes de comparar contra el universo fotográfico. */
export function computeBaseJpk(omega, config = {}) {
  const v = resolveValuationConfig(config);
  const o = clamp01(omega);
  return round4(Number(v.jpkBase) * Math.pow(o, Number(v.omegaGamma)));
}

/** Puerta de excelencia q ∈ [0, 1]: debajo de excellenceMinOmega vale 0. */
export function computeExcellenceGate(omega, config = {}) {
  const v = resolveValuationConfig(config);
  const minO = Number(v.excellenceMinOmega);
  const span = Math.max(1e-6, 1 - minO);
  const norm = Math.max(0, (clamp01(omega) - minO) / span);
  return Math.pow(norm, Number(v.excellencePower));
}

/** Escala de usuarios activos M_u ∈ [1, 1 + userWeight]. */
export function computeMarketScale(users, _images = 0, config = {}) {
  const v = resolveValuationConfig(config);
  const u = Math.max(0, Number(users) || 0);
  const uf = u > 0 ? u / (u + Number(v.market.userHalf)) : 0;
  return round4(1 + Number(v.market.userWeight) * uf);
}

/**
 * Índice relativo de singularidad frente al universo N (acotado en [0, 1] cuando se usa como indicador).
 * A mayor N/Kc, más cercano a 1; cuando E <= 1 cae hacia la falta de singularidad.
 */
export function computeSingularity(clusterKc, config = {}, totalImages = 0) {
  const v = resolveValuationConfig(config);
  const kc = Math.max(1, Number(clusterKc) || 1);
  const n = Math.max(0, Number(totalImages) || 0);
  if (n <= 0) {
    return round4(1 / (1 + (kc - 1) / 10));
  }
  const sCfg = v.singularity;
  const scarcity = n / ((kc + Number(sCfg.clusterSmoothK)) * Number(sCfg.densityScale));
  return round4(scarcity / (scarcity + 1));
}

/**
 * Calcula crecimiento por singularidad relativa en la GFU (E > 1 y calidad alta)
 * y factor de dilución para obras ordinarias conforme crece el universo N.
 */
export function computeUniverseDynamics(
  { omega, clusterKc = 1, totalImages = 0, users = 0 },
  config = {}
) {
  const v = resolveValuationConfig(config);
  const sCfg = v.singularity;
  const dCfg = v.dilution;

  const kc = Math.max(1, Number(clusterKc) || 1);
  const n = Math.max(0, Number(totalImages) || 0);
  const qualityGate = computeExcellenceGate(omega, config);
  const userScale = computeMarketScale(users, n, config);

  // Razón de escasez E: 4 de 2M pesa 4x más que 4 de 500k
  const scarcityRatio = n / ((kc + Number(sCfg.clusterSmoothK)) * Number(sCfg.densityScale));

  // Si falta singularidad (E <= 1) o calidad insuficiente (q = 0), crecimiento = 0
  const rawGrowth = scarcityRatio > 1 ? Math.pow(scarcityRatio, Number(sCfg.rarityExponent)) - 1 : 0;
  const growthFactor = Math.min(
    Number(sCfg.maxGrowthMultiplier),
    Number(sCfg.growthWeight) * qualityGate * rawGrowth * userScale
  );

  // Falta de singularidad en [0, 1]: 1 cuando E <= 1, decae al aumentar la escasez
  const lackOfScarcity = scarcityRatio >= 1 ? Math.exp(-(scarcityRatio - 1) * Number(sCfg.lackDecay)) : 1;
  const ordWeight = Math.min(1, Math.max(lackOfScarcity, 1 - qualityGate));

  // Presión competitiva por tamaño del universo N: baja el precio de fotos ordinarias hasta el piso
  const floor = clamp01(dCfg.floor);
  const univDilution =
    n > 0
      ? floor + (1 - floor) / (1 + Math.pow(n / Number(dCfg.halfUniverse), Number(dCfg.universeExponent)))
      : 1;
  const dilutionFactor = 1 - ordWeight * (1 - univDilution);

  const netMultiplier = (1 + growthFactor) * dilutionFactor;

  return {
    scarcityRatio: round4(scarcityRatio),
    qualityGate: round4(qualityGate),
    userScale,
    growthFactor: round4(growthFactor),
    dilutionFactor: round4(dilutionFactor),
    netMultiplier: round4(netMultiplier)
  };
}

/**
 * JPK = JPK_base(Ω) · (1 + G(E, Ω, U)) · F_dil(E, Ω, N)
 */
export function computeJpk(
  { omega, clusterKc = 1, totalImages = 0, users = 0, netMultiplier = null },
  config = {}
) {
  const baseJpk = computeBaseJpk(omega, config);
  const mult =
    netMultiplier != null
      ? Number(netMultiplier)
      : computeUniverseDynamics({ omega, clusterKc, totalImages, users }, config).netMultiplier;
  return round4(baseJpk * mult);
}

/** VF (Valor Fotográfico) en USDT = JPK · tipo de conversión. */
export function computePhotoValueUsd(jpk, config = {}) {
  const v = resolveValuationConfig(config);
  return round4(Number(jpk) * Number(v.jpkToUsdt));
}

/* ───────────────────────────── 3. Comisión dinámica ───────────────────────────── */

/**
 * Comisión por tramos marginales: el porcentaje efectivo baja a medida que sube
 * el ticket, sin escalones bruscos y sin reparto fijo 85/15.
 */
export function computeCommission(amountUsd, config = {}) {
  const amount = Math.max(0, Number(amountUsd) || 0);
  if (amount === 0) return 0;

  const commission = { ...DEFAULT_COMMISSION, ...(config.commission || {}) };
  const brackets = commission.brackets || DEFAULT_COMMISSION.brackets;
  const minFee = Number(commission.minimumFeeUsd) || 0;
  const maxShare = clamp01(commission.maxFeeShare ?? 0.5);

  let fee = 0;
  let lower = 0;
  for (const bracket of brackets) {
    const upper = bracket.upToUsd == null ? Infinity : Number(bracket.upToUsd);
    const span = Math.min(amount, upper) - lower;
    if (span > 0) fee += span * Number(bracket.rate);
    lower = upper;
    if (amount <= upper) break;
  }

  const bounded = Math.min(amount * maxShare, Math.max(minFee, fee));
  return round4(bounded);
}

/* ───────────────────────────── 4. Licencias y valoración completa ───────────────────────────── */

/**
 * El VF es el valor de la obra completa (licencia total). Las demás modalidades
 * son fracciones del VF, no precios independientes.
 */
export function computeLicenseTiers(photoValueUsd, config = {}) {
  const v = resolveValuationConfig(config);
  const phi = v.licensePhi;
  const tiers = {};

  for (const [tier, factor] of Object.entries(phi)) {
    const priceUsd = round4(Number(photoValueUsd) * Number(factor));
    const commissionUsd = computeCommission(priceUsd, config);
    tiers[tier] = {
      priceUsd,
      commissionUsd,
      authorReceivesUsd: round4(priceUsd - commissionUsd)
    };
  }

  return tiers;
}

/**
 * Cálculo completo y auditable de una UF.
 * Acepta Ω ya calculado o las dimensiones crudas.
 */
export function computeValuation(input = {}, config = {}) {
  const v = resolveValuationConfig(config);
  const lambda = Number(config.dimensions?.controlPenaltyLambda ?? 2.0);

  let omega = input.omega;
  let pond = input.pond;
  const opond = clamp01(input.opond ?? input.dimensions?.opond ?? input.dimensions?.control ?? input.dimensions?.otra);

  if (omega == null) {
    const computed = computePond(input.dimensions || {}, config.dimensions?.weights);
    pond = computed.pond;
    omega = round4(Math.max(0, pond - lambda * opond));
  }

  const clusterKc = Math.max(1, Number(input.clusterKc) || 1);
  const totalImages = Math.max(0, Number(input.images ?? input.totalImages) || 0);
  const users = Math.max(0, Number(input.users ?? input.activeUsers) || 0);

  const baseJpk = computeBaseJpk(omega, config);
  const baseVfUsd = computePhotoValueUsd(baseJpk, config);
  const dynamics = computeUniverseDynamics({ omega, clusterKc, totalImages, users }, config);
  const singularity = computeSingularity(clusterKc, config, totalImages);
  const jpk = round4(baseJpk * dynamics.netMultiplier);
  const vfUsd = computePhotoValueUsd(jpk, config);
  const licenses = computeLicenseTiers(vfUsd, config);
  const exclusiveSold = Boolean(input.exclusiveSold);
  const exclusiveLocked = Boolean(input.exclusiveLocked || input.hasPriorNonExclusiveSale || exclusiveSold);
  if (licenses?.total) licenses.total.available = !exclusiveLocked;
  if (licenses?.parcial) licenses.parcial.available = !exclusiveSold;
  if (licenses?.contemplativa) licenses.contemplativa.available = !exclusiveSold;

  return {
    available: input.available !== false && !exclusiveSold && omega > 0,
    exclusiveLocked,
    exclusiveSold,
    pond,
    opond,
    omega,
    baseJpk,
    baseVfUsd,
    scarcityRatio: dynamics.scarcityRatio,
    growthFactor: dynamics.growthFactor,
    dilutionFactor: dynamics.dilutionFactor,
    singularity,
    marketScale: dynamics.userScale,
    jpk,
    vfUsd,
    licenses,
    jpkToUsdt: Number(v.jpkToUsdt)
  };
}
