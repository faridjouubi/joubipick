/**
 * Servicio de Autenticación Anónima / Clave Pública
 */
export class AuthService {
  constructor() {
    this.currentProfile = null;
  }

  /**
   * Conectar de forma anónima con par de claves o wallet
   * @param {'PI'|'PE'|'PP'} role
   * @returns {Promise<{ profileId: string, role: string }>}
   */
  async loginAnonymous(role = 'PI') {
    const randomHex = Array.from(crypto.getRandomValues(new Uint8Array(16)))
      .map(b => b.toString(16).padStart(2, '0')).join('');
    this.currentProfile = {
      profileId: `did:joubi:${randomHex}`,
      role
    };
    return this.currentProfile;
  }

  getProfile() {
    return this.currentProfile;
  }
}

export const authService = new AuthService();
