import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import {
  ROOT,
  WORKBENCH_DIR,
  TEMPLATES_DIR,
  PREVIEWS_DIR,
  DATA_DIR,
  getProDir,
  resolveTemplateDeckFile,
  resolveTemplateAssetDir,
  listTemplates,
  getTemplateDetail,
  buildTemplateCode,
  buildTemplatePrompt,
} from './catalog.js';
import { injectDeckEnglishRuntime } from './i18n.js';
import {
  PROJECTS_DIR,
  listProjects,
  getProject,
  getActiveProjectId,
  setActiveProjectId,
  createProject,
  importHtmlToProject,
  saveProjectSlide,
  addProjectSlide,
  deleteProjectSlide,
  reorderProjectSlides,
  updateProjectMeta,
  deleteProject,
  saveProjectAsset,
  listProjectFeedback,
  addProjectFeedback,
  resolveProjectFeedback,
  deleteProjectFeedback,
  renderProjectDeckHtml,
  renderProjectOfflineHtml,
  onProjectChange,
  emitProjectChange,
} from './projects.js';
import {
  getCheckoutConfig,
  getLicenseState,
  createCheckoutOrder,
  reconcileOrderStatus,
  markOrderPaid,
  activateProLicense,
  revokeProLicense,
  handleWechatWebhook,
  handleWaffoWebhook,
} from './payment.js';
import { getAgentConfigSnippets } from './setup.js';
import {
  getAuthConfig,
  handleEmailOtpAction,
  handlePasswordLogin,
  getSessionUser,
  logoutSession,
  buildSessionCookie,
  buildClearSessionCookie,
} from './auth.js';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.zip': 'application/zip',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.md': 'text/markdown; charset=utf-8',
};

const pptxInflight = new Map();

function ensurePptxFile(id, { fresh = false, mode = 'editable', lang = 'zh', serverOrigin = 'http://127.0.0.1:4320' } = {}) {
  const safeId = path.basename(String(id || ''));
  const safeMode = mode === 'image' ? 'image' : 'editable';
  const safeLang = lang === 'en' ? 'en' : 'zh';
  const suffix = safeMode === 'image' ? '-visual' : `-${safeLang}-editable`;
  const cachePath = path.join(DATA_DIR, 'pptx', `${safeId}${suffix}.pptx`);
  const inflightKey = `${safeId}:${safeMode}:${safeLang}`;
  if (!fresh && fs.existsSync(cachePath) && fs.statSync(cachePath).size > 4096) {
    return Promise.resolve(cachePath);
  }
  if (pptxInflight.has(inflightKey)) {
    return pptxInflight.get(inflightKey);
  }
  const scriptPath = path.join(ROOT, 'scripts', 'export-pptx.py');
  const p = new Promise((resolve, reject) => {
    execFile(
      'python3',
      [scriptPath, safeId, '--mode', safeMode, '--lang', safeLang, '--server', serverOrigin, '--out', cachePath],
      { timeout: 150000 },
      (err, _stdout, stderr) => {
        pptxInflight.delete(inflightKey);
        if (err) {
          reject(new Error(stderr?.trim() || err.message));
          return;
        }
        if (!fs.existsSync(cachePath)) {
          reject(new Error('PPTX output file not created'));
          return;
        }
        resolve(cachePath);
      },
    );
  });
  pptxInflight.set(inflightKey, p);
  return p;
}

function buildProjectPptxFile(projectId, serverOrigin) {
  const safeId = path.basename(String(projectId || ''));
  const outPath = path.join(DATA_DIR, 'pptx', `project-${safeId}.pptx`);
  const scriptPath = path.join(ROOT, 'scripts', 'export-pptx.py');
  return new Promise((resolve, reject) => {
    execFile(
      'python3',
      [scriptPath, '--project', safeId, '--server', serverOrigin, '--out', outPath],
      { timeout: 150000 },
      (err, _stdout, stderr) => {
        if (err) {
          reject(new Error(stderr?.trim() || err.message));
          return;
        }
        if (!fs.existsSync(outPath)) {
          reject(new Error('Project PPTX not created'));
          return;
        }
        resolve(outPath);
      },
    );
  });
}

function readLikes() {
  const file = path.join(DATA_DIR, 'likes.json');
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch {
    return {};
  }
}

function writeLikes(data) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(path.join(DATA_DIR, 'likes.json'), JSON.stringify(data, null, 2));
}

function resolveContained(baseDir, relPath) {
  const clean = decodeURIComponent(relPath).replace(/^\/+/, '');
  const full = path.resolve(baseDir, clean);
  const realBase = path.resolve(baseDir);
  if (full !== realBase && !full.startsWith(realBase + path.sep)) return null;
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
  return full;
}

function serveFile(res, filePath, { cache = 'no-cache', downloadName = '', cors = false } = {}) {
  const ext = path.extname(filePath).toLowerCase();
  const stat = fs.statSync(filePath);
  const headers = {
    'content-type': MIME[ext] || 'application/octet-stream',
    'content-length': stat.size,
    'cache-control': cache,
    'x-content-type-options': 'nosniff',
  };
  if (cors) {
    headers['access-control-allow-origin'] = '*';
    headers['access-control-allow-private-network'] = 'true';
    headers['cross-origin-resource-policy'] = 'cross-origin';
  }
  if (downloadName) {
    headers['content-disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`;
  }
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
}

function sendJson(res, status, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let len = 0;
    req.on('data', (c) => {
      len += c.length;
      if (len > maxBytes) {
        req.destroy();
        reject(new Error('Body too large'));
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8') || '{}'));
      } catch (e) {
        reject(e);
      }
    });
    req.on('error', reject);
  });
}

export function startServer({ port = 4320, host = '127.0.0.1' } = {}) {
  const serverOrigin = `http://${host}:${port}`;
  const publicOrigin = (process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '') || serverOrigin;

  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url || '/', serverOrigin);
    const p = decodeURIComponent(u.pathname);

    try {
      // ================================================================
      // 1. LIVE BILINGUAL TEMPLATE PLAYER: GET /play/:id?lang=zh|en
      // ================================================================
      const playM = p.match(/^\/play\/([a-z0-9_-]+)$/i);
      if (playM && req.method === 'GET') {
        const lang = u.searchParams.get('lang') === 'en' ? 'en' : 'zh';
        const detail = getTemplateDetail(playM[1], { lang });
        if (!detail) {
          res.writeHead(404); res.end('Template not found'); return;
        }
        const htmlFile = resolveTemplateDeckFile(detail);
        let html = fs.readFileSync(htmlFile, 'utf-8');
        if (lang === 'en') {
          html = injectDeckEnglishRuntime(html, detail.id);
        }
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        res.end(html);
        return;
      }

      // ================================================================
      // 2. CATALOG, CODE COPY & PROMPT APIs
      // ================================================================
      if (p === '/api/templates' && req.method === 'GET') {
        const lang = u.searchParams.get('lang') === 'en' ? 'en' : 'zh';
        const templates = listTemplates({ lang });
        const likes = readLikes();
        const categories = [...new Set(templates.map((t) => t.category))];
        const license = getLicenseState();
        sendJson(res, 200, {
          lang,
          total: templates.length,
          flagshipCount: templates.filter((t) => t.collection === 'flagship').length,
          archiveCount: templates.filter((t) => t.collection === 'archive').length,
          freeCount: templates.filter((t) => t.tier === 'free').length,
          proCount: templates.filter((t) => t.tier === 'pro').length,
          totalSlides: templates.reduce((s, t) => s + (t.pages || 0), 0),
          categories,
          likes,
          license,
          templates,
        });
        return;
      }

      const detailM = p.match(/^\/api\/templates\/([a-z0-9_-]+)$/i);
      if (detailM && req.method === 'GET') {
        const lang = u.searchParams.get('lang') === 'en' ? 'en' : 'zh';
        const detail = getTemplateDetail(detailM[1], { lang });
        if (!detail) { sendJson(res, 404, { error: 'Template not found' }); return; }
        sendJson(res, 200, detail);
        return;
      }

      // Direct clean HTML/CSS/JS source code for AI copy
      const codeM = p.match(/^\/api\/code\/([a-z0-9_-]+)$/i);
      if (codeM && req.method === 'GET') {
        const lang = u.searchParams.get('lang') === 'en' ? 'en' : 'zh';
        const slide = Number(u.searchParams.get('slide') || '0');
        const detail = getTemplateDetail(codeM[1], { lang });
        if (!detail) { sendJson(res, 404, { error: 'Template not found' }); return; }
        const lic = getLicenseState();
        if (detail.tier === 'pro' && !lic.unlocked) {
          sendJson(res, 403, { code: 'PRO_REQUIRED', error: '该风格为 Pro 商业旗舰版，开通 Pro 即可直接复制完整源码' });
          return;
        }
        const out = buildTemplateCode(codeM[1], { lang, slideIndex: slide, assetOrigin: publicOrigin });
        sendJson(res, 200, out);
        return;
      }

      const promptM = p.match(/^\/api\/prompt\/([a-z0-9_-]+)$/i);
      if (promptM && req.method === 'GET') {
        const lang = u.searchParams.get('lang') === 'en' ? 'en' : 'zh';
        const slide = Number(u.searchParams.get('slide') || '0');
        const out = buildTemplatePrompt(promptM[1], { lang, slideIndex: slide });
        if (!out) { sendJson(res, 404, { error: 'Template not found' }); return; }
        sendJson(res, 200, out);
        return;
      }

      if (p === '/api/mcp-config' && req.method === 'GET') {
        sendJson(res, 200, { ok: true, agents: getAgentConfigSnippets(), license: getLicenseState() });
        return;
      }

      // ================================================================
      // 3. EDITABLE PPTX EXPORT (Template ZH/EN & My Projects)
      // ================================================================
      const pptxM = p.match(/^\/api\/export-pptx\/([a-z0-9_-]+)$/i);
      if (pptxM && req.method === 'GET') {
        const tid = pptxM[1];
        const lang = u.searchParams.get('lang') === 'en' ? 'en' : 'zh';
        const detail = getTemplateDetail(tid, { lang });
        if (!detail) { sendJson(res, 404, { error: 'Template not found' }); return; }
        const lic = getLicenseState();
        if (detail.tier === 'pro' && !lic.unlocked) {
          sendJson(res, 403, { code: 'PRO_REQUIRED', error: '该风格为 Pro 旗舰版，开通 Pro 后可无限次导出可编辑 PPTX' });
          return;
        }
        const fresh = u.searchParams.get('fresh') === '1';
        const mode = u.searchParams.get('mode') === 'image' ? 'image' : 'editable';
        const filePath = await ensurePptxFile(tid, { fresh, mode, lang, serverOrigin });
        const langTag = lang === 'en' ? '-EN' : '';
        const modeTag = mode === 'image' ? '-图片版' : '-可编辑';
        const safeName = `${detail.en || tid}-${detail.name || ''}${langTag}${modeTag}`.replace(/[\\/:*?"<>|]+/g, '-').replace(/-+$/, '') + '.pptx';
        serveFile(res, filePath, { cache: 'no-store', downloadName: safeName });
        return;
      }

      const projPptxM = p.match(/^\/api\/export-project-pptx\/([a-z0-9_\-\u4e00-\u9fff]+)$/i);
      if (projPptxM && req.method === 'GET') {
        const proj = getProject(projPptxM[1]);
        if (!proj) { sendJson(res, 404, { error: 'Project not found' }); return; }
        const filePath = await buildProjectPptxFile(proj.id, serverOrigin);
        const safeName = `${proj.name}-可编辑`.replace(/[\\/:*?"<>|]+/g, '-') + '.pptx';
        serveFile(res, filePath, { cache: 'no-store', downloadName: safeName });
        return;
      }

      // ================================================================
      // 4. MY PROJECTS (ONLINE WYSIWYG PPT EDITOR + AI IMPORT + FEEDBACK + SSE)
      // ================================================================
      if (p === '/api/projects/events' && req.method === 'GET') {
        res.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          'connection': 'keep-alive',
        });
        res.write(`data: ${JSON.stringify({ type: 'connected', ts: Date.now() })}\n\n`);
        const unsub = onProjectChange((evt) => {
          try { res.write(`data: ${JSON.stringify(evt)}\n\n`); } catch {}
        });
        const ping = setInterval(() => {
          try { res.write(': ping\n\n'); } catch {}
        }, 25000);
        req.on('close', () => { clearInterval(ping); unsub(); });
        return;
      }

      if (p === '/api/projects/import-html' && req.method === 'POST') {
        const body = await readJsonBody(req, 30 * 1024 * 1024);
        const proj = await importHtmlToProject({
          html: body.html || '',
          sourceUrl: body.sourceUrl || '',
          name: body.name || '',
          templateId: body.templateId || 'custom',
          lang: body.lang === 'en' ? 'en' : 'zh',
        });
        sendJson(res, 201, { ok: true, project: proj });
        return;
      }

      if (p === '/api/projects' && req.method === 'GET') {
        const projects = listProjects();
        const activeId = getActiveProjectId();
        sendJson(res, 200, { ok: true, activeId, projects });
        return;
      }

      if (p === '/api/projects' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const tid = body.templateId || 'bloom-year';
        const lang = body.lang === 'en' ? 'en' : 'zh';
        if (body.mode === 'full') {
          const tpl = getTemplateDetail(tid, { lang });
          if (!tpl) { sendJson(res, 404, { error: 'Template not found' }); return; }
          const hashPart = tpl.deckHash ? `#${tpl.deckHash}` : '';
          const sourceUrl = `${serverOrigin}/play/${encodeURIComponent(tid)}?lang=${lang}${hashPart}`;
          const proj = await importHtmlToProject({
            sourceUrl,
            name: body.name || `${tpl.name} · 我的项目`,
            templateId: tid,
            lang,
          });
          sendJson(res, 201, { ok: true, project: proj });
          return;
        }
        const proj = createProject({
          name: body.name,
          templateId: tid,
          lang,
        });
        sendJson(res, 201, { ok: true, project: proj });
        return;
      }

      const projExportHtmlM = p.match(/^\/api\/projects\/([^/]+)\/export-html$/);
      if (projExportHtmlM && req.method === 'GET') {
        const proj = getProject(projExportHtmlM[1]);
        if (!proj) { sendJson(res, 404, { error: 'Project not found' }); return; }
        const html = renderProjectOfflineHtml(proj.id);
        const safeName = `${proj.name}-离线演示`.replace(/[\\/:*?"<>|]+/g, '-') + '.html';
        res.writeHead(200, {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
          'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(safeName)}`,
        });
        res.end(html);
        return;
      }

      const projFbItemM = p.match(/^\/api\/projects\/([^/]+)\/feedback\/([^/]+)$/);
      if (projFbItemM) {
        const [, pid, fbid] = projFbItemM;
        if (req.method === 'PATCH') {
          const body = await readJsonBody(req);
          const item = resolveProjectFeedback(pid, fbid, body.status || 'resolved');
          if (!item) { sendJson(res, 404, { error: 'Feedback not found' }); return; }
          sendJson(res, 200, { ok: true, item, feedback: listProjectFeedback(pid) });
          return;
        }
        if (req.method === 'DELETE') {
          const feedback = deleteProjectFeedback(pid, fbid);
          sendJson(res, 200, { ok: true, feedback });
          return;
        }
      }

      const projFbM = p.match(/^\/api\/projects\/([^/]+)\/feedback$/);
      if (projFbM) {
        const pid = projFbM[1];
        if (req.method === 'GET') {
          sendJson(res, 200, { ok: true, feedback: listProjectFeedback(pid) });
          return;
        }
        if (req.method === 'POST') {
          const body = await readJsonBody(req);
          const item = addProjectFeedback(pid, body);
          sendJson(res, 201, { ok: true, item, feedback: listProjectFeedback(pid) });
          return;
        }
      }

      const projSlideM = p.match(/^\/api\/projects\/([^/]+)\/slides\/([^/]+)$/);
      if (projSlideM) {
        const [, pid, sid] = projSlideM;
        if (req.method === 'PUT') {
          const body = await readJsonBody(req);
          const proj = saveProjectSlide(pid, sid, { html: body.html, title: body.title });
          sendJson(res, 200, { ok: true, project: proj });
          return;
        }
        if (req.method === 'DELETE') {
          const proj = deleteProjectSlide(pid, sid);
          sendJson(res, 200, { ok: true, project: proj });
          return;
        }
      }

      const projSlidesAddM = p.match(/^\/api\/projects\/([^/]+)\/slides$/);
      if (projSlidesAddM && req.method === 'POST') {
        const body = await readJsonBody(req);
        const proj = addProjectSlide(projSlidesAddM[1], { layout: body.layout || 'kpi', title: body.title || '' });
        sendJson(res, 201, { ok: true, project: proj });
        return;
      }

      const projReorderM = p.match(/^\/api\/projects\/([^/]+)\/reorder$/);
      if (projReorderM && req.method === 'POST') {
        const body = await readJsonBody(req);
        const proj = reorderProjectSlides(projReorderM[1], Array.isArray(body.slideIds) ? body.slideIds : []);
        sendJson(res, 200, { ok: true, project: proj });
        return;
      }

      const projAssetM = p.match(/^\/api\/projects\/([^/]+)\/assets$/);
      if (projAssetM && req.method === 'POST') {
        const body = await readJsonBody(req, 20 * 1024 * 1024);
        const url = saveProjectAsset(projAssetM[1], body.filename || 'photo.png', body.data || '');
        sendJson(res, 201, { ok: true, url });
        return;
      }

      const projDetailM = p.match(/^\/api\/projects\/([^/]+)$/);
      if (projDetailM) {
        const pid = projDetailM[1];
        if (req.method === 'GET') {
          const proj = getProject(pid);
          if (!proj) { sendJson(res, 404, { error: 'Project not found' }); return; }
          setActiveProjectId(proj.id);
          sendJson(res, 200, { ok: true, project: proj });
          return;
        }
        if (req.method === 'PATCH') {
          const body = await readJsonBody(req);
          const proj = updateProjectMeta(pid, body);
          sendJson(res, 200, { ok: true, project: proj });
          return;
        }
        if (req.method === 'DELETE') {
          deleteProject(pid);
          sendJson(res, 200, { ok: true });
          return;
        }
      }

      const playProjM = p.match(/^\/play-project\/([^/]+)$/);
      if (playProjM && req.method === 'GET') {
        const html = renderProjectDeckHtml(playProjM[1]);
        if (!html) { res.writeHead(404); res.end('Project not found'); return; }
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        res.end(html);
        return;
      }

      const projAssetGetM = p.match(/^\/project-assets\/([^/]+)\/([^/]+)$/);
      if (projAssetGetM && req.method === 'GET') {
        const file = resolveContained(path.join(PROJECTS_DIR, path.basename(projAssetGetM[1]), 'assets'), projAssetGetM[2]);
        if (file) { serveFile(res, file, { cache: 'public, max-age=3600' }); return; }
      }

      // ================================================================
      // 5. PAYMENT, CHECKOUT (¥99 LAUNCH) & PRO LICENSE APIs
      // ================================================================
      if (p === '/api/checkout/config' && req.method === 'GET') {
        sendJson(res, 200, getCheckoutConfig());
        return;
      }

      if (p === '/api/checkout/order' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const caller = await getSessionUser(req);
        const ord = await createCheckoutOrder({
          provider: body.provider || 'wechat',
          email: caller?.email || body.email || '',
          userId: caller?.id || '',
          origin: publicOrigin,
        });
        sendJson(res, 200, ord);
        return;
      }

      if (p === '/api/checkout/status' && req.method === 'GET') {
        const orderId = u.searchParams.get('orderId') || '';
        const ord = await reconcileOrderStatus(orderId);
        if (!ord) { sendJson(res, 404, { ok: false, error: 'Order not found' }); return; }
        sendJson(res, 200, { ok: true, order: ord, license: getLicenseState() });
        return;
      }

      if (p === '/api/webhooks/wechat' && req.method === 'POST') {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const rawBody = Buffer.concat(chunks).toString('utf-8');
        const out = await handleWechatWebhook(req, rawBody);
        sendJson(res, out.status, out.data);
        return;
      }

      if ((p === '/api/webhooks/waffo' || p === '/api/webhooks/payment') && req.method === 'POST') {
        const chunks = [];
        for await (const c of req) chunks.push(c);
        const rawBody = Buffer.concat(chunks).toString('utf-8');
        const out = await handleWaffoWebhook(req, rawBody);
        sendJson(res, out.status, out.data);
        return;
      }

      if (p === '/api/checkout/simulate-pay' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const out = markOrderPaid(body.orderId);
        sendJson(res, out.ok ? 200 : 400, out);
        return;
      }

      if (p === '/api/checkout/confirm' && req.method === 'GET') {
        const orderId = u.searchParams.get('orderId') || '';
        const out = markOrderPaid(orderId);
        const html = out.ok
          ? `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>支付成功 — PPTBench Pro</title><body style="font-family:-apple-system,PingFang SC,sans-serif;display:grid;place-items:center;min-height:100vh;background:#f5f6f9;color:#141518;margin:0"><div style="background:#fff;padding:36px 28px;border-radius:24px;max-width:360px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.08)"><div style="font-size:44px">✓</div><h2 style="margin:10px 0 8px">支付成功 · Pro 已开通</h2><p style="color:#666;font-size:14px">专属授权码：<code>${out.order.licenseKey}</code></p><p style="color:#888;font-size:12px;margin-top:12px">请返回电脑端 PPTBench 工作台，页面将自动解锁全部 Pro 资产。</p></div></body>`
          : `<!doctype html><meta charset="utf-8"><title>订单无效</title><body>订单不存在或已过期</body>`;
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }

      if (p === '/api/pro/redeem' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const caller = await getSessionUser(req);
        const out = activateProLicense(body.key, { provider: 'redeem', email: caller?.email || '' });
        sendJson(res, out.ok ? 200 : 400, out);
        return;
      }

      if (p === '/api/pro/reset' && req.method === 'POST') {
        const caller = await getSessionUser(req);
        const license = revokeProLicense(caller?.email || '');
        sendJson(res, 200, { ok: true, license });
        return;
      }

      // ================================================================
      // 5.5 AUTHENTICATION (AppBench Split-Screen Auth: Google OAuth + Email 6-Digit OTP + Password)
      // ================================================================
      if (p === '/api/auth/config' && req.method === 'GET') {
        sendJson(res, 200, getAuthConfig());
        return;
      }

      if (p === '/api/auth/me' && req.method === 'GET') {
        const user = await getSessionUser(req);
        sendJson(res, 200, { ok: true, authenticated: Boolean(user), user });
        return;
      }

      if (p === '/api/auth/email-otp' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const out = await handleEmailOtpAction(body);
        const hdrs = out.cookieToken ? { 'set-cookie': buildSessionCookie(out.cookieToken) } : {};
        sendJson(res, out.status || 200, out.data, hdrs);
        return;
      }

      if (p === '/api/auth/password-login' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const out = await handlePasswordLogin(body);
        const hdrs = out.cookieToken ? { 'set-cookie': buildSessionCookie(out.cookieToken) } : {};
        sendJson(res, out.status || 200, out.data, hdrs);
        return;
      }

      if (p === '/api/auth/logout' && req.method === 'POST') {
        logoutSession(req);
        sendJson(res, 200, { ok: true }, { 'set-cookie': buildClearSessionCookie() });
        return;
      }

      // ================================================================
      // 6. LIKES & STATIC ASSETS
      // ================================================================
      if (p === '/api/likes' && req.method === 'POST') {
        const body = await readJsonBody(req);
        const id = String(body.id || '').trim();
        if (!id) { sendJson(res, 400, { error: 'Missing id' }); return; }
        const likes = readLikes();
        likes[id] = !Boolean(likes[id]);
        writeLikes(likes);
        sendJson(res, 200, { id, liked: likes[id], likes });
        return;
      }

      // Extracted template photo assets (CORS-enabled so AI-generated local HTML files load real photos!)
      const tplAssetM = p.match(/^\/template-assets\/([a-z0-9_-]+)\/([^/]+)$/i);
      if (tplAssetM && req.method === 'GET') {
        const scope = path.basename(tplAssetM[1]);
        const file = resolveContained(resolveTemplateAssetDir(scope), tplAssetM[2]);
        if (file) { serveFile(res, file, { cache: 'public, max-age=86400', cors: true }); return; }
      }

      if (p.startsWith('/previews/')) {
        const rel = p.slice('/previews/'.length);
        const file = resolveContained(PREVIEWS_DIR, rel)
          || resolveContained(path.join(getProDir(), 'previews'), rel);
        if (file) { serveFile(res, file, { cache: 'public, max-age=3600' }); return; }
      }

      if (p.startsWith('/templates/')) {
        const rel = p.slice('/templates/'.length);
        const file = resolveContained(TEMPLATES_DIR, rel)
          || resolveContained(path.join(getProDir(), 'templates'), rel);
        if (file) {
          const dl = u.searchParams.get('download') ? path.basename(file) : '';
          serveFile(res, file, { cache: 'no-cache', downloadName: dl });
          return;
        }
      }

      // Landing Page at / (Claude/OpenAI editorial style) & Studio Workbench at /studio/
      const SITE_DIR = path.join(ROOT, 'site');
      if (p === '/' || p === '/landing' || p === '/landing/') {
        const landingFile = resolveContained(SITE_DIR, 'index.html');
        if (landingFile) { serveFile(res, landingFile, { cache: 'no-cache' }); return; }
      }
      if (p.startsWith('/site/')) {
        const sf = resolveContained(SITE_DIR, p.slice('/site/'.length));
        if (sf) { serveFile(res, sf, { cache: 'no-cache' }); return; }
      }
      if (p === '/studio' || p === '/studio/' || p === '/workbench' || p === '/workbench/') {
        const wbIdx = resolveContained(WORKBENCH_DIR, 'index.html');
        if (wbIdx) { serveFile(res, wbIdx, { cache: 'no-cache' }); return; }
      }

      const wbRel = p.replace(/^\/studio\//, '').replace(/^\//, '') || 'index.html';
      const wbFile = resolveContained(WORKBENCH_DIR, wbRel);
      if (wbFile) {
        serveFile(res, wbFile, { cache: 'no-cache' });
        return;
      }

      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    } catch (err) {
      console.error(err);
      sendJson(res, 500, { error: err.message });
    }
  });

  // Watch .slidebench/projects recursively so external MCP writes trigger instant workbench hot-reload
  try {
    fs.mkdirSync(PROJECTS_DIR, { recursive: true });
    let watchTimer = null;
    fs.watch(PROJECTS_DIR, { recursive: true }, (_evtType, filename) => {
      clearTimeout(watchTimer);
      watchTimer = setTimeout(() => {
        const pid = String(filename || '').split(/[\\/]/)[0] || '';
        emitProjectChange({ type: 'fs_change', projectId: pid });
      }, 220);
    });
  } catch {}

  server.listen(port, host, () => {
    console.log(`\n  PPTBench HTML PPT 模板风格库 & MCP 工作台已启动`);
    console.log(`  ➜  Local:  ${serverOrigin}/\n`);
  });

  return server;
}
