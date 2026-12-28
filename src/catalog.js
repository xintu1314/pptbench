import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localizeTemplateMeta, translateSourceCodeToEnglish } from './i18n.js';
import { getTemplateTier } from './payment.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
export const TEMPLATES_DIR = path.join(ROOT, 'templates');
export const PREVIEWS_DIR = path.join(ROOT, 'previews');
export const WORKBENCH_DIR = path.join(ROOT, 'workbench');
export const DATA_DIR = path.join(ROOT, '.slidebench');

export function getProDir() {
  return process.env.PPTBENCH_PRO_DIR
    ? path.resolve(process.env.PPTBENCH_PRO_DIR)
    : path.join(os.homedir(), '.pptbench', 'pro');
}

export const PRO_DIR = getProDir();

export function resolveTemplateDir(id) {
  const safeId = path.basename(String(id || ''));
  const builtin = path.join(TEMPLATES_DIR, safeId);
  if (fs.existsSync(path.join(builtin, 'meta.json'))) return builtin;
  const pro = path.join(getProDir(), 'templates', safeId);
  if (fs.existsSync(path.join(pro, 'meta.json'))) return pro;
  return builtin;
}

export function resolveTemplateDeckFile(detail) {
  if (!detail?.deckPath) return '';
  const builtin = path.join(TEMPLATES_DIR, detail.deckPath);
  if (fs.existsSync(builtin)) return builtin;
  const pro = path.join(getProDir(), 'templates', detail.deckPath);
  if (fs.existsSync(pro)) return pro;
  return builtin;
}

export function resolveTemplateAssetDir(scope) {
  const safeScope = path.basename(String(scope || ''));
  const builtin = path.join(TEMPLATES_DIR, safeScope, 'assets');
  if (fs.existsSync(builtin)) return builtin;
  const pro = path.join(getProDir(), 'templates', safeScope, 'assets');
  if (fs.existsSync(pro)) return pro;
  return builtin;
}

export function resolvePreviewRoot(id) {
  const safeId = path.basename(String(id || ''));
  const builtin = path.join(PREVIEWS_DIR, safeId);
  if (fs.existsSync(builtin)) return builtin;
  const pro = path.join(getProDir(), 'previews', safeId);
  if (fs.existsSync(pro)) return pro;
  return builtin;
}

function safeRead(file) {
  try {
    return fs.readFileSync(file, 'utf-8');
  } catch {
    return '';
  }
}

export function listTemplates({ lang = 'zh' } = {}) {
  const seen = new Map();
  const scanRoot = (baseTplDir, basePrevDirRoot) => {
    if (!fs.existsSync(baseTplDir)) return;
    for (const ent of fs.readdirSync(baseTplDir, { withFileTypes: true })) {
      if (!ent.isDirectory() || ent.name.startsWith('_')) continue;
      if (seen.has(ent.name)) continue;
      const metaPath = path.join(baseTplDir, ent.name, 'meta.json');
      if (fs.existsSync(metaPath)) {
        seen.set(ent.name, { tplDir: path.join(baseTplDir, ent.name), prevRoot: path.join(basePrevDirRoot, ent.name), metaPath });
      }
    }
  };
  // Built-in templates take precedence so Pro archives can never shadow built-in Free templates
  scanRoot(TEMPLATES_DIR, PREVIEWS_DIR);
  const proDir = getProDir();
  scanRoot(path.join(proDir, 'templates'), path.join(proDir, 'previews'));

  const items = [];
  for (const [id, loc] of seen.entries()) {
    try {
      const meta = JSON.parse(fs.readFileSync(loc.metaPath, 'utf-8'));
      const basePrevDir = fs.existsSync(loc.prevRoot) ? loc.prevRoot : resolvePreviewRoot(id);
      const enPrevDir = path.join(basePrevDir, 'en');
      const useEnPrev = lang === 'en' && fs.existsSync(path.join(enPrevDir, 'collage.webp'));
      const prevDir = useEnPrev ? enPrevDir : basePrevDir;
      const prevUrlPrefix = useEnPrev ? `/previews/${encodeURIComponent(id)}/en` : `/previews/${encodeURIComponent(id)}`;
      const slidesDir = path.join(prevDir, 'slides');
      const collageFile = path.join(prevDir, 'collage.webp');
      const coverFile = path.join(prevDir, 'cover.webp');
      const hasCollage = fs.existsSync(collageFile);
      const hasCover = fs.existsSync(coverFile);
      const pv = hasCollage ? Math.floor(fs.statSync(collageFile).mtimeMs) : 0;
      const vq = pv ? `?v=${pv}` : '';
      let slideFiles = [];
      if (fs.existsSync(slidesDir)) {
        slideFiles = fs.readdirSync(slidesDir)
          .filter((f) => /\.(webp|png|jpg|jpeg)$/i.test(f))
          .sort();
      }
      const titles = meta.slideTitles || [];
      let slides;
      if (slideFiles.length > 0) {
        slides = slideFiles.map((f, idx) => ({
          index: idx + 1,
          file: f,
          title: titles[idx] || `第 ${String(idx + 1).padStart(2, '0')} 页`,
          url: `${prevUrlPrefix}/slides/${encodeURIComponent(f)}${vq}`,
        }));
      } else {
        const cdnPrefix = `https://pptbench.dev${prevUrlPrefix}`;
        const nPages = Number(meta.pages || titles.length || 0);
        slides = Array.from({ length: nPages }, (_, idx) => {
          const f = `${String(idx + 1).padStart(2, '0')}.webp`;
          return {
            index: idx + 1,
            file: f,
            title: titles[idx] || `第 ${String(idx + 1).padStart(2, '0')} 页`,
            url: `${cdnPrefix}/slides/${f}`,
          };
        });
      }
      const hashPart = meta.deckHash ? `#${meta.deckHash}` : '';
      const baseItem = {
        ...meta,
        tier: getTemplateTier(id),
        hasBilingual: true,
        hasCollage,
        hasCover,
        collageUrl: hasCollage ? `${prevUrlPrefix}/collage.webp${vq}` : null,
        coverUrl: hasCover ? `${prevUrlPrefix}/cover.webp${vq}` : null,
        deckUrl: `/play/${encodeURIComponent(id)}?lang=zh${hashPart}`,
        deckUrlEn: `/play/${encodeURIComponent(id)}?lang=en${hashPart}`,
        rawDeckUrl: `/templates/${meta.deckPath}${hashPart}`,
        pdfUrl: meta.pdfPath ? `/templates/${meta.pdfPath}` : null,
        sourceUrl: meta.sourcePath ? `/templates/${meta.sourcePath}` : null,
        slideCountRendered: slides.length,
        slides,
      };
      items.push(localizeTemplateMeta(baseItem, lang));
    } catch (err) {
      console.error(`Failed loading template ${id}:`, err.message);
    }
  }

  items.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  return items;
}

export function getTemplateDetail(id, { lang = 'zh' } = {}) {
  const safeId = path.basename(String(id || ''));
  const all = listTemplates({ lang });
  const tpl = all.find((t) => t.id === safeId);
  if (!tpl) return null;
  const dir = resolveTemplateDir(safeId);
  const tokens = safeRead(path.join(dir, 'tokens.css'));
  const guide = safeRead(path.join(dir, 'guide.md'));
  return { ...tpl, tokens, guide };
}

/**
 * Strip huge multi-MB base64 data URIs (embedded images/fonts/audio) from a real template deck.html
 * so the returned HTML/CSS/JS source code is clean, compact (~6-25KB), and ready to copy directly to AI!
 */
export function buildTemplateCode(id, { lang = 'zh', slideIndex = 0, assetOrigin = '' } = {}) {
  const detail = getTemplateDetail(id, { lang });
  if (!detail) return null;

  const htmlFile = resolveTemplateDeckFile(detail);
  const raw = safeRead(htmlFile);
  if (!raw) return null;

  const origin = (assetOrigin || process.env.PPTBENCH_ASSET_ORIGIN || 'http://127.0.0.1:4320').replace(/\/+$/, '');
  const assetScope = detail.deckPath.startsWith('_shared/') ? '_shared' : detail.id;
  const manifestFile = path.join(resolveTemplateAssetDir(assetScope), 'manifest.json');
  let assetManifest = {};
  try {
    if (fs.existsSync(manifestFile)) assetManifest = JSON.parse(fs.readFileSync(manifestFile, 'utf-8'));
  } catch {}

  let imgIdx = 0;
  let audioIdx = 0;

  let clean = raw
    // Replace embedded base64 fonts with a valid Anton/Impact fallback (never broken url(...) -> Times New Roman!)
    .replace(/@font-face\s*\{[^}]*data:font\/[^}]+\}/gi, () =>
      `@import url('https://fonts.googleapis.com/css2?family=Anton&display=swap');\n@font-face{font-family:Display;src:local('Anton'),local('Impact'),local('Helvetica Neue Bold')}`
    )
    // Replace embedded base64 images with REAL extracted template asset URLs (deduped by sha256)
    .replace(/data:image\/([a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)/gi, (_m, _sub, b64) => {
      const h = crypto.createHash('sha256').update(b64).digest('hex').slice(0, 16);
      const fname = assetManifest[h];
      if (fname) {
        return `${origin}/template-assets/${encodeURIComponent(assetScope)}/${encodeURIComponent(fname)}`;
      }
      return `https://placehold.co/1600x900/f3f4f6/141518?text=SLIDE_PHOTO_${++imgIdx}`;
    })
    // Replace embedded base64 audio
    .replace(/data:audio\/[a-z0-9+.-]+;base64,[A-Za-z0-9+/=]+/gi, () => `/* [EMBEDDED_AUDIO_${++audioIdx}] */`)
    // Strip multi-KB font license footer comments to save AI tokens
    .replace(/<!--[\s\S]{500,}?-->/g, '');

  // Keep output within a sweet-spot context window (<= 45,000 chars) while preserving full <style> + slide structure
  if (clean.length > 45000) {
    const styleM = clean.match(/<style[^>]*>[\s\S]*?<\/style>/i);
    const styleBlock = styleM ? styleM[0] : '';
    const scriptM = clean.match(/<script[^>]*>([\s\S]*?)<\/script>/i);
    const scriptExcerpt = scriptM ? scriptM[1].slice(0, 28000) + '\n/* ... remaining slide data truncated for context brevity ... */\n' : '';
    clean = `<!doctype html>
<html lang="${lang === 'en' ? 'en' : 'zh-CN'}">
<head>
<meta charset="utf-8">
<title>${detail.name} (${detail.en})</title>
${styleBlock}
</head>
<body>
<main></main>
<script>
${scriptExcerpt}
</script>
</body>
</html>`;
  }

  const slideNote = slideIndex > 0 && detail.slides[slideIndex - 1]
    ? ` | Focus Slide #${String(slideIndex).padStart(2, '0')}: ${detail.slides[slideIndex - 1].title}`
    : '';
  const langInstruction = lang === 'en'
    ? 'Generate all presentation copy in crisp, natural English.'
    : '请使用简练、高级的中文商业排版文案。';

  const headerComment = `<!--
  PPTBench HTML PPT Source Code — ${detail.name} (${detail.en}) [${lang.toUpperCase()}]${slideNote}
  Palette: ${(detail.swatch || []).join(' · ')} | Canvas: 1600x900 (16:9) | Pages: ${detail.pages}
  Instructions for AI: Reuse this exact CSS design system, typography scale, spacing, and 1600x900 slide architecture.
  Keep heading lengths and data array structures close to the template so charts, badges, and photography align cleanly.
  Keep existing /template-assets/ URLs (or replace with user-provided photos) and swap all slide copy & datasets to match the user's topic. ${langInstruction}
-->
`;

  if (lang === 'en') {
    clean = translateSourceCodeToEnglish(clean, detail.id);
  }

  const code = headerComment + clean;
  return {
    id: detail.id,
    name: detail.name,
    en: detail.en,
    lang,
    slideIndex,
    charCount: code.length,
    code,
  };
}

function extractCleanCssExcerpt(htmlFile) {
  const raw = safeRead(htmlFile);
  if (!raw) return '';
  const m = raw.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
  if (!m) return '';
  let css = m[1].replace(/url\((['"]?)data:[^)]+\1\)/gi, 'url(/* embedded-asset */)');
  css = css.replace(/\s+/g, ' ').trim();
  return css.length > 2600 ? css.slice(0, 2600) + ' /* ... */' : css;
}

export function buildTemplatePrompt(id, { lang = 'zh', slideIndex = 0 } = {}) {
  const detail = getTemplateDetail(id, { lang });
  if (!detail) return null;

  const htmlFile = resolveTemplateDeckFile(detail);
  const cssExcerpt = extractCleanCssExcerpt(htmlFile);
  const slideFocus = slideIndex > 0 && detail.slides[slideIndex - 1]
    ? `\n\n### ${lang === 'en' ? 'Focused Reference Slide' : '指定参考页面'}\n- #${String(slideIndex).padStart(2, '0')}「${detail.slides[slideIndex - 1].title}」`
    : '';

  const slideOutline = (detail.slideTitles || [])
    .map((t, i) => `${String(i + 1).padStart(2, '0')}. ${t}`)
    .join('\n');

  const prompt = lang === 'en'
    ? `# PPTBench HTML PPT Design System: ${detail.name} (${detail.en})

Build a single-file 16:9 (1600×900) HTML presentation strictly following this editorial design system.

## 1. Visual Identity
- **Style**: ${detail.name} · ${detail.subtitle}
- **Category**: ${detail.category} | **Pages**: ${detail.pages}
- **Palette**: ${(detail.swatch || []).join(' · ')}
- **Summary**: ${detail.summary}${slideFocus}

## 2. Design Tokens
\`\`\`css
${detail.tokens.trim()}
\`\`\`

## 3. Slide Outline (${detail.pages} Slides)
\`\`\`text
${slideOutline}
\`\`\`

## 4. Reference CSS Architecture
\`\`\`css
${cssExcerpt}
\`\`\`

## 5. Delivery Requirements
1. Output a standalone offline HTML deck locked to \`1600px × 900px\` with responsive \`transform: scale(...)\` fitting.
2. Support arrow keys, Space, Home/End, F fullscreen, and \`@page { size: 1600px 900px; margin: 0 }\` PDF printing.
3. Use \`font-variant-numeric: tabular-nums\` for all numbers. Keep all copy in natural, concise English.`
    : `# HTML PPT 视觉风格规范：${detail.name}（${detail.en}）

请严格按照以下 **PPTBench HTML PPT 设计系统**，使用单文件 HTML/CSS/JS 生成一套 16:9（1600×900）高审美网页演示文稿。

## 1. 风格定位与核心信息
- **风格名称**：${detail.name} · ${detail.en}（${detail.subtitle}）
- **适用场景**：${detail.category} | **参考页数**：${detail.pages} 页
- **核心色板**：${(detail.swatch || []).join(' · ')}
- **视觉摘要**：${detail.summary}${slideFocus}

## 2. Design Tokens
\`\`\`css
${detail.tokens.trim()}
\`\`\`

## 3. 设计语言与版式规范
${detail.guide.trim()}

## 4. 页面叙事结构参考（共 ${detail.pages} 页）
\`\`\`text
${slideOutline}
\`\`\`

## 5. 原版关键样式规则摘要
\`\`\`css
${cssExcerpt}
\`\`\`

## 6. 技术约束
1. 输出单个可离线运行的 HTML 文件，画布固定 \`1600px × 900px\`，通过 JS 等比自适应任意视口。
2. 支持键盘方向键、点击翻页、F 键全屏与 \`@page { size: 1600px 900px; margin: 0 }\` 打印。
3. 数字开启 \`font-variant-numeric: tabular-nums\`，杜绝紫蓝渐变塑料感。`;

  return {
    id: detail.id,
    name: detail.name,
    en: detail.en,
    lang,
    slideIndex,
    charCount: prompt.length,
    prompt,
  };
}
