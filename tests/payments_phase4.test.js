import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/ufi-index-worker.js';
import {
  PAYMENT_TOKENS,
  ERC20_TRANSFER_TOPIC,
  MIN_PP_TOPUP_USDT,
  normalizeTxHash,
  parseTokenUnitsToUsd,
  getAllowedPaymentContracts,
  extractMatchingErc20Transfer,
  evaluateEscrowRequirement,
  validateTopUpRequest,
  validateWithdrawRequest
} from '../src/domain/paymentsPolicy.js';
import {
  generateGovernanceKeyFile,
  unlockGovernanceWithKeyFile,
  lockGovernanceSession,
  signGovernanceAction,
  __resetGovernanceStateForTests
} from '../src/domain/ownerGovernance.js';
import { generateNodeKeyPair } from '../src/services/signedFicha.js';
import {
  SemiManualOnchainWorkerProvider,
  setPaymentProvider,
  getPaymentProvider,
  paymentService
} from '../src/services/payments.js';

function createMockKv() {
  const store = new Map();
  const touchedKeys = [];
  return {
    touchedKeys,
    resetTouched() { touchedKeys.length = 0; },
    async get(key, opts) {
      touchedKeys.push(`GET:${key}`);
      const raw = store.get(key);
      if (raw === undefined) return null;
      return opts?.type === 'json' ? JSON.parse(raw) : raw;
    },
    async put(key, value) {
      touchedKeys.push(`PUT:${key}`);
      store.set(key, String(value));
    },
    async list({ prefix = '' } = {}) {
      const keys = [];
      for (const name of store.keys()) {
        if (name.startsWith(prefix)) keys.push({ name, metadata: {} });
      }
      return { keys, list_complete: true, cursor: undefined };
    }
  };
}

function canonicalStringifyNoUndef(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringifyNoUndef).join(',')}]`;
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringifyNoUndef(value[k])}`).join(',')}}`;
}

async function signNodeAction(node, fields) {
  const payload = { ...fields, nodeId: node.nodeId, issuedAt: new Date().toISOString() };
  const privKey = await crypto.subtle.importKey(
    'jwk',
    node.privateKeyJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privKey,
    new TextEncoder().encode(canonicalStringifyNoUndef(payload))
  );
  return {
    payload,
    signature: Buffer.from(sigBuf).toString('base64'),
    publicKeyJwk: node.publicKeyJwk
  };
}

function makeTopicAddress(addr) {
  return `0x${'0'.repeat(24)}${addr.toLowerCase().replace(/^0x/, '')}`;
}

function makeHexUnits(amountBigInt) {
  return `0x${amountBigInt.toString(16)}`;
}

function makeReq(url, { method = 'GET', body = null } = {}) {
  const init = { method };
  if (body !== null) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  return new Request(url, init);
}

test('paymentsPolicy: decimales 6 (Polygon) vs 18 (BEP-20), USDC.e, normalización URL txHash y validaciones', () => {
  const treasury = '0x1111111111111111111111111111111111111111';
  const sender = '0x2222222222222222222222222222222222222222';
  const sampleHash = `0x${'a'.repeat(64)}`;

  assert.equal(normalizeTxHash(sampleHash), sampleHash);
  assert.equal(normalizeTxHash(`https://polygonscan.com/tx/${sampleHash}?foo=bar`), sampleHash);
  assert.equal(normalizeTxHash(`https://bscscan.com/tx/${sampleHash.toUpperCase()}`), sampleHash);
  assert.equal(normalizeTxHash('not-a-hash'), null);

  // 12.50 USDT en Polygon (6 decimales)
  assert.equal(parseTokenUnitsToUsd(makeHexUnits(12_500_000n), 6), 12.5);
  // 25.75 USDT en BEP-20 (18 decimales via BigInt sin pérdida de precisión)
  assert.equal(parseTokenUnitsToUsd(makeHexUnits(25_750_000_000_000_000_000n), 18), 25.75);
  // Monto grande BEP-20 (1,234,567.89 USDC)
  assert.equal(parseTokenUnitsToUsd(makeHexUnits(1_234_567_890_000_000_000_000_000n), 18), 1234567.89);

  // Polygon USDC acepta contrato nativo + USDC.e legacy
  const polyUsdcContracts = getAllowedPaymentContracts('polygon', 'USDC');
  assert.equal(polyUsdcContracts.length, 2);
  assert.ok(polyUsdcContracts.includes(PAYMENT_TOKENS.polygon.USDC.contract));
  assert.ok(polyUsdcContracts.includes('0x2791bca1f2de4661ed88a30c99a7a9449aa84174'));

  // Receipt válido BEP-20 USDT (18 decimales)
  const receiptBep = {
    status: '0x1',
    blockNumber: '0x2a',
    logs: [
      {
        address: PAYMENT_TOKENS.bep20.USDT.contract,
        topics: [ERC20_TRANSFER_TOPIC, makeTopicAddress(sender), makeTopicAddress(treasury)],
        data: makeHexUnits(15_000_000_000_000_000_000n)
      }
    ]
  };
  const extracted = extractMatchingErc20Transfer(receiptBep, { chain: 'bep20', token: 'USDT', treasuryAddress: treasury });
  assert.equal(extracted.ok, true);
  assert.equal(extracted.amountUsd, 15);
  assert.equal(extracted.blockNumber, 42);

  // Receipt fallido
  assert.equal(extractMatchingErc20Transfer({ status: '0x0', logs: [] }, { chain: 'polygon', token: 'USDT', treasuryAddress: treasury }).reason, 'tx_failed_onchain');

  // Regla prizeEscrowMoneyOnly
  assert.equal(evaluateEscrowRequirement({ kind: 'contest', prizeType: 'non_money', prizeAmountUsd: 100 }, { prizeEscrowMoneyOnly: true }).required, false);
  assert.equal(evaluateEscrowRequirement({ kind: 'contest', prizeType: 'money', prizeAmountUsd: 0 }, { prizeEscrowMoneyOnly: true }).required, false);
  const moneyReq = evaluateEscrowRequirement({ kind: 'contest', prizeType: 'money', prizeAmountUsd: 10 }, { prizeEscrowMoneyOnly: true });
  assert.equal(moneyReq.required, true);
  assert.equal(moneyReq.amountUsd, 10);
  assert.equal(evaluateEscrowRequirement({ kind: 'contest', prizeType: 'non_money', prizeAmountUsd: 10 }, { prizeEscrowMoneyOnly: false }).required, true);
  assert.equal(evaluateEscrowRequirement({ kind: 'collection_purchase', amountUsd: 5.5 }).required, true);

  // Validaciones mínimo recarga (5) y retiro (20)
  assert.equal(MIN_PP_TOPUP_USDT, 5);
  assert.equal(validateTopUpRequest({ chain: 'polygon', token: 'USDT', amountUsd: 4.99, txHash: sampleHash }).ok, false);
  assert.equal(validateTopUpRequest({ chain: 'polygon', token: 'USDT', amountUsd: 5, txHash: sampleHash }).ok, true);
  assert.equal(validateWithdrawRequest({ chain: 'bep20', token: 'USDC', amountUsd: 19, availableWithdrawableUsd: 50, destinationAddress: sender }).ok, false);
  assert.equal(validateWithdrawRequest({ chain: 'bep20', token: 'USDC', amountUsd: 25, availableWithdrawableUsd: 20, destinationAddress: sender }).ok, false);
  assert.equal(validateWithdrawRequest({ chain: 'bep20', token: 'USDC', amountUsd: 20, availableWithdrawableUsd: 25, destinationAddress: sender }).ok, true);
});

test('Worker /api/pay/* E2E entre 2 cuentas (nodeA PP y nodeB PE) + anti-replay + escrow money-only + OWNER fallback + aislamiento UFI', async () => {
  __resetGovernanceStateForTests();
  const kv = createMockKv();
  const treasury = '0x3333333333333333333333333333333333333333';
  const sender = '0x4444444444444444444444444444444444444444';
  const ownerKey = await generateGovernanceKeyFile({ kind: 'owner', label: 'Owner Test' });
  const unlock = await unlockGovernanceWithKeyFile(ownerKey, { ownerPublicKeyJwk: ownerKey.publicKeyJwk });
  assert.equal(unlock.ok, true);

  const nodeA = await generateNodeKeyPair();
  const nodeB = await generateNodeKeyPair();

  const txPoly = `0x${'1'.repeat(64)}`;
  const txBep = `0x${'2'.repeat(64)}`;
  const txManual = `0x${'3'.repeat(64)}`;
  const txPayout = `0x${'9'.repeat(64)}`;

  const rpcMock = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    const hash = body.params[0];
    if (hash === txPoly) {
      return new Response(JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: {
          status: '0x1',
          blockNumber: '0x10',
          logs: [{
            address: PAYMENT_TOKENS.polygon.USDT.contract,
            topics: [ERC20_TRANSFER_TOPIC, makeTopicAddress(sender), makeTopicAddress(treasury)],
            data: makeHexUnits(20_000_000n) // 20 USDT (6 dec)
          }]
        }
      }), { status: 200 });
    }
    if (hash === txBep) {
      return new Response(JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: {
          status: '0x1',
          blockNumber: '0x11',
          logs: [{
            address: PAYMENT_TOKENS.bep20.USDC.contract,
            topics: [ERC20_TRANSFER_TOPIC, makeTopicAddress(sender), makeTopicAddress(treasury)],
            data: makeHexUnits(10_000_000_000_000_000_000n) // 10 USDC (18 dec)
          }]
        }
      }), { status: 200 });
    }
    throw new Error('rpc_down');
  };

  const env = {
    UFI_INDEX: kv,
    TREASURY_EVM_ADDRESS: treasury,
    __payFetch: rpcMock,
    __testOwnerPublicKeyJwk: ownerKey.publicKeyJwk
  };

  // 1) Health sigue siendo v7 + paymentsVersion pay-v1
  const health = await (await worker.fetch(makeReq('https://ufi.test/api/ufi/health'), env)).json();
  assert.equal(health.version, 'v7');
  assert.equal(health.paymentsVersion, 'pay-v1');

  // 2) Recarga Polygon 20 USDT (6 dec) verificada on-chain
  const depPolyRes = await worker.fetch(makeReq('https://ufi.test/api/pay/deposit/verify', {
    method: 'POST',
    body: await signNodeAction(nodeA, { action: 'deposit_verify', chain: 'polygon', token: 'USDT', txHash: txPoly, amountUsd: 20, purpose: 'pp_topup' })
  }), env);
  assert.equal(depPolyRes.status, 200);
  const depPoly = await depPolyRes.json();
  assert.equal(depPoly.status, 'verified');
  assert.equal(depPoly.account.ppBalanceUsd, 20);

  // 3) Anti-replay: mismo txHash rechazado con 409
  const replayRes = await worker.fetch(makeReq('https://ufi.test/api/pay/deposit/verify', {
    method: 'POST',
    body: await signNodeAction(nodeB, { action: 'deposit_verify', chain: 'polygon', token: 'USDT', txHash: txPoly, amountUsd: 20, purpose: 'pp_topup' })
  }), env);
  assert.equal(replayRes.status, 409);

  // 4) Recarga BEP-20 10 USDC (18 dec)
  const depBepRes = await worker.fetch(makeReq('https://ufi.test/api/pay/deposit/verify', {
    method: 'POST',
    body: await signNodeAction(nodeA, { action: 'deposit_verify', chain: 'bep20', token: 'USDC', txHash: txBep, amountUsd: 10, purpose: 'pp_topup' })
  }), env);
  const depBep = await depBepRes.json();
  assert.equal(depBep.status, 'verified');
  assert.equal(depBep.account.ppBalanceUsd, 30);

  // 5) Fallo RPC → pending_manual → aprobación firmada por OWNER (+5 PP)
  const depManualRes = await worker.fetch(makeReq('https://ufi.test/api/pay/deposit/verify', {
    method: 'POST',
    body: await signNodeAction(nodeA, { action: 'deposit_verify', chain: 'polygon', token: 'USDT', txHash: txManual, amountUsd: 5, purpose: 'pp_topup' })
  }), env);
  assert.equal(depManualRes.status, 202);
  const depManual = await depManualRes.json();
  assert.equal(depManual.status, 'pending_manual');

  const approveSig = await signGovernanceAction({
    action: 'approve_deposit',
    txSubKey: `polygon:${txManual}`,
    amountUsd: 5
  });
  const approveRes = await (await worker.fetch(makeReq('https://ufi.test/api/pay/admin/settle', {
    method: 'POST',
    body: { envelope: approveSig.envelope, signature: approveSig.signature }
  }), env)).json();
  assert.equal(approveRes.success, true);
  assert.equal(approveRes.account.ppBalanceUsd, 35);

  // 6) Rechazo criptográfico si nodeB intenta firmar como nodeA
  const spoofPayload = await signNodeAction(nodeB, { action: 'escrow_lock', referenceId: 'cmp_spoof', amountUsd: 10, prizeType: 'money' });
  spoofPayload.payload.nodeId = nodeA.nodeId;
  const spoofRes = await worker.fetch(makeReq('https://ufi.test/api/pay/escrow/lock', {
    method: 'POST',
    body: spoofPayload
  }), env);
  assert.equal(spoofRes.status, 401);

  // 7) Concurso no monetario → escrowRequired: false sin debitar
  const freeContest = await (await worker.fetch(makeReq('https://ufi.test/api/pay/escrow/lock', {
    method: 'POST',
    body: await signNodeAction(nodeA, { action: 'escrow_lock', referenceId: 'cmp_free', referenceKind: 'contest', prizeType: 'non_money', amountUsd: 50, prizeEscrowMoneyOnly: true })
  }), env)).json();
  assert.equal(freeContest.success, true);
  assert.equal(freeContest.escrowRequired, false);
  assert.equal(freeContest.escrow, null);

  // 8) Concurso monetario → escrow/lock ($15) → escrow/release a nodeB
  const lockRes = await (await worker.fetch(makeReq('https://ufi.test/api/pay/escrow/lock', {
    method: 'POST',
    body: await signNodeAction(nodeA, { action: 'escrow_lock', referenceId: 'cmp_money', referenceKind: 'contest', title: 'Premio Foto', prizeType: 'money', amountUsd: 15, prizeEscrowMoneyOnly: true })
  }), env)).json();
  assert.equal(lockRes.escrowRequired, true);
  assert.equal(lockRes.account.ppBalanceUsd, 20);
  assert.equal(lockRes.account.heldEscrowUsd, 15);

  const relRes = await (await worker.fetch(makeReq('https://ufi.test/api/pay/escrow/release', {
    method: 'POST',
    body: await signNodeAction(nodeA, { action: 'escrow_release', escrowId: lockRes.escrow.id, recipientNodeId: nodeB.nodeId, protocolFeeUsd: 0 })
  }), env)).json();
  assert.equal(relRes.success, true);
  assert.equal(relRes.ownerAccount.heldEscrowUsd, 0);
  assert.equal(relRes.recipientNetUsd, 15);

  // 9) Compra directa (POST /api/pay/spend) de nodeA ($10) pagando $8.80 a nodeB
  const spendRes = await (await worker.fetch(makeReq('https://ufi.test/api/pay/spend', {
    method: 'POST',
    body: await signNodeAction(nodeA, {
      action: 'spend',
      purpose: 'collection_purchase',
      referenceId: 'CP-TEST-1',
      title: 'Colección Demo',
      amountUsd: 10,
      payouts: [{ nodeId: nodeB.nodeId, amountUsd: 8.8 }]
    })
  }), env)).json();
  assert.equal(spendRes.success, true);
  assert.equal(spendRes.account.ppBalanceUsd, 10);

  // Balance nodeB: 15 (premio) + 8.8 (venta) = 23.8 retirable (>= 20 USDT)
  const balB = await (await worker.fetch(makeReq(`https://ufi.test/api/pay/balance?nodeId=${nodeB.nodeId}`), env)).json();
  assert.equal(balB.account.withdrawableUsd, 23.8);

  // 10) Solicitud de retiro de nodeB ($20) y liquidación OWNER
  const wdRes = await (await worker.fetch(makeReq('https://ufi.test/api/pay/withdraw/request', {
    method: 'POST',
    body: await signNodeAction(nodeB, { action: 'withdraw_request', chain: 'polygon', token: 'USDT', amountUsd: 20, destinationAddress: sender })
  }), env)).json();
  assert.equal(wdRes.success, true);
  assert.equal(wdRes.account.withdrawableUsd, 3.8);

  const payWdSig = await signGovernanceAction({
    action: 'mark_withdraw_paid',
    withdrawId: wdRes.withdrawal.id,
    payoutTxHash: txPayout
  });
  const payWdRes = await (await worker.fetch(makeReq('https://ufi.test/api/pay/admin/settle', {
    method: 'POST',
    body: { envelope: payWdSig.envelope, signature: payWdSig.signature }
  }), env)).json();
  assert.equal(payWdRes.success, true);
  assert.equal(payWdRes.withdrawal.status, 'paid');
  assert.equal(payWdRes.account.totalWithdrawnUsd, 20);

  // 11) Ninguna operación /api/pay/* tocó los snapshots UFI v7
  const snapshotTouches = kv.touchedKeys.filter((k) => k.includes('__snapshot_fichas_v1__') || k.includes('__snapshot_atlas_v1__'));
  assert.deepEqual(snapshotTouches, []);

  // 12) Adaptador desacoplado en PaymentService funciona intercambiablemente
  const prevProvider = getPaymentProvider();
  const customProvider = new SemiManualOnchainWorkerProvider({
    baseUrl: 'https://ufi.test',
    fetchImpl: (url, init) => worker.fetch(new Request(url, init), env)
  });
  setPaymentProvider(customProvider);
  const cfg = await paymentService.getConfig();
  assert.equal(cfg.success, true);
  assert.equal(cfg.provider, 'semi_manual_onchain_v1');
  assert.equal(cfg.minTopUpUsd, 5);
  setPaymentProvider(prevProvider);

  lockGovernanceSession();
  __resetGovernanceStateForTests();
});
