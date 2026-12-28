#!/usr/bin/env python3
"""
Unpack ANY standalone HTML PPT deck (static multi-<section> OR JS-rendered like ATLAS/BLOOM/HENG/VEYRA)
into an editable SlideBench project under .slidebench/projects/<projectId>/ with:
  - theme.css (preserving exact visual styles, fonts, and embedded/remote images)
  - slides/01-slide.html .. NN-slide.html (each slide's exact rendered DOM, ready for WYSIWYG click-to-edit)
  - project.json
"""
import argparse
import json
import os
import pathlib
import re
import sys
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path("/Users/believer/Downloads/html-ppt")
PROJECTS_DIR = ROOT / ".slidebench" / "projects"

REVEAL_JS = """() => {
  const root = document.querySelector('main section, section');
  if (!root || root.querySelector('.memory')) return false;
  const needsReveal = Boolean(root.querySelector('[data-k][hidden], .phase[hidden], .label[hidden], .meaning[hidden], .lesson'));
  if (!needsReveal) return false;
  let stepped = 0;
  if (typeof window.advance === 'function') {
    while (stepped < 20 && window.advance()) stepped++;
  }
  root.querySelectorAll('.meaning.mute, .keyword.mute').forEach(el => el.classList.remove('mute'));
  return stepped > 0;
}"""

CAPTURE_SLIDE_JS = """() => {
  // Prefer visible section inside <main> or stage
  const candidates = [...document.querySelectorAll('main > section, .stage > section, body > section, section')];
  let sec = candidates.find(s => {
    const r = s.getBoundingClientRect();
    return r.width >= 300 && r.height >= 150 && getComputedStyle(s).display !== 'none' && getComputedStyle(s).visibility !== 'hidden';
  }) || candidates[0];
  if (!sec) return null;
  const clone = sec.cloneNode(true);
  // Remove interactive step nav buttons from cloned static editable slide if desired? Keep clean layout, strip transform on root
  clone.style.transform = '';
  clone.style.transformOrigin = '';
  // Ensure 1600x900 explicit dimensions
  clone.classList.add('sb-imported-slide');
  const h = clone.querySelector('h1, h2');
  const title = (h ? h.innerText : clone.innerText).replace(/\\s+/g, ' ').trim().slice(0, 36);
  return { html: clone.outerHTML, title };
}"""

EXTRACT_CSS_JS = """() => {
  const styles = [...document.querySelectorAll('style')].map(s => s.textContent || '').join('\\n');
  const links = [...document.querySelectorAll('link[rel="stylesheet"]')].map(l => `@import url("${l.href}");`).join('\\n');
  const navText = (document.querySelector('nav') || {}).innerText || '';
  const m = navText.match(/\\d+\\s*\\/\\s*(\\d+)/);
  const detectedTotal = m ? parseInt(m[1], 10) : 0;
  const allSecs = document.querySelectorAll('section').length;
  const docTitle = (document.title || '').trim();
  // Detect body swatch colors
  const sec = document.querySelector('main section, section');
  const bg = sec ? getComputedStyle(sec).backgroundColor : '#ffffff';
  const fg = sec ? getComputedStyle(sec).color : '#141518';
  return { css: links + '\\n' + styles, detectedTotal, allSecs, docTitle, bg, fg };
}"""


def import_html(html_path: str, project_id: str, project_name: str = "", lang: str = "zh", template_id: str = "custom", max_slides: int = 30):
    is_url = html_path.startswith(("http://", "https://"))
    if not is_url:
        hp = pathlib.Path(html_path).resolve()
        if not hp.is_file():
            raise FileNotFoundError(f"HTML file not found: {hp}")
        url = hp.as_uri()
    else:
        url = html_path

    proj_dir = PROJECTS_DIR / os.path.basename(project_id)
    slides_dir = proj_dir / "slides"
    assets_dir = proj_dir / "assets"
    slides_dir.mkdir(parents=True, exist_ok=True)
    assets_dir.mkdir(parents=True, exist_ok=True)

    captured_slides = []
    seen_sigs = set()

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1600, "height": 958})
        page.goto(url, wait_until="load", timeout=45000)
        page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
        page.wait_for_timeout(350)

        meta_info = page.evaluate(EXTRACT_CSS_JS)
        total_hint = meta_info["detectedTotal"] or 0
        if total_hint <= 0:
            # Check if static multi-section deck (all sections already in DOM)
            total_hint = min(max_slides, max(1, meta_info["allSecs"]))
        total_hint = min(max_slides, max(1, total_hint))

        # Check whether pressing ArrowRight changes slides or if sections are stacked vertically
        static_multi = page.evaluate("""() => {
            const secs = [...document.querySelectorAll('body > section, main > section, .slides > section')];
            const vis = secs.filter(s => {
                const r = s.getBoundingClientRect();
                return r.width >= 300 && r.height >= 150 && getComputedStyle(s).display !== 'none';
            });
            return vis.length > 1 ? vis.length : 0;
        }""")

        if static_multi > 1:
            # Extract all visible stacked <section> elements directly
            items = page.evaluate("""() => {
                const secs = [...document.querySelectorAll('body > section, main > section, .slides > section')];
                return secs.filter(s => {
                    const r = s.getBoundingClientRect();
                    return r.width >= 300 && r.height >= 150 && getComputedStyle(s).display !== 'none';
                }).map(s => {
                    const c = s.cloneNode(true);
                    c.style.transform = '';
                    c.classList.add('sb-imported-slide');
                    const h = c.querySelector('h1, h2');
                    const title = (h ? h.innerText : c.innerText).replace(/\\s+/g, ' ').trim().slice(0, 36);
                    return { html: c.outerHTML, title };
                });
            }""")
            captured_slides = items[:max_slides]
        else:
            for i in range(total_hint):
                if i > 0:
                    page.keyboard.press("ArrowRight")
                    page.wait_for_timeout(160)
                try:
                    if page.evaluate(REVEAL_JS):
                        page.wait_for_timeout(100)
                except Exception:
                    pass
                item = page.evaluate(CAPTURE_SLIDE_JS)
                if not item:
                    continue
                sig = item["html"][:600] + str(len(item["html"]))
                if sig in seen_sigs and i > 0:
                    break
                seen_sigs.add(sig)
                captured_slides.append(item)

        browser.close()

    if not captured_slides:
        raise RuntimeError("Could not extract any slides from HTML")

    # Build clean theme.css preserving original rules + safe workbench overrides
    raw_css = meta_info["css"]
    # Strip @media print / nav fixed rules that might interfere inside editor iframe
    theme_css = raw_css + """

/* SlideBench Workbench Safe Editor Overrides */
html, body { margin: 0; padding: 0; background: transparent !important; overflow: hidden !important; }
section.sb-imported-slide, section.sb-slide {
  position: relative !important;
  width: 1600px !important;
  height: 900px !important;
  margin: 0 !important;
  box-shadow: none !important;
  transform: none !important;
}
nav, dialog, #print { display: none !important; }
"""
    (proj_dir / "theme.css").write_text(theme_css, encoding="utf-8")

    # Clear old slide files if re-importing
    for old in slides_dir.glob("*.html"):
        old.unlink()

    slides_meta = []
    for idx, item in enumerate(captured_slides, 1):
        sid = f"{idx:02d}-slide"
        (slides_dir / f"{sid}.html").write_text(item["html"], encoding="utf-8")
        slides_meta.append({
            "id": sid,
            "title": item["title"] or f"第 {idx:02d} 页",
        })

    # Extract 4 hex colors from CSS for swatch pills
    hexes = []
    for c in re.findall(r"#[0-9a-fA-F]{6}\b", raw_css):
        cl = c.lower()
        if cl not in hexes:
            hexes.append(cl)
        if len(hexes) >= 4:
            break
    while len(hexes) < 4:
        hexes.append("#144594")

    import datetime
    now = datetime.datetime.now(datetime.timezone.utc).isoformat()
    proj = {
        "id": os.path.basename(project_id),
        "name": project_name or meta_info["docTitle"] or os.path.basename(project_id),
        "templateId": template_id,
        "lang": lang,
        "imported": True,
        "swatch": hexes,
        "slides": slides_meta,
        "createdAt": now,
        "updatedAt": now,
    }
    (proj_dir / "project.json").write_text(json.dumps(proj, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"ok": True, "id": proj["id"], "name": proj["name"], "slideCount": len(slides_meta)}, ensure_ascii=False))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--html", required=True, help="Path or URL to HTML PPT deck")
    ap.add_argument("--id", required=True, help="Target project ID")
    ap.add_argument("--name", default="", help="Project display name")
    ap.add_argument("--lang", default="zh")
    ap.add_argument("--template", default="custom")
    args = ap.parse_args()
    import_html(args.html, args.id, project_name=args.name, lang=args.lang, template_id=args.template)


if __name__ == "__main__":
    main()
