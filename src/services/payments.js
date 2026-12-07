/**
 * Servicio de Pasarela de Pagos (USDT / USDC).
 *
 * El reparto lo calcula SIEMPRE el servidor (server/economics.js).
 * El cliente no calcula dinero: valida el desglose recibido y lo presenta.
 * Se eliminó el reparto fijo 85/15.
 */
export class PaymentService {
  /**
   * Valida el desglose autorizado por el servidor.
   * @param {{ total?: number, authorUsd: number, commissionUsd: number }} split
   * @returns {{ total: number, authorUsd: number, commissionUsd: number }}
   */
  validateServerSplit(split) {
    const ok =
      split &&
      Number.isFinite(Number(split.authorUsd)) &&
      Number.isFinite(Number(split.commissionUsd));

    if (!ok) {
      throw new Error('El desglose debe venir calculado por el servidor (authorUsd, commissionUsd).');
    }

    const authorUsd = Number(split.authorUsd);
    const commissionUsd = Number(split.commissionUsd);
    const total = Number.isFinite(Number(split.total)) ? Number(split.total) : authorUsd + commissionUsd;

    return { total, authorUsd, commissionUsd };
  }

  /**
   * Ejecuta la transacción simulada o Web3 en USDT/USDC.
   * @param {Object} params
   * @param {string} params.iduId
   * @param {string} params.creatorAddress
   * @param {number} params.amount
   * @param {'USDT'|'USDC'} [params.currency='USDT']
   * @param {{ authorUsd: number, commissionUsd: number, total?: number }} params.split
   */
  async processPayment({ iduId, creatorAddress, amount, currency = 'USDT', split }) {
    const validated = this.validateServerSplit(split);

    if (Math.abs(validated.total - Number(amount)) > 0.01) {
      throw new Error('El monto no coincide con el desglose autorizado por el servidor.');
    }

    console.info(
      `[Pago ${currency}] IDU: ${iduId} | Total: ${validated.total} | Autor: ${validated.authorUsd} | Protocolo: ${validated.commissionUsd}`
    );

    return {
      success: true,
      transactionHash:
        '0x' +
        Array.from(crypto.getRandomValues(new Uint8Array(32)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join(''),
      split: validated
    };
  }
}

export const paymentService = new PaymentService();
