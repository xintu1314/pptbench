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

---

## 24 套双语模板视觉墙（共 406 页）

### 开源免费版内置（3 套完整源码）

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/folio-prism"><img src="https://pptbench.dev/previews/folio-prism/collage.webp" alt="棱镜数据平台方案" width="100%" /></a><br/>
      <sub><b>棱镜数据平台方案</b> · 8 页 · 数据方案</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/folio-echo"><img src="https://pptbench.dev/previews/folio-echo/collage.webp" alt="黑曜工业风演示" width="100%" /></a><br/>
      <sub><b>黑曜工业风演示</b> · 8 页 · 产品发布</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/vector-typo"><img src="https://pptbench.dev/previews/vector-typo/collage.webp" alt="极简纯排版年报" width="100%" /></a><br/>
      <sub><b>极简纯排版年报</b> · 20 页 · 商业汇报</sub>
    </td>
  </tr>
</table>

### PPTBench Pro 旗舰商业风格（21 套 · 仅外链预览图）

> 本公开仓库**不包含** 21 套 Pro 模板源码；购买 Pro 后通过签名加密通道（`npx -y pptbench activate <KEY>`）验签安装到本地 `~/.pptbench/pro`。点击下方任意 1+6 拼图可直达 [pptbench.dev](https://pptbench.dev/studio/) 在线浏览全页。

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/still"><img src="https://pptbench.dev/previews/still/collage.webp" alt="间室 · 光影设计展" width="100%" /></a><br/>
      <sub><b>间室 · 光影设计展</b> · 16 页 · 创意作品集</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/canopy"><img src="https://pptbench.dev/previews/canopy/collage.webp" alt="Apple 环境报告解读" width="100%" /></a><br/>
      <sub><b>Apple 环境报告解读</b> · 16 页 · 学术研究</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/rise"><img src="https://pptbench.dev/previews/rise/collage.webp" alt="朱红雕塑年度述职" width="100%" /></a><br/>
      <sub><b>朱红雕塑年度述职</b> · 20 页 · 商业汇报</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/vista"><img src="https://pptbench.dev/previews/vista/collage.webp" alt="映澜科技 · AI 介绍" width="100%" /></a><br/>
      <sub><b>映澜科技 · AI 介绍</b> · 28 页 · 数据方案</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/sunroom"><img src="https://pptbench.dev/previews/sunroom/collage.webp" alt="日光食社 · 夏日提案" width="100%" /></a><br/>
      <sub><b>日光食社 · 夏日提案</b> · 16 页 · 品牌营销</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/xiaochi"><img src="https://pptbench.dev/previews/xiaochi/collage.webp" alt="小池 · 古诗互动课堂" width="100%" /></a><br/>
      <sub><b>小池 · 古诗互动课堂</b> · 16 页 · 教学课件</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/fizz"><img src="https://pptbench.dev/previews/fizz/collage.webp" alt="可口可乐影院提案" width="100%" /></a><br/>
      <sub><b>可口可乐影院提案</b> · 20 页 · 品牌营销</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/proof"><img src="https://pptbench.dev/previews/proof/collage.webp" alt="试样创意作品集" width="100%" /></a><br/>
      <sub><b>试样创意作品集</b> · 16 页 · 创意作品集</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/veyra-press"><img src="https://pptbench.dev/previews/veyra-press/collage.webp" alt="硬科技融资路演" width="100%" /></a><br/>
      <sub><b>硬科技融资路演</b> · 16 页 · 融资路演</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/axis"><img src="https://pptbench.dev/previews/axis/collage.webp" alt="蓝金质量管理年报" width="100%" /></a><br/>
      <sub><b>蓝金质量管理年报</b> · 20 页 · 商业汇报</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/shift-2027"><img src="https://pptbench.dev/previews/shift-2027/collage.webp" alt="暗黑荧光年度规划" width="100%" /></a><br/>
      <sub><b>暗黑荧光年度规划</b> · 16 页 · 商业汇报</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/bloom-year"><img src="https://pptbench.dev/previews/bloom-year/collage.webp" alt="黑粉画册年报" width="100%" /></a><br/>
      <sub><b>黑粉画册年报</b> · 20 页 · 商业汇报</sub>
    </td>
  </tr>
</table>

<details>
<summary><b>展开查看其余 9 套 Pro 风格（合计 24 套）</b></summary>
<br/>

<table>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/heng"><img src="https://pptbench.dev/previews/heng/collage.webp" alt="国企年终工作汇报" width="100%" /></a><br/>
      <sub><b>国企年终工作汇报</b> · 20 页 · 商业汇报</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/mint"><img src="https://pptbench.dev/previews/mint/collage.webp" alt="薄荷青年终总结" width="100%" /></a><br/>
      <sub><b>薄荷青年终总结</b> · 18 页 · 商业汇报</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/tide-class"><img src="https://pptbench.dev/previews/tide-class/collage.webp" alt="水循环 · 互动课堂" width="100%" /></a><br/>
      <sub><b>水循环 · 互动课堂</b> · 16 页 · 教学课件</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/tide-water"><img src="https://pptbench.dev/previews/tide-water/collage.webp" alt="水循环 · 地理科普" width="100%" /></a><br/>
      <sub><b>水循环 · 地理科普</b> · 16 页 · 教学课件</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/arc-plan"><img src="https://pptbench.dev/previews/arc-plan/collage.webp" alt="青柠绿线年度规划" width="100%" /></a><br/>
      <sub><b>青柠绿线年度规划</b> · 16 页 · 商业汇报</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/atlas"><img src="https://pptbench.dev/previews/atlas/collage.webp" alt="学院派研究报告" width="100%" /></a><br/>
      <sub><b>学院派研究报告</b> · 16 页 · 学术研究</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/vector-photo"><img src="https://pptbench.dev/previews/vector-photo/collage.webp" alt="克莱因蓝摄影汇报" width="100%" /></a><br/>
      <sub><b>克莱因蓝摄影汇报</b> · 20 页 · 商业汇报</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/folio-ridge"><img src="https://pptbench.dev/previews/folio-ridge/collage.webp" alt="雪线户外年报" width="100%" /></a><br/>
      <sub><b>雪线户外年报</b> · 8 页 · 商业汇报</sub>
    </td>
    <td align="center" width="33%" valign="top">
      <a href="https://pptbench.dev/studio/#style/bloom-v1"><img src="https://pptbench.dev/previews/bloom-v1/collage.webp" alt="黑粉年报 · 初版" width="100%" /></a><br/>
      <sub><b>黑粉年报 · 初版</b> · 20 页 · 商业汇报</sub>
    </td>
  </tr>
</table>

</details>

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
