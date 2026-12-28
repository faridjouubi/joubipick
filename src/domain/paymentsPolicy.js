/**
 * Política pura de Pagos Fase 4 · JoubiPick (Opción A: verificación on-chain $0 + respaldo manual OWNER).
 * Sin dependencias de DOM, fetch ni localStorage.
 */

export const PAYMENT_NETWORKS = Object.freeze({
  polygon: Object.freeze({
    id: 'polygon',
    label: 'Polygon (PoS)',
    chainId: 137,
    explorerTxBase: 'https://polygonscan.com/tx/',
    explorerAddrBase: 'https://polygonscan.com/address/',
    rpcUrls: Object.freeze([
      'https://polygon-bor-rpc.publicnode.com',
      'https://rpc.ankr.com/polygon'
    ])
  }),
  bep20: Object.freeze({
    id: 'bep20',
    label: 'BNB Smart Chain (BEP-20)',
    chainId: 56,
    explorerTxBase: 'https://bscscan.com/tx/',
    explorerAddrBase: 'https://bscscan.com/address/',
    rpcUrls: Object.freeze([
      'https://bsc-rpc.publicnode.com',
      'https://bsc-dataseed.binance.org'
    ])
  })
});

export const PAYMENT_TOKENS = Object.freeze({
  polygon: Object.freeze({
    USDT: Object.freeze({
      symbol: 'USDT',
      contract: '0xc2132d05d31c914a87c6611c10748aeb04b58e8f',
      legacyContracts: Object.freeze([]),
      decimals: 6
    }),
    USDC: Object.freeze({
      symbol: 'USDC',
      contract: '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359',
      legacyContracts: Object.freeze(['0x2791bca1f2de4661ed88a30c99a7a9449aa84174']),
      decimals: 6
    })
  }),
  bep20: Object.freeze({
    USDT: Object.freeze({
      symbol: 'USDT',
      contract: '0x55d398326f99059ff775485246999027b3197955',
      legacyContracts: Object.freeze([]),
      decimals: 18
    }),
    USDC: Object.freeze({
      symbol: 'USDC',
      contract: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d',
      legacyContracts: Object.freeze([]),
      decimals: 18
    })
  })
});

export const ERC20_TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
export const MIN_PP_TOPUP_USDT = 5;
export const DEFAULT_WITHDRAW_MIN_USDT = 20;

export const PAYMENT_PURPOSES = Object.freeze({
  PP_TOPUP: 'pp_topup',
  CONTEST_ESCROW: 'contest_escrow',
  COLLECTION_PURCHASE: 'collection_purchase',
  LICENSE_PURCHASE: 'license_purchase'
});

export const ESCROW_STATES = Object.freeze({
  HELD: 'held',
  RELEASED: 'released',
  REFUNDED: 'refunded'
});

export const DEPOSIT_STATES = Object.freeze({
  PENDING_TX: 'pending_tx',
  PENDING_MANUAL: 'pending_manual',
  VERIFIED: 'verified',
  REJECTED: 'rejected'
});

export function roundMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 10000) / 10000;
}

export function roundUsd2(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function normalizeChain(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'polygon' || s === 'matic' || s === 'pos' || s === '137') return 'polygon';
  if (s === 'bep20' || s === 'bep-20' || s === 'bsc' || s === 'bnb' || s === '56') return 'bep20';
  return null;
}

export function normalizeToken(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'USDT' || s === 'USDC') return s;
  return null;
}

export function isValidEvmAddress(addr) {
  return /^0x[a-fA-F0-9]{40}$/.test(String(addr || '').trim());
}

export function normalizeTxHash(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const direct = s.match(/^0x([a-fA-F0-9]{64})$/);
  if (direct) return `0x${direct[1].toLowerCase()}`;
  const explorer = s.match(/\/tx\/(0x[a-fA-F0-9]{64})(?:[/?#]|$)/i);
  if (explorer) return explorer[1].toLowerCase();
  const hexOnly = s.match(/^([a-fA-F0-9]{64})$/);
  if (hexOnly) return `0x${hexOnly[1].toLowerCase()}`;
  return null;
}

export function getAllowedPaymentContracts(chain, token) {
  const c = normalizeChain(chain);
  const t = normalizeToken(token);
  if (!c || !t) return [];
  const spec = PAYMENT_TOKENS[c]?.[t];
  if (!spec) return [];
  const list = [spec.contract, ...(spec.legacyContracts || [])];
  return Array.from(new Set(list.map((a) => String(a || '').toLowerCase()).filter(Boolean)));
}

export function parseTokenUnitsToUsd(hexData, decimals = 6) {
  const cleanHex = String(hexData || '').trim();
  if (!/^0x[0-9a-fA-F]+$/.test(cleanHex)) return 0;
  const dec = Math.max(0, Math.min(30, Math.floor(Number(decimals) || 0)));
  const raw = BigInt(cleanHex);
  if (raw <= 0n) return 0;

  const scale = 10n ** BigInt(dec);
  const precision = 4; // 4 decimales exactos
  const factor = 10n ** BigInt(precision);
  // Redondeo half-up usando aritmética entera BigInt
  const scaled = (raw * factor + scale / 2n) / scale;
  return Number(scaled) / 10 ** precision;
}

function topicToAddress(topic) {
  const s = String(topic || '').trim().toLowerCase();
  if (!/^0x[0-9a-f]{64}$/.test(s)) return null;
  return `0x${s.slice(26)}`;
}

export function extractMatchingErc20Transfer(receipt, { chain, token, treasuryAddress } = {}) {
  if (!receipt || typeof receipt !== 'object') {
    return { ok: false, reason: 'receipt_missing', amountUsd: 0 };
  }
  const statusHex = String(receipt.status || '').toLowerCase();
  if (statusHex !== '0x1') {
    return { ok: false, reason: 'tx_failed_onchain', amountUsd: 0 };
  }
  const normChain = normalizeChain(chain);
  const normToken = normalizeToken(token);
  if (!normChain || !normToken) {
    return { ok: false, reason: 'unsupported_network_or_token', amountUsd: 0 };
  }
  const target = String(treasuryAddress || '').trim().toLowerCase();
  if (!isValidEvmAddress(target)) {
    return { ok: false, reason: 'treasury_not_configured', amountUsd: 0 };
  }

  const allowedContracts = new Set(getAllowedPaymentContracts(normChain, normToken));
  const decimals = PAYMENT_TOKENS[normChain][normToken].decimals;
  const logs = Array.isArray(receipt.logs) ? receipt.logs : [];

  let totalRaw = 0n;
  let matchedCount = 0;
  let lastFrom = null;
  let lastContract = null;

  for (const log of logs) {
    const addr = String(log?.address || '').trim().toLowerCase();
    if (!allowedContracts.has(addr)) continue;
    const topics = Array.isArray(log?.topics) ? log.topics : [];
    if (topics.length < 3) continue;
    if (String(topics[0] || '').toLowerCase() !== ERC20_TRANSFER_TOPIC) continue;
    const toAddr = topicToAddress(topics[2]);
    if (!toAddr || toAddr !== target) continue;
    const dataHex = String(log?.data || '').trim();
    if (!/^0x[0-9a-fA-F]+$/.test(dataHex)) continue;
    const valueRaw = BigInt(dataHex);
    if (valueRaw <= 0n) continue;
    totalRaw += valueRaw;
    matchedCount++;
    lastFrom = topicToAddress(topics[1]);
    lastContract = addr;
  }

  if (matchedCount === 0 || totalRaw <= 0n) {
    return { ok: false, reason: 'no_matching_transfer_to_treasury', amountUsd: 0 };
  }

  const amountUsd = parseTokenUnitsToUsd(`0x${totalRaw.toString(16)}`, decimals);
  let blockNumber = null;
  if (typeof receipt.blockNumber === 'string' && /^0x[0-9a-fA-F]+$/.test(receipt.blockNumber)) {
    blockNumber = Number(BigInt(receipt.blockNumber));
  } else if (Number.isFinite(Number(receipt.blockNumber))) {
    blockNumber = Number(receipt.blockNumber);
  }

  return {
    ok: true,
    chain: normChain,
    token: normToken,
    decimals,
    amountUsd,
    from: lastFrom,
    to: target,
    contract: lastContract,
    matchedTransfers: matchedCount,
    blockNumber
  };
}

export function evaluateEscrowRequirement(
  { kind = 'contest', prizeType = 'non_money', prizeAmountUsd = 0, amountUsd = 0 } = {},
  policy = { prizeEscrowMoneyOnly: true }
) {
  const moneyOnly = policy?.prizeEscrowMoneyOnly !== false;
  const k = String(kind || '').trim().toLowerCase();

  if (k === 'contest') {
    const prizeAmt = roundMoney(prizeAmountUsd);
    const pType = String(prizeType || 'non_money').trim().toLowerCase();
    if (moneyOnly) {
      if (pType !== 'money' || prizeAmt <= 0) {
        return {
          required: false,
          amountUsd: 0,
          purpose: PAYMENT_PURPOSES.CONTEST_ESCROW,
          reason: 'non_money_prize_no_escrow'
        };
      }
      return {
        required: true,
        amountUsd: prizeAmt,
        purpose: PAYMENT_PURPOSES.CONTEST_ESCROW,
        reason: 'money_prize_requires_escrow'
      };
    }
    if (prizeAmt > 0) {
      return {
        required: true,
        amountUsd: prizeAmt,
        purpose: PAYMENT_PURPOSES.CONTEST_ESCROW,
        reason: 'policy_escrow_all_valued_prizes'
      };
    }
    return {
      required: false,
      amountUsd: 0,
      purpose: PAYMENT_PURPOSES.CONTEST_ESCROW,
      reason: 'zero_prize_no_escrow'
    };
  }

  if (k === 'collection_purchase' || k === 'license_purchase') {
    const amt = roundMoney(amountUsd);
    return {
      required: amt > 0,
      amountUsd: amt > 0 ? amt : 0,
      purpose: k === 'collection_purchase'
        ? PAYMENT_PURPOSES.COLLECTION_PURCHASE
        : PAYMENT_PURPOSES.LICENSE_PURCHASE,
      reason: amt > 0 ? 'real_purchase_settlement' : 'zero_amount_no_payment'
    };
  }

  return {
    required: false,
    amountUsd: 0,
    purpose: PAYMENT_PURPOSES.PP_TOPUP,
    reason: 'unknown_kind'
  };
}

export function validateTopUpRequest({
  chain,
  token,
  amountUsd,
  txHash,
  minTopUpUsd = MIN_PP_TOPUP_USDT
} = {}) {
  const normChain = normalizeChain(chain);
  if (!normChain) return { ok: false, error: 'Red no soportada. Usa Polygon o BEP-20.' };
  const normToken = normalizeToken(token);
  if (!normToken) return { ok: false, error: 'Moneda no soportada. Usa USDT o USDC.' };
  const normHash = normalizeTxHash(txHash);
  if (!normHash) return { ok: false, error: 'Pega un txHash válido (0x...) o el enlace de PolygonScan/BscScan.' };
  const amt = roundMoney(amountUsd);
  const minAmt = Math.max(0, roundMoney(minTopUpUsd));
  if (!Number.isFinite(amt) || amt <= 0) {
    return { ok: false, error: 'Indica un monto válido mayor a 0.' };
  }
  if (amt < minAmt) {
    return { ok: false, error: `La recarga mínima de saldo PP es ${minAmt} USDT/USDC.` };
  }
  return { ok: true, chain: normChain, token: normToken, amountUsd: amt, txHash: normHash };
}

export function validateWithdrawRequest({
  amountUsd,
  availableWithdrawableUsd = 0,
  destinationAddress,
  chain,
  token,
  minWithdrawUsd = DEFAULT_WITHDRAW_MIN_USDT
} = {}) {
  const normChain = normalizeChain(chain);
  if (!normChain) return { ok: false, error: 'Red no soportada. Usa Polygon o BEP-20.' };
  const normToken = normalizeToken(token);
  if (!normToken) return { ok: false, error: 'Moneda no soportada. Usa USDT o USDC.' };
  const addr = String(destinationAddress || '').trim();
  if (!isValidEvmAddress(addr)) {
    return { ok: false, error: 'Ingresa una dirección EVM válida (0x seguido de 40 caracteres).' };
  }
  const amt = roundMoney(amountUsd);
  const minAmt = Math.max(0, roundMoney(minWithdrawUsd));
  const avail = roundMoney(availableWithdrawableUsd);
  if (!Number.isFinite(amt) || amt <= 0) {
    return { ok: false, error: 'Indica un monto de retiro válido.' };
  }
  if (amt < minAmt) {
    return { ok: false, error: `El retiro mínimo vigente es ${minAmt} USDT/USDC.` };
  }
  if (amt > avail + 0.0001) {
    return { ok: false, error: `Saldo retirable insuficiente ($${avail.toFixed(2)} USD disponibles).` };
  }
  return {
    ok: true,
    chain: normChain,
    token: normToken,
    amountUsd: amt,
    destinationAddress: addr.toLowerCase()
  };
}
