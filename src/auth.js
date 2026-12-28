/**
 * PPTBench Auth Engine — modeled directly on AppBench / ScreenBench.
 *
 * Dual-mode architecture:
 *  1. Cloud / Supabase Mode (when SUPABASE_URL + SUPABASE_ANON_KEY are configured):
 *     - Google / GitHub PKCE OAuth via bundled workbench/supabase.min.js
 *     - 6-digit Email OTP (Resend API) minting genuine Supabase Auth sessions
 *     - Email + Password login via Supabase Auth
 *  2. Local Seamless Mode (zero external keys needed on 127.0.0.1):
 *     - Real 6-digit HMAC-signed Email OTP (with local sandbox preview code)
 *     - Real salted scrypt Email + Password registration & sign-in
 *     - Persistent HttpOnly cookie (`sb_session`) + Bearer token shared across `/` and `/studio/`
 *     - Synced with local Pro license state in `.slidebench/`
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getLicenseState } from './payment.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, '.slidebench');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const SECRET_FILE = path.join(DATA_DIR, 'auth-secret.txt');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CODE_RE = /^\d{6}$/;
const OTP_TTL_SEC = 600;
const SEND_COOLDOWN_SEC = 60;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const usedNonces = new Set();
const cooldownMap = new Map();
const attemptsMap = new Map();

/** Load .env / .env.local / .env.supabase into process.env without overwriting existing vars. */
export function loadLocalEnv() {
  for (const name of ['.env', '.env.local', '.env.supabase', '.env.waffo']) {
    const fp = path.join(ROOT, name);
    if (!fs.existsSync(fp)) continue;
    try {
      const lines = fs.readFileSync(fp, 'utf-8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eq = trimmed.indexOf('=');
        if (eq <= 0) continue;
        const k = trimmed.slice(0, eq).trim();
        let v = trimmed.slice(eq + 1).trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          v = v.slice(1, -1);
        }
        if (k && process.env[k] === undefined) {
          process.env[k] = v;
        }
      }
    } catch {}
  }
}

loadLocalEnv();

function strField(val, max = 256) {
  return typeof val === 'string' ? val.trim().slice(0, max) : '';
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

function getSigningSecret() {
  const fromEnv = process.env.EMAIL_OTP_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (fromEnv) return fromEnv;
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const s = fs.readFileSync(SECRET_FILE, 'utf-8').trim();
      if (s.length >= 32) return s;
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    return 'slidebench-local-fallback-secret';
  }
}

function supabaseEnv() {
  const url = strField(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL, 256).replace(/\/+$/, '');
  const anonKey = strField(
    process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_ANON_KEY,
    512,
  );
  const serviceKey = strField(process.env.SUPABASE_SERVICE_ROLE_KEY, 512);
  return {
    url,
    anonKey,
    serviceKey,
    clientReady: Boolean(url && anonKey),
    adminReady: Boolean(url && anonKey && serviceKey),
  };
}

function resendEnv() {
  const apiKey = strField(process.env.RESEND_API_KEY, 256);
  const from = strField(process.env.RESEND_FROM, 160) || 'PPTBench <noreply@pptbench.dev>';
  return { apiKey, from, ok: Boolean(apiKey) };
}

function timingSafeMatch(a, b) {
  if (!a || !b || typeof a !== 'string' || typeof b !== 'string') return false;
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb) && a.length === b.length;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.startsWith('scrypt:')) return false;
  const parts = stored.split(':');
  if (parts.length !== 3) return false;
  const [, salt, hex] = parts;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return timingSafeMatch(derived, hex);
}

function signChallenge(email, nonce, exp, code) {
  return crypto
    .createHmac('sha256', `slidebench-otp-v1:${getSigningSecret()}`)
    .update(`${email}|${nonce}|${exp}|${code}`)
    .digest('base64url');
}

export function getAuthConfig() {
  const sb = supabaseEnv();
  const rs = resendEnv();
  const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
  return {
    ok: true,
    mode: sb.clientReady ? 'supabase' : 'local',
    supabase: {
      enabled: sb.clientReady,
      url: sb.clientReady ? sb.url : '',
      anonKey: sb.clientReady ? sb.anonKey : '',
    },
    providers: {
      google: sb.clientReady,
      github: sb.clientReady && process.env.ENABLE_GITHUB_OAUTH === '1',
      emailOtp: true,
      password: true,
    },
    emailDelivery: rs.ok ? 'resend' : isProd ? 'unconfigured' : 'local-sandbox',
  };
}

function buildOtpMail({ code, lang }) {
  const en = lang === 'en';
  const subject = en ? `${code} is your PPTBench verification code` : `【PPTBench】你的登录验证码：${code}`;
  const text = en
    ? `Your PPTBench verification code is: ${code}\n\nValid for 10 minutes.`
    : `你的 PPTBench 登录/注册验证码为：${code}\n\n验证码 10 分钟内有效，请勿泄露给他人。`;
  const html = `<!doctype html><html lang="${en ? 'en' : 'zh-CN'}"><body style="margin:0;padding:28px 16px;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;color:#000"><div style="max-width:440px;margin:0 auto;background:#fff;border-radius:16px;border:1px solid #e5e5e5;padding:28px"><div style="font-size:12px;font-weight:700;letter-spacing:.08em">PPTBENCH</div><h1 style="margin:14px 0 8px;font-size:20px">${en ? 'Your verification code' : '邮箱登录 / 注册验证码'}</h1><p style="margin:0 0 18px;font-size:14px;color:#555">${en ? 'Enter the 6-digit code below to continue:' : '请在登录页输入下方 6 位数字验证码：'}</p><div style="background:#f5f5f5;border-radius:12px;padding:18px;text-align:center;font-family:ui-monospace,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:8px">${code}</div><p style="margin:16px 0 0;font-size:12px;color:#888">${en ? 'Valid for 10 minutes.' : '验证码 10 分钟内有效。'}</p></div></body></html>`;
  return { subject, text, html };
}

async function deliverOtp({ to, code, lang }) {
  const rs = resendEnv();
  if (rs.ok) {
    const mail = buildOtpMail({ code, lang });
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${rs.apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: rs.from, to: [to], subject: mail.subject, text: mail.text, html: mail.html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) {
      const txt = await r.text().catch(() => '');
      throw new Error(`Resend API ${r.status}: ${txt.slice(0, 160)}`);
    }
    return { provider: 'resend', sandbox: false };
  }

  const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL_ENV === 'production';
  if (isProd) {
    throw new Error('NO_MAIL_PROVIDER');
  }
  console.log(`\n  [PPTBench Auth] 邮箱验证码 → ${to} : ${code} (10 分钟内有效)\n`);
  return { provider: 'local-sandbox', sandbox: true };
}

function formatPublicUser(u) {
  const lic = getLicenseState();
  const isPro = Boolean(lic.unlocked || u.tier === 'pro');
  return {
    id: u.id,
    email: u.email,
    name: u.name || u.email.split('@')[0],
    avatar: u.avatar || '',
    role: u.role || '',
    tier: isPro ? 'pro' : 'free',
    proUnlocked: isPro,
    licenseKey: lic.key || u.licenseKey || '',
    maskedKey: lic.maskedKey || '',
    provider: u.provider || 'email',
    createdAt: u.createdAt,
  };
}

function createLocalSession(user) {
  const sessions = readJson(SESSIONS_FILE, {});
  const now = Date.now();
  // Prune expired sessions
  for (const [k, s] of Object.entries(sessions)) {
    if (!s || Number(s.expiresAt || 0) < now) delete sessions[k];
  }
  const token = `sb_loc_${crypto.randomBytes(24).toString('base64url')}`;
  sessions[token] = {
    userId: user.id,
    email: user.email,
    createdAt: new Date(now).toISOString(),
    expiresAt: now + SESSION_TTL_MS,
  };
  writeJson(SESSIONS_FILE, sessions);
  return token;
}

function upsertLocalUser({ email, password = '', role = '', provider = 'email_otp' }) {
  const users = readJson(USERS_FILE, {});
  const key = email.toLowerCase();
  const existing = users[key];
  const now = new Date().toISOString();
  if (existing) {
    if (password) existing.passwordHash = hashPassword(password);
    if (role) existing.role = role;
    existing.lastLoginAt = now;
    users[key] = existing;
    writeJson(USERS_FILE, users);
    return existing;
  }
  const created = {
    id: `usr_${crypto.randomBytes(8).toString('hex')}`,
    email: key,
    name: key.split('@')[0],
    avatar: '',
    role: role || '',
    tier: getLicenseState().unlocked ? 'pro' : 'free',
    provider,
    passwordHash: password ? hashPassword(password) : '',
    createdAt: now,
    lastLoginAt: now,
  };
  users[key] = created;
  writeJson(USERS_FILE, users);
  return created;
}

async function mintSupabaseSession(email, { password = '', role = '' } = {}) {
  const sb = supabaseEnv();
  if (!sb.adminReady) return null;
  const svcHeaders = {
    apikey: sb.serviceKey,
    authorization: `Bearer ${sb.serviceKey}`,
    'content-type': 'application/json',
  };
  let userId = '';
  try {
    const body = { email, email_confirm: true, user_metadata: { signup_method: 'email_otp', ...(role ? { role } : {}) } };
    if (password) body.password = password;
    const r = await fetch(`${sb.url}/auth/v1/admin/users`, {
      method: 'POST',
      headers: svcHeaders,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (r.ok) {
      const d = await r.json().catch(() => ({}));
      userId = d?.id || '';
    }
  } catch {}

  const linkRes = await fetch(`${sb.url}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers: svcHeaders,
    body: JSON.stringify({ type: 'magiclink', email }),
    signal: AbortSignal.timeout(10_000),
  });
  const linkData = await linkRes.json().catch(() => ({}));
  if (!linkRes.ok) return { ok: false, error: 'Failed to initialize Supabase session.' };

  const uid = userId || linkData?.user?.id || '';
  if (uid && !userId && (password || role)) {
    try {
      const patch = { email_confirm: true };
      if (password) patch.password = password;
      if (role) patch.user_metadata = { ...(linkData?.user?.user_metadata || {}), role };
      await fetch(`${sb.url}/auth/v1/admin/users/${encodeURIComponent(uid)}`, {
        method: 'PUT',
        headers: svcHeaders,
        body: JSON.stringify(patch),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {}
  }

  const tokenHash = linkData?.properties?.hashed_token || linkData?.hashed_token || '';
  if (!tokenHash) return { ok: false, error: 'Missing token_hash from Supabase.' };

  const verifyRes = await fetch(`${sb.url}/auth/v1/verify`, {
    method: 'POST',
    headers: { apikey: sb.anonKey, 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'magiclink', token_hash: tokenHash }),
    signal: AbortSignal.timeout(10_000),
  });
  const sess = await verifyRes.json().catch(() => ({}));
  if (!verifyRes.ok || !sess?.access_token) {
    return { ok: false, error: 'Failed to verify Supabase session.' };
  }
  return {
    ok: true,
    mode: 'supabase',
    session: {
      access_token: sess.access_token,
      refresh_token: sess.refresh_token,
      expires_in: sess.expires_in,
      token_type: sess.token_type || 'bearer',
    },
    user: formatPublicUser({
      id: sess.user?.id || uid,
      email: sess.user?.email || email,
      name: sess.user?.user_metadata?.full_name || sess.user?.user_metadata?.name || email.split('@')[0],
      avatar: sess.user?.user_metadata?.avatar_url || '',
      role: sess.user?.user_metadata?.role || role || '',
      provider: 'email_otp',
    }),
  };
}

export async function handleEmailOtpAction(body = {}) {
  const action = strField(body.action, 20).toLowerCase();
  const lang = strField(body.lang, 8).toLowerCase() === 'en' ? 'en' : 'zh';
  const email = strField(body.email, 160).toLowerCase();

  if (!email || !EMAIL_RE.test(email)) {
    return {
      status: 400,
      data: { ok: false, error: lang === 'en' ? 'Please enter a valid email address.' : '请输入有效的邮箱地址。' },
    };
  }

  if (action === 'send') {
    const now = Date.now();
    const until = cooldownMap.get(email) || 0;
    if (until > now) {
      const left = Math.ceil((until - now) / 1000);
      return {
        status: 429,
        data: {
          ok: false,
          retryAfterSec: left,
          error: lang === 'en' ? `Please wait ${left}s before requesting again.` : `发送太快了，请 ${left} 秒后再试。`,
        },
      };
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const nonce = crypto.randomBytes(12).toString('hex');
    const exp = Math.floor(now / 1000) + OTP_TTL_SEC;
    const payloadB64 = Buffer.from(JSON.stringify({ e: email, n: nonce, exp }), 'utf-8').toString('base64url');
    const challengeToken = `${payloadB64}.${signChallenge(email, nonce, exp, code)}`;

    let delivery;
    try {
      delivery = await deliverOtp({ to: email, code, lang });
    } catch {
      return {
        status: 503,
        data: {
          ok: false,
          error: lang === 'en' ? 'Failed to send verification email.' : '验证码发送失败，请稍后重试。',
        },
      };
    }

    cooldownMap.set(email, now + SEND_COOLDOWN_SEC * 1000);
    return {
      status: 200,
      data: {
        ok: true,
        challengeToken,
        expiresInSec: OTP_TTL_SEC,
        cooldownSec: SEND_COOLDOWN_SEC,
        provider: delivery.provider,
        ...(delivery.sandbox ? { devCode: code } : {}),
      },
    };
  }

  if (action === 'verify') {
    const code = strField(body.code, 16).replace(/\s+/g, '');
    const challengeToken = strField(body.challengeToken, 512);
    const mode = strField(body.mode, 16).toLowerCase() === 'register' ? 'register' : 'login';
    const password = typeof body.password === 'string' ? body.password.slice(0, 128) : '';
    const role = strField(body.role, 64);

    if (mode === 'register' && password.length < 8) {
      return {
        status: 400,
        data: { ok: false, error: lang === 'en' ? 'Password must be at least 8 characters.' : '请设置至少 8 位登录密码。' },
      };
    }
    if (!CODE_RE.test(code)) {
      return {
        status: 400,
        data: { ok: false, error: lang === 'en' ? 'Please enter the 6-digit code.' : '请输入 6 位数字验证码。' },
      };
    }
    if (!challengeToken || !challengeToken.includes('.')) {
      return {
        status: 400,
        data: { ok: false, error: lang === 'en' ? 'Please request a verification code first.' : '请先点击获取验证码。' },
      };
    }

    const [payloadB64, sig] = challengeToken.split('.');
    let payload;
    try {
      payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8'));
    } catch {
      return {
        status: 400,
        data: { ok: false, error: lang === 'en' ? 'Invalid challenge token.' : '验证凭证无效，请重新获取。' },
      };
    }

    const tokenEmail = strField(payload?.e, 160).toLowerCase();
    const nonce = strField(payload?.n, 64);
    const exp = Number(payload?.exp || 0);
    if (!nonce || tokenEmail !== email) {
      return {
        status: 400,
        data: { ok: false, error: lang === 'en' ? 'Email does not match code.' : '当前邮箱与获取验证码时的邮箱不一致。' },
      };
    }
    if (!exp || Math.floor(Date.now() / 1000) > exp) {
      return {
        status: 400,
        data: { ok: false, error: lang === 'en' ? 'Verification code expired.' : '验证码已过期，请重新获取。' },
      };
    }

    const tries = (attemptsMap.get(nonce) || 0) + 1;
    attemptsMap.set(nonce, tries);
    if (tries > 5) {
      return {
        status: 429,
        data: { ok: false, error: lang === 'en' ? 'Too many attempts. Request a new code.' : '尝试次数过多，请重新获取验证码。' },
      };
    }

    const expected = signChallenge(email, nonce, exp, code);
    if (!timingSafeMatch(sig, expected)) {
      return {
        status: 401,
        data: { ok: false, error: lang === 'en' ? 'Incorrect verification code.' : '验证码不正确，请核对后重试。' },
      };
    }

    if (usedNonces.has(nonce)) {
      return {
        status: 400,
        data: { ok: false, error: lang === 'en' ? 'Code already used.' : '该验证码已被使用，请重新获取。' },
      };
    }
    usedNonces.add(nonce);

    // If Supabase admin is configured, mint a real Supabase session; otherwise use local session
    const sb = supabaseEnv();
    if (sb.adminReady) {
      const minted = await mintSupabaseSession(email, {
        password: mode === 'register' ? password : '',
        role: mode === 'register' ? role : '',
      });
      if (!minted?.ok) {
        return { status: 502, data: { ok: false, error: minted?.error || 'Supabase session failed.' } };
      }
      return { status: 200, data: minted };
    }

    const localUser = upsertLocalUser({
      email,
      password: mode === 'register' ? password : '',
      role: mode === 'register' ? role : '',
      provider: 'email_otp',
    });
    const token = createLocalSession(localUser);
    return {
      status: 200,
      cookieToken: token,
      data: {
        ok: true,
        mode: 'local',
        token,
        user: formatPublicUser(localUser),
      },
    };
  }

  return { status: 400, data: { ok: false, error: 'Unsupported action' } };
}

export async function handlePasswordLogin(body = {}) {
  const lang = strField(body.lang, 8).toLowerCase() === 'en' ? 'en' : 'zh';
  const email = strField(body.email, 160).toLowerCase();
  const password = typeof body.password === 'string' ? body.password.slice(0, 128) : '';

  if (!email || !EMAIL_RE.test(email)) {
    return {
      status: 400,
      data: { ok: false, error: lang === 'en' ? 'Please enter a valid email.' : '请输入有效的邮箱地址。' },
    };
  }
  if (!password) {
    return {
      status: 400,
      data: { ok: false, error: lang === 'en' ? 'Please enter your password.' : '请输入登录密码。' },
    };
  }

  const sb = supabaseEnv();
  if (sb.clientReady) {
    const r = await fetch(`${sb.url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: sb.anonKey, 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(10_000),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d?.access_token) {
      return {
        status: 401,
        data: {
          ok: false,
          error: lang === 'en'
            ? 'Invalid email or password. Try email code instead.'
            : '邮箱或密码不正确，也可以用邮箱验证码登录。',
        },
      };
    }
    return {
      status: 200,
      data: {
        ok: true,
        mode: 'supabase',
        session: {
          access_token: d.access_token,
          refresh_token: d.refresh_token,
          expires_in: d.expires_in,
          token_type: d.token_type || 'bearer',
        },
        user: formatPublicUser({
          id: d.user?.id || '',
          email: d.user?.email || email,
          name: d.user?.user_metadata?.full_name || email.split('@')[0],
          avatar: d.user?.user_metadata?.avatar_url || '',
          provider: 'password',
        }),
      },
    };
  }

  const users = readJson(USERS_FILE, {});
  const user = users[email];
  if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
    return {
      status: 401,
      data: {
        ok: false,
        error: lang === 'en'
          ? 'Invalid email or password. You can also sign in with an email code.'
          : '邮箱或密码不正确，你也可以点击下方「用验证码登录」。',
      },
    };
  }

  user.lastLoginAt = new Date().toISOString();
  users[email] = user;
  writeJson(USERS_FILE, users);
  const token = createLocalSession(user);
  return {
    status: 200,
    cookieToken: token,
    data: {
      ok: true,
      mode: 'local',
      token,
      user: formatPublicUser(user),
    },
  };
}

function parseCookie(req, name) {
  const raw = String(req.headers?.cookie || '');
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const k = part.slice(0, eq).trim();
    if (k === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return '';
}

function extractToken(req) {
  const auth = String(req.headers?.authorization || '');
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  return parseCookie(req, 'sb_session');
}

export async function getSessionUser(req) {
  const token = extractToken(req);
  if (!token) return null;

  // Local session token
  if (token.startsWith('sb_loc_')) {
    const sessions = readJson(SESSIONS_FILE, {});
    const sess = sessions[token];
    if (!sess || Number(sess.expiresAt || 0) < Date.now()) return null;
    const users = readJson(USERS_FILE, {});
    const user = users[String(sess.email || '').toLowerCase()];
    if (!user) return null;
    return formatPublicUser(user);
  }

  // Supabase JWT verification
  const sb = supabaseEnv();
  if (sb.clientReady) {
    try {
      const r = await fetch(`${sb.url}/auth/v1/user`, {
        headers: { apikey: sb.anonKey, authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8_000),
      });
      if (!r.ok) return null;
      const u = await r.json();
      if (!u?.id) return null;
      const meta = u.user_metadata || {};
      return formatPublicUser({
        id: u.id,
        email: u.email || '',
        name: meta.full_name || meta.name || (u.email || 'User').split('@')[0],
        avatar: meta.avatar_url || meta.picture || '',
        role: meta.role || '',
        provider: u.app_metadata?.provider || 'supabase',
        createdAt: u.created_at,
      });
    } catch {
      return null;
    }
  }
  return null;
}

export function logoutSession(req) {
  const token = extractToken(req);
  if (token && token.startsWith('sb_loc_')) {
    const sessions = readJson(SESSIONS_FILE, {});
    if (sessions[token]) {
      delete sessions[token];
      writeJson(SESSIONS_FILE, sessions);
    }
  }
}

export function buildSessionCookie(token) {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  return `sb_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

export function buildClearSessionCookie() {
  return 'sb_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
}
