/**
 * Modelo de CP (Colección Personal). "colper" es el nombre comercial permitido.
 */
export class Colper {
  /**
   * @param {Object} data
   * @param {string} data.id
   * @param {string} data.ownerId
   * @param {string} data.title
   * @param {string} [data.description]
   * @param {string[]} [data.iduIds=[]] - Lista de identificadores IDU incluidos
   * @param {boolean} [data.isPublic=true]
   */
  constructor({
    id,
    ownerId,
    title,
    description = '',
    iduIds = [],
    isPublic = true
  }) {
    this.id = id;
    this.ownerId = ownerId;
    this.title = title;
    this.description = description;
    this.iduIds = iduIds;
    this.isPublic = isPublic;
  }
}
