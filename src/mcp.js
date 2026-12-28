/**
 * PPTBench Standard stdio MCP Server (modeled on ScreenBench / AppBench src/mcp.js).
 * Connects Claude Code, Cursor, Codex, Windsurf, and Antigravity directly to:
 *  - All 25 bilingual (ZH/EN) HTML PPT style templates & clean source code
 *  - Local "My Projects" multi-slide HTML decks with live workbench hot-editing
 *  - Editable + animated 16:9 .pptx export
 */
import { execFile } from 'node:child_process';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  ROOT,
  DATA_DIR,
  listTemplates,
  getTemplateDetail,
  buildTemplateCode,
} from './catalog.js';
import {
  listProjects,
  getProject,
  getActiveProjectId,
  setActiveProjectId,
  createProject,
  importHtmlToProject,
  saveProjectSlide,
  deleteProjectSlide,
  listProjectFeedback,
  resolveProjectFeedback,
} from './projects.js';
import { getLicenseState } from './payment.js';

const textRes = (s) => ({ content: [{ type: 'text', text: String(s) }] });

const INSTRUCTIONS = `PPTBench 是面向 AI 编程智能体的 HTML PPT 模板风格库与本地可视化演示工作台。
核心工作流：
1. 先调用 list_templates 查看全部 24 套中英双语高审美 PPT 风格（含 3 套免费与 21 套 Pro）。
2. 调用 get_template_context 读取目标风格的 tokens.css、guide.md 与精简可运行 HTML/CSS/JS 参考源码（支持 lang: "zh" | "en"）。
3. 调用 create_project 或使用当前活跃项目，用 write_slide 逐页写入 1600x900 幻灯片 HTML（<section class="sb-slide">...</section>），或调用 import_deck 直接把一整份单文件 HTML PPT 完整导入「我的项目」。工作台 http://127.0.0.1:4320/studio/#project 会自动热更新，用户可实时浏览、点选改字、按 C 键批注反馈。
4. 用户在工作台添加批注后，调用 get_feedback 读取修改意见，按页修改完后调用 resolve_feedback 标记已解决。
5. 完成后可调用 export_pptx 导出原生可编辑带动画 .pptx，或调用 open_workbench 打开工作台。`;

export async function startMcpServer({ port = 4320 } = {}) {
  const server = new McpServer(
    { name: 'pptbench', version: '0.2.0' },
    { instructions: INSTRUCTIONS },
  );

  // 1. list_templates
  server.registerTool(
    'list_templates',
    {
      description: '列出 PPTBench 中全部 HTML PPT 模板风格（含中英双语元数据、色板、页数与免费/Pro 标识）。',
      inputSchema: {
        lang: z.enum(['zh', 'en']).optional().describe('返回语言：zh（中文）或 en（English）'),
        category: z.string().optional().describe('按场景分类过滤'),
      },
    },
    async ({ lang = 'zh', category }) => {
      const lic = getLicenseState();
      let items = listTemplates({ lang });
      if (category) items = items.filter((t) => t.category.includes(category));
      const lines = items.map((t) =>
        `- **${t.id}** | ${t.name} (${t.en}) | ${t.category} | ${t.pages} 页 | ${t.tier.toUpperCase()} | 色板: ${(t.swatch || []).join(', ')}\n  ${t.summary}`
      );
      return textRes(
        `PPTBench 模板库（共 ${items.length} 套，Pro 状态: ${lic.unlocked ? '已解锁' : '免费版'}，全部支持中英双语）:\n\n${lines.join('\n')}`
      );
    },
  );

  // 2. get_template_context
  server.registerTool(
    'get_template_context',
    {
      description: '读取指定 HTML PPT 模板的完整 Design Tokens、设计指南与精简可运行 HTML/CSS/JS 源码，供 1:1 风格复刻。',
      inputSchema: {
        templateId: z.string().describe('模板 id，如 bloom-year、vector-photo、atlas、proof、fizz、canopy'),
        lang: z.enum(['zh', 'en']).optional().describe('目标演示语言（zh 或 en）'),
        includeCode: z.boolean().optional().describe('是否附带完整精简 HTML/CSS/JS 参考源码（默认 true）'),
      },
    },
    async ({ templateId, lang = 'zh', includeCode = true }) => {
      const detail = getTemplateDetail(templateId, { lang });
      if (!detail) return textRes(`未找到模板: ${templateId}`);
      const lic = getLicenseState();
      if (detail.tier === 'pro' && !lic.unlocked && process.env.PPTBENCH_ALLOW_ALL !== '1') {
        return textRes(
          `模板「${detail.name}」为 PPTBench Pro 商业旗舰风格（首发买断价 ¥99 / $14.9）。\n` +
          `免费风格可直接读取：folio-prism、folio-echo、vector-typo。\n` +
          `如需解锁全部 24 套风格，请前往 https://pptbench.dev/studio/#pro 开通 Pro 或运行 pptbench activate <KEY>。`
        );
      }
      const parts = [
        `# ${detail.name} (${detail.en}) [${lang.toUpperCase()}]`,
        `- 场景：${detail.category} | 页数：${detail.pages} | 色板：${(detail.swatch || []).join(' · ')}`,
        `- 摘要：${detail.summary}`,
        `\n## Design Tokens (tokens.css)\n\`\`\`css\n${detail.tokens}\n\`\`\``,
        `\n## 设计规范 (guide.md)\n${detail.guide}`,
      ];
      if (includeCode) {
        const codeObj = buildTemplateCode(templateId, { lang });
        if (codeObj?.code) {
          parts.push(`\n## 参考模板源码 (HTML/CSS/JS)\n\`\`\`html\n${codeObj.code}\n\`\`\``);
        }
      }
      return textRes(parts.join('\n'));
    },
  );

  // 3. list_projects
  server.registerTool(
    'list_projects',
    {
      description: '列出用户在 PPTBench「我的项目」中创建的所有本地 PPT 项目及当前活跃项目。',
      inputSchema: {},
    },
    async () => {
      const all = listProjects();
      const activeId = getActiveProjectId();
      if (!all.length) return textRes('当前还没有本地项目。可调用 create_project 基于任意风格新建一个演示项目。');
      const lines = all.map((p) =>
        `${p.id === activeId ? '★ ' : '  '}${p.id} — ${p.name}（风格: ${p.templateId} · ${p.lang.toUpperCase()} · ${p.slideCount} 页）`
      );
      return textRes(`本地 PPT 项目（共 ${all.length} 个）：\n${lines.join('\n')}`);
    },
  );

  // 4. create_project
  server.registerTool(
    'create_project',
    {
      description: '基于指定视觉风格创建一个新的可编辑 HTML PPT 项目，并设为当前活跃项目。',
      inputSchema: {
        name: z.string().describe('项目名称'),
        templateId: z.string().optional().describe('基准风格 id，默认 bloom-year'),
        lang: z.enum(['zh', 'en']).optional().describe('语言：zh 或 en'),
      },
    },
    async ({ name, templateId = 'bloom-year', lang = 'zh' }) => {
      const proj = createProject({ name, templateId, lang });
      return textRes(
        `已创建项目「${proj.name}」（id: ${proj.id}，风格: ${proj.templateId}，语言: ${proj.lang}，已初始化 ${proj.slides.length} 页）。\n` +
        `可在工作台在线编辑：http://127.0.0.1:${port}/#project/${encodeURIComponent(proj.id)}`
      );
    },
  );

  // 5. switch_project
  server.registerTool(
    'switch_project',
    {
      description: '切换当前活跃的本地 PPT 项目。',
      inputSchema: { projectId: z.string().describe('项目 id') },
    },
    async ({ projectId }) => {
      const proj = getProject(projectId);
      if (!proj) return textRes(`未找到项目: ${projectId}`);
      setActiveProjectId(proj.id);
      return textRes(`已切换到项目「${proj.name}」（${proj.slides.length} 页）。`);
    },
  );

  // 6. list_slides
  server.registerTool(
    'list_slides',
    {
      description: '列出指定或当前活跃 PPT 项目的全部幻灯片页面。',
      inputSchema: { projectId: z.string().optional().describe('项目 id，不填则使用当前活跃项目') },
    },
    async ({ projectId }) => {
      const id = projectId || getActiveProjectId();
      const proj = id ? getProject(id) : null;
      if (!proj) return textRes('暂无活跃项目，请先调用 create_project。');
      const lines = proj.slides.map((s) => `${String(s.index).padStart(2, '0')}. [${s.id}] ${s.title}`);
      return textRes(`项目「${proj.name}」（id: ${proj.id}）共 ${proj.slides.length} 页：\n${lines.join('\n')}`);
    },
  );

  // 7. read_slide
  server.registerTool(
    'read_slide',
    {
      description: '读取项目中某一页幻灯片的 HTML 源码。',
      inputSchema: {
        slideId: z.string().describe('页面 id，如 01-cover'),
        projectId: z.string().optional().describe('项目 id，不填使用当前活跃项目'),
      },
    },
    async ({ slideId, projectId }) => {
      const id = projectId || getActiveProjectId();
      const proj = id ? getProject(id) : null;
      if (!proj) return textRes('未找到项目');
      const slide = proj.slides.find((s) => s.id === slideId);
      if (!slide) return textRes(`未找到页面: ${slideId}`);
      return textRes(`<!-- Slide ${slide.index}: ${slide.title} (${slide.id}) -->\n${slide.html}`);
    },
  );

  // 8. write_slide
  server.registerTool(
    'write_slide',
    {
      description: '新建或覆盖项目中的一页 1600×900 HTML 幻灯片（<section class="sb-slide">...</section>），写入后工作台即可在线可视化编辑。',
      inputSchema: {
        slideId: z.string().describe('页面 id，如 01-cover 或 06-summary'),
        title: z.string().describe('页面标题'),
        html: z.string().describe('单页 1600×900 幻灯片 HTML 代码（以 <section class="sb-slide"> 包裹）'),
        projectId: z.string().optional().describe('项目 id，不填使用当前活跃项目'),
      },
    },
    async ({ slideId, title, html, projectId }) => {
      let id = projectId || getActiveProjectId();
      if (!id) {
        const created = createProject({ name: 'AI 演示项目' });
        id = created.id;
      }
      const proj = saveProjectSlide(id, slideId, { title, html });
      return textRes(
        `已写入页面 [${slideId}]「${title}」到项目「${proj.name}」（当前共 ${proj.slides.length} 页）。\n` +
        `工作台地址：http://127.0.0.1:${port}/#project/${encodeURIComponent(proj.id)}`
      );
    },
  );

  // 9. delete_slide
  server.registerTool(
    'delete_slide',
    {
      description: '删除项目中的指定幻灯片页面。',
      inputSchema: {
        slideId: z.string().describe('要删除的页面 id'),
        projectId: z.string().optional().describe('项目 id'),
      },
    },
    async ({ slideId, projectId }) => {
      const id = projectId || getActiveProjectId();
      if (!id) return textRes('未找到活跃项目');
      const proj = deleteProjectSlide(id, slideId);
      return textRes(`已删除页面 ${slideId}，项目「${proj.name}」剩余 ${proj.slides.length} 页。`);
    },
  );

  // 10. export_pptx
  server.registerTool(
    'export_pptx',
    {
      description: '将任意风格模板或用户项目一键导出为原生可编辑 + 带动画的 16:9 PowerPoint (.pptx) 文件。',
      inputSchema: {
        templateId: z.string().optional().describe('模板 id（与 projectId 二选一）'),
        projectId: z.string().optional().describe('用户项目 id（与 templateId 二选一）'),
        lang: z.enum(['zh', 'en']).optional().describe('导出语言（zh 或 en）'),
      },
    },
    async ({ templateId, projectId, lang = 'zh' }) => {
      const script = path.join(ROOT, 'scripts', 'export-pptx.py');
      const args = [script];
      let outPath = '';
      if (projectId) {
        outPath = path.join(DATA_DIR, 'pptx', `project-${path.basename(projectId)}.pptx`);
        args.push('--project', projectId, '--out', outPath);
      } else if (templateId) {
        outPath = path.join(DATA_DIR, 'pptx', `${path.basename(templateId)}-${lang}-editable.pptx`);
        args.push(templateId, '--lang', lang, '--out', outPath);
      } else {
        return textRes('请提供 templateId 或 projectId。');
      }
      const stdout = await new Promise((resolve, reject) => {
        execFile('python3', args, { timeout: 150000 }, (err, out, errOut) => {
          if (err) reject(new Error(errOut || err.message));
          else resolve(out);
        });
      });
      return textRes(`导出成功！\n文件位置：${outPath}\n${stdout.trim()}`);
    },
  );

  // 11. import_deck (AI imports a complete standalone HTML PPT directly into My Projects)
  server.registerTool(
    'import_deck',
    {
      description: '将 AI 写好的完整单文件 HTML PPT（源码字符串或本机 .html 文件路径）一键拆解并导入 PPTBench「我的项目」，工作台将自动热更新展示全部页面，支持在线编辑、批注与导出 PPTX。',
      inputSchema: {
        name: z.string().describe('项目名称，如「2026 Q4 业务复盘」'),
        html: z.string().optional().describe('完整 HTML PPT 源码字符串（与 filePath 二选一）'),
        filePath: z.string().optional().describe('本机 HTML PPT 文件绝对路径（与 html 二选一）'),
        templateId: z.string().optional().describe('参考母版风格 id（选填）'),
        lang: z.enum(['zh', 'en']).optional().describe('语言版本'),
      },
    },
    async ({ name, html, filePath, templateId = 'custom', lang = 'zh' }) => {
      const sourceUrl = filePath ? (filePath.startsWith('http') ? filePath : `file://${path.resolve(filePath)}`) : '';
      const proj = await importHtmlToProject({ html: html || '', sourceUrl, name, templateId, lang });
      return textRes(
        `已成功将完整 PPT 导入「我的项目」：\n` +
        `- 项目名称：${proj.name}\n- 项目 ID：${proj.id}\n- 共拆解页面：${proj.slides.length} 页\n` +
        `- 工作台地址：http://127.0.0.1:${port}/#project/${encodeURIComponent(proj.id)}`
      );
    },
  );

  // 12. get_feedback (Read user C-key element annotations from workbench, 1:1 like AppBench)
  server.registerTool(
    'get_feedback',
    {
      description: '读取用户在 PPTBench 工作台「我的项目」中按 C 键添加的元素级批注反馈，便于 AI 精准按页修改。',
      inputSchema: {
        projectId: z.string().optional().describe('项目 id，不填则使用当前活跃项目'),
        onlyOpen: z.boolean().optional().describe('是否仅返回未解决批注，默认 true'),
      },
    },
    async ({ projectId, onlyOpen = true }) => {
      const id = projectId || getActiveProjectId();
      if (!id) return textRes('暂无活跃项目。');
      let items = listProjectFeedback(id);
      if (onlyOpen) items = items.filter((i) => i.status !== 'resolved');
      if (!items.length) return textRes(`项目 ${id} 当前没有待处理批注。`);
      const lines = items.map((i) =>
        `- [${i.id}] 第 ${i.slideIndex} 页 (${i.slideId}) | 元素: ${i.selector || '画布'} | 原文: "${i.excerpt}"\n  修改意见：${i.note}`
      );
      return textRes(`项目 ${id} 待处理批注（共 ${items.length} 条）：\n${lines.join('\n')}`);
    },
  );

  // 13. resolve_feedback
  server.registerTool(
    'resolve_feedback',
    {
      description: '将用户在工作台留下的某条批注标记为已解决（修改完对应页面后调用）。',
      inputSchema: {
        feedbackId: z.string().describe('批注 id，来自 get_feedback'),
        projectId: z.string().optional().describe('项目 id，不填则使用当前活跃项目'),
      },
    },
    async ({ feedbackId, projectId }) => {
      const id = projectId || getActiveProjectId();
      if (!id) return textRes('未找到活跃项目');
      const item = resolveProjectFeedback(id, feedbackId, 'resolved');
      if (!item) return textRes(`未找到批注: ${feedbackId}`);
      return textRes(`已标记批注 ${feedbackId} 为已解决。`);
    },
  );

  // 14. open_workbench
  server.registerTool(
    'open_workbench',
    {
      description: '返回 PPTBench 本地可视化工作台地址（支持查看风格库、在线编辑「我的项目」及导出 PPTX）。',
      inputSchema: {
        view: z.enum(['gallery', 'project', 'compare', 'agent']).optional().describe('目标视图'),
      },
    },
    async ({ view = 'project' }) => {
      const url = `http://127.0.0.1:${port}/#${view}`;
      return textRes(`PPTBench 工作台地址：${url}\n（如尚未启动本地服务，请运行 npm run serve）`);
    },
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
}
