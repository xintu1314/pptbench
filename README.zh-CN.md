<div align="center">

# PPTBench

**AI 时代的 PPT 工作台。**  
选风格，交给 AI，交付可编辑 HTML 与 PowerPoint 演示文稿。

[English](./README.md) · [简体中文](./README.zh-CN.md)

[![官网](https://img.shields.io/badge/官网-pptbench.dev-000000?style=flat-square)](https://pptbench.dev)
[![npm](https://img.shields.io/npm/v/pptbench?style=flat-square&color=111111)](https://www.npmjs.com/package/pptbench)
[![MCP](https://img.shields.io/badge/MCP-远程%20HTTP%20%26%20本地%20Stdio-111111?style=flat-square)](https://pptbench.dev/studio/#agent)
[![License: MIT](https://img.shields.io/badge/License-MIT-111111?style=flat-square)](./LICENSE)

<br />

<a href="https://pptbench.dev">
  <img src="https://pptbench.dev/site/og-cover.png" alt="PPTBench — AI 时代的 PPT 工作台" width="100%" />
</a>

</div>

---

## 为什么做 PPTBench？

直接让 AI 生成 PPT，往往版式松散、配色失控、导出的图片无法二次修改。**PPTBench** 将经过打磨的 **16:9 高审美 HTML PPT 设计系统**（色板 Tokens、排版规范与精简可运行 HTML/CSS/JS 源码）封装为标准 MCP 工具与可视化工作台，支持 **画布直接改字**、**按 `C` 键元素级批注** 与 **一键导出原生可编辑带动画 `.pptx`**。

- **24 套中英双语视觉系统 · 共 406 页**：覆盖商业汇报、融资路演、产品发布、数据方案、互动教学与创意作品集（[在线浏览全部风格 →](https://pptbench.dev/studio/)）
- **免安装远程 MCP + 本地 14 工具 MCP**：原生兼容 Claude Code、Cursor、Codex、Windsurf、Antigravity
- **可视化「我的项目」工作台**：画布直接改字、替换配图、按 `C` 键指着元素给 AI 留批注、导出 100% 离线单文件 HTML
- **原生可编辑 `.pptx` 导出**：把 1600×900 网页 DOM 精准转为 PowerPoint 可编辑文本框、原生表格、内嵌高清配图、SVG 图表可编辑文字与原生 OOXML 进场动效

### 精选风格预览

<table>
  <tr>
    <td align="center" width="33%"><a href="https://pptbench.dev/studio/#style/still"><img src="https://pptbench.dev/previews/still/cover.webp" alt="STILL" /></a><br/><sub><b>STILL 闇室</b> · 黑白策展</sub></td>
    <td align="center" width="33%"><a href="https://pptbench.dev/studio/#style/canopy"><img src="https://pptbench.dev/previews/canopy/cover.webp" alt="CANOPY" /></a><br/><sub><b>CANOPY</b> · 植物志 ESG</sub></td>
    <td align="center" width="33%"><a href="https://pptbench.dev/studio/#style/rise"><img src="https://pptbench.dev/previews/rise/cover.webp" alt="RISE" /></a><br/><sub><b>RISE</b> · 年度复盘</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><a href="https://pptbench.dev/studio/#style/folio-prism"><img src="https://pptbench.dev/previews/folio-prism/cover.webp" alt="PRISM" /></a><br/><sub><b>PRISM 棱镜</b> · 数据方案（免费）</sub></td>
    <td align="center" width="33%"><a href="https://pptbench.dev/studio/#style/folio-echo"><img src="https://pptbench.dev/previews/folio-echo/cover.webp" alt="ECHO" /></a><br/><sub><b>ECHO 黑曜</b> · 硬件发布（免费）</sub></td>
    <td align="center" width="33%"><a href="https://pptbench.dev/studio/#style/vector-typo"><img src="https://pptbench.dev/previews/vector-typo/cover.webp" alt="VECTOR" /></a><br/><sub><b>VECTOR</b> · 瑞士纯排版（免费）</sub></td>
  </tr>
</table>

---

## 快速开始

### 方式 1：免安装远程 MCP（推荐）

直接挂载托管的 Streamable HTTP MCP 端点 `https://pptbench.dev/api/mcp`：

```bash
# Claude Code
claude mcp add --transport http pptbench https://pptbench.dev/api/mcp

# Codex
codex mcp add pptbench --url https://pptbench.dev/api/mcp
```

或在 **Cursor**（`~/.cursor/mcp.json`）、**Windsurf**、**Antigravity** 中写入：

```json
{
  "mcpServers": {
    "pptbench": {
      "url": "https://pptbench.dev/api/mcp"
    }
  }
}
```

### 方式 2：启动本地可视化工作台 & 14 个本地 MCP 工具

```bash
# 启动本地工作台（http://127.0.0.1:4320）
npx -y pptbench serve

# 一键写入本地 stdio MCP 配置
npx -y pptbench setup

# 直接启动 stdio MCP 服务
npx -y pptbench mcp
```

### 本地导出原生可编辑 `.pptx`

```bash
pip install playwright python-pptx pillow && playwright install chromium
npx -y pptbench serve
# 在本地工作台点击「导出 PPTX」，或让 AI 直接调用 export_pptx 工具
```

---

## 免费开源版（MIT）与 Pro 商业版

| 能力 | 开源免费版（MIT） | PPTBench Pro（¥99 / $14.90 一次买断） |
| :--- | :---: | :---: |
| 中英双语 HTML PPT 风格 | 3 套免费（`folio-prism` / `folio-echo` / `vector-typo`） | **全部 24 套（406 页中英双语）** |
| 本地工作台、在线改字、C 键批注、离线 HTML | 支持 | 支持 |
| 原生可编辑带动画 `.pptx` 导出 | 支持 | 支持 |
| 14 个本地 MCP 工具 & 远程 MCP | 3 套免费风格 | **全部 24 套 · 支持绑定 2 台设备** |

在 **[pptbench.dev/studio/#pro](https://pptbench.dev/studio/#pro)** 买断 Pro 后，本地终端执行一条命令即可通过签名加密通道校验并解锁全部 21 套 Pro 旗舰风格（安装至 `~/.pptbench/pro`）：

```bash
npx -y pptbench activate PPTBENCH-PRO-XXXX-XXXX-XXXX
```

---

## 开源协议

MIT © 2026 [PPTBench](https://pptbench.dev)
