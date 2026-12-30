/**
 * Servicio de Pasarela de Pagos Desacoplado · JoubiPick Fase 4 (USDT / USDC).
 *
 * Adaptador por defecto (Opción A): `SemiManualOnchainWorkerProvider`
 *   - Verificación on-chain $0 en Cloudflare Worker vía RPC público (Polygon / BEP-20).
 *   - Fallback semi-manual firmado por OWNER con llave ECDSA P-256.
 *   - Intercambiable en el futuro con `setPaymentProvider(provider)` sin tocar UI ni dominio.
 *
 * El reparto lo calcula SIEMPRE el servidor / motor económico.
 * `validateServerSplit()` y `processPayment()` se conservan por compatibilidad.
 */
import { getOrCreateLocalNodeIdentity } from './signedFicha.js';
import { getUfiNodeConfig } from './ufiIndex.js';
import { signGovernanceAction } from '../domain/ownerGovernance.js';
import {
  MIN_PP_TOPUP_USDT,
  DEFAULT_WITHDRAW_MIN_USDT,
  normalizeChain,
  normalizeToken,
  normalizeTxHash,
  isValidEvmAddress,
  roundMoney
} from '../domain/paymentsPolicy.js';
import { t } from '../i18n/index.js';

export const COMMERCIAL_LEDGER_KEY = 'joubipick_commercial_ledger_v1';

function canonicalStringifyNoUndef(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringifyNoUndef).join(',')}]`;
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringifyNoUndef(value[k])}`).join(',')}}`;
}

function bytesToBase64(bytes) {
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

async function signWithNodeIdentity(payloadFields = {}) {
  const identity = await getOrCreateLocalNodeIdentity();
  const payload = {
    ...payloadFields,
    nodeId: identity.nodeId,
    issuedAt: new Date().toISOString()
  };
  const privKey = await globalThis.crypto.subtle.importKey(
    'jwk',
    identity.privateKeyJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  const sigBuf = await globalThis.crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privKey,
    new TextEncoder().encode(canonicalStringifyNoUndef(payload))
  );
  return {
    payload,
    signature: bytesToBase64(new Uint8Array(sigBuf)),
    publicKeyJwk: identity.publicKeyJwk
  };
}

function syncLocalCommercialLedger(account, { deposits = [], withdrawals = [], escrows = [], history = [] } = {}) {
  if (!account || typeof localStorage === 'undefined') return;
  try {
    const prev = JSON.parse(localStorage.getItem(COMMERCIAL_LEDGER_KEY) || 'null') || {};
    const pendingOps = [
      ...(Array.isArray(deposits) ? deposits.filter((d) => d?.status === 'pending_manual').map((d) => ({
        idu: `${d.token} ${String(d.chain || '').toUpperCase()}`,
        license: t('pay.topupLabel', { usd: Number(d.declaredAmountUsd || d.amountUsd || 0).toFixed(2) }),
        status: t('pay.statusManualReview')
      })) : []),
      ...(Array.isArray(withdrawals) ? withdrawals.filter((w) => w?.status === 'requested').map((w) => ({
        idu: `${w.token} ${String(w.chain || '').toUpperCase()}`,
        license: t('pay.withdrawLabel', { usd: Number(w.amountUsd || 0).toFixed(2) }),
        status: t('pay.statusRequested')
      })) : []),
      ...(Array.isArray(escrows) ? escrows.filter((e) => e?.status === 'held').map((e) => ({
        idu: e.title || e.referenceId || t('pay.escrowFallbackContest'),
        license: t('pay.escrowLabelAmt', { usd: Number(e.amountUsd || 0).toFixed(2) }),
        status: t('pay.statusHeld')
      })) : [])
    ];
    const mappedHistory = (Array.isArray(history) && history.length > 0 ? history : (prev.history || []))
      .slice(0, 30)
      .map((h) => ({
        date: h.date || (h.at ? String(h.at).slice(0, 10) : ''),
        type: h.type || t('pay.typeOperation'),
        amountJpk: roundMoney(h.amountUsd ?? h.amountJpk ?? 0),
        status: h.status || t('pay.statusClosed')
      }));
    localStorage.setItem(COMMERCIAL_LEDGER_KEY, JSON.stringify({
      ...prev,
      balanceJpk: roundMoney(account.ppBalanceUsd ?? prev.balanceJpk ?? 0),
      heldEscrowJpk: roundMoney(account.heldEscrowUsd ?? prev.heldEscrowJpk ?? 0),
      withdrawableJpk: roundMoney(account.withdrawableUsd ?? prev.withdrawableJpk ?? 0),
      pendingOps,
      history: mappedHistory,
      syncedAt: new Date().toISOString()
    }));
  } catch {}
}

export class SemiManualOnchainWorkerProvider {
  constructor({ baseUrl = '', fetchImpl = null } = {}) {
    this.id = 'semi_manual_onchain_v1';
    this.explicitBaseUrl = baseUrl;
    this.fetchImpl = fetchImpl;
  }

  getBaseUrl() {
    return String(this.explicitBaseUrl || getUfiNodeConfig()?.nodeUrl || '').trim().replace(/\/+$/, '');
  }

  getFetch() {
    return this.fetchImpl || globalThis.fetch;
  }

  async requestJson(path, { method = 'GET', body = null } = {}) {
    const base = this.getBaseUrl();
    if (!base) {
      return { success: false, error: 'ufi_node_not_configured' };
    }
    const fetchFn = this.getFetch();
    try {
      const init = { method };
      if (body !== null) {
        init.headers = { 'Content-Type': 'application/json' };
        init.body = JSON.stringify(body);
      }
      const res = await fetchFn(`${base}${path}`, init);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { success: false, status: res.status, ...data, error: data?.error || `http_${res.status}` };
      }
      return data;
    } catch (err) {
      return { success: false, error: err?.message || 'network_error' };
    }
  }

  async getConfig() {
    const res = await this.requestJson('/api/pay/config');
    if (res.success) return res;
    return {
      success: false,
      error: res.error || 'config_unavailable',
      provider: this.id,
      treasuryConfigured: false,
      treasuryAddress: null,
      minTopUpUsd: MIN_PP_TOPUP_USDT,
      minWithdrawUsd: DEFAULT_WITHDRAW_MIN_USDT,
      prizeEscrowMoneyOnly: true,
      networks: []
    };
  }

  async getBalance(nodeId = '') {
    let targetNodeId = String(nodeId || '').trim();
    if (!targetNodeId) {
      const identity = await getOrCreateLocalNodeIdentity();
      targetNodeId = identity.nodeId;
    }
    const res = await this.requestJson(`/api/pay/balance?nodeId=${encodeURIComponent(targetNodeId)}`);
    if (res.success && res.account) {
      syncLocalCommercialLedger(res.account, {
        deposits: res.deposits,
        withdrawals: res.withdrawals,
        escrows: res.escrows,
        history: res.history
      });
    }
    return res;
  }

  async verifyDeposit({ chain, token, amountUsd, txHash, purpose = 'pp_topup' } = {}) {
    const normChain = normalizeChain(chain);
    const normToken = normalizeToken(token);
    const normHash = normalizeTxHash(txHash);
    if (!normChain || !normToken || !normHash) {
      return { success: false, error: 'invalid_deposit_params' };
    }
    const signed = await signWithNodeIdentity({
      action: 'deposit_verify',
      chain: normChain,
      token: normToken,
      txHash: normHash,
      amountUsd: roundMoney(amountUsd),
      purpose
    });
    const res = await this.requestJson('/api/pay/deposit/verify', { method: 'POST', body: signed });
    if (res.account) syncLocalCommercialLedger(res.account, { history: res.account.history });
    return res;
  }

  async lockEscrow({
    referenceId,
    referenceKind = 'contest',
    title = '',
    prizeType = 'non_money',
    amountUsd = 0,
    prizeEscrowMoneyOnly = true
  } = {}) {
    const signed = await signWithNodeIdentity({
      action: 'escrow_lock',
      referenceId,
      referenceKind,
      title,
      prizeType,
      amountUsd: roundMoney(amountUsd),
      prizeEscrowMoneyOnly: Boolean(prizeEscrowMoneyOnly)
    });
    const res = await this.requestJson('/api/pay/escrow/lock', { method: 'POST', body: signed });
    if (res.account) syncLocalCommercialLedger(res.account, { history: res.account.history });
    return res;
  }

  async releaseEscrow({ escrowId, recipientNodeId, protocolFeeUsd = 0 } = {}) {
    const signed = await signWithNodeIdentity({
      action: 'escrow_release',
      escrowId,
      recipientNodeId: String(recipientNodeId || '').trim(),
      protocolFeeUsd: roundMoney(protocolFeeUsd)
    });
    const res = await this.requestJson('/api/pay/escrow/release', { method: 'POST', body: signed });
    if (res.ownerAccount) syncLocalCommercialLedger(res.ownerAccount, { history: res.ownerAccount.history });
    return res;
  }

  async refundEscrow({ escrowId } = {}) {
    const signed = await signWithNodeIdentity({
      action: 'escrow_refund',
      escrowId
    });
    const res = await this.requestJson('/api/pay/escrow/refund', { method: 'POST', body: signed });
    if (res.account) syncLocalCommercialLedger(res.account, { history: res.account.history });
    return res;
  }

  async spendBalance({ amountUsd, purpose = 'license_purchase', referenceId, title = '', payouts = [] } = {}) {
    const signed = await signWithNodeIdentity({
      action: 'spend',
      amountUsd: roundMoney(amountUsd),
      purpose,
      referenceId,
      title,
      payouts: Array.isArray(payouts) ? payouts : []
    });
    const res = await this.requestJson('/api/pay/spend', { method: 'POST', body: signed });
    if (res.account) syncLocalCommercialLedger(res.account, { history: res.account.history });
    return res;
  }

  async requestWithdraw({ chain, token, amountUsd, destinationAddress } = {}) {
    const normChain = normalizeChain(chain);
    const normToken = normalizeToken(token);
    if (!normChain || !normToken || !isValidEvmAddress(destinationAddress)) {
      return { success: false, error: 'invalid_withdraw_params' };
    }
    const signed = await signWithNodeIdentity({
      action: 'withdraw_request',
      chain: normChain,
      token: normToken,
      amountUsd: roundMoney(amountUsd),
      destinationAddress: String(destinationAddress).trim().toLowerCase()
    });
    const res = await this.requestJson('/api/pay/withdraw/request', { method: 'POST', body: signed });
    if (res.account) syncLocalCommercialLedger(res.account, { history: res.account.history });
    return res;
  }

  async fetchAdminQueue() {
    const signed = await signGovernanceAction({ action: 'list_queue' });
    if (!signed.ok) return { success: false, error: signed.error };
    return this.requestJson('/api/pay/admin/queue', {
      method: 'POST',
      body: { envelope: signed.envelope, signature: signed.signature }
    });
  }

  async adminSettle(actionPayload = {}) {
    const signed = await signGovernanceAction(actionPayload);
    if (!signed.ok) return { success: false, error: signed.error };
    return this.requestJson('/api/pay/admin/settle', {
      method: 'POST',
      body: { envelope: signed.envelope, signature: signed.signature }
    });
  }
}

let activeProvider = new SemiManualOnchainWorkerProvider();

export function setPaymentProvider(provider) {
  if (!provider || typeof provider !== 'object') {
    throw new Error(t('pay.invalidProvider'));
  }
  activeProvider = provider;
  return activeProvider;
}

export function getPaymentProvider() {
  return activeProvider;
}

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
   * Ejecuta la transacción simulada o Web3 en USDT/USDC (compatibilidad heredada).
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

  getConfig() {
    return getPaymentProvider().getConfig();
  }

  getBalance(nodeId = '') {
    return getPaymentProvider().getBalance(nodeId);
  }

  verifyDeposit(params) {
    return getPaymentProvider().verifyDeposit(params);
  }

  lockEscrow(params) {
    return getPaymentProvider().lockEscrow(params);
  }

  releaseEscrow(params) {
    return getPaymentProvider().releaseEscrow(params);
  }

  refundEscrow(params) {
    return getPaymentProvider().refundEscrow(params);
  }

  spendBalance(params) {
    return getPaymentProvider().spendBalance(params);
  }

  requestWithdraw(params) {
    return getPaymentProvider().requestWithdraw(params);
  }

  fetchAdminQueue() {
    return getPaymentProvider().fetchAdminQueue();
  }

  adminSettle(actionPayload) {
    return getPaymentProvider().adminSettle(actionPayload);
  }
}

export const paymentService = new PaymentService();
