/**
 * PPTBench Shared Auth Client (modeled on AppBench / ScreenBench).
 * Mounts the full-screen split-panel auth modal & account dropdown menu
 * cleanly across both the Landing Page (/) and the Studio Workbench (/studio/).
 */

const LOGO_SVG = `<svg viewBox="0 0 100 100" fill="none" aria-hidden="true">
  <path d="M9.0 85.5 C5.6 56.0 19.4 18.6 50.6 10.3 L50.6 34.4 C29.8 43.7 13.2 62.9 9.0 85.5 Z" fill="currentColor"/>
  <path d="M9.4 88.6 C16.4 58.8 43.9 35.2 74.0 32.4 L77.5 56.3 C52.3 57.5 23.5 65.7 9.4 88.6 Z" fill="currentColor"/>
  <path d="M9.4 89.7 C28.9 65.7 61.5 59.4 90.8 60.1 L91.0 89.7 L9.4 89.7 Z" fill="currentColor"/>
</svg>`;

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

let mounted = false;
let authConfig = null;
let sbClient = null;
let currentUser = null;
let authToken = '';
let viewMode = 'login'; // login | register
let loginMethod = 'otp'; // otp | password
let customCopy = { titleZh: '', titleEn: '', subZh: '', subEn: '' };
let otpState = { challengeToken: '', email: '', cooldownUntil: 0, timer: null };
let opts = {};

function isEn() {
  try {
    return (typeof opts.getLang === 'function' ? opts.getLang() : localStorage.getItem('slidebench-lang')) === 'en';
  } catch {
    return false;
  }
}

function notify(msg) {
  if (typeof opts.toast === 'function') opts.toast(msg);
}

function ensureModalDom() {
  if (mounted || document.getElementById('sbAuthModal')) {
    mounted = true;
    return;
  }
  const wrap = document.createElement('div');
  wrap.id = 'sbAuthModal';
  wrap.className = 'sb-auth-overlay';
  wrap.hidden = true;
  wrap.innerHTML = `
  <div class="sb-auth-split" role="dialog" aria-modal="true" aria-labelledby="sbAuthTitle">
    <aside class="sb-auth-hero" aria-hidden="true">
      <div class="sb-auth-hero-glow"></div>
      <div class="sb-auth-hero-grid"></div>
      <div class="sb-auth-hero-inner">
        <div class="sb-auth-hero-brand">
          <span class="sb-auth-hero-mark">${LOGO_SVG}</span>
          <b>PPTBench</b>
        </div>

        <div class="sb-auth-hero-body">
          <div class="sb-auth-hero-eyebrow" id="sbAuthEyebrow">THE PPT WORKBENCH FOR THE AI ERA</div>
          <h2 class="sb-auth-hero-title" id="sbAuthHeroTitle">让下一场演讲<br>从好版式开始</h2>
          <p class="sb-auth-hero-desc" id="sbAuthHeroDesc">把 24 套出版级双语演示系统交给 AI<br>从视觉选型、在线改字，到一键导出原生可编辑 PPTX</p>

          <div class="sb-auth-hero-cards">
            <div class="sb-auth-hero-card">
              <div class="sb-auth-hc-top"><span>01 / SLIDE SYSTEMS</span><i>↗</i></div>
              <b id="sbAuthCard1T">24 套双语风格库</b>
              <p id="sbAuthCard1D">406 页商业汇报、年报、路演与互动课堂</p>
            </div>
            <div class="sb-auth-hero-card">
              <div class="sb-auth-hc-top"><span>02 / AI WORKBENCH</span><i>↗</i></div>
              <b id="sbAuthCard2T">MCP &amp; 原生 PPTX</b>
              <p id="sbAuthCard2D">直连 Claude / Cursor / Codex，画布改字与批注</p>
            </div>
          </div>

          <div class="sb-auth-hero-trust" id="sbAuthTrust">✓ 3 套免费源码 · MCP 本地工作台 · 原生可编辑 PowerPoint</div>
        </div>

        <div class="sb-auth-hero-foot">© 2026 PPTBench</div>
      </div>
    </aside>

    <section class="sb-auth-pane">
      <div class="sb-auth-pane-top">
        <div class="sb-auth-mobile-brand">${LOGO_SVG}<b>PPTBench</b></div>
        <button class="sb-auth-back" id="sbAuthClose" type="button"><span id="sbAuthBackLbl">返回</span> ↗</button>
      </div>

      <div class="sb-auth-form-wrap">
        <div class="sb-auth-kicker"><i></i><span id="sbAuthKicker">欢迎回来</span></div>
        <h2 class="sb-auth-title" id="sbAuthTitle">登录 PPTBench</h2>
        <p class="sb-auth-sub" id="sbAuthSub">继续使用你的双语 PPT 模板与工作台项目。</p>

        <div class="sb-oauth-stack">
          <button class="sb-oauth-btn" id="sbGoogleBtn" type="button">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.54-5.17 3.54-8.87Z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.27v3.1A12 12 0 0 0 12 24Z"/><path fill="#FBBC05" d="M5.28 14.29A7.18 7.18 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.61H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l4.01-3.1Z"/><path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75Z"/></svg>
            <span id="sbGoogleLbl">使用 Google 账号登录</span>
          </button>
          <button class="sb-oauth-btn" id="sbGithubBtn" type="button" hidden>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 .5A11.5 11.5 0 0 0 8.36 22.9c.58.11.79-.25.79-.56v-2.16c-3.21.7-3.89-1.36-3.89-1.36-.53-1.33-1.29-1.69-1.29-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.56-.29-5.26-1.28-5.26-5.71 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.77.11 3.06.74.81 1.19 1.84 1.19 3.1 0 4.44-2.7 5.42-5.28 5.7.42.36.79 1.06.79 2.14v3.18c0 .31.21.68.8.56A11.5 11.5 0 0 0 12 .5Z"/></svg>
            <span>Continue with GitHub</span>
          </button>
        </div>

        <div class="sb-auth-divider"><span id="sbAuthDivLbl">或用邮箱</span></div>

        <form class="sb-auth-form" id="sbEmailForm" novalidate>
          <div class="sb-auth-field">
            <label for="sbAuthEmail" id="sbAuthEmailLbl">邮箱</label>
            <input id="sbAuthEmail" type="email" required placeholder="name@example.com" autocomplete="email">
          </div>

          <div class="sb-auth-field" id="sbAuthOtpField">
            <label for="sbAuthOtp" id="sbAuthOtpLbl">验证码</label>
            <div class="sb-auth-code-row">
              <input id="sbAuthOtp" type="text" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="输入 6 位验证码">
              <button type="button" id="sbAuthSendBtn" class="sb-auth-send">获取验证码</button>
            </div>
          </div>

          <div class="sb-auth-field" id="sbAuthPassField" hidden>
            <label for="sbAuthPass" id="sbAuthPassLbl">密码</label>
            <input id="sbAuthPass" type="password" autocomplete="current-password" placeholder="输入登录密码">
          </div>

          <div class="sb-auth-field" id="sbAuthPass2Field" hidden>
            <label for="sbAuthPass2" id="sbAuthPass2Lbl">确认密码</label>
            <input id="sbAuthPass2" type="password" autocomplete="new-password" placeholder="请再次输入密码">
          </div>

          <div class="sb-auth-field" id="sbAuthRoleField" hidden>
            <label for="sbAuthRole" id="sbAuthRoleLbl">你的角色（选填）</label>
            <select id="sbAuthRole">
              <option value="">请选择</option>
              <option value="founder">创始人 / 独立开发者</option>
              <option value="pm">产品 / 运营</option>
              <option value="designer">设计师</option>
              <option value="engineer">工程师</option>
              <option value="educator">教师 / 讲师</option>
            </select>
          </div>

          <div class="sb-auth-msg" id="sbAuthMsg" hidden></div>

          <button type="submit" id="sbAuthSubmit" class="sb-auth-submit">登录 →</button>

          <div class="sb-auth-switch">
            <button type="button" class="sb-auth-link" id="sbAuthMethodBtn">用密码登录</button>
            <button type="button" class="sb-auth-link sb-auth-mode-btn" id="sbAuthModeBtn">没有账号？注册</button>
          </div>
        </form>
      </div>

      <div class="sb-auth-pane-foot">
        <span id="sbAuthFootTxt">选风格，交给 AI，交付可编辑 PPT。</span>
      </div>
    </section>
  </div>`;
  document.body.appendChild(wrap);
  mounted = true;
  bindModalEvents();
}

function setMsg(text, tone = '', devCode = '') {
  const el = document.getElementById('sbAuthMsg');
  if (!el) return;
  if (!text) {
    el.hidden = true;
    el.innerHTML = '';
    el.className = 'sb-auth-msg';
    return;
  }
  el.hidden = false;
  el.className = `sb-auth-msg${tone ? ` is-${tone}` : ''}`;
  if (devCode) {
    el.innerHTML = `<span>${esc(text)}</span><button type="button" class="sb-auth-autofill" data-fill="${esc(devCode)}">${isEn() ? 'Fill' : '填入'} ${esc(devCode)}</button>`;
    el.querySelector('.sb-auth-autofill')?.addEventListener('click', () => {
      const inp = document.getElementById('sbAuthOtp');
      if (inp) {
        inp.value = devCode;
        inp.focus();
      }
    });
  } else {
    el.textContent = text;
  }
}

function updateSendBtn() {
  const btn = document.getElementById('sbAuthSendBtn');
  if (!btn) return;
  const en = isEn();
  const left = Math.max(0, Math.ceil((otpState.cooldownUntil - Date.now()) / 1000));
  if (left > 0) {
    btn.disabled = true;
    btn.textContent = `${left}s`;
  } else {
    btn.disabled = false;
    btn.textContent = otpState.challengeToken
      ? (en ? 'Resend' : '重新发送')
      : (en ? 'Send code' : '获取验证码');
  }
}

function startCooldown(sec = 60) {
  otpState.cooldownUntil = Date.now() + sec * 1000;
  clearInterval(otpState.timer);
  updateSendBtn();
  otpState.timer = setInterval(() => {
    if (Date.now() >= otpState.cooldownUntil) {
      clearInterval(otpState.timer);
      otpState.timer = null;
    }
    updateSendBtn();
  }, 500);
}

function renderModalMode() {
  const en = isEn();
  const isReg = viewMode === 'register';
  const isPwd = !isReg && loginMethod === 'password';

  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const setHtml = (id, v) => { const el = document.getElementById(id); if (el) el.innerHTML = v; };

  setHtml('sbAuthHeroTitle', en ? 'Ship sharper decks<br>from slide one' : '让下一场演讲<br>从好版式开始');
  setHtml('sbAuthHeroDesc', en
    ? 'Hand 24 bilingual HTML presentation systems to your AI.<br>Edit inline, annotate with C, and export native PPTX.'
    : '把 24 套出版级双语演示系统交给 AI<br>从视觉选型、在线改字，到一键导出原生可编辑 PPTX');
  setText('sbAuthCard1T', en ? '24 Bilingual Systems' : '24 套双语风格库');
  setText('sbAuthCard1D', en ? '406 slides across reports, pitches & lessons' : '406 页商业汇报、年报、路演与互动课堂');
  setText('sbAuthCard2T', en ? 'MCP & Native PPTX' : 'MCP & 原生 PPTX');
  setText('sbAuthCard2D', en ? 'Works with Claude, Cursor & Codex' : '直连 Claude / Cursor / Codex，画布改字与批注');
  setText('sbAuthTrust', en ? '✓ 3 free systems · Local MCP workbench · Native editable PPTX' : '✓ 3 套免费源码 · MCP 本地工作台 · 原生可编辑 PowerPoint');
  setText('sbAuthBackLbl', en ? 'Back' : '返回');

  setText('sbAuthKicker', isReg ? (en ? 'Get started' : '开始使用') : (en ? 'Welcome back' : '欢迎回来'));
  if (!isReg && (customCopy.titleZh || customCopy.titleEn)) {
    setText('sbAuthTitle', en ? (customCopy.titleEn || 'Sign in to PPTBench') : (customCopy.titleZh || '登录 PPTBench'));
  } else {
    setText('sbAuthTitle', isReg
      ? (en ? 'Create your account' : '创建 PPTBench 账号')
      : (en ? 'Sign in to PPTBench' : '登录 PPTBench'));
  }
  if (!isReg && (customCopy.subZh || customCopy.subEn)) {
    setText('sbAuthSub', en ? customCopy.subEn : customCopy.subZh);
  } else {
    setText('sbAuthSub', isReg
      ? (en ? 'Free access to 3 bilingual systems, online editor & MCP.' : '免费注册即享 3 套双语风格、在线改字批注与 MCP 工作台。')
      : (en ? 'Continue with your bilingual slide systems and projects.' : '继续使用你的双语 PPT 模板与工作台项目。'));
  }

  setText('sbGoogleLbl', isReg
    ? (en ? 'Sign up with Google' : '使用 Google 账号注册')
    : (en ? 'Continue with Google' : '使用 Google 账号登录'));
  setText('sbAuthDivLbl', en ? 'or with email' : '或用邮箱');
  setText('sbAuthEmailLbl', en ? 'Email' : '邮箱');
  setText('sbAuthOtpLbl', en ? 'Verification code' : '验证码');
  const otpInp = document.getElementById('sbAuthOtp');
  if (otpInp) otpInp.placeholder = en ? '6-digit code' : '输入 6 位验证码';

  const otpField = document.getElementById('sbAuthOtpField');
  if (otpField) otpField.hidden = isPwd;

  const passField = document.getElementById('sbAuthPassField');
  if (passField) passField.hidden = !isReg && !isPwd;
  setText('sbAuthPassLbl', isReg ? (en ? 'Password (min 8 chars)' : '设置密码（至少 8 位）') : (en ? 'Password' : '密码'));
  const passInp = document.getElementById('sbAuthPass');
  if (passInp) {
    passInp.placeholder = isReg ? (en ? 'At least 8 characters' : '请设置至少 8 位密码') : (en ? 'Enter password' : '输入登录密码');
    passInp.autocomplete = isReg ? 'new-password' : 'current-password';
  }

  const pass2Field = document.getElementById('sbAuthPass2Field');
  if (pass2Field) pass2Field.hidden = !isReg;
  setText('sbAuthPass2Lbl', en ? 'Confirm password' : '确认密码');
  const pass2Inp = document.getElementById('sbAuthPass2');
  if (pass2Inp) pass2Inp.placeholder = en ? 'Re-enter password' : '请再次输入密码';

  const roleField = document.getElementById('sbAuthRoleField');
  if (roleField) roleField.hidden = !isReg;
  setText('sbAuthRoleLbl', en ? 'Role (optional)' : '你的角色（选填）');
  const sel = document.getElementById('sbAuthRole');
  if (sel && sel.options.length >= 6) {
    const labels = en
      ? ['Select role', 'Founder / Indie Hacker', 'Product / Ops', 'Designer', 'Engineer', 'Educator']
      : ['请选择', '创始人 / 独立开发者', '产品 / 运营', '设计师', '工程师', '教师 / 讲师'];
    labels.forEach((l, i) => { sel.options[i].textContent = l; });
  }

  setText('sbAuthSubmit', isReg ? (en ? 'Sign up & start →' : '注册并开始 →') : (en ? 'Sign in →' : '登录 →'));
  const methodBtn = document.getElementById('sbAuthMethodBtn');
  if (methodBtn) {
    methodBtn.hidden = isReg;
    methodBtn.textContent = isPwd ? (en ? 'Sign in with email code' : '用验证码登录') : (en ? 'Sign in with password' : '用密码登录');
  }
  const modeBtn = document.getElementById('sbAuthModeBtn');
  if (modeBtn) {
    modeBtn.textContent = isReg ? (en ? 'Have an account? Sign in' : '已有账号？登录') : (en ? 'No account? Sign up' : '没有账号？注册');
  }
  setText('sbAuthFootTxt', en ? 'Pick a style. Generate with AI. Ship editable decks.' : '选风格，交给 AI，交付可编辑 PPT。');

  const ghBtn = document.getElementById('sbGithubBtn');
  if (ghBtn) ghBtn.hidden = !authConfig?.providers?.github;
  updateSendBtn();
}

async function ensureSupabase() {
  if (sbClient) return sbClient;
  if (!authConfig) {
    authConfig = await fetch('/api/auth/config').then((r) => r.json()).catch(() => null);
  }
  if (!authConfig?.supabase?.enabled) return null;
  try {
    const mod = await import('/supabase.min.js');
    if (!mod?.createClient) return null;
    sbClient = mod.createClient(authConfig.supabase.url, authConfig.supabase.anonKey, {
      auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
    return sbClient;
  } catch {
    return null;
  }
}

async function startOAuth(provider) {
  const en = isEn();
  const sb = await ensureSupabase();
  if (!sb) {
    setMsg(
      en
        ? 'Configure SUPABASE_URL & SUPABASE_ANON_KEY in .env.local to enable Google OAuth. You can sign in right now with Email Code or Password below.'
        : '在 .env.local 中配置 SUPABASE_URL 与 SUPABASE_ANON_KEY 即可启用 Google 登录；当前可直接用下方邮箱验证码或密码登录。',
      'warn',
    );
    return;
  }
  setMsg(en ? `Redirecting to ${provider}…` : `正在跳转到 ${provider === 'google' ? 'Google' : 'GitHub'} 登录…`);
  const { error } = await sb.auth.signInWithOAuth({
    provider,
    options: { redirectTo: location.origin + location.pathname },
  });
  if (error) setMsg(error.message, 'warn');
}

async function requestOtp() {
  const en = isEn();
  const email = (document.getElementById('sbAuthEmail')?.value || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    setMsg(en ? 'Please enter a valid email address.' : '请输入有效的邮箱地址。', 'warn');
    document.getElementById('sbAuthEmail')?.focus();
    return;
  }
  const btn = document.getElementById('sbAuthSendBtn');
  if (btn?.disabled) return;
  if (btn) { btn.disabled = true; btn.textContent = en ? 'Sending…' : '发送中…'; }
  setMsg(en ? 'Sending 6-digit code…' : '正在发送 6 位验证码…');

  try {
    const r = await fetch('/api/auth/email-otp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'send', email, lang: en ? 'en' : 'zh' }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d?.ok) {
      if (r.status === 429 && d?.retryAfterSec) startCooldown(d.retryAfterSec);
      else updateSendBtn();
      setMsg(d?.error || (en ? 'Failed to send code.' : '验证码发送失败。'), 'warn');
      return;
    }
    otpState.challengeToken = d.challengeToken;
    otpState.email = email;
    startCooldown(Number(d.cooldownSec) || 60);
    if (d.devCode) {
      setMsg(
        en ? `Local test code for ${email}:` : `本地模式验证码（${email}）：`,
        'ok',
        d.devCode,
      );
    } else {
      setMsg(
        en ? `6-digit code sent to ${email} (valid 10 min).` : `6 位验证码已发送至 ${email}（10 分钟内有效）。`,
        'ok',
      );
    }
    document.getElementById('sbAuthOtp')?.focus();
  } catch {
    updateSendBtn();
    setMsg(en ? 'Network error.' : '网络异常，请重试。', 'warn');
  }
}

async function handleSubmit(e) {
  e.preventDefault();
  const en = isEn();
  const email = (document.getElementById('sbAuthEmail')?.value || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    setMsg(en ? 'Please enter a valid email address.' : '请输入有效的邮箱地址。', 'warn');
    document.getElementById('sbAuthEmail')?.focus();
    return;
  }

  const submitBtn = document.getElementById('sbAuthSubmit');
  const isReg = viewMode === 'register';
  const isPwd = !isReg && loginMethod === 'password';

  // Flow A: Password Login
  if (isPwd) {
    const password = document.getElementById('sbAuthPass')?.value || '';
    if (!password) {
      setMsg(en ? 'Please enter your password.' : '请输入登录密码。', 'warn');
      document.getElementById('sbAuthPass')?.focus();
      return;
    }
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = en ? 'Signing in…' : '登录中…'; }
    try {
      const r = await fetch('/api/auth/password-login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password, lang: en ? 'en' : 'zh' }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d?.ok) {
        setMsg(d?.error || (en ? 'Invalid email or password.' : '邮箱或密码不正确。'), 'warn');
        return;
      }
      await applyLoginResult(d);
      closeAuthModal();
      notify(en ? 'Signed in ✓' : '登录成功 ✓');
    } finally {
      if (submitBtn) { submitBtn.disabled = false; renderModalMode(); }
    }
    return;
  }

  // Flow B & C: 6-Digit Email OTP Login / Register
  if (!otpState.challengeToken || otpState.email !== email) {
    setMsg(en ? 'Please click "Send code" first.' : '请先点击右侧「获取验证码」。', 'warn');
    document.getElementById('sbAuthSendBtn')?.focus();
    return;
  }
  const code = (document.getElementById('sbAuthOtp')?.value || '').replace(/\D+/g, '').slice(0, 6);
  if (!/^\d{6}$/.test(code)) {
    setMsg(en ? 'Please enter the 6-digit code.' : '请输入 6 位数字验证码。', 'warn');
    document.getElementById('sbAuthOtp')?.focus();
    return;
  }
  const password = isReg ? (document.getElementById('sbAuthPass')?.value || '') : '';
  const pass2 = isReg ? (document.getElementById('sbAuthPass2')?.value || '') : '';
  if (isReg && password.length < 8) {
    setMsg(en ? 'Password must be at least 8 characters.' : '请设置至少 8 位登录密码。', 'warn');
    document.getElementById('sbAuthPass')?.focus();
    return;
  }
  if (isReg && password !== pass2) {
    setMsg(en ? 'Passwords do not match.' : '两次输入的密码不一致。', 'warn');
    document.getElementById('sbAuthPass2')?.focus();
    return;
  }
  const role = isReg ? (document.getElementById('sbAuthRole')?.value || '') : '';

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = isReg ? (en ? 'Creating…' : '注册中…') : (en ? 'Signing in…' : '验证登录中…');
  }
  try {
    const r = await fetch('/api/auth/email-otp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'verify',
        mode: isReg ? 'register' : 'login',
        email,
        code,
        password,
        role,
        challengeToken: otpState.challengeToken,
        lang: en ? 'en' : 'zh',
      }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d?.ok) {
      setMsg(d?.error || (en ? 'Verification failed.' : '验证码校验失败。'), 'warn');
      return;
    }
    await applyLoginResult(d);
    otpState.challengeToken = '';
    otpState.email = '';
    closeAuthModal();
    notify(isReg ? (en ? 'Welcome to PPTBench ✓' : '注册成功，欢迎使用 PPTBench ✓') : (en ? 'Signed in ✓' : '登录成功 ✓'));
  } finally {
    if (submitBtn) { submitBtn.disabled = false; renderModalMode(); }
  }
}

async function applyLoginResult(data) {
  if (data.mode === 'supabase' && data.session?.access_token) {
    const sb = await ensureSupabase();
    if (sb) {
      await sb.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });
    }
    authToken = data.session.access_token;
  } else if (data.token) {
    authToken = data.token;
  }
  currentUser = data.user || null;
  renderAuthMounts();
  if (typeof opts.onUserChange === 'function') opts.onUserChange(currentUser);
}

function bindModalEvents() {
  document.getElementById('sbAuthClose')?.addEventListener('click', closeAuthModal);
  document.getElementById('sbGoogleBtn')?.addEventListener('click', () => startOAuth('google'));
  document.getElementById('sbGithubBtn')?.addEventListener('click', () => startOAuth('github'));
  document.getElementById('sbAuthSendBtn')?.addEventListener('click', requestOtp);
  document.getElementById('sbEmailForm')?.addEventListener('submit', handleSubmit);
  document.getElementById('sbAuthMethodBtn')?.addEventListener('click', () => {
    loginMethod = loginMethod === 'otp' ? 'password' : 'otp';
    setMsg('');
    renderModalMode();
  });
  document.getElementById('sbAuthModeBtn')?.addEventListener('click', () => {
    viewMode = viewMode === 'login' ? 'register' : 'login';
    if (viewMode === 'register') loginMethod = 'otp';
    setMsg('');
    renderModalMode();
  });
  document.getElementById('sbAuthOtp')?.addEventListener('input', (e) => {
    e.target.value = String(e.target.value || '').replace(/\D+/g, '').slice(0, 6);
  });
  document.addEventListener('keydown', (e) => {
    const m = document.getElementById('sbAuthModal');
    if (e.key === 'Escape' && m && !m.hidden) closeAuthModal();
  });
}

export function openAuthModal({ mode = 'login', titleZh = '', titleEn = '', subZh = '', subEn = '' } = {}) {
  ensureModalDom();
  viewMode = mode === 'register' ? 'register' : 'login';
  loginMethod = 'otp';
  customCopy = { titleZh, titleEn, subZh, subEn };
  setMsg('');
  renderModalMode();
  const m = document.getElementById('sbAuthModal');
  if (m) m.hidden = false;
  document.querySelectorAll('.sb-auth-menu').forEach((el) => { el.hidden = true; });
  setTimeout(() => document.getElementById('sbAuthEmail')?.focus(), 40);
}

export function closeAuthModal() {
  const m = document.getElementById('sbAuthModal');
  if (m) m.hidden = true;
}

export async function signOut() {
  const en = isEn();
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
    if (sbClient) await sbClient.auth.signOut();
  } catch {}
  currentUser = null;
  authToken = '';
  renderAuthMounts();
  if (typeof opts.onUserChange === 'function') opts.onUserChange(null);
  notify(en ? 'Signed out' : '已退出登录');
}

export function getCurrentUser() {
  return currentUser;
}

export function renderAuthMounts() {
  const en = isEn();
  document.querySelectorAll('[data-auth-mount]').forEach((host) => {
    const variant = host.dataset.authMount || 'studio';
    const isLanding = variant === 'landing';

    if (!currentUser) {
      host.innerHTML = `<button type="button" class="sb-auth-btn${isLanding ? ' is-landing' : ''}" data-auth-open>${en ? 'Sign in' : '登录'}</button>`;
      host.querySelector('[data-auth-open]')?.addEventListener('click', () => openAuthModal({ mode: 'login' }));
      return;
    }

    const name = currentUser.name || (currentUser.email || 'User').split('@')[0];
    const initial = name.slice(0, 1).toUpperCase();
    const isPro = Boolean(currentUser.proUnlocked || currentUser.tier === 'pro');
    const av = currentUser.avatar
      ? `<img class="sb-auth-avatar" src="${esc(currentUser.avatar)}" referrerpolicy="no-referrer" alt="">`
      : `<span class="sb-auth-avatar">${esc(initial)}</span>`;

    host.innerHTML = `
      <div class="sb-auth-wrap">
        <button type="button" class="sb-auth-btn is-user" data-auth-toggle title="${esc(currentUser.email || name)}">
          ${av}
          <span class="sb-auth-uname">${esc(name)}</span>
          ${isPro ? '<span class="sb-auth-tier is-pro">PRO</span>' : ''}
          <svg class="sb-auth-chev" viewBox="0 0 16 16"><path d="M4.5 6.5 8 10l3.5-3.5"/></svg>
        </button>
        <div class="sb-auth-menu" hidden>
          <div class="sb-auth-menu-head">
            <div class="sb-auth-menu-row">
              <b>${esc(name)}</b>
              <span class="sb-auth-tier${isPro ? ' is-pro' : ''}">${isPro ? 'PRO' : 'FREE'}</span>
            </div>
            <span class="sb-auth-menu-email">${esc(currentUser.email || '')}</span>
          </div>
          <button type="button" data-act="projects">
            <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="14" rx="2.5"/><path d="M8 21h8M12 18v3"/></svg>
            <span>${en ? 'My Projects' : '我的项目'}</span>
          </button>
          <button type="button" data-act="agent">
            <svg viewBox="0 0 24 24"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>
            <span>${en ? 'AI / MCP Setup' : 'AI / MCP 接入'}</span>
          </button>
          ${!isPro ? `<button type="button" data-act="upgrade">
            <svg viewBox="0 0 24 24"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/></svg>
            <span>${en ? 'Upgrade Pro · $14.9' : '升级 Pro · ¥99'}</span>
          </button>` : ''}
          ${isPro && currentUser.licenseKey ? `<button type="button" data-act="copykey">
            <svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="m11 12 8.5-8.5M16 7l2.5 2.5"/></svg>
            <span>${en ? 'Copy License Key' : '复制 Pro 授权码'}</span>
          </button>` : ''}
          <div class="sb-auth-menu-sep"></div>
          <button type="button" class="is-danger" data-act="logout">
            <svg viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            <span>${en ? 'Sign out' : '退出登录'}</span>
          </button>
        </div>
      </div>`;

    const menu = host.querySelector('.sb-auth-menu');
    host.querySelector('[data-auth-toggle]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const wasHidden = menu.hidden;
      document.querySelectorAll('.sb-auth-menu').forEach((el) => { el.hidden = true; });
      menu.hidden = !wasHidden;
    });
    menu?.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      menu.hidden = true;
      const act = btn.dataset.act;
      if (act === 'projects') {
        if (typeof opts.onProjectsClick === 'function') opts.onProjectsClick();
        else location.href = '/studio/#project';
      } else if (act === 'agent') {
        if (typeof opts.onAgentClick === 'function') opts.onAgentClick();
        else location.href = '/studio/#agent';
      } else if (act === 'upgrade') {
        if (typeof opts.onUpgradeClick === 'function') opts.onUpgradeClick();
        else location.href = '/studio/#pro';
      } else if (act === 'copykey' && currentUser?.licenseKey) {
        try { await navigator.clipboard.writeText(currentUser.licenseKey); } catch {}
        notify(en ? 'License key copied ✓' : '已复制 Pro 授权码 ✓');
      } else if (act === 'logout') {
        await signOut();
      }
    });
  });
}

export async function refreshAuthSession() {
  try {
    const hdrs = authToken ? { authorization: `Bearer ${authToken}` } : {};
    const r = await fetch('/api/auth/me', { headers: hdrs });
    const d = await r.json().catch(() => null);
    if (r.ok && d?.authenticated && d.user) {
      currentUser = d.user;
    } else if (!authToken) {
      currentUser = null;
    }
  } catch {}
  renderAuthMounts();
  if (typeof opts.onUserChange === 'function') opts.onUserChange(currentUser);
  return currentUser;
}

export async function initPPTBenchAuth(options = {}) {
  opts = options || {};
  ensureModalDom();
  renderAuthMounts();

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.sb-auth-wrap')) {
      document.querySelectorAll('.sb-auth-menu').forEach((el) => { el.hidden = true; });
    }
  });

  authConfig = await fetch('/api/auth/config').then((r) => r.json()).catch(() => null);

  // If Supabase OAuth returned a session in URL or storage, hydrate it cleanly
  if (authConfig?.supabase?.enabled) {
    const sb = await ensureSupabase();
    if (sb) {
      const { data } = await sb.auth.getSession();
      if (data?.session?.access_token) {
        authToken = data.session.access_token;
      }
      sb.auth.onAuthStateChange((_ev, sess) => {
        authToken = sess?.access_token || '';
        refreshAuthSession();
      });
    }
  }

  await refreshAuthSession();

  // Support #login or ?login=1 direct entry
  const params = new URLSearchParams(location.search);
  if (location.hash === '#login' || params.get('login') === '1') {
    if (!currentUser) openAuthModal({ mode: 'login' });
  } else if (location.hash === '#signup' || params.get('signup') === '1') {
    if (!currentUser) openAuthModal({ mode: 'register' });
  }

  return {
    openAuthModal,
    closeAuthModal,
    refreshAuthSession,
    refreshLang: () => { renderAuthMounts(); renderModalMode(); },
    getCurrentUser,
    getAuthHeaders: () => (authToken ? { authorization: `Bearer ${authToken}` } : {}),
    signOut,
  };
}
