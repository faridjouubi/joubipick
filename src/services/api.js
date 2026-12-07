/**
 * Servicio API para conexión con el servidor soberano JoubiPick v1.0.0 / v2.4
 */
export class ApiService {
  constructor(baseUrl = '') {
    this.baseUrl = baseUrl;
  }

  /**
   * Obtiene el feed público de IDUs sanitizados (reservedData.geoExact === null)
   */
  async getFeed(sector = null) {
    try {
      const qs = sector ? `?sector=${encodeURIComponent(sector)}` : '';
      const res = await fetch(`${this.baseUrl}/api/feed${qs}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.items)) {
        return data.items;
      }
    } catch {
      // Manejo de red
    }
    return null;
  }

  /**
   * Obtiene colecciones colectivas (CC) y eventos/concursos/invitaciones (PE/PP) del Atlas
   */
  async getAtlas() {
    try {
      const res = await fetch(`${this.baseUrl}/api/atlas`);
      const data = await res.json();
      if (data.success) {
        return {
          collections: Array.isArray(data.collections) ? data.collections : [],
          events: Array.isArray(data.events) ? data.events : []
        };
      }
    } catch {
      // Manejo de red
    }
    return null;
  }

  /**
   * Instala un nuevo evento, concurso o invitación en el Atlas (solo PE/PP)
   */
  async createAtlasEvent(payload) {
    try {
      const res = await fetch(`${this.baseUrl}/api/atlas/events`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      return await res.json();
    } catch {
      return { success: false, error: 'Error de conexión con el servidor' };
    }
  }

  /**
   * Envía ingesta para validación soberana (tope 180 etiquetas, pre_ingest_gate y &).
   */
  async evaluateIngest(payload) {
    try {
      const res = await fetch(`${this.baseUrl}/api/ingest/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      return await res.json();
    } catch {
      return { success: false, error: 'Error de conexión con el servidor' };
    }
  }

  /**
   * Transiciona el estado de Control / Integridad (&) de un IDU.
   */
  async transitionControlState(iduId, targetState, triggerSource = 'client_request') {
    try {
      const res = await fetch(`${this.baseUrl}/api/control/transition`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ iduId, targetState, triggerSource })
      });
      return await res.json();
    } catch {
      return { success: false, error: 'Error de conexión con el servidor' };
    }
  }

  /**
   * Consulta el módulo privado Enterprise & Research Studio (/api/enterprise/research-studio).
   */
  async queryResearchStudio({ role, presetId = null, atomicTags = null, kAnonymityMinBucket = 5 }) {
    try {
      const res = await fetch(`${this.baseUrl}/api/enterprise/research-studio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, presetId, atomicTags, kAnonymityMinBucket })
      });
      return await res.json();
    } catch {
      return { success: false, error: 'Error de conexión con el servidor' };
    }
  }

  /**
   * Solicita cotización de licencia sin exponer fórmulas ni porcentajes
   */
  async quoteLicense(iduId, licenseType = 'total') {
    try {
      const res = await fetch(`${this.baseUrl}/api/licenses/quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ iduId, licenseType })
      });
      return await res.json();
    } catch {
      return { success: false, error: 'Error de conexión con el servidor' };
    }
  }

  /**
   * Confirma liquidación de pago en USDT/USDC con idempotencia
   */
  async confirmPayment(iduId, licenseType = 'total', currency = 'USDT') {
    const suffix =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
    const idempotencyKey = `tx_${Date.now()}_${suffix}`;
    try {
      const res = await fetch(`${this.baseUrl}/api/payments/confirm`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': idempotencyKey
        },
        body: JSON.stringify({ iduId, licenseType, currency })
      });
      return await res.json();
    } catch {
      return { success: false, error: 'El servidor no respondió para confirmar el pago' };
    }
  }

  /**
   * Actualiza ponderación técnica (POND/) y desglose objetivo en servidor
   */
  async updateIduTechnical(iduId, tecnica, technicalBreakdown = null) {
    try {
      const res = await fetch(`${this.baseUrl}/api/gallery/technical`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ iduId, tecnica, technicalBreakdown })
      });
      return await res.json();
    } catch {
      return { success: false, error: 'Error de conexión con el servidor' };
    }
  }

  /**
   * Asigna ubicación relativa (geoMacro) y términos geográficos sin exponer geoExact
   */
  async updateIduRelativeGeo(iduId, geografia, geoTerms = []) {
    try {
      const res = await fetch(`${this.baseUrl}/api/gallery/geo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ iduId, geografia, geoTerms })
      });
      return await res.json();
    } catch {
      return { success: false, error: 'Error de conexión con el servidor' };
    }
  }

  /**
   * Limpia el lote de fotos de prueba del usuario guardado en el servidor
   */
  async clearUserGallery() {
    try {
      const res = await fetch(`${this.baseUrl}/api/gallery/clear`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}'
      });
      return await res.json();
    } catch {
      return { success: false, error: 'Error de conexión con el servidor' };
    }
  }
}

export const apiService = new ApiService();
