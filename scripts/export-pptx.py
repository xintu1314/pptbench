#!/usr/bin/env python3
"""
Export any SlideBench HTML PPT template to a genuinely EDITABLE, ANIMATED 16:9 PowerPoint (.pptx) file.

Features (--mode editable, default):
  1. Live DOM Layout Extraction at 1600x900 -> exact 13.333" x 7.5" PowerPoint coordinates
  2. Native Slide Background Colors, CSS background-image/mask-image artwork & isolated media layers (zero double text)
  3. SVG Chart Text Splitting: extracts every <text> inside <svg> charts into native editable PowerPoint TextBoxes,
     and renders the pure text-free SVG chart geometry as a crisp transparent graphic layer underneath
  4. Native Editable Rounded/Rectangle/Oval Shapes for cards, bars, dividers, and dots
  5. Native Editable PowerPoint Tables for <table> elements
  6. Native Editable Multi-Run TextBoxes for every heading, KPI, paragraph, header, and footer
  7. Native OOXML Slide Transitions (<p:transition>) + Staggered Entrance & Chart-Grow Animations (<p:timing>)
     mapped directly from each template's CSS @keyframes (up/rise/grow/wide/draw/pop/reveal)

Usage:
  python3 scripts/export-pptx.py <template_id> [--out /path/to/out.pptx] [--mode editable|image] [--no-anim]
  python3 scripts/export-pptx.py --all [--mode editable|image]
"""
import argparse
import functools
import http.server
import io
import json
import os
import re
import sys
import threading
import time
from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.oxml import parse_xml
from pptx.oxml.ns import qn
from pptx.oxml.xmlchemy import OxmlElement
from pptx.util import Inches, Pt

ROOT = "/Users/believer/Downloads/html-ppt"
TPL_DIR = os.path.join(ROOT, "templates")
PREV_DIR = os.path.join(ROOT, "previews")
CACHE_DIR = os.path.join(ROOT, ".slidebench", "pptx")

# Exact 1600x900 -> 13.3333" x 7.5" mapping (120 CSS px = 1 inch; 1 CSS px = 0.6 pt)
PX_PER_INCH = 120.0
PT_PER_PX = 72.0 / PX_PER_INCH  # 0.6
SLIDE_W_PX = 1600.0
SLIDE_H_PX = 900.0
SLIDE_W_IN = Inches(SLIDE_W_PX / PX_PER_INCH)
SLIDE_H_IN = Inches(SLIDE_H_PX / PX_PER_INCH)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


def start_static_server(directory):
    handler = functools.partial(QuietHandler, directory=directory)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def parse_rgba(color_str):
    if not color_str or color_str == "transparent":
        return None
    m = re.match(r"rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.]+))?\s*\)", color_str.strip())
    if not m:
        return None
    r, g, b = int(float(m.group(1))), int(float(m.group(2))), int(float(m.group(3)))
    a = float(m.group(4)) if m.group(4) is not None else 1.0
    if a <= 0.02:
        return None
    return (max(0, min(255, r)), max(0, min(255, g)), max(0, min(255, b)), max(0.0, min(1.0, a)))


def set_fill_alpha(fill, alpha):
    if alpha >= 0.99:
        return
    try:
        srgb = fill._xPr.find(qn("a:solidFill")).find(qn("a:srgbClr"))
        if srgb is not None:
            for existing in srgb.findall(qn("a:alpha")):
                srgb.remove(existing)
            el = OxmlElement("a:alpha")
            el.set("val", str(int(round(alpha * 100000))))
            srgb.append(el)
    except Exception:
        pass


def map_font_family(css_font, text=""):
    f = (css_font or "").lower()
    has_cjk = any("\u4e00" <= ch <= "\u9fff" for ch in text)
    if "menlo" in f or "mono" in f or "courier" in f or "consolas" in f:
        return "PingFang SC" if has_cjk else "Menlo"
    if "song" in f or "georgia" in f or "times" in f or "serif" in f:
        if "sans-serif" not in f or f.find("serif") < f.find("sans-serif"):
            return "Songti SC" if has_cjk else "Georgia"
    if "anton" in f or "display" in f or "impact" in f:
        return "PingFang SC" if has_cjk else "Impact"
    return "PingFang SC" if has_cjk else "Helvetica Neue"


def map_align(css_align):
    a = (css_align or "").lower()
    if a == "center" or a == "middle":
        return PP_ALIGN.CENTER
    if a == "right" or a == "end":
        return PP_ALIGN.RIGHT
    if a == "justify":
        return PP_ALIGN.JUSTIFY
    return PP_ALIGN.LEFT


# JavaScript injected into Playwright to inspect the active 1600x900 slide DOM cleanly
DOM_EXTRACT_JS = r"""
() => {
  const secs = [...document.querySelectorAll('main section, .stage section, section')];
  let root = null;
  for (const s of secs) {
    const r = s.getBoundingClientRect();
    if (r.width >= 400 && r.height >= 200) { root = s; break; }
  }
  if (!root) root = document.querySelector('main') || document.body;

  const rootRect = root.getBoundingClientRect();
  const sx = (rootRect.width / 1600) > 0.05 ? (rootRect.width / 1600) : 1;
  const sy = (rootRect.height / 900) > 0.05 ? (rootRect.height / 900) : 1;

  const toSlide = (r) => ({
    x: (r.left - rootRect.left) / sx,
    y: (r.top - rootRect.top) / sy,
    w: r.width / sx,
    h: r.height / sy,
  });

  const inSlide = (b) => b.w > 0.5 && b.h > 0.5 && (b.x + b.w) > 0 && (b.y + b.h) > 0 && b.x < 1600 && b.y < 900;

  const isVisible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.02) return false;
    return true;
  };

  // Detect original HTML animation hint from CSS animationName / class semantics
  const detectAnim = (el, kindHint = '') => {
    // Keep headers & footers static so slide chrome never flashes
    if (el.closest('header, footer')) return 'none';
    let cur = el;
    for (let depth = 0; depth < 3 && cur && cur !== root; depth++) {
      const cs = getComputedStyle(cur);
      const an = (cs.animationName || '').toLowerCase();
      if (an && an !== 'none') {
        if (an.includes('grow')) return 'wipe_up';
        if (an.includes('wide') || an.includes('fill') || an.includes('draw') || an.includes('reveal') || an.includes('unfold')) return 'wipe_right';
        if (an.includes('pop') || an.includes('focus')) return 'zoom';
        if (an.includes('up') || an.includes('rise') || an.includes('enter') || an.includes('arrive') || an === 'in') return 'float_up';
      }
      const cls = (cur.className && typeof cur.className === 'string') ? cur.className.toLowerCase() : '';
      if (cls.includes('col') && !cls.includes('cols')) return 'wipe_up';
      if (cls.includes('gantt') || cls.includes('track')) return 'wipe_right';
      cur = cur.parentElement;
    }
    if (kindHint === 'svg') return 'wipe_right';
    if (kindHint === 'oval') return 'zoom';
    if (kindHint === 'table') return 'fade';
    if (kindHint === 'text' || kindHint === 'card') return 'float_up';
    return 'none';
  };

  const rootCs = getComputedStyle(root);
  const bgInfo = {
    color: rootCs.backgroundColor,
    hasBgImage: rootCs.backgroundImage && rootCs.backgroundImage !== 'none',
    rootBox: { x: rootRect.left, y: rootRect.top, width: rootRect.width, height: rootRect.height },
  };

  const shapes = [];
  const media = [];
  const tables = [];
  const texts = [];

  const skipSet = new Set();
  const markSkipSubtree = (el) => {
    skipSet.add(el);
    el.querySelectorAll('*').forEach((c) => skipSet.add(c));
  };

  // Pre-compute TRUE pre-order DOM index for every element so parent shapes ALWAYS paint BEFORE child images!
  const domIndexMap = new Map();
  const allNodesPreOrder = [...root.querySelectorAll('*')];
  allNodesPreOrder.forEach((el, idx) => domIndexMap.set(el, idx + 1));
  const getDomOrder = (el) => domIndexMap.get(el) || 0;

  // Detect non-zero CSS 2D rotation angle in degrees
  const getRotationDeg = (cs) => {
    const tr = cs.transform;
    if (!tr || tr === 'none') return 0;
    const m = tr.match(/matrix\(([^)]+)\)/);
    if (!m) return 0;
    const parts = m[1].split(',').map(Number);
    if (parts.length < 4) return 0;
    const deg = Math.atan2(parts[1], parts[0]) * 180 / Math.PI;
    return Math.abs(deg) > 0.5 ? deg : 0;
  };

  let mediaIdCounter = 0;
  const tagMedia = (el, kind, opts = {}) => {
    const r = el.getBoundingClientRect();
    const b = toSlide(r);
    if (!inSlide(b) || b.w < 3 || b.h < 3) return;
    const mid = 'sb-m-' + (++mediaIdCounter);
    el.setAttribute('data-sb-media', mid);
    const cs = getComputedStyle(el);
    const zVal = parseInt(cs.zIndex, 10);
    const isFullBg = (b.w > 1520 && b.h > 820) || (Number.isFinite(zVal) && zVal < 0);
    media.push({
      id: mid,
      kind,
      box: b,
      vpBox: { x: r.left, y: r.top, width: r.width, height: r.height },
      z: Number.isFinite(zVal) ? zVal : 0,
      domOrder: getDomOrder(el),
      isFullBg,
      hideChildren: Boolean(opts.hideChildren),
      hideSvgText: Boolean(opts.hideSvgText),
      hideCaptionText: Boolean(opts.hideCaptionText),
      anim: isFullBg ? 'none' : detectAnim(el, kind),
    });
    if (!opts.keepChildren) {
      markSkipSubtree(el);
    }
  };

  // Extract editable <text> nodes from an <svg> chart so chart labels/numbers are editable in PPT!
  const extractSvgTexts = (svgEl) => {
    const svgTexts = [...svgEl.querySelectorAll('text')];
    let extractedCount = 0;
    for (const tEl of svgTexts) {
      if (!isVisible(tEl)) continue;
      const rawTxt = (tEl.textContent || '').replace(/\s+/g, ' ').trim();
      if (!rawTxt) continue;
      const r = tEl.getBoundingClientRect();
      const b = toSlide(r);
      if (!inSlide(b) || b.w < 1 || b.h < 1) continue;
      const tcs = getComputedStyle(tEl);
      let fill = tcs.fill;
      if (!fill || fill === 'none' || fill === 'transparent') fill = tcs.color || 'rgb(20, 20, 24)';
      // Compute true visual font size in 1600x900 slide space (handles SVG viewBox scaling cleanly!)
      const ctm = tEl.getScreenCTM();
      const cssFs = parseFloat(tcs.fontSize) || 16;
      const visualFs = ctm ? (cssFs * Math.hypot(ctm.a, ctm.b) / sx) : cssFs;
      const clampedFs = Math.max(10, Math.min(180, visualFs || b.h * 0.82));
      const anchor = (tcs.textAnchor || tEl.getAttribute('text-anchor') || 'start').toLowerCase();
      const align = anchor === 'middle' ? 'center' : (anchor === 'end' ? 'right' : 'left');
      texts.push({
        box: { x: b.x, y: b.y, w: b.w, h: b.h },
        align,
        lineSpacing: 1.08,
        fromSvg: true,
        anim: 'fade',
        runs: [{
          text: rawTxt,
          color: fill,
          fontSize: clampedFs,
          fontWeight: parseInt(tcs.fontWeight, 10) || 500,
          italic: tcs.fontStyle === 'italic',
          fontFamily: tcs.fontFamily,
          opacity: parseFloat(tcs.opacity) || 1,
        }],
      });
      extractedCount++;
    }
    return extractedCount;
  };

  // Pass 1: Identify <table> elements
  root.querySelectorAll('table').forEach((tbl) => {
    if (skipSet.has(tbl) || !isVisible(tbl)) return;
    const tr = tbl.getBoundingClientRect();
    const tb = toSlide(tr);
    if (!inSlide(tb)) return;
    const rows = [];
    const colWidths = [];
    const trEls = [...tbl.querySelectorAll('tr')];
    trEls.forEach((trEl, rIdx) => {
      const cells = [];
      const rowRect = trEl.getBoundingClientRect();
      [...trEl.children].forEach((cell) => {
        if (cell.tagName !== 'TD' && cell.tagName !== 'TH') return;
        const ccs = getComputedStyle(cell);
        const cr = cell.getBoundingClientRect();
        if (rIdx === 0) colWidths.push(cr.width / sx);
        cells.push({
          text: (cell.innerText || '').trim(),
          isHeader: cell.tagName === 'TH',
          colSpan: cell.colSpan || 1,
          rowSpan: cell.rowSpan || 1,
          bg: ccs.backgroundColor,
          color: ccs.color,
          fontSize: parseFloat(ccs.fontSize) || 20,
          fontWeight: parseInt(ccs.fontWeight, 10) || 400,
          fontFamily: ccs.fontFamily,
          align: ccs.textAlign,
          borderBottomColor: ccs.borderBottomColor,
          borderBottomWidth: parseFloat(ccs.borderBottomWidth) || 0,
        });
      });
      if (cells.length) rows.push({ height: rowRect.height / sy, cells });
    });
    if (rows.length) {
      tables.push({ box: tb, colWidths, rows, anim: detectAnim(tbl, 'table') });
      markSkipSubtree(tbl);
    }
  });

  // Pass 2: Capture media (<figure>, <img>, <svg> with split text, <canvas>, CSS background-image/mask art)
  const hasCssBgImg = (cs) => cs.backgroundImage && cs.backgroundImage !== 'none';
  const hasCssMask = (cs) => {
    const m1 = cs.maskImage || cs.webkitMaskImage || '';
    return m1 && m1 !== 'none';
  };

  root.querySelectorAll('*').forEach((el) => {
    if (skipSet.has(el) || !isVisible(el)) return;
    const tag = el.tagName.toLowerCase();
    if (tag === 'style' || tag === 'script' || tag === 'dialog') {
      markSkipSubtree(el);
      return;
    }
    const cs = getComputedStyle(el);
    const hasText = (el.innerText || '').trim().length > 0;

    if (tag === 'figure') {
      const hasVisual = el.querySelector('img, svg') || hasCssBgImg(cs);
      const isRotated = getRotationDeg(cs) !== 0;
      if (hasVisual && !hasText) {
        tagMedia(el, 'figure');
      } else if (hasVisual && isRotated) {
        // Rotated Polaroid/print frame with caption (e.g. PROOF): capture the tilted Polaroid frame + photo + tape
        // as ONE crisp transparent PNG (hiding only the caption text) so rotation, shadow & tape stay intact,
        // while keeping <figcaption> editable as a native PowerPoint TextBox!
        tagMedia(el, 'figure-rotated', { keepChildren: true, hideCaptionText: true });
        el.querySelectorAll('img, svg, i').forEach((c) => skipSet.add(c));
      }
      return;
    }
    if (tag === 'svg') {
      const nSvgText = extractSvgTexts(el);
      tagMedia(el, 'svg', { hideSvgText: nSvgText > 0 });
      return;
    }
    if (tag === 'canvas') {
      tagMedia(el, 'canvas');
      return;
    }
    if (tag === 'img') {
      tagMedia(el, 'img');
      return;
    }

    if (!hasText && hasCssMask(cs)) {
      const hasVisualChild = el.querySelector('img, svg') || hasCssBgImg(cs) || [...el.querySelectorAll('*')].some((c) => hasCssBgImg(getComputedStyle(c)));
      if (hasVisualChild) {
        tagMedia(el, 'bg-art');
        return;
      }
    }

    if (hasCssBgImg(cs)) {
      const bgClip = (cs.backgroundClip || cs.webkitBackgroundClip || '');
      if (bgClip.includes('text')) return;
      const r = el.getBoundingClientRect();
      const b = toSlide(r);
      if (!inSlide(b) || b.w < 3 || b.h < 3) return;
      if (!hasText) {
        tagMedia(el, 'bg-media');
      } else if (cs.backgroundImage.includes('url(') || (b.w >= 80 && b.h >= 40)) {
        tagMedia(el, 'bg-card', { keepChildren: true, hideChildren: true });
      }
    }
  });

  // Pass 3: Shapes & Leaf TextBlocks
  const allEls = [...root.querySelectorAll('*')];

  const isTextContainer = (el) => {
    for (const n of el.childNodes) {
      if (n.nodeType === 3 && n.textContent.trim().length > 0) return true;
    }
    return false;
  };

  const INLINE_TAGS = new Set(['SPAN', 'EM', 'STRONG', 'B', 'I', 'SMALL', 'SUP', 'SUB', 'A', 'BR', 'CODE', 'MARK']);
  const isPureInlineBlock = (el) => {
    if (skipSet.has(el)) return false;
    const txt = (el.innerText || '').trim();
    if (!txt) return false;
    const pcs = getComputedStyle(el);
    if ((pcs.display.includes('flex') || pcs.display.includes('grid')) && el.children.length > 0) {
      return false;
    }
    for (const ch of el.children) {
      if (skipSet.has(ch)) return false;
      const cs = getComputedStyle(ch);
      if (!INLINE_TAGS.has(ch.tagName) && cs.display !== 'inline') return false;
      const bg = cs.backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return false;
    }
    return true;
  };

  const textHandled = new Set();

  for (const el of allEls) {
    if (skipSet.has(el) || !isVisible(el)) continue;
    if (el.tagName === 'STYLE' || el.tagName === 'SCRIPT' || el.tagName === 'DIALOG') {
      markSkipSubtree(el);
      continue;
    }

    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const b = toSlide(r);
    if (!inSlide(b)) continue;

    const hasBg = cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent';
    const bwT = parseFloat(cs.borderTopWidth) || 0;
    const bwB = parseFloat(cs.borderBottomWidth) || 0;
    const bwL = parseFloat(cs.borderLeftWidth) || 0;
    const bwR = parseFloat(cs.borderRightWidth) || 0;
    const hasFullBorder = bwT >= 0.8 && bwB >= 0.8 && bwL >= 0.8 && bwR >= 0.8 && cs.borderTopColor !== 'rgba(0, 0, 0, 0)';
    const br = parseFloat(cs.borderTopLeftRadius) || 0;

    const isFullWrapper = b.w >= 1580 && b.h >= 880;
    const isAlreadyBgMedia = el.hasAttribute('data-sb-media');
    const zVal = parseInt(cs.zIndex, 10);

    if (!isFullWrapper && !isAlreadyBgMedia && (hasBg || hasFullBorder)) {
      const isOval = br >= Math.min(b.w, b.h) * 0.45 && Math.abs(b.w - b.h) < 4;
      const isBarV = b.h > b.w * 1.2 && b.w <= 180 && b.h >= 24 && !el.innerText.trim();
      const isBarH = b.w > b.h * 2.2 && b.h <= 46 && b.w >= 24 && !el.innerText.trim();
      let shAnim = detectAnim(el, isOval ? 'oval' : 'card');
      if (isBarV && shAnim !== 'none') shAnim = 'wipe_up';
      else if (isBarH && shAnim !== 'none') shAnim = 'wipe_right';
      // Thin rules/separators stay static
      if (b.h <= 5 || b.w <= 5) shAnim = 'none';

      shapes.push({
        kind: isOval ? 'oval' : (br >= 4 ? 'round_rect' : 'rect'),
        box: b,
        bg: hasBg ? cs.backgroundColor : null,
        borderColor: hasFullBorder ? cs.borderTopColor : null,
        borderWidth: hasFullBorder ? bwT : 0,
        radius: br,
        opacity: parseFloat(cs.opacity) || 1,
        z: Number.isFinite(zVal) ? zVal : 0,
        domOrder: getDomOrder(el),
        anim: shAnim,
      });
    } else if (!isFullWrapper) {
      if (bwB >= 0.8 && b.w >= 30 && cs.borderBottomColor !== 'rgba(0, 0, 0, 0)') {
        shapes.push({
          kind: 'rect',
          box: { x: b.x, y: b.y + b.h - bwB, w: b.w, h: Math.max(1.2, bwB) },
          bg: cs.borderBottomColor, borderColor: null, borderWidth: 0, radius: 0,
          opacity: parseFloat(cs.opacity) || 1, z: Number.isFinite(zVal) ? zVal : 0, domOrder: getDomOrder(el), anim: 'none',
        });
      }
      if (bwT >= 0.8 && b.w >= 30 && cs.borderTopColor !== 'rgba(0, 0, 0, 0)') {
        shapes.push({
          kind: 'rect',
          box: { x: b.x, y: b.y, w: b.w, h: Math.max(1.2, bwT) },
          bg: cs.borderTopColor, borderColor: null, borderWidth: 0, radius: 0,
          opacity: parseFloat(cs.opacity) || 1, z: Number.isFinite(zVal) ? zVal : 0, domOrder: getDomOrder(el), anim: 'none',
        });
      }
      if (bwL >= 1.5 && b.h >= 16 && cs.borderLeftColor !== 'rgba(0, 0, 0, 0)') {
        shapes.push({
          kind: 'rect',
          box: { x: b.x, y: b.y, w: Math.max(1.5, bwL), h: b.h },
          bg: cs.borderLeftColor, borderColor: null, borderWidth: 0, radius: 0,
          opacity: parseFloat(cs.opacity) || 1, z: Number.isFinite(zVal) ? zVal : 0, domOrder: getDomOrder(el), anim: 'none',
        });
      }
    }

    for (const pseudo of ['::before', '::after']) {
      const pStyle = getComputedStyle(el, pseudo);
      if (pStyle && pStyle.content && pStyle.content !== 'none' && pStyle.backgroundColor && pStyle.backgroundColor !== 'rgba(0, 0, 0, 0)') {
        const bw = parseFloat(pStyle.width) || 0;
        const bh = parseFloat(pStyle.height) || 0;
        if (bw >= 4 && bh >= 2 && bw <= 400 && bh <= 80 && (pStyle.display === 'block' || pStyle.position === 'absolute')) {
          const py = pseudo === '::after' && pStyle.position === 'absolute' ? (b.y + b.h - bh) : b.y;
          shapes.push({
            kind: parseFloat(pStyle.borderRadius) >= Math.min(bw, bh) * 0.45 ? 'oval' : 'rect',
            box: { x: b.x, y: py, w: bw, h: bh },
            bg: pStyle.backgroundColor, borderColor: null, borderWidth: 0, radius: parseFloat(pStyle.borderRadius) || 0,
            opacity: parseFloat(pStyle.opacity) || 1, z: Number.isFinite(zVal) ? zVal : 0, domOrder: getDomOrder(el), anim: 'none',
          });
        }
      }
    }

    if (textHandled.has(el)) continue;

    if (isPureInlineBlock(el) && el.tagName !== 'HEADER' && el.tagName !== 'FOOTER') {
      const runs = [];
      const walkInline = (node, parentEl) => {
        if (node.nodeType === 3) {
          const raw = node.textContent.replace(/\s+/g, ' ');
          if (!raw.trim() && runs.length === 0) return;
          const ncs = getComputedStyle(parentEl);
          let color = ncs.color;
          if (color === 'rgba(0, 0, 0, 0)' || color === 'transparent') color = 'rgb(18, 74, 228)';
          runs.push({
            text: raw,
            color,
            fontSize: parseFloat(ncs.fontSize) || 20,
            fontWeight: parseInt(ncs.fontWeight, 10) || 400,
            italic: ncs.fontStyle === 'italic',
            fontFamily: ncs.fontFamily,
            opacity: parseFloat(ncs.opacity) || 1,
          });
        } else if (node.nodeType === 1) {
          if (!isVisible(node)) return;
          if (node.tagName === 'BR') { runs.push({ br: true }); return; }
          for (const ch of node.childNodes) walkInline(ch, node);
        }
      };
      walkInline(el, el);
      while (runs.length && !runs[0].br && !runs[0].text.trim()) runs.shift();
      while (runs.length && !runs[runs.length - 1].br && !runs[runs.length - 1].text.trim()) runs.pop();
      if (runs.length) {
        if (runs[0].text) runs[0].text = runs[0].text.replace(/^\s+/, '');
        if (runs[runs.length - 1].text) runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/\s+$/, '');
        const padL = parseFloat(cs.paddingLeft) || 0;
        const padR = parseFloat(cs.paddingRight) || 0;
        const padT = parseFloat(cs.paddingTop) || 0;
        const padB = parseFloat(cs.paddingBottom) || 0;
        const tBox = {
          x: b.x + padL,
          y: b.y + padT,
          w: Math.max(20, b.w - padL - padR),
          h: Math.max(14, b.h - padT - padB),
        };
        const lh = parseFloat(cs.lineHeight);
        const fs = parseFloat(cs.fontSize) || 20;
        texts.push({
          box: tBox,
          align: cs.textAlign,
          lineSpacing: Number.isFinite(lh) && fs > 0 ? lh / fs : 1.25,
          fromSvg: false,
          anim: detectAnim(el, 'text'),
          runs,
        });
        textHandled.add(el);
        el.querySelectorAll('*').forEach((c) => textHandled.add(c));
      }
    } else if (isTextContainer(el)) {
      for (const n of el.childNodes) {
        if (n.nodeType !== 3) continue;
        const txt = n.textContent.replace(/\s+/g, ' ').trim();
        if (!txt) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        const rr = range.getBoundingClientRect();
        const tb = toSlide(rr);
        if (!inSlide(tb)) continue;
        let color = cs.color;
        if (color === 'rgba(0, 0, 0, 0)' || color === 'transparent') color = 'rgb(18, 74, 228)';
        texts.push({
          box: tb,
          align: cs.textAlign,
          lineSpacing: 1.2,
          fromSvg: false,
          anim: detectAnim(el, 'text'),
          runs: [{
            text: txt,
            color,
            fontSize: parseFloat(cs.fontSize) || 20,
            fontWeight: parseInt(cs.fontWeight, 10) || 400,
            italic: cs.fontStyle === 'italic',
            fontFamily: cs.fontFamily,
            opacity: parseFloat(cs.opacity) || 1,
          }],
        });
      }
    }
  }

  return { bgInfo, shapes, media, tables, texts };
}
"""


def capture_media_element_png(page, mid, root_box, hide_children=False, hide_svg_text=False, hide_caption_text=False):
    """Isolate and screenshot a single media element with ALL overlapping sibling/text layers hidden,
    and optionally hide <text> nodes inside <svg> charts or <figcaption> inside rotated Polaroid frames."""
    try:
        page.evaluate("""([mid, hideChildren, hideSvgText, hideCaptionText]) => {
            const target = document.querySelector(`[data-sb-media="${mid}"]`);
            if (!target) return;
            const secs = [...document.querySelectorAll('main section, .stage section, section')];
            let root = null;
            for (const s of secs) {
                const r = s.getBoundingClientRect();
                if (r.width >= 400 && r.height >= 200) { root = s; break; }
            }
            if (!root) root = document.body;

            const ancestors = new Set();
            let cur = target;
            while (cur && cur !== root) {
                ancestors.add(cur);
                cur = cur.parentElement;
            }

            window.__sbIsoSaved = [];
            const hideEl = (el) => {
                window.__sbIsoSaved.push([el, el.style.visibility, el.style.color]);
                el.style.visibility = 'hidden';
            };

            const walk = (node) => {
                for (const ch of node.children) {
                    if (ch === target) {
                        if (hideChildren) {
                            window.__sbIsoSaved.push([target, target.style.visibility, target.style.color]);
                            target.style.color = 'transparent';
                            for (const sub of target.children) hideEl(sub);
                        }
                        if (hideSvgText) {
                            target.querySelectorAll('text').forEach((t) => hideEl(t));
                        }
                        if (hideCaptionText) {
                            target.querySelectorAll('figcaption, p, span, a, button').forEach((t) => {
                                if ((t.innerText || '').trim()) hideEl(t);
                            });
                        }
                        continue;
                    }
                    if (ancestors.has(ch)) {
                        walk(ch);
                    } else {
                        hideEl(ch);
                    }
                }
            };
            walk(root);
        }""", [mid, bool(hide_children), bool(hide_svg_text), bool(hide_caption_text)])

        loc = page.locator(f'[data-sb-media="{mid}"]').first
        raw = loc.screenshot(omit_background=True, timeout=4000)
    except Exception:
        raw = None
    finally:
        try:
            page.evaluate("""() => {
                if (!window.__sbIsoSaved) return;
                for (const [el, vis, col] of window.__sbIsoSaved) {
                    el.style.visibility = vis;
                    el.style.color = col;
                }
                window.__sbIsoSaved = null;
            }""")
        except Exception:
            pass

    if not raw:
        return None

    try:
        im = Image.open(io.BytesIO(raw))
        max_side = 1600
        if max(im.size) > max_side:
            scale = max_side / float(max(im.size))
            im = im.resize((max(1, int(im.size[0] * scale)), max(1, int(im.size[1] * scale))), Image.Resampling.LANCZOS)
        has_alpha = False
        if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
            rgba = im.convert("RGBA")
            alpha_min, _ = rgba.getchannel("A").getextrema()
            has_alpha = alpha_min < 252
            im = rgba
        buf = io.BytesIO()
        if has_alpha:
            im.save(buf, format="PNG", optimize=True)
        else:
            im.convert("RGB").save(buf, format="JPEG", quality=90, subsampling=0)
        return buf.getvalue()
    except Exception:
        return None


def capture_clean_backdrop_png(page, root_box):
    page.evaluate("""() => {
        const secs = [...document.querySelectorAll('main section, .stage section, section')];
        let root = null;
        for (const s of secs) {
            const r = s.getBoundingClientRect();
            if (r.width >= 400 && r.height >= 200) { root = s; break; }
        }
        if (!root) return;
        [...root.children].forEach(c => {
            c.dataset.sbOldVis = c.style.visibility;
            c.style.visibility = 'hidden';
        });
    }""")
    try:
        clip = {
            "x": max(0, root_box["x"]),
            "y": max(0, root_box["y"]),
            "width": min(root_box["width"], 1600),
            "height": min(root_box["height"], 900),
        }
        raw = page.screenshot(clip=clip)
        im = Image.open(io.BytesIO(raw)).convert("RGB")
        if im.size != (1600, 900):
            im = im.resize((1600, 900), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=92, subsampling=0)
        return buf.getvalue()
    finally:
        page.evaluate("""() => {
            const secs = [...document.querySelectorAll('main section, .stage section, section')];
            let root = null;
            for (const s of secs) {
                const r = s.getBoundingClientRect();
                if (r.width >= 400 && r.height >= 200) { root = s; break; }
            }
            if (!root) return;
            [...root.children].forEach(c => {
                c.style.visibility = c.dataset.sbOldVis || '';
                delete c.dataset.sbOldVis;
            });
        }""")


def build_ooxml_animations(slide, anim_entries):
    """
    Inject standards-compliant ECMA-376 <p:transition> (smooth fade) and <p:timing>
    (auto-playing staggered entrance & wipe-grow animations on slide entry) into the slide XML.
    Works natively in PowerPoint, WPS Office, and Apple Keynote.
    """
    sld = slide._element

    # Remove any existing transition / timing nodes first
    for tag in ("p:transition", "p:timing"):
        old = sld.find(qn(tag))
        if old is not None:
            sld.remove(old)

    # 1. Insert smooth Fade slide transition in valid ECMA-376 position (before <p:extLst>)
    trans_xml = parse_xml(
        '<p:transition xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" spd="med" advClick="1">'
        '  <p:fade/>'
        '</p:transition>'
    )
    ext_lst = sld.find(qn("p:extLst"))
    if ext_lst is not None:
        ext_lst.addprevious(trans_xml)
    else:
        sld.append(trans_xml)

    if not anim_entries:
        return 0

    # Sort animated items cleanly by reading order (top band first, then left-to-right), capped at 28 items per slide
    anim_entries = sorted(anim_entries, key=lambda e: (int(e["y"] // 75), e["x"]))[:28]

    # Compute smooth stagger delays (total entrance settles within ~1.05s)
    n = len(anim_entries)
    step_ms = min(85, max(32, int(920 / max(1, n))))

    next_id = 5
    par_nodes = []
    bld_nodes = []

    for idx, entry in enumerate(anim_entries):
        spid = entry["spid"]
        kind = entry["kind"]  # float_up | wipe_up | wipe_right | zoom | fade
        delay_ms = 60 + idx * step_ms
        node_type = "afterEffect" if idx == 0 else "withEffect"

        par_id = next_id
        set_id = next_id + 1
        eff_id = next_id + 2
        extra_id = next_id + 3
        next_id += 4

        if kind == "wipe_up":
            preset_id, preset_sub, dur = 22, 4, 480
            effect_xml = (
                f'<p:animEffect transition="in" filter="wipe(down)">'
                f'  <p:cBhvr><p:cTn id="{eff_id}" dur="{dur}"/>'
                f'    <p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl>'
                f'  </p:cBhvr>'
                f'</p:animEffect>'
            )
            extra_xml = ""
        elif kind == "wipe_right":
            preset_id, preset_sub, dur = 22, 8, 520
            effect_xml = (
                f'<p:animEffect transition="in" filter="wipe(left)">'
                f'  <p:cBhvr><p:cTn id="{eff_id}" dur="{dur}"/>'
                f'    <p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl>'
                f'  </p:cBhvr>'
                f'</p:animEffect>'
            )
            extra_xml = ""
        elif kind == "zoom":
            preset_id, preset_sub, dur = 53, 16, 380
            effect_xml = (
                f'<p:animEffect transition="in" filter="fade">'
                f'  <p:cBhvr><p:cTn id="{eff_id}" dur="{dur}"/>'
                f'    <p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl>'
                f'  </p:cBhvr>'
                f'</p:animEffect>'
            )
            extra_xml = (
                f'<p:animScale>'
                f'  <p:cBhvr><p:cTn id="{extra_id}" dur="{dur}" decel="60000"/>'
                f'    <p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl>'
                f'  </p:cBhvr>'
                f'  <p:from x="88000" y="88000"/>'
                f'  <p:to x="100000" y="100000"/>'
                f'</p:animScale>'
            )
        elif kind == "float_up":
            preset_id, preset_sub, dur = 10, 0, 420
            effect_xml = (
                f'<p:animEffect transition="in" filter="fade">'
                f'  <p:cBhvr><p:cTn id="{eff_id}" dur="{dur}"/>'
                f'    <p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl>'
                f'  </p:cBhvr>'
                f'</p:animEffect>'
            )
            extra_xml = (
                f'<p:anim calcmode="lin" valueType="num">'
                f'  <p:cBhvr additive="base"><p:cTn id="{extra_id}" dur="{dur}" decel="80000"/>'
                f'    <p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl>'
                f'    <p:attrNameLst><p:attrName>ppt_y</p:attrName></p:attrNameLst>'
                f'  </p:cBhvr>'
                f'  <p:tavLst>'
                f'    <p:tav tm="0"><p:val><p:strVal val="#ppt_y+0.028"/></p:val></p:tav>'
                f'    <p:tav tm="100000"><p:val><p:strVal val="#ppt_y"/></p:val></p:tav>'
                f'  </p:tavLst>'
                f'</p:anim>'
            )
        else:
            preset_id, preset_sub, dur = 10, 0, 380
            effect_xml = (
                f'<p:animEffect transition="in" filter="fade">'
                f'  <p:cBhvr><p:cTn id="{eff_id}" dur="{dur}"/>'
                f'    <p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl>'
                f'  </p:cBhvr>'
                f'</p:animEffect>'
            )
            extra_xml = ""

        par_nodes.append(
            f'<p:par>'
            f'  <p:cTn id="{par_id}" presetID="{preset_id}" presetClass="entr" presetSubtype="{preset_sub}" fill="hold" grpId="0" nodeType="{node_type}">'
            f'    <p:stCondLst><p:cond delay="{delay_ms}"/></p:stCondLst>'
            f'    <p:childTnLst>'
            f'      <p:set>'
            f'        <p:cBhvr>'
            f'          <p:cTn id="{set_id}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>'
            f'          <p:tgtEl><p:spTgt spid="{spid}"/></p:tgtEl>'
            f'          <p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst>'
            f'        </p:cBhvr>'
            f'        <p:to><p:strVal val="visible"/></p:to>'
            f'      </p:set>'
            f'      {effect_xml}'
            f'      {extra_xml}'
            f'    </p:childTnLst>'
            f'  </p:cTn>'
            f'</p:par>'
        )
        bld_nodes.append(f'<p:bldP spid="{spid}" grpId="0"/>')

    timing_xml = parse_xml(
        '<p:timing xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">'
        '  <p:tnLst>'
        '    <p:par>'
        '      <p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot">'
        '        <p:childTnLst>'
        '          <p:seq concurrent="1" nextAc="seek">'
        '            <p:cTn id="2" dur="indefinite" nodeType="mainSeq">'
        '              <p:childTnLst>'
        '                <p:par>'
        '                  <p:cTn id="3" fill="hold">'
        '                    <p:stCondLst><p:cond delay="0"/></p:stCondLst>'
        '                    <p:childTnLst>'
        '                      <p:par>'
        '                        <p:cTn id="4" fill="hold">'
        '                          <p:stCondLst><p:cond delay="0"/></p:stCondLst>'
        f'                         <p:childTnLst>{"".join(par_nodes)}</p:childTnLst>'
        '                        </p:cTn>'
        '                      </p:par>'
        '                    </p:childTnLst>'
        '                  </p:cTn>'
        '                </p:par>'
        '              </p:childTnLst>'
        '            </p:cTn>'
        '            <p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>'
        '            <p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>'
        '          </p:seq>'
        '        </p:childTnLst>'
        '      </p:cTn>'
        '    </p:par>'
        '  </p:tnLst>'
        f'  <p:bldLst>{"".join(bld_nodes)}</p:bldLst>'
        '</p:timing>'
    )

    ext_lst = sld.find(qn("p:extLst"))
    if ext_lst is not None:
        ext_lst.addprevious(timing_xml)
    else:
        sld.append(timing_xml)

    return len(anim_entries)


def add_editable_slide(prs, blank_layout, slide_data, media_pngs, backdrop_jpg, title_note, first_slide_meta=None, enable_anim=True):
    slide = prs.slides.add_slide(blank_layout)
    anim_entries = []

    def track_anim(shape, anim_kind, x, y):
        if enable_anim and anim_kind and anim_kind != "none":
            anim_entries.append({"spid": shape.shape_id, "kind": anim_kind, "x": x, "y": y})

    # 1. Native Slide Background Color + Optional CSS Gradient Backdrop
    bg_rgba = parse_rgba(slide_data["bgInfo"].get("color"))
    if bg_rgba:
        fill = slide.background.fill
        fill.solid()
        fill.fore_color.rgb = RGBColor(bg_rgba[0], bg_rgba[1], bg_rgba[2])

    if backdrop_jpg:
        slide.shapes.add_picture(io.BytesIO(backdrop_jpg), 0, 0, width=SLIDE_W_IN, height=SLIDE_H_IN)

    # 2. Paint Shapes and Media in unified (isFullBg, zIndex, domOrder) order
    visual_items = []
    for m in slide_data["media"]:
        visual_items.append((0 if m.get("isFullBg") else 1, int(m.get("z", 0)), int(m.get("domOrder", 0)), "media", m))
    for sh in slide_data["shapes"]:
        visual_items.append((1, int(sh.get("z", 0)), int(sh.get("domOrder", 0)), "shape", sh))
    visual_items.sort(key=lambda it: (it[0], it[1], it[2]))

    for _, _, _, item_type, obj in visual_items:
        if item_type == "media":
            png = media_pngs.get(obj["id"])
            if not png:
                continue
            b = obj["box"]
            x = max(0.0, b["x"])
            y = max(0.0, b["y"])
            w = min(SLIDE_W_PX - x, b["w"])
            h = min(SLIDE_H_PX - y, b["h"])
            if w < 2.0 or h < 2.0:
                continue
            pic = slide.shapes.add_picture(
                io.BytesIO(png),
                Inches(x / PX_PER_INCH),
                Inches(y / PX_PER_INCH),
                width=Inches(w / PX_PER_INCH),
                height=Inches(h / PX_PER_INCH),
            )
            track_anim(pic, obj.get("anim", "none"), x, y)
        else:
            b = obj["box"]
            x = max(0.0, b["x"])
            y = max(0.0, b["y"])
            w = min(SLIDE_W_PX - x, b["w"])
            h = min(SLIDE_H_PX - y, b["h"])
            if w < 1.0 or h < 1.0:
                continue
            kind = obj["kind"]
            mso = MSO_SHAPE.OVAL if kind == "oval" else (MSO_SHAPE.ROUNDED_RECTANGLE if kind == "round_rect" else MSO_SHAPE.RECTANGLE)
            shape = slide.shapes.add_shape(
                mso,
                Inches(x / PX_PER_INCH),
                Inches(y / PX_PER_INCH),
                Inches(w / PX_PER_INCH),
                Inches(h / PX_PER_INCH),
            )
            shape.shadow.inherit = False

            if kind == "round_rect" and obj.get("radius", 0) > 0:
                min_dim = max(1.0, min(w, h))
                try:
                    shape.adjustments[0] = min(0.5, obj["radius"] / min_dim)
                except Exception:
                    pass

            bg = parse_rgba(obj.get("bg"))
            if bg:
                shape.fill.solid()
                shape.fill.fore_color.rgb = RGBColor(bg[0], bg[1], bg[2])
                set_fill_alpha(shape.fill, bg[3] * float(obj.get("opacity", 1.0)))
            else:
                shape.fill.background()

            bc = parse_rgba(obj.get("borderColor"))
            if bc and obj.get("borderWidth", 0) > 0:
                shape.line.color.rgb = RGBColor(bc[0], bc[1], bc[2])
                shape.line.width = Pt(max(0.5, obj["borderWidth"] * PT_PER_PX))
            else:
                shape.line.fill.background()

            track_anim(shape, obj.get("anim", "none"), x, y)

    # 3. Native Editable PowerPoint Tables
    for tbl in slide_data["tables"]:
        rows_data = tbl["rows"]
        n_rows = len(rows_data)
        n_cols = max((len(r["cells"]) for r in rows_data), default=0)
        if n_rows == 0 or n_cols == 0:
            continue
        b = tbl["box"]
        x = max(0.0, b["x"])
        y = max(0.0, b["y"])
        w = min(SLIDE_W_PX - x, b["w"])
        h = min(SLIDE_H_PX - y, b["h"])
        tshape = slide.shapes.add_table(
            n_rows, n_cols,
            Inches(x / PX_PER_INCH),
            Inches(y / PX_PER_INCH),
            Inches(w / PX_PER_INCH),
            Inches(h / PX_PER_INCH),
        )
        table = tshape.table
        cws = tbl.get("colWidths") or []
        if len(cws) == n_cols and sum(cws) > 0:
            scale = w / sum(cws)
            for ci, cw in enumerate(cws):
                table.columns[ci].width = Inches(max(20.0, cw * scale) / PX_PER_INCH)

        for ri, rdata in enumerate(rows_data):
            if rdata.get("height", 0) > 10:
                table.rows[ri].height = Inches(rdata["height"] / PX_PER_INCH)
            for ci, cdata in enumerate(rdata["cells"]):
                if ci >= n_cols:
                    continue
                cell = table.cell(ri, ci)
                cell.vertical_anchor = MSO_ANCHOR.MIDDLE
                cell.margin_left = Inches(0.08)
                cell.margin_right = Inches(0.08)
                cell.margin_top = Inches(0.04)
                cell.margin_bottom = Inches(0.04)

                cbg = parse_rgba(cdata.get("bg"))
                if cbg:
                    cell.fill.solid()
                    cell.fill.fore_color.rgb = RGBColor(cbg[0], cbg[1], cbg[2])
                else:
                    cell.fill.background()

                tf = cell.text_frame
                tf.word_wrap = True
                p = tf.paragraphs[0]
                p.alignment = map_align(cdata.get("align"))
                run = p.add_run()
                run.text = cdata.get("text", "")
                run.font.name = map_font_family(cdata.get("fontFamily"), run.text)
                run.font.size = Pt(max(7.5, cdata.get("fontSize", 18) * PT_PER_PX))
                run.font.bold = cdata.get("fontWeight", 400) >= 600 or cdata.get("isHeader", False)
                ccol = parse_rgba(cdata.get("color"))
                if ccol:
                    run.font.color.rgb = RGBColor(ccol[0], ccol[1], ccol[2])

        track_anim(tshape, tbl.get("anim", "fade"), x, y)

    # 4. Native Editable TextBoxes (including split SVG chart labels!)
    svg_text_count = 0
    for t in slide_data["texts"]:
        runs = t.get("runs") or []
        if not runs:
            continue
        b = t["box"]
        is_svg = bool(t.get("fromSvg"))
        if is_svg:
            svg_text_count += 1
        max_fs = max((r.get("fontSize", 20) for r in runs if not r.get("br")), default=20)
        pad_x = max(6.0, min(26.0, max_fs * 0.35)) if is_svg else max(8.0, min(60.0, max_fs * 0.45))
        align = map_align(t.get("align"))
        x = b["x"]
        w = b["w"] + pad_x
        if align == PP_ALIGN.CENTER:
            x = max(0.0, b["x"] - pad_x * 0.5)
        elif align == PP_ALIGN.RIGHT:
            x = max(0.0, b["x"] - pad_x)
        x = max(0.0, x)
        y = max(0.0, b["y"] - max_fs * 0.06)
        w = min(SLIDE_W_PX - x, max(20.0, w))
        h = min(SLIDE_H_PX - y, max(14.0, b["h"] + max_fs * 0.25))

        tb = slide.shapes.add_textbox(
            Inches(x / PX_PER_INCH),
            Inches(y / PX_PER_INCH),
            Inches(w / PX_PER_INCH),
            Inches(h / PX_PER_INCH),
        )
        tf = tb.text_frame
        tf.word_wrap = not is_svg
        tf.margin_left = 0
        tf.margin_right = 0
        tf.margin_top = 0
        tf.margin_bottom = 0

        p = tf.paragraphs[0]
        p.alignment = align
        ls = t.get("lineSpacing", 1.2)
        if 0.9 <= ls <= 2.2:
            p.line_spacing = ls

        for rinfo in runs:
            if rinfo.get("br"):
                p = tf.add_paragraph()
                p.alignment = align
                if 0.9 <= ls <= 2.2:
                    p.line_spacing = ls
                continue
            txt = rinfo.get("text", "")
            if not txt:
                continue
            run = p.add_run()
            run.text = txt
            run.font.name = map_font_family(rinfo.get("fontFamily"), txt)
            run.font.size = Pt(max(6.5, rinfo.get("fontSize", 20) * PT_PER_PX))
            run.font.bold = rinfo.get("fontWeight", 400) >= 600
            run.font.italic = bool(rinfo.get("italic"))
            col = parse_rgba(rinfo.get("color"))
            if col:
                run.font.color.rgb = RGBColor(col[0], col[1], col[2])

        # Animate primary non-SVG text blocks (keep tiny SVG axis ticks static so animation pane stays crisp!)
        if not is_svg:
            track_anim(tb, t.get("anim", "float_up"), x, y)

    # 5. Native OOXML Slide Transition & Animations
    anim_count = build_ooxml_animations(slide, anim_entries) if enable_anim else 0

    # 6. Speaker Notes
    notes_slide = slide.notes_slide
    tf = notes_slide.notes_text_frame
    note_lines = [title_note]
    if first_slide_meta:
        note_lines.append("")
        note_lines.append(f"风格：{first_slide_meta.get('name', '')} · {first_slide_meta.get('en', '')}")
        note_lines.append(f"分类：{first_slide_meta.get('category', '')} | 配色：{' / '.join(first_slide_meta.get('swatch', []))}")
        note_lines.append(f"简介：{first_slide_meta.get('summary', '')}")
    tf.text = "\n".join(note_lines)

    return svg_text_count, anim_count


def build_editable_pptx(meta, tid, out_path, enable_anim=True, lang="zh", live_server_url=None):
    from playwright.sync_api import sync_playwright

    pages = meta["pages"]
    deck_path = meta["deckPath"]
    deck_hash = meta.get("deckHash", "")
    folio_key = meta.get("folioKey", "")
    is_echo_one = (tid == "echo-one")
    titles = meta.get("slideTitles", [])

    prs = Presentation()
    prs.slide_width = SLIDE_W_IN
    prs.slide_height = SLIDE_H_IN
    prs.core_properties.title = f"{meta.get('name', tid)} ({meta.get('en', '')})"
    prs.core_properties.subject = meta.get("subtitle", "")
    prs.core_properties.author = "SlideBench HTML PPT Library (Editable + Animated Export)"
    prs.core_properties.comments = meta.get("summary", "")
    blank_layout = prs.slide_layouts[6]

    total_svg_texts = 0
    total_anims = 0

    httpd, port = (None, 0)
    if not live_server_url:
        httpd, port = start_static_server(TPL_DIR)
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(args=[
                "--use-gl=angle",
                "--use-angle=swiftshader",
                "--enable-webgl",
                "--enable-unsafe-swiftshader",
                "--ignore-gpu-blocklist",
            ])
            vp_h = 900 if (folio_key or is_echo_one or tid == "atlas") else 958
            context = browser.new_context(viewport={"width": 1600, "height": vp_h}, device_scale_factor=1)
            page = context.new_page()

            # Force all CSS entrance animations to finish immediately (0.001s) while preserving animationName!
            settle_css = """
                nav, .nav, #nav { opacity: 0 !important; pointer-events: none !important; }
                *, *::before, *::after {
                    animation-duration: 0.001s !important;
                    animation-delay: 0s !important;
                    transition-duration: 0s !important;
                }
            """

            def process_current_slide(slide_num):
                nonlocal total_svg_texts, total_anims
                data = page.evaluate(DOM_EXTRACT_JS)

                backdrop_jpg = None
                if data["bgInfo"].get("hasBgImage"):
                    backdrop_jpg = capture_clean_backdrop_png(page, data["bgInfo"]["rootBox"])

                media_pngs = {}
                for m in data["media"]:
                    png = capture_media_element_png(
                        page,
                        m["id"],
                        data["bgInfo"]["rootBox"],
                        hide_children=bool(m.get("hideChildren")),
                        hide_svg_text=bool(m.get("hideSvgText")),
                        hide_caption_text=bool(m.get("hideCaptionText")),
                    )
                    if png:
                        media_pngs[m["id"]] = png

                t_str = titles[slide_num - 1] if (slide_num - 1) < len(titles) else f"第 {slide_num:02d} 页"
                title_note = f"[{slide_num:02d}/{pages:02d}] {t_str}"
                st_cnt, an_cnt = add_editable_slide(
                    prs,
                    blank_layout,
                    data,
                    media_pngs,
                    backdrop_jpg,
                    title_note,
                    first_slide_meta=meta if slide_num == 1 else None,
                    enable_anim=enable_anim,
                )
                total_svg_texts += st_cnt
                total_anims += an_cnt

            if folio_key:
                base_url = f"{live_server_url}/play/{tid}?lang={lang}" if live_server_url else f"http://127.0.0.1:{port}/{deck_path}"
                for i in range(1, pages + 1):
                    page.goto(f"{base_url}#{folio_key}/{i}", wait_until="load", timeout=30000)
                    page.add_style_tag(content=settle_css)
                    page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
                    page.wait_for_timeout(280)
                    process_current_slide(i)
            else:
                if live_server_url:
                    url = f"{live_server_url}/play/{tid}?lang={lang}"
                else:
                    url = f"http://127.0.0.1:{port}/{deck_path}"
                if deck_hash:
                    url += f"#{deck_hash}"
                page.goto(url, wait_until="load", timeout=40000)
                page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
                if not is_echo_one:
                    page.add_style_tag(content=settle_css)
                page.wait_for_timeout(900 if is_echo_one else 300)
                reveal_js = """() => {
                    const root = document.querySelector('main section, section');
                    if (!root || root.querySelector('.memory')) return false;
                    const needsReveal = Boolean(
                        root.querySelector('[data-k][hidden], .phase[hidden], .label[hidden], .meaning[hidden], .lesson')
                    );
                    if (!needsReveal) return false;
                    let stepped = 0;
                    if (typeof window.advance === 'function') {
                        while (stepped < 20 && window.advance()) stepped++;
                    }
                    root.querySelectorAll('.meaning.mute, .keyword.mute').forEach(el => el.classList.remove('mute'));
                    return stepped > 0;
                }"""
                for i in range(1, pages + 1):
                    if i > 1:
                        page.keyboard.press("ArrowRight")
                        page.wait_for_timeout(900 if is_echo_one else 220)
                    if not is_echo_one:
                        try:
                            if page.evaluate(reveal_js):
                                page.wait_for_timeout(180)
                        except Exception:
                            pass
                    process_current_slide(i)

            context.close()
            browser.close()
    finally:
        if httpd:
            httpd.shutdown()

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    prs.save(out_path)
    return prs, total_svg_texts, total_anims


def export_project(project_id, out_path=None, server_origin="http://127.0.0.1:4320", enable_anim=True):
    """Export a user's My Projects deck (served at /play-project/<id>) into an editable + animated .pptx."""
    from playwright.sync_api import sync_playwright

    proj_meta_path = os.path.join(ROOT, ".slidebench", "projects", project_id, "project.json")
    if not os.path.isfile(proj_meta_path):
        raise FileNotFoundError(f"Project not found: {project_id}")
    proj = json.load(open(proj_meta_path, encoding="utf-8"))
    slides_meta = proj.get("slides", [])
    pages = len(slides_meta)
    if pages == 0:
        raise ValueError("Project has no slides")

    if not out_path:
        os.makedirs(CACHE_DIR, exist_ok=True)
        out_path = os.path.join(CACHE_DIR, f"project-{project_id}.pptx")

    prs = Presentation()
    prs.slide_width = SLIDE_W_IN
    prs.slide_height = SLIDE_H_IN
    prs.core_properties.title = proj.get("name", project_id)
    prs.core_properties.author = "SlideBench Studio (My Project Export)"
    blank_layout = prs.slide_layouts[6]

    t0 = time.time()
    total_anims = 0
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(viewport={"width": 1600, "height": 954}, device_scale_factor=1)
        page = context.new_page()
        page.goto(f"{server_origin}/play-project/{project_id}", wait_until="networkidle", timeout=30000)
        page.add_style_tag(content="nav { opacity: 0 !important; pointer-events: none !important; }")
        page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
        page.wait_for_timeout(250)

        for i in range(1, pages + 1):
            if i > 1:
                page.keyboard.press("ArrowRight")
                page.wait_for_timeout(160)
            data = page.evaluate(DOM_EXTRACT_JS)
            backdrop_jpg = capture_clean_backdrop_png(page, data["bgInfo"]["rootBox"]) if data["bgInfo"].get("hasBgImage") else None
            media_pngs = {}
            for m in data["media"]:
                png = capture_media_element_png(
                    page, m["id"], data["bgInfo"]["rootBox"],
                    hide_children=bool(m.get("hideChildren")),
                    hide_svg_text=bool(m.get("hideSvgText")),
                    hide_caption_text=bool(m.get("hideCaptionText")),
                )
                if png:
                    media_pngs[m["id"]] = png
            title = slides_meta[i - 1].get("title", f"Slide {i}")
            _, an_cnt = add_editable_slide(
                prs, blank_layout, data, media_pngs, backdrop_jpg,
                f"[{i:02d}/{pages:02d}] {title}", enable_anim=enable_anim,
            )
            total_anims += an_cnt

        context.close()
        browser.close()

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    prs.save(out_path)
    size_kb = round(os.path.getsize(out_path) / 1024)
    print(f"EXPORTED PROJECT  {project_id}  slides={pages}  anims={total_anims}  size={size_kb}KB  time={time.time()-t0:.1f}s -> {out_path}", flush=True)
    return out_path


def build_image_pptx(meta, tid, out_path):
    slides_dir = os.path.join(PREV_DIR, tid, "slides")
    files = sorted(f for f in os.listdir(slides_dir) if f.lower().endswith((".webp", ".png", ".jpg", ".jpeg")))
    prs = Presentation()
    prs.slide_width = SLIDE_W_IN
    prs.slide_height = SLIDE_H_IN
    prs.core_properties.title = f"{meta.get('name', tid)} ({meta.get('en', '')})"
    prs.core_properties.author = "SlideBench HTML PPT Library (Visual Mode)"
    blank_layout = prs.slide_layouts[6]
    titles = meta.get("slideTitles", [])

    for idx, f in enumerate(files):
        im = Image.open(os.path.join(slides_dir, f)).convert("RGB")
        if im.size != (1600, 900):
            im = im.resize((1600, 900), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=93, subsampling=0)
        slide = prs.slides.add_slide(blank_layout)
        slide.shapes.add_picture(io.BytesIO(buf.getvalue()), 0, 0, width=SLIDE_W_IN, height=SLIDE_H_IN)
        t_str = titles[idx] if idx < len(titles) else f"第 {idx + 1:02d} 页"
        slide.notes_slide.notes_text_frame.text = f"[{idx + 1:02d}/{len(files):02d}] {t_str}"

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    prs.save(out_path)
    return prs, 0, 0


def export_template(tid, out_path=None, mode="editable", enable_anim=True, lang="zh", server_origin=None):
    meta_path = os.path.join(TPL_DIR, tid, "meta.json")
    if not os.path.isfile(meta_path):
        raise FileNotFoundError(f"Template not found: {tid}")
    meta = json.load(open(meta_path, encoding="utf-8"))

    if not out_path:
        os.makedirs(CACHE_DIR, exist_ok=True)
        suffix = "-visual" if mode == "image" else f"-{lang}-editable"
        out_path = os.path.join(CACHE_DIR, f"{tid}{suffix}.pptx")

    t0 = time.time()
    if mode == "image":
        prs, svg_texts, anims = build_image_pptx(meta, tid, out_path)
    else:
        live_url = server_origin if (lang == "en" and server_origin) else None
        prs, svg_texts, anims = build_editable_pptx(meta, tid, out_path, enable_anim=enable_anim, lang=lang, live_server_url=live_url)

    size_kb = round(os.path.getsize(out_path) / 1024)
    total_shapes = sum(len(s.shapes) for s in prs.slides)
    total_texts = sum(1 for s in prs.slides for sh in s.shapes if sh.has_text_frame and sh.text_frame.text.strip())
    total_tables = sum(1 for s in prs.slides for sh in s.shapes if sh.has_table)
    print(
        f"EXPORTED  {tid:14s}  lang={lang}  mode={mode:8s}  slides={len(prs.slides):2d}  "
        f"shapes={total_shapes:3d}  texts={total_texts:3d} (svgLabels={svg_texts:3d})  "
        f"tables={total_tables:2d}  anims={anims:3d}  size={size_kb:4d}KB  time={time.time()-t0:.1f}s  -> {out_path}",
        flush=True,
    )
    return out_path


def main():
    parser = argparse.ArgumentParser(description="Export SlideBench HTML PPT template or project to editable & animated .pptx")
    parser.add_argument("template_id", nargs="?", help="Template ID to export")
    parser.add_argument("--project", help="User project ID to export from .slidebench/projects/")
    parser.add_argument("--all", action="store_true", help="Export all templates")
    parser.add_argument("--out", help="Output .pptx path")
    parser.add_argument("--lang", choices=["zh", "en"], default="zh", help="Language version (zh or en)")
    parser.add_argument("--server", default="http://127.0.0.1:4320", help="SlideBench server origin for EN/project export")
    parser.add_argument("--mode", choices=["editable", "image"], default="editable", help="Export mode")
    parser.add_argument("--no-anim", action="store_true", help="Disable native PowerPoint animations")
    args = parser.parse_args()

    if args.project:
        export_project(args.project, out_path=args.out, server_origin=args.server, enable_anim=not args.no_anim)
    elif args.all:
        tids = sorted(
            d for d in os.listdir(TPL_DIR)
            if not d.startswith("_") and os.path.isfile(os.path.join(TPL_DIR, d, "meta.json"))
        )
        for tid in tids:
            export_template(tid, mode=args.mode, enable_anim=not args.no_anim, lang=args.lang, server_origin=args.server)
    elif args.template_id:
        export_template(args.template_id, out_path=args.out, mode=args.mode, enable_anim=not args.no_anim, lang=args.lang, server_origin=args.server)
    else:
        parser.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()
