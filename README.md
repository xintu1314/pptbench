<div align="center">

# PPTBench

**The PPT workbench for the AI era.**  
Pick a design system. Hand it to your AI coding agent. Ship editable HTML & PowerPoint decks.

[English](./README.md) · [简体中文](./README.zh-CN.md)

[![Website](https://img.shields.io/badge/Website-pptbench.dev-000000?style=flat-square)](https://pptbench.dev)
[![npm](https://img.shields.io/npm/v/pptbench?style=flat-square&color=111111)](https://www.npmjs.com/package/pptbench)
[![MCP](https://img.shields.io/badge/MCP-Streamable%20HTTP%20%26%20Stdio-111111?style=flat-square)](https://pptbench.dev/studio/#agent)
[![License: MIT](https://img.shields.io/badge/License-MIT-111111?style=flat-square)](./LICENSE)

<br />

<a href="https://pptbench.dev">
  <img src="https://pptbench.dev/site/og-cover.png" alt="PPTBench — The PPT Workbench for the AI Era" width="100%" />
</a>

</div>

---

## Why PPTBench?

AI coding agents (Claude Code, Cursor, Codex, Windsurf, Antigravity) can write clean HTML/CSS, yet generic prompts still produce soulless slides. **PPTBench** gives your agent production-tested **16:9 HTML slide design systems** (Design Tokens, typography hierarchy, charts, and slimmed runnable HTML/CSS/JS) plus a visual workbench with **click-to-edit text**, **C-key element annotations**, and **native editable animated `.pptx` export**.

- **24 Bilingual (ZH / EN) Slide Systems · 406 Slides** — business reports, pitch decks, product launches, SaaS data solutions, interactive lessons, and editorial portfolios ([browse live gallery →](https://pptbench.dev/studio/))
- **Zero-Install Remote MCP + 14-Tool Local MCP** — works out of the box with Claude Code, Cursor, Codex, Windsurf, and Antigravity
- **Visual "My Projects" Workbench** — inline text editing, image swapping, `C`-key visual annotations for AI iteration, and standalone offline HTML export
- **Native Editable `.pptx` Export** — converts live 1600×900 DOM layout into real PowerPoint text boxes, tables, embedded artwork, SVG chart text layers, and native OOXML entrance animations

### Style Showcase

<table>
  <tr>
    <td align="center" width="33%"><a href="https://pptbench.dev/studio/#style/still"><img src="https://pptbench.dev/previews/still/cover.webp" alt="STILL" /></a><br/><sub><b>STILL</b> · Monochrome Editorial</sub></td>
    <td align="center" width="33%"><a href="https://pptbench.dev/studio/#style/canopy"><img src="https://pptbench.dev/previews/canopy/cover.webp" alt="CANOPY" /></a><br/><sub><b>CANOPY</b> · Botanical ESG</sub></td>
    <td align="center" width="33%"><a href="https://pptbench.dev/studio/#style/rise"><img src="https://pptbench.dev/previews/rise/cover.webp" alt="RISE" /></a><br/><sub><b>RISE</b> · Annual Review</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><a href="https://pptbench.dev/studio/#style/folio-prism"><img src="https://pptbench.dev/previews/folio-prism/cover.webp" alt="PRISM" /></a><br/><sub><b>PRISM</b> · Data Cloud (Free)</sub></td>
    <td align="center" width="33%"><a href="https://pptbench.dev/studio/#style/folio-echo"><img src="https://pptbench.dev/previews/folio-echo/cover.webp" alt="ECHO" /></a><br/><sub><b>ECHO</b> · Obsidian Hardware (Free)</sub></td>
    <td align="center" width="33%"><a href="https://pptbench.dev/studio/#style/vector-typo"><img src="https://pptbench.dev/previews/vector-typo/cover.webp" alt="VECTOR" /></a><br/><sub><b>VECTOR</b> · Swiss Pure Type (Free)</sub></td>
  </tr>
</table>

---

## Quick Start

### Option 1 — Zero-Install Remote MCP (Recommended)

Connect directly to the hosted Streamable HTTP MCP server at `https://pptbench.dev/api/mcp`:

```bash
# Claude Code
claude mcp add --transport http pptbench https://pptbench.dev/api/mcp

# Codex
codex mcp add pptbench --url https://pptbench.dev/api/mcp
```

Or add to **Cursor** (`~/.cursor/mcp.json`), **Windsurf**, or **Antigravity**:

```json
{
  "mcpServers": {
    "pptbench": {
      "url": "https://pptbench.dev/api/mcp"
    }
  }
}
```

### Option 2 — Local Visual Workbench & 14-Tool Stdio MCP

```bash
# Start local visual HTML PPT workbench at http://127.0.0.1:4320
npx -y pptbench serve

# Auto-configure local stdio MCP for Cursor / Windsurf / Antigravity / Claude Code
npx -y pptbench setup

# Start stdio MCP server directly
npx -y pptbench mcp
```

### Export Native Editable PowerPoint (`.pptx`)

Local `.pptx` export uses Playwright + `python-pptx` to turn live 1600×900 HTML slides into real editable PowerPoint text boxes, tables, images, and OOXML animations:

```bash
pip install playwright python-pptx pillow && playwright install chromium
npx -y pptbench serve
# Click "Export PPTX" in the local workbench or call export_pptx via MCP
```

---

## MCP Tools (14 Tools in Local Stdio MCP)

| Tool | Purpose |
| :--- | :--- |
| `list_templates` | Browse available bilingual HTML PPT design systems |
| `get_template_context` | Read `tokens.css`, `guide.md`, and slimmed HTML/CSS/JS source |
| `list_projects` / `create_project` / `switch_project` | Manage local editable presentation projects |
| `list_slides` / `read_slide` / `write_slide` / `delete_slide` | Author or refine individual 1600×900 slides |
| `import_deck` | Import any standalone AI-generated HTML deck into My Projects |
| `get_feedback` / `resolve_feedback` | Read & resolve `C`-key canvas annotations left by the user |
| `export_pptx` | Render a project or template to editable animated `.pptx` |
| `open_workbench` | Return live workbench URL for instant visual review |

---

## Free (MIT) vs Pro

| Feature | Free (MIT Open Source) | PPTBench Pro (¥99 / $14.90 Lifetime) |
| :--- | :---: | :---: |
| Bilingual HTML PPT Systems | 3 Free (`folio-prism`, `folio-echo`, `vector-typo`) | **All 24 Systems (406 Slides, ZH & EN)** |
| Local Workbench, C-Key Annotations & HTML Export | Included | Included |
| Native Editable & Animated `.pptx` Export | Included | Included |
| 14-Tool Local Stdio MCP & Hosted Remote MCP | 3 Free Systems | **All 24 Systems · Bind up to 2 Devices** |

After purchasing at **[pptbench.dev/studio/#pro](https://pptbench.dev/studio/#pro)**, unlock all 21 Pro systems locally with a single command (SHA-256 verified private download into `~/.pptbench/pro`):

```bash
npx -y pptbench activate PPTBENCH-PRO-XXXX-XXXX-XXXX
```

---

## License

MIT © 2026 [PPTBench](https://pptbench.dev)
