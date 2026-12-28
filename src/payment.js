/**
 * PPTBench Pro Payment & License Management (modeled directly on AppBench / ScreenBench).
 * Launch Pricing: ¥99 CNY / $14.9 USD (Original ¥199 / $29 · 50% OFF Launch Offer).
 *
 * Real Production Integrations:
 *  - WeChat Pay APIv3 Native QR + live order query + /api/webhooks/wechat (via src/wechat-pay.js)
 *  - Waffo Pancake (Alipay CNY ¥99 + Global Card / Apple Pay / Google Pay USD $14.9) when @waffo/pancake-ts + WAFFO_* configured
 *  - PayPal Orders v2 REST API ($14.9) when PAYPAL_CLIENT_ID + PAYPAL_CLIENT_SECRET configured
 *  - Hosted Checkout fallback URLs (CHECKOUT_URL_CN / CHECKOUT_URL_GLOBAL)
 *  - Seamless local sandbox simulation when running locally without live credentials
 *  - License Key Redemption (PPTBENCH-PRO-XXXX-XXXX-XXXX) synced with logged-in user profile
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import {
  wechatEnv,
  readWechatConfig,
  ensurePlatformPublicKey,
  verifyWechatSignature,
  decryptWechatResource,
  createWechatNativeOrder,
  queryWechatOrder,
} from './wechat-pay.js';
import {
  waffoEnv,
  createWaffoCheckout,
  verifyWaffoWebhookEvent,
  WebhookEventType,
} from './waffo.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', '.slidebench');
const LICENSE_FILE = path.join(DATA_DIR, 'license.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

export const PRICING = {
  launchCny: 99,
  launchCnyFen: 9900,
  originalCny: 199,
  launchUsd: 14.9,
  launchUsdCents: 1490,
  originalUsd: 29,
  deadlineZh: '首发限时 5 折 · 截止 2027.1.1',
  deadlineEn: 'LAUNCH 50% OFF · Until Jan 1, 2027',
};

// Free showcase styles open to everyone; remaining 21 flagship styles require Pro
export const FREE_TEMPLATE_IDS = new Set([
  'folio-prism',
  'folio-echo',
  'vector-typo',
]);

export function getTemplateTier(id) {
  return FREE_TEMPLATE_IDS.has(id) ? 'free' : 'pro';
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf-8');
}

const WAFFO_EVENTS_FILE = path.join(DATA_DIR, 'waffo-events.json');

function paypalEnv(env = process.env) {
  const clientId = String(env.PAYPAL_CLIENT_ID || '').trim();
  const clientSecret = String(env.PAYPAL_CLIENT_SECRET || '').trim();
  const mode = String(env.PAYPAL_MODE || (env.NODE_ENV === 'production' ? 'live' : 'sandbox')).toLowerCase() === 'live' ? 'live' : 'sandbox';
  const apiBase = mode === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
  return { clientId, clientSecret, mode, apiBase, ok: Boolean(clientId && clientSecret) };
}

export function getLicenseState() {
  const proDir = process.env.PPTBENCH_PRO_DIR
    ? path.resolve(process.env.PPTBENCH_PRO_DIR)
    : path.join(os.homedir(), '.pptbench', 'pro');
  const proLic = readJson(path.join(proDir, 'license.json'), null);
  if (proLic && proLic.licenseKey) {
    return {
      unlocked: true,
      tier: 'pro',
      key: proLic.licenseKey,
      maskedKey: maskKey(proLic.licenseKey),
      provider: proLic.provider || 'cli-activate',
      email: proLic.email || '',
      activatedAt: proLic.activatedAt || null,
    };
  }
  const lic = readJson(LICENSE_FILE, null);
  if (lic && lic.active && lic.key) {
    return {
      unlocked: true,
      tier: 'pro',
      key: lic.key,
      maskedKey: maskKey(lic.key),
      provider: lic.provider || 'license',
      email: lic.email || '',
      activatedAt: lic.activatedAt,
    };
  }
  return {
    unlocked: false,
    tier: 'free',
    key: '',
    maskedKey: '',
    provider: '',
    email: '',
    activatedAt: null,
  };
}

export function maskKey(k) {
  const s = String(k || '').trim();
  if (!s) return '';
  return s.length > 14 ? `${s.slice(0, 13)}••••${s.slice(-4)}` : 'PPTBENCH-PRO-••••';
}

export function generateLicenseKey() {
  const seg = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `PPTBENCH-PRO-${seg()}-${seg()}-${seg()}`;
}

function syncUserProTier(email, tier, licenseKey = '') {
  if (!email) return;
  const users = readJson(USERS_FILE, {});
  const k = String(email).trim().toLowerCase();
  if (users[k]) {
    users[k].tier = tier;
    if (licenseKey) users[k].licenseKey = licenseKey;
    writeJson(USERS_FILE, users);
  }
}

export function activateProLicense(rawKey, { provider = 'redeem', orderId = '', email = '' } = {}) {
  const key = String(rawKey || '').trim().toUpperCase();
  const validPattern = /^(PPTBENCH|SLIDEBENCH|SCREENBENCH)-PRO-[A-Z0-9]{4,}(-[A-Z0-9]{4,})*$/;
  if (!validPattern.test(key)) {
    return { ok: false, error: '无效的授权码格式（示例：PPTBENCH-PRO-XXXX-XXXX-XXXX）' };
  }
  const payload = {
    active: true,
    tier: 'pro',
    key,
    provider,
    orderId,
    email: String(email || '').trim().toLowerCase(),
    activatedAt: new Date().toISOString(),
  };
  writeJson(LICENSE_FILE, payload);
  if (payload.email) syncUserProTier(payload.email, 'pro', key);
  return { ok: true, license: getLicenseState() };
}

export function revokeProLicense(email = '') {
  const prev = readJson(LICENSE_FILE, null);
  if (fs.existsSync(LICENSE_FILE)) fs.unlinkSync(LICENSE_FILE);
  syncUserProTier(email || prev?.email || '', 'free', '');
  return getLicenseState();
}

export function getCheckoutConfig(env = process.env) {
  const wx = wechatEnv(env);
  const wf = waffoEnv(env);
  const pp = paypalEnv(env);
  const cnUrl = String(env.CHECKOUT_URL_CN || '').trim();
  const globalUrl = String(env.CHECKOUT_URL_GLOBAL || '').trim();
  const isProd = env.NODE_ENV === 'production' || env.VERCEL_ENV === 'production';

  return {
    ok: true,
    pricing: PRICING,
    license: getLicenseState(),
    channels: {
      wechat: { enabled: true, live: wx.ok, simulated: !wx.ok && !isProd },
      alipay: { enabled: true, live: wf.ok || Boolean(cnUrl), url: cnUrl, simulated: !wf.ok && !cnUrl && !isProd },
      global: { enabled: true, live: wf.ok || pp.ok || Boolean(globalUrl), url: globalUrl, simulated: !wf.ok && !pp.ok && !globalUrl && !isProd },
    },
    supportContact: String(env.CHECKOUT_SUPPORT_CONTACT || 'PPTBench 官方支持').trim(),
  };
}

async function createPayPalCheckout({ orderId, origin }) {
  const pp = paypalEnv();
  const auth = Buffer.from(`${pp.clientId}:${pp.clientSecret}`).toString('base64');
  const tokRes = await fetch(`${pp.apiBase}/v1/oauth2/token`, {
    method: 'POST',
    headers: { authorization: `Basic ${auth}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(10_000),
  });
  const tok = await tokRes.json().catch(() => ({}));
  if (!tokRes.ok || !tok.access_token) throw new Error('PayPal 授权失败');

  const ordRes = await fetch(`${pp.apiBase}/v2/checkout/orders`, {
    method: 'POST',
    headers: { authorization: `Bearer ${tok.access_token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      intent: 'CAPTURE',
      purchase_units: [{
        reference_id: orderId,
        description: 'PPTBench Pro Lifetime License',
        amount: { currency_code: 'USD', value: PRICING.launchUsd.toFixed(2) },
      }],
      application_context: {
        brand_name: 'PPTBench',
        return_url: `${origin}/studio/?paid=1&orderId=${encodeURIComponent(orderId)}`,
        cancel_url: `${origin}/studio/#pro`,
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const ord = await ordRes.json().catch(() => ({}));
  const approve = (ord.links || []).find((l) => l.rel === 'approve')?.href;
  if (!ordRes.ok || !approve) throw new Error('PayPal 下单失败');
  return { externalId: ord.id, checkoutUrl: approve };
}

async function createWaffoSession({ orderId, currency, amount, userId, email, origin }) {
  const wf = waffoEnv();
  const res = await createWaffoCheckout({
    productId: wf.proProductId,
    currency,
    amount: String(amount),
    buyerIdentity: userId || '',
    buyerEmail: email || '',
    merchantOrderId: orderId,
    successUrl: `${origin}/studio/?paid=1&provider=waffo&orderId=${encodeURIComponent(orderId)}`,
    language: currency === 'CNY' ? 'zh-Hans' : 'en',
    metadata: { sku: 'pptbench-pro', app: 'pptbench', merchantOrderId: orderId },
  });
  return { externalId: res.sessionId, checkoutUrl: res.checkoutUrl };
}

export async function createCheckoutOrder({ provider = 'wechat', email = '', userId = '', origin = 'http://127.0.0.1:4320' } = {}) {
  const cfg = getCheckoutConfig();
  const isGlobal = provider === 'global' || provider === 'waffo' || provider === 'paypal';
  const chanKey = provider === 'alipay' ? 'alipay' : isGlobal ? 'global' : 'wechat';
  const orderId = `PB${Date.now()}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const amount = isGlobal ? PRICING.launchUsd : PRICING.launchCny;
  const currency = isGlobal ? 'USD' : 'CNY';

  const orders = readJson(ORDERS_FILE, {});
  const order = {
    orderId,
    provider: chanKey,
    amount,
    currency,
    userId: String(userId || '').trim(),
    email: String(email || '').trim().toLowerCase(),
    status: 'pending',
    simulated: Boolean(cfg.channels[chanKey]?.simulated),
    liveProvider: '',
    checkoutUrl: null,
    codeUrl: null,
    createdAt: new Date().toISOString(),
    paidAt: null,
    licenseKey: null,
  };

  // 1) REAL WeChat Pay APIv3 Native QR
  if (chanKey === 'wechat' && wechatEnv().ok) {
    const codeUrl = await createWechatNativeOrder({
      outTradeNo: orderId,
      description: 'PPTBench Pro 商业版买断授权',
      amountFen: PRICING.launchCnyFen,
      expireAt: new Date(Date.now() + 30 * 60_000),
      attach: order.userId || order.email || orderId,
    });
    order.codeUrl = codeUrl;
    order.simulated = false;
    order.liveProvider = 'wechat_v3';
  }
  // 2) REAL Waffo Pancake (Alipay CNY or Global USD)
  else if ((chanKey === 'alipay' || chanKey === 'global') && waffoEnv().ok) {
    const wf = await createWaffoSession({
      orderId,
      currency,
      amount: currency === 'CNY' ? PRICING.launchCny.toFixed(2) : PRICING.launchUsd.toFixed(2),
      userId: order.userId,
      email: order.email,
      origin,
    });
    order.checkoutUrl = wf.checkoutUrl;
    order.externalId = wf.externalId;
    order.simulated = false;
    order.liveProvider = 'waffo';
  }
  // 3) REAL PayPal REST Orders v2 fallback for Global
  else if (chanKey === 'global' && paypalEnv().ok) {
    const pp = await createPayPalCheckout({ orderId, origin });
    order.checkoutUrl = pp.checkoutUrl;
    order.externalId = pp.externalId;
    order.simulated = false;
    order.liveProvider = 'paypal';
  }
  // 4) Hosted Checkout URLs (Mianbaoduo / Afdian / Creem / Stripe Payment Link)
  else if (chanKey === 'alipay' && cfg.channels.alipay.url) {
    order.checkoutUrl = cfg.channels.alipay.url;
    order.simulated = false;
    order.liveProvider = 'hosted_cn';
  } else if (chanKey === 'global' && cfg.channels.global.url) {
    order.checkoutUrl = cfg.channels.global.url;
    order.simulated = false;
    order.liveProvider = 'hosted_global';
  }

  const qrPayload = order.codeUrl
    || order.checkoutUrl
    || `${origin}/api/checkout/confirm?orderId=${encodeURIComponent(orderId)}&provider=${encodeURIComponent(chanKey)}`;
  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 240,
    margin: 1,
    color: { dark: '#141518', light: '#ffffff' },
  });

  orders[orderId] = order;
  writeJson(ORDERS_FILE, orders);

  return {
    ok: true,
    orderId,
    provider: chanKey,
    liveProvider: order.liveProvider || 'sandbox',
    amount,
    currency,
    simulated: order.simulated,
    checkoutUrl: order.checkoutUrl,
    qrDataUrl,
    status: order.status,
  };
}

export async function reconcileOrderStatus(orderId) {
  const orders = readJson(ORDERS_FILE, {});
  const ord = orders[String(orderId || '')];
  if (!ord) return null;
  if (ord.status === 'paid') return ord;

  // Live WeChat APIv3 order reconciliation during polling
  if (ord.liveProvider === 'wechat_v3' && wechatEnv().ok) {
    try {
      const tx = await queryWechatOrder(orderId);
      const totalFen = Number(tx?.amount?.total || 0);
      const cur = String(tx?.amount?.currency || 'CNY').toUpperCase();
      if (tx?.trade_state === 'SUCCESS' && totalFen >= PRICING.launchCnyFen && cur === 'CNY') {
        const res = markOrderPaid(orderId);
        return res.order;
      }
    } catch {}
  }
  return ord;
}

export function getOrderStatus(orderId) {
  const orders = readJson(ORDERS_FILE, {});
  return orders[String(orderId || '')] || null;
}

export function markOrderPaid(orderId) {
  const orders = readJson(ORDERS_FILE, {});
  const ord = orders[String(orderId || '')];
  if (!ord) return { ok: false, error: 'Order not found' };
  if (ord.status !== 'paid') {
    ord.status = 'paid';
    ord.paidAt = new Date().toISOString();
    ord.licenseKey = generateLicenseKey();
    orders[orderId] = ord;
    writeJson(ORDERS_FILE, orders);
  }
  const act = activateProLicense(ord.licenseKey, { provider: ord.provider, orderId, email: ord.email });
  return { ok: true, order: ord, license: act.license };
}

export async function handleWechatWebhook(req, rawBody) {
  if (!wechatEnv().ok) return { status: 503, data: { code: 'FAIL', message: 'WeChat Pay not configured' } };
  const baseCfg = readWechatConfig();
  const hdrs = {
    timestamp: req.headers['wechatpay-timestamp'],
    nonce: req.headers['wechatpay-nonce'],
    signature: req.headers['wechatpay-signature'],
    serial: req.headers['wechatpay-serial'],
  };
  let cfg = await ensurePlatformPublicKey(baseCfg, { expectedSerial: hdrs.serial });
  let verified = verifyWechatSignature(cfg, hdrs, rawBody);
  if (!verified && hdrs.serial) {
    cfg = await ensurePlatformPublicKey(baseCfg, { expectedSerial: hdrs.serial, forceRefresh: true });
    verified = verifyWechatSignature(cfg, hdrs, rawBody);
  }
  if (!verified) return { status: 401, data: { code: 'FAIL', message: 'Signature verification failed' } };

  const body = JSON.parse(rawBody || '{}');
  if (body.event_type !== 'TRANSACTION.SUCCESS' || !body.resource) {
    return { status: 200, data: { code: 'SUCCESS', message: 'OK' } };
  }
  const tx = decryptWechatResource(body.resource, cfg.apiV3Key);
  const outTradeNo = String(tx?.out_trade_no || '');
  const totalFen = Number(tx?.amount?.total || 0);
  if (tx?.trade_state === 'SUCCESS' && totalFen >= PRICING.launchCnyFen && outTradeNo) {
    markOrderPaid(outTradeNo);
  }
  return { status: 200, data: { code: 'SUCCESS', message: 'OK' } };
}

/**
 * Verified Waffo Pancake Webhook Handler (`POST /api/webhooks/waffo` & `/api/webhooks/payment`).
 * Verifies raw-body RSA signature + storeId + environment mode,
 * deduplicates `(eventType, eventId)`, fulfils `order.completed`, and revokes on `refund.succeeded`.
 */
export async function handleWaffoWebhook(req, rawBody) {
  if (!waffoEnv().webhookReady) {
    return { status: 503, data: { ok: false, error: 'Waffo webhook not configured' } };
  }
  const sigHeader = req.headers['x-waffo-signature'] || req.headers['x-signature'];
  if (!sigHeader || typeof sigHeader !== 'string') {
    return { status: 401, data: { ok: false, error: 'Missing X-Waffo-Signature header' } };
  }

  let event;
  try {
    event = verifyWaffoWebhookEvent(rawBody, sigHeader);
  } catch (err) {
    return { status: 401, data: { ok: false, error: err?.message || 'Invalid Waffo signature' } };
  }

  const eventType = String(event.eventType || '');
  const eventId = String(event.id || event.eventId || '');
  const dedupKey = `${eventType}:${eventId}`;
  const seen = readJson(WAFFO_EVENTS_FILE, {});
  if (eventId && seen[dedupKey]) {
    return { status: 200, data: { ok: true, duplicateEvent: true } };
  }

  const data = event.data && typeof event.data === 'object' ? event.data : {};
  const meta = data.orderMetadata && typeof data.orderMetadata === 'object' ? data.orderMetadata : {};
  // Ignore foreign app orders when sharing a store during standalone store approval
  if (meta.app && meta.app !== 'pptbench') {
    return { status: 200, data: { ok: true, ignored: 'foreign-app' } };
  }
  const externalId = String(data.orderMerchantExternalId || meta.merchantOrderId || '').trim();
  const waffoOrderId = String(data.orderId || '').trim();
  const targetOrderId = externalId || waffoOrderId;

  if (eventType === WebhookEventType.OrderCompleted) {
    const orders = readJson(ORDERS_FILE, {});
    if (targetOrderId && !orders[targetOrderId]) {
      orders[targetOrderId] = {
        orderId: targetOrderId,
        waffoOrderId,
        provider: 'waffo',
        amount: Number(data.chargedAmount || data.amount || PRICING.launchUsd),
        currency: String(data.currency || 'USD').toUpperCase(),
        email: String(data.buyerEmail || '').toLowerCase(),
        status: 'pending',
        simulated: false,
        liveProvider: 'waffo',
        createdAt: new Date().toISOString(),
      };
      writeJson(ORDERS_FILE, orders);
    }
    if (targetOrderId) markOrderPaid(targetOrderId);
  } else if (eventType === WebhookEventType.RefundSucceeded) {
    const ord = targetOrderId ? getOrderStatus(targetOrderId) : null;
    if (ord) {
      const orders = readJson(ORDERS_FILE, {});
      orders[targetOrderId] = { ...ord, status: 'refunded', refundedAt: new Date().toISOString() };
      writeJson(ORDERS_FILE, orders);
      revokeProLicense(ord.email || '');
    }
  }

  if (eventId) {
    seen[dedupKey] = { at: new Date().toISOString(), orderId: targetOrderId };
    writeJson(WAFFO_EVENTS_FILE, seen);
  }
  return { status: 200, data: { ok: true, eventType, orderId: targetOrderId } };
}
