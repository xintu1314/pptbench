/**
 * CLI MCP setup helper for Claude Code, Cursor, Codex, Windsurf, and Antigravity.
 * Modeled on ScreenBench's setup command.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT } from './catalog.js';

export function mcpServerEntry() {
  return {
    command: 'node',
    args: [path.join(ROOT, 'bin', 'pptbench.js'), 'mcp'],
  };
}

export function getAgentConfigSnippets() {
  const binPath = path.join(ROOT, 'bin', 'pptbench.js');
  const jsonSnippet = JSON.stringify({
    mcpServers: {
      pptbench: {
        command: 'node',
        args: [binPath, 'mcp'],
      },
    },
  }, null, 2);

  return {
    claude: {
      name: 'Claude Code',
      cmd: `claude mcp add pptbench -- node "${binPath}" mcp`,
      configPath: '~/.claude.json',
      snippet: jsonSnippet,
    },
    cursor: {
      name: 'Cursor',
      cmd: `node "${binPath}" setup cursor`,
      configPath: '~/.cursor/mcp.json',
      snippet: jsonSnippet,
    },
    codex: {
      name: 'Codex',
      cmd: `codex mcp add pptbench -- node "${binPath}" mcp`,
      configPath: '~/.codex/config.toml',
      snippet: `[mcp_servers.pptbench]\ncommand = "node"\nargs = ["${binPath}", "mcp"]`,
    },
    windsurf: {
      name: 'Windsurf',
      cmd: `node "${binPath}" setup windsurf`,
      configPath: '~/.codeium/windsurf/mcp_config.json',
      snippet: jsonSnippet,
    },
    antigravity: {
      name: 'Antigravity',
      cmd: `node "${binPath}" setup antigravity`,
      configPath: '~/.gemini/antigravity/mcp_config.json',
      snippet: jsonSnippet,
    },
  };
}

export function runSetup(agent = 'all') {
  const home = os.homedir();
  const entry = mcpServerEntry();
  const targets = {
    cursor: path.join(home, '.cursor', 'mcp.json'),
    windsurf: path.join(home, '.codeium', 'windsurf', 'mcp_config.json'),
    antigravity: path.join(home, '.gemini', 'antigravity', 'mcp_config.json'),
  };
  const keys = agent === 'all' ? Object.keys(targets) : [agent];

  for (const k of keys) {
    const file = targets[k];
    if (!file) {
      const snips = getAgentConfigSnippets();
      if (snips[k]) {
        console.log(`\n[${snips[k].name}] 请运行以下命令挂载 MCP:\n  ${snips[k].cmd}\n`);
      }
      continue;
    }
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      let cfg = {};
      if (fs.existsSync(file)) {
        cfg = JSON.parse(fs.readFileSync(file, 'utf-8') || '{}');
      }
      cfg.mcpServers = cfg.mcpServers || {};
      cfg.mcpServers.pptbench = entry;
      fs.writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n', 'utf-8');
      console.log(`✓ 已写入 ${k} MCP 配置: ${file}`);
    } catch (err) {
      console.error(`✗ 写入 ${k} 配置失败: ${err.message}`);
    }
  }
}
