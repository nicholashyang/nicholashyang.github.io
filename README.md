# Hao Yang's Homepage

Source for `nicholashyang.github.io`, built with GitHub Pages and Jekyll in a **Dark Event Display** aesthetic tailored to high-energy physics phenomenology (with a Light Lab Blueprint theme toggle).

The homepage is data-driven: most content changes live in YAML files rather than HTML templates.

## Edit Content

- `_data/profile.yml`: name, role, affiliation, coordinates, summary, highlights, avatar, and profile links
- `_data/modules.yml`: homepage modules, order, visibility, research cards, and tabbed experience groups
- `_data/cv.yml`: CV-specific metadata (ORCID, website link, computing skills, languages, output paths)
- `_includes/physics_diagram.html`: inline SVG fallbacks (`mpi-dps`, `exotic-hadrons`, `cepc-detector`, `holographic-qft`, `hero-emblem`) used for no-JS and print
- `assets/js/physics-sim.js`: live interactive Canvas 2D physics simulations and expandable Lab View modal for Research cards
- `_includes/module.html`: shared Liquid renderer for module types
- `assets/css/style.css`: Dark Event Display & Light Lab Blueprint visual tokens and layout
- `index.html`: page shell, polar detector backdrop, and right-edge scale ruler

## Change The Avatar

The Hero emblem is configured in `_data/profile.yml`.

By default the emblem displays initials inside the polar detector bezel:

```yaml
avatar_initials: HY
avatar_image:
```

To use a real portrait image:

1. Add the image file to the repository, for example `assets/img/avatar.jpg`.
2. Set `avatar_image` in `_data/profile.yml`:

```yaml
avatar_initials: HY
avatar_image: /assets/img/avatar.jpg
```

The image will be cropped into a circle inside the detector bezel automatically. Keep `avatar_initials` as a fallback. Recommended format: square JPG/PNG/WebP, at least `512 x 512`.

## Supported Module Types

Open `_data/modules.yml` to add, hide (`enabled: false`), or reorder modules.

Supported `type` values in `_includes/module.html`:

- `research`: 2-column Bento cards with inline physics diagrams (`diagram`), `code`, `summary`, and `tags`
- `publications`: INSPIRE-synced paper cards with automatic `Yang, Hao` highlighting and venue/citation telemetry pills
- `talks`: seminar and conference cards with date, event badge, location, and external links
- `timeline`: vertical trajectory timeline (used for Education)
- `tabs`: tabbed console panel with `groups` (`layout`: `timeline-compact`, `grid`, or `compact`)
- `contact`: collaboration callout with one-click email copy and action links
- `prose`, `cards`, `compact`: general-purpose fallback module types

## Sync Publications From INSPIRE

The Publications module reads `_data/publications.yml`.

To refresh it locally from the INSPIRE author profile linked in `_data/profile.yml`:

```bash
python3 tools/fetch_inspire_publications.py
```

The repository also includes `.github/workflows/sync-publications.yml`, which refreshes publications automatically:

- weekly on Monday at 03:17 UTC
- manually from GitHub Actions via `workflow_dispatch`

## Build LaTeX CV

The CV source (`cv/cv.tex`) and compiled PDF (`assets/cv/Hao_Yang_CV.pdf`) are generated from `_data/profile.yml`, `_data/modules.yml`, `_data/publications.yml`, and `_data/cv.yml` via:

```bash
python3 tools/build_cv.py
```

Both the Hero and Contact `CV` buttons link to `assets/cv/Hao_Yang_CV.pdf`. Two GitHub Actions workflows keep the PDF in sync automatically:

- `.github/workflows/build-cv.yml`: rebuilds and commits `cv/cv.tex` and `assets/cv/Hao_Yang_CV.pdf` whenever `_data/**` or `tools/build_cv.py` changes on `main`
- `.github/workflows/sync-publications.yml`: also rebuilds and commits the CV in the same commit when INSPIRE sync updates `_data/publications.yml`

## Local Preview

The repository root `index.html` is a Jekyll/Liquid template. Do not open it directly with `file://`; the browser cannot render `_data`, `_includes`, or Liquid tags.

Without Ruby/Jekyll, generate a static local preview:

```bash
python3 tools/render_preview.py
```

Then serve `_preview/` locally (e.g. `python3 -m http.server --directory _preview`) and open it in a browser.

With Ruby/Jekyll installed, preview the real GitHub Pages render:

```bash
bundle exec jekyll serve
```

GitHub Pages renders the Liquid template from the `main` branch.
