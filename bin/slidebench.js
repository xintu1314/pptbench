#!/usr/bin/env node
import { startServer } from '../src/server.js';
import { startMcpServer } from '../src/mcp.js';
import { runSetup } from '../src/setup.js';
import { getLicenseState } from '../src/payment.js';
import { activatePro, installPro } from '../src/activate-pro.js';
import { listTemplates, getProDir } from '../src/catalog.js';
import { listProjects } from '../src/projects.js';

const args = process.argv.slice(2);
const cmd = args[0] && !args[0].startsWith('-') ? args[0] : 'serve';

function getFlag(name, fallback) {
  const idx = args.indexOf(name);
  if (idx !== -1 && args[idx + 1]) return args[idx + 1];
  return fallback;
}

if (cmd === 'serve') {
  const port = Number(getFlag('--port', getFlag('-p', process.env.PORT || '4320')));
  const host = getFlag('--host', '127.0.0.1');
  startServer({ port, host });
} else if (cmd === 'mcp') {
  const port = Number(getFlag('--port', getFlag('-p', process.env.PORT || '4320')));
  startMcpServer({ port }).catch((err) => {
    console.error('[pptbench mcp]', err);
    process.exit(1);
  });
} else if (cmd === 'setup') {
  runSetup(args[1] || 'all');
} else if (cmd === 'activate') {
  const key = args[1];
  if (!key) {
    console.error('用法: pptbench activate PPTBENCH-PRO-XXXX-XXXX-XXXX');
    process.exit(1);
  }
  await activatePro(key);
} else if (cmd === 'install') {
  const archivePath = args[1];
  if (!archivePath) {
    console.error('用法: pptbench install <path/to/pptbench-pro.tar.gz>');
    process.exit(1);
  }
  try {
    installPro(archivePath);
  } catch (err) {
    console.error('安装失败:', err?.message || err);
    process.exit(1);
  }
} else if (cmd === 'templates') {
  const items = listTemplates();
  for (const t of items) {
    console.log(`${t.id.padEnd(16)} [${t.tier.toUpperCase().padEnd(4)}] ${t.pages}p  ${t.name} (${t.en})`);
  }
} else if (cmd === 'projects') {
  const items = listProjects();
  if (!items.length) console.log('暂无本地项目');
  for (const p of items) {
    console.log(`${p.id.padEnd(20)} ${p.slideCount}p  ${p.name} (${p.templateId})`);
  }
} else if (cmd === 'status') {
  const lic = getLicenseState();
  const items = listTemplates();
  console.log('PPTBench Pro:', lic.unlocked ? `UNLOCKED (${lic.maskedKey})` : 'FREE');
  console.log('Templates:   ', `${items.length} loaded (${getProDir()})`);
} else {
  console.log(`PPTBench — HTML PPT 模板风格库 & MCP 可视化工作台

用法:
  pptbench serve [--port 4320]         启动本地可视化工作台
  pptbench mcp                         启动标准 stdio MCP 服务
  pptbench setup [cursor|claude|codex|windsurf|antigravity]
  pptbench activate <PRO-KEY>          校验设备并在线下载安装全部 21 套 Pro 风格
  pptbench install <pro.tar.gz>        离线校验并安装 Pro 资产包
  pptbench templates                   列出当前已加载的模板风格
  pptbench projects                    列出本地「我的项目」
  pptbench status                      查看 Pro 授权与模板加载状态
`);
}
