/**
 * Local "My Projects" manager for PPTBench.
 * Stores editable multi-slide HTML PPT projects in `.slidebench/projects/<id>/`
 * so both the in-browser WYSIWYG editor and MCP Server read/write the exact same files!
 */
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, ROOT, TEMPLATES_DIR, getTemplateDetail } from './catalog.js';

export const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
const ACTIVE_FILE = path.join(DATA_DIR, 'active-project.json');
const changeListeners = new Set();

export function onProjectChange(fn) {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

export function emitProjectChange(payload = {}) {
  const evt = { ts: Date.now(), ...payload };
  for (const fn of changeListeners) {
    try { fn(evt); } catch {}
  }
}

function getCleanTemplatePhotoUrl(tpl) {
  if (!tpl) return '';
  const scope = tpl.deckPath?.startsWith('_shared/') ? '_shared' : tpl.id;
  const assetsDir = path.join(TEMPLATES_DIR, scope, 'assets');
  try {
    if (fs.existsSync(assetsDir)) {
      const files = fs.readdirSync(assetsDir).filter((f) => /^photo-\d+\.(png|jpg|jpeg|webp)$/i.test(f)).sort();
      if (files[0]) return `/template-assets/${encodeURIComponent(scope)}/${encodeURIComponent(files[0])}`;
    }
  } catch {}
  return '';
}

function ensureDir(d) {
  fs.mkdirSync(d, { recursive: true });
}

export function slugify(raw) {
  const s = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return s || `deck-${crypto.randomBytes(3).toString('hex')}`;
}

function projectDir(id) {
  const safe = path.basename(String(id || ''));
  if (!safe || safe.includes('..')) throw new Error('Invalid project id');
  return path.join(PROJECTS_DIR, safe);
}

export function getActiveProjectId() {
  try {
    const j = JSON.parse(fs.readFileSync(ACTIVE_FILE, 'utf-8'));
    if (j?.id && fs.existsSync(path.join(PROJECTS_DIR, j.id, 'project.json'))) return j.id;
  } catch {}
  const all = listProjects();
  return all[0]?.id || null;
}

export function setActiveProjectId(id) {
  ensureDir(DATA_DIR);
  fs.writeFileSync(ACTIVE_FILE, JSON.stringify({ id, updatedAt: new Date().toISOString() }, null, 2));
}

export function listProjects() {
  if (!fs.existsSync(PROJECTS_DIR)) return [];
  const out = [];
  for (const ent of fs.readdirSync(PROJECTS_DIR, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    const metaPath = path.join(PROJECTS_DIR, ent.name, 'project.json');
    if (!fs.existsSync(metaPath)) continue;
    try {
      const p = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
      out.push({
        id: p.id,
        name: p.name,
        templateId: p.templateId || 'vector-typo',
        lang: p.lang || 'zh',
        swatch: p.swatch || ['#1845f5', '#101114', '#f7f7f3', '#e2e9ff'],
        slideCount: Array.isArray(p.slides) ? p.slides.length : 0,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      });
    } catch {}
  }
  out.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
  return out;
}

export function getProject(id) {
  const dir = projectDir(id);
  const metaPath = path.join(dir, 'project.json');
  if (!fs.existsSync(metaPath)) return null;
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
  const slides = (meta.slides || []).map((s, idx) => {
    const sp = path.join(dir, 'slides', `${s.id}.html`);
    const html = fs.existsSync(sp) ? fs.readFileSync(sp, 'utf-8') : '';
    return {
      id: s.id,
      index: idx + 1,
      title: s.title || `Slide ${idx + 1}`,
      html,
    };
  });
  const cssPath = path.join(dir, 'theme.css');
  const themeCss = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf-8') : '';
  return { ...meta, themeCss, slides };
}

function buildStarterThemeCss(tpl) {
  const sw = tpl?.swatch || ['#1845f5', '#101114', '#f7f7f3', '#e2e9ff'];
  const isDarkTheme = ['echo-one', 'folio-echo'].includes(tpl?.id);
  const bg = isDarkTheme ? '#07080a' : (sw[3] && /^#(f|e|d)/i.test(sw[3]) ? sw[3] : '#f8f8f5');
  const ink = isDarkTheme ? '#f5f4f1' : (sw[1] && /^#[0-3]/i.test(sw[1]) ? sw[1] : '#141518');
  const accent = isDarkTheme ? (sw[1] || '#ff6822') : (sw[0] || '#1845f5');
  const accentSoft = sw[2] || '#e2e9ff';
  const serif = ['atlas', 'folio-ridge', 'bloom-year'].includes(tpl?.id);
  const displayFont = serif
    ? 'Georgia, "Songti SC", "STSong", serif'
    : '"Helvetica Neue", "PingFang SC", -apple-system, sans-serif';

  return `${tpl?.tokens || ''}
:root {
  --p-bg: ${bg};
  --p-ink: ${ink};
  --p-accent: ${accent};
  --p-soft: ${accentSoft};
  --p-muted: ${isDarkTheme ? 'rgba(245,244,241,0.68)' : 'rgba(20,21,24,0.58)'};
  --p-line: ${isDarkTheme ? 'rgba(255,255,255,0.16)' : 'rgba(20,21,24,0.12)'};
  --p-card: ${isDarkTheme ? 'rgba(255,255,255,0.06)' : '#ffffff'};
  --p-display: ${displayFont};
  --p-body: "Helvetica Neue", "PingFang SC", -apple-system, sans-serif;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
.sb-slide {
  position: relative;
  width: 1600px;
  height: 900px;
  background: var(--p-bg);
  color: var(--p-ink);
  font-family: var(--p-body);
  padding: 54px 72px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  font-variant-numeric: tabular-nums;
}
.sb-slide.is-accent {
  background: var(--p-accent);
  color: #ffffff;
  --p-muted: rgba(255,255,255,0.78);
  --p-line: rgba(255,255,255,0.28);
}
.sb-slide.is-dark {
  background: #111216;
  color: #f6f6f4;
  --p-muted: rgba(246,246,244,0.68);
  --p-line: rgba(255,255,255,0.16);
  --p-card: rgba(255,255,255,0.07);
}
.sb-head, .sb-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 17px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--p-muted);
  padding-bottom: 16px;
  border-bottom: 1px solid var(--p-line);
}
.sb-foot {
  padding-bottom: 0;
  padding-top: 16px;
  border-bottom: 0;
  border-top: 1px solid var(--p-line);
  font-size: 16px;
}
.sb-main { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 28px; padding: 24px 0; }
.sb-kicker { font-size: 19px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--p-accent); }
.sb-slide.is-accent .sb-kicker { color: rgba(255,255,255,0.85); }
.sb-h1 { font-family: var(--p-display); font-size: 112px; font-weight: 800; line-height: 1.04; letter-spacing: -0.03em; }
.sb-h2 { font-family: var(--p-display); font-size: 56px; font-weight: 750; line-height: 1.15; letter-spacing: -0.025em; }
.sb-lead { font-size: 26px; line-height: 1.55; color: var(--p-muted); max-width: 980px; }
.sb-kpi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 12px; }
.sb-card {
  background: var(--p-card);
  border: 1px solid var(--p-line);
  border-radius: 22px;
  padding: 36px 34px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.sb-num { font-family: var(--p-display); font-size: 82px; font-weight: 800; line-height: 1; color: var(--p-accent); letter-spacing: -0.03em; }
.sb-card-ttl { font-size: 24px; font-weight: 700; }
.sb-card-desc { font-size: 19px; line-height: 1.5; color: var(--p-muted); }
.sb-cols-2 { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 44px; align-items: center; }
.sb-photo-box {
  width: 100%;
  height: 500px;
  border-radius: 22px;
  overflow: hidden;
  background: linear-gradient(135deg, var(--p-accent), var(--p-soft));
  position: relative;
}
.sb-photo-box img { width: 100%; height: 100%; object-fit: cover; display: block; }
.sb-table { width: 100%; border-collapse: collapse; font-size: 22px; margin-top: 8px; }
.sb-table th { text-align: left; padding: 18px 20px; background: var(--p-ink); color: var(--p-bg); font-weight: 650; }
.sb-table td { padding: 20px; border-bottom: 1px solid var(--p-line); }
.sb-bars { display: flex; align-items: flex-end; gap: 36px; height: 340px; padding-top: 20px; border-bottom: 2px solid var(--p-line); }
.sb-bar-col { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 12px; height: 100%; }
.sb-bar { width: 100%; max-width: 120px; border-radius: 10px 10px 0 0; background: var(--p-accent); }
.sb-bar.is-muted { background: var(--p-soft); }
.sb-bar-val { font-size: 26px; font-weight: 750; }
.sb-bar-lbl { font-size: 18px; color: var(--p-muted); padding-top: 8px; }
`;
}

export function buildSlideLayoutHtml(layout, { brand = 'PPTBENCH', title = '', lang = 'zh', index = 1, total = 5, coverImg = '' } = {}) {
  const en = lang === 'en';
  const pg = `${String(index).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;

  if (layout === 'cover') {
    return `<section class="sb-slide">
  <header class="sb-head"><b>${brand}</b><span>${en ? 'PRESENTATION DECK · 2026' : '专题演示报告 · 2026'}</span></header>
  <div class="sb-main">
    <div class="sb-cols-2">
      <div style="display:flex;flex-direction:column;gap:22px;">
        <div class="sb-kicker">${en ? 'KEYNOTE / STRATEGY' : '核心汇报 / 策略方案'}</div>
        <h1 class="sb-h1">${title || (en ? 'Next-Gen Presentation' : '年度业务复盘与增长计划')}</h1>
        <p class="sb-lead">${en ? 'Click any headline, number, or photo directly on this canvas to edit live, then export to editable PowerPoint.' : '直接点击画布上的任意标题、数据或配图即可在线编辑，完成后支持一键导出原生可编辑 PPTX。'}</p>
      </div>
      <div class="sb-photo-box">${coverImg ? `<img src="${coverImg}" alt="Cover Visual">` : ''}</div>
    </div>
  </div>
  <footer class="sb-foot"><span>${en ? 'Prepared by Team' : '汇报团队 · PPTBench Studio'}</span><span>${pg}</span></footer>
</section>`;
  }

  if (layout === 'kpi') {
    return `<section class="sb-slide">
  <header class="sb-head"><b>${brand}</b><span>${en ? 'KEY METRICS' : '核心经营指标'}</span></header>
  <div class="sb-main">
    <div>
      <div class="sb-kicker">${en ? '01 / PERFORMANCE' : '01 / 业绩概览'}</div>
      <h2 class="sb-h2">${en ? 'Revenue & Retention Outperformed Plan' : '全年核心指标超额达成，交付效率持续提升'}</h2>
    </div>
    <div class="sb-kpi-grid">
      <div class="sb-card">
        <div class="sb-num">3,240</div>
        <div class="sb-card-ttl">${en ? 'Annual Revenue ($K)' : '全年营收（万元）'}</div>
        <div class="sb-card-desc">${en ? '+20.0% YoY · 108% of target' : '同比增长 20.0%，年度目标达成率 108%'}</div>
      </div>
      <div class="sb-card">
        <div class="sb-num">84%</div>
        <div class="sb-card-ttl">${en ? 'Client Renewal Rate' : '客户年度续约率'}</div>
        <div class="sb-card-desc">${en ? '+6 pts vs. last year across 100 accounts' : '同比提升 6 个百分点，100 家到期续约 84 家'}</div>
      </div>
      <div class="sb-card">
        <div class="sb-num">95%</div>
        <div class="sb-card-ttl">${en ? 'On-Time Delivery' : '项目按期交付率'}</div>
        <div class="sb-card-desc">${en ? '228 of 240 projects delivered on schedule' : '全年 240 个项目，228 个按期完成交付'}</div>
      </div>
    </div>
  </div>
  <footer class="sb-foot"><span>${en ? 'Source: Internal Operations Data' : '数据来源：内部经营台账'}</span><span>${pg}</span></footer>
</section>`;
  }

  if (layout === 'chart') {
    return `<section class="sb-slide">
  <header class="sb-head"><b>${brand}</b><span>${en ? 'QUARTERLY TREND' : '季度趋势分析'}</span></header>
  <div class="sb-main">
    <div>
      <div class="sb-kicker">${en ? '02 / GROWTH MOMENTUM' : '02 / 增长势能'}</div>
      <h2 class="sb-h2">${en ? 'H2 Contributed 56.5% of Annual Revenue' : '下半年贡献全年营收 56.5%，第四季度创历史新高'}</h2>
    </div>
    <div class="sb-bars">
      <div class="sb-bar-col"><span class="sb-bar-val">660</span><div class="sb-bar is-muted" style="height:56%"></div><span class="sb-bar-lbl">Q1</span></div>
      <div class="sb-bar-col"><span class="sb-bar-val">750</span><div class="sb-bar is-muted" style="height:64%"></div><span class="sb-bar-lbl">Q2</span></div>
      <div class="sb-bar-col"><span class="sb-bar-val">840</span><div class="sb-bar is-muted" style="height:76%"></div><span class="sb-bar-lbl">Q3</span></div>
      <div class="sb-bar-col"><span class="sb-bar-val">990</span><div class="sb-bar" style="height:92%"></div><span class="sb-bar-lbl">Q4</span></div>
    </div>
  </div>
  <footer class="sb-foot"><span>${en ? 'Unit: $10K · Quarterly Revenue' : '单位：万元 · 季度营收'}</span><span>${pg}</span></footer>
</section>`;
  }

  if (layout === 'table') {
    return `<section class="sb-slide">
  <header class="sb-head"><b>${brand}</b><span>${en ? 'ACTION ROADMAP' : '行动与里程碑'}</span></header>
  <div class="sb-main">
    <div>
      <div class="sb-kicker">${en ? '03 / EXECUTION PLAN' : '03 / 执行排期'}</div>
      <h2 class="sb-h2">${en ? 'Three Priority Adjustments With Clear Owners' : '三项关键改进举措，明确负责人与验收节点'}</h2>
    </div>
    <table class="sb-table">
      <thead><tr><th>${en ? 'Focus Area' : '改进方向'}</th><th>${en ? 'Key Action' : '具体动作'}</th><th>${en ? 'Owner' : '负责人'}</th><th>${en ? 'Milestone' : '检查节点'}</th></tr></thead>
      <tbody>
        <tr><td>${en ? 'Scope Control' : '范围收紧'}</td><td>${en ? 'Require written sign-off before kickoff' : '新增需求先确认工期与预算再排期'}</td><td>${en ? 'PM Lead' : '项目经理'}</td><td>${en ? 'Jan 31' : '1 月底'}</td></tr>
        <tr><td>${en ? 'Resource Sync' : '排期预警'}</td><td>${en ? 'Bi-weekly capacity review across squads' : '提前两周滚动检查人力冲突'}</td><td>${en ? 'Delivery Ops' : '交付主管'}</td><td>${en ? 'Weekly' : '每周一'}</td></tr>
        <tr><td>${en ? 'Client Sign-Off' : '审批提速'}</td><td>${en ? 'Confirm decision-maker & SLA upfront' : '立项前锁定客户签字人与反馈时限'}</td><td>${en ? 'Account Lead' : '客户经理'}</td><td>${en ? 'Kickoff' : '启动会'}</td></tr>
      </tbody>
    </table>
  </div>
  <footer class="sb-foot"><span>${en ? 'Editable native table exports directly to PowerPoint' : '此表格导出 PPTX 后自动转为 PowerPoint 原生可编辑表格'}</span><span>${pg}</span></footer>
</section>`;
  }

  // closing / chapter
  return `<section class="sb-slide is-accent">
  <header class="sb-head"><b>${brand}</b><span>${en ? 'THANK YOU' : '结束页'}</span></header>
  <div class="sb-main">
    <div class="sb-kicker">${en ? 'Q&A / NEXT STEPS' : '讨论与答疑'}</div>
    <h1 class="sb-h1">${en ? 'Thank You.' : '谢谢聆听。'}</h1>
    <p class="sb-lead">${en ? 'Let’s align on Q1 pilot scope and next-step priorities.' : '欢迎交流讨论 · 一起推进下一阶段重点计划'}</p>
  </div>
  <footer class="sb-foot"><span>${brand}</span><span>${pg}</span></footer>
</section>`;
}

export function createProject({ name, templateId = 'bloom-year', lang = 'zh' } = {}) {
  const tpl = getTemplateDetail(templateId) || getTemplateDetail('bloom-year');
  const baseSlug = slugify(name || tpl?.en || 'my-deck');
  let id = baseSlug;
  let n = 2;
  while (fs.existsSync(path.join(PROJECTS_DIR, id))) {
    id = `${baseSlug}-${n++}`;
  }
  const dir = projectDir(id);
  ensureDir(path.join(dir, 'slides'));
  ensureDir(path.join(dir, 'assets'));

  const brand = (tpl?.en || 'PPTBENCH').split(' ')[0].toUpperCase();
  const coverImg = getCleanTemplatePhotoUrl(tpl);
  const en = lang === 'en';
  const starterSpecs = [
    { id: '01-cover', layout: 'cover', title: en ? 'Cover Slide' : '封面页' },
    { id: '02-kpi', layout: 'kpi', title: en ? 'Key Metrics' : '核心指标' },
    { id: '03-chart', layout: 'chart', title: en ? 'Quarterly Trend' : '季度趋势' },
    { id: '04-table', layout: 'table', title: en ? 'Execution Plan' : '行动排期' },
    { id: '05-closing', layout: 'closing', title: en ? 'Closing Slide' : '结束页' },
  ];

  const themeCss = buildStarterThemeCss(tpl);
  fs.writeFileSync(path.join(dir, 'theme.css'), themeCss, 'utf-8');

  const slidesMeta = [];
  starterSpecs.forEach((sp, i) => {
    const html = buildSlideLayoutHtml(sp.layout, {
      brand,
      title: i === 0 ? (name || (en ? `${brand} Presentation` : `${tpl?.name || '演示'}方案`)) : '',
      lang,
      index: i + 1,
      total: starterSpecs.length,
      coverImg,
    });
    fs.writeFileSync(path.join(dir, 'slides', `${sp.id}.html`), html, 'utf-8');
    slidesMeta.push({ id: sp.id, title: sp.title });
  });

  const now = new Date().toISOString();
  const proj = {
    id,
    name: name || (en ? `${tpl?.en || 'New'} Deck` : `${tpl?.name || '新建'}项目`),
    templateId: tpl?.id || templateId,
    lang,
    swatch: tpl?.swatch || ['#1845f5', '#101114', '#f7f7f3', '#e2e9ff'],
    slides: slidesMeta,
    createdAt: now,
    updatedAt: now,
  };
  fs.writeFileSync(path.join(dir, 'project.json'), JSON.stringify(proj, null, 2), 'utf-8');
  setActiveProjectId(id);
  emitProjectChange({ type: 'created', projectId: id });
  return getProject(id);
}

/**
 * Import ANY standalone HTML PPT deck (pasted HTML, uploaded .html, or live template URL)
 * into an editable multi-slide PPTBench project using scripts/import-html-to-project.py.
 */
export function importHtmlToProject({ html = '', sourceUrl = '', name = '', templateId = 'custom', lang = 'zh' } = {}) {
  const baseSlug = slugify(name || templateId || 'imported-deck');
  let id = baseSlug;
  let n = 2;
  while (fs.existsSync(path.join(PROJECTS_DIR, id))) {
    id = `${baseSlug}-${n++}`;
  }
  const tmpDir = path.join(DATA_DIR, 'tmp');
  ensureDir(tmpDir);
  let targetArg = sourceUrl;
  let tmpFile = '';
  if (!targetArg) {
    if (!html || !String(html).trim()) {
      return Promise.reject(new Error('请提供 HTML 内容或有效的模板地址'));
    }
    tmpFile = path.join(tmpDir, `${id}-${Date.now()}.html`);
    fs.writeFileSync(tmpFile, String(html), 'utf-8');
    targetArg = tmpFile;
  }
  const scriptPath = path.join(ROOT, 'scripts', 'import-html-to-project.py');
  return new Promise((resolve, reject) => {
    execFile(
      'python3',
      [scriptPath, '--html', targetArg, '--id', id, '--name', name || '', '--template', templateId || 'custom', '--lang', lang || 'zh'],
      { timeout: 120000 },
      (err, _stdout, stderr) => {
        if (tmpFile && fs.existsSync(tmpFile)) {
          try { fs.unlinkSync(tmpFile); } catch {}
        }
        if (err) {
          reject(new Error(stderr?.trim() || err.message));
          return;
        }
        setActiveProjectId(id);
        emitProjectChange({ type: 'imported', projectId: id });
        resolve(getProject(id));
      },
    );
  });
}

// ================================================================
// FEEDBACK / C-KEY ELEMENT ANNOTATIONS (1:1 Modeled on AppBench)
// ================================================================
export function listProjectFeedback(projectId) {
  const f = path.join(projectDir(projectId), 'feedback.json');
  try {
    return JSON.parse(fs.readFileSync(f, 'utf-8'));
  } catch {
    return [];
  }
}

export function addProjectFeedback(projectId, { slideId, slideIndex = 1, selector = '', excerpt = '', note = '', x = 0, y = 0 } = {}) {
  const cleanNote = String(note || '').trim();
  if (!cleanNote) throw new Error('批注内容不能为空');
  const items = listProjectFeedback(projectId);
  const item = {
    id: `fb-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    slideId: String(slideId || ''),
    slideIndex: Number(slideIndex) || 1,
    selector: String(selector || '').slice(0, 140),
    excerpt: String(excerpt || '').trim().slice(0, 100),
    note: cleanNote.slice(0, 600),
    x: Math.round(Number(x) || 0),
    y: Math.round(Number(y) || 0),
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  items.unshift(item);
  fs.writeFileSync(path.join(projectDir(projectId), 'feedback.json'), JSON.stringify(items, null, 2), 'utf-8');
  emitProjectChange({ type: 'feedback', projectId });
  return item;
}

export function resolveProjectFeedback(projectId, feedbackId, status = 'resolved') {
  const items = listProjectFeedback(projectId);
  const found = items.find((i) => i.id === feedbackId);
  if (!found) return null;
  found.status = status === 'open' ? 'open' : 'resolved';
  found.resolvedAt = found.status === 'resolved' ? new Date().toISOString() : null;
  fs.writeFileSync(path.join(projectDir(projectId), 'feedback.json'), JSON.stringify(items, null, 2), 'utf-8');
  emitProjectChange({ type: 'feedback', projectId });
  return found;
}

export function deleteProjectFeedback(projectId, feedbackId) {
  const items = listProjectFeedback(projectId).filter((i) => i.id !== feedbackId);
  fs.writeFileSync(path.join(projectDir(projectId), 'feedback.json'), JSON.stringify(items, null, 2), 'utf-8');
  emitProjectChange({ type: 'feedback', projectId });
  return items;
}

export function saveProjectSlide(projectId, slideId, { html, title } = {}) {
  const dir = projectDir(projectId);
  const metaPath = path.join(dir, 'project.json');
  if (!fs.existsSync(metaPath)) throw new Error('Project not found');
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
  const safeSlideId = slugify(slideId);
  const slidesDir = path.join(dir, 'slides');
  ensureDir(slidesDir);

  if (typeof html === 'string') {
    fs.writeFileSync(path.join(slidesDir, `${safeSlideId}.html`), html, 'utf-8');
  }
  const existing = meta.slides.find((s) => s.id === safeSlideId);
  if (existing) {
    if (title) existing.title = title;
  } else {
    meta.slides.push({ id: safeSlideId, title: title || safeSlideId });
  }
  meta.updatedAt = new Date().toISOString();
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf-8');
  emitProjectChange({ type: 'slide_saved', projectId, slideId: safeSlideId });
  return getProject(projectId);
}

export function addProjectSlide(projectId, { layout = 'kpi', title = '' } = {}) {
  const proj = getProject(projectId);
  if (!proj) throw new Error('Project not found');
  const idx = proj.slides.length + 1;
  const sid = `${String(idx).padStart(2, '0')}-${layout}-${crypto.randomBytes(2).toString('hex')}`;
  const tpl = getTemplateDetail(proj.templateId);
  const brand = (tpl?.en || proj.name || 'PPTBENCH').split(' ')[0].toUpperCase();
  const html = buildSlideLayoutHtml(layout, {
    brand,
    lang: proj.lang || 'zh',
    index: idx,
    total: idx,
    coverImg: getCleanTemplatePhotoUrl(tpl),
  });
  const defaultTitle = title || ({
    cover: proj.lang === 'en' ? 'Cover' : '封面页',
    kpi: proj.lang === 'en' ? 'Key Metrics' : '核心指标页',
    chart: proj.lang === 'en' ? 'Trend Chart' : '趋势图表页',
    table: proj.lang === 'en' ? 'Data Table' : '数据表格页',
    closing: proj.lang === 'en' ? 'Closing' : '结束页',
  }[layout] || `Slide ${idx}`);
  return saveProjectSlide(projectId, sid, { html, title: defaultTitle });
}

export function deleteProjectSlide(projectId, slideId) {
  const dir = projectDir(projectId);
  const metaPath = path.join(dir, 'project.json');
  if (!fs.existsSync(metaPath)) throw new Error('Project not found');
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
  if (meta.slides.length <= 1) throw new Error('At least 1 slide is required');
  meta.slides = meta.slides.filter((s) => s.id !== slideId);
  const sp = path.join(dir, 'slides', `${path.basename(slideId)}.html`);
  if (fs.existsSync(sp)) fs.unlinkSync(sp);
  meta.updatedAt = new Date().toISOString();
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf-8');
  emitProjectChange({ type: 'slide_saved', projectId, slideId: safeSlideId });
  return getProject(projectId);
}

export function reorderProjectSlides(projectId, slideIds) {
  const dir = projectDir(projectId);
  const metaPath = path.join(dir, 'project.json');
  if (!fs.existsSync(metaPath)) throw new Error('Project not found');
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
  const byId = new Map(meta.slides.map((s) => [s.id, s]));
  const next = [];
  for (const sid of slideIds) {
    if (byId.has(sid)) { next.push(byId.get(sid)); byId.delete(sid); }
  }
  for (const rest of byId.values()) next.push(rest);
  meta.slides = next;
  meta.updatedAt = new Date().toISOString();
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf-8');
  emitProjectChange({ type: 'slide_saved', projectId, slideId: safeSlideId });
  return getProject(projectId);
}

export function updateProjectMeta(projectId, { name, themeCss, lang } = {}) {
  const dir = projectDir(projectId);
  const metaPath = path.join(dir, 'project.json');
  if (!fs.existsSync(metaPath)) throw new Error('Project not found');
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf-8'));
  if (name) meta.name = String(name).trim().slice(0, 80);
  if (lang === 'zh' || lang === 'en') meta.lang = lang;
  if (typeof themeCss === 'string') fs.writeFileSync(path.join(dir, 'theme.css'), themeCss, 'utf-8');
  meta.updatedAt = new Date().toISOString();
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), 'utf-8');
  emitProjectChange({ type: 'slide_saved', projectId, slideId: safeSlideId });
  return getProject(projectId);
}

export function deleteProject(projectId) {
  const dir = projectDir(projectId);
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
}

export function saveProjectAsset(projectId, filename, base64Data) {
  const dir = projectDir(projectId);
  const assetsDir = path.join(dir, 'assets');
  ensureDir(assetsDir);
  const ext = path.extname(filename || '.png').toLowerCase() || '.png';
  const safeExt = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg'].includes(ext) ? ext : '.png';
  const name = `img-${Date.now()}-${crypto.randomBytes(2).toString('hex')}${safeExt}`;
  const raw = String(base64Data || '').replace(/^data:[^;]+;base64,/, '');
  fs.writeFileSync(path.join(assetsDir, name), Buffer.from(raw, 'base64'));
  return `/project-assets/${encodeURIComponent(projectId)}/${encodeURIComponent(name)}`;
}

/**
 * Compile a project into a single self-contained playable HTML presentation deck
 * (used for Fullscreen Presentation AND Editable PPTX Export!).
 */
/**
 * Inline local /template-assets/ and /project-assets/ URLs as base64 data URIs
 * so downloaded single-file HTML opens 100% offline in any browser/WeChat/email!
 */
function inlineLocalAssetUrls(str, projectId) {
  const MIME_MAP = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
  };
  let out = String(str || '');
  out = out.replace(/(?:https?:\/\/127\.0\.0\.1:\d+)?\/template-assets\/([^/"')\s]+)\/([^/"')\s?#]+)/g, (m, scope, file) => {
    try {
      const fp = path.join(TEMPLATES_DIR, path.basename(decodeURIComponent(scope)), 'assets', path.basename(decodeURIComponent(file)));
      if (fs.existsSync(fp)) {
        const mime = MIME_MAP[path.extname(fp).toLowerCase()] || 'image/png';
        return `data:${mime};base64,${fs.readFileSync(fp).toString('base64')}`;
      }
    } catch {}
    return m;
  });
  out = out.replace(/(?:https?:\/\/127\.0\.0\.1:\d+)?\/project-assets\/([^/"')\s]+)\/([^/"')\s?#]+)/g, (m, pid, file) => {
    try {
      const fp = path.join(PROJECTS_DIR, path.basename(decodeURIComponent(pid)), 'assets', path.basename(decodeURIComponent(file)));
      if (fs.existsSync(fp)) {
        const mime = MIME_MAP[path.extname(fp).toLowerCase()] || 'image/png';
        return `data:${mime};base64,${fs.readFileSync(fp).toString('base64')}`;
      }
    } catch {}
    return m;
  });
  return out;
}

export function renderProjectOfflineHtml(projectId) {
  const html = renderProjectDeckHtml(projectId);
  if (!html) return null;
  return inlineLocalAssetUrls(html, projectId);
}

export function renderProjectDeckHtml(projectId) {
  const proj = getProject(projectId);
  if (!proj) return null;
  const slidesJson = JSON.stringify(proj.slides.map((s) => s.html));
  return `<!doctype html>
<html lang="${proj.lang === 'en' ? 'en' : 'zh-CN'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${proj.name.replace(/</g, '&lt;')}</title>
<style>
${proj.themeCss}
html,body{margin:0;height:100%;background:#121316;overflow:hidden}
main{position:absolute;inset:0 0 54px;overflow:hidden}
main:fullscreen{inset:0;background:#0b0c10}
main > section{position:absolute;left:50%;top:50%;transform-origin:center center;box-shadow:0 24px 64px rgba(0,0,0,.45)}
nav{position:fixed;left:0;right:0;bottom:0;height:54px;display:flex;align-items:center;justify-content:center;gap:14px;background:#16171d;color:#f4f4f2;font:13px -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;border-top:1px solid rgba(255,255,255,.08)}
nav button{background:rgba(255,255,255,.1);color:#fff;border:0;border-radius:999px;padding:6px 14px;cursor:pointer;font:inherit}
nav button:hover{background:rgba(255,255,255,.2)}
@page{size:1600px 900px;margin:0}
</style>
</head>
<body>
<main id="stage"></main>
<nav>
  <button id="prevBtn">← 上一页</button>
  <span id="counter">1 / ${proj.slides.length}</span>
  <button id="nextBtn">下一页 →</button>
  <button id="fsBtn">全屏</button>
</nav>
<script>
const SLIDES = ${slidesJson};
let idx = 0;
const stage = document.getElementById('stage');
const counter = document.getElementById('counter');
function fit(){
  const sec = stage.querySelector('section');
  if(!sec) return;
  const s = Math.min(stage.clientWidth / 1600, stage.clientHeight / 900);
  sec.style.transform = 'translate(-50%,-50%) scale(' + s + ')';
}
function show(n){
  idx = Math.max(0, Math.min(SLIDES.length - 1, n));
  stage.innerHTML = SLIDES[idx] || '';
  counter.textContent = (idx + 1) + ' / ' + SLIDES.length;
  fit();
}
document.getElementById('prevBtn').onclick = () => show(idx - 1);
document.getElementById('nextBtn').onclick = () => show(idx + 1);
document.getElementById('fsBtn').onclick = () => document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen?.();
window.addEventListener('resize', fit);
window.addEventListener('keydown', (e) => {
  if(['ArrowRight','ArrowDown',' '].includes(e.key)){ e.preventDefault(); show(idx + 1); }
  if(['ArrowLeft','ArrowUp'].includes(e.key)){ e.preventDefault(); show(idx - 1); }
  if(e.key === 'Home') show(0);
  if(e.key === 'End') show(SLIDES.length - 1);
  if(e.key.toLowerCase() === 'f') document.getElementById('fsBtn').click();
});
show(0);
</script>
</body>
</html>`;
}
