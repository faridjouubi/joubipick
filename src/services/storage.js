/**
 * Servicio de Almacenamiento y Miniaturas
 */
export class StorageService {
  constructor(cdnBaseUrl = '') {
    this.cdnBaseUrl = cdnBaseUrl;
  }

  /**
   * Obtiene la URL optimizada para lienzo según nivel de zoom / distancia
   * @param {string} rawPath
   * @param {'thumb'|'medium'|'full'} quality
   * @returns {string}
   */
  resolveUrl(rawPath, quality = 'thumb') {
    if (rawPath.startsWith('http')) return rawPath;
    return `${this.cdnBaseUrl}/${quality}/${rawPath}`;
  }
}

export const storageService = new StorageService();
