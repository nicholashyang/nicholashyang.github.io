#!/usr/bin/env python3
"""Render a local static preview for file/browser checks.

This is not a replacement for GitHub Pages. It exists so the homepage can be
previewed locally without installing Ruby or Jekyll.
"""

from __future__ import annotations

import html
import pathlib
import re
import shutil

import yaml


ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT / "_preview"
DIAGRAMS_PATH = ROOT / "_includes" / "physics_diagram.html"


def esc(value: object) -> str:
    return html.escape(str(value or ""))


def link_attrs(url: object) -> str:
    value = str(url or "")
    if value.startswith("mailto:") or value.startswith("#"):
        return ""
    return ' target="_blank" rel="noreferrer"'


def load_diagrams() -> dict[str, str]:
    raw = DIAGRAMS_PATH.read_text()
    pattern = re.compile(r"\{%\s*when\s+'([^']+)'\s*%\}(.*?)(?=\{%\s*(?:when|endcase))", re.DOTALL)
    return {match.group(1): match.group(2).strip() for match in pattern.finditer(raw)}


def render_action_pills(links: list[dict] | None, primary_first: bool = True) -> str:
    parts = []
    for idx, link in enumerate(links or []):
        url = str(link.get("url") or "")
        is_external = not (url.startswith("mailto:") or url.startswith("#"))
        cls = "action-pill action-pill-primary" if (primary_first and idx == 0) else "action-pill"
        arrow = '<span class="arrow" aria-hidden="true">↗</span>' if is_external else ""
        parts.append(
            f'<a class="{cls}" href="{esc(url)}"{link_attrs(url)}>'
            f"<span>{esc(link.get('label'))}</span>{arrow}</a>"
        )
    return "".join(parts)


def render_link_chips(links: list[dict] | None) -> str:
    parts = []
    for link in links or []:
        url = str(link.get("url") or "")
        parts.append(
            f'<a class="link-chip" href="{esc(url)}"{link_attrs(url)}>'
            f'<span>{esc(link.get("label"))}</span><span class="arrow" aria-hidden="true">↗</span></a>'
        )
    return "".join(parts)


def highlight_author(summary: object) -> str:
    escaped = esc(summary)
    return escaped.replace("Yang, Hao", '<mark class="author-self">Yang, Hao</mark>')


def render_module(
    module: dict,
    number: int,
    data_sources: dict[str, list[dict]],
    diagrams: dict[str, str],
    profile: dict,
) -> str:
    module_id = esc(module["id"])
    kind = module.get("type")
    module_items = (
        data_sources.get(module["source"], module.get("items", []))
        if module.get("source")
        else module.get("items", [])
    )
    intro_html = f'<p class="module-intro">{esc(module.get("intro"))}</p>' if module.get("intro") else ""
    heading = (
        '<header class="module-header">'
        f'<div class="module-kicker"><span class="module-num">{number:02d}</span>'
        '<span class="module-rule" aria-hidden="true"></span></div>'
        f'<div class="module-title-row"><h2 id="{module_id}-title">{esc(module["title"])}</h2>{intro_html}</div>'
        "</header>"
    )

    if kind == "research":
        cards = []
        for item in module_items:
            svg = diagrams.get(str(item.get("diagram") or ""), "")
            code = f'<p class="mono-code">{esc(item.get("code"))}</p>' if item.get("code") else ""
            summary = f'<p>{esc(item.get("summary"))}</p>' if item.get("summary") else ""
            tags = ""
            if item.get("tags"):
                tags = (
                    '<ul class="tag-list" aria-label="Topics">'
                    + "".join(f"<li>{esc(t)}</li>" for t in item["tags"])
                    + "</ul>"
                )
            cards.append(
                '<article class="glass-card research-card">'
                f'<div class="research-visual" data-sim="{esc(item.get("diagram"))}" '
                f'data-sim-title="{esc(item.get("title"))}" data-sim-code="{esc(item.get("code"))}">'
                f'<div class="sim-fallback">{svg}</div>'
                '<canvas class="sim-canvas" aria-hidden="true"></canvas>'
                '<div class="sim-hud">'
                '<div class="sim-hud-top">'
                f'<span class="sim-readout" data-sim-readout>{esc(item.get("code"))}</span>'
                f'<button type="button" class="sim-expand-btn" aria-label="Expand {esc(item.get("title"))} simulation" title="Expand Lab View">'
                '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
                '<path d="M10 2.5h3.5V6M6 13.5H2.5V10M13.5 2.5L9.2 6.8M2.5 13.5l4.3-4.3" />'
                "</svg></button></div>"
                '<div class="sim-hud-bottom"><span class="sim-hint" data-sim-hint>INTERACTIVE</span></div>'
                "</div></div>"
                f'<div class="research-copy">{code}<h3>{esc(item.get("title"))}</h3>{summary}{tags}</div>'
                "</article>"
            )
        body = '<div class="research-bento">' + "".join(cards) + "</div>"

    elif kind == "publications":
        if module_items:
            cards = []
            for item in module_items:
                meta_parts = str(item.get("meta") or "").split(" · ")
                telemetry = []
                if item.get("date"):
                    telemetry.append(f'<span class="pill pill-year">{esc(item.get("date"))}</span>')
                if len(meta_parts) >= 1 and meta_parts[0]:
                    telemetry.append(f'<span class="pill pill-venue">{esc(meta_parts[0])}</span>')
                if len(meta_parts) >= 2 and meta_parts[1]:
                    cite_cls = "pill pill-muted" if "0 citations" in meta_parts[1] else "pill pill-amber"
                    telemetry.append(f'<span class="{cite_cls}">{esc(meta_parts[1])}</span>')
                authors = (
                    f'<p class="pub-authors">{highlight_author(item.get("summary"))}</p>'
                    if item.get("summary")
                    else ""
                )
                actions = (
                    f'<div class="item-actions">{render_link_chips(item.get("links"))}</div>'
                    if item.get("links")
                    else ""
                )
                cards.append(
                    '<article class="glass-card pub-card">'
                    f'<div class="pub-telemetry">{"".join(telemetry)}</div>'
                    f'<h3>{esc(item.get("title"))}</h3>{authors}{actions}</article>'
                )
            body = '<div class="pub-list">' + "".join(cards) + "</div>"
        else:
            body = f'<div class="glass-card empty-card"><p><em>{esc(module.get("empty", "More soon."))}</em></p></div>'

    elif kind == "talks":
        cards = []
        for item in module_items:
            date_html = f'<span class="mono-date">{esc(item.get("date"))}</span>' if item.get("date") else ""
            meta_html = f'<span class="pill pill-cyan">{esc(item.get("meta"))}</span>' if item.get("meta") else ""
            loc_html = f'<p class="talk-location">{esc(item.get("location"))}</p>' if item.get("location") else ""
            actions = (
                f'<div class="item-actions">{render_link_chips(item.get("links"))}</div>'
                if item.get("links")
                else ""
            )
            cards.append(
                '<article class="glass-card talk-card">'
                f'<div class="talk-meta">{date_html}{meta_html}</div>'
                f'<h3>{esc(item.get("title"))}</h3>{loc_html}{actions}</article>'
            )
        body = '<div class="talks-grid">' + "".join(cards) + "</div>"

    elif kind == "timeline":
        items = []
        for item in module_items:
            date_html = f'<span class="period">{esc(item.get("date"))}</span>' if item.get("date") else ""
            loc_html = f'<span class="timeline-loc">{esc(item.get("location"))}</span>' if item.get("location") else ""
            meta_html = f'<p class="timeline-meta">{esc(item.get("meta"))}</p>' if item.get("meta") else ""
            details = ""
            if item.get("details"):
                detail_items = []
                for detail in item["details"]:
                    text = str(detail)
                    if ": " in text:
                        prefix, rest = text.split(": ", 1)
                        detail_items.append(f'<li><span class="detail-key">{esc(prefix)}:</span> {esc(rest)}</li>')
                    else:
                        detail_items.append(f"<li>{esc(text)}</li>")
                details = '<ul class="detail-list">' + "".join(detail_items) + "</ul>"
            items.append(
                '<article class="timeline-item">'
                '<span class="timeline-node" aria-hidden="true"></span>'
                '<div class="timeline-card glass-card">'
                f'<div class="timeline-top">{date_html}{loc_html}</div>'
                f'<h3>{esc(item.get("title"))}</h3>{meta_html}{details}'
                "</div></article>"
            )
        body = '<div class="timeline" data-scroll-timeline><span class="timeline-beam" aria-hidden="true"></span>' + "".join(items) + "</div>"

    elif kind == "tabs":
        tabs_html = []
        panels_html = []
        for idx, group in enumerate(module.get("groups", [])):
            gid = esc(group["id"])
            is_first = idx == 0
            active_cls = " is-active" if is_first else ""
            selected = "true" if is_first else "false"
            tabindex = "0" if is_first else "-1"
            hidden_attr = "" if is_first else " hidden"
            g_items = group.get("items", [])
            tabs_html.append(
                f'<button type="button" role="tab" class="console-tab{active_cls}" '
                f'id="tab-{gid}" aria-selected="{selected}" aria-controls="panel-{gid}" tabindex="{tabindex}">'
                f'<span class="tab-label">{esc(group.get("label"))}</span>'
                f'<span class="tab-count">{len(g_items)}</span></button>'
            )

            layout = group.get("layout")
            if layout == "timeline-compact":
                rows = []
                for item in g_items:
                    d = f'<span class="mono-date">{esc(item.get("date"))}</span>' if item.get("date") else ""
                    loc = f'<span class="compact-loc">{esc(item.get("location"))}</span>' if item.get("location") else ""
                    meta = f'<p>{esc(item.get("meta"))}</p>' if item.get("meta") else ""
                    rows.append(
                        '<article class="glass-card compact-row">'
                        f'<div class="compact-row-date">{d}{loc}</div>'
                        f'<div class="compact-row-main"><h3>{esc(item.get("title"))}</h3>{meta}</div>'
                        "</article>"
                    )
                panel_inner = '<div class="compact-timeline">' + "".join(rows) + "</div>"
            elif layout == "grid":
                cards = []
                for item in g_items:
                    d = f'<span class="mono-date">{esc(item.get("date"))}</span>' if item.get("date") else ""
                    meta = f'<p>{esc(item.get("meta"))}</p>' if item.get("meta") else ""
                    cards.append(
                        '<article class="glass-card console-card">'
                        f'{d}<h3>{esc(item.get("title"))}</h3>{meta}</article>'
                    )
                panel_inner = '<div class="console-grid">' + "".join(cards) + "</div>"
            else:
                rows = []
                for item in g_items:
                    d = f'<span class="pill pill-amber-soft">{esc(item.get("date"))}</span>' if item.get("date") else ""
                    summary = f'<p>{esc(item.get("summary"))}</p>' if item.get("summary") else ""
                    rows.append(
                        '<article class="glass-card compact-badge-row">'
                        f'{d}<strong>{esc(item.get("title"))}</strong>{summary}</article>'
                    )
                panel_inner = '<div class="console-compact">' + "".join(rows) + "</div>"

            panels_html.append(
                f'<div role="tabpanel" class="console-panel" id="panel-{gid}" '
                f'aria-labelledby="tab-{gid}"{hidden_attr}>{panel_inner}</div>'
            )

        body = (
            '<div class="console-tabs" data-tabs>'
            f'<div class="console-tablist" role="tablist" aria-label="{esc(module["title"])}">{"".join(tabs_html)}</div>'
            f'<div class="console-panels">{"".join(panels_html)}</div>'
            "</div>"
        )

    elif kind == "contact":
        email = profile.get("email")
        email_row = (
            '<div class="email-copy-row">'
            f'<code class="email-display">{esc(email)}</code>'
            f'<button type="button" class="copy-btn" data-copy-email="{esc(email)}">Copy Email</button>'
            "</div>"
            if email
            else ""
        )
        body = (
            '<div class="glass-card contact-card">'
            '<div class="contact-content">'
            '<p class="mono-code">SIGNAL // COLLABORATION</p>'
            f'<h3>{esc(module.get("headline") or module.get("intro"))}</h3>{email_row}</div>'
            f'<div class="contact-links">{render_action_pills(module.get("links"))}</div>'
            "</div>"
        )

    elif kind == "prose":
        body = '<div class="prose glass-card">' + "".join(f"<p>{esc(p)}</p>" for p in module.get("body", [])) + "</div>"

    elif kind == "compact":
        body = '<div class="console-compact">' + "".join(
            '<article class="glass-card compact-badge-row">'
            + (f'<span class="pill pill-amber-soft">{esc(item.get("date"))}</span>' if item.get("date") else "")
            + f'<strong>{esc(item.get("title"))}</strong>'
            + (f'<p>{esc(item.get("summary"))}</p>' if item.get("summary") else "")
            + "</article>"
            for item in module_items
        ) + "</div>"

    else:
        body = ""

    return (
        f'<section class="module module-{esc(kind)}" id="{module_id}" aria-labelledby="{module_id}-title">'
        f'{heading}<div class="module-body">{body}</div></section>'
    )


def main() -> None:
    profile = yaml.safe_load((ROOT / "_data/profile.yml").read_text())
    modules = [
        module
        for module in yaml.safe_load((ROOT / "_data/modules.yml").read_text())
        if module.get("enabled")
    ]
    data_sources = {}
    for path in (ROOT / "_data").glob("*.yml"):
        if path.stem in {"modules", "profile"}:
            continue
        data_sources[path.stem] = yaml.safe_load(path.read_text()) or []

    diagrams = load_diagrams()

    shutil.rmtree(OUT, ignore_errors=True)
    (OUT / "assets/css").mkdir(parents=True)
    (OUT / "assets/js").mkdir(parents=True)
    shutil.copy(ROOT / "assets/css/style.css", OUT / "assets/css/style.css")
    shutil.copy(ROOT / "assets/js/physics-sim.js", OUT / "assets/js/physics-sim.js")
    shutil.copy(ROOT / "script.js", OUT / "script.js")
    if (ROOT / "assets/cv").exists():
        shutil.copytree(ROOT / "assets/cv", OUT / "assets/cv", dirs_exist_ok=True)

    ruler_items = [
        '<a href="#top" class="ruler-item is-active" data-section="top">'
        '<span class="ruler-label">Overview</span>'
        '<span class="ruler-index">00</span>'
        '<span class="ruler-tick" aria-hidden="true"></span>'
        "</a>"
    ]
    mobile_items = [
        '<a href="#top" class="mobile-chapter-link is-active" data-section="top">'
        '<span class="mono-num">00</span><span>Overview</span></a>'
    ]
    for idx, module in enumerate(modules, start=1):
        if not module.get("nav"):
            continue
        mid = esc(module["id"])
        label = esc(module.get("short_title") or module["title"])
        ruler_items.append(
            '<span class="ruler-minor-group" aria-hidden="true">'
            '<span class="ruler-minor"></span><span class="ruler-minor"></span></span>'
            f'<a href="#{mid}" class="ruler-item" data-section="{mid}">'
            f'<span class="ruler-label">{label}</span>'
            f'<span class="ruler-index">{idx:02d}</span>'
            '<span class="ruler-tick" aria-hidden="true"></span></a>'
        )
        mobile_items.append(
            f'<a href="#{mid}" class="mobile-chapter-link" data-section="{mid}">'
            f'<span class="mono-num">{idx:02d}</span><span>{label}</span></a>'
        )

    module_html = "".join(
        render_module(module, idx, data_sources, diagrams, profile)
        for idx, module in enumerate(modules, start=1)
    )

    if profile.get("avatar_image"):
        emblem_core = f'<img src="{esc(profile.get("avatar_image"))}" alt="{esc(profile.get("name"))}">'
    else:
        emblem_core = f'<span class="emblem-initials">{esc(profile.get("avatar_initials") or "HY")}</span>'

    highlights_html = ""
    if profile.get("highlights"):
        cells = "".join(
            f'<div class="highlight-cell"><dt>{esc(h.get("label"))}</dt><dd>{esc(h.get("value"))}</dd></div>'
            for h in profile["highlights"]
        )
        highlights_html = f'<dl class="hero-highlights">{cells}</dl>'

    coords_html = f'<span class="hero-coords">{esc(profile.get("coordinates"))}</span>' if profile.get("coordinates") else ""
    affil_html = f'<p class="hero-affiliation">{esc(profile.get("affiliation"))}</p>' if profile.get("affiliation") else ""
    hero_emblem_svg = diagrams.get("hero-emblem", "")

    html_doc = f"""<!doctype html>
<html lang="en" data-theme="dark">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Local Preview - {esc(profile.get("name"))}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">
    <script>
      (function () {{
        try {{
          var storedTheme = localStorage.getItem("theme");
          document.documentElement.dataset.theme = storedTheme || "dark";
        }} catch (error) {{
          document.documentElement.dataset.theme = "dark";
        }}
      }})();
    </script>
    <link rel="stylesheet" href="assets/css/style.css">
  </head>
  <body>
    <a class="skip-link" href="#main">Skip to main content</a>

    <div class="detector-backdrop" aria-hidden="true">
      <div class="aurora aurora-cyan"></div>
      <div class="aurora aurora-amber"></div>
      <svg class="polar-grid" viewBox="0 0 1200 1200" preserveAspectRatio="xMidYMid slice" fill="none">
        <g transform="translate(860, 260)">
          <g class="polar-layer-far">
            <circle r="620" class="polar-ring" />
            <circle r="820" class="polar-ring polar-ring-dashed" />
            <circle r="1040" class="polar-ring" />
            <line x1="-950" y1="-548" x2="950" y2="548" class="polar-spoke polar-spoke-faint" />
            <line x1="-548" y1="-950" x2="548" y2="950" class="polar-spoke polar-spoke-faint" />
            <line x1="-950" y1="548" x2="950" y2="-548" class="polar-spoke polar-spoke-faint" />
            <line x1="-548" y1="950" x2="548" y2="-950" class="polar-spoke polar-spoke-faint" />
          </g>
          <g class="polar-layer-near">
            <circle r="140" class="polar-ring" />
            <circle r="280" class="polar-ring" />
            <circle r="440" class="polar-ring polar-ring-dashed" />
            <line x1="-1100" y1="0" x2="1100" y2="0" class="polar-spoke" />
            <line x1="0" y1="-1100" x2="0" y2="1100" class="polar-spoke" />
            <line x1="-780" y1="-780" x2="780" y2="780" class="polar-spoke" />
            <line x1="-780" y1="780" x2="780" y2="-780" class="polar-spoke" />
            <line x1="-148" y1="0" x2="-132" y2="0" class="polar-spoke polar-cardinal" />
            <line x1="132" y1="0" x2="148" y2="0" class="polar-spoke polar-cardinal" />
            <line x1="0" y1="-148" x2="0" y2="-132" class="polar-spoke polar-cardinal" />
            <line x1="0" y1="132" x2="0" y2="148" class="polar-spoke polar-cardinal" />
          </g>
        </g>
      </svg>
    </div>

    <div class="floating-controls">
      <button class="theme-toggle" type="button" aria-label="Switch to light lab blueprint mode" aria-pressed="false" title="Toggle dark / light mode">
        <svg class="theme-svg theme-svg-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4.2" />
          <path d="M12 2.5v2.2M12 19.3v2.2M4.93 4.93l1.55 1.55M17.52 17.52l1.55 1.55M2.5 12h2.2M19.3 12h2.2M4.93 19.07l1.55-1.55M17.52 6.48l1.55-1.55" />
        </svg>
        <svg class="theme-svg theme-svg-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M20.35 14.55A8.5 8.5 0 0 1 9.45 3.65a8.5 8.5 0 1 0 10.9 10.9Z" />
        </svg>
      </button>
    </div>

    <nav class="edge-ruler" aria-label="Section ruler">
      <div class="ruler-track"><span class="ruler-progress-line" aria-hidden="true"></span><span class="ruler-needle" aria-hidden="true"></span>{"".join(ruler_items)}</div>
      <div class="ruler-depth" aria-hidden="true">
        <span class="ruler-depth-axis">z</span>
        <span class="ruler-depth-val" id="ruler-depth-val">0.00</span>
      </div>
    </nav>

    <div class="mobile-chapter-wrap">
      <div class="mobile-chapter-menu" id="mobile-chapter-menu" hidden>{"".join(mobile_items)}</div>
      <button class="mobile-chapter-pill" type="button" aria-expanded="false" aria-controls="mobile-chapter-menu" aria-label="Open section navigation">
        <span class="pill-dot" aria-hidden="true"></span>
        <span class="pill-current" id="mobile-pill-current">00 · Overview</span>
        <svg class="pill-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <path d="M4 10l4-4 4 4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
    </div>

    <main id="main">
      <section class="hero" id="top" aria-labelledby="hero-name">
        <div class="hero-telemetry">
          <span class="status-badge">
            <span class="status-dot" aria-hidden="true"></span>
            <span>{esc(profile.get("eyebrow") or "EVENT DISPLAY // HEP-PH")}</span>
          </span>
          {coords_html}
        </div>

        <div class="hero-grid">
          <div class="hero-copy">
            <h1 id="hero-name">{esc(profile.get("name"))}</h1>
            <p class="hero-role">{esc(profile.get("role"))}</p>
            {affil_html}
            <p class="hero-summary">{esc(profile.get("summary"))}</p>
            <div class="hero-actions" aria-label="Profile links">{render_action_pills(profile.get("links"))}</div>
          </div>

          <div class="hero-emblem-wrap" aria-hidden="true">
            <div class="hero-emblem">
              {hero_emblem_svg}
              <div class="emblem-core">{emblem_core}</div>
              <span class="emblem-tag emblem-tag-top">r–φ</span>
              <span class="emblem-tag emblem-tag-bottom">√s</span>
            </div>
          </div>
        </div>

        {highlights_html}
      </section>

      {module_html}

      <footer class="site-footer">
        <div class="footer-left">
          <span class="footer-mark">{esc(profile.get("name"))}</span>
          <span class="footer-sep" aria-hidden="true">·</span>
          <span>{esc(profile.get("location"))}</span>
        </div>
        <div class="footer-right">
          <span>Synced with INSPIRE-HEP</span>
          <a href="#top" class="back-to-top">↑ Top</a>
        </div>
      </footer>
    </main>

    <div class="sim-modal" id="sim-lab-modal" role="dialog" aria-modal="true" aria-labelledby="sim-modal-title" hidden>
      <div class="sim-modal-dialog glass-card">
        <header class="sim-modal-header">
          <div>
            <p class="mono-code" id="sim-modal-code"></p>
            <h3 id="sim-modal-title"></h3>
          </div>
          <button type="button" class="sim-modal-close" aria-label="Close Lab View">
            <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
              <path d="M5 5l10 10M15 5L5 15" />
            </svg>
          </button>
        </header>
        <div class="sim-modal-stage">
          <canvas class="sim-canvas" aria-hidden="true"></canvas>
          <div class="sim-hud">
            <div class="sim-hud-top">
              <span class="sim-readout" data-sim-readout></span>
            </div>
            <div class="sim-hud-bottom">
              <span class="sim-hint" data-sim-hint></span>
            </div>
          </div>
        </div>
        <footer class="sim-modal-footer">
          <div class="sim-modal-controls" data-sim-controls></div>
        </footer>
      </div>
    </div>

    <script src="script.js"></script>
    <script src="assets/js/physics-sim.js"></script>
  </body>
</html>
"""
    (OUT / "index.html").write_text(html_doc)
    print(OUT / "index.html")


if __name__ == "__main__":
    main()
