/**
 * Modelo de IDU alineado al esquema maestro JoubiPick v1.0.0
 */
export const MAX_ATOMIC_TAGS_PER_IDU = 180;
export const CONTROL_STATES = Object.freeze([
  'verificado',
  'retirado_anonimizado',
  'cuarentena_judicial'
]);

export const DIMENSIONAL_THRESHOLDS_K = Object.freeze({
  social: 42,
  tecnica: 30,
  artistica: 24,
  comercial: 22,
  cultural: 20
});

export class IDU {
  /**
   * @param {Object} data
   */
  constructor(data = {}) {
    this.id = data.iduId || data.id || '';
    this.iduId = this.id;
    this.collectionId = data.collectionId || null;
    this.setId = data.setId || null;
    this.ruleSetVersion = data.ruleSetVersion || 'v1.0.0';
    this.authorId = data.authorId || 'did:joubi:anonymous';
    this.authorRole = data.authorRole || 'PI';
    this.isUserUpload = Boolean(data.isUserUpload);
    this.sourceSignature = data.sourceSignature || null;

    const rawControlState =
      data.publicData?.control?.state ||
      data.control?.state ||
      data.controlState ||
      'verificado';
    this.controlState = CONTROL_STATES.includes(rawControlState) ? rawControlState : 'verificado';
    this.control = { symbol: '&', state: this.controlState };

    const binaryAllowed = this.controlState === 'verificado';
    this.mediaUrl = binaryAllowed ? (data.mediaUrl || '') : null;
    this.thumbnailUrl = binaryAllowed ? (data.thumbnailUrl || data.mediaUrl || '') : null;
    this.title = this.controlState === 'retirado_anonimizado'
      ? 'IDU Retirado (Anonimizado)'
      : (data.title || data.sourceMetadata?.originalFilename || data.observacion?.descripcion_literal?.slice(0, 40) || 'IDU Fotográfico');

    const srcScores = data.publicData?.scores || data.dimensions || data.dimensiones || {};
    // 5 POND positivas + OPOND (penalización). `control` es el nombre interno de OPOND.
    this.dimensions = {
      social: srcScores.social ?? 0,
      tecnica: srcScores.tecnica ?? 0.5,
      artistica: srcScores.artistica ?? 0.5,
      comercial: srcScores.comercial ?? 0,
      cultural: srcScores.cultural ?? 0,
      control: srcScores.control ?? srcScores.opond ?? srcScores.otra ?? (binaryAllowed ? 0 : 1)
    };

    // Etiquetas atómicas ponderadas con tope maxAtomicTagsPerIdu (180)
    this.tags = this.extractWeightedTags(data).slice(0, MAX_ATOMIC_TAGS_PER_IDU);
    this.atomicTagsByDimension = data.atomicTagsByDimension || data.publicData?.atomicTagsByDimension || {};
    this.atomicTagsCount = Math.min(
      MAX_ATOMIC_TAGS_PER_IDU,
      data.publicData?.atomicTagsCount ?? data.atomicTagsCount ?? this.tags.length
    );
    this.sourceMetadata = data.sourceMetadata || null;

    // Singularidad independiente del estado de control (&)
    this.belongsToAnySet = typeof data.publicData?.belongsToAnySet === 'boolean'
      ? data.publicData.belongsToAnySet
      : Boolean(data.belongsToAnySet);
    this.highSingularityByUnsetStatus = !this.belongsToAnySet;

    // Privacidad geográfica: geoExact siempre null en cliente
    this.geografia = data.geografia || {
      macro: data.publicData?.geoMacro || {},
      es_espacio_publico: true
    };
    this.reservedData = { geoExact: null };
    this.diffusionSettings = data.diffusionSettings || { visibilityScope: 'global_out_of_locality' };

    this.omega = data.omega ?? 0.5;
    this.technicalCapApplied = Boolean(data.technicalCapApplied);
    this.technicalBreakdown = data.technicalBreakdown || null;
    this.compositionMetrics = data.compositionMetrics || null;
    this.jpk = data.jpk ?? null;
    this.vfUsd = data.vfUsd ?? null;
    this.baseVfUsd = data.baseVfUsd ?? null;
    this.licenses = data.licenses || null;
    this.priceUSDT = data.priceUSDT || this.vfUsd || 2.0;
    this.available = binaryAllowed && data.available !== false && this.dimensions.control <= 0.5 && Number(this.omega) > 0;
    this.metaVersion = Number(data.metaVersion || 0);
    this.isGlobalUfi = Boolean(data.isGlobalUfi);
    this.nodeId = data.nodeId || data.ownerId || null;
    this.ownerId = data.ownerId || data.nodeId || null;
    this.fileHash = data.fileHash || data.sourceMetadata?.fileHash || null;
    this.referredByNodeId = data.referredByNodeId || null;
    this.license = data.license || 'Standard CC-BY-NC';
    this.x = data.x || 0;
    this.y = data.y || 0;
    const tbW = Number(data.technicalBreakdown?.width || 0);
    const tbH = Number(data.technicalBreakdown?.height || 0);
    const rawAspect = Number(data.aspect || 0);
    const explicitW = Number(data.baseW || data.w || 0);
    const explicitH = Number(data.baseH || data.h || 0);
    if (explicitW > 0 && explicitH > 0) {
      this.baseW = explicitW;
      this.baseH = explicitH;
      this.aspect = rawAspect > 0 ? rawAspect : (explicitW / explicitH);
    } else {
      const derivedRatio = (tbW > 0 && tbH > 0)
        ? (tbW / tbH)
        : (rawAspect >= 0.15 && rawAspect <= 6 ? rawAspect : (185 / 140));
      const baseArea = 185 * 140;
      this.baseW = Math.round(Math.sqrt(baseArea * derivedRatio));
      this.baseH = Math.round(this.baseW / derivedRatio);
      this.aspect = Number(derivedRatio.toFixed(3));
    }
    this.rot = data.rot ?? 0;
    this.originalidad = data.originalidad ?? 0.5;
    this.clusterKc = data.clusterKc ?? 1;
  }

  extractWeightedTags(data) {
    if (Array.isArray(data.tags)) {
      return data.tags
        .map(t => (typeof t === 'string' ? { termino: t, peso: 0.8 } : t))
        .slice(0, MAX_ATOMIC_TAGS_PER_IDU);
    }
    const byDim = data.publicData?.atomicTagsByDimension;
    if (byDim && typeof byDim === 'object') {
      const seen = new Set();
      const out = [];
      for (const list of Object.values(byDim)) {
        if (!Array.isArray(list)) continue;
        for (const term of list) {
          if (seen.has(term)) continue;
          seen.add(term);
          out.push({ termino: term, peso: 0.85 });
          if (out.length >= MAX_ATOMIC_TAGS_PER_IDU) return out;
        }
      }
      return out;
    }
    const obs = data.observacion || {};
    return [
      ...(obs.sujetos_principales || []),
      ...(obs.entorno_y_fondo || []),
      ...(obs.detalles_perifericos || [])
    ].slice(0, MAX_ATOMIC_TAGS_PER_IDU);
  }
}
