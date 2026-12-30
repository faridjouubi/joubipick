/**
 * JoubiPick · Nodo Índice Global UFI (Cloudflare Workers Free Tier + KV)
 * Costo inicial: $0/mes (100k lecturas/día, 1k escrituras/día en capa gratuita).
 *
 * Almacena EXCLUSIVAMENTE fichas JSON firmadas (ECDSA P-256) con `geoExact: null`
 * y miniaturas optimizadas (<= 50 KB). Nunca almacena fotografías originales HD.
 *
 * Despliegue rápido:
 *   1. Crear KV namespace `UFI_INDEX` en Cloudflare Dashboard.
 *   2. Enlazar `UFI_INDEX` a este Worker.
 *   3. Copiar la URL `https://<tu-worker>.workers.dev` en Módulo Comercial -> Nodo UFI.
 */

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-JoubiPick-Admin-Key'
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
  });
}

function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`).join(',')}}`;
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

const PEOPLE_TERMS = new Set([
  'persona', 'personas', 'hombre', 'mujer', 'rostro', 'cara', 'retrato',
  'familia', 'pareja', 'selfie', 'nino', 'nina', 'bebe', 'infante', 'joven',
  'adolescente', 'amigo', 'amigos', 'grupo', 'multitud', 'trabajador',
  'estudiante', 'modelo', 'novia', 'novio', 'madre', 'padre', 'hijo', 'hija',
  'senor', 'senora', 'chico', 'chica', 'manifestacion',
  'nadador', 'nadadora', 'banista', 'banistas', 'turista', 'turistas',
  'adulto', 'adultos', 'gente', 'humano', 'humanos', 'obrero', 'obreros',
  'deportista', 'deportistas', 'invitado', 'invitados', 'companero', 'companeros'
]);

function normLoc(raw) {
  return String(raw || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function normCity(raw) {
  return normLoc(raw)
    .replace(/^(parroquia|municipio|ciudad de|distrito)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseValidCoordPair(lat, lng) {
  if (lat === null || lat === undefined || lat === '') return null;
  if (lng === null || lng === undefined || lng === '') return null;
  const a = Number(lat);
  const o = Number(lng);
  if (!Number.isFinite(a) || !Number.isFinite(o)) return null;
  if (a < -90 || a > 90 || o < -180 || o > 180) return null;
  // Rechazar Null Island (0, 0) generado por Number(null) === 0
  if (Math.abs(a) < 0.001 && Math.abs(o) < 0.001) return null;
  return { lat: a, lng: o };
}

function roundEventMacroCoord(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

const VALID_EVENT_KINDS = new Set(['Evento', 'Concurso', 'Misión', 'Invitación', 'Investigación']);
const VALID_COLLECTION_KINDS = new Set(['CP', 'CC']);
const VALID_COLLECTION_STATUSES = new Set(['active', 'sold', 'expired', 'released_inactive', 'released_downgrade']);
const VALID_BILLBOARD_KINDS = new Set(['Patrocinado', 'Promoción', 'Comercial']);
const VALID_BILLBOARD_STATUSES = new Set(['active', 'paused', 'pending_review', 'retired']);
const BILLBOARD_TTL_SECONDS = 60 * 60 * 24 * 95;
const MAX_SNAPSHOT_BILLBOARDS = 60;
const MAX_COLLECTION_THUMB_CHARS = 60000;
const COLLECTION_TTL_SECONDS = 60 * 60 * 24 * 180;
const SNAPSHOT_FICHAS_KEY = '__snapshot_fichas_v1__';
const SNAPSHOT_ATLAS_KEY = '__snapshot_atlas_v1__';
const MAX_SNAPSHOT_FICHAS = 1000;
const MAX_ATLAS_POINTS = 2000;
const MAX_SNAPSHOT_BYTES = 18000000;
const MAX_BATCH_FICHAS = 25;
const UTF8_ENCODER = new TextEncoder();

// --- Fase 4: Pagos USDT/USDC (Polygon / BEP-20) — prefijo KV aislado `pay:` ---
const PAY_VERSION = 'pay-v1';
const PAY_MIN_PP_TOPUP_USDT = 5;
const PAY_DEFAULT_WITHDRAW_MIN_USDT = 20;
const PAY_ERC20_TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const PAY_OWNER_PUBLIC_KEY_JWK = {
  kty: 'EC',
  crv: 'P-256',
  x: '7cRglT7d_2iXQPBgR9AS02OV1Kb7cqT2nuIufGwfN-s',
  y: 'UMZJDvh4bxIY3kWmIZOBjE7SiYVEUpilPAQ6_NQ1PbI'
};
const PAY_NETWORKS = {
  polygon: {
    id: 'polygon',
    label: 'Polygon (PoS)',
    chainId: 137,
    explorerTxBase: 'https://polygonscan.com/tx/',
    explorerAddrBase: 'https://polygonscan.com/address/',
    rpcUrls: ['https://polygon-bor-rpc.publicnode.com', 'https://rpc.ankr.com/polygon']
  },
  bep20: {
    id: 'bep20',
    label: 'BNB Smart Chain (BEP-20)',
    chainId: 56,
    explorerTxBase: 'https://bscscan.com/tx/',
    explorerAddrBase: 'https://bscscan.com/address/',
    rpcUrls: ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.binance.org']
  }
};
const PAY_TOKENS = {
  polygon: {
    USDT: { symbol: 'USDT', contract: '0xc2132d05d31c914a87c6611c10748aeb04b58e8f', legacyContracts: [], decimals: 6 },
    USDC: { symbol: 'USDC', contract: '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359', legacyContracts: ['0x2791bca1f2de4661ed88a30c99a7a9449aa84174'], decimals: 6 }
  },
  bep20: {
    USDT: { symbol: 'USDT', contract: '0x55d398326f99059ff775485246999027b3197955', legacyContracts: [], decimals: 18 },
    USDC: { symbol: 'USDC', contract: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d', legacyContracts: [], decimals: 18 }
  }
};
const PAY_SIGNED_MAX_SKEW_MS = 15 * 60 * 1000;
const PAY_PENDING_QUEUE_KEY = 'pay:pending_queue';

function payRound(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 10000) / 10000;
}

function payNormChain(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'polygon' || s === 'matic' || s === 'pos' || s === '137') return 'polygon';
  if (s === 'bep20' || s === 'bep-20' || s === 'bsc' || s === 'bnb' || s === '56') return 'bep20';
  return null;
}

function payNormToken(raw) {
  const s = String(raw || '').trim().toUpperCase();
  return s === 'USDT' || s === 'USDC' ? s : null;
}

function payIsValidEvmAddress(addr) {
  return /^0x[a-fA-F0-9]{40}$/.test(String(addr || '').trim());
}

function payNormTxHash(raw) {
  const s = String(raw || '').trim();
  const direct = s.match(/^0x([a-fA-F0-9]{64})$/);
  if (direct) return `0x${direct[1].toLowerCase()}`;
  const explorer = s.match(/\/tx\/(0x[a-fA-F0-9]{64})(?:[/?#]|$)/i);
  if (explorer) return explorer[1].toLowerCase();
  const hexOnly = s.match(/^([a-fA-F0-9]{64})$/);
  if (hexOnly) return `0x${hexOnly[1].toLowerCase()}`;
  return null;
}

function payParseTokenUnitsToUsd(hexData, decimals) {
  const cleanHex = String(hexData || '').trim();
  if (!/^0x[0-9a-fA-F]+$/.test(cleanHex)) return 0;
  const raw = BigInt(cleanHex);
  if (raw <= 0n) return 0;
  const scale = 10n ** BigInt(Math.max(0, Math.min(30, Math.floor(Number(decimals) || 0))));
  const factor = 10000n;
  const scaled = (raw * factor + scale / 2n) / scale;
  return Number(scaled) / 10000;
}

function payTopicToAddr(topic) {
  const s = String(topic || '').trim().toLowerCase();
  return /^0x[0-9a-f]{64}$/.test(s) ? `0x${s.slice(26)}` : null;
}

function payExtractTransferFromReceipt(receipt, { chain, token, treasuryAddress }) {
  if (!receipt || typeof receipt !== 'object') return { ok: false, reason: 'receipt_missing', amountUsd: 0 };
  if (String(receipt.status || '').toLowerCase() !== '0x1') return { ok: false, reason: 'tx_failed_onchain', amountUsd: 0 };
  const target = String(treasuryAddress || '').trim().toLowerCase();
  if (!payIsValidEvmAddress(target)) return { ok: false, reason: 'treasury_not_configured', amountUsd: 0 };
  const spec = PAY_TOKENS[chain]?.[token];
  if (!spec) return { ok: false, reason: 'unsupported_network_or_token', amountUsd: 0 };
  const allowed = new Set([spec.contract, ...(spec.legacyContracts || [])].map((x) => x.toLowerCase()));
  let totalRaw = 0n;
  let matched = 0;
  let fromAddr = null;
  let contract = null;
  for (const log of (Array.isArray(receipt.logs) ? receipt.logs : [])) {
    const addr = String(log?.address || '').trim().toLowerCase();
    if (!allowed.has(addr)) continue;
    const topics = Array.isArray(log?.topics) ? log.topics : [];
    if (topics.length < 3 || String(topics[0] || '').toLowerCase() !== PAY_ERC20_TRANSFER_TOPIC) continue;
    if (payTopicToAddr(topics[2]) !== target) continue;
    const dataHex = String(log?.data || '').trim();
    if (!/^0x[0-9a-fA-F]+$/.test(dataHex)) continue;
    const val = BigInt(dataHex);
    if (val <= 0n) continue;
    totalRaw += val;
    matched++;
    fromAddr = payTopicToAddr(topics[1]);
    contract = addr;
  }
  if (matched === 0 || totalRaw <= 0n) return { ok: false, reason: 'no_matching_transfer_to_treasury', amountUsd: 0 };
  const amountUsd = payParseTokenUnitsToUsd(`0x${totalRaw.toString(16)}`, spec.decimals);
  let blockNumber = null;
  if (typeof receipt.blockNumber === 'string' && /^0x[0-9a-fA-F]+$/.test(receipt.blockNumber)) {
    blockNumber = Number(BigInt(receipt.blockNumber));
  } else if (Number.isFinite(Number(receipt.blockNumber))) {
    blockNumber = Number(receipt.blockNumber);
  }
  return { ok: true, amountUsd, from: fromAddr, to: target, contract, blockNumber, decimals: spec.decimals };
}

function payEmptyAccount(nodeId) {
  return {
    nodeId,
    ppBalanceUsd: 0,
    heldEscrowUsd: 0,
    withdrawableUsd: 0,
    totalDepositedUsd: 0,
    totalEarnedUsd: 0,
    totalWithdrawnUsd: 0,
    escrowIds: [],
    withdrawIds: [],
    txKeys: [],
    history: [],
    updatedAt: null
  };
}

function payAppendHistory(acct, entry) {
  const list = Array.isArray(acct.history) ? acct.history : [];
  acct.history = [{ ...entry, at: entry.at || new Date().toISOString() }, ...list].slice(0, 40);
  acct.updatedAt = new Date().toISOString();
}

function payCanonicalStringifyNoUndef(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(payCanonicalStringifyNoUndef).join(',')}]`;
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${payCanonicalStringifyNoUndef(value[k])}`).join(',')}}`;
}

async function verifyEcdsaPayload(publicKeyJwk, payload, signatureB64) {
  try {
    if (!publicKeyJwk || !signatureB64 || !payload || typeof payload !== 'object') return false;
    const pubKey = await crypto.subtle.importKey(
      'jwk',
      { kty: 'EC', crv: publicKeyJwk.crv, x: publicKeyJwk.x, y: publicKeyJwk.y, ext: true },
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const msg = new TextEncoder().encode(payCanonicalStringifyNoUndef(payload));
    return await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pubKey,
      base64ToBytes(String(signatureB64)),
      msg
    );
  } catch {
    return false;
  }
}

async function verifySignedPayAction(body) {
  const payload = body?.payload;
  const signature = body?.signature;
  const publicKeyJwk = body?.publicKeyJwk;
  if (!payload || typeof payload !== 'object' || !signature || !publicKeyJwk) {
    return { ok: false, status: 401, error: 'missing_signature' };
  }
  const nodeId = String(payload.nodeId || '').trim();
  if (!/^NODE-[a-f0-9]{14}$/.test(nodeId)) {
    return { ok: false, status: 400, error: 'invalid_node_id' };
  }
  const pubHash = await sha256Hex(canonicalStringify({ x: publicKeyJwk.x, y: publicKeyJwk.y, crv: publicKeyJwk.crv }));
  const derivedNodeId = `NODE-${pubHash.slice(0, 14)}`;
  if (derivedNodeId !== nodeId) {
    return { ok: false, status: 401, error: 'node_id_key_mismatch' };
  }
  const issuedMs = Date.parse(String(payload.issuedAt || ''));
  if (!Number.isFinite(issuedMs) || Math.abs(Date.now() - issuedMs) > PAY_SIGNED_MAX_SKEW_MS) {
    return { ok: false, status: 401, error: 'signature_expired' };
  }
  const ok = await verifyEcdsaPayload(publicKeyJwk, payload, signature);
  if (!ok) return { ok: false, status: 401, error: 'invalid_signature' };
  return { ok: true, nodeId, payload };
}

async function verifyOwnerPayAuth(body, env) {
  if (body?.adminToken && env.ADMIN_TOKEN && String(body.adminToken) === String(env.ADMIN_TOKEN)) {
    return { ok: true, role: 'ADMIN', envelope: body.envelope || body.payload || {} };
  }
  const envelope = body?.envelope;
  const signature = body?.signature;
  if (!envelope || typeof envelope !== 'object' || !signature) {
    return { ok: false, status: 401, error: 'owner_auth_required' };
  }
  const issuedMs = Date.parse(String(envelope.issuedAt || ''));
  if (!Number.isFinite(issuedMs) || Math.abs(Date.now() - issuedMs) > PAY_SIGNED_MAX_SKEW_MS) {
    return { ok: false, status: 401, error: 'owner_signature_expired' };
  }
  const ownerPub = env.__testOwnerPublicKeyJwk || PAY_OWNER_PUBLIC_KEY_JWK;
  const ownerKeyHash = await sha256Hex(payCanonicalStringifyNoUndef({ crv: ownerPub.crv, x: ownerPub.x, y: ownerPub.y }));
  const expectedKeyId = `KEY-${ownerKeyHash.slice(0, 14)}`;
  if (envelope.signerKeyId && envelope.signerKeyId !== expectedKeyId) {
    return { ok: false, status: 403, error: 'signer_not_owner' };
  }
  const ok = await verifyEcdsaPayload(ownerPub, envelope, signature);
  if (!ok) return { ok: false, status: 401, error: 'invalid_owner_signature' };
  return { ok: true, role: 'OWNER', envelope };
}

async function verifyErc20DepositOnChain(env, { chain, token, txHash, treasuryAddress }) {
  const net = PAY_NETWORKS[chain];
  if (!net || !payIsValidEvmAddress(treasuryAddress)) {
    return { ok: false, rpcUnavailable: false, reason: 'treasury_not_configured' };
  }
  const fetchFn = typeof env.__payFetch === 'function' ? env.__payFetch : fetch;
  let lastError = 'rpc_unavailable';
  for (const rpcUrl of net.rpcUrls) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 6000) : null;
    try {
      const res = await fetchFn(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 1,
          method: 'eth_getTransactionReceipt',
          params: [txHash]
        }),
        ...(controller ? { signal: controller.signal } : {})
      });
      if (!res.ok) { lastError = `rpc_http_${res.status}`; continue; }
      const json = await res.json().catch(() => null);
      if (!json || json.error) { lastError = 'rpc_error'; continue; }
      if (json.result === null || json.result === undefined) {
        return { ok: false, rpcUnavailable: false, reason: 'tx_not_mined_yet' };
      }
      const extracted = payExtractTransferFromReceipt(json.result, { chain, token, treasuryAddress });
      if (!extracted.ok) {
        return { ok: false, rpcUnavailable: false, reason: extracted.reason };
      }
      return { ok: true, ...extracted };
    } catch {
      lastError = 'rpc_network_error';
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  return { ok: false, rpcUnavailable: true, reason: lastError };
}

async function payLoadAccount(env, nodeId) {
  const raw = await env.UFI_INDEX.get(`pay:acct:${nodeId}`, { type: 'json' });
  if (raw && typeof raw === 'object') return { ...payEmptyAccount(nodeId), ...raw, nodeId };
  return payEmptyAccount(nodeId);
}

async function paySaveAccount(env, acct) {
  acct.ppBalanceUsd = payRound(Math.max(0, Number(acct.ppBalanceUsd) || 0));
  acct.heldEscrowUsd = payRound(Math.max(0, Number(acct.heldEscrowUsd) || 0));
  acct.withdrawableUsd = payRound(Math.max(0, Number(acct.withdrawableUsd) || 0));
  acct.totalDepositedUsd = payRound(Math.max(0, Number(acct.totalDepositedUsd) || 0));
  acct.totalEarnedUsd = payRound(Math.max(0, Number(acct.totalEarnedUsd) || 0));
  acct.totalWithdrawnUsd = payRound(Math.max(0, Number(acct.totalWithdrawnUsd) || 0));
  await env.UFI_INDEX.put(`pay:acct:${acct.nodeId}`, JSON.stringify(acct));
}

async function payLoadQueue(env) {
  const q = await env.UFI_INDEX.get(PAY_PENDING_QUEUE_KEY, { type: 'json' });
  return Array.isArray(q) ? q : [];
}

async function payUpsertQueue(env, item) {
  const q = await payLoadQueue(env);
  const next = [item, ...q.filter((x) => x && x.id !== item.id)].slice(0, 100);
  await env.UFI_INDEX.put(PAY_PENDING_QUEUE_KEY, JSON.stringify(next));
}

async function payRemoveQueue(env, id) {
  const q = await payLoadQueue(env);
  const next = q.filter((x) => x && x.id !== id);
  await env.UFI_INDEX.put(PAY_PENDING_QUEUE_KEY, JSON.stringify(next));
}

function payGetTreasury(env) {
  const raw = String(env.TREASURY_EVM_ADDRESS || '').trim();
  return payIsValidEvmAddress(raw) ? raw.toLowerCase() : '';
}

function payGetMinTopUp(env) {
  const n = Number(env.MIN_PP_TOPUP_USDT);
  return Number.isFinite(n) && n > 0 ? payRound(n) : PAY_MIN_PP_TOPUP_USDT;
}

function payGetMinWithdraw(env) {
  const n = Number(env.WITHDRAW_MIN_USDT);
  return Number.isFinite(n) && n > 0 ? payRound(n) : PAY_DEFAULT_WITHDRAW_MIN_USDT;
}

function trimFichasForSnapshot(items = []) {
  const byIdu = new Map();
  for (const it of items) {
    if (!it || typeof it !== 'object' || !it.idu) continue;
    const prev = byIdu.get(it.idu);
    if (!prev || String(it.issuedAt || '').localeCompare(String(prev.issuedAt || '')) >= 0) {
      byIdu.set(it.idu, it);
    }
  }
  const sorted = Array.from(byIdu.values())
    .sort((a, b) => String(b.issuedAt || '').localeCompare(String(a.issuedAt || '')))
    .slice(0, MAX_SNAPSHOT_FICHAS);
  while (sorted.length > 0 && UTF8_ENCODER.encode(JSON.stringify(sorted)).length > MAX_SNAPSHOT_BYTES) {
    sorted.pop();
  }
  return sorted;
}

function buildFichaMetadata(ficha, check, request) {
  const issuedAt = ficha.issuedAt || new Date().toISOString();
  const photoCity = normCity(ficha.geografia?.macro?.ciudad || '');
  const photoCoords = parseValidCoordPair(ficha.geografia?.macro?.lat, ficha.geografia?.macro?.lng);
  const photoLat = photoCoords ? roundMacroCoord(photoCoords.lat) : null;
  const photoLng = photoCoords ? roundMacroCoord(photoCoords.lng) : null;

  const galleryCity = normCity(ficha.geografia?.galleryMacro?.ciudad || request.cf?.city || '');
  const galleryCoords =
    parseValidCoordPair(ficha.geografia?.galleryMacro?.lat, ficha.geografia?.galleryMacro?.lng) ||
    parseValidCoordPair(request.cf?.latitude, request.cf?.longitude);
  const galleryLat = galleryCoords ? roundMacroCoord(galleryCoords.lat) : null;
  const galleryLng = galleryCoords ? roundMacroCoord(galleryCoords.lng) : null;

  const originCity = photoCity || galleryCity;
  const originLat = photoLat ?? galleryLat;
  const originLng = photoLng ?? galleryLng;

  return {
    metaVersion: 4,
    nodeId: ficha.nodeId,
    issuedAt,
    containsPeople: Boolean(check.hasPeople),
    visibilityScope: check.scope || 'global_out_of_locality',
    photoCity,
    photoLat,
    photoLng,
    galleryCity,
    galleryLat,
    galleryLng,
    originCity,
    originLat,
    originLng
  };
}

async function loadFichasSnapshot(env) {
  const snap = await env.UFI_INDEX.get(SNAPSHOT_FICHAS_KEY, { type: 'json' });
  if (snap && Array.isArray(snap.items) && typeof snap.version === 'string' && snap.version) {
    return snap;
  }

  const allKeys = [];
  let cursor;
  do {
    const page = await env.UFI_INDEX.list({ prefix: 'ficha:', limit: 1000, cursor });
    if (Array.isArray(page.keys)) allKeys.push(...page.keys);
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor && allKeys.length < 5000);

  allKeys.sort((a, b) => String(b.metadata?.issuedAt || '').localeCompare(String(a.metadata?.issuedAt || '')));
  const rawItems = (await Promise.all(allKeys.slice(0, MAX_SNAPSHOT_FICHAS).map((k) => env.UFI_INDEX.get(k.name, { type: 'json' })))).filter(Boolean);
  const eligible = rawItems.filter((it) => checkFichaEligibility(it).ok);
  const items = trimFichasForSnapshot(eligible);
  const nextSnap = {
    version: `f-${Date.now().toString(36)}-${items.length}`,
    updatedAt: new Date().toISOString(),
    totalGlobalAd: allKeys.length,
    items
  };
  await env.UFI_INDEX.put(SNAPSHOT_FICHAS_KEY, JSON.stringify(nextSnap));
  return nextSnap;
}

function validateWorkerCoverImage(rawCover) {
  const clean = String(rawCover || '').trim();
  if (!clean) return { ok: true, url: '' };
  if (/^data:image\//i.test(clean)) {
    const dm = /^data:image\/(?:jpeg|jpg|webp|png);base64,([A-Za-z0-9+/=]+)$/i.exec(clean);
    if (!dm) return { ok: false, url: '' };
    const b64 = dm[1];
    const pad = b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0);
    const bytes = Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
    if (bytes <= 0 || bytes > 45 * 1024) return { ok: false, url: '' };
    return { ok: true, url: clean };
  }
  try {
    const cu = new URL(clean);
    if (cu.protocol !== 'https:' || clean.length > 600) return { ok: false, url: '' };
    return { ok: true, url: clean };
  } catch {
    return { ok: false, url: '' };
  }
}

function validateWorkerLinkUrl(rawUrl) {
  const clean = String(rawUrl || '').trim();
  if (!clean) return { ok: true, url: '' };
  if (clean.length > 600) return { ok: false, url: '' };
  try {
    const u = new URL(clean);
    if (u.protocol !== 'https:') return { ok: false, url: '' };
    const host = String(u.hostname || '').toLowerCase();
    if (!host || host === 'localhost' || host === '0.0.0.0' || host === '::1' || host === '[::1]' || host.startsWith('127.')) {
      return { ok: false, url: '' };
    }
    return { ok: true, url: u.toString() };
  } catch {
    return { ok: false, url: '' };
  }
}

function getBillboardTimestampMs(bb) {
  const raw = bb?.updatedAt || bb?.createdAt || '';
  const parsed = Date.parse(String(raw));
  return Number.isFinite(parsed) ? parsed : 0;
}

async function loadAtlasSnapshot(env) {
  const snap = await env.UFI_INDEX.get(SNAPSHOT_ATLAS_KEY, { type: 'json' });
  if (snap && Array.isArray(snap.events) && Array.isArray(snap.collections) && typeof snap.version === 'string' && snap.version) {
    return {
      ...snap,
      billboards: Array.isArray(snap.billboards) ? snap.billboards : []
    };
  }

  const eventKeys = [];
  let evCursor;
  do {
    const page = await env.UFI_INDEX.list({ prefix: 'event:', limit: 500, cursor: evCursor });
    if (Array.isArray(page.keys)) eventKeys.push(...page.keys);
    evCursor = page.list_complete ? undefined : page.cursor;
  } while (evCursor && eventKeys.length < 500);
  eventKeys.sort((a, b) => String(b.metadata?.createdAt || '').localeCompare(String(a.metadata?.createdAt || '')));

  const colKeys = [];
  let colCursor;
  do {
    const page = await env.UFI_INDEX.list({ prefix: 'col:', limit: 200, cursor: colCursor });
    if (Array.isArray(page.keys)) colKeys.push(...page.keys);
    colCursor = page.list_complete ? undefined : page.cursor;
  } while (colCursor && colKeys.length < 200);

  const bbKeys = [];
  let bbCursor;
  do {
    const page = await env.UFI_INDEX.list({ prefix: 'billboard:', limit: 100, cursor: bbCursor });
    if (Array.isArray(page.keys)) bbKeys.push(...page.keys);
    bbCursor = page.list_complete ? undefined : page.cursor;
  } while (bbCursor && bbKeys.length < 100);

  const [rawEvents, rawCols, rawBillboards] = await Promise.all([
    Promise.all(eventKeys.slice(0, 200).map((k) => env.UFI_INDEX.get(k.name, { type: 'json' }))),
    Promise.all(colKeys.slice(0, 200).map((k) => env.UFI_INDEX.get(k.name, { type: 'json' }))),
    Promise.all(bbKeys.slice(0, 100).map((k) => env.UFI_INDEX.get(k.name, { type: 'json' })))
  ]);

  const events = rawEvents
    .filter((ev) => ev && !ev.paused)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, 200);
  const collections = rawCols
    .filter((c) => c && c.id && VALID_COLLECTION_KINDS.has(c.kind))
    .sort((a, b) => getColTimestampMs(b) - getColTimestampMs(a))
    .slice(0, 200);
  const billboards = rawBillboards
    .filter((b) => b && b.id && b.status !== 'retired')
    .sort((a, b) => getBillboardTimestampMs(b) - getBillboardTimestampMs(a))
    .slice(0, MAX_SNAPSHOT_BILLBOARDS);

  const nextSnap = {
    version: `a-${Date.now().toString(36)}-${events.length}-${collections.length}-${billboards.length}`,
    updatedAt: new Date().toISOString(),
    events,
    collections,
    billboards
  };
  await env.UFI_INDEX.put(SNAPSHOT_ATLAS_KEY, JSON.stringify(nextSnap));
  return nextSnap;
}

function parseViewerFromRequest(request) {
  const viewerCoords = parseValidCoordPair(request.cf?.latitude, request.cf?.longitude);
  return {
    city: normCity(request.cf?.city || ''),
    lat: viewerCoords?.lat ?? null,
    lng: viewerCoords?.lng ?? null
  };
}

function filterFeedForViewer(fichasSnap, { viewerNodeId = '', viewer, radiusKm = 50, limit = 250 }) {
  const sourceItems = Array.isArray(fichasSnap?.items) ? fichasSnap.items : [];
  let filteredLocalPeopleCount = 0;
  const items = [];
  const atlasPoints = [];
  const uniqueNodesSet = new Set();

  for (let i = 0; i < sourceItems.length; i++) {
    const it = sourceItems[i];
    const elig = checkFichaEligibility(it);
    if (!elig.ok) continue;
    if (
      elig.hasPeople &&
      elig.scope !== 'local_commercial_promo' &&
      (!viewerNodeId || it.nodeId !== viewerNodeId)
    ) {
      const origin = {
        photoCity: it.geografia?.macro?.ciudad || '',
        photoLat: it.geografia?.macro?.lat,
        photoLng: it.geografia?.macro?.lng,
        galleryCity: it.geografia?.galleryMacro?.ciudad || '',
        galleryLat: it.geografia?.galleryMacro?.lat,
        galleryLng: it.geografia?.galleryMacro?.lng
      };
      if (isWithinLocalShield(origin, viewer, radiusKm)) {
        filteredLocalPeopleCount++;
        continue;
      }
    }
    if (it.nodeId) uniqueNodesSet.add(it.nodeId);
    if (items.length < limit) {
      items.push(it);
    }
    if (atlasPoints.length < MAX_ATLAS_POINTS && it.idu) {
      const macroCoords = parseValidCoordPair(it.geografia?.macro?.lat, it.geografia?.macro?.lng);
      const gmCoords = !macroCoords
        ? parseValidCoordPair(it.geografia?.galleryMacro?.lat, it.geografia?.galleryMacro?.lng)
        : null;
      const chosen = macroCoords || gmCoords;
      if (chosen) {
        const srcMeta = it.sourceMetadata || {};
        atlasPoints.push({
          id: it.idu,
          lat: Math.round(chosen.lat * 100) / 100,
          lng: Math.round(chosen.lng * 100) / 100,
          precision: macroCoords ? 'macro_coords' : 'gallery_macro',
          isLive: Boolean(srcMeta.liveCapture || srcMeta.captureMethod === 'in_app_camera'),
          hasExif: Boolean(srcMeta.exifPresent || srcMeta.hasExif || it.geografia?.macro?.source === 'exif_imagen'),
          nodeId: it.nodeId || '',
          label: [it.geografia?.macro?.ciudad, it.geografia?.macro?.pais].filter(Boolean).join(', ').slice(0, 64)
        });
      }
    }
  }

  return {
    items,
    atlasPoints,
    filteredLocalPeopleCount,
    totalGlobalAd: Math.max(Number(fichasSnap?.totalGlobalAd || 0), sourceItems.length),
    uniqueNodes: uniqueNodesSet.size
  };
}

function getColTimestampMs(col) {
  const raw = col?.updatedAtIso || col?.soldAtIso || col?.expiredAtIso || col?.releasedAt || col?.createdAtIso || '';
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

function sanitizeCollectionThumb(url) {
  const s = String(url || '').trim();
  if (!s) return '';
  if (s.startsWith('data:image/')) return s.length <= MAX_COLLECTION_THUMB_CHARS ? s : '';
  if (/^https?:\/\//i.test(s) && s.length <= 1024) return s;
  return '';
}

function roundMacroCoord(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 10) / 10 : null;
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const p1 = parseValidCoordPair(lat1, lng1);
  const p2 = parseValidCoordPair(lat2, lng2);
  if (!p1 || !p2) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(p2.lat - p1.lat);
  const dLng = toRad(p2.lng - p1.lng);
  const sLat = Math.sin(dLat / 2);
  const sLng = Math.sin(dLng / 2);
  const h = sLat * sLat + Math.cos(toRad(p1.lat)) * Math.cos(toRad(p2.lat)) * sLng * sLng;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
}

function fichaContainsPeople(ficha) {
  const src = ficha?.sourceMetadata || {};
  if (src.containsPeople === true || src.containsMinor === true) return true;
  if (Array.isArray(ficha?.tags)) {
    for (const t of ficha.tags) {
      const term = normLoc(typeof t === 'string' ? t : t?.termino);
      if (PEOPLE_TERMS.has(term)) return true;
    }
  }
  const soc = ficha?.atomicTagsByDimension?.social;
  if (Array.isArray(soc)) {
    for (const s of soc) {
      if (PEOPLE_TERMS.has(normLoc(s))) return true;
    }
  }
  return false;
}

function checkFichaEligibility(ficha) {
  const src = ficha?.sourceMetadata || {};
  const opond = Number(ficha?.dimensions?.control ?? ficha?.dimensions?.opond ?? ficha?.dimensions?.otra ?? 0);
  const omega = Number(ficha?.omega ?? 0);
  if (src.isExplicitOrGraphic === true || src.safetyBlocked === true) {
    return { ok: false, status: 403, reason: 'blocked_zero_tolerance' };
  }
  if (src.isSensitiveDocument === true || opond > 0.5) {
    return { ok: false, status: 403, reason: 'blocked_sensitive_or_opond' };
  }
  if (src.containsMinor === true) {
    return { ok: false, status: 403, reason: 'blocked_minor_protection' };
  }
  if (src.hasThirdPartyWatermark === true) {
    return { ok: false, status: 403, reason: 'blocked_third_party_rights' };
  }
  if (omega <= 0 || ficha?.available === false) {
    return { ok: false, status: 403, reason: 'blocked_not_commercializable' };
  }
  const aiAt = String(src.aiAnalyzedAt || '').trim();
  if (aiAt.length < 8) {
    return { ok: false, status: 403, reason: 'pending_ai_safety_check' };
  }
  const hasPeople = fichaContainsPeople(ficha);
  const scope = ficha?.diffusionSettings?.visibilityScope || 'global_out_of_locality';
  if (hasPeople && scope === 'private_people_only') {
    return { ok: false, status: 403, reason: 'private_people_preference' };
  }
  return { ok: true, hasPeople, scope };
}

function isWithinLocalShield(origin, viewer, radiusKm) {
  const r = Math.max(0, Number(radiusKm) || 0);
  if (r <= 0) return false;
  const vCity = normCity(viewer?.city || '');
  const candidateOrigins = [
    { city: origin?.photoCity, lat: origin?.photoLat, lng: origin?.photoLng },
    { city: origin?.galleryCity, lat: origin?.galleryLat, lng: origin?.galleryLng },
    { city: origin?.originCity || origin?.city, lat: origin?.originLat ?? origin?.lat, lng: origin?.originLng ?? origin?.lng }
  ];
  for (const cand of candidateOrigins) {
    const oCity = normCity(cand.city || '');
    if (oCity && vCity && oCity === vCity) return true;
    const dist = haversineKm(cand.lat, cand.lng, viewer?.lat, viewer?.lng);
    if (dist !== null && dist <= r) return true;
  }
  return false;
}

async function verifySignedFicha(ficha) {
  if (!ficha || typeof ficha !== 'object') return { ok: false, status: 400, reason: 'ficha_invalida' };
  if (!ficha.idu || !ficha.nodeId) return { ok: false, status: 400, reason: 'campos_faltantes' };
  if (ficha.geografia?.geoExact != null || ficha.reservedData?.geoExact != null) {
    return { ok: false, status: 400, reason: 'geoExact_no_aislado' };
  }
  if (typeof ficha.thumbnailUrl === 'string' && ficha.thumbnailUrl.length > 75000) {
    return { ok: false, status: 400, reason: 'miniatura_excede_50kb' };
  }
  const { fichaHash, signature, publicKeyJwk, ...payload } = ficha;
  if (!fichaHash || !signature || !publicKeyJwk) return { ok: false, status: 400, reason: 'firma_incompleta' };

  const canonical = canonicalStringify(payload);
  if ((await sha256Hex(canonical)) !== fichaHash) return { ok: false, status: 400, reason: 'hash_alterado' };

  try {
    const pubKey = await crypto.subtle.importKey(
      'jwk',
      publicKeyJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pubKey,
      base64ToBytes(signature),
      new TextEncoder().encode(canonical)
    );
    if (!valid) return { ok: false, status: 400, reason: 'firma_invalida' };
    return checkFichaEligibility(ficha);
  } catch {
    return { ok: false, status: 400, reason: 'error_verificacion' };
  }
}

// --- Centro de Datos CIP (v57): Corte diario inmutable ($0, 1 write/día) ---
const ANALYTICS_DAILY_KEY = '__analytics_daily_v1__';
const ANALYTICS_MAX_DAILY_SNAPSHOTS = 365;
const ANALYTICS_DICT_VERSION = 'jp-dict-v1.0';
const ANALYTICS_OPOND_VERSION = 'opond-v2.0';
const ANALYTICS_K_MIN_UF = 5;
const ANALYTICS_K_MIN_NODES = 3;
const ANALYTICS_CANONICAL_WEIGHTS = {
  social: 0.15,
  tecnica: 0.25,
  artistica: 0.25,
  comercial: 0.15,
  cultural: 0.20,
  opondPenalty: -2.0
};

function computeCipWeightsHash() {
  const input = canonicalStringify({
    dictionaryVersion: ANALYTICS_DICT_VERSION,
    opondRuleVersion: ANALYTICS_OPOND_VERSION,
    weights: ANALYTICS_CANONICAL_WEIGHTS
  });
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `w6d-${(h >>> 0).toString(16).padStart(8, '0')}`;
}

function classifyAnalyticsFrameWorker(it) {
  const kind = String(it?.kind || it?.type || '').toLowerCase();
  if (it?.isCollection || it?.isGuide || kind === 'collection' || kind === 'coleccion' || it?.frameColor === 'green') {
    return 'green';
  }
  const src = it?.sourceMetadata || {};
  const fromCamera = src.fromCamera === true || it?.fromCamera === true;
  const hasGps = Boolean(
    src.hasGps === true ||
    src.geoOrigin === 'gps_dispositivo' ||
    src.geoOrigin === 'exif_gps' ||
    src.gpsPostInstall === true ||
    it?.geoVerified === true ||
    (it?.frameColor === 'yellow' && fromCamera) ||
    it?.frameColor === 'red'
  );
  const nameRaw = String(src.originalFilename || it?.fileName || it?.title || '');
  const looksWa = /(-wa\d+|whatsapp|screenshot|captura)/i.test(nameRaw);
  if (fromCamera && !looksWa && hasGps) return 'yellow';
  if (hasGps) return 'red';
  return 'white';
}

function classifyAnalyticsQualityWorker(it) {
  const raw = String(it?.qualityLabel || it?.sourceMetadata?.qualityLabel || it?.quality || '').trim().toUpperCase();
  if (raw === 'HD+' || raw === 'HDPLUS' || raw === '4K') return 'HD+';
  if (raw === 'HD') return 'HD';
  if (raw === 'REG' || raw === 'STANDARD' || raw === 'LOW') return 'REG';
  const maxDim = Math.max(Number(it?.sourceMetadata?.width || it?.width || 0), Number(it?.sourceMetadata?.height || it?.height || 0));
  if (maxDim >= 2400) return 'HD+';
  if (maxDim >= 1200) return 'HD';
  return 'REG';
}

async function computeDailyCipSnapshot(env, { dateKeyUtc = null, refreshToday = false, persist = true } = {}) {
  const nowIso = new Date().toISOString();
  const dateKey = dateKeyUtc && /^\d{4}-\d{2}-\d{2}$/.test(dateKeyUtc) ? dateKeyUtc : nowIso.slice(0, 10);

  const [rawFichasSnap, rawAtlasSnap, rawPayQueue, existingDaily] = await Promise.all([
    env.UFI_INDEX.get(SNAPSHOT_FICHAS_KEY, { type: 'json' }),
    env.UFI_INDEX.get(SNAPSHOT_ATLAS_KEY, { type: 'json' }),
    env.UFI_INDEX.get('pay:queue', { type: 'json' }),
    env.UFI_INDEX.get(ANALYTICS_DAILY_KEY, { type: 'json' })
  ]);

  const historyList = Array.isArray(existingDaily?.snapshots) ? [...existingDaily.snapshots] : [];
  const existingIdx = historyList.findIndex((s) => s && s.date === dateKey);
  if (persist && existingIdx >= 0 && !refreshToday) {
    return { snapshot: historyList[existingIdx], alreadySealed: true, totalSnapshots: historyList.length };
  }

  const rawItems = Array.isArray(rawFichasSnap?.items) ? rawFichasSnap.items : [];
  const snapshotFichasBytes = rawFichasSnap ? UTF8_ENCODER.encode(JSON.stringify(rawFichasSnap)).length : 0;
  const nodesSet = new Set();
  const byFrame = { yellow: 0, red: 0, white: 0, green: 0 };
  const byQuality = { 'HD+': 0, HD: 0, REG: 0 };
  const regionMap = new Map();
  const tagCounts = new Map();
  let opondBlockedCount = 0;
  let safeUfCount = 0;

  for (const it of rawItems) {
    if (!it || typeof it !== 'object') continue;
    const opondScore = Number(it.opondScore ?? it.dimensions?.opond ?? it.sourceMetadata?.opondScore ?? 0);
    const blocked = (Number.isFinite(opondScore) && opondScore > 0.5)
      || it.sourceMetadata?.isSensitiveDocument === true
      || it.isSensitiveDocument === true
      || it.sourceMetadata?.containsMinor === true
      || it.containsMinor === true
      || it.blockedForThirdParties === true;
    if (blocked) {
      opondBlockedCount++;
      continue;
    }
    safeUfCount++;
    const nk = String(it.nodeId || it.ownerNodeId || it.ownerId || '').trim();
    if (nk) nodesSet.add(nk);
    const fr = classifyAnalyticsFrameWorker(it);
    const ql = classifyAnalyticsQualityWorker(it);
    byFrame[fr] = (byFrame[fr] || 0) + 1;
    byQuality[ql] = (byQuality[ql] || 0) + 1;

    const reg = String(it.sourceMetadata?.macroRegion || it.macroRegion || it.sourceMetadata?.city || it.city || it.country || 'Sin región').trim().slice(0, 42) || 'Sin región';
    let rb = regionMap.get(reg);
    if (!rb) { rb = { regionKey: reg, ufCount: 0, nodes: new Set() }; regionMap.set(reg, rb); }
    rb.ufCount++;
    if (nk) rb.nodes.add(nk);

    const tagArr = []
      .concat(Array.isArray(it.tags) ? it.tags : [])
      .concat(Array.isArray(it.sourceMetadata?.aiTags) ? it.sourceMetadata.aiTags : []);
    const seenTags = new Set();
    for (const rawTag of tagArr) {
      const clean = normLoc(rawTag).replace(/[^a-z0-9_]+/g, ' ').trim();
      if (clean && clean.length >= 2 && clean.length <= 28 && !seenTags.has(clean)) {
        seenTags.add(clean);
        tagCounts.set(clean, (tagCounts.get(clean) || 0) + 1);
      }
    }
  }

  const collections = Array.isArray(rawAtlasSnap?.collections) ? rawAtlasSnap.collections : [];
  let cpCount = 0;
  let ccCount = 0;
  for (const c of collections) {
    const kind = String(c?.kind || '').toUpperCase();
    if (kind === 'CC') ccCount++;
    else if (kind === 'CP') cpCount++;
  }
  const eventsCount = Array.isArray(rawAtlasSnap?.events) ? rawAtlasSnap.events.length : 0;
  const billboardsCount = Array.isArray(rawAtlasSnap?.billboards) ? rawAtlasSnap.billboards.length : 0;
  const payPendingQueueCount = Array.isArray(rawPayQueue?.items)
    ? rawPayQueue.items.length
    : (Array.isArray(rawPayQueue) ? rawPayQueue.length : 0);

  const macroRegions = [];
  let suppressedCellsCount = 0;
  let suppressedUfCount = 0;
  const totalDenom = Math.max(1, safeUfCount);
  for (const rb of regionMap.values()) {
    if (rb.ufCount >= ANALYTICS_K_MIN_UF && rb.nodes.size >= ANALYTICS_K_MIN_NODES) {
      macroRegions.push({
        regionKey: rb.regionKey,
        ufCount: rb.ufCount,
        uniqueNodesCount: rb.nodes.size,
        sharePct: Number(((rb.ufCount / totalDenom) * 100).toFixed(1)),
        suppressed: false
      });
    } else {
      suppressedCellsCount++;
      suppressedUfCount += rb.ufCount;
    }
  }
  macroRegions.sort((a, b) => b.ufCount - a.ufCount);
  if (suppressedUfCount > 0) {
    macroRegions.push({
      regionKey: '__other__',
      ufCount: suppressedUfCount,
      uniqueNodesCount: null,
      sharePct: Number(((suppressedUfCount / totalDenom) * 100).toFixed(1)),
      suppressed: true,
      suppressedCellsCount
    });
  }

  const topTags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 20)
    .map(([term, count]) => ({ term, count }));

  const coreSnapshot = {
    date: dateKey,
    capturedAt: nowIso,
    usersCount: nodesSet.size,
    ufCount: safeUfCount,
    cpCount,
    ccCount,
    eventsCount,
    billboardsCount,
    snapshotFichasBytes,
    byFrame,
    byQuality,
    opondBlockedCount,
    payPendingQueueCount,
    topTags,
    macroRegions,
    weightsHash: computeCipWeightsHash(),
    opondRuleVersion: ANALYTICS_OPOND_VERSION,
    dictionaryVersion: ANALYTICS_DICT_VERSION,
    geoExact: null
  };
  const manifestHash = await sha256Hex(canonicalStringify(coreSnapshot));
  const snapshot = { ...coreSnapshot, manifestHash };

  if (persist) {
    if (existingIdx >= 0) historyList[existingIdx] = snapshot;
    else historyList.push(snapshot);
    historyList.sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const trimmed = historyList.slice(-ANALYTICS_MAX_DAILY_SNAPSHOTS);
    await env.UFI_INDEX.put(ANALYTICS_DAILY_KEY, JSON.stringify({
      version: 'cip-daily-v1',
      updatedAt: nowIso,
      snapshots: trimmed
    }));
    return { snapshot, alreadySealed: false, totalSnapshots: trimmed.length };
  }

  return { snapshot, alreadySealed: false, totalSnapshots: historyList.length };
}

// --- CD CIP Fase 0 (cip-v2-multitier): Acceso multinivel, licencias ECDSA y gobernanza ---
const CIP_API_VERSION = 'cip-v2-multitier';
const CIP_LICENSE_SCHEMA = 'cip-sponsor-license-v1';
const CIP_REVOKED_SUBS_KEY = '__cip_revoked_subs_v1__';
const PLATFORM_POLICY_KEY = '__platform_policy_v1__';
const CIP_VALID_SPONSOR_PLANS = new Set(['SPONSOR_PRO', 'ENTERPRISE']);
const CIP_VALID_SCOPES = new Set(['observatory', 'trends', 'dossiers', 'ai_exports']);
const CIP_MAX_REVOKED_ENTRIES = 500;
const CIP_SUB_ID_RE = /^[A-Za-z0-9_-]{4,64}$/;

async function computeOwnerOrDelegateKeyId(jwk) {
  if (!jwk || jwk.crv !== 'P-256' || !jwk.x || !jwk.y) return null;
  const h = await sha256Hex(payCanonicalStringifyNoUndef({ crv: jwk.crv, x: jwk.x, y: jwk.y }));
  return `KEY-${h.slice(0, 14)}`;
}

async function loadPlatformPolicyWorker(env) {
  const doc = await env.UFI_INDEX.get(PLATFORM_POLICY_KEY, { type: 'json' });
  return doc && typeof doc === 'object' ? doc : null;
}

async function loadRevokedSponsorsWorker(env) {
  const doc = await env.UFI_INDEX.get(CIP_REVOKED_SUBS_KEY, { type: 'json' });
  if (doc && typeof doc === 'object' && Array.isArray(doc.revoked)) {
    return {
      version: doc.version || 'cip-revoked-v1',
      updatedAt: doc.updatedAt || null,
      revoked: doc.revoked.filter((r) => r && typeof r.subscriptionId === 'string' && r.subscriptionId)
    };
  }
  return { version: 'cip-revoked-v1', updatedAt: null, revoked: [] };
}

function normalizeCipRegionListWorker(raw) {
  const source = Array.isArray(raw)
    ? raw
    : (typeof raw === 'string' && raw.trim() ? raw.split(/[,;]+/) : []);
  const out = [];
  const seen = new Set();
  for (const entry of source) {
    const clean = String(entry || '').trim().slice(0, 64);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 32) break;
  }
  return out.length > 0 ? out : ['*'];
}

async function verifyPlatformPolicyDocWorker(doc, env) {
  if (!doc || typeof doc !== 'object' || doc.schema !== 'joubipick-policy-v1') {
    return { ok: false, status: 400, error: 'invalid_policy_doc' };
  }
  const version = Number(doc.version);
  if (!Number.isInteger(version) || version < 1) {
    return { ok: false, status: 400, error: 'invalid_policy_version' };
  }
  const signature = String(doc.signature || '').trim();
  if (!signature) {
    return { ok: false, status: 401, error: 'invalid_policy_signature' };
  }
  const ownerPub = env.__testOwnerPublicKeyJwk || PAY_OWNER_PUBLIC_KEY_JWK;
  const expectedOwnerKeyId = await computeOwnerOrDelegateKeyId(ownerPub);
  if (!expectedOwnerKeyId || doc.ownerKeyId !== expectedOwnerKeyId) {
    return { ok: false, status: 403, error: 'policy_wrong_owner' };
  }
  const unsigned = { ...doc };
  delete unsigned.signature;
  const valid = await verifyEcdsaPayload(ownerPub, unsigned, signature);
  if (!valid) {
    return { ok: false, status: 401, error: 'invalid_policy_signature' };
  }
  return { ok: true, version, ownerKeyId: expectedOwnerKeyId };
}

async function verifyCipSponsorLicenseWorker(license, env) {
  if (!license || typeof license !== 'object' || license.schema !== CIP_LICENSE_SCHEMA) {
    return { ok: false, status: 400, error: 'invalid_sponsor_license_schema' };
  }
  const subscriptionId = String(license.subscriptionId || '').trim();
  if (!CIP_SUB_ID_RE.test(subscriptionId)) {
    return { ok: false, status: 400, error: 'invalid_subscription_id' };
  }
  const orgName = String(license.orgName || '').trim();
  if (orgName.length < 2 || orgName.length > 80) {
    return { ok: false, status: 400, error: 'invalid_org_name' };
  }
  const plan = String(license.plan || '').trim().toUpperCase();
  if (!CIP_VALID_SPONSOR_PLANS.has(plan)) {
    return { ok: false, status: 400, error: 'invalid_sponsor_plan' };
  }
  const signature = String(license.signature || '').trim();
  if (!signature) {
    return { ok: false, status: 401, error: 'invalid_sponsor_license_signature' };
  }
  const ownerPub = env.__testOwnerPublicKeyJwk || PAY_OWNER_PUBLIC_KEY_JWK;
  const expectedOwnerKeyId = await computeOwnerOrDelegateKeyId(ownerPub);
  if (!expectedOwnerKeyId || license.ownerKeyId !== expectedOwnerKeyId) {
    return { ok: false, status: 403, error: 'sponsor_license_wrong_owner' };
  }
  const issuedMs = Date.parse(String(license.issuedAt || ''));
  const expiresMs = Date.parse(String(license.expiresAt || ''));
  if (!Number.isFinite(issuedMs) || !Number.isFinite(expiresMs)) {
    return { ok: false, status: 400, error: 'invalid_license_dates' };
  }
  const nowMs = Date.now();
  if (issuedMs > nowMs + PAY_SIGNED_MAX_SKEW_MS) {
    return { ok: false, status: 401, error: 'sponsor_license_future_dated' };
  }
  if (expiresMs <= nowMs) {
    return { ok: false, status: 403, error: 'sponsor_license_expired' };
  }
  const unsigned = { ...license };
  delete unsigned.signature;
  const valid = await verifyEcdsaPayload(ownerPub, unsigned, signature);
  if (!valid) {
    return { ok: false, status: 401, error: 'invalid_sponsor_license_signature' };
  }
  const revokedDoc = await loadRevokedSponsorsWorker(env);
  if (revokedDoc.revoked.some((r) => r.subscriptionId === subscriptionId)) {
    return { ok: false, status: 403, error: 'sponsor_license_revoked' };
  }
  const allowedRegions = normalizeCipRegionListWorker(license.allowedRegions);
  const rawScopes = Array.isArray(license.allowedScopes) ? license.allowedScopes : [];
  const defaultScopes = plan === 'ENTERPRISE'
    ? ['observatory', 'trends', 'dossiers', 'ai_exports']
    : ['observatory', 'trends', 'dossiers'];
  const allowedScopes = Array.from(new Set(rawScopes.map((s) => String(s || '').trim()).filter((s) => CIP_VALID_SCOPES.has(s))));
  return {
    ok: true,
    role: plan,
    isSponsor: true,
    license: {
      subscriptionId,
      orgName,
      plan,
      ownerKeyId: expectedOwnerKeyId,
      allowedRegions,
      allowedScopes: allowedScopes.length > 0 ? allowedScopes : defaultScopes,
      exportQuotaMonth: Math.max(0, Math.floor(Number(license.exportQuotaMonth) || 0)),
      issuedAt: new Date(issuedMs).toISOString(),
      expiresAt: new Date(expiresMs).toISOString()
    }
  };
}

async function verifyCipAccessAuth(body, env) {
  if (body?.sponsorLicense) {
    return verifyCipSponsorLicenseWorker(body.sponsorLicense, env);
  }
  if (body?.adminToken && env.ADMIN_TOKEN && String(body.adminToken) === String(env.ADMIN_TOKEN)) {
    return { ok: true, role: 'ADMIN', isSponsor: false, viaAdminToken: true, envelope: body.envelope || body.payload || {} };
  }
  const envelope = body?.envelope;
  const signature = body?.signature;
  if (!envelope || typeof envelope !== 'object' || !signature) {
    return { ok: false, status: 401, error: 'cip_auth_required' };
  }
  const issuedMs = Date.parse(String(envelope.issuedAt || ''));
  if (!Number.isFinite(issuedMs) || Math.abs(Date.now() - issuedMs) > PAY_SIGNED_MAX_SKEW_MS) {
    return { ok: false, status: 401, error: 'owner_signature_expired' };
  }
  const ownerPub = env.__testOwnerPublicKeyJwk || PAY_OWNER_PUBLIC_KEY_JWK;
  const expectedOwnerKeyId = await computeOwnerOrDelegateKeyId(ownerPub);
  if (!envelope.signerKeyId || envelope.signerKeyId === expectedOwnerKeyId) {
    const okOwner = await verifyEcdsaPayload(ownerPub, envelope, signature);
    if (okOwner) {
      return { ok: true, role: 'OWNER', isSponsor: false, keyId: expectedOwnerKeyId, envelope };
    }
  }
  const policyDoc = await loadPlatformPolicyWorker(env);
  const delegates = Array.isArray(policyDoc?.params?.delegates) ? policyDoc.params.delegates : [];
  for (const d of delegates) {
    if (!d || (d.role !== 'ADMIN' && d.role !== 'AUDITOR') || !d.publicKeyJwk) continue;
    const delegateKeyId = await computeOwnerOrDelegateKeyId(d.publicKeyJwk);
    if (!delegateKeyId) continue;
    if (envelope.signerKeyId && envelope.signerKeyId !== delegateKeyId) continue;
    const okDelegate = await verifyEcdsaPayload(d.publicKeyJwk, envelope, signature);
    if (okDelegate) {
      return { ok: true, role: d.role, isSponsor: false, keyId: delegateKeyId, label: String(d.label || d.role).slice(0, 60), envelope };
    }
  }
  return { ok: false, status: 401, error: 'invalid_cip_signature' };
}

function isCorpusItemHardBlocked(it) {
  if (!it || typeof it !== 'object') return true;
  if (it.geografia?.geoExact != null || it.reservedData?.geoExact != null) return true;
  const src = it.sourceMetadata || {};
  if (
    src.isExplicitOrGraphic === true ||
    src.safetyBlocked === true ||
    src.isSensitiveDocument === true ||
    it.isSensitiveDocument === true ||
    src.containsMinor === true ||
    it.containsMinor === true ||
    src.hasThirdPartyWatermark === true ||
    it.blockedForThirdParties === true
  ) {
    return true;
  }
  const opondScore = Number(
    it.opondScore ??
    it.dimensions?.control ??
    it.dimensions?.opond ??
    it.dimensions?.otra ??
    src.opondScore ??
    0
  );
  if (Number.isFinite(opondScore) && opondScore > 0.5) return true;
  if (it.available === false) return true;
  if (it.omega !== undefined && it.omega !== null && Number(it.omega) <= 0) return true;
  return false;
}

function extractCorpusMacro(it) {
  const geoMacro = it?.geografia?.macro || {};
  const gm = it?.geografia?.galleryMacro || {};
  const src = it?.sourceMetadata || {};
  const macroCoords = parseValidCoordPair(geoMacro.lat, geoMacro.lng);
  const gmCoords = !macroCoords ? parseValidCoordPair(gm.lat, gm.lng) : null;
  const chosen = macroCoords || gmCoords;

  const ciudad = String(geoMacro.ciudad || gm.ciudad || src.city || it?.city || '').trim().slice(0, 64);
  const region = String(src.macroRegion || it?.macroRegion || geoMacro.region || geoMacro.estado || '').trim().slice(0, 64);
  const pais = String(geoMacro.pais || gm.pais || src.country || it?.country || '').trim().slice(0, 64);
  const source = macroCoords
    ? (geoMacro.source || 'macro')
    : (gmCoords ? 'gallery_macro' : 'sin_gps_propio');

  const cellCountry = normLoc(pais || 'global') || 'global';
  const cellPlace = normLoc(ciudad || region || 'sin_region') || 'sin_region';
  const cellKey = `${cellCountry}|${cellPlace}`;
  const label = [ciudad || region || 'Sin región', pais].filter(Boolean).join(', ');

  return {
    cellKey,
    label,
    ciudad: ciudad || null,
    region: region || null,
    pais: pais || null,
    lat: chosen ? roundMacroCoord(chosen.lat) : null,
    lng: chosen ? roundMacroCoord(chosen.lng) : null,
    source,
    geoExact: null
  };
}

function extractCompactTags(it) {
  const out = [];
  const seen = new Set();
  const pushTag = (raw, fallbackDim = 'general', fallbackWeight = 0.5) => {
    let tRaw = '';
    let dRaw = fallbackDim;
    let wRaw = fallbackWeight;
    if (typeof raw === 'string') {
      tRaw = raw;
    } else if (raw && typeof raw === 'object') {
      tRaw = raw.termino ?? raw.term ?? raw.t ?? '';
      dRaw = raw.dimension ?? raw.d ?? fallbackDim;
      if (Number.isFinite(Number(raw.peso ?? raw.weight ?? raw.w))) {
        wRaw = Number(raw.peso ?? raw.weight ?? raw.w);
      }
    }
    const t = normLoc(tRaw).replace(/[^a-z0-9_]+/g, ' ').trim().slice(0, 32);
    if (!t || t.length < 2 || seen.has(t)) return;
    seen.add(t);
    out.push({
      t,
      d: String(dRaw || 'general').trim().slice(0, 16),
      w: Math.max(0, Math.min(1, Math.round(Number(wRaw) * 100) / 100))
    });
  };
  for (const raw of (Array.isArray(it?.tags) ? it.tags : [])) {
    pushTag(raw, 'general', 0.5);
    if (out.length >= 24) return out;
  }
  for (const raw of (Array.isArray(it?.sourceMetadata?.aiTags) ? it.sourceMetadata.aiTags : [])) {
    pushTag(raw, 'ai', 0.6);
    if (out.length >= 24) return out;
  }
  return out;
}

function extractSafeDimensions(it) {
  const dims = it?.dimensions || {};
  const out = {};
  for (const k of ['social', 'tecnica', 'artistica', 'comercial', 'cultural', 'arte', 'uso', 'lugar']) {
    if (dims[k] !== undefined && Number.isFinite(Number(dims[k]))) {
      out[k] = Math.round(Number(dims[k]) * 1000) / 1000;
    }
  }
  return out;
}

function matchesAllowedRegions(macro, allowedRegionsNorm) {
  if (!allowedRegionsNorm || allowedRegionsNorm.has('*')) return true;
  const candidates = [
    normLoc(macro.pais || ''),
    normLoc(macro.region || ''),
    normLoc(macro.ciudad || ''),
    normLoc(macro.cellKey || '')
  ].filter(Boolean);
  for (const c of candidates) {
    if (allowedRegionsNorm.has(c)) return true;
  }
  return false;
}

function sanitizeSnapshotForSponsor(snap) {
  if (!snap || typeof snap !== 'object') return null;
  const clone = { ...snap };
  delete clone.snapshotFichasBytes;
  delete clone.opondBlockedCount;
  delete clone.payPendingQueueCount;
  delete clone.billboardsCount;
  return clone;
}

function stripAtlasItemsForCip(atlasSnap, isSponsor) {
  const rawEvents = Array.isArray(atlasSnap?.events) ? atlasSnap.events : [];
  const rawCols = Array.isArray(atlasSnap?.collections) ? atlasSnap.collections : [];
  const rawBillboards = Array.isArray(atlasSnap?.billboards) ? atlasSnap.billboards : [];
  const events = rawEvents.map((ev) => {
    if (isSponsor) {
      return {
        id: ev?.id || null,
        kind: ev?.kind || 'Evento',
        status: ev?.status || 'active',
        macro: ev?.macro ? { ciudad: ev.macro.ciudad || null, pais: ev.macro.pais || null } : null,
        tags: Array.isArray(ev?.tags) ? ev.tags.slice(0, 12) : [],
        createdAt: ev?.createdAt ? String(ev.createdAt).slice(0, 10) : null,
        geoExact: null
      };
    }
    return {
      id: ev?.id || null,
      kind: ev?.kind || 'Evento',
      title: ev?.title || '',
      status: ev?.status || 'active',
      organizerRole: ev?.organizerRole || null,
      prizeType: ev?.prizeType || 'non_money',
      prizeAmountUsd: Number(ev?.prizeAmountUsd || 0),
      macro: ev?.macro || null,
      tags: Array.isArray(ev?.tags) ? ev.tags.slice(0, 12) : [],
      createdAt: ev?.createdAt || null,
      closedAt: ev?.closedAt || null,
      geoExact: null
    };
  });
  const collections = rawCols.map((c) => {
    if (isSponsor) {
      return {
        id: c?.id || null,
        kind: c?.kind || 'CP',
        status: c?.status || 'active',
        topKeywords: Array.isArray(c?.topKeywords) ? c.topKeywords.slice(0, 12) : [],
        itemCount: Array.isArray(c?.iduIds) ? c.iduIds.length : 0,
        createdAt: c?.createdAtIso ? String(c.createdAtIso).slice(0, 10) : null,
        geoExact: null
      };
    }
    return {
      id: c?.id || null,
      kind: c?.kind || 'CP',
      title: c?.title || '',
      status: c?.status || 'active',
      sponsorId: c?.sponsorId || null,
      sponsorNodeId: c?.sponsorNodeId || null,
      topKeywords: Array.isArray(c?.topKeywords) ? c.topKeywords.slice(0, 12) : [],
      itemCount: Array.isArray(c?.iduIds) ? c.iduIds.length : 0,
      referenceTotalUsd: Number(c?.referenceTotalUsd || 0),
      currentPriceUsd: Number(c?.currentPriceUsd || 0),
      createdAtIso: c?.createdAtIso || null,
      updatedAtIso: c?.updatedAtIso || null,
      geoExact: null
    };
  });
  if (isSponsor) return { events, collections };
  const billboards = rawBillboards.map((b) => ({
    id: b?.id || null,
    kind: b?.kind || 'Patrocinado',
    title: b?.title || '',
    region: b?.region || 'Global',
    status: b?.status || 'active',
    tags: Array.isArray(b?.tags) ? b.tags.slice(0, 12) : [],
    nodeId: b?.nodeId || null,
    createdAt: b?.createdAt || null,
    expiresAt: b?.expiresAt || null,
    geoExact: null
  }));
  return { events, collections, billboards };
}

async function buildCipCorpusResponse(env, auth, body) {
  const [fichasSnap, atlasSnap, policyDoc, revokedDoc, payQueue] = await Promise.all([
    loadFichasSnapshot(env),
    loadAtlasSnapshot(env),
    loadPlatformPolicyWorker(env),
    loadRevokedSponsorsWorker(env),
    env.UFI_INDEX.get(PAY_PENDING_QUEUE_KEY, { type: 'json' })
  ]);

  const requestedPreview = String(body?.previewAs || auth.envelope?.previewAs || '').trim().toUpperCase();
  const isSponsorMode = auth.isSponsor || CIP_VALID_SPONSOR_PLANS.has(requestedPreview);
  const corpusMode = isSponsorMode ? 'sponsor_kanon' : 'master';
  const effectivePlan = auth.isSponsor
    ? auth.license.plan
    : (CIP_VALID_SPONSOR_PLANS.has(requestedPreview) ? requestedPreview : auth.role);
  const isPreview = !auth.isSponsor && isSponsorMode;
  const includeUnverified = !isSponsorMode && (auth.envelope?.includeUnverified === true || body?.includeUnverified === true);

  const allowedRegionsNorm = auth.isSponsor
    ? new Set(auth.license.allowedRegions.map((r) => normLoc(r)))
    : null;

  const rawItems = Array.isArray(fichasSnap?.items) ? fichasSnap.items : [];
  const snapshotFichasBytes = fichasSnap ? UTF8_ENCODER.encode(JSON.stringify(fichasSnap)).length : 0;

  let excludedPrivacyCount = 0;
  let unverifiedCount = 0;
  const eligibleRows = [];
  const cellMap = new Map();
  const allNodesSet = new Set();

  for (const it of rawItems) {
    if (isCorpusItemHardBlocked(it)) {
      excludedPrivacyCount++;
      continue;
    }
    const aiVerified = String(it?.sourceMetadata?.aiAnalyzedAt || '').trim().length >= 8;
    if (!aiVerified) {
      unverifiedCount++;
      if (isSponsorMode || !includeUnverified) continue;
    }
    const macro = extractCorpusMacro(it);
    if (allowedRegionsNorm && !matchesAllowedRegions(macro, allowedRegionsNorm)) continue;

    const nodeId = String(it?.nodeId || '').trim();
    if (nodeId) allNodesSet.add(nodeId);

    let cell = cellMap.get(macro.cellKey);
    if (!cell) {
      cell = {
        cellKey: macro.cellKey,
        label: macro.label,
        ciudad: macro.ciudad,
        pais: macro.pais,
        ufCount: 0,
        nodes: new Set(),
        latSum: 0,
        lngSum: 0,
        coordCount: 0
      };
      cellMap.set(macro.cellKey, cell);
    }
    cell.ufCount++;
    if (nodeId) cell.nodes.add(nodeId);
    if (macro.lat !== null && macro.lng !== null) {
      cell.latSum += macro.lat;
      cell.lngSum += macro.lng;
      cell.coordCount++;
    }

    eligibleRows.push({ it, macro, aiVerified, nodeId });
  }

  const totalEligible = Math.max(1, eligibleRows.length);
  const cellStats = new Map();
  for (const cell of cellMap.values()) {
    const passesK = cell.ufCount >= ANALYTICS_K_MIN_UF && cell.nodes.size >= ANALYTICS_K_MIN_NODES;
    cellStats.set(cell.cellKey, {
      cellKey: cell.cellKey,
      label: cell.label,
      ciudad: cell.ciudad,
      pais: cell.pais,
      ufCount: cell.ufCount,
      uniqueNodesCount: cell.nodes.size,
      sharePct: Number(((cell.ufCount / totalEligible) * 100).toFixed(1)),
      centroidLat: cell.coordCount > 0 ? roundMacroCoord(cell.latSum / cell.coordCount) : null,
      centroidLng: cell.coordCount > 0 ? roundMacroCoord(cell.lngSum / cell.coordCount) : null,
      passesK
    });
  }

  const collections = Array.isArray(atlasSnap?.collections) ? atlasSnap.collections : [];
  let cpCount = 0;
  let ccCount = 0;
  for (const c of collections) {
    const kind = String(c?.kind || '').toUpperCase();
    if (kind === 'CC') ccCount++;
    else if (kind === 'CP') cpCount++;
  }
  const eventsCount = Array.isArray(atlasSnap?.events) ? atlasSnap.events.length : 0;
  const billboardsCount = Array.isArray(atlasSnap?.billboards) ? atlasSnap.billboards.length : 0;
  const payPendingQueueCount = Array.isArray(payQueue) ? payQueue.length : 0;
  const generatedAt = new Date().toISOString();

  if (corpusMode === 'sponsor_kanon') {
    const records = [];
    let suppressedCount = 0;
    for (let i = 0; i < eligibleRows.length; i++) {
      const { it, macro } = eligibleRows[i];
      const cs = cellStats.get(macro.cellKey);
      if (!cs || !cs.passesK) {
        suppressedCount++;
        continue;
      }
      const obsRec = {
        obsId: `OBS-${String(records.length + 1).padStart(4, '0')}`,
        issuedDate: String(it?.issuedAt || generatedAt).slice(0, 10),
        omega: Math.round((Number(it?.omega) || 0) * 1000) / 1000,
        frame: classifyAnalyticsFrameWorker(it),
        quality: classifyAnalyticsQualityWorker(it),
        dimensions: extractSafeDimensions(it),
        tags: extractCompactTags(it),
        industries: Array.isArray(it?.sourceMetadata?.aiIndustries) ? it.sourceMetadata.aiIndustries.slice(0, 12) : [],
        cellKey: macro.cellKey,
        macro: {
          ciudad: cs.ciudad,
          pais: cs.pais,
          lat: cs.centroidLat,
          lng: cs.centroidLng
        },
        geoExact: null
      };
      if (effectivePlan === 'ENTERPRISE' && it?.idu) {
        obsRec.idu = it.idu;
      }
      records.push(obsRec);
    }

    const macroCells = [];
    let suppressedCellsCount = 0;
    let suppressedUfSum = 0;
    for (const cs of cellStats.values()) {
      if (cs.passesK) {
        macroCells.push({
          cellKey: cs.cellKey,
          label: cs.label,
          ciudad: cs.ciudad,
          pais: cs.pais,
          ufCount: cs.ufCount,
          uniqueNodesCount: cs.uniqueNodesCount,
          sharePct: cs.sharePct,
          centroidLat: cs.centroidLat,
          centroidLng: cs.centroidLng,
          suppressed: false
        });
      } else {
        suppressedCellsCount++;
        suppressedUfSum += cs.ufCount;
      }
    }
    macroCells.sort((a, b) => b.ufCount - a.ufCount || a.cellKey.localeCompare(b.cellKey));
    const activeMacroCells = macroCells.length;
    if (suppressedUfSum > 0) {
      macroCells.push({
        cellKey: '__other__',
        label: 'Otras regiones (K-anon)',
        ciudad: null,
        pais: null,
        ufCount: suppressedUfSum,
        uniqueNodesCount: null,
        sharePct: Number(((suppressedUfSum / totalEligible) * 100).toFixed(1)),
        centroidLat: null,
        centroidLng: null,
        suppressed: true,
        suppressedCellsCount
      });
    }

    return {
      success: true,
      cipVersion: CIP_API_VERSION,
      corpusMode: 'sponsor_kanon',
      effectiveRole: effectivePlan,
      isPreview,
      generatedAt,
      dictionaryVersion: ANALYTICS_DICT_VERSION,
      opondRuleVersion: ANALYTICS_OPOND_VERSION,
      weightsHash: computeCipWeightsHash(),
      geoExact: null,
      kPolicy: { minUf: ANALYTICS_K_MIN_UF, minNodes: ANALYTICS_K_MIN_NODES },
      summary: {
        corpusCount: records.length,
        suppressedCount,
        activeMacroCells,
        cpCount,
        ccCount,
        eventsCount
      },
      macroCells,
      records,
      atlasMeta: stripAtlasItemsForCip(atlasSnap, true)
    };
  }

  const records = eligibleRows.map(({ it, macro, aiVerified, nodeId }) => ({
    idu: it?.idu || null,
    title: String(it?.title || '').slice(0, 120),
    issuedAt: it?.issuedAt || null,
    capturedDate: it?.sourceMetadata?.capturedOrIngestedDate || null,
    nodeId: nodeId || null,
    omega: Math.round((Number(it?.omega) || 0) * 1000) / 1000,
    vfUsd: Math.round((Number(it?.vfUsd ?? it?.jpk ?? 0) || 0) * 100) / 100,
    frame: classifyAnalyticsFrameWorker(it),
    quality: classifyAnalyticsQualityWorker(it),
    dimensions: extractSafeDimensions(it),
    tags: extractCompactTags(it),
    atomicTagsByDimension: it?.atomicTagsByDimension && typeof it.atomicTagsByDimension === 'object'
      ? it.atomicTagsByDimension
      : null,
    industries: Array.isArray(it?.sourceMetadata?.aiIndustries) ? it.sourceMetadata.aiIndustries.slice(0, 12) : [],
    containsPeople: fichaContainsPeople(it),
    aiVerified,
    cellKey: macro.cellKey,
    macro: {
      ciudad: macro.ciudad,
      region: macro.region,
      pais: macro.pais,
      lat: macro.lat,
      lng: macro.lng,
      source: macro.source
    },
    geoExact: null
  }));

  const macroCells = Array.from(cellStats.values())
    .sort((a, b) => b.ufCount - a.ufCount || a.cellKey.localeCompare(b.cellKey));

  return {
    success: true,
    cipVersion: CIP_API_VERSION,
    corpusMode: 'master',
    effectiveRole: auth.role,
    isPreview: false,
    generatedAt,
    dictionaryVersion: ANALYTICS_DICT_VERSION,
    opondRuleVersion: ANALYTICS_OPOND_VERSION,
    weightsHash: computeCipWeightsHash(),
    geoExact: null,
    summary: {
      totalGlobalAd: Math.max(Number(fichasSnap?.totalGlobalAd || 0), rawItems.length),
      corpusCount: records.length,
      excludedPrivacyCount,
      unverifiedCount,
      uniqueNodes: allNodesSet.size,
      cpCount,
      ccCount,
      eventsCount,
      billboardsCount,
      snapshotFichasBytes,
      payPendingQueueCount
    },
    macroCells,
    records,
    atlasMeta: stripAtlasItemsForCip(atlasSnap, false),
    governance: {
      policyVersion: Number(policyDoc?.version || 0),
      revokedLicensesCount: revokedDoc.revoked.length
    }
  };
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/api/ufi/health') {
      return jsonResponse({ success: true, service: 'joubipick-ufi-index', version: 'v7', paymentsVersion: PAY_VERSION, cipVersion: CIP_API_VERSION });
    }

    if (request.method === 'GET' && url.pathname === '/api/ufi/policy') {
      const policy = await loadPlatformPolicyWorker(env);
      return jsonResponse({
        success: true,
        policy,
        source: policy ? 'signed' : 'default',
        version: Number(policy?.version || 0)
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/governance/policy/publish') {
      const body = await request.json().catch(() => null);
      if (body?.sponsorLicense) {
        return jsonResponse({ success: false, error: 'governance_owner_only' }, 403);
      }
      const policyDoc = body?.policyDoc;
      const check = await verifyPlatformPolicyDocWorker(policyDoc, env);
      if (!check.ok) {
        return jsonResponse({ success: false, error: check.error }, check.status);
      }
      const existing = await loadPlatformPolicyWorker(env);
      const previousVersion = Number(existing?.version || 0);
      if (existing && check.version < previousVersion) {
        return jsonResponse({ success: false, error: 'policy_version_rollback', currentVersion: previousVersion }, 409);
      }
      await env.UFI_INDEX.put(PLATFORM_POLICY_KEY, JSON.stringify(policyDoc));
      return jsonResponse({ success: true, policy: policyDoc, previousVersion });
    }

    if (request.method === 'GET' && url.pathname === '/api/ufi/translate') {
      const rawQ = String(url.searchParams.get('q') || '').trim().slice(0, 180);
      if (!rawQ) return jsonResponse({ success: false, error: 'missing_q' }, 400);
      const normKey = rawQ
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const cacheKey = `trans:${normKey}`;
      const cached = await env.UFI_INDEX.get(cacheKey, { type: 'json' });
      if (cached && Array.isArray(cached.es) && cached.es.length > 0) {
        return jsonResponse({ success: true, cached: true, es: cached.es, en: cached.en || [] });
      }

      const cleanTokens = (str) => Array.from(new Set(
        String(str || '')
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 2 && w.length <= 28)
      )).slice(0, 16);

      let translatedText = '';
      if (env.AI && typeof env.AI.run === 'function') {
        try {
          const aiOut = await env.AI.run('@cf/meta/m2m100-1.2b', {
            text: rawQ,
            target_lang: 'spanish'
          });
          translatedText = String(aiOut?.translated_text || '').trim();
        } catch {}
      }
      if (!translatedText) {
        try {
          const mmRes = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(rawQ)}&langpair=autodetect|es`);
          if (mmRes.ok) {
            const mmJson = await mmRes.json();
            const txt = String(mmJson?.responseData?.translatedText || '').trim();
            if (txt && !/MYMEMORY WARNING/i.test(txt)) translatedText = txt;
          }
        } catch {}
      }

      const es = cleanTokens(translatedText);
      if (es.length === 0) return jsonResponse({ success: false, error: 'translation_unavailable' }, 502);
      await env.UFI_INDEX.put(cacheKey, JSON.stringify({ es, en: [] }), { expirationTtl: 60 * 60 * 24 * 30 });
      return jsonResponse({ success: true, cached: false, es, en: [] });
    }

    if (request.method === 'GET' && url.pathname === '/api/ufi/sync') {
      const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 250));
      const viewerNodeId = String(url.searchParams.get('viewerNodeId') || '').trim();
      const rawRadius = url.searchParams.get('radiusKm');
      const radiusKm = rawRadius !== null && rawRadius !== ''
        ? Math.min(500, Math.max(0, Number(rawRadius) || 0))
        : 50;
      const vf = String(url.searchParams.get('vf') || '');
      const va = String(url.searchParams.get('va') || '');
      const viewer = parseViewerFromRequest(request);

      const [fichasSnap, atlasSnap] = await Promise.all([
        loadFichasSnapshot(env),
        loadAtlasSnapshot(env)
      ]);

      const feedVersion = `${ANALYTICS_OPOND_VERSION}|${fichasSnap.version}|${viewerNodeId || 'anon'}|${viewer.city || ''}|${radiusKm}|${limit}`;
      const atlasVersion = atlasSnap.version;

      let feed;
      if (vf && vf === feedVersion) {
        feed = {
          unchanged: true,
          version: feedVersion,
          totalGlobalAd: Math.max(Number(fichasSnap.totalGlobalAd || 0), fichasSnap.items.length)
        };
      } else {
        const filtered = filterFeedForViewer(fichasSnap, { viewerNodeId, viewer, radiusKm, limit });
        feed = {
          unchanged: false,
          version: feedVersion,
          shieldSummary: {
            radiusKm,
            viewerCity: viewer.city || null
          },
          ...filtered
        };
      }

      let atlas;
      if (va && va === atlasVersion) {
        atlas = {
          unchanged: true,
          version: atlasVersion
        };
      } else {
        atlas = {
          unchanged: false,
          version: atlasVersion,
          totalEvents: atlasSnap.events.length,
          events: atlasSnap.events,
          totalCollections: atlasSnap.collections.length,
          collections: atlasSnap.collections,
          totalBillboards: (atlasSnap.billboards || []).length,
          billboards: atlasSnap.billboards || []
        };
      }

      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        versions: { feed: feedVersion, atlas: atlasVersion },
        feed,
        atlas
      });
    }

    if (request.method === 'GET' && url.pathname === '/api/ufi/feed') {
      const limit = Math.min(500, Math.max(1, Number(url.searchParams.get('limit')) || 250));
      const viewerNodeId = String(url.searchParams.get('viewerNodeId') || '').trim();
      const rawRadius = url.searchParams.get('radiusKm');
      const radiusKm = rawRadius !== null && rawRadius !== ''
        ? Math.min(500, Math.max(0, Number(rawRadius) || 0))
        : 50;
      const viewer = parseViewerFromRequest(request);
      const fichasSnap = await loadFichasSnapshot(env);
      const filtered = filterFeedForViewer(fichasSnap, { viewerNodeId, viewer, radiusKm, limit });

      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        shieldSummary: {
          radiusKm,
          viewerCity: viewer.city || null
        },
        ...filtered
      });
    }

    if (request.method === 'GET' && url.pathname === '/api/ufi/events') {
      const atlasSnap = await loadAtlasSnapshot(env);
      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        totalEvents: atlasSnap.events.length,
        events: atlasSnap.events
      });
    }

    if (request.method === 'GET' && url.pathname === '/api/ufi/collections') {
      const atlasSnap = await loadAtlasSnapshot(env);
      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        totalCollections: atlasSnap.collections.length,
        collections: atlasSnap.collections
      });
    }

    if (request.method === 'GET' && url.pathname === '/api/ufi/billboards') {
      const atlasSnap = await loadAtlasSnapshot(env);
      const list = Array.isArray(atlasSnap.billboards) ? atlasSnap.billboards : [];
      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        totalBillboards: list.length,
        billboards: list
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/ufi/billboards') {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') {
        return jsonResponse({ success: false, error: 'invalid_billboard_payload' }, 400);
      }

      // Auth: firma ECDSA P-256 del nodo propietario o firma/token OWNER/ADMIN
      let actorNodeId = '';
      let isOwnerOrAdmin = false;
      let payload = null;

      if (body.envelope || body.adminToken) {
        const ownerAuth = await verifyOwnerPayAuth(body, env);
        if (!ownerAuth.ok) {
          return jsonResponse({ success: false, error: ownerAuth.error }, ownerAuth.status);
        }
        isOwnerOrAdmin = true;
        payload = ownerAuth.envelope || body.payload || {};
        actorNodeId = String(payload.nodeId || 'OWNER').trim();
      } else {
        const nodeAuth = await verifySignedPayAction(body);
        if (!nodeAuth.ok) {
          return jsonResponse({ success: false, error: nodeAuth.error }, nodeAuth.status);
        }
        actorNodeId = nodeAuth.nodeId;
        payload = nodeAuth.payload;
      }

      const action = String(payload.action || 'upsert_billboard').trim();
      const nowIso = new Date().toISOString();

      if (action === 'set_billboard_status') {
        const id = String(payload.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
        const nextStatus = String(payload.status || '').trim().toLowerCase();
        if (!id || !VALID_BILLBOARD_STATUSES.has(nextStatus)) {
          return jsonResponse({ success: false, error: 'invalid_billboard_status' }, 400);
        }
        const kvKey = `billboard:${id}`;
        const existing = await env.UFI_INDEX.get(kvKey, { type: 'json' });
        if (!existing) {
          return jsonResponse({ success: false, error: 'billboard_not_found' }, 404);
        }
        if (!isOwnerOrAdmin && existing.nodeId !== actorNodeId) {
          return jsonResponse({ success: false, error: 'forbidden_billboard_owner' }, 403);
        }
        const updated = {
          ...existing,
          status: nextStatus,
          paused: nextStatus !== 'active',
          updatedAt: nowIso
        };
        await env.UFI_INDEX.put(kvKey, JSON.stringify(updated), {
          expirationTtl: BILLBOARD_TTL_SECONDS,
          metadata: { id, status: nextStatus, nodeId: existing.nodeId, updatedAt: nowIso }
        });

        const atlasSnap = await loadAtlasSnapshot(env);
        const prevBillboards = Array.isArray(atlasSnap.billboards) ? atlasSnap.billboards : [];
        const nextBillboards = (nextStatus === 'retired'
          ? prevBillboards.filter((b) => b && b.id !== id)
          : [updated, ...prevBillboards.filter((b) => b && b.id !== id && b.status !== 'retired')]
        )
          .sort((a, b) => getBillboardTimestampMs(b) - getBillboardTimestampMs(a))
          .slice(0, MAX_SNAPSHOT_BILLBOARDS);

        await env.UFI_INDEX.put(SNAPSHOT_ATLAS_KEY, JSON.stringify({
          version: `a-${Date.now().toString(36)}-${atlasSnap.events.length}-${atlasSnap.collections.length}-${nextBillboards.length}`,
          updatedAt: nowIso,
          events: atlasSnap.events,
          collections: atlasSnap.collections,
          billboards: nextBillboards
        }));

        return jsonResponse({
          success: true,
          nodeVersion: 'ufi-index-v7',
          billboard: updated
        });
      }

      if (payload.geoExact != null || body.geoExact != null) {
        return jsonResponse({ success: false, error: 'geoExact_no_aislado' }, 400);
      }

      const organizerRole = String(payload.organizerRole || '').toUpperCase();
      if (!isOwnerOrAdmin && organizerRole !== 'PP') {
        return jsonResponse({ success: false, error: 'profile_pp_required' }, 403);
      }

      const title = String(payload.title || '').trim().slice(0, 100);
      if (title.length < 3) {
        return jsonResponse({ success: false, error: 'invalid_billboard_title' }, 400);
      }

      const rawKind = String(payload.kind || 'Patrocinado').trim();
      if (!VALID_BILLBOARD_KINDS.has(rawKind)) {
        return jsonResponse({ success: false, error: 'invalid_billboard_kind' }, 400);
      }
      const kind = rawKind === 'Promoción' ? 'Promoción' : 'Patrocinado';

      const linkCheck = validateWorkerLinkUrl(payload.linkUrl);
      if (!linkCheck.ok) {
        return jsonResponse({ success: false, error: 'invalid_link_url' }, 400);
      }

      const coverCheck = validateWorkerCoverImage(payload.coverImageUrl || payload.imageUrl || '');
      if (!coverCheck.ok) {
        return jsonResponse({ success: false, error: 'invalid_cover_image' }, 400);
      }

      const id = String(payload.id || `cmp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`)
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 64);
      const kvKey = `billboard:${id}`;
      const existing = await env.UFI_INDEX.get(kvKey, { type: 'json' });
      if (existing && !isOwnerOrAdmin && existing.nodeId && existing.nodeId !== actorNodeId) {
        return jsonResponse({ success: false, error: 'forbidden_billboard_owner' }, 403);
      }

      const durationDays = Math.max(1, Math.min(90, Math.round(Number(payload.durationDays) || 15)));
      const rawStatus = String(payload.status || 'active').trim().toLowerCase();
      const status = (rawStatus === 'paused' || rawStatus === 'pending_review') ? rawStatus : 'active';
      const keywords = Array.from(new Set(
        (Array.isArray(payload.keywords) ? payload.keywords : String(payload.keywords || '').split(/[,;\s]+/))
          .map((t) => normLoc(t))
          .filter((t) => t.length >= 2 && t.length <= 32)
      )).slice(0, 12);

      const createdAt = existing?.createdAt || nowIso;
      const expiresAt = payload.expiresAt && Number.isFinite(Date.parse(String(payload.expiresAt)))
        ? String(payload.expiresAt).slice(0, 40)
        : new Date(Date.now() + durationDays * 86400000).toISOString();

      const record = {
        id,
        kind,
        title,
        reward: String(payload.reward || '').trim().slice(0, 120),
        region: String(payload.region || 'Global').trim().slice(0, 64),
        keywords: keywords.join(', '),
        tags: keywords,
        rules: String(payload.rules || '').trim().slice(0, 400),
        sponsorName: String(payload.sponsorName || (isOwnerOrAdmin ? 'JoubiPick Oficial' : 'Operador PP')).trim().slice(0, 80),
        sponsorNodeId: existing?.sponsorNodeId || actorNodeId,
        nodeId: existing?.nodeId || actorNodeId,
        linkUrl: linkCheck.url,
        coverImageUrl: coverCheck.url,
        imageUrl: coverCheck.url,
        coverSourceIdu: payload.coverSourceIdu ? String(payload.coverSourceIdu).trim().slice(0, 80) : null,
        durationDays,
        status,
        paused: status !== 'active',
        createdAt,
        updatedAt: nowIso,
        expiresAt,
        geoExact: null
      };

      await env.UFI_INDEX.put(kvKey, JSON.stringify(record), {
        expirationTtl: BILLBOARD_TTL_SECONDS,
        metadata: { id, kind, status, nodeId: record.nodeId, expiresAt, updatedAt: nowIso }
      });

      const atlasSnap = await loadAtlasSnapshot(env);
      const prevBillboards = Array.isArray(atlasSnap.billboards) ? atlasSnap.billboards : [];
      const nextBillboards = [
        record,
        ...prevBillboards.filter((b) => b && b.id !== id && b.status !== 'retired')
      ]
        .sort((a, b) => getBillboardTimestampMs(b) - getBillboardTimestampMs(a))
        .slice(0, MAX_SNAPSHOT_BILLBOARDS);

      await env.UFI_INDEX.put(SNAPSHOT_ATLAS_KEY, JSON.stringify({
        version: `a-${Date.now().toString(36)}-${atlasSnap.events.length}-${atlasSnap.collections.length}-${nextBillboards.length}`,
        updatedAt: nowIso,
        events: atlasSnap.events,
        collections: atlasSnap.collections,
        billboards: nextBillboards
      }));

      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        billboard: record
      }, existing ? 200 : 201);
    }

    if (request.method === 'POST' && url.pathname === '/api/ufi/collections') {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') {
        return jsonResponse({ success: false, error: 'invalid_collection_payload' }, 400);
      }
      if (body.geoExact != null) {
        return jsonResponse({ success: false, error: 'PRIVACY_VIOLATION_GEO_EXACT' }, 422);
      }
      if (body.isSeedGuide === true) {
        return jsonResponse({ success: false, error: 'seed_guide_not_publishable' }, 400);
      }
      const rawId = String(body.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      const title = String(body.title || '').trim().slice(0, 120);
      const kind = String(body.kind || '').toUpperCase();
      const status = String(body.status || 'active').trim();
      if (rawId.length < 4 || title.length < 3 || !VALID_COLLECTION_KINDS.has(kind)) {
        return jsonResponse({ success: false, error: 'missing_required_fields' }, 400);
      }
      if (!VALID_COLLECTION_STATUSES.has(status)) {
        return jsonResponse({ success: false, error: 'invalid_collection_status' }, 400);
      }

      const kvKey = `col:${rawId}`;
      const existing = await env.UFI_INDEX.get(kvKey, { type: 'json' });
      const nowIso = new Date().toISOString();
      const incomingUpdatedIso = String(body.updatedAtIso || body.soldAtIso || body.expiredAtIso || body.releasedAt || body.createdAtIso || nowIso);

      if (existing) {
        if (existing.status === 'sold' && status === 'active') {
          return jsonResponse({
            success: true,
            nodeVersion: 'ufi-index-v7',
            preservedExisting: true,
            id: rawId,
            collection: existing
          });
        }
        const existingTs = getColTimestampMs(existing);
        const incomingTs = Date.parse(incomingUpdatedIso) || 0;
        const incomingRounds = Array.isArray(body.negotiation?.rounds) ? body.negotiation.rounds.length : 0;
        const existingRounds = Array.isArray(existing.negotiation?.rounds) ? existing.negotiation.rounds.length : 0;
        if (existingTs > 0 && incomingTs > 0 && (existingTs > incomingTs || (existingTs === incomingTs && existingRounds > incomingRounds))) {
          return jsonResponse({
            success: true,
            nodeVersion: 'ufi-index-v7',
            preservedExisting: true,
            id: rawId,
            collection: existing
          });
        }
      }

      const sponsorNodeId = String(body.sponsorNodeId || existing?.sponsorNodeId || '').trim().slice(0, 80);
      const existingThumbById = new Map();
      if (Array.isArray(existing?.itemSnapshots)) {
        for (const s of existing.itemSnapshots) {
          if (s?.id && s.thumbnailUrl) existingThumbById.set(s.id, sanitizeCollectionThumb(s.thumbnailUrl));
        }
      }

      const itemSnapshots = (Array.isArray(body.itemSnapshots) ? body.itemSnapshots : [])
        .slice(0, 16)
        .map((s, idx) => {
          const sid = String(s?.id || '').trim().slice(0, 80);
          const safeThumb = idx < 4
            ? (sanitizeCollectionThumb(s?.thumbnailUrl) || existingThumbById.get(sid) || '')
            : sanitizeCollectionThumb(s?.thumbnailUrl);
          return {
            id: sid,
            title: String(s?.title || sid).trim().slice(0, 100),
            ownerKey: String(s?.ownerKey || '').trim().slice(0, 80),
            vfUsd: Number.isFinite(Number(s?.vfUsd)) ? Math.max(0, Number(s.vfUsd)) : 0,
            singularity: Number.isFinite(Number(s?.singularity)) ? Math.max(0, Math.min(1, Number(s.singularity))) : 0.5,
            thumbnailUrl: safeThumb
          };
        })
        .filter((s) => s.id);

      const safeRounds = (Array.isArray(body.negotiation?.rounds) ? body.negotiation.rounds : [])
        .slice(-40)
        .map((r) => ({
          actor: String(r?.actor || '').trim().slice(0, 80),
          role: String(r?.role || '').trim().slice(0, 24),
          action: String(r?.action || '').trim().slice(0, 40),
          amountUsd: Number.isFinite(Number(r?.amountUsd)) ? Number(r.amountUsd) : 0,
          atIso: String(r?.atIso || nowIso).slice(0, 40)
        }));

      const rawPending = body.negotiation?.pendingOffer;
      const safePending = rawPending && Number.isFinite(Number(rawPending.amountUsd))
        ? {
            buyerName: String(rawPending.buyerName || 'Comprador UFI').trim().slice(0, 80),
            amountUsd: Number(rawPending.amountUsd),
            direction: rawPending.direction === 'up' ? 'up' : 'down',
            atIso: String(rawPending.atIso || nowIso).slice(0, 40)
          }
        : null;

      const sanitized = {
        id: rawId,
        kind,
        isOwnGalleryOnly: Boolean(body.isOwnGalleryOnly),
        hasThirdPartyItems: Boolean(body.hasThirdPartyItems),
        sponsorId: String(body.sponsorId || 'PP').trim().slice(0, 16),
        sponsorName: String(body.sponsorName || 'Operador PP').trim().slice(0, 80),
        sponsorOwnerKey: String(body.sponsorOwnerKey || 'self:local').trim().slice(0, 80),
        sponsorNodeId,
        title,
        description: String(body.description || '').trim().slice(0, 500),
        licenseType: String(body.licenseType || 'exclusiva').trim().slice(0, 40),
        iduIds: (Array.isArray(body.iduIds) ? body.iduIds : []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 32),
        itemSnapshots,
        authorKeys: (Array.isArray(body.authorKeys) ? body.authorKeys : []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 32),
        topKeywords: (Array.isArray(body.topKeywords) ? body.topKeywords : []).map((x) => normLoc(x)).filter(Boolean).slice(0, 12),
        durationDays: Math.max(1, Math.min(90, Math.round(Number(body.durationDays) || 15))),
        createdAtMs: Number(body.createdAtMs) || Date.now(),
        createdAtIso: String(body.createdAtIso || nowIso).slice(0, 40),
        updatedAtIso: incomingUpdatedIso.slice(0, 40),
        expiresAtMs: Number(body.expiresAtMs) || (Date.now() + 15 * 86400000),
        expiresAtIso: String(body.expiresAtIso || nowIso).slice(0, 40),
        soldAtIso: body.soldAtIso ? String(body.soldAtIso).slice(0, 40) : undefined,
        expiredAtIso: body.expiredAtIso ? String(body.expiredAtIso).slice(0, 40) : undefined,
        releasedAt: body.releasedAt ? String(body.releasedAt).slice(0, 40) : undefined,
        releaseReason: body.releaseReason ? String(body.releaseReason).slice(0, 40) : undefined,
        status,
        referenceTotalUsd: Number.isFinite(Number(body.referenceTotalUsd)) ? Number(body.referenceTotalUsd) : 0,
        currentPriceUsd: Number.isFinite(Number(body.currentPriceUsd)) ? Number(body.currentPriceUsd) : 0,
        avgSingularity: Number.isFinite(Number(body.avgSingularity)) ? Number(body.avgSingularity) : 0.5,
        floorPct: Number.isFinite(Number(body.floorPct)) ? Number(body.floorPct) : 0,
        protectedFloorUsd: Number.isFinite(Number(body.protectedFloorUsd)) ? Number(body.protectedFloorUsd) : 0,
        curatorFeePct: Number.isFinite(Number(body.curatorFeePct)) ? Number(body.curatorFeePct) : 0,
        promoteInBillboard: Boolean(body.promoteInBillboard),
        negotiation: {
          pendingOffer: safePending,
          rounds: safeRounds
        },
        settlement: body.settlement && typeof body.settlement === 'object' ? body.settlement : null,
        geoExact: null
      };

      await env.UFI_INDEX.put(kvKey, JSON.stringify(sanitized), {
        expirationTtl: COLLECTION_TTL_SECONDS,
        metadata: { kind, status, sponsorNodeId, updatedAtIso: sanitized.updatedAtIso }
      });

      const atlasSnap = await loadAtlasSnapshot(env);
      const nextCols = [
        sanitized,
        ...atlasSnap.collections.filter((c) => c && c.id !== rawId)
      ]
        .sort((a, b) => getColTimestampMs(b) - getColTimestampMs(a))
        .slice(0, 200);
      const prevBillboards = Array.isArray(atlasSnap.billboards) ? atlasSnap.billboards : [];
      await env.UFI_INDEX.put(SNAPSHOT_ATLAS_KEY, JSON.stringify({
        version: `a-${Date.now().toString(36)}-${atlasSnap.events.length}-${nextCols.length}-${prevBillboards.length}`,
        updatedAt: new Date().toISOString(),
        events: atlasSnap.events,
        collections: nextCols,
        billboards: prevBillboards
      }));

      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        id: rawId,
        collection: sanitized
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/ufi/events') {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object') {
        return jsonResponse({ success: false, error: 'invalid_event_payload' }, 400);
      }
      if (body.geoExact != null || body.macro?.geoExact != null) {
        return jsonResponse({ success: false, error: 'geoExact_no_aislado' }, 400);
      }
      const title = String(body.title || '').trim().slice(0, 120);
      const nodeId = String(body.nodeId || '').trim().slice(0, 64);
      const organizerRole = String(body.organizerRole || '').toUpperCase();
      if (title.length < 3 || !nodeId) {
        return jsonResponse({ success: false, error: 'missing_required_fields' }, 400);
      }
      if (organizerRole !== 'PE' && organizerRole !== 'PP') {
        return jsonResponse({ success: false, error: 'profile_pe_or_pp_required' }, 403);
      }
      const rawLat = body.macro?.lat ?? body.lat;
      const rawLng = body.macro?.lng ?? body.lng;
      const hasAnyCoord = !(rawLat === null || rawLat === undefined || rawLat === '') ||
        !(rawLng === null || rawLng === undefined || rawLng === '');
      let lat = null;
      let lng = null;
      if (hasAnyCoord) {
        const validCoords = parseValidCoordPair(rawLat, rawLng);
        if (!validCoords) {
          return jsonResponse({ success: false, error: 'invalid_macro_coords' }, 400);
        }
        lat = roundEventMacroCoord(validCoords.lat);
        lng = roundEventMacroCoord(validCoords.lng);
      }
      const rawKind = String(body.kind || 'Evento').trim();
      const kind = VALID_EVENT_KINDS.has(rawKind) ? rawKind : 'Evento';
      const ciudad = String(body.macro?.ciudad ?? body.ciudad ?? '').trim().slice(0, 64);
      const pais = String(body.macro?.pais ?? body.pais ?? '').trim().slice(0, 64);
      const tags = Array.from(new Set(
        (Array.isArray(body.tags) ? body.tags : String(body.keywords || '').split(/[,;\s]+/))
          .map((t) => normLoc(t))
          .filter((t) => t.length >= 2 && t.length <= 32)
      )).slice(0, 12);
      const id = String(body.id || `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`)
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 64);

      const existing = await env.UFI_INDEX.get(`event:${id}`, { type: 'json' });
      if (existing && existing.nodeId && existing.nodeId !== nodeId) {
        return jsonResponse({ success: false, error: 'forbidden_event_owner' }, 403);
      }

      const rawCover = String(body.coverImageUrl || body.imageUrl || '').trim();
      let coverImageUrl = '';
      if (rawCover) {
        if (/^data:image\//i.test(rawCover)) {
          const dm = /^data:image\/(?:jpeg|jpg|webp|png);base64,([A-Za-z0-9+/=]+)$/i.exec(rawCover);
          if (!dm) {
            return jsonResponse({ success: false, error: 'invalid_cover_image' }, 400);
          }
          const b64 = dm[1];
          const pad = b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0);
          const bytes = Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
          if (bytes <= 0 || bytes > 45 * 1024) {
            return jsonResponse({ success: false, error: 'invalid_cover_image' }, 400);
          }
          coverImageUrl = rawCover;
        } else {
          try {
            const cu = new URL(rawCover);
            if (cu.protocol !== 'https:' || rawCover.length > 600) {
              return jsonResponse({ success: false, error: 'invalid_cover_image' }, 400);
            }
            coverImageUrl = rawCover;
          } catch {
            return jsonResponse({ success: false, error: 'invalid_cover_image' }, 400);
          }
        }
      }

      const prizeType = String(body.prizeType || 'non_money').toLowerCase() === 'money' ? 'money' : 'non_money';
      const rawPrizeAmt = Number(body.prizeAmountUsd || 0);
      const prizeAmountUsd = prizeType === 'money' && Number.isFinite(rawPrizeAmt) && rawPrizeAmt > 0
        ? Math.round(rawPrizeAmt * 100) / 100
        : 0;
      const escrowId = body.escrowId ? String(body.escrowId).trim().slice(0, 64) : null;
      const rawEscStatus = String(body.escrowStatus || '').trim().toLowerCase();
      const escrowStatus = (rawEscStatus === 'held' || rawEscStatus === 'released' || rawEscStatus === 'refunded')
        ? rawEscStatus
        : null;
      const status = String(body.status || 'active').toLowerCase() === 'closed' ? 'closed' : 'active';
      const rawWinnerNode = String(body.winnerNodeId || '').trim();
      const winnerNodeId = /^NODE-[a-f0-9]{14}$/.test(rawWinnerNode) ? rawWinnerNode : null;
      const winnerIdu = body.winnerIdu ? String(body.winnerIdu).trim().slice(0, 80) : null;
      const closedAt = status === 'closed'
        ? String(body.closedAt || new Date().toISOString()).slice(0, 40)
        : null;
      const access = String(body.access || 'Abierta') === 'Cerrada' ? 'Cerrada' : 'Abierta';
      const rules = String(body.rules || body.description || '').trim().slice(0, 600);
      const coverSourceIdu = body.coverSourceIdu ? String(body.coverSourceIdu).trim().slice(0, 80) : null;

      const createdAt = existing?.createdAt || body.createdAt || new Date().toISOString();
      const record = {
        id,
        kind,
        title,
        description: String(body.description || rules || 'Convocatoria instalada en el Atlas Fotográfico JoubiPick.').trim().slice(0, 400),
        rules,
        access,
        reward: String(body.reward || (prizeType === 'money' && prizeAmountUsd > 0 ? `$${prizeAmountUsd.toFixed(2)} USD (Escrow PP)` : 'Participación abierta en Atlas')).trim().slice(0, 120),
        prizeType,
        prizeAmountUsd,
        escrowId,
        escrowStatus,
        coverImageUrl,
        coverSourceIdu,
        organizerRole,
        organizer: String(body.organizer || `Comunidad ${organizerRole}`).trim().slice(0, 80),
        nodeId,
        tags,
        keywords: tags.join(', '),
        status,
        winnerNodeId,
        winnerIdu,
        closedAt,
        paused: false,
        createdAt,
        macro: { ciudad, pais, lat, lng },
        geoExact: null
      };
      await env.UFI_INDEX.put(`event:${id}`, JSON.stringify(record), {
        expirationTtl: 60 * 60 * 24 * 180,
        metadata: { id, kind, organizerRole, nodeId, ciudad, lat, lng, createdAt, status }
      });

      const atlasSnap = await loadAtlasSnapshot(env);
      const nextEvents = [
        record,
        ...atlasSnap.events.filter((ev) => ev && ev.id !== id && !ev.paused)
      ]
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
        .slice(0, 200);
      const prevBillboards = Array.isArray(atlasSnap.billboards) ? atlasSnap.billboards : [];
      await env.UFI_INDEX.put(SNAPSHOT_ATLAS_KEY, JSON.stringify({
        version: `a-${Date.now().toString(36)}-${nextEvents.length}-${atlasSnap.collections.length}-${prevBillboards.length}`,
        updatedAt: new Date().toISOString(),
        events: nextEvents,
        collections: atlasSnap.collections,
        billboards: prevBillboards
      }));

      return jsonResponse({ success: true, nodeVersion: 'ufi-index-v7', event: record }, existing ? 200 : 201);
    }

    if (request.method === 'POST' && url.pathname === '/api/ufi/fichas/batch') {
      const body = await request.json().catch(() => null);
      const incoming = Array.isArray(body?.fichas) ? body.fichas : null;
      if (!incoming || incoming.length === 0) {
        return jsonResponse({ success: false, error: 'empty_batch' }, 400);
      }
      if (incoming.length > MAX_BATCH_FICHAS) {
        return jsonResponse({ success: false, error: 'batch_exceeds_limit' }, 400);
      }

      const fichasSnap = await loadFichasSnapshot(env);
      const byIdu = new Map();
      for (const it of fichasSnap.items) {
        if (it?.idu) byIdu.set(it.idu, it);
      }

      const accepted = [];
      const rejected = [];
      let newGlobalCount = 0;
      let dirtyCount = 0;

      for (const ficha of incoming) {
        const check = await verifySignedFicha(ficha);
        if (!check.ok) {
          rejected.push({ idu: ficha?.idu || null, error: check.reason, status: check.status || 400 });
          continue;
        }
        let existing = byIdu.get(ficha.idu) || null;
        if (!existing) {
          existing = await env.UFI_INDEX.get(`ficha:${ficha.idu}`, { type: 'json' });
        }
        if (existing && existing.nodeId !== ficha.nodeId) {
          rejected.push({ idu: ficha.idu, error: 'external_copy_conflict', status: 409 });
          continue;
        }
        const unchanged = Boolean(
          existing &&
          existing.fichaHash &&
          ficha.fichaHash &&
          existing.fichaHash === ficha.fichaHash
        );
        if (!unchanged) {
          if (!existing) newGlobalCount++;
          byIdu.set(ficha.idu, ficha);
          dirtyCount++;
        }
        accepted.push(ficha.idu);
      }

      let version = fichasSnap.version;
      if (dirtyCount > 0) {
        const nextItems = trimFichasForSnapshot(Array.from(byIdu.values()));
        const nextTotal = Math.max(Number(fichasSnap.totalGlobalAd || 0) + newGlobalCount, nextItems.length);
        version = `f-${Date.now().toString(36)}-${nextItems.length}-${dirtyCount}`;
        await env.UFI_INDEX.put(SNAPSHOT_FICHAS_KEY, JSON.stringify({
          version,
          updatedAt: new Date().toISOString(),
          totalGlobalAd: nextTotal,
          items: nextItems
        }));
      }

      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        accepted,
        rejected,
        version
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/ufi/fichas') {
      const ficha = await request.json().catch(() => null);
      const check = await verifySignedFicha(ficha);
      if (!check.ok) {
        return jsonResponse({ success: false, error: check.reason }, check.status || 400);
      }

      const existing = await env.UFI_INDEX.get(`ficha:${ficha.idu}`, { type: 'json' });
      if (existing && existing.nodeId !== ficha.nodeId) {
        return jsonResponse({ success: false, error: 'external_copy_conflict' }, 409);
      }

      const unchanged = Boolean(
        existing &&
        existing.fichaHash &&
        ficha.fichaHash &&
        existing.fichaHash === ficha.fichaHash
      );
      if (unchanged) {
        return jsonResponse({
          success: true,
          nodeVersion: 'ufi-index-v7',
          idu: ficha.idu,
          unchanged: true
        }, 200);
      }

      await env.UFI_INDEX.put(`ficha:${ficha.idu}`, JSON.stringify(ficha), {
        metadata: buildFichaMetadata(ficha, check, request)
      });

      const fichasSnap = await loadFichasSnapshot(env);
      const byIdu = new Map();
      for (const it of fichasSnap.items) {
        if (it?.idu) byIdu.set(it.idu, it);
      }
      const wasInSnap = byIdu.has(ficha.idu);
      byIdu.set(ficha.idu, ficha);
      const nextItems = trimFichasForSnapshot(Array.from(byIdu.values()));
      const nextTotal = Math.max(
        Number(fichasSnap.totalGlobalAd || 0) + (!existing && !wasInSnap ? 1 : 0),
        nextItems.length
      );
      await env.UFI_INDEX.put(SNAPSHOT_FICHAS_KEY, JSON.stringify({
        version: `f-${Date.now().toString(36)}-${nextItems.length}`,
        updatedAt: new Date().toISOString(),
        totalGlobalAd: nextTotal,
        items: nextItems
      }));

      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        idu: ficha.idu
      }, 201);
    }

    if (request.method === 'POST' && url.pathname === '/api/ufi/fichas/withdraw') {
      const body = await request.json().catch(() => null);
      const auth = await verifySignedPayAction(body);
      if (!auth.ok) {
        return jsonResponse({ success: false, error: auth.error }, auth.status);
      }
      if (auth.payload.action !== 'withdraw_fichas') {
        return jsonResponse({ success: false, error: 'invalid_withdraw_action' }, 400);
      }
      const rawIdus = Array.isArray(auth.payload.idus)
        ? auth.payload.idus
        : (auth.payload.idu ? [auth.payload.idu] : []);
      const idus = Array.from(new Set(
        rawIdus.map((x) => String(x || '').trim()).filter((x) => x.length >= 3 && x.length <= 120)
      )).slice(0, 50);
      if (idus.length === 0) {
        return jsonResponse({ success: false, error: 'invalid_withdraw_idus' }, 400);
      }

      const fichasSnap = await loadFichasSnapshot(env);
      const snapByIdu = new Map();
      for (const it of fichasSnap.items) {
        if (it?.idu) snapByIdu.set(it.idu, it);
      }

      const removed = [];
      const notFound = [];
      const forbidden = [];

      for (const idu of idus) {
        const existing = await env.UFI_INDEX.get(`ficha:${idu}`, { type: 'json' });
        const ownerNodeId = existing?.nodeId || snapByIdu.get(idu)?.nodeId || '';
        if (!ownerNodeId) {
          notFound.push(idu);
          continue;
        }
        if (ownerNodeId !== auth.nodeId) {
          forbidden.push(idu);
          continue;
        }
        if (existing) {
          await env.UFI_INDEX.delete(`ficha:${idu}`);
        }
        snapByIdu.delete(idu);
        removed.push(idu);
      }

      let totalGlobalAd = Math.max(0, snapByIdu.size);
      if (removed.length > 0) {
        const nextItems = trimFichasForSnapshot(Array.from(snapByIdu.values()));
        totalGlobalAd = nextItems.length;
        await env.UFI_INDEX.put(SNAPSHOT_FICHAS_KEY, JSON.stringify({
          version: `f-${Date.now().toString(36)}-${nextItems.length}`,
          updatedAt: new Date().toISOString(),
          totalGlobalAd,
          items: nextItems
        }));
      }

      return jsonResponse({
        success: true,
        nodeVersion: 'ufi-index-v7',
        removed,
        notFound,
        forbidden,
        totalGlobalAd
      });
    }

    // Nivel 2: Control centralizado de solicitudes de exportación/importación de data AD
    if (request.method === 'POST' && url.pathname === '/api/ufi/data-requests') {
      const body = await request.json().catch(() => null);
      const action = body?.action === 'import' ? 'import' : 'export';
      const profile = String(body?.profile || 'PE').toUpperCase();
      const actorId = String(body?.actorId || 'anon').slice(0, 64);
      const ufCount = Math.max(0, Number(body?.ufCount) || 0);
      if (profile === 'PI') {
        return jsonResponse({ success: false, decision: 'suspended', reason: 'Solo perfiles PE/PP' }, 403);
      }

      const now = Date.now();
      const DAY_MS = 24 * 60 * 60 * 1000;
      const HOUR_MS = 60 * 60 * 1000;
      const policy = (await env.UFI_INDEX.get('__data_policy__', { type: 'json' })) || {
        exportPolicy: 'authorized',
        importPolicy: 'authorized',
        autoBlockEnabled: true,
        userMax24hBeforeDefer: 2,
        userMax24hBeforeSuspend: 3,
        globalMaxPerHour: 20,
        maxUfPerHour: 500
      };
      const log = (await env.UFI_INDEX.get('__data_master_log__', { type: 'json' })) || [];
      const user24h = log.filter((e) => e.actorId === actorId && now - Number(e.ts || 0) <= DAY_MS);
      const global1h = log.filter((e) => now - Number(e.ts || 0) <= HOUR_MS).length;

      let decision = action === 'export' ? policy.exportPolicy : policy.importPolicy;
      let autoBlocked = false;
      let reason = `Política vigente del servidor (${decision})`;
      if (policy.autoBlockEnabled && decision !== 'suspended') {
        if (global1h >= (policy.globalMaxPerHour || 20) || user24h.length >= (policy.userMax24hBeforeSuspend || 3)) {
          decision = 'suspended';
          autoBlocked = true;
          reason = 'Bloqueo automático por alta frecuencia en el nodo UFI.';
        } else if (user24h.length >= (policy.userMax24hBeforeDefer || 2) && decision === 'authorized') {
          decision = 'deferred_24h';
          autoBlocked = true;
          reason = 'Escalado automático a Diferido (24 h) por frecuencia.';
        }
      }

      const requestId = `REQ-${now.toString(36).toUpperCase()}`;
      const unlockAt = decision === 'deferred_24h' ? now + DAY_MS : null;
      log.unshift({ id: requestId, action, profile, actorId, ufCount, decision, autoBlocked, reason, unlockAt, ts: now });
      await env.UFI_INDEX.put('__data_master_log__', JSON.stringify(log.slice(0, 1000)));
      return jsonResponse({ success: true, requestId, decision, unlockAt, autoBlocked, reason });
    }

    if (url.pathname === '/api/ufi/data-requests/master' || url.pathname === '/api/ufi/data-requests/policy') {
      const adminKey = request.headers.get('X-JoubiPick-Admin-Key') || '';
      if (!env.ADMIN_TOKEN || adminKey !== env.ADMIN_TOKEN) {
        return jsonResponse({ success: false, error: 'admin_auth_required' }, 401);
      }
      if (request.method === 'GET' && url.pathname === '/api/ufi/data-requests/master') {
        const log = (await env.UFI_INDEX.get('__data_master_log__', { type: 'json' })) || [];
        const policy = (await env.UFI_INDEX.get('__data_policy__', { type: 'json' })) || {};
        return jsonResponse({ success: true, totalRequests: log.length, policy, recentEntries: log.slice(0, 50) });
      }
      if (request.method === 'POST' && url.pathname === '/api/ufi/data-requests/policy') {
        const nextPolicy = await request.json().catch(() => null);
        if (!nextPolicy || typeof nextPolicy !== 'object') {
          return jsonResponse({ success: false, error: 'invalid_policy' }, 400);
        }
        await env.UFI_INDEX.put('__data_policy__', JSON.stringify({ ...nextPolicy, updatedAt: new Date().toISOString() }));
        return jsonResponse({ success: true });
      }
    }

    // --- Fase 4: Endpoints aislados /api/pay/* (cero lectura/escritura en snapshots UFI) ---
    if (request.method === 'GET' && url.pathname === '/api/pay/config') {
      const treasuryAddress = payGetTreasury(env);
      return jsonResponse({
        success: true,
        paymentsVersion: PAY_VERSION,
        provider: 'semi_manual_onchain_v1',
        treasuryConfigured: Boolean(treasuryAddress),
        treasuryAddress: treasuryAddress || null,
        minTopUpUsd: payGetMinTopUp(env),
        minWithdrawUsd: payGetMinWithdraw(env),
        prizeEscrowMoneyOnly: true,
        networks: Object.values(PAY_NETWORKS).map((n) => ({
          id: n.id,
          label: n.label,
          chainId: n.chainId,
          explorerTxBase: n.explorerTxBase,
          explorerAddrBase: n.explorerAddrBase,
          tokens: Object.values(PAY_TOKENS[n.id]).map((t) => ({
            symbol: t.symbol,
            contract: t.contract,
            decimals: t.decimals
          }))
        }))
      });
    }

    if (request.method === 'GET' && url.pathname === '/api/pay/balance') {
      const nodeId = String(url.searchParams.get('nodeId') || '').trim();
      if (!/^NODE-[a-f0-9]{14}$/.test(nodeId)) {
        return jsonResponse({ success: false, error: 'invalid_node_id' }, 400);
      }
      const acct = await payLoadAccount(env, nodeId);
      const escrowList = (await Promise.all(
        (Array.isArray(acct.escrowIds) ? acct.escrowIds.slice(0, 15) : [])
          .map((id) => env.UFI_INDEX.get(`pay:escrow:${id}`, { type: 'json' }))
      )).filter(Boolean);
      const withdrawList = (await Promise.all(
        (Array.isArray(acct.withdrawIds) ? acct.withdrawIds.slice(0, 15) : [])
          .map((id) => env.UFI_INDEX.get(`pay:wd:${id}`, { type: 'json' }))
      )).filter(Boolean);
      const depositList = (await Promise.all(
        (Array.isArray(acct.txKeys) ? acct.txKeys.slice(0, 15) : [])
          .map((k) => env.UFI_INDEX.get(`pay:tx:${k}`, { type: 'json' }))
      )).filter(Boolean);
      return jsonResponse({
        success: true,
        paymentsVersion: PAY_VERSION,
        account: {
          nodeId: acct.nodeId,
          ppBalanceUsd: acct.ppBalanceUsd,
          heldEscrowUsd: acct.heldEscrowUsd,
          withdrawableUsd: acct.withdrawableUsd,
          totalDepositedUsd: acct.totalDepositedUsd,
          totalEarnedUsd: acct.totalEarnedUsd,
          totalWithdrawnUsd: acct.totalWithdrawnUsd,
          updatedAt: acct.updatedAt
        },
        escrows: escrowList,
        withdrawals: withdrawList,
        deposits: depositList,
        history: Array.isArray(acct.history) ? acct.history.slice(0, 25) : []
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/pay/deposit/verify') {
      const body = await request.json().catch(() => null);
      const auth = await verifySignedPayAction(body);
      if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status);

      const chain = payNormChain(auth.payload.chain);
      const token = payNormToken(auth.payload.token);
      const txHash = payNormTxHash(auth.payload.txHash);
      const declaredAmountUsd = payRound(auth.payload.amountUsd);
      const purpose = String(auth.payload.purpose || 'pp_topup').slice(0, 40);
      const minTopUp = payGetMinTopUp(env);

      if (!chain || !token || !txHash) {
        return jsonResponse({ success: false, error: 'invalid_deposit_params' }, 400);
      }
      if (purpose === 'pp_topup' && declaredAmountUsd > 0 && declaredAmountUsd < minTopUp) {
        return jsonResponse({ success: false, error: 'below_min_topup', minTopUpUsd: minTopUp }, 400);
      }

      const txSubKey = `${chain}:${txHash}`;
      const txKey = `pay:tx:${txSubKey}`;
      const existingTx = await env.UFI_INDEX.get(txKey, { type: 'json' });
      if (existingTx) {
        if (existingTx.status === 'verified') {
          return jsonResponse({ success: false, error: 'tx_already_used', deposit: existingTx }, 409);
        }
        return jsonResponse({ success: true, status: existingTx.status, deposit: existingTx, alreadyRecorded: true });
      }

      const treasuryAddress = payGetTreasury(env);
      const onchain = await verifyErc20DepositOnChain(env, { chain, token, txHash, treasuryAddress });
      const nowIso = new Date().toISOString();

      if (onchain.ok) {
        const creditedUsd = payRound(onchain.amountUsd);
        if (purpose === 'pp_topup' && creditedUsd < minTopUp) {
          return jsonResponse({
            success: false,
            error: 'onchain_amount_below_min_topup',
            amountUsd: creditedUsd,
            minTopUpUsd: minTopUp
          }, 400);
        }
        const depositRec = {
          id: txSubKey,
          nodeId: auth.nodeId,
          chain,
          token,
          txHash,
          purpose,
          declaredAmountUsd,
          amountUsd: creditedUsd,
          from: onchain.from,
          to: onchain.to,
          contract: onchain.contract,
          blockNumber: onchain.blockNumber,
          status: 'verified',
          verificationMode: 'onchain_rpc',
          createdAt: nowIso,
          verifiedAt: nowIso
        };
        await env.UFI_INDEX.put(txKey, JSON.stringify(depositRec));

        const acct = await payLoadAccount(env, auth.nodeId);
        acct.ppBalanceUsd = payRound(acct.ppBalanceUsd + creditedUsd);
        acct.totalDepositedUsd = payRound(acct.totalDepositedUsd + creditedUsd);
        acct.txKeys = [txSubKey, ...(acct.txKeys || []).filter((k) => k !== txSubKey)].slice(0, 30);
        payAppendHistory(acct, {
          type: 'deposit_verified',
          amountUsd: creditedUsd,
          chain,
          token,
          txHash,
          status: 'verified',
          at: nowIso
        });
        await paySaveAccount(env, acct);
        return jsonResponse({
          success: true,
          status: 'verified',
          verificationMode: 'onchain_rpc',
          deposit: depositRec,
          account: acct
        });
      }

      if (onchain.reason === 'tx_failed_onchain' || onchain.reason === 'no_matching_transfer_to_treasury') {
        return jsonResponse({ success: false, error: onchain.reason }, 400);
      }

      // Fallback semi-manual: RPC no disponible, tesorería aún no configurada o tx todavía en confirmación
      const pendingRec = {
        id: txSubKey,
        nodeId: auth.nodeId,
        chain,
        token,
        txHash,
        purpose,
        declaredAmountUsd: declaredAmountUsd > 0 ? declaredAmountUsd : 0,
        amountUsd: declaredAmountUsd > 0 ? declaredAmountUsd : 0,
        status: 'pending_manual',
        verificationMode: 'manual_review',
        reason: onchain.reason || 'pending_review',
        createdAt: nowIso
      };
      await env.UFI_INDEX.put(txKey, JSON.stringify(pendingRec));
      await payUpsertQueue(env, {
        id: `dep:${txSubKey}`,
        kind: 'deposit',
        txSubKey,
        nodeId: auth.nodeId,
        chain,
        token,
        txHash,
        amountUsd: pendingRec.declaredAmountUsd,
        reason: pendingRec.reason,
        createdAt: nowIso
      });
      const acct = await payLoadAccount(env, auth.nodeId);
      acct.txKeys = [txSubKey, ...(acct.txKeys || []).filter((k) => k !== txSubKey)].slice(0, 30);
      payAppendHistory(acct, {
        type: 'deposit_pending_manual',
        amountUsd: pendingRec.declaredAmountUsd,
        chain,
        token,
        txHash,
        status: 'pending_manual',
        at: nowIso
      });
      await paySaveAccount(env, acct);
      return jsonResponse({
        success: true,
        status: 'pending_manual',
        verificationMode: 'manual_review',
        reason: pendingRec.reason,
        deposit: pendingRec,
        account: acct
      }, 202);
    }

    if (request.method === 'POST' && url.pathname === '/api/pay/escrow/lock') {
      const body = await request.json().catch(() => null);
      const auth = await verifySignedPayAction(body);
      if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status);

      const prizeType = String(auth.payload.prizeType || 'non_money').toLowerCase();
      const amountUsd = payRound(auth.payload.amountUsd);
      const moneyOnly = auth.payload.prizeEscrowMoneyOnly !== false;
      const referenceKind = String(auth.payload.referenceKind || 'contest').slice(0, 32);
      const referenceId = String(auth.payload.referenceId || '').trim().slice(0, 80);
      const title = String(auth.payload.title || referenceId || 'Convocatoria').trim().slice(0, 120);

      if (referenceKind === 'contest' && moneyOnly && (prizeType !== 'money' || amountUsd <= 0)) {
        return jsonResponse({
          success: true,
          escrowRequired: false,
          reason: 'non_money_prize_no_escrow',
          escrow: null
        });
      }
      if (amountUsd <= 0 || !referenceId) {
        return jsonResponse({ success: false, error: 'invalid_escrow_params' }, 400);
      }

      const acct = await payLoadAccount(env, auth.nodeId);
      if (acct.ppBalanceUsd + 0.0001 < amountUsd) {
        return jsonResponse({
          success: false,
          error: 'insufficient_pp_balance',
          availableUsd: acct.ppBalanceUsd,
          requiredUsd: amountUsd
        }, 402);
      }

      const escrowId = `esc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();
      const escrow = {
        id: escrowId,
        ownerNodeId: auth.nodeId,
        referenceId,
        referenceKind,
        title,
        prizeType: prizeType === 'money' ? 'money' : 'non_money',
        amountUsd,
        status: 'held',
        recipientNodeId: null,
        protocolFeeUsd: 0,
        createdAt: nowIso,
        resolvedAt: null
      };
      await env.UFI_INDEX.put(`pay:escrow:${escrowId}`, JSON.stringify(escrow));

      acct.ppBalanceUsd = payRound(acct.ppBalanceUsd - amountUsd);
      acct.heldEscrowUsd = payRound(acct.heldEscrowUsd + amountUsd);
      acct.escrowIds = [escrowId, ...(acct.escrowIds || []).filter((id) => id !== escrowId)].slice(0, 30);
      payAppendHistory(acct, {
        type: 'escrow_lock',
        escrowId,
        referenceId,
        title,
        amountUsd,
        status: 'held',
        at: nowIso
      });
      await paySaveAccount(env, acct);
      return jsonResponse({ success: true, escrowRequired: true, escrow, account: acct }, 201);
    }

    if (request.method === 'POST' && url.pathname === '/api/pay/escrow/release') {
      const body = await request.json().catch(() => null);
      const auth = await verifySignedPayAction(body);
      if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status);

      const escrowId = String(auth.payload.escrowId || '').trim();
      const recipientNodeId = String(auth.payload.recipientNodeId || '').trim();
      const protocolFeeUsd = payRound(Math.max(0, Number(auth.payload.protocolFeeUsd) || 0));
      if (!escrowId || !/^NODE-[a-f0-9]{14}$/.test(recipientNodeId)) {
        return jsonResponse({ success: false, error: 'invalid_release_params' }, 400);
      }
      const escrow = await env.UFI_INDEX.get(`pay:escrow:${escrowId}`, { type: 'json' });
      if (!escrow) return jsonResponse({ success: false, error: 'escrow_not_found' }, 404);
      if (escrow.ownerNodeId !== auth.nodeId) return jsonResponse({ success: false, error: 'forbidden_not_escrow_owner' }, 403);
      if (escrow.status !== 'held') return jsonResponse({ success: false, error: 'escrow_already_resolved', escrow }, 409);

      const fee = Math.min(escrow.amountUsd, protocolFeeUsd);
      const netUsd = payRound(Math.max(0, escrow.amountUsd - fee));
      const nowIso = new Date().toISOString();
      escrow.status = 'released';
      escrow.recipientNodeId = recipientNodeId;
      escrow.protocolFeeUsd = fee;
      escrow.netReleasedUsd = netUsd;
      escrow.resolvedAt = nowIso;
      await env.UFI_INDEX.put(`pay:escrow:${escrowId}`, JSON.stringify(escrow));

      const ownerAcct = await payLoadAccount(env, auth.nodeId);
      ownerAcct.heldEscrowUsd = payRound(Math.max(0, ownerAcct.heldEscrowUsd - escrow.amountUsd));
      payAppendHistory(ownerAcct, {
        type: 'escrow_released_out',
        escrowId,
        recipientNodeId,
        amountUsd: escrow.amountUsd,
        status: 'released',
        at: nowIso
      });
      await paySaveAccount(env, ownerAcct);

      const recAcct = recipientNodeId === auth.nodeId ? ownerAcct : await payLoadAccount(env, recipientNodeId);
      recAcct.withdrawableUsd = payRound(recAcct.withdrawableUsd + netUsd);
      recAcct.totalEarnedUsd = payRound(recAcct.totalEarnedUsd + netUsd);
      payAppendHistory(recAcct, {
        type: 'escrow_received',
        escrowId,
        fromNodeId: auth.nodeId,
        amountUsd: netUsd,
        status: 'released',
        at: nowIso
      });
      await paySaveAccount(env, recAcct);

      return jsonResponse({ success: true, escrow, ownerAccount: ownerAcct, recipientNetUsd: netUsd });
    }

    if (request.method === 'POST' && url.pathname === '/api/pay/escrow/refund') {
      const body = await request.json().catch(() => null);
      const auth = await verifySignedPayAction(body);
      if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status);

      const escrowId = String(auth.payload.escrowId || '').trim();
      const escrow = await env.UFI_INDEX.get(`pay:escrow:${escrowId}`, { type: 'json' });
      if (!escrow) return jsonResponse({ success: false, error: 'escrow_not_found' }, 404);
      if (escrow.ownerNodeId !== auth.nodeId) return jsonResponse({ success: false, error: 'forbidden_not_escrow_owner' }, 403);
      if (escrow.status !== 'held') return jsonResponse({ success: false, error: 'escrow_already_resolved', escrow }, 409);

      const nowIso = new Date().toISOString();
      escrow.status = 'refunded';
      escrow.resolvedAt = nowIso;
      await env.UFI_INDEX.put(`pay:escrow:${escrowId}`, JSON.stringify(escrow));

      const acct = await payLoadAccount(env, auth.nodeId);
      acct.heldEscrowUsd = payRound(Math.max(0, acct.heldEscrowUsd - escrow.amountUsd));
      acct.ppBalanceUsd = payRound(acct.ppBalanceUsd + escrow.amountUsd);
      payAppendHistory(acct, {
        type: 'escrow_refunded',
        escrowId,
        amountUsd: escrow.amountUsd,
        status: 'refunded',
        at: nowIso
      });
      await paySaveAccount(env, acct);
      return jsonResponse({ success: true, escrow, account: acct });
    }

    if (request.method === 'POST' && url.pathname === '/api/pay/spend') {
      const body = await request.json().catch(() => null);
      const auth = await verifySignedPayAction(body);
      if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status);

      const amountUsd = payRound(auth.payload.amountUsd);
      const purpose = String(auth.payload.purpose || 'license_purchase').slice(0, 40);
      const referenceId = String(auth.payload.referenceId || '').trim().slice(0, 80);
      const title = String(auth.payload.title || referenceId || 'Compra JoubiPick').trim().slice(0, 120);
      const rawPayouts = Array.isArray(auth.payload.payouts) ? auth.payload.payouts : [];
      if (amountUsd <= 0 || !referenceId) {
        return jsonResponse({ success: false, error: 'invalid_spend_params' }, 400);
      }

      const buyerAcct = await payLoadAccount(env, auth.nodeId);
      if (buyerAcct.ppBalanceUsd + 0.0001 < amountUsd) {
        return jsonResponse({
          success: false,
          error: 'insufficient_pp_balance',
          availableUsd: buyerAcct.ppBalanceUsd,
          requiredUsd: amountUsd
        }, 402);
      }

      const validPayouts = rawPayouts
        .map((p) => ({
          nodeId: String(p?.nodeId || '').trim(),
          amountUsd: payRound(p?.amountUsd)
        }))
        .filter((p) => /^NODE-[a-f0-9]{14}$/.test(p.nodeId) && p.amountUsd > 0);
      const payoutsSum = validPayouts.reduce((s, p) => s + p.amountUsd, 0);
      if (payoutsSum > amountUsd + 0.01) {
        return jsonResponse({ success: false, error: 'payouts_exceed_gross' }, 400);
      }

      const receiptId = `rcpt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();
      buyerAcct.ppBalanceUsd = payRound(buyerAcct.ppBalanceUsd - amountUsd);
      payAppendHistory(buyerAcct, {
        type: purpose,
        receiptId,
        referenceId,
        title,
        amountUsd: -amountUsd,
        status: 'settled',
        at: nowIso
      });
      await paySaveAccount(env, buyerAcct);

      const credited = [];
      for (const p of validPayouts) {
        const recAcct = p.nodeId === auth.nodeId ? buyerAcct : await payLoadAccount(env, p.nodeId);
        recAcct.withdrawableUsd = payRound(recAcct.withdrawableUsd + p.amountUsd);
        recAcct.totalEarnedUsd = payRound(recAcct.totalEarnedUsd + p.amountUsd);
        payAppendHistory(recAcct, {
          type: 'sale_earning',
          receiptId,
          referenceId,
          title,
          fromNodeId: auth.nodeId,
          amountUsd: p.amountUsd,
          status: 'settled',
          at: nowIso
        });
        await paySaveAccount(env, recAcct);
        credited.push(p);
      }

      return jsonResponse({
        success: true,
        receipt: {
          receiptId,
          buyerNodeId: auth.nodeId,
          purpose,
          referenceId,
          title,
          chargedAmountUsd: amountUsd,
          credited,
          protocolResidualUsd: payRound(Math.max(0, amountUsd - payoutsSum)),
          settledAt: nowIso
        },
        account: buyerAcct
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/pay/withdraw/request') {
      const body = await request.json().catch(() => null);
      const auth = await verifySignedPayAction(body);
      if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status);

      const chain = payNormChain(auth.payload.chain);
      const token = payNormToken(auth.payload.token);
      const destinationAddress = String(auth.payload.destinationAddress || '').trim().toLowerCase();
      const amountUsd = payRound(auth.payload.amountUsd);
      const minWithdraw = payGetMinWithdraw(env);

      if (!chain || !token || !payIsValidEvmAddress(destinationAddress) || amountUsd <= 0) {
        return jsonResponse({ success: false, error: 'invalid_withdraw_params' }, 400);
      }
      if (amountUsd < minWithdraw) {
        return jsonResponse({ success: false, error: 'below_min_withdraw', minWithdrawUsd: minWithdraw }, 400);
      }

      const acct = await payLoadAccount(env, auth.nodeId);
      if (acct.withdrawableUsd + 0.0001 < amountUsd) {
        return jsonResponse({
          success: false,
          error: 'insufficient_withdrawable_balance',
          availableUsd: acct.withdrawableUsd,
          requiredUsd: amountUsd
        }, 402);
      }

      const wdId = `wd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const nowIso = new Date().toISOString();
      const wdRec = {
        id: wdId,
        nodeId: auth.nodeId,
        amountUsd,
        chain,
        token,
        destinationAddress,
        status: 'requested',
        payoutTxHash: null,
        createdAt: nowIso,
        settledAt: null
      };
      await env.UFI_INDEX.put(`pay:wd:${wdId}`, JSON.stringify(wdRec));
      await payUpsertQueue(env, {
        id: `wd:${wdId}`,
        kind: 'withdraw',
        withdrawId: wdId,
        nodeId: auth.nodeId,
        chain,
        token,
        destinationAddress,
        amountUsd,
        createdAt: nowIso
      });

      acct.withdrawableUsd = payRound(acct.withdrawableUsd - amountUsd);
      acct.withdrawIds = [wdId, ...(acct.withdrawIds || []).filter((id) => id !== wdId)].slice(0, 30);
      payAppendHistory(acct, {
        type: 'withdraw_requested',
        withdrawId: wdId,
        amountUsd,
        chain,
        token,
        destinationAddress,
        status: 'requested',
        at: nowIso
      });
      await paySaveAccount(env, acct);
      return jsonResponse({ success: true, withdrawal: wdRec, account: acct }, 201);
    }

    if (request.method === 'POST' && url.pathname === '/api/pay/admin/queue') {
      const body = await request.json().catch(() => null);
      const auth = await verifyOwnerPayAuth(body, env);
      if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status);
      const queue = await payLoadQueue(env);
      return jsonResponse({ success: true, queue });
    }

    if (request.method === 'POST' && url.pathname === '/api/pay/admin/settle') {
      const body = await request.json().catch(() => null);
      const auth = await verifyOwnerPayAuth(body, env);
      if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status);

      const action = String(auth.envelope.action || '').trim();
      const nowIso = new Date().toISOString();

      if (action === 'approve_deposit') {
        const txSubKey = String(auth.envelope.txSubKey || '').trim();
        const creditUsd = payRound(auth.envelope.amountUsd);
        const rec = await env.UFI_INDEX.get(`pay:tx:${txSubKey}`, { type: 'json' });
        if (!rec) return jsonResponse({ success: false, error: 'deposit_not_found' }, 404);
        if (rec.status === 'verified') return jsonResponse({ success: false, error: 'tx_already_used' }, 409);
        const finalAmt = creditUsd > 0 ? creditUsd : payRound(rec.declaredAmountUsd);
        if (finalAmt <= 0) return jsonResponse({ success: false, error: 'invalid_credit_amount' }, 400);
        rec.amountUsd = finalAmt;
        rec.status = 'verified';
        rec.verificationMode = 'owner_manual_approval';
        rec.verifiedAt = nowIso;
        await env.UFI_INDEX.put(`pay:tx:${txSubKey}`, JSON.stringify(rec));
        await payRemoveQueue(env, `dep:${txSubKey}`);

        const acct = await payLoadAccount(env, rec.nodeId);
        acct.ppBalanceUsd = payRound(acct.ppBalanceUsd + finalAmt);
        acct.totalDepositedUsd = payRound(acct.totalDepositedUsd + finalAmt);
        payAppendHistory(acct, {
          type: 'deposit_manual_approved',
          amountUsd: finalAmt,
          chain: rec.chain,
          token: rec.token,
          txHash: rec.txHash,
          status: 'verified',
          at: nowIso
        });
        await paySaveAccount(env, acct);
        return jsonResponse({ success: true, deposit: rec, account: acct });
      }

      if (action === 'reject_deposit') {
        const txSubKey = String(auth.envelope.txSubKey || '').trim();
        const rec = await env.UFI_INDEX.get(`pay:tx:${txSubKey}`, { type: 'json' });
        if (!rec) return jsonResponse({ success: false, error: 'deposit_not_found' }, 404);
        rec.status = 'rejected';
        rec.rejectedAt = nowIso;
        rec.note = String(auth.envelope.note || '').slice(0, 140);
        await env.UFI_INDEX.put(`pay:tx:${txSubKey}`, JSON.stringify(rec));
        await payRemoveQueue(env, `dep:${txSubKey}`);
        return jsonResponse({ success: true, deposit: rec });
      }

      if (action === 'mark_withdraw_paid') {
        const withdrawId = String(auth.envelope.withdrawId || '').trim();
        const payoutTxHash = payNormTxHash(auth.envelope.payoutTxHash);
        if (!withdrawId || !payoutTxHash) return jsonResponse({ success: false, error: 'invalid_payout_tx_hash' }, 400);
        const wd = await env.UFI_INDEX.get(`pay:wd:${withdrawId}`, { type: 'json' });
        if (!wd) return jsonResponse({ success: false, error: 'withdraw_not_found' }, 404);
        if (wd.status !== 'requested') return jsonResponse({ success: false, error: 'withdraw_already_settled' }, 409);
        wd.status = 'paid';
        wd.payoutTxHash = payoutTxHash;
        wd.settledAt = nowIso;
        await env.UFI_INDEX.put(`pay:wd:${withdrawId}`, JSON.stringify(wd));
        await payRemoveQueue(env, `wd:${withdrawId}`);

        const acct = await payLoadAccount(env, wd.nodeId);
        acct.totalWithdrawnUsd = payRound(acct.totalWithdrawnUsd + wd.amountUsd);
        payAppendHistory(acct, {
          type: 'withdraw_paid',
          withdrawId,
          amountUsd: wd.amountUsd,
          payoutTxHash,
          status: 'paid',
          at: nowIso
        });
        await paySaveAccount(env, acct);
        return jsonResponse({ success: true, withdrawal: wd, account: acct });
      }

      if (action === 'reject_withdraw') {
        const withdrawId = String(auth.envelope.withdrawId || '').trim();
        const wd = await env.UFI_INDEX.get(`pay:wd:${withdrawId}`, { type: 'json' });
        if (!wd) return jsonResponse({ success: false, error: 'withdraw_not_found' }, 404);
        if (wd.status !== 'requested') return jsonResponse({ success: false, error: 'withdraw_already_settled' }, 409);
        wd.status = 'rejected';
        wd.settledAt = nowIso;
        wd.note = String(auth.envelope.note || '').slice(0, 140);
        await env.UFI_INDEX.put(`pay:wd:${withdrawId}`, JSON.stringify(wd));
        await payRemoveQueue(env, `wd:${withdrawId}`);

        const acct = await payLoadAccount(env, wd.nodeId);
        acct.withdrawableUsd = payRound(acct.withdrawableUsd + wd.amountUsd);
        payAppendHistory(acct, {
          type: 'withdraw_rejected_refund',
          withdrawId,
          amountUsd: wd.amountUsd,
          status: 'rejected',
          at: nowIso
        });
        await paySaveAccount(env, acct);
        return jsonResponse({ success: true, withdrawal: wd, account: acct });
      }

      return jsonResponse({ success: false, error: 'unknown_admin_action' }, 400);
    }

    // --- Centro de Datos CIP (v57 + Fase 0 multinivel cip-v2-multitier) ---
    if (request.method === 'POST' && url.pathname === '/api/analytics/cip/corpus') {
      const body = await request.json().catch(() => null);
      const auth = await verifyCipAccessAuth(body, env);
      if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status);
      const result = await buildCipCorpusResponse(env, auth, body || {});
      return jsonResponse(result);
    }

    if (request.method === 'POST' && url.pathname === '/api/analytics/cip/licenses/revoked') {
      const body = await request.json().catch(() => null);
      const auth = await verifyCipAccessAuth(body, env);
      if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status);
      if (auth.role !== 'OWNER' && !auth.viaAdminToken) {
        return jsonResponse({ success: false, error: 'governance_owner_only' }, 403);
      }
      const revokedDoc = await loadRevokedSponsorsWorker(env);
      return jsonResponse({ success: true, ...revokedDoc });
    }

    if (request.method === 'POST' && url.pathname === '/api/analytics/cip/licenses/revoke') {
      const body = await request.json().catch(() => null);
      const auth = await verifyCipAccessAuth(body, env);
      if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status);
      if (auth.role !== 'OWNER' && !auth.viaAdminToken) {
        return jsonResponse({ success: false, error: 'governance_owner_only' }, 403);
      }
      const action = String(auth.envelope?.action || body?.action || 'revoke_sponsor_license').trim();
      const subscriptionId = String(auth.envelope?.subscriptionId || body?.subscriptionId || '').trim();
      if (!CIP_SUB_ID_RE.test(subscriptionId)) {
        return jsonResponse({ success: false, error: 'invalid_subscription_id' }, 400);
      }
      const revokedDoc = await loadRevokedSponsorsWorker(env);
      const nowIso = new Date().toISOString();
      let nextRevoked;
      if (action === 'restore_sponsor_license') {
        nextRevoked = revokedDoc.revoked.filter((r) => r.subscriptionId !== subscriptionId);
      } else if (action === 'revoke_sponsor_license') {
        const reason = String(auth.envelope?.reason || body?.reason || 'revoked_by_owner').trim().slice(0, 120);
        nextRevoked = [
          { subscriptionId, reason, revokedAt: nowIso },
          ...revokedDoc.revoked.filter((r) => r.subscriptionId !== subscriptionId)
        ].slice(0, CIP_MAX_REVOKED_ENTRIES);
      } else {
        return jsonResponse({ success: false, error: 'unknown_license_action' }, 400);
      }
      await env.UFI_INDEX.put(CIP_REVOKED_SUBS_KEY, JSON.stringify({
        version: 'cip-revoked-v1',
        updatedAt: nowIso,
        revoked: nextRevoked
      }));
      return jsonResponse({
        success: true,
        action,
        subscriptionId,
        revokedCount: nextRevoked.length,
        revoked: nextRevoked
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/analytics/cip/history') {
      const body = await request.json().catch(() => null);
      const auth = await verifyCipAccessAuth(body, env);
      if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status);

      const requestedPreview = String(body?.previewAs || auth.envelope?.previewAs || '').trim().toUpperCase();
      const isSponsorView = auth.isSponsor || CIP_VALID_SPONSOR_PLANS.has(requestedPreview);

      const [existingDaily, liveRes] = await Promise.all([
        env.UFI_INDEX.get(ANALYTICS_DAILY_KEY, { type: 'json' }),
        computeDailyCipSnapshot(env, { persist: false })
      ]);
      const rawSnapshots = Array.isArray(existingDaily?.snapshots) ? existingDaily.snapshots : [];
      const snapshots = isSponsorView
        ? rawSnapshots.map(sanitizeSnapshotForSponsor).filter(Boolean)
        : rawSnapshots;
      const latest = snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;
      const liveEstimate = isSponsorView
        ? sanitizeSnapshotForSponsor(liveRes.snapshot)
        : liveRes.snapshot;
      return jsonResponse({
        success: true,
        corpusMode: isSponsorView ? 'sponsor_kanon' : 'master',
        snapshots,
        latest,
        liveEstimate,
        dictionaryVersion: ANALYTICS_DICT_VERSION,
        opondRuleVersion: ANALYTICS_OPOND_VERSION,
        geoExact: null
      });
    }

    if (request.method === 'POST' && url.pathname === '/api/analytics/cip/snapshot') {
      const body = await request.json().catch(() => null);
      const auth = await verifyCipAccessAuth(body, env);
      if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status);
      if (auth.role !== 'OWNER' && auth.role !== 'ADMIN') {
        return jsonResponse({ success: false, error: 'owner_or_admin_required' }, 403);
      }

      const requestedDate = typeof auth.envelope?.date === 'string' ? auth.envelope.date.trim() : null;
      const result = await computeDailyCipSnapshot(env, {
        dateKeyUtc: requestedDate,
        refreshToday: true,
        persist: true
      });
      return jsonResponse({
        success: true,
        snapshot: result.snapshot,
        totalSnapshots: result.totalSnapshots,
        alreadySealed: result.alreadySealed
      });
    }

    return jsonResponse({ success: false, error: 'not_found' }, 404);
  },

  async scheduled(event, env, ctx) {
    const work = computeDailyCipSnapshot(env, { refreshToday: false, persist: true });
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(work);
    } else {
      await work;
    }
  }
};
