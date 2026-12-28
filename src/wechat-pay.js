/**
 * PPTBench WeChat Pay APIv3 Client — adapted directly from AppBench's battle-tested api/_wechat.js.
 * - RSA-SHA256 request signing (WECHATPAY2-SHA256-RSA2048)
 * - Multi-serial platform certificate fetch & rotation cache
 * - AEAD_AES_256_GCM decryption for certificates & webhook payloads
 * - Native QR creation (`createNative`) & order reconciliation (`queryOrder`)
 */
import { X509Certificate, createDecipheriv, createSign, createVerify, randomBytes } from 'node:crypto';

const OFFICIAL_API = 'https://api.mch.weixin.qq.com';
const OFFICIAL_API_BACKUP = 'https://api2.mch.weixin.qq.com';
const MAX_SKEW_SEC = 300;
let cachedPlatformCerts = { bySerial: new Map(), expiresAt: 0, lastForceRefreshAt: 0 };

export function wechatEnv(env = process.env) {
  const required = [
    'WECHAT_PAY_MCHID',
    'WECHAT_PAY_APPID',
    'WECHAT_PAY_SERIAL_NO',
    'WECHAT_PAY_PRIVATE_KEY',
    'WECHAT_PAY_APIV3_KEY',
  ];
  const missing = required.filter((k) => !String(env[k] || '').trim());
  return { ok: missing.length === 0, missing };
}

export function readWechatConfig(env = process.env) {
  const pem = (v) => (v ? String(v).trim().replace(/\\n/g, '\n') : '');
  const need = (k) => {
    const v = String(env[k] || '').trim();
    if (!v) throw new Error(`微信支付缺少配置项: ${k}`);
    return v;
  };
  const notifyBase = (
    env.WECHAT_PAY_NOTIFY_BASE ||
    env.PUBLIC_BASE_URL ||
    env.PPTBENCH_SITE_URL ||
    'https://pptbench.dev'
  ).trim().replace(/\/+$/, '');
  return {
    mchid: need('WECHAT_PAY_MCHID'),
    appid: need('WECHAT_PAY_APPID'),
    serialNo: need('WECHAT_PAY_SERIAL_NO'),
    privateKey: pem(need('WECHAT_PAY_PRIVATE_KEY')),
    apiV3Key: need('WECHAT_PAY_APIV3_KEY'),
    platformSerial: String(env.WECHAT_PAY_PLATFORM_SERIAL || '').trim(),
    platformPublicKey: pem(env.WECHAT_PAY_PLATFORM_PUBLIC_KEY || ''),
    platformKeysBySerial: new Map(),
    notifyBase,
  };
}

function allBases() {
  const relays = (process.env.WECHAT_PAY_API_BASE || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter((s) => s.startsWith('https://'));
  return Array.from(new Set([...relays, OFFICIAL_API, OFFICIAL_API_BACKUP]));
}

export function buildAuthorization(cfg, method, urlPath, body, now = Date.now()) {
  const timestamp = Math.floor(now / 1000).toString();
  const nonce = randomBytes(16).toString('hex');
  const message = `${method}\n${urlPath}\n${timestamp}\n${nonce}\n${body}\n`;
  const signature = createSign('RSA-SHA256').update(message).sign(cfg.privateKey, 'base64');
  return `WECHATPAY2-SHA256-RSA2048 mchid="${cfg.mchid}",nonce_str="${nonce}",signature="${signature}",timestamp="${timestamp}",serial_no="${cfg.serialNo}"`;
}

export function verifyWechatSignature(cfg, headers, rawBody, now = Date.now()) {
  const { timestamp, nonce, signature, serial } = headers;
  if (!timestamp || !nonce || !signature || !serial) return false;
  if (Math.abs(now / 1000 - Number(timestamp)) > MAX_SKEW_SEC) return false;

  const message = `${timestamp}\n${nonce}\n${rawBody}\n`;
  const candidates = [];
  if (cfg.platformKeysBySerial instanceof Map && cfg.platformKeysBySerial.has(serial)) {
    candidates.push(cfg.platformKeysBySerial.get(serial));
  }
  if (cfg.platformPublicKey && (!cfg.platformSerial || cfg.platformSerial === serial)) {
    candidates.push(cfg.platformPublicKey);
  }
  for (const pubKey of candidates) {
    try {
      if (createVerify('RSA-SHA256').update(message).verify(pubKey, signature, 'base64')) return true;
    } catch {}
  }
  return false;
}

function decryptResourceRaw(resource, apiV3Key) {
  const key = Buffer.from(apiV3Key, 'utf8');
  if (key.length !== 32) throw new Error('WECHAT_PAY_APIV3_KEY 长度必须为 32 字节');
  const buf = Buffer.from(resource.ciphertext, 'base64');
  const tag = buf.subarray(buf.length - 16);
  const data = buf.subarray(0, buf.length - 16);
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(resource.nonce, 'utf8'));
  decipher.setAuthTag(tag);
  decipher.setAAD(Buffer.from(resource.associated_data || '', 'utf8'));
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

export function decryptWechatResource(resource, apiV3Key) {
  if (resource?.algorithm !== 'AEAD_AES_256_GCM') throw new Error('Unsupported encryption algorithm');
  return JSON.parse(decryptResourceRaw(resource, apiV3Key));
}

export async function ensurePlatformPublicKey(cfg, { expectedSerial = '', forceRefresh = false } = {}) {
  const map = new Map(cachedPlatformCerts.bySerial);
  if (cfg.platformPublicKey && cfg.platformSerial) map.set(cfg.platformSerial, cfg.platformPublicKey);
  const now = Date.now();
  const canForce = forceRefresh && now - cachedPlatformCerts.lastForceRefreshAt > 60_000;
  const hasStatic = Boolean(cfg.platformPublicKey) && (!expectedSerial || !cfg.platformSerial || cfg.platformSerial === expectedSerial);
  if (!forceRefresh && hasStatic) return { ...cfg, platformKeysBySerial: map };
  if (!canForce && cachedPlatformCerts.expiresAt > now && (expectedSerial ? map.has(expectedSerial) : map.size > 0)) {
    return { ...cfg, platformKeysBySerial: map };
  }
  if (forceRefresh) cachedPlatformCerts.lastForceRefreshAt = now;

  for (const base of allBases()) {
    try {
      const r = await fetch(`${base}/v3/certificates`, {
        headers: {
          Authorization: buildAuthorization(cfg, 'GET', '/v3/certificates', ''),
          Accept: 'application/json',
          'User-Agent': 'pptbench-wechat-pay',
        },
        signal: AbortSignal.timeout(9_000),
      });
      if (!r.ok) continue;
      const j = await r.json();
      const nextMap = new Map();
      let firstKey = cfg.platformPublicKey;
      let firstSerial = cfg.platformSerial;
      for (const item of j?.data || []) {
        if (!item?.encrypt_certificate || !item?.serial_no) continue;
        const certPem = decryptResourceRaw(item.encrypt_certificate, cfg.apiV3Key);
        const pubKey = new X509Certificate(certPem).publicKey.export({ type: 'spki', format: 'pem' }).toString();
        nextMap.set(item.serial_no, pubKey);
        if (!firstKey) { firstKey = pubKey; firstSerial = item.serial_no; }
      }
      if (nextMap.size > 0) {
        cachedPlatformCerts = { bySerial: nextMap, expiresAt: Date.now() + 6 * 3600_000, lastForceRefreshAt: cachedPlatformCerts.lastForceRefreshAt };
        if (cfg.platformPublicKey && cfg.platformSerial) nextMap.set(cfg.platformSerial, cfg.platformPublicKey);
        return { ...cfg, platformPublicKey: firstKey, platformSerial: firstSerial, platformKeysBySerial: nextMap };
      }
    } catch {}
  }
  return { ...cfg, platformKeysBySerial: map };
}

async function callWechat(method, urlPath, body) {
  const baseCfg = readWechatConfig();
  let cfg = await ensurePlatformPublicKey(baseCfg);
  const raw = body === undefined ? '' : JSON.stringify(body);
  let res = null;
  let text = '';
  for (const base of allBases()) {
    try {
      res = await fetch(`${base}${urlPath}`, {
        method,
        headers: {
          Authorization: buildAuthorization(cfg, method, urlPath, raw),
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'User-Agent': 'pptbench-wechat-pay',
        },
        body: raw || undefined,
        signal: AbortSignal.timeout(9_500),
      });
      text = await res.text();
      if (res.ok) break;
    } catch {
      res = null;
    }
  }
  if (!res || !res.ok) {
    throw new Error(`微信支付接口请求失败 (${res?.status || 'network'}): ${text.slice(0, 160)}`);
  }
  if (!text) return null;
  const respHeaders = {
    timestamp: res.headers.get('wechatpay-timestamp'),
    nonce: res.headers.get('wechatpay-nonce'),
    signature: res.headers.get('wechatpay-signature'),
    serial: res.headers.get('wechatpay-serial'),
  };
  let ok = verifyWechatSignature(cfg, respHeaders, text);
  if (!ok && respHeaders.serial) {
    cfg = await ensurePlatformPublicKey(baseCfg, { expectedSerial: respHeaders.serial, forceRefresh: true });
    ok = verifyWechatSignature(cfg, respHeaders, text);
  }
  if (!ok) throw new Error('微信支付应答验签失败');
  return JSON.parse(text);
}

function rfc3339Beijing(d) {
  return new Date(d.getTime() + 8 * 3600_000).toISOString().slice(0, 19) + '+08:00';
}

export async function createWechatNativeOrder({ outTradeNo, description, amountFen, expireAt, attach }) {
  const cfg = readWechatConfig();
  const r = await callWechat('POST', '/v3/pay/transactions/native', {
    appid: cfg.appid,
    mchid: cfg.mchid,
    description,
    out_trade_no: outTradeNo,
    time_expire: rfc3339Beijing(expireAt),
    notify_url: `${cfg.notifyBase}/api/webhooks/wechat`,
    ...(attach ? { attach: String(attach).slice(0, 127) } : {}),
    amount: { total: amountFen, currency: 'CNY' },
  });
  if (!r?.code_url) throw new Error('微信支付未返回二维码链接');
  return r.code_url;
}

export async function queryWechatOrder(outTradeNo) {
  const cfg = readWechatConfig();
  return callWechat('GET', `/v3/pay/transactions/out-trade-no/${encodeURIComponent(outTradeNo)}?mchid=${encodeURIComponent(cfg.mchid)}`);
}
