import { initPPTBenchAuth } from '/auth-client.js';

let authCtrl = null;
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const UI_TEXT = {
  zh: {
    nav_lib: '模板风格库', nav_styles: '演示风格', nav_all: '全部模板', nav_free: '免费开放',
    nav_pro: 'Pro 旗舰', nav_liked: '我的收藏', nav_work: '工作流', nav_project: '我的项目',
    nav_compare: '风格对比', nav_agent: 'AI / MCP 接入', nav_scenes: '场景索引',
    top_gallery_title: 'HTML PPT 风格库', mode_collage: '拼图', mode_cover: '封面',
    btn_back: '← 返回', tab_slides: '全页画布', tab_live: '在线演示', tab_spec: '源码与规范',
    all_cat: '全部', search_ph: '搜索风格、配色或场景…',
  },
  en: {
    nav_lib: 'STYLE LIBRARY', nav_styles: 'Slide Decks', nav_all: 'All Templates', nav_free: 'Free Open',
    nav_pro: 'Pro Flagship', nav_liked: 'Saved', nav_work: 'WORKFLOW', nav_project: 'My Projects',
    nav_compare: 'Compare', nav_agent: 'AI & MCP Setup', nav_scenes: 'CATEGORIES',
    top_gallery_title: 'HTML PPT Styles', mode_collage: 'Collage', mode_cover: 'Cover',
    btn_back: '← Back', tab_slides: 'All Slides', tab_live: 'Live Deck', tab_spec: 'Code & Spec',
    all_cat: 'All', search_ph: 'Search styles, colors, scenes…',
  },
};

const CLOUD_PROJS_KEY = 'pptbench-cloud-projects-v1';
const CLOUD_FB_KEY = 'pptbench-cloud-feedback-v1';
let cloudSampleCache = null;

function readCloudStore(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || 'null') || fallback; } catch { return fallback; }
}
function writeCloudStore(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}
function buildCloudThemeCss(tpl) {
  const sw = tpl?.swatch || ['#141518', '#ffffff', '#f5f5f5', '#2563eb'];
  const bg = sw.find((c) => /^#([ef]|d[8-9a-f])/i.test(c)) || '#ffffff';
  const accent = sw[0] || '#141518';
  const dark = sw.find((c) => /^#[0-3]/i.test(c)) || '#111214';
  const isDarkDeck = /^#[0-2]/i.test(sw[0] || '') && !sw.some((c) => /^#f[5-9a-f]/i.test(c));
  const pageBg = isDarkDeck ? dark : bg;
  const pageInk = isDarkDeck ? '#f5f5f5' : '#111214';
  const mutedInk = isDarkDeck ? 'rgba(255,255,255,.58)' : 'rgba(17,18,20,.56)';
  const cardBg = isDarkDeck ? 'rgba(255,255,255,.06)' : '#f5f5f7';
  const line = isDarkDeck ? 'rgba(255,255,255,.12)' : 'rgba(17,18,20,.10)';
  return `:root{--bg:${pageBg};--ink:${pageInk};--muted:${mutedInk};--accent:${accent};--card:${cardBg};--line:${line}}
*{box-sizing:border-box;margin:0;padding:0}
body{width:1600px;height:900px;background:var(--bg);color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","PingFang SC",sans-serif;-webkit-font-smoothing:antialiased}
.slide{position:relative;width:1600px;height:900px;padding:72px 88px;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;background:var(--bg);color:var(--ink)}
.s-head{display:flex;justify-content:space-between;align-items:center;font-size:16px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);border-bottom:1px solid var(--line);padding-bottom:18px}
.s-main{flex:1;display:flex;flex-direction:column;justify-content:center;gap:28px}
.s-cover{display:grid;grid-template-columns:1.08fr .92fr;gap:56px;align-items:center}
.s-kicker{font-size:15px;font-weight:650;letter-spacing:.12em;text-transform:uppercase;color:var(--accent)}
.s-h1{font-size:74px;font-weight:700;line-height:1.08;letter-spacing:-.035em}
.s-h2{font-size:46px;font-weight:680;line-height:1.15;letter-spacing:-.025em}
.s-lead{font-size:24px;line-height:1.55;color:var(--muted);max-width:680px}
.s-photo{width:100%;height:560px;object-fit:cover;border-radius:18px;border:1px solid var(--line)}
.s-kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:28px;margin-top:12px}
.s-card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:38px 34px;display:flex;flex-direction:column;gap:12px}
.s-card b{font-size:62px;font-weight:720;letter-spacing:-.035em;font-variant-numeric:tabular-nums;color:var(--accent)}
.s-card span{font-size:20px;font-weight:600}
.s-card p{font-size:16px;color:var(--muted);line-height:1.5}
.s-bars{display:grid;grid-template-columns:repeat(4,1fr);gap:28px;align-items:end;height:360px;padding-top:24px}
.s-bar-col{display:flex;flex-direction:column;align-items:center;gap:14px;height:100%;justify-content:flex-end}
.s-bar{width:100%;border-radius:14px 14px 6px 6px;background:var(--accent);opacity:.88}
.s-bar-val{font-size:26px;font-weight:700;font-variant-numeric:tabular-nums}
.s-bar-lbl{font-size:17px;color:var(--muted)}
.s-tbl{width:100%;border-collapse:collapse;font-size:20px}
.s-tbl th,.s-tbl td{padding:20px 18px;text-align:left;border-bottom:1px solid var(--line)}
.s-tbl th{font-size:15px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);font-weight:600}
.s-foot{display:flex;justify-content:space-between;font-size:15px;color:var(--muted);border-top:1px solid var(--line);padding-top:16px}`;
}
function makeCloudSlide(layout, idx, name, tpl, lang) {
  const en = lang === 'en';
  const coverImg = tpl?.coverUrl || tpl?.slides?.[0]?.url || '';
  const num = String(idx).padStart(2, '0');
  const brand = tpl?.en || 'PPTBench';
  if (layout === 'cover') {
    return {
      id: `s-${Date.now().toString(36)}-${idx}`,
      index: idx,
      title: en ? 'Cover' : '封面',
      html: `<section class="slide"><div class="s-head"><span>${esc(brand)}</span><span>${num}</span></div><div class="s-main"><div class="s-cover"><div style="display:flex;flex-direction:column;gap:22px"><span class="s-kicker">${esc(tpl?.category || 'PRESENTATION')}</span><h1 class="s-h1">${esc(name)}</h1><p class="s-lead">${en ? 'Click any text on the canvas to edit directly.' : '点击画布上任意文字即可直接编辑内容。'}</p></div>${coverImg ? `<img class="s-photo" src="${esc(coverImg)}" alt="">` : ''}</div></div><div class="s-foot"><span>${esc(name)}</span><span>${num}</span></div></section>`,
    };
  }
  if (layout === 'kpi') {
    return {
      id: `s-${Date.now().toString(36)}-${idx}`,
      index: idx,
      title: en ? 'Key Metrics' : '核心指标',
      html: `<section class="slide"><div class="s-head"><span>${en ? 'KEY METRICS' : '核心指标'}</span><span>${num}</span></div><div class="s-main"><h2 class="s-h2">${en ? 'Annual Highlights' : '年度关键成果'}</h2><div class="s-kpis"><div class="s-card"><b>324%</b><span>${en ? 'YoY Growth' : '同比增长'}</span><p>${en ? 'Core revenue exceeded target.' : '核心业务营收超额达成年度目标。'}</p></div><div class="s-card"><b>98.4%</b><span>${en ? 'Retention' : '客户留存'}</span><p>${en ? 'Enterprise renewal stays high.' : '重点客户年度续约率创历史新高。'}</p></div><div class="s-card"><b>15 min</b><span>${en ? 'Delivery' : '交付耗时'}</span><p>${en ? 'End-to-end automated workflow.' : '全流程自动化提效 87.5%。'}</p></div></div></div><div class="s-foot"><span>${esc(name)}</span><span>${num}</span></div></section>`,
    };
  }
  if (layout === 'chart') {
    return {
      id: `s-${Date.now().toString(36)}-${idx}`,
      index: idx,
      title: en ? 'Quarterly Trend' : '季度趋势',
      html: `<section class="slide"><div class="s-head"><span>${en ? 'TREND' : '趋势分析'}</span><span>${num}</span></div><div class="s-main"><h2 class="s-h2">${en ? 'Quarterly Momentum' : '季度增长曲线'}</h2><div class="s-bars"><div class="s-bar-col"><span class="s-bar-val">42</span><div class="s-bar" style="height:42%"></div><span class="s-bar-lbl">Q1</span></div><div class="s-bar-col"><span class="s-bar-val">64</span><div class="s-bar" style="height:64%"></div><span class="s-bar-lbl">Q2</span></div><div class="s-bar-col"><span class="s-bar-val">81</span><div class="s-bar" style="height:81%"></div><span class="s-bar-lbl">Q3</span></div><div class="s-bar-col"><span class="s-bar-val">100</span><div class="s-bar" style="height:100%"></div><span class="s-bar-lbl">Q4</span></div></div></div><div class="s-foot"><span>${esc(name)}</span><span>${num}</span></div></section>`,
    };
  }
  if (layout === 'table') {
    return {
      id: `s-${Date.now().toString(36)}-${idx}`,
      index: idx,
      title: en ? 'Roadmap' : '推进计划',
      html: `<section class="slide"><div class="s-head"><span>${en ? 'ROADMAP' : '里程碑'}</span><span>${num}</span></div><div class="s-main"><h2 class="s-h2">${en ? 'Execution Plan' : '阶段推进清单'}</h2><table class="s-tbl"><thead><tr><th>${en ? 'Phase' : '阶段'}</th><th>${en ? 'Focus' : '核心事项'}</th><th>${en ? 'Owner' : '负责人'}</th><th>${en ? 'Status' : '状态'}</th></tr></thead><tbody><tr><td>Q1</td><td>${en ? 'Architecture & Prototype' : '方案定型与试点验证'}</td><td>Product</td><td>Done</td></tr><tr><td>Q2</td><td>${en ? 'Scale Rollout' : '核心场景全面上线'}</td><td>Engineering</td><td>In Progress</td></tr><tr><td>Q3</td><td>${en ? 'Global Expansion' : '规模化复制与商业化'}</td><td>Growth</td><td>Planned</td></tr></tbody></table></div><div class="s-foot"><span>${esc(name)}</span><span>${num}</span></div></section>`,
    };
  }
  return {
    id: `s-${Date.now().toString(36)}-${idx}`,
    index: idx,
    title: en ? 'Closing' : '尾页',
    html: `<section class="slide"><div class="s-head"><span>${esc(brand)}</span><span>${num}</span></div><div class="s-main" style="align-items:center;text-align:center"><span class="s-kicker">THANK YOU</span><h1 class="s-h1">${en ? 'Thank You' : '感谢聆听'}</h1><p class="s-lead">${esc(name)}</p></div><div class="s-foot"><span>${esc(brand)}</span><span>${num}</span></div></section>`,
  };
}
function buildCloudStandaloneHtml(proj) {
  const slidesJson = JSON.stringify((proj.slides || []).map((s) => s.html));
  return `<!doctype html><html lang="${proj.lang === 'en' ? 'en' : 'zh-CN'}"><head><meta charset="utf-8"><title>${esc(proj.name)}</title><style>${proj.themeCss || ''}
html,body{margin:0;width:100%;height:100%;overflow:hidden;background:#0d0d0d}
#stage{position:fixed;left:50%;top:50%;width:1600px;height:900px;transform-origin:center center}
#nav{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);display:flex;gap:8px;align-items:center;background:rgba(15,15,18,.78);color:#fff;padding:6px 14px;border-radius:999px;font:500 13px/1 -apple-system,sans-serif;z-index:9}
#nav button{background:none;border:0;color:#fff;cursor:pointer;padding:4px 8px;font-size:14px}
@page{size:1600px 900px;margin:0}</style></head><body><div id="stage"></div><div id="nav"><button onclick="go(-1)">←</button><span id="pg">1 / 1</span><button onclick="go(1)">→</button></div><script>
const S=${slidesJson};let i=0;const st=document.getElementById('stage'),pg=document.getElementById('pg');
function fit(){const s=Math.min(innerWidth/1600,innerHeight/900);st.style.transform='translate(-50%,-50%) scale('+s+')'}
function show(){st.innerHTML=S[i]||'';pg.textContent=(i+1)+' / '+S.length;fit()}
function go(d){i=Math.max(0,Math.min(S.length-1,i+d));show()}
onresize=fit;onkeydown=e=>{if(['ArrowRight','ArrowDown',' '].includes(e.key))go(1);if(['ArrowLeft','ArrowUp'].includes(e.key))go(-1);if(e.key.toLowerCase()==='f'){document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()}};show();
</script></body></html>`;
}
function jsonResp(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
}
const _nativeFetch = window.fetch.bind(window);
window.fetch = async (input, init = {}) => {
  const urlStr = typeof input === 'string' ? input : (input?.url || '');
  if (!state.cloudMode || !urlStr.startsWith('/api/projects')) {
    return _nativeFetch(input, init);
  }
  const method = (init.method || 'GET').toUpperCase();
  const body = init.body && typeof init.body === 'string' ? JSON.parse(init.body) : {};
  const u = new URL(urlStr, location.origin);
  const p = decodeURIComponent(u.pathname);
  const store = readCloudStore(CLOUD_PROJS_KEY, {});
  const fbStore = readCloudStore(CLOUD_FB_KEY, {});

  if (p === '/api/projects' && method === 'GET') {
    const r = await _nativeFetch(input, init);
    const d = await r.json().catch(() => ({ projects: [] }));
    const localList = Object.values(store).map((pr) => ({
      id: pr.id, name: pr.name, templateId: pr.templateId, lang: pr.lang,
      swatch: pr.swatch, slideCount: pr.slides?.length || 0, updatedAt: pr.updatedAt,
    }));
    const merged = [...localList, ...(d.projects || []).filter((sp) => !store[sp.id])];
    return jsonResp({ cloudMode: true, projects: merged, activeId: merged[0]?.id || null });
  }
  if (p === '/api/projects' && method === 'POST') {
    const tpl = state.templates.find((t) => t.id === body.templateId) || state.templates[0];
    const id = `proj-${Date.now().toString(36)}`;
    const name = String(body.name || tpl?.name || '新项目').trim();
    const lang = body.lang === 'en' ? 'en' : 'zh';
    const layouts = ['cover', 'kpi', 'chart', 'table', 'closing'];
    const slides = layouts.map((ly, idx) => makeCloudSlide(ly, idx + 1, name, tpl, lang));
    const proj = {
      id, name, templateId: tpl?.id || 'folio-prism', lang,
      swatch: tpl?.swatch || ['#141518', '#ffffff', '#f5f5f5', '#2563eb'],
      themeCss: buildCloudThemeCss(tpl),
      slides,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    store[id] = proj;
    writeCloudStore(CLOUD_PROJS_KEY, store);
    return jsonResp({ project: proj }, 201);
  }
  if (p === '/api/projects/import-html' && method === 'POST') {
    const rawHtml = String(body.html || '');
    const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
    const themeCss = [...doc.querySelectorAll('style')].map((s) => s.textContent).join('\n');
    const nodes = [...doc.querySelectorAll('section.slide, .slide, main > section, body > section')];
    const slides = (nodes.length ? nodes : [doc.body]).map((el, idx) => ({
      id: `s-${Date.now().toString(36)}-${idx + 1}`,
      index: idx + 1,
      title: (el.querySelector('h1,h2,h3')?.textContent || `第 ${idx + 1} 页`).trim().slice(0, 32),
      html: el.outerHTML || `<section class="slide">${el.innerHTML}</section>`,
    }));
    const id = `imp-${Date.now().toString(36)}`;
    const proj = {
      id, name: String(body.name || doc.title || '导入的 PPT').trim(),
      templateId: 'imported', lang: 'zh', swatch: ['#141518', '#ffffff', '#f5f5f5', '#2563eb'],
      themeCss: themeCss || buildCloudThemeCss(null), slides,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    store[id] = proj;
    writeCloudStore(CLOUD_PROJS_KEY, store);
    return jsonResp({ project: proj }, 201);
  }
  const mProj = p.match(/^\/api\/projects\/([^/]+)$/);
  if (mProj) {
    const id = mProj[1];
    if (method === 'GET') {
      if (store[id]) return jsonResp({ project: store[id] });
      const r = await _nativeFetch(input, init);
      if (r.ok) {
        const d = await r.json();
        if (d.project) { cloudSampleCache = d.project; return jsonResp(d); }
      }
      return jsonResp({ error: '项目不存在' }, 404);
    }
    const cur = store[id] || (cloudSampleCache?.id === id ? structuredClone(cloudSampleCache) : null);
    if (!cur) return jsonResp({ error: '项目不存在' }, 404);
    if (method === 'PATCH') {
      if (body.name) cur.name = String(body.name).trim();
      if (typeof body.themeCss === 'string') cur.themeCss = body.themeCss;
      cur.updatedAt = new Date().toISOString();
      store[id] = cur; writeCloudStore(CLOUD_PROJS_KEY, store);
      return jsonResp({ project: cur });
    }
    if (method === 'DELETE') {
      delete store[id]; writeCloudStore(CLOUD_PROJS_KEY, store);
      return jsonResp({ ok: true });
    }
  }
  const mSlides = p.match(/^\/api\/projects\/([^/]+)\/slides$/);
  if (mSlides && method === 'POST') {
    const id = mSlides[1];
    const cur = store[id] || (cloudSampleCache?.id === id ? structuredClone(cloudSampleCache) : null);
    if (!cur) return jsonResp({ error: '项目不存在' }, 404);
    const tpl = state.templates.find((t) => t.id === cur.templateId);
    const slide = makeCloudSlide(body.layout || 'kpi', cur.slides.length + 1, cur.name, tpl, cur.lang);
    cur.slides.push(slide);
    cur.updatedAt = new Date().toISOString();
    store[id] = cur; writeCloudStore(CLOUD_PROJS_KEY, store);
    return jsonResp({ project: cur, slide });
  }
  const mSlideOne = p.match(/^\/api\/projects\/([^/]+)\/slides\/([^/]+)$/);
  if (mSlideOne) {
    const [, id, sid] = mSlideOne;
    const cur = store[id] || (cloudSampleCache?.id === id ? structuredClone(cloudSampleCache) : null);
    if (!cur) return jsonResp({ error: '项目不存在' }, 404);
    if (method === 'PUT') {
      const s = cur.slides.find((x) => x.id === sid);
      if (s) { if (typeof body.html === 'string') s.html = body.html; if (body.title) s.title = body.title; }
      cur.updatedAt = new Date().toISOString();
      store[id] = cur; writeCloudStore(CLOUD_PROJS_KEY, store);
      return jsonResp({ project: cur });
    }
    if (method === 'DELETE') {
      cur.slides = cur.slides.filter((x) => x.id !== sid).map((x, idx) => ({ ...x, index: idx + 1 }));
      cur.updatedAt = new Date().toISOString();
      store[id] = cur; writeCloudStore(CLOUD_PROJS_KEY, store);
      return jsonResp({ project: cur });
    }
  }
  const mReorder = p.match(/^\/api\/projects\/([^/]+)\/reorder$/);
  if (mReorder && method === 'POST') {
    const id = mReorder[1];
    const cur = store[id] || (cloudSampleCache?.id === id ? structuredClone(cloudSampleCache) : null);
    if (!cur) return jsonResp({ error: '项目不存在' }, 404);
    const byId = new Map(cur.slides.map((s) => [s.id, s]));
    cur.slides = (body.slideIds || []).map((sid, idx) => ({ ...byId.get(sid), index: idx + 1 })).filter((s) => s.id);
    store[id] = cur; writeCloudStore(CLOUD_PROJS_KEY, store);
    return jsonResp({ project: cur });
  }
  const mAssets = p.match(/^\/api\/projects\/([^/]+)\/assets$/);
  if (mAssets && method === 'POST') {
    return jsonResp({ url: body.dataUrl || '' });
  }
  const mFb = p.match(/^\/api\/projects\/([^/]+)\/feedback(?:\/([^/]+))?$/);
  if (mFb) {
    const [, id, fid] = mFb;
    const list = fbStore[id] || [];
    if (method === 'GET') return jsonResp({ feedback: list });
    if (method === 'POST') {
      const item = { id: `fb-${Date.now().toString(36)}`, status: 'open', ...body, createdAt: new Date().toISOString() };
      fbStore[id] = [item, ...list]; writeCloudStore(CLOUD_FB_KEY, fbStore);
      return jsonResp({ item, feedback: fbStore[id] });
    }
    if (method === 'PATCH' && fid) {
      fbStore[id] = list.map((x) => (x.id === fid ? { ...x, status: body.status || x.status } : x));
      writeCloudStore(CLOUD_FB_KEY, fbStore);
      return jsonResp({ feedback: fbStore[id] });
    }
    if (method === 'DELETE' && fid) {
      fbStore[id] = list.filter((x) => x.id !== fid);
      writeCloudStore(CLOUD_FB_KEY, fbStore);
      return jsonResp({ feedback: fbStore[id] });
    }
  }
  return _nativeFetch(input, init);
};

const state = {
  cloudMode: false,
  uiLang: localStorage.getItem('slidebench-lang') === 'en' ? 'en' : 'zh',
  deckLang: 'zh',
  templates: [],
  categories: [],
  likes: {},
  license: { unlocked: false, maskedKey: '' },
  mcpAgents: {},
  activeMcpAgent: 'claude',
  agLang: 'zh',
  view: 'gallery', // gallery | detail | project | compare | agent
  collection: 'all', // all | free | pro | liked
  category: '全部',
  search: '',
  thumbMode: 'collage',
  detailId: null,
  detailData: null,
  detailTab: 'slides',
  lightboxIdx: -1,
  cmpLeft: 'bloom-year',
  cmpRight: 'vector-photo',
  // My Projects state
  projects: [],
  activeProject: null,
  activeSlideId: null,
  projViewMode: 'edit', // overview | edit
  annotating: false,
  projFeedback: [],
  codeDrawerTab: 'html',
  dirty: false,
  // Checkout polling
  pollTimer: null,
  currentOrderId: null,
  newProjLang: 'zh',
  newProjMode: 'full',
};

let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

async function copyText(text, okMsg = '已复制到剪贴板') {
  try {
    await navigator.clipboard.writeText(text);
    toast(okMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast(okMsg);
  }
}

function swatchesHtml(colors = []) {
  return `<span class="sw" aria-hidden="true">${colors.slice(0, 4).map((c) => `<i style="background:${esc(c)}"></i>`).join('')}</span>`;
}

function simpleMdToHtml(md) {
  const lines = String(md || '').split('\n');
  let html = '', inUl = false, inOl = false;
  const close = () => { if (inUl) { html += '</ul>'; inUl = false; } if (inOl) { html += '</ol>'; inOl = false; } };
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { close(); continue; }
    if (line.startsWith('## ')) { close(); html += `<h2>${inline(line.slice(3))}</h2>`; }
    else if (line.startsWith('- ')) { if (inOl) { html += '</ol>'; inOl = false; } if (!inUl) { html += '<ul>'; inUl = true; } html += `<li>${inline(line.slice(2))}</li>`; }
    else if (/^\d+\.\s/.test(line)) { if (inUl) { html += '</ul>'; inUl = false; } if (!inOl) { html += '<ol>'; inOl = true; } html += `<li>${inline(line.replace(/^\d+\.\s/, ''))}</li>`; }
    else { close(); html += `<p>${inline(line)}</p>`; }
  }
  close();
  return html;
}

function applyUiLanguage() {
  const dict = UI_TEXT[state.uiLang] || UI_TEXT.zh;
  document.documentElement.lang = state.uiLang === 'en' ? 'en' : 'zh-CN';
  $('#uiLangBtn').textContent = state.uiLang === 'en' ? '中' : 'EN';
  $('#searchInput').placeholder = dict.search_ph;
  $$('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (dict[key]) el.textContent = dict[key];
  });
  updateProUi();
  authCtrl?.refreshLang?.();
}

function updateProUi() {
  const en = state.uiLang === 'en';
  const unlocked = Boolean(state.license?.unlocked);
  const btn = $('#sideProBtn');
  btn.classList.toggle('is-unlocked', unlocked);
  if (unlocked) {
    $('#sideProTitle').textContent = 'PPTBench Pro';
    $('#sideProPrice').textContent = en ? 'ACTIVE' : '已激活';
    $('#sideProSub').textContent = state.license.maskedKey || 'Pro';
  } else {
    $('#sideProTitle').textContent = en ? 'Pro' : 'Pro 买断';
    $('#sideProPrice').textContent = en ? '$14.9' : '¥99';
    $('#sideProSub').textContent = en ? '24 styles · MCP' : '24 套双语源码 · MCP';
  }
  // Update Agent Hub Pro card
  const fullKey = state.license.key || state.license.maskedKey || '';
  $('#agProActionBtn').textContent = unlocked ? (en ? 'Copy Command' : '复制命令') : (en ? '🔒 Unlock Pro' : '🔒 解锁 Pro');
  $('#agActivateCmd').textContent = unlocked
    ? `npx -y pptbench activate ${fullKey}`
    : 'npx -y pptbench activate [🔒 开通后显示专属授权码]';
  authCtrl?.refreshAuthSession?.();
}

function moveCatGlider() {
  const active = $('#cats .cat.is-on');
  const glider = $('#catGlider');
  if (!active || !glider) return;
  glider.style.width = `${active.offsetWidth}px`;
  glider.style.transform = `translateX(${active.offsetLeft}px)`;
}

function renderCategories() {
  const allLbl = UI_TEXT[state.uiLang].all_cat;
  if (state.category === '全部' || state.category === 'All') state.category = allLbl;
  const cats = [allLbl, ...state.categories];
  const bar = $('#cats');
  bar.innerHTML = `<div class="glider" id="catGlider" aria-hidden="true"></div>` + cats
    .map((c) => `<button type="button" class="cat${c === state.category ? ' is-on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`)
    .join('');

  $('#sideScenes').innerHTML = state.categories
    .map((c) => `<button type="button" class="sb-scene-chip${c === state.category && state.view === 'gallery' ? ' is-on' : ''}" data-scene="${esc(c)}">${esc(c)}</button>`)
    .join('');
  requestAnimationFrame(moveCatGlider);
}

function updateCounts() {
  $('#cntAll').textContent = state.templates.length;
  $('#cntFree').textContent = state.templates.filter((t) => t.tier === 'free').length;
  $('#cntPro').textContent = state.templates.filter((t) => t.tier === 'pro').length;
  $('#cntLiked').textContent = Object.values(state.likes).filter(Boolean).length;
  $('#cntProjects').textContent = state.projects.length;
}

function filteredTemplates() {
  const q = state.search.trim().toLowerCase();
  const allLbl = UI_TEXT[state.uiLang].all_cat;
  return state.templates.filter((t) => {
    if (state.collection === 'free' && t.tier !== 'free') return false;
    if (state.collection === 'pro' && t.tier !== 'pro') return false;
    if (state.collection === 'liked' && !state.likes[t.id]) return false;
    if (state.category !== allLbl && t.category !== state.category) return false;
    if (q) {
      const hay = `${t.name} ${t.en} ${t.subtitle} ${t.category} ${t.summary} ${(t.interactive || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderGallery() {
  const en = state.uiLang === 'en';
  const grid = $('#grid');
  const list = filteredTemplates();
  grid.classList.toggle('is-cover-mode', state.thumbMode === 'cover');
  $('#galleryCount').textContent = en ? `${list.length} Decks` : `${list.length} 套`;
  $('#emptyState').hidden = list.length > 0;

  grid.innerHTML = list.map((t, idx) => {
    const imgSrc = state.thumbMode === 'cover' ? (t.coverUrl || t.collageUrl || '') : (t.collageUrl || t.coverUrl || '');
    const isPro = t.tier === 'pro';
    const isLocked = isPro && !state.license?.unlocked;
    const isLiked = Boolean(state.likes[t.id]);
    const pillText = t.id === 'echo-one'
      ? `${t.pages}${en ? 'p' : ' 页'} · Three.js 3D`
      : `${t.pages}${en ? 'p' : ' 页'} · ${t.category}`;
    const copyLabel = isLocked ? '🔒 Pro' : (en ? 'Code' : '复制代码');

    return `<article class="gcard" data-id="${esc(t.id)}" style="--i:${idx}">
      <div class="gcard-stage">
        <div class="gcard-poster">
          ${imgSrc ? `<img src="${esc(imgSrc)}" alt="${esc(t.name)}" loading="${idx < 6 ? 'eager' : 'lazy'}" decoding="async">` : ''}
          <span class="gcard-pill-badge">${esc(pillText)}</span>
        </div>
        <div class="gcard-dock">
          <button class="dock-play" type="button" data-play-id="${esc(t.id)}">▶ ${en ? 'Live' : '演示'}</button>
          <span class="gcard-dock-sep" aria-hidden="true"></span>
          <button class="dock-copy" type="button" data-load-proj-id="${esc(t.id)}" title="${en ? 'Load full deck into My Projects' : '一键将整套 PPT 载入我的项目在线编辑'}">${en ? 'Edit' : '载入项目'}</button>
          <span class="gcard-dock-sep" aria-hidden="true"></span>
          <button class="dock-copy" type="button" data-pptx-id="${esc(t.id)}">PPTX</button>
          <span class="gcard-dock-sep" aria-hidden="true"></span>
          <button class="dock-copy" type="button" data-code-id="${esc(t.id)}">${esc(copyLabel)}</button>
        </div>
      </div>
      <div class="gcard-meta">
        <div class="gcard-meta-main">
          <div class="gcard-title">
            ${swatchesHtml(t.swatch)}
            <b>${esc(t.name)}</b>
            ${isPro ? '<span class="gcard-pro-pill">PRO</span>' : ''}
            <span class="gcard-bi-pill">中/EN</span>
          </div>
          <div class="gcard-scene">${esc(t.en)} · ${esc(t.subtitle)}</div>
        </div>
        <button class="like-btn${isLiked ? ' is-on' : ''}" type="button" data-like-id="${esc(t.id)}" aria-label="收藏">
          <svg viewBox="0 0 24 24"><path d="M12 20.4l-1.3-1.2C5.6 14.6 2.5 11.8 2.5 8.3A4.7 4.7 0 0 1 7.2 3.6c1.8 0 3.5.9 4.8 2.3 1.3-1.4 3-2.3 4.8-2.3a4.7 4.7 0 0 1 4.7 4.7c0 3.5-3.1 6.3-8.2 10.9L12 20.4Z"/></svg>
        </button>
      </div>
    </article>`;
  }).join('');
}

async function loadTemplateIntoProject(id, lang = state.deckLang, triggerBtn = null) {
  const tpl = state.templates.find((t) => t.id === id) || state.detailData;
  if (tpl?.tier === 'pro' && !state.license?.unlocked) {
    openProModal(`载入「${tpl.name}」到我的项目需要 PPTBench Pro`);
    return;
  }
  const orig = triggerBtn?.textContent || '';
  if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = '载入中…'; }
  const langTag = lang === 'en' ? 'EN' : '中文';
  toast(`正在将「${tpl?.name || id}」（${tpl?.pages || ''}页 · ${langTag}）载入我的项目…`);
  try {
    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        templateId: id,
        lang: lang === 'en' ? 'en' : 'zh',
        mode: 'full',
        name: `${tpl?.name || id}${lang === 'en' ? ' (EN)' : ''}`,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.project) throw new Error(data.error || '载入失败');
    state.projViewMode = 'overview';
    toast(`✓ 已将「${data.project.name}」（共 ${data.project.slides.length} 页）载入我的项目`);
    await openProjectsView(data.project.id);
  } catch (err) {
    toast(`载入项目失败：${err.message}`);
  } finally {
    if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = orig; }
  }
}

async function copyCodeById(id, lang = state.deckLang, slideIndex = 0) {
  const tpl = state.templates.find((t) => t.id === id) || state.detailData;
  if (tpl?.tier === 'pro' && !state.license?.unlocked) {
    openProModal(`复制「${tpl.name}」完整源码需要 PPTBench Pro`);
    return;
  }
  try {
    const q = new URLSearchParams({ lang });
    if (slideIndex) q.set('slide', String(slideIndex));
    const res = await fetch(`/api/code/${encodeURIComponent(id)}?${q}`, {
      headers: authCtrl?.getAuthHeaders?.() || {},
    });
    const data = await res.json();
    if ((res.status === 403 || res.status === 402) && (data.code === 'PRO_REQUIRED' || data.error === 'PRO_REQUIRED')) {
      openProModal(data.message || data.error || `复制「${tpl?.name || id}」完整源码需要 PPTBench Pro`);
      return;
    }
    if (!res.ok || !data.code) throw new Error(data.error || '加载失败');
    const charLen = data.charCount || data.code.length || 0;
    await copyText(data.code, `已复制「${data.name}」[${lang.toUpperCase()}] 源码（${(charLen / 1000).toFixed(1)}K）`);
  } catch (err) {
    toast(`复制代码失败：${err.message}`);
  }
}

async function copyPromptById(id, lang = state.deckLang, slideIndex = 0) {
  try {
    const q = new URLSearchParams({ lang });
    if (slideIndex) q.set('slide', String(slideIndex));
    const res = await fetch(`/api/prompt/${encodeURIComponent(id)}?${q}`);
    const data = await res.json();
    if (!res.ok || !data.prompt) throw new Error(data.error || '加载失败');
    await copyText(data.prompt, `已复制「${data.name}」AI 设计规范提示词`);
  } catch (err) {
    toast(`复制失败：${err.message}`);
  }
}

async function exportPptxById(id, triggerBtn = null, lang = state.deckLang) {
  const tpl = state.templates.find((t) => t.id === id) || state.detailData;
  if (tpl?.tier === 'pro' && !state.license?.unlocked) {
    openProModal(`导出「${tpl.name}」原生可编辑 PPTX 需要 PPTBench Pro`);
    return;
  }
  const orig = triggerBtn?.textContent || '';
  if (triggerBtn) { triggerBtn.disabled = true; triggerBtn.textContent = '生成中…'; }
  toast(`正在生成「${tpl?.name || id}」[${lang.toUpperCase()}] 原生可编辑带动画 PPTX…`);
  try {
    const res = await fetch(`/api/export-pptx/${encodeURIComponent(id)}?lang=${encodeURIComponent(lang)}`);
    if (res.status === 403) {
      const err = await res.json().catch(() => ({}));
      openProModal(err.error || '需要开通 PPTBench Pro');
      return;
    }
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || `HTTP ${res.status}`);
    }
    const blob = await res.blob();
    const cd = res.headers.get('content-disposition') || '';
    const m = cd.match(/filename\*=UTF-8''([^;]+)/i);
    const filename = m ? decodeURIComponent(m[1]) : `${tpl?.en || id}.pptx`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(`已导出 ${filename}`);
  } catch (err) {
    toast(`导出 PPTX 失败：${err.message}`);
  } finally {
    if (triggerBtn) { triggerBtn.disabled = false; triggerBtn.textContent = orig; }
  }
}

async function toggleLike(id) {
  const res = await fetch('/api/likes', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }),
  });
  const data = await res.json();
  state.likes = data.likes || {};
  updateCounts();
  renderGallery();
  toast(data.liked ? '已加入我的收藏' : '已取消收藏');
}

function setActiveTopAndStage() {
  const v = state.view;
  $('#galleryTopBar').hidden = v !== 'gallery';
  $('#detailBar').hidden = v !== 'detail';
  $('#projectTopBar').hidden = v !== 'project';
  $('#sectionTopBar').hidden = !(v === 'compare' || v === 'agent');

  $('#gallerySec').hidden = v !== 'gallery';
  $('#detailSec').hidden = v !== 'detail';
  $('#projectSec').hidden = v !== 'project';
  $('#compareSec').hidden = v !== 'compare';
  $('#agentSec').hidden = v !== 'agent';

  const en = state.uiLang === 'en';
  if (v === 'compare') {
    $('#sectionTopTitle').textContent = en ? 'Compare Styles' : '风格横向对比';
    $('#sectionTopSub').textContent = en ? 'Compare two HTML PPT templates side by side' : '并排审视两套 HTML PPT 模板的 1+6 缩略拼图、配色与交互特性';
  } else if (v === 'agent') {
    $('#sectionTopTitle').textContent = en ? 'AI & MCP Integration' : 'AI & MCP 接入';
    $('#sectionTopSub').textContent = en ? 'Connect PPTBench MCP to Claude Code, Cursor, Codex & copy clean HTML code directly' : '一键挂载标准 MCP 工具到 Claude Code / Cursor / Codex，或直接复制干净源码';
  }

  $$('#sideNav button[data-view]').forEach((b) => {
    const on = b.dataset.view === v && (v !== 'gallery' || b.dataset.col === state.collection);
    b.classList.toggle('is-on', on);
  });
  const libTree = $('.sb-tree[data-tree="library"]');
  if (libTree) libTree.classList.toggle('has-active', v === 'gallery' || v === 'detail');

  $$('#sideScenes .sb-scene-chip').forEach((b) => {
    b.classList.toggle('is-on', v === 'gallery' && b.dataset.scene === state.category);
  });

  if (v === 'gallery') requestAnimationFrame(moveCatGlider);
  if (v !== 'project') $('#stage').scrollTop = 0;
}

// ================================================================
// DETAIL VIEW (WITH ZH / EN BILINGUAL SWITCHER & DIRECT CODE)
// ================================================================
function currentDeckUrl(d) {
  if (!d) return '';
  return state.deckLang === 'en' ? (d.deckUrlEn || d.deckUrl) : d.deckUrl;
}

async function openDetail(id, initialTab = 'slides') {
  state.view = 'detail';
  state.detailId = id;
  state.detailTab = initialTab;
  state.deckLang = state.uiLang;
  setActiveTopAndStage();

  $$('#detailDeckLang button').forEach((b) => b.classList.toggle('is-on', b.dataset.dlang === state.deckLang));
  await loadDetailContent();
  switchDetailTab(initialTab);
  history.replaceState(null, '', `#style/${encodeURIComponent(id)}`);
}

async function loadDetailContent() {
  const id = state.detailId;
  if (!id) return;
  const res = await fetch(`/api/templates/${encodeURIComponent(id)}?lang=${state.deckLang}`);
  if (!res.ok) return;
  const d = await res.json();
  state.detailData = d;

  $('#detailSwatch').innerHTML = (d.swatch || []).slice(0, 4).map((c) => `<i style="background:${esc(c)}"></i>`).join('');
  $('#detailName').textContent = d.name;
  $('#detailEn').textContent = `${d.en} · ${d.pages}p`;
  $('#liveOpenTab').href = currentDeckUrl(d);

  const isLocked = d.tier === 'pro' && !state.license?.unlocked;
  $('#detailCopyCodeBtn').textContent = isLocked ? '🔒 复制代码' : '复制代码';

  const pdfBtn = $('#detailPdfBtn');
  if (d.pdfUrl) { pdfBtn.href = d.pdfUrl; pdfBtn.hidden = false; } else { pdfBtn.hidden = true; }

  $('#detailSummary').textContent = d.summary;
  $('#detailTags').innerHTML = [
    d.tier === 'pro' ? 'PRO' : 'FREE',
    '中 / EN 双语',
    d.category,
    `${d.pages} 页 ${d.aspect}`,
    ...(d.interactive || []),
  ].map((t) => `<span class="board-tag-pill">${esc(t)}</span>`).join('');

  const collageSet = new Set((d.collageSlides || []).map((x) => Number(String(x).replace(/\D/g, ''))));
  $('#slidesGrid').innerHTML = (d.slides || []).map((s, i) => `
    <article class="slide-card" data-slide-idx="${i}" style="--i:${i}">
      <div class="slide-frame">
        <img src="${esc(s.url)}" alt="${esc(s.title)}" loading="${i < 9 ? 'eager' : 'lazy'}" decoding="async">
        ${collageSet.has(s.index) ? '<span class="slide-featured-dot">缩略入选</span>' : ''}
      </div>
      <div class="slide-cap">
        <span class="slide-num">${String(s.index).padStart(2, '0')}</span>
        <span class="slide-ttl">${esc(s.title)}</span>
        <button class="slide-copy-mini" type="button" data-copy-slide="${s.index}">复制代码</button>
      </div>
    </article>
  `).join('');

  $('#specPalette').innerHTML = (d.swatch || []).map((hex) => `
    <button class="pal-chip" type="button" data-copy-hex="${esc(hex)}">
      <div class="pal-swatch" style="background:${esc(hex)}"></div>
      <span class="pal-hex">${esc(hex.toUpperCase())}</span>
    </button>
  `).join('');
  const typo = d.typography || {};
  $('#specTypo').innerHTML = `
    <div class="typo-box"><span>Display</span><b>${esc(typo.display || '—')}</b></div>
    <div class="typo-box"><span>Body</span><b>${esc(typo.body || '—')}</b></div>
    <div class="typo-box"><span>Mono</span><b>${esc(typo.mono || '—')}</b></div>
  `;
  $('#specCollageImg').src = d.collageUrl || d.coverUrl || '';
  $('#specGuide').innerHTML = simpleMdToHtml(d.guide);
  $('#specTokens').textContent = d.tokens || '';

  if (isLocked) {
    $('#specCodePre').textContent = '🔒 该风格为 PPTBench Pro 商业旗舰版，点击上方「复制代码」或左下角「Pro 一次买断 ¥99」即可永久解锁完整 HTML/CSS/JS 源码。';
  } else {
    $('#specCodePre').textContent = '正在提取精简 HTML/CSS/JS 源码…';
    fetch(`/api/code/${encodeURIComponent(id)}?lang=${state.deckLang}`, {
      headers: authCtrl?.getAuthHeaders?.() || {},
    })
      .then((r) => r.json())
      .then((c) => {
        if (state.detailId === id) $('#specCodePre').textContent = c.code || '';
      });
  }

  if (state.detailTab === 'live') {
    const frame = $('#liveDeckFrame');
    attachIframeFullscreenExit(frame);
    frame.src = currentDeckUrl(d);
  }
}

function switchDetailTab(tab) {
  state.detailTab = tab;
  $$('#detailTabs button').forEach((b) => b.classList.toggle('is-on', b.dataset.dtab === tab));
  $('#detailSlidesPane').hidden = tab !== 'slides';
  $('#detailLivePane').hidden = tab !== 'live';
  $('#detailSpecPane').hidden = tab !== 'spec';

  const frame = $('#liveDeckFrame');
  if (tab === 'live' && state.detailData) {
    const targetUrl = currentDeckUrl(state.detailData);
    if (frame.getAttribute('src') !== targetUrl) {
      attachIframeFullscreenExit(frame);
      frame.src = targetUrl;
    }
  } else if (tab !== 'live') {
    frame.removeAttribute('src');
  }
}

// ================================================================
// MY PROJECTS — IN-BROWSER WYSIWYG HTML PPT EDITOR
// ================================================================
async function refreshProjectsList() {
  const res = await fetch('/api/projects');
  const data = await res.json();
  if (data.cloudMode) state.cloudMode = true;
  state.projects = data.projects || [];
  updateCounts();
  return data.activeId || data.activeProjectId;
}

async function openProjectsView(projectId = null) {
  state.view = 'project';
  $('#liveDeckFrame').removeAttribute('src');
  setActiveTopAndStage();
  const activeId = await refreshProjectsList();
  const targetId = projectId || state.activeProject?.id || activeId;

  if (!state.projects.length || !targetId) {
    $('#projEmpty').hidden = false;
    $('#projStudio').hidden = true;
    $('#projOverviewWrap').hidden = true;
    $('#projSelect').innerHTML = '<option value="">暂无项目</option>';
    return;
  }

  $('#projEmpty').hidden = true;
  $('#projSelect').innerHTML = state.projects
    .map((p) => `<option value="${esc(p.id)}">${esc(p.name)} (${p.slideCount}页)</option>`)
    .join('');
  $('#projSelect').value = targetId;

  await loadProject(targetId);
  history.replaceState(null, '', `#project/${encodeURIComponent(targetId)}`);
}

function applyProjectViewMode() {
  const isOv = state.projViewMode === 'overview';
  $$('#projViewSeg button').forEach((b) => b.classList.toggle('is-on', b.dataset.pview === state.projViewMode));
  $('#projOverviewWrap').hidden = !isOv;
  $('#projStudio').hidden = isOv;
  if (isOv) {
    renderProjectOverview();
  } else {
    loadActiveSlideIntoEditor();
    requestAnimationFrame(fitProjectEditorCanvas);
  }
}

async function loadProjectFeedback(projectId) {
  if (!projectId) return;
  const r = await fetch(`/api/projects/${encodeURIComponent(projectId)}/feedback`);
  if (!r.ok) return;
  const d = await r.json();
  state.projFeedback = d.feedback || [];
  renderProjectFeedback();
}

function renderProjectFeedback() {
  const openItems = state.projFeedback.filter((i) => i.status !== 'resolved');
  $('#projFbCount').textContent = openItems.length;
  $('#projFbDrawerCnt').textContent = openItems.length;
  const list = $('#projFbList');
  if (!state.projFeedback.length) {
    list.innerHTML = '<div style="font-size:12.5px;color:var(--muted);padding:16px 6px;text-align:center">暂无批注 · 按 C 键点击画布元素添加修改意见</div>';
    return;
  }
  list.innerHTML = state.projFeedback.map((fb) => `
    <div class="fb-card${fb.status === 'resolved' ? ' is-resolved' : ''}" data-fbid="${esc(fb.id)}">
      <div class="fb-card-head">
        <b>第 ${fb.slideIndex} 页 · ${esc(fb.selector || '画布')}</b>
        <span>${fb.status === 'resolved' ? '✓ 已解决' : '待修改'}</span>
      </div>
      ${fb.excerpt ? `<div class="fb-card-excerpt">${esc(fb.excerpt)}</div>` : ''}
      <div class="fb-card-note">${esc(fb.note)}</div>
      <div class="fb-card-acts">
        <button type="button" data-fb-jump="${esc(fb.slideId)}">定位该页</button>
        <button type="button" data-fb-toggle="${esc(fb.id)}" data-fb-next="${fb.status === 'resolved' ? 'open' : 'resolved'}">${fb.status === 'resolved' ? '重新打开' : '标为已解决'}</button>
        <button type="button" data-fb-del="${esc(fb.id)}">删除</button>
      </div>
    </div>
  `).join('');
}

function renderProjectOverview() {
  const proj = state.activeProject;
  if (!proj) return;
  $('#projOvTitle').textContent = `${proj.name} · 共 ${proj.slides.length} 页`;
  const fbBySlide = {};
  state.projFeedback.filter((f) => f.status !== 'resolved').forEach((f) => {
    fbBySlide[f.slideId] = (fbBySlide[f.slideId] || 0) + 1;
  });
  const grid = $('#projOvGrid');
  grid.innerHTML = proj.slides.map((s) => {
    const fbCnt = fbBySlide[s.id] || 0;
    return `<article class="proj-ov-card${s.id === state.activeSlideId ? ' is-on' : ''}" data-ov-sid="${esc(s.id)}">
      <div class="proj-ov-thumb"><iframe loading="lazy" tabindex="-1" title="${esc(s.title)}"></iframe></div>
      <div class="proj-ov-foot">
        <b>${String(s.index).padStart(2, '0')}</b>
        <span>${esc(s.title)}</span>
        ${fbCnt ? `<em class="proj-ov-fb-tag">${fbCnt} 批注</em>` : ''}
      </div>
    </article>`;
  }).join('');

  // Hydrate each thumbnail iframe scaled cleanly to container width
  requestAnimationFrame(() => {
    $$('.proj-ov-card', grid).forEach((card, i) => {
      const slide = proj.slides[i];
      const box = card.querySelector('.proj-ov-thumb');
      const fr = card.querySelector('iframe');
      if (!slide || !box || !fr) return;
      const scale = box.clientWidth / 1600;
      fr.style.transform = `scale(${scale})`;
      fr.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><style>${proj.themeCss}\nhtml,body{margin:0;width:1600px;height:900px;overflow:hidden;background:#fff}</style></head><body>${slide.html}</body></html>`;
    });
  });
}

async function loadProject(projectId) {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}`);
  if (!res.ok) return;
  const data = await res.json();
  state.activeProject = data.project;
  state.dirty = false;
  if (!state.activeProject.slides.some((s) => s.id === state.activeSlideId)) {
    state.activeSlideId = state.activeProject.slides[0]?.id || null;
  }
  await loadProjectFeedback(projectId);
  renderProjectRail();
  applyProjectViewMode();
}

function renderProjectRail() {
  const proj = state.activeProject;
  if (!proj) return;
  $('#projSlideCount').textContent = `${proj.slides.length} 页`;
  $('#projSlideList').innerHTML = proj.slides.map((s, i) => `
    <div class="proj-slide-item${s.id === state.activeSlideId ? ' is-on' : ''}" data-psid="${esc(s.id)}">
      <span class="psi-num">${String(i + 1).padStart(2, '0')}</span>
      <span class="psi-ttl">${esc(s.title)}</span>
      <span class="psi-acts">
        <button type="button" data-move-up="${esc(s.id)}" title="上移">↑</button>
        <button type="button" data-move-dn="${esc(s.id)}" title="下移">↓</button>
        <button type="button" data-del-slide="${esc(s.id)}" title="删除">×</button>
      </span>
    </div>
  `).join('');
}

function fitProjectEditorCanvas() {
  const stage = $('#projCanvasStage');
  const scaler = $('#projCanvasScaler');
  const frame = $('#projEditorFrame');
  if (!stage || !scaler || !frame || $('#projStudio').hidden) return;
  const availW = Math.max(320, stage.clientWidth - 36);
  const availH = Math.max(200, stage.clientHeight - 36);
  const scale = Math.min(availW / 1600, availH / 900);
  scaler.style.width = `${Math.round(1600 * scale)}px`;
  scaler.style.height = `${Math.round(900 * scale)}px`;
  frame.style.transform = `scale(${scale})`;
}

let autoSaveTimer = null;
function loadActiveSlideIntoEditor() {
  const proj = state.activeProject;
  const slide = proj?.slides.find((s) => s.id === state.activeSlideId);
  if (!proj || !slide) return;

  const docHtml = `<!doctype html><html lang="${proj.lang === 'en' ? 'en' : 'zh-CN'}"><head><meta charset="utf-8">
<style>
${proj.themeCss}
html,body{margin:0;width:1600px;height:900px;overflow:hidden;background:#fff}
[contenteditable="true"]:hover{outline:1.5px dashed rgba(47,107,255,.55);outline-offset:3px;cursor:text}
[contenteditable="true"]:focus{outline:2px solid #2f6bff;outline-offset:3px;border-radius:4px}
img.sb-img-sel{outline:3px solid #2f6bff;outline-offset:-3px}
.sb-photo-box{cursor:pointer}
</style></head><body>${slide.html}</body></html>`;

  const frame = $('#projEditorFrame');
  frame.srcdoc = docHtml;
  frame.onload = () => {
    const doc = frame.contentDocument;
    if (!doc) return;
    // Enable direct click-to-edit on every text-bearing element
    doc.querySelectorAll('h1,h2,h3,h4,p,span,b,th,td,li,.sb-kicker,.sb-num,.sb-card-ttl,.sb-card-desc,.sb-bar-val,.sb-bar-lbl').forEach((el) => {
      if (el.children.length === 0 || [...el.children].every((c) => ['BR', 'SPAN', 'EM', 'STRONG', 'B', 'I'].includes(c.tagName))) {
        el.setAttribute('contenteditable', 'true');
      }
    });
    // Track clicked image for 1-click replacement OR handle C-key Annotation Mode
    doc.addEventListener('mouseover', (ev) => {
      if (!state.annotating) return;
      doc.querySelectorAll('.sb-ann-hover').forEach((x) => x.classList.remove('sb-ann-hover'));
      const t = ev.target.closest('h1,h2,h3,p,table,tr,svg,img,div,li,section');
      if (t) t.classList.add('sb-ann-hover');
    });
    doc.addEventListener('click', async (ev) => {
      if (state.annotating) {
        ev.preventDefault();
        ev.stopPropagation();
        const t = ev.target.closest('h1,h2,h3,p,table,svg,img,div,li,section') || ev.target;
        const selector = t.tagName.toLowerCase() + (t.className && typeof t.className === 'string' ? '.' + t.className.trim().split(/\s+/).filter((c) => !c.startsWith('sb-ann')).slice(0, 2).join('.') : '');
        const excerpt = (t.innerText || t.getAttribute?.('alt') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
        const note = prompt(`给 AI 添加第 ${slide.index} 页批注（${selector}）：\n原文：${excerpt || '图形/画布'}`, '');
        if (note && note.trim()) {
          const r = await fetch(`/api/projects/${encodeURIComponent(proj.id)}/feedback`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ slideId: slide.id, slideIndex: slide.index, selector, excerpt, note: note.trim(), x: ev.clientX, y: ev.clientY }),
          });
          if (r.ok) {
            const d = await r.json();
            state.projFeedback = d.feedback || [];
            renderProjectFeedback();
            $('#projFbDrawer').hidden = false;
            requestAnimationFrame(fitProjectEditorCanvas);
            toast('✓ 批注已保存，AI 可通过 MCP 读取或点击「复制给 AI」');
          }
        }
        return;
      }
      const box = ev.target.closest('img, .sb-photo-box');
      doc.querySelectorAll('.sb-img-sel').forEach((x) => x.classList.remove('sb-img-sel'));
      if (box) {
        const img = box.tagName === 'IMG' ? box : box.querySelector('img');
        if (img) img.classList.add('sb-img-sel');
        frame._selectedImgBox = box;
      }
    }, true);
    const annStyle = doc.createElement('style');
    annStyle.textContent = `.sb-ann-hover{outline:2.5px solid #2f6bff !important;outline-offset:3px;cursor:crosshair !important;background-color:rgba(47,107,255,.06)}`;
    doc.head.appendChild(annStyle);
    doc.addEventListener('input', () => {
      state.dirty = true;
      $('#projSaveStatus').textContent = '编辑中…';
      syncCodeAreaFromCanvas();
      clearTimeout(autoSaveTimer);
      autoSaveTimer = setTimeout(() => saveCurrentProjectSlide(true), 1200);
    });
    doc.addEventListener('keydown', (ev) => {
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 's') {
        ev.preventDefault();
        saveCurrentProjectSlide(false);
      }
    });
    syncCodeAreaFromCanvas();
    fitProjectEditorCanvas();
  };
  requestAnimationFrame(fitProjectEditorCanvas);
}

function getCleanCanvasSlideHtml() {
  const doc = $('#projEditorFrame')?.contentDocument;
  if (!doc) return null;
  const sec = doc.body.querySelector('section') || doc.body.firstElementChild;
  if (!sec) return null;
  const clone = sec.cloneNode(true);
  clone.querySelectorAll('[contenteditable]').forEach((el) => el.removeAttribute('contenteditable'));
  clone.querySelectorAll('.sb-img-sel').forEach((el) => el.classList.remove('sb-img-sel'));
  return clone.outerHTML;
}

function syncCodeAreaFromCanvas() {
  if ($('#projCodeDrawer').hidden) return;
  if (state.codeDrawerTab === 'css') {
    $('#projCodeArea').value = state.activeProject?.themeCss || '';
  } else {
    const h = getCleanCanvasSlideHtml();
    if (h != null) $('#projCodeArea').value = h;
  }
}

async function saveCurrentProjectSlide(silent = false) {
  const proj = state.activeProject;
  if (!proj || !state.activeSlideId) return;
  const html = getCleanCanvasSlideHtml();
  if (!html) return;
  const res = await fetch(`/api/projects/${encodeURIComponent(proj.id)}/slides/${encodeURIComponent(state.activeSlideId)}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ html }),
  });
  if (res.ok) {
    const data = await res.json();
    state.activeProject = data.project;
    state.dirty = false;
    $('#projSaveStatus').textContent = '已自动保存 ✓';
    if (!silent) toast('已保存当前页修改');
  }
}

function formatTplOptionLabel(t) {
  return !t.en || t.name === t.en ? t.name : `${t.name} (${t.en})`;
}

function openNewProjectModal(defaultTplId = null) {
  const sel = $('#newProjTpl');
  sel.innerHTML = state.templates.map((t) => `<option value="${esc(t.id)}">${esc(formatTplOptionLabel(t))}</option>`).join('');
  sel.value = defaultTplId || state.detailId || state.templates[0]?.id || 'folio-prism';
  const chosen = state.templates.find((t) => t.id === sel.value);
  $('#newProjName').value = chosen ? `${chosen.name} · 我的演示` : '我的 HTML PPT';
  $('#newProjModal').hidden = false;
  setTimeout(() => $('#newProjName').focus(), 40);
}

// ================================================================
// PRO PAYMENT MODAL (APPBENCH ¥99 LAUNCH CHECKOUT)
// ================================================================
function stopCheckoutPoll() {
  if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
}

  let selectedPayProvider = 'wechat';

  function updatePayMethodUi() {
    const en = state.uiLang === 'en';
    const isTest = Boolean(state.ownerTest);
    const isGlobal = selectedPayProvider === 'global';
    const cur = isGlobal ? '$' : '¥';
    const priceNum = isTest
      ? (isGlobal ? '0.50' : '0.10')
      : (isGlobal ? '14.9' : '99');
    const origTxt = isGlobal ? '$29' : '¥199';

    if ($('#proCurrency')) $('#proCurrency').textContent = cur;
    if ($('#proPriceNow')) $('#proPriceNow').textContent = priceNum;
    if ($('#proPriceOrig')) $('#proPriceOrig').textContent = origTxt;
    if ($('#proTestTag')) $('#proTestTag').hidden = !isTest;
    if ($('#proLaunchTag')) $('#proLaunchTag').hidden = isTest;

    document.querySelectorAll('#proPaySeg .pro-seg-btn').forEach((b) => {
      const on = b.dataset.provider === selectedPayProvider;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    const cta = $('#proBuySubmit');
    if (cta && !cta.disabled) {
      if (selectedPayProvider === 'wechat') {
        cta.textContent = isTest ? '微信支付 ¥0.10' : (en ? 'Pay with WeChat · ¥99' : '微信支付 ¥99');
      } else if (selectedPayProvider === 'alipay') {
        cta.textContent = isTest ? '支付宝 ¥0.10' : (en ? 'Pay with Alipay · ¥99' : '支付宝 ¥99');
      } else {
        cta.textContent = isTest ? '国际卡 $0.50' : (en ? 'Continue · $14.90' : '国际卡 $14.90');
      }
    }
  }

  function openProModal(reason = '') {
    stopCheckoutPoll();
    const unlocked = Boolean(state.license?.unlocked);
    $('#proSub').textContent = reason;
    $('#proSub').hidden = !reason;
    $('#proPayStack').hidden = unlocked;
    $('#wxQrBox').hidden = true;
    $('#proUnlockedBox').hidden = !unlocked;
    if ($('#proKeyRow')) $('#proKeyRow').hidden = true;
    if ($('#proRedeemToggle')) $('#proRedeemToggle').hidden = unlocked;
    if (unlocked) {
      $('#proMaskedKey').textContent = state.license.key || state.license.maskedKey || 'PPTBENCH-PRO-ACTIVE';
      const isLocalDev = location.hostname === '127.0.0.1' || location.hostname === 'localhost' || Boolean(state.ownerTest);
      if ($('#proResetDevBtn')) $('#proResetDevBtn').hidden = !isLocalDev;
    }
    updatePayMethodUi();
    $('#proModal').hidden = false;
  }

function pollPaidOrderReturn(orderId) {
  if (!orderId) return;
  openProModal(state.uiLang === 'en' ? 'Confirming your payment & generating Pro license key…' : '正在核实支付结果并生成专属 Pro 授权码…');
  let tries = 0;
  stopCheckoutPoll();
  const qTest = state.ownerTestToken ? `&paytest=${encodeURIComponent(state.ownerTestToken)}` : '';
  const check = async () => {
    tries += 1;
    try {
      const sr = await fetch(`/api/checkout/status?orderId=${encodeURIComponent(orderId)}${qTest}`, {
        headers: authCtrl?.getAuthHeaders?.() || {},
      });
      const sd = await sr.json().catch(() => null);
      if (sd?.order?.status === 'paid' && sd?.license?.unlocked) {
        stopCheckoutPoll();
        state.license = sd.license;
        updateProUi();
        renderGallery();
        if (state.view === 'detail') loadDetailContent();
        if (state.view === 'agent') renderAgentHub();
        openProModal('');
        toast(`🎉 支付成功！你的专属授权码：${sd.license.key || sd.order.licenseKey}`);
        try {
          const cleanUrl = new URL(location.href);
          cleanUrl.searchParams.delete('paid');
          cleanUrl.searchParams.delete('provider');
          cleanUrl.searchParams.delete('orderId');
          history.replaceState({}, '', cleanUrl.pathname + cleanUrl.hash);
        } catch {}
        return;
      }
    } catch {}
    if (tries >= 25) {
      stopCheckoutPoll();
      toast('支付确认中，请稍候刷新页面或查收邮箱里的授权码');
    }
  };
  check();
  state.pollTimer = setInterval(check, 2000);
}

function closeProModal() {
  stopCheckoutPoll();
  $('#proModal').hidden = true;
}

async function startCheckout(provider) {
  stopCheckoutPoll();
  const curUser = authCtrl?.getCurrentUser?.();
  if (!curUser) {
    state.pendingPayProvider = provider;
    closeProModal();
    authCtrl?.openAuthModal?.({
      mode: 'login',
      titleZh: '请先登录再开通 Pro',
      subZh: '付款后 Pro 权益与专属授权码将永久绑定到你的账号与邮箱，换设备也不会丢失。',
      titleEn: 'Sign in before upgrading',
      subEn: 'Your Pro license key will be bound to your account and emailed to you.',
    });
    return;
  }
  const cta = $('#proBuySubmit');
  if (cta) { cta.disabled = true; cta.textContent = '正在创建订单…'; }
  let res, data;
  try {
    res = await fetch('/api/checkout/order', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(authCtrl?.getAuthHeaders?.() || {}) },
      body: JSON.stringify({
        provider,
        ...(state.ownerTestToken ? { ownerTestToken: state.ownerTestToken } : {}),
      }),
    });
    data = await res.json();
  } finally {
    if (cta) { cta.disabled = false; updatePayMethodUi(); }
  }
  if (res.status === 401 || data?.requireLogin) {
    state.pendingPayProvider = provider;
    closeProModal();
    authCtrl?.openAuthModal?.({
      mode: 'login',
      titleZh: '请先登录再开通 Pro',
      subZh: '付款后 Pro 权益与专属授权码将永久绑定到你的账号与邮箱，换设备也不会丢失。',
    });
    return;
  }
  if (!res.ok || !data.ok) {
    toast(data.error || '创建订单失败');
    return;
  }
  if (data.checkoutUrl && !data.simulated) {
    window.open(data.checkoutUrl, '_blank', 'noopener');
  }
  state.currentOrderId = data.orderId;
  $('#wxQrImg').src = data.qrDataUrl;
  const amtTxt = data.currency === 'USD' ? `$${Number(data.amount).toFixed(2)}` : `¥${Number(data.amount).toFixed(2)}`;
  const titles = {
    wechat: `微信扫一扫 · ${amtTxt}`,
    alipay: `支付宝扫码 · ${amtTxt}`,
    global: `全球支付 · ${amtTxt}`,
  };
  $('#wxQrTitle').textContent = titles[provider] || `扫码支付 · ${amtTxt}`;
  $('#wxQrDesc').textContent = data.simulated
    ? '当前为本地沙箱模式：可手机扫码或直接点下方按钮体验完整支付解锁'
    : (data.checkoutUrl ? '已在新窗口打开收银台，也可手机扫码付款，成功后自动激活' : '打开微信扫一扫，付款成功后页面自动激活 Pro');
  $('#wxQrOrd').textContent = `订单号：${data.orderId}`;
  $('#wxSimPayBtn').hidden = !data.simulated;
  $('#wxQrBox').hidden = false;

  const qTest = state.ownerTestToken ? `&paytest=${encodeURIComponent(state.ownerTestToken)}` : '';
  state.pollTimer = setInterval(async () => {
    const sr = await fetch(`/api/checkout/status?orderId=${encodeURIComponent(data.orderId)}${qTest}`, {
      headers: authCtrl?.getAuthHeaders?.() || {},
    });
    const sd = await sr.json().catch(() => null);
    if (sd?.order?.status === 'paid') {
      stopCheckoutPoll();
      state.license = sd.license;
      updateProUi();
      renderGallery();
      if (state.view === 'detail') loadDetailContent();
      if (state.view === 'agent') renderAgentHub();
      openProModal('');
      toast(`🎉 支付成功！PPTBench Pro 已永久激活（${sd.order.licenseKey}）`);
    }
  }, 1800);
}

// ================================================================
// LIGHTBOX, FULLSCREEN OVERLAY, COMPARE & AGENT HUB
// ================================================================
function openLightbox(idx) {
  const slides = state.detailData?.slides || [];
  if (!slides.length) return;
  const clamped = (idx + slides.length) % slides.length;
  state.lightboxIdx = clamped;
  const s = slides[clamped];
  $('#lbNum').textContent = `${String(s.index).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`;
  $('#lbTitle').textContent = s.title;
  $('#lbImg').src = s.url;
  $('#lightbox').hidden = false;
}
function closeLightbox() { $('#lightbox').hidden = true; state.lightboxIdx = -1; }

function attachIframeFullscreenExit(frame) {
  frame.onload = () => {
    try {
      const cw = frame.contentWindow;
      const doc = frame.contentDocument;
      if (!cw || !doc) return;
      cw.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') {
          if (doc.fullscreenElement) doc.exitFullscreen?.().catch(() => {});
          else if (!$('#fsOverlay').hidden) closeFullscreenDeck();
        }
      });
      if (!doc.getElementById('sb-exit-fs-btn')) {
        const style = doc.createElement('style');
        style.textContent = `#sb-exit-fs-btn{position:fixed;top:14px;right:16px;z-index:2147483647;display:none;align-items:center;gap:6px;height:34px;padding:0 14px;border-radius:999px;border:1px solid rgba(255,255,255,.22);background:rgba(18,20,26,.78);color:#fff;font:600 12.5px/1 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;backdrop-filter:blur(14px);cursor:pointer}#sb-exit-fs-btn:hover{background:rgba(18,20,26,.95)}`;
        doc.head?.appendChild(style);
        const btn = doc.createElement('button');
        btn.id = 'sb-exit-fs-btn'; btn.type = 'button'; btn.textContent = '✕ 退出全屏 (Esc)';
        btn.addEventListener('click', (e) => { e.stopPropagation(); doc.exitFullscreen?.().catch(() => {}); });
        doc.addEventListener('fullscreenchange', () => {
          const fsEl = doc.fullscreenElement;
          if (fsEl) { fsEl.appendChild(btn); btn.style.display = 'inline-flex'; }
          else { btn.style.display = 'none'; if (btn.parentNode !== doc.body && doc.body) doc.body.appendChild(btn); }
        });
      }
    } catch {}
  };
}

function openFullscreenUrl(url, title) {
  $('#fsTitle').textContent = title;
  $('#fsNewTabBtn').href = url;
  attachIframeFullscreenExit($('#fsDeckFrame'));
  $('#fsDeckFrame').src = url;
  $('#fsOverlay').hidden = false;
}

function closeFullscreenDeck() {
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  $('#fsOverlay').hidden = true;
  $('#fsDeckFrame').removeAttribute('src');
}

function renderCompare() {
  const opts = state.templates.map((t) => `<option value="${esc(t.id)}">${esc(formatTplOptionLabel(t))}</option>`).join('');
  $('#cmpLeft').innerHTML = opts; $('#cmpRight').innerHTML = opts;
  $('#cmpLeft').value = state.cmpLeft; $('#cmpRight').value = state.cmpRight;

  const pair = [state.cmpLeft, state.cmpRight].map((id) => state.templates.find((t) => t.id === id) || state.templates[0]);
  $('#compareCols').innerHTML = pair.map((t) => `
    <div class="cmp-card">
      <div class="cmp-head">
        <div><b>${esc(t.name)}</b><div class="gcard-scene">${esc(t.en)} · ${esc(t.subtitle)}</div></div>
        ${swatchesHtml(t.swatch)}
      </div>
      <div class="cmp-poster"><img src="${esc(t.collageUrl || t.coverUrl || '')}" alt="${esc(t.name)}"></div>
      <div class="cmp-rows">
        <div class="cmp-kv"><span>分类与页数</span><b>${esc(t.category)} · ${t.pages} 页 · 中/EN</b></div>
        <div class="cmp-kv"><span>授权级别</span><b>${t.tier === 'pro' ? 'PRO 旗舰' : '免费开放'}</b></div>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end">
        <button class="ghost-btn" type="button" data-load-proj-id="${esc(t.id)}">载入到我的项目</button>
        <button class="ghost-btn" type="button" data-code-id="${esc(t.id)}">复制代码</button>
        <button class="apply-btn" type="button" data-open-id="${esc(t.id)}">进入全页画布</button>
      </div>
    </div>
  `).join('');
}

async function renderAgentHub() {
  if (!Object.keys(state.mcpAgents).length) {
    const r = await fetch('/api/mcp-config');
    const d = await r.json();
    state.mcpAgents = d.agents || {};
  }
  const ag = state.mcpAgents[state.activeMcpAgent] || Object.values(state.mcpAgents)[0];
  if (ag) {
    $('#agMcpBody').innerHTML = `
      <div class="ag-mcp-step">
        <div class="ag-mcp-row">
          <span>一键挂载命令（${esc(ag.name)}）</span>
          <button class="mini-copy-btn" type="button" data-copy-text="${esc(ag.cmd)}">复制命令</button>
        </div>
        <pre class="code-pre">${esc(ag.cmd)}</pre>
        <div class="ag-mcp-row">
          <span>或手动写入配置文件 <code>${esc(ag.configPath)}</code></span>
          <button class="mini-copy-btn" type="button" data-copy-text="${esc(ag.snippet)}">复制配置</button>
        </div>
        <pre class="code-pre">${esc(ag.snippet)}</pre>
      </div>`;
  }

  const sel = $('#agTplSelect');
  if (!sel.options.length) {
    sel.innerHTML = state.templates.map((t) => `<option value="${esc(t.id)}">${esc(formatTplOptionLabel(t))} [${t.tier.toUpperCase()}]</option>`).join('');
    // Default to a free template when not unlocked so preview renders right away
    const firstFree = state.templates.find((t) => t.tier === 'free');
    if (!state.license?.unlocked && firstFree) sel.value = firstFree.id;
  }
  const id = sel.value || state.templates[0]?.id;
  if (!id) return;
  const tpl = state.templates.find((t) => t.id === id);
  if (tpl?.tier === 'pro' && !state.license?.unlocked) {
    $('#agCodePre').textContent = '🔒 该风格为 PPTBench Pro 旗舰版。开通 Pro（¥99）或选择免费风格（folio-prism / folio-echo / vector-typo）即可预览并复制源码。';
    return;
  }
  $('#agCodePre').textContent = '加载中…';
  const res = await fetch(`/api/code/${encodeURIComponent(id)}?lang=${state.agLang}`, {
    headers: authCtrl?.getAuthHeaders?.() || {},
  });
  const data = await res.json();
  $('#agCodePre').textContent = data.code || data.error || '';
}

async function reloadCatalog() {
  const res = await fetch(`/api/templates?lang=${state.uiLang}`, {
    headers: authCtrl?.getAuthHeaders?.() || {},
  });
  const data = await res.json();
  state.templates = data.templates || [];
  state.categories = data.categories || [];
  state.likes = data.likes || {};
  state.license = data.license || { unlocked: false };
  updateCounts();
  updateProUi();
  renderCategories();
  renderGallery();
}

function bindEvents() {
  // Theme & global UI language
  if (localStorage.getItem('slidebench-theme') === 'dark') document.body.classList.add('is-dark');
  $('#themeBtn').addEventListener('click', () => {
    const dark = document.body.classList.toggle('is-dark');
    localStorage.setItem('slidebench-theme', dark ? 'dark' : 'light');
  });
  $('#uiLangBtn').addEventListener('click', async () => {
    state.uiLang = state.uiLang === 'zh' ? 'en' : 'zh';
    state.deckLang = state.uiLang;
    localStorage.setItem('slidebench-lang', state.uiLang);
    state.category = UI_TEXT[state.uiLang].all_cat;
    applyUiLanguage();
    await reloadCatalog();
    if (state.view === 'detail') {
      $$('#detailDeckLang button').forEach((b) => b.classList.toggle('is-on', b.dataset.dlang === state.deckLang));
      loadDetailContent();
    }
    setActiveTopAndStage();
  });

  // Mobile drawer
  const closeMob = () => { document.body.classList.remove('mob-nav-open'); $('#sbBackdrop').hidden = true; };
  $('#mobMenuBtn').addEventListener('click', () => { document.body.classList.add('mob-nav-open'); $('#sbBackdrop').hidden = false; });
  $('#sbCloseBtn').addEventListener('click', closeMob);
  $('#sbBackdrop').addEventListener('click', closeMob);

  $$('.sb-tree-head').forEach((btn) => {
    btn.addEventListener('click', () => {
      const open = btn.closest('.sb-tree').classList.toggle('is-open');
      btn.setAttribute('aria-expanded', String(open));
    });
  });

  // Sidebar nav
  $('#sideNav').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-view]');
    if (!btn) return;
    const v = btn.dataset.view;
    if (v === 'gallery') {
      state.view = 'gallery';
      state.collection = btn.dataset.col || 'all';
      $('#liveDeckFrame').removeAttribute('src');
      setActiveTopAndStage();
      renderGallery();
      history.replaceState(null, '', '#gallery');
    } else if (v === 'project') {
      openProjectsView();
    } else if (v === 'compare') {
      state.view = 'compare';
      $('#liveDeckFrame').removeAttribute('src');
      setActiveTopAndStage();
      renderCompare();
      history.replaceState(null, '', '#compare');
    } else if (v === 'agent') {
      state.view = 'agent';
      $('#liveDeckFrame').removeAttribute('src');
      setActiveTopAndStage();
      renderAgentHub();
      history.replaceState(null, '', '#agent');
    }
    closeMob();
  });

  $('#sideScenes').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-scene]');
    if (!btn) return;
    state.view = 'gallery';
    state.collection = 'all';
    const allLbl = UI_TEXT[state.uiLang].all_cat;
    state.category = state.category === btn.dataset.scene ? allLbl : btn.dataset.scene;
    setActiveTopAndStage();
    renderCategories();
    renderGallery();
    closeMob();
  });

  $('#brandHome').addEventListener('click', (e) => {
    e.preventDefault();
    state.view = 'gallery';
    state.collection = 'all';
    state.category = UI_TEXT[state.uiLang].all_cat;
    state.search = '';
    $('#searchInput').value = '';
    setActiveTopAndStage();
    renderCategories();
    renderGallery();
    history.replaceState(null, '', '#gallery');
  });

  $('#cats').addEventListener('click', (e) => {
    const btn = e.target.closest('.cat');
    if (!btn) return;
    state.category = btn.dataset.cat;
    $$('#cats .cat').forEach((b) => b.classList.toggle('is-on', b === btn));
    moveCatGlider();
    setActiveTopAndStage();
    renderGallery();
  });
  window.addEventListener('resize', () => { moveCatGlider(); fitProjectEditorCanvas(); });

  $('#searchInput').addEventListener('input', (e) => { state.search = e.target.value; renderGallery(); });
  $('#resetFilterBtn').addEventListener('click', () => {
    state.collection = 'all'; state.category = UI_TEXT[state.uiLang].all_cat; state.search = '';
    $('#searchInput').value = ''; renderCategories(); setActiveTopAndStage(); renderGallery();
  });
  $('#thumbModeSeg').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-tmode]');
    if (!btn) return;
    state.thumbMode = btn.dataset.tmode;
    $$('#thumbModeSeg button').forEach((b) => b.classList.toggle('is-on', b === btn));
    renderGallery();
  });

  // Gallery cards
  $('#grid').addEventListener('click', (e) => {
    const likeBtn = e.target.closest('[data-like-id]');
    if (likeBtn) { e.stopPropagation(); toggleLike(likeBtn.dataset.likeId); return; }
    const loadProjBtn = e.target.closest('[data-load-proj-id]');
    if (loadProjBtn) { e.stopPropagation(); loadTemplateIntoProject(loadProjBtn.dataset.loadProjId, state.uiLang, loadProjBtn); return; }
    const pptxBtn = e.target.closest('[data-pptx-id]');
    if (pptxBtn) { e.stopPropagation(); exportPptxById(pptxBtn.dataset.pptxId, pptxBtn, state.uiLang); return; }
    const codeBtn = e.target.closest('[data-code-id]');
    if (codeBtn) { e.stopPropagation(); copyCodeById(codeBtn.dataset.codeId, state.uiLang); return; }
    const playBtn = e.target.closest('[data-play-id]');
    if (playBtn) { e.stopPropagation(); openDetail(playBtn.dataset.playId, 'live'); return; }
    const card = e.target.closest('.gcard');
    if (card) openDetail(card.dataset.id, 'slides');
  });

  // Detail controls
  $('#backBtn').addEventListener('click', () => {
    state.view = 'gallery';
    $('#liveDeckFrame').removeAttribute('src');
    setActiveTopAndStage();
    history.replaceState(null, '', '#gallery');
  });
  $('#detailDeckLang').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-dlang]');
    if (!btn) return;
    state.deckLang = btn.dataset.dlang;
    $$('#detailDeckLang button').forEach((b) => b.classList.toggle('is-on', b === btn));
    loadDetailContent();
    toast(state.deckLang === 'en' ? '已切换至 English 英文版 PPT' : '已切换至中文版 PPT');
  });
  $('#detailTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-dtab]');
    if (btn) switchDetailTab(btn.dataset.dtab);
  });
  $('#detailForkBtn').addEventListener('click', (e) => {
    if (state.detailId) loadTemplateIntoProject(state.detailId, state.deckLang, e.currentTarget);
  });
  $('#detailPptxBtn').addEventListener('click', (e) => { if (state.detailId) exportPptxById(state.detailId, e.currentTarget, state.deckLang); });
  $('#detailCopyCodeBtn').addEventListener('click', () => { if (state.detailId) copyCodeById(state.detailId, state.deckLang); });
  $('#detailPlayBtn').addEventListener('click', () => {
    if (state.detailData) openFullscreenUrl(currentDeckUrl(state.detailData), `${state.detailData.name} [${state.deckLang.toUpperCase()}]`);
  });

  $('#colsSeg').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-cols]');
    if (!btn) return;
    $$('#colsSeg button').forEach((b) => b.classList.toggle('is-on', b === btn));
    $('#slidesGrid').dataset.cols = btn.dataset.cols;
  });
  $('#slidesGrid').addEventListener('click', (e) => {
    const cb = e.target.closest('[data-copy-slide]');
    if (cb) { e.stopPropagation(); copyCodeById(state.detailId, state.deckLang, Number(cb.dataset.copySlide)); return; }
    const card = e.target.closest('.slide-card');
    if (card) openLightbox(Number(card.dataset.slideIdx));
  });

  $('#specPalette').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-copy-hex]');
    if (chip) copyText(chip.dataset.copyHex, `已复制色值 ${chip.dataset.copyHex}`);
  });
  $('#copyTokensBtn').addEventListener('click', () => copyText($('#specTokens').textContent, '已复制 tokens.css'));
  $('#copyFullCodeBtn').addEventListener('click', () => { if (state.detailId) copyCodeById(state.detailId, state.deckLang); });
  $('#copyPromptFallbackBtn').addEventListener('click', () => { if (state.detailId) copyPromptById(state.detailId, state.deckLang); });

  // ================================================================
  // MY PROJECTS EVENTS
  // ================================================================
  $('#projNewBtn').addEventListener('click', () => openNewProjectModal());
  $('#projEmptyNewBtn').addEventListener('click', () => openNewProjectModal());
  $('#newProjClose').addEventListener('click', () => { $('#newProjModal').hidden = true; });
  $('#newProjCancel').addEventListener('click', () => { $('#newProjModal').hidden = true; });
  $('#newProjModeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-pmode]');
    if (!b) return;
    state.newProjMode = b.dataset.pmode;
    $$('#newProjModeSeg button').forEach((x) => x.classList.toggle('is-on', x === b));
  });
  $('#newProjLangSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-plang]');
    if (!b) return;
    state.newProjLang = b.dataset.plang;
    $$('#newProjLangSeg button').forEach((x) => x.classList.toggle('is-on', x === b));
  });
  $('#newProjSubmit').addEventListener('click', async () => {
    const btn = $('#newProjSubmit');
    const name = $('#newProjName').value.trim() || '新建演示项目';
    const templateId = $('#newProjTpl').value;
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = state.newProjMode === 'full' ? '正在导入全套页面…' : '创建中…';
    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, templateId, lang: state.newProjLang, mode: state.newProjMode }),
      });
      const data = await res.json();
      if (res.ok && data.project) {
        $('#newProjModal').hidden = true;
        toast(`已创建项目「${data.project.name}」（共 ${data.project.slides.length} 页）`);
        openProjectsView(data.project.id);
      } else {
        toast(data.error || '创建失败');
      }
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  });

  // Import AI-Generated HTML Modal
  const openImportModal = () => {
    $('#impHtmlName').value = '';
    $('#impHtmlText').value = '';
    $('#importHtmlModal').hidden = false;
  };
  $('#projImportBtn').addEventListener('click', openImportModal);
  $('#projEmptyImportBtn').addEventListener('click', openImportModal);
  $('#impHtmlClose').addEventListener('click', () => { $('#importHtmlModal').hidden = true; });
  $('#impHtmlCancel').addEventListener('click', () => { $('#importHtmlModal').hidden = true; });
  $('#impHtmlPickBtn').addEventListener('click', () => $('#impHtmlFile').click());
  $('#impHtmlFile').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    $('#impHtmlText').value = await f.text();
    if (!$('#impHtmlName').value.trim()) {
      $('#impHtmlName').value = f.name.replace(/\.(html?|txt)$/i, '');
    }
    e.target.value = '';
    toast(`已载入文件 ${f.name}`);
  });
  $('#impHtmlSubmit').addEventListener('click', async () => {
    const html = $('#impHtmlText').value.trim();
    if (!html) { toast('请先粘贴 HTML 代码或选择本地 .html 文件'); return; }
    const btn = $('#impHtmlSubmit');
    const orig = btn.textContent;
    btn.disabled = true; btn.textContent = '正在拆解页面…';
    try {
      const r = await fetch('/api/projects/import-html', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ html, name: $('#impHtmlName').value.trim() }),
      });
      const d = await r.json();
      if (!r.ok || !d.project) throw new Error(d.error || '解析失败');
      $('#importHtmlModal').hidden = true;
      state.projViewMode = 'overview';
      toast(`✓ 已成功导入「${d.project.name}」（${d.project.slides.length} 页）`);
      openProjectsView(d.project.id);
    } catch (err) {
      toast(`导入失败：${err.message}`);
    } finally {
      btn.disabled = false; btn.textContent = orig;
    }
  });

  // Overview / Edit switcher + Overview Card click
  $('#projViewSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-pview]');
    if (!b) return;
    state.projViewMode = b.dataset.pview;
    applyProjectViewMode();
  });
  $('#projOvGrid').addEventListener('click', (e) => {
    const card = e.target.closest('[data-ov-sid]');
    if (!card) return;
    state.activeSlideId = card.dataset.ovSid;
    state.projViewMode = 'edit';
    renderProjectRail();
    applyProjectViewMode();
  });

  // C-Key Annotation Mode & Feedback Drawer
  const setAnnotating = (on) => {
    state.annotating = Boolean(on);
    $('#projAnnotateBtn').classList.toggle('is-active-ann', state.annotating);
    $('#projAnnBanner').hidden = !state.annotating;
    if (!state.annotating) {
      const doc = $('#projEditorFrame')?.contentDocument;
      doc?.querySelectorAll('.sb-ann-hover').forEach((x) => x.classList.remove('sb-ann-hover'));
    }
  };
  $('#projAnnotateBtn').addEventListener('click', () => {
    if (state.projViewMode === 'overview') { state.projViewMode = 'edit'; applyProjectViewMode(); }
    setAnnotating(!state.annotating);
  });
  $('#projFeedbackBtn').addEventListener('click', () => {
    $('#projFbDrawer').hidden = !$('#projFbDrawer').hidden;
    requestAnimationFrame(fitProjectEditorCanvas);
  });
  $('#projFbList').addEventListener('click', async (e) => {
    if (!state.activeProject) return;
    const jmp = e.target.closest('[data-fb-jump]');
    if (jmp) {
      state.activeSlideId = jmp.dataset.fbJump;
      state.projViewMode = 'edit';
      renderProjectRail();
      applyProjectViewMode();
      return;
    }
    const tog = e.target.closest('[data-fb-toggle]');
    if (tog) {
      const r = await fetch(`/api/projects/${encodeURIComponent(state.activeProject.id)}/feedback/${encodeURIComponent(tog.dataset.fbToggle)}`, {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: tog.dataset.fbNext }),
      });
      if (r.ok) { state.projFeedback = (await r.json()).feedback || []; renderProjectFeedback(); }
      return;
    }
    const del = e.target.closest('[data-fb-del]');
    if (del) {
      const r = await fetch(`/api/projects/${encodeURIComponent(state.activeProject.id)}/feedback/${encodeURIComponent(del.dataset.fbDel)}`, { method: 'DELETE' });
      if (r.ok) { state.projFeedback = (await r.json()).feedback || []; renderProjectFeedback(); }
    }
  });
  $('#projCopyFbBtn').addEventListener('click', () => {
    const openItems = state.projFeedback.filter((i) => i.status !== 'resolved');
    if (!openItems.length) { toast('当前没有待处理批注'); return; }
    const txt = `请帮我根据以下 PPTBench 工作台批注修改项目「${state.activeProject?.name || ''}」：\n` +
      openItems.map((i, idx) => `${idx + 1}. 第 ${i.slideIndex} 页（${i.slideId}）${i.excerpt ? `「${i.excerpt}」` : ''}：${i.note}`).join('\n');
    copyText(txt, `已复制 ${openItems.length} 条批注，可直接发给 AI 修改`);
  });

  // Export 100% Offline Single-File HTML
  $('#projExportHtmlBtn').addEventListener('click', async () => {
    if (!state.activeProject) return;
    if (state.dirty) await saveCurrentProjectSlide(true);
    if (state.cloudMode) {
      const html = buildCloudStandaloneHtml(state.activeProject);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `${state.activeProject.name || 'deck'}.html`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('已导出离线 HTML');
      return;
    }
    window.location.href = `/api/projects/${encodeURIComponent(state.activeProject.id)}/export-html`;
    toast('正在导出离线 HTML…');
  });

  // Keyboard shortcut: C toggles annotation mode inside My Projects, Esc exits
  window.addEventListener('keydown', (e) => {
    if (state.view !== 'project') return;
    const tag = document.activeElement?.tagName;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return;
    if (e.key.toLowerCase() === 'c' && !e.metaKey && !e.ctrlKey) {
      if (state.projViewMode === 'overview') { state.projViewMode = 'edit'; applyProjectViewMode(); }
      setAnnotating(!state.annotating);
    } else if (e.key === 'Escape' && state.annotating) {
      setAnnotating(false);
    }
  });

  // Live SSE hot-reload (local workbench only)
  if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
    try {
      const es = new EventSource('/api/projects/events');
      es.onmessage = async (ev) => {
        const msg = JSON.parse(ev.data || '{}');
        if (msg.type === 'connected') return;
        await refreshProjectsList();
        if (state.view === 'project' && state.activeProject && (!msg.projectId || msg.projectId === state.activeProject.id) && !state.dirty) {
          await loadProject(state.activeProject.id);
          if (msg.type === 'fs_change' || msg.type === 'imported') {
            toast('⚡ 项目已自动同步');
          }
        }
      };
    } catch {}
  }

  $('#projSelect').addEventListener('change', (e) => {
    if (e.target.value) openProjectsView(e.target.value);
  });
  $('#projRenameBtn').addEventListener('click', async () => {
    if (!state.activeProject) return;
    const next = prompt('输入新的项目名称：', state.activeProject.name);
    if (!next || !next.trim()) return;
    await fetch(`/api/projects/${encodeURIComponent(state.activeProject.id)}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: next.trim() }),
    });
    toast('项目已重命名');
    openProjectsView(state.activeProject.id);
  });
  $('#projDeleteBtn').addEventListener('click', async () => {
    if (!state.activeProject) return;
    if (!confirm(`确定删除项目「${state.activeProject.name}」吗？`)) return;
    await fetch(`/api/projects/${encodeURIComponent(state.activeProject.id)}`, { method: 'DELETE' });
    state.activeProject = null;
    state.activeSlideId = null;
    toast('项目已删除');
    openProjectsView();
  });

  // Slide rail clicks (select, move up/down, delete)
  $('#projSlideList').addEventListener('click', async (e) => {
    const proj = state.activeProject;
    if (!proj) return;
    const up = e.target.closest('[data-move-up]');
    if (up) {
      e.stopPropagation();
      const ids = proj.slides.map((s) => s.id);
      const i = ids.indexOf(up.dataset.moveUp);
      if (i > 0) {
        [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
        const r = await fetch(`/api/projects/${encodeURIComponent(proj.id)}/reorder`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slideIds: ids }) });
        state.activeProject = (await r.json()).project;
        renderProjectRail();
      }
      return;
    }
    const dn = e.target.closest('[data-move-dn]');
    if (dn) {
      e.stopPropagation();
      const ids = proj.slides.map((s) => s.id);
      const i = ids.indexOf(dn.dataset.moveDn);
      if (i >= 0 && i < ids.length - 1) {
        [ids[i], ids[i + 1]] = [ids[i + 1], ids[i]];
        const r = await fetch(`/api/projects/${encodeURIComponent(proj.id)}/reorder`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ slideIds: ids }) });
        state.activeProject = (await r.json()).project;
        renderProjectRail();
      }
      return;
    }
    const del = e.target.closest('[data-del-slide]');
    if (del) {
      e.stopPropagation();
      if (proj.slides.length <= 1) { toast('至少保留 1 页幻灯片'); return; }
      const r = await fetch(`/api/projects/${encodeURIComponent(proj.id)}/slides/${encodeURIComponent(del.dataset.delSlide)}`, { method: 'DELETE' });
      const d = await r.json();
      state.activeProject = d.project;
      if (state.activeSlideId === del.dataset.delSlide) state.activeSlideId = state.activeProject.slides[0]?.id;
      renderProjectRail();
      loadActiveSlideIntoEditor();
      return;
    }
    const item = e.target.closest('[data-psid]');
    if (item && item.dataset.psid !== state.activeSlideId) {
      if (state.dirty) await saveCurrentProjectSlide(true);
      state.activeSlideId = item.dataset.psid;
      renderProjectRail();
      loadActiveSlideIntoEditor();
    }
  });

  // Add new slide layout
  $$('.proj-add-grid button').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!state.activeProject) return;
      if (state.dirty) await saveCurrentProjectSlide(true);
      const r = await fetch(`/api/projects/${encodeURIComponent(state.activeProject.id)}/slides`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ layout: btn.dataset.addLayout }),
      });
      const d = await r.json();
      if (r.ok && d.project) {
        state.activeProject = d.project;
        state.activeSlideId = d.project.slides[d.project.slides.length - 1]?.id;
        renderProjectRail();
        loadActiveSlideIntoEditor();
        toast('已添加新页面');
      }
    });
  });

  // WYSIWYG formatting toolbar
  $$('.proj-toolbar [data-exec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const doc = $('#projEditorFrame')?.contentDocument;
      if (!doc) return;
      doc.execCommand(btn.dataset.exec, false);
      state.dirty = true;
    });
  });
  const bumpFontSize = (delta) => {
    const doc = $('#projEditorFrame')?.contentDocument;
    if (!doc) return;
    const sel = doc.getSelection();
    const el = sel?.anchorNode?.nodeType === 3 ? sel.anchorNode.parentElement : sel?.anchorNode;
    if (!el || !el.style) { toast('请先点击选中画布上的文字'); return; }
    const cur = parseFloat(doc.defaultView.getComputedStyle(el).fontSize) || 28;
    el.style.fontSize = `${Math.max(12, Math.min(220, Math.round(cur + delta)))}px`;
    state.dirty = true;
    saveCurrentProjectSlide(true);
  };
  $('#tbFontUp').addEventListener('click', () => bumpFontSize(6));
  $('#tbFontDown').addEventListener('click', () => bumpFontSize(-6));
  $('#tbColorInput').addEventListener('input', (e) => {
    const doc = $('#projEditorFrame')?.contentDocument;
    if (!doc) return;
    doc.execCommand('foreColor', false, e.target.value);
    state.dirty = true;
  });
  $('#tbAddText').addEventListener('click', () => {
    const doc = $('#projEditorFrame')?.contentDocument;
    const main = doc?.querySelector('.sb-main') || doc?.querySelector('section');
    if (!main) return;
    const p = doc.createElement('p');
    p.className = 'sb-lead';
    p.textContent = '双击编辑新增文本内容';
    p.setAttribute('contenteditable', 'true');
    main.appendChild(p);
    p.focus();
    state.dirty = true;
    saveCurrentProjectSlide(true);
  });
  $('#tbReplaceImg').addEventListener('click', () => $('#tbImgFile').click());
  $('#tbImgFile').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file || !state.activeProject) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const r = await fetch(`/api/projects/${encodeURIComponent(state.activeProject.id)}/assets`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ filename: file.name, data: reader.result }),
      });
      const d = await r.json();
      if (!r.ok || !d.url) { toast('上传图片失败'); return; }
      const frame = $('#projEditorFrame');
      const doc = frame.contentDocument;
      let targetBox = frame._selectedImgBox || doc.querySelector('.sb-photo-box') || doc.querySelector('img');
      if (targetBox) {
        if (targetBox.tagName === 'IMG') targetBox.src = d.url;
        else {
          let img = targetBox.querySelector('img');
          if (!img) { img = doc.createElement('img'); targetBox.innerHTML = ''; targetBox.appendChild(img); }
          img.src = d.url;
        }
      } else {
        const box = doc.createElement('div');
        box.className = 'sb-photo-box';
        box.innerHTML = `<img src="${d.url}" alt="Slide Image">`;
        (doc.querySelector('.sb-main') || doc.querySelector('section'))?.appendChild(box);
      }
      state.dirty = true;
      await saveCurrentProjectSlide(false);
      toast('图片已替换并保存');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  });

  // Code Drawer
  $('#projCodeToggleBtn').addEventListener('click', () => {
    const dr = $('#projCodeDrawer');
    dr.hidden = !dr.hidden;
    if (!dr.hidden) syncCodeAreaFromCanvas();
    requestAnimationFrame(fitProjectEditorCanvas);
  });
  $('#projCodeTabSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ctab]');
    if (!b) return;
    state.codeDrawerTab = b.dataset.ctab;
    $$('#projCodeTabSeg button').forEach((x) => x.classList.toggle('is-on', x === b));
    syncCodeAreaFromCanvas();
  });
  $('#projApplyCodeBtn').addEventListener('click', async () => {
    if (!state.activeProject) return;
    const val = $('#projCodeArea').value;
    if (state.codeDrawerTab === 'css') {
      const r = await fetch(`/api/projects/${encodeURIComponent(state.activeProject.id)}`, {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ themeCss: val }),
      });
      state.activeProject = (await r.json()).project;
    } else {
      const r = await fetch(`/api/projects/${encodeURIComponent(state.activeProject.id)}/slides/${encodeURIComponent(state.activeSlideId)}`, {
        method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ html: val }),
      });
      state.activeProject = (await r.json()).project;
    }
    loadActiveSlideIntoEditor();
    toast('源码已应用并刷新画布');
  });

  $('#projSaveBtn').addEventListener('click', () => saveCurrentProjectSlide(false));
  $('#projPresentBtn').addEventListener('click', async () => {
    if (!state.activeProject) return;
    if (state.dirty) await saveCurrentProjectSlide(true);
    if (state.cloudMode) {
      const html = buildCloudStandaloneHtml(state.activeProject);
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
      openFullscreenUrl(url, state.activeProject.name);
      return;
    }
    openFullscreenUrl(`/play-project/${encodeURIComponent(state.activeProject.id)}`, state.activeProject.name);
  });
  $('#projExportPptxBtn').addEventListener('click', async (e) => {
    if (!state.activeProject) return;
    if (state.dirty) await saveCurrentProjectSlide(true);
    const btn = e.currentTarget;
    const orig = btn.textContent;
    btn.disabled = true; btn.textContent = '生成中…';
    toast(`正在导出项目「${state.activeProject.name}」为原生可编辑 PPTX…`);
    try {
      const res = await fetch(`/api/export-project-pptx/${encodeURIComponent(state.activeProject.id)}`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `${state.activeProject.name}-可编辑.pptx`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      toast('项目可编辑 PPTX 导出成功！');
    } catch (err) {
      toast(`导出失败：${err.message}`);
    } finally {
      btn.disabled = false; btn.textContent = orig;
    }
  });

  // ================================================================
  // PRO MODAL & PAYMENT EVENTS
  // ================================================================
  $('#sideProBtn').addEventListener('click', () => openProModal(''));
  $('#proClose').addEventListener('click', closeProModal);
  $('#proCopyKeyBtn')?.addEventListener('click', () => {
    const k = state.license?.key || state.license?.maskedKey || '';
    if (!k) return;
    copyText(`npx -y pptbench activate ${k}`, '已复制本地激活命令（含完整授权码）');
  });

  $('#proModal').addEventListener('click', (e) => { if (e.target === $('#proModal')) closeProModal(); });
  document.querySelectorAll('#proPaySeg .pro-seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedPayProvider = btn.dataset.provider || 'wechat';
      $('#wxQrBox').hidden = true;
      stopCheckoutPoll();
      updatePayMethodUi();
    });
  });
  $('#proBuySubmit')?.addEventListener('click', () => startCheckout(selectedPayProvider));
  $('#proRedeemToggle')?.addEventListener('click', () => {
    const row = $('#proKeyRow');
    if (!row) return;
    row.hidden = !row.hidden;
    if (!row.hidden) $('#proKeyInput')?.focus();
  });
  $('#wxSimPayBtn').addEventListener('click', async () => {
    if (!state.currentOrderId) return;
    const res = await fetch('/api/checkout/simulate-pay', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ orderId: state.currentOrderId }),
    });
    const data = await res.json();
    if (data.ok) {
      stopCheckoutPoll();
      state.license = data.license;
      updateProUi();
      renderGallery();
      if (state.view === 'detail') loadDetailContent();
      if (state.view === 'agent') renderAgentHub();
      openProModal('');
      toast(`🎉 模拟付款成功！已激活 Pro 授权码：${data.order.licenseKey}`);
    }
  });
  $('#proUnlockBtn').addEventListener('click', async () => {
    const key = $('#proKeyInput').value.trim();
    if (!key) { toast('请输入授权码'); return; }
    const res = await fetch('/api/pro/redeem', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key }),
    });
    const data = await res.json();
    if (!data.ok) { toast(data.error || '授权码无效'); return; }
    state.license = data.license;
    $('#proKeyInput').value = '';
    updateProUi();
    renderGallery();
    if (state.view === 'detail') loadDetailContent();
    if (state.view === 'agent') renderAgentHub();
    openProModal('');
    toast('✓ PPTBench Pro 授权码已激活！');
  });
  $('#proResetDevBtn').addEventListener('click', async () => {
    const res = await fetch('/api/pro/reset', { method: 'POST' });
    const data = await res.json();
    state.license = data.license;
    updateProUi();
    renderGallery();
    if (state.view === 'detail') loadDetailContent();
    if (state.view === 'agent') renderAgentHub();
    openProModal('');
    toast('已重置为免费版状态');
  });

  // Compare & Agent Hub
  $('#cmpLeft').addEventListener('change', (e) => { state.cmpLeft = e.target.value; renderCompare(); });
  $('#cmpRight').addEventListener('change', (e) => { state.cmpRight = e.target.value; renderCompare(); });
  $('#compareCols').addEventListener('click', (e) => {
    const lp = e.target.closest('[data-load-proj-id]');
    if (lp) return loadTemplateIntoProject(lp.dataset.loadProjId, state.uiLang, lp);
    const c = e.target.closest('[data-code-id]');
    if (c) return copyCodeById(c.dataset.codeId, state.uiLang);
    const o = e.target.closest('[data-open-id]');
    if (o) return openDetail(o.dataset.openId, 'slides');
  });

  $('#agentSec').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-copy-text]');
    if (btn) copyText(btn.dataset.copyText, '已复制到剪贴板');
  });
  $('#agProActionBtn').addEventListener('click', () => {
    if (state.license?.unlocked) copyText($('#agActivateCmd').textContent, '已复制激活命令');
    else openProModal('');
  });
  $('#agMcpTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-agent]');
    if (!b) return;
    state.activeMcpAgent = b.dataset.agent;
    $$('#agMcpTabs button').forEach((x) => x.classList.toggle('is-on', x === b));
    renderAgentHub();
  });
  $('#agTplSelect').addEventListener('change', renderAgentHub);
  $('#agLangSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-aglang]');
    if (!b) return;
    state.agLang = b.dataset.aglang;
    $$('#agLangSeg button').forEach((x) => x.classList.toggle('is-on', x === b));
    renderAgentHub();
  });
  $('#agCopyCodeBtn').addEventListener('click', () => {
    const id = $('#agTplSelect').value;
    if (id) copyCodeById(id, state.agLang);
  });

  // Lightbox & Fullscreen
  $('#lbBackdrop').addEventListener('click', closeLightbox);
  $('#lbCloseBtn').addEventListener('click', closeLightbox);
  $('#lbPrev').addEventListener('click', () => openLightbox(state.lightboxIdx - 1));
  $('#lbNext').addEventListener('click', () => openLightbox(state.lightboxIdx + 1));
  $('#lbCopySlideBtn').addEventListener('click', () => {
    const s = state.detailData?.slides?.[state.lightboxIdx];
    if (s && state.detailId) copyCodeById(state.detailId, state.deckLang, s.index);
  });
  $('#lbOpenLiveBtn').addEventListener('click', () => { closeLightbox(); switchDetailTab('live'); });
  $('#fsExitBtn').addEventListener('click', closeFullscreenDeck);
  $('#fsNativeBtn').addEventListener('click', () => {
    const ov = $('#fsOverlay');
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else ov.requestFullscreen?.().catch(() => {});
  });
  document.addEventListener('fullscreenchange', () => {
    $('#fsNativeBtn').textContent = document.fullscreenElement ? '还原窗口' : '真全屏';
  });

  window.addEventListener('keydown', (e) => {
    if (!$('#fsOverlay').hidden && e.key === 'Escape') { closeFullscreenDeck(); return; }
    if (!$('#proModal').hidden && e.key === 'Escape') { closeProModal(); return; }
    if (!$('#lightbox').hidden) {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') openLightbox(state.lightboxIdx - 1);
      if (e.key === 'ArrowRight') openLightbox(state.lightboxIdx + 1);
    }
    if (state.view === 'project' && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveCurrentProjectSlide(false);
    }
  });
}

function routeFromHash() {
  const hash = location.hash || '';
  if (hash.startsWith('#style/')) {
    const id = decodeURIComponent(hash.slice('#style/'.length));
    if (state.templates.some((t) => t.id === id)) { openDetail(id, 'slides'); return; }
  } else if (hash.startsWith('#project')) {
    const pid = hash.includes('/') ? decodeURIComponent(hash.split('/')[1]) : null;
    openProjectsView(pid);
    return;
  } else if (hash === '#compare') {
    state.view = 'compare'; setActiveTopAndStage(); renderCompare(); return;
  } else if (hash === '#agent') {
    state.view = 'agent'; setActiveTopAndStage(); renderAgentHub(); return;
  } else if (hash === '#pro') {
    setActiveTopAndStage(); openProModal(''); return;
  }
  state.view = 'gallery';
  setActiveTopAndStage();
}

window.addEventListener('hashchange', routeFromHash);

async function boot() {
  bindEvents();
  applyUiLanguage();
  authCtrl = await initPPTBenchAuth({
    getLang: () => state.uiLang,
    toast,
    onProjectsClick: () => openProjectsView(),
    onAgentClick: () => { state.view = 'agent'; setActiveTopAndStage(); renderAgentHub(); },
    onUpgradeClick: () => openProModal(''),
    onUserChange: (user) => {
      if (user?.proUnlocked && user?.licenseKey && !state.license?.unlocked) {
        const k = user.licenseKey;
        state.license = { unlocked: true, tier: 'pro', key: k, maskedKey: k.length > 14 ? `${k.slice(0, 13)}••••${k.slice(-4)}` : k };
        updateProUi();
        renderGallery();
        if (state.view === 'detail') loadDetailContent();
      }
      if (user && state.pendingPayProvider) {
        selectedPayProvider = state.pendingPayProvider;
        state.pendingPayProvider = '';
        openProModal('');
      }
    },
  });
  await Promise.all([reloadCatalog(), refreshProjectsList()]);
  if (state.templates.length >= 2) {
    state.cmpLeft = state.templates[0].id;
    state.cmpRight = state.templates[1].id;
  }

  const params = new URLSearchParams(location.search);
  const paytestToken = (params.get('paytest') || '').trim();
  if (paytestToken) {
    try {
      const cr = await fetch(`/api/checkout/config?paytest=${encodeURIComponent(paytestToken)}`);
      const cd = await cr.json().catch(() => null);
      if (cd?.ownerTest) {
        state.ownerTest = true;
        state.ownerTestToken = paytestToken;
        const pChan = (params.get('provider') || '').toLowerCase();
        if (pChan === 'alipay' || pChan === 'wechat' || pChan === 'global') selectedPayProvider = pChan;
      }
    } catch {}
  }

  const paidOrderId = params.get('paid') === '1' ? (params.get('orderId') || '') : '';
  if (paidOrderId) {
    setActiveTopAndStage();
    pollPaidOrderReturn(paidOrderId);
    return;
  }

  routeFromHash();
}

boot();
