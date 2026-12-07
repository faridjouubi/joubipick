/**
 * Filtros de exploración multidimensional, control (&), singularidad y alcance territorial
 */
export class SearchFilters {
  constructor() {
    this.dimensionsMin = {
      social: 0,
      tecnica: 0,
      artistica: 0,
      comercial: 0,
      cultural: 0
    };
    this.onlyAvailable = false;
    this.controlState = 'verificado'; // verificado | retirado_anonimizado | cuarentena_judicial | null
    this.highSingularityOnly = false;
    this.visibilityScope = null;
    this.maxPrice = null;
    this.authorRole = null; // PI, PE, PP
  }

  /**
   * Verifica si un IDU cumple con los filtros activos
   * @param {import('./idu.js').IDU} idu
   * @returns {boolean}
   */
  matches(idu) {
    if (idu.controlState === 'cuarentena_judicial') return false;
    if (this.controlState && idu.controlState && idu.controlState !== this.controlState) return false;
    if (this.onlyAvailable && !idu.available) return false;
    if (this.highSingularityOnly && !idu.highSingularityByUnsetStatus) return false;
    if (this.visibilityScope && idu.diffusionSettings?.visibilityScope !== this.visibilityScope) return false;
    if (this.maxPrice !== null && idu.priceUSDT > this.maxPrice) return false;

    for (const [dim, minVal] of Object.entries(this.dimensionsMin)) {
      if ((idu.dimensions[dim] || 0) < minVal) {
        return false;
      }
    }
    return true;
  }
}
