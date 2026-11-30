#!/usr/bin/env python3
"""Generate cv/cv.tex from _data/*.yml and compile assets/cv/Hao_Yang_CV.pdf."""

from __future__ import annotations

import argparse
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
from typing import Any


ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "_data"


# ---------------------------------------------------------------------------
# YAML loading (PyYAML when available, with a zero-dependency fallback)
# ---------------------------------------------------------------------------


def _strip_inline_comment(line: str) -> str:
    in_single = False
    in_double = False
    escaped = False
    for idx, ch in enumerate(line):
        if escaped:
            escaped = False
            continue
        if ch == "\\" and in_double:
            escaped = True
            continue
        if ch == "'" and not in_double:
            in_single = not in_single
        elif ch == '"' and not in_single:
            in_double = not in_double
        elif ch == "#" and not in_single and not in_double:
            if idx == 0 or line[idx - 1].isspace():
                return line[:idx].rstrip()
    return line


def _parse_scalar(raw: str) -> Any:
    val = raw.strip()
    if val == "" or val in {"null", "Null", "NULL", "~"}:
        return None
    if val == "[]":
        return []
    if val == "{}":
        return {}
    if val in {"true", "True", "TRUE"}:
        return True
    if val in {"false", "False", "FALSE"}:
        return False
    if len(val) >= 2 and val[0] == '"' and val[-1] == '"':
        inner = val[1:-1]
        inner = (
            inner.replace('\\"', '"')
            .replace("\\\\", "\\")
            .replace("\\n", "\n")
            .replace("\\t", "\t")
        )
        return inner
    if len(val) >= 2 and val[0] == "'" and val[-1] == "'":
        return val[1:-1].replace("''", "'")
    return val


def _split_kv(text: str) -> tuple[str, str] | None:
    in_single = False
    in_double = False
    for idx, ch in enumerate(text):
        if ch == "'" and not in_double:
            in_single = not in_single
        elif ch == '"' and not in_single:
            in_double = not in_double
        elif ch == ":" and not in_single and not in_double:
            if idx + 1 == len(text) or text[idx + 1].isspace():
                key = text[:idx].strip()
                rest = text[idx + 1 :].strip()
                if len(key) >= 2 and (
                    (key[0] == '"' and key[-1] == '"')
                    or (key[0] == "'" and key[-1] == "'")
                ):
                    key = key[1:-1]
                return key, rest
    return None


def _parse_yaml_fallback(text: str) -> Any:
    raw_lines = text.splitlines()
    tokens: list[tuple[int, str]] = []
    for raw in raw_lines:
        cleaned = _strip_inline_comment(raw).rstrip()
        if not cleaned.strip():
            continue
        indent = len(cleaned) - len(cleaned.lstrip(" "))
        tokens.append((indent, cleaned.lstrip(" ")))

    if not tokens:
        return {}

    def parse_block_scalar(start_idx: int, parent_indent: int, folded: bool) -> tuple[str, int]:
        lines: list[str] = []
        block_indent: int | None = None
        i = start_idx
        while i < len(tokens):
            ind, content = tokens[i]
            if ind <= parent_indent:
                break
            if block_indent is None:
                block_indent = ind
            lines.append(content)
            i += 1
        joined = " ".join(lines) if folded else "\n".join(lines)
        return joined, i

    def parse_node(idx: int, expected_indent: int) -> tuple[Any, int]:
        _, content = tokens[idx]
        if content.startswith("- ") or content == "-":
            return parse_list(idx, expected_indent)
        return parse_dict(idx, expected_indent)

    def parse_list(idx: int, list_indent: int) -> tuple[list[Any], int]:
        items: list[Any] = []
        i = idx
        while i < len(tokens):
            ind, content = tokens[i]
            if ind < list_indent or not (content.startswith("- ") or content == "-"):
                break
            if ind > list_indent:
                break
            after_dash = content[1:].lstrip(" ") if len(content) > 1 else ""
            if not after_dash:
                if i + 1 < len(tokens) and tokens[i + 1][0] > list_indent:
                    child, i = parse_node(i + 1, tokens[i + 1][0])
                    items.append(child)
                else:
                    items.append(None)
                    i += 1
                continue

            kv = _split_kv(after_dash)
            if kv is not None:
                key, rest = kv
                item_indent = ind + 2
                obj: dict[str, Any] = {}
                if rest in {">", ">-", "|", "|-"}:
                    val, i = parse_block_scalar(i + 1, ind, folded=rest.startswith(">"))
                    obj[key] = val
                elif rest == "":
                    if i + 1 < len(tokens) and tokens[i + 1][0] > item_indent:
                        val, i = parse_node(i + 1, tokens[i + 1][0])
                        obj[key] = val
                    else:
                        obj[key] = None
                        i += 1
                else:
                    obj[key] = _parse_scalar(rest)
                    i += 1

                if i < len(tokens) and tokens[i][0] >= item_indent:
                    more, i = parse_dict(i, tokens[i][0])
                    obj.update(more)
                items.append(obj)
            else:
                items.append(_parse_scalar(after_dash))
                i += 1
        return items, i

    def parse_dict(idx: int, dict_indent: int) -> tuple[dict[str, Any], int]:
        mapping: dict[str, Any] = {}
        i = idx
        while i < len(tokens):
            ind, content = tokens[i]
            if ind < dict_indent:
                break
            if ind > dict_indent:
                break
            if content.startswith("- ") or content == "-":
                break
            kv = _split_kv(content)
            if kv is None:
                i += 1
                continue
            key, rest = kv
            if rest in {">", ">-", "|", "|-"}:
                val, i = parse_block_scalar(i + 1, ind, folded=rest.startswith(">"))
                mapping[key] = val
            elif rest == "":
                if i + 1 < len(tokens) and tokens[i + 1][0] > ind:
                    val, i = parse_node(i + 1, tokens[i + 1][0])
                    mapping[key] = val
                else:
                    mapping[key] = None
                    i += 1
            else:
                mapping[key] = _parse_scalar(rest)
                i += 1
        return mapping, i

    result, _ = parse_node(0, tokens[0][0])
    return result


def load_yaml(path: pathlib.Path) -> Any:
    raw = path.read_text(encoding="utf-8")
    try:
        import yaml  # type: ignore

        return yaml.safe_load(raw)
    except ImportError:
        return _parse_yaml_fallback(raw)


# ---------------------------------------------------------------------------
# LaTeX escaping and formatting helpers
# ---------------------------------------------------------------------------

_UNICODE_MAP = {
    "ö": r'\"o',
    "Ö": r'\"O',
    "ä": r'\"a',
    "Ä": r'\"A',
    "ü": r'\"u',
    "Ü": r'\"U',
    "é": r"\'e",
    "è": r"\`e",
    "á": r"\'a",
    "à": r"\`a",
    "ó": r"\'o",
    "ñ": r"\~n",
    "ç": r"\c{c}",
    "·": r"\textperiodcentered{}",
    "—": "---",
    "–": "--",
    "°": r"$^\circ$",
    "’": "'",
    "‘": "'",
    "“": "``",
    "”": "''",
    " ": " ",
}


def tex_escape(value: Any) -> str:
    text = str(value or "")
    out: list[str] = []
    for ch in text:
        if ch == "\\":
            out.append(r"\textbackslash{}")
        elif ch == "&":
            out.append(r"\&")
        elif ch == "%":
            out.append(r"\%")
        elif ch == "$":
            out.append(r"\$")
        elif ch == "#":
            out.append(r"\#")
        elif ch == "_":
            out.append(r"\_")
        elif ch == "{":
            out.append(r"\{")
        elif ch == "}":
            out.append(r"\}")
        elif ch == "~":
            out.append(r"\textasciitilde{}")
        elif ch == "^":
            out.append(r"\textasciicircum{}")
        elif ch in _UNICODE_MAP:
            out.append(_UNICODE_MAP[ch])
        else:
            out.append(ch)
    return "".join(out)


def tex_url(url: str) -> str:
    # Escape characters that break \href inside TeX arguments
    return (
        url.strip()
        .replace("\\", "%5C")
        .replace("#", r"\#")
        .replace("%", r"\%")
        .replace("&", r"\&")
    )


def tex_href(url: str, label: str) -> str:
    return rf"\href{{{tex_url(url)}}}{{{tex_escape(label)}}}"


def normalize_date_range(date_str: str) -> str:
    s = str(date_str or "").strip()
    s = s.replace(" - ", " -- ")
    s = re.sub(r"\b(\d{4})-(\d{4})\b", r"\1--\2", s)
    return tex_escape(s)


def format_authors(summary: str, highlight_name: str) -> str:
    text = str(summary or "").strip()
    if not text:
        return ""
    if highlight_name and highlight_name in text:
        parts = text.split(highlight_name)
        escaped_parts = [tex_escape(p) for p in parts]
        return rf"\textbf{{{tex_escape(highlight_name)}}}".join(escaped_parts)
    if "et al." in text:
        return rf"{tex_escape(text)} (incl.\ \textbf{{{tex_escape(highlight_name)}}})"
    return tex_escape(text)


def format_pub_links(links: list[dict[str, Any]] | None) -> str:
    if not links:
        return ""
    order = {"arXiv": 0, "DOI": 1, "INSPIRE": 2}
    sorted_links = sorted(links, key=lambda l: order.get(str(l.get("label") or ""), 99))
    rendered: list[str] = []
    for link in sorted_links:
        label = str(link.get("label") or "").strip()
        url = str(link.get("url") or "").strip()
        if not url:
            continue
        display = label
        if label.lower() == "arxiv":
            m = re.search(r"arxiv\.org/abs/([^\s?#]+)", url)
            if m:
                display = f"arXiv:{m.group(1)}"
        elif label.lower() == "doi":
            m = re.search(r"doi\.org/([^\s?#]+)", url)
            if m:
                display = f"DOI:{m.group(1)}"
        rendered.append(rf"[{tex_href(url, display)}]")
    return " ".join(rendered)


def format_talk_links(links: list[dict[str, Any]] | None) -> str:
    if not links:
        return ""
    rendered: list[str] = []
    for link in links:
        label = str(link.get("label") or "").strip()
        url = str(link.get("url") or "").strip()
        if not url:
            continue
        if "indico" in url.lower() and label.lower() in {"details", "link", ""}:
            display = "Indico"
        else:
            display = label or "Link"
        rendered.append(rf"[{tex_href(url, display)}]")
    return " ".join(rendered)


# ---------------------------------------------------------------------------
# TeX document builder
# ---------------------------------------------------------------------------


def build_tex(
    profile: dict[str, Any],
    modules: list[dict[str, Any]],
    publications: list[dict[str, Any]],
    cv_cfg: dict[str, Any],
) -> str:
    module_map = {str(m.get("id")): m for m in modules if m.get("enabled", True)}

    name = str(profile.get("name") or "Hao Yang")
    role = str(profile.get("role") or "")
    affiliation = str(profile.get("affiliation") or "")
    location = str(profile.get("location") or "")
    email = str(profile.get("email") or "")
    summary = str(profile.get("summary") or "")
    author_highlight = str(cv_cfg.get("author_highlight") or "Yang, Hao")

    # Header identifiers
    links_by_label = {
        str(l.get("label") or "").lower(): str(l.get("url") or "")
        for l in (profile.get("links") or [])
    }
    github_url = links_by_label.get("github", "")
    inspire_url = links_by_label.get("inspire", "")
    website_url = str(cv_cfg.get("website") or "")
    website_label = str(cv_cfg.get("website_label") or website_url)
    orcid = str(cv_cfg.get("orcid") or "").strip()

    contact_line_1: list[str] = []
    if location:
        contact_line_1.append(tex_escape(location))
    if email:
        contact_line_1.append(tex_href(f"mailto:{email}", email))
    if website_url:
        contact_line_1.append(tex_href(website_url, website_label))

    contact_line_2: list[str] = []
    if github_url:
        gh_handle = github_url.rstrip("/").split("/")[-1]
        contact_line_2.append(rf"GitHub: {tex_href(github_url, gh_handle)}")
    if inspire_url:
        insp_id = inspire_url.rstrip("/").split("/")[-1]
        contact_line_2.append(rf"INSPIRE: {tex_href(inspire_url, insp_id)}")
    if orcid:
        contact_line_2.append(rf"ORCID: {tex_href(f'https://orcid.org/{orcid}', orcid)}")

    sep = r" \enspace{\color{rulegray}\textbar}\enspace "
    line1_tex = sep.join(contact_line_1)
    line2_tex = sep.join(contact_line_2)

    lines: list[str] = [
        r"% Auto-generated by tools/build_cv.py from _data/*.yml. Do not edit manually.",
        r"\documentclass[10pt,a4paper]{article}",
        "",
        r"\usepackage[utf8]{inputenc}",
        r"\usepackage[T1]{fontenc}",
        r"\usepackage{lmodern}",
        r"\usepackage[a4paper, top=13.5mm, bottom=15.5mm, left=15.5mm, right=15.5mm]{geometry}",
        r"\usepackage{xcolor}",
        r"\usepackage{tabularx}",
        r"\usepackage{microtype}",
        r"\usepackage[unicode]{hyperref}",
        "",
        r"% Palette echoing nicholashyang.github.io in a formal academic register",
        r"\definecolor{ink}{RGB}{24, 32, 38}",
        r"\definecolor{muted}{RGB}{82, 96, 109}",
        r"\definecolor{accent}{RGB}{22, 78, 99}",
        r"\definecolor{rulegray}{RGB}{203, 213, 225}",
        "",
        r"\hypersetup{",
        rf"  pdftitle={{{tex_escape(name)} -- Curriculum Vitae}},",
        rf"  pdfauthor={{{tex_escape(name)}}},",
        r"  colorlinks=true,",
        r"  urlcolor=accent,",
        r"  linkcolor=accent",
        r"}",
        "",
        r"\setlength{\parindent}{0pt}",
        r"\setlength{\parskip}{0pt}",
        r"\linespread{1.05}",
        r"\color{ink}",
        "",
        r"% Custom lightweight footer (no fancyhdr/lastpage dependency)",
        r"\makeatletter",
        rf"\def\@oddfoot{{\small\color{{muted}} {tex_escape(name)} \textperiodcentered{{}} Curriculum Vitae \hfill Page \thepage}}",
        r"\let\@evenfoot\@oddfoot",
        r"\def\@oddhead{}",
        r"\let\@evenhead\@oddhead",
        r"\makeatother",
        "",
        r"% Section and entry macros",
        r"\newcommand{\cvsection}[1]{%",
        r"  \par\addvspace{7.5pt}%",
        r"  \penalty-300%",
        r"  {\noindent\normalsize\bfseries\color{accent}\MakeUppercase{#1}}\par\nobreak%",
        r"  \vspace{1.5pt}%",
        r"  {\color{accent}\hrule height 0.6pt}\par\nobreak%",
        r"  \vspace{4.5pt}%",
        r"}",
        r"\newcommand{\cvsubhead}[1]{%",
        r"  \par\addvspace{3.5pt}%",
        r"  \penalty-150%",
        r"  {\noindent\small\bfseries\color{muted}#1}\par\nobreak%",
        r"  \vspace{2pt}%",
        r"}",
        "",
        r"\begin{document}",
        "",
        r"% --- Header ---",
        r"\begin{center}",
        rf"  {{\LARGE\bfseries\color{{ink}} {tex_escape(name)}}}\\[2.5pt]",
        rf"  {{\normalsize\color{{accent}} {tex_escape(role)}}} "
        rf"{{\color{{muted}} \textperiodcentered{{}} {tex_escape(affiliation)}}}\\[3.5pt]",
        rf"  {{\small\color{{muted}} {line1_tex}}}",
    ]
    if line2_tex:
        lines[-1] += r"\\[1.5pt]"
        lines.append(rf"  {{\small\color{{muted}} {line2_tex}}}")
    lines.extend(
        [
            r"\end{center}",
            r"\vspace{2pt}",
            r"{\color{accent}\hrule height 0.9pt}",
            r"\vspace{4pt}",
            "",
        ]
    )

    # 1. Research Profile & Interests
    research_mod = module_map.get("research")
    if (cv_cfg.get("include_summary", True) and summary) or research_mod:
        lines.append(r"\cvsection{Research Profile}")
        if cv_cfg.get("include_summary", True) and summary:
            lines.append(rf"{{\small {tex_escape(summary)}}}\par\vspace{{3.5pt}}")
        if research_mod and research_mod.get("items"):
            lines.append(r"\begin{list}{\textcolor{accent}{\scriptsize$\bullet$}}{\leftmargin=1.1em \itemsep=1.8pt \topsep=1pt \parsep=0pt}")
            for item in research_mod["items"]:
                title = tex_escape(item.get("title") or "")
                item_sum = tex_escape(item.get("summary") or "")
                lines.append(rf"  \item {{\small \textbf{{{title}:}} {item_sum}}}")
            lines.append(r"\end{list}")
        lines.append("")

    # 2. Education
    edu_mod = module_map.get("education")
    if edu_mod and edu_mod.get("items"):
        lines.append(r"\cvsection{Education}")
        for idx, item in enumerate(edu_mod["items"]):
            title = tex_escape(item.get("title") or "")
            date_str = normalize_date_range(str(item.get("date") or ""))
            meta = tex_escape(item.get("meta") or "")
            loc = tex_escape(item.get("location") or "")
            lines.append(
                rf"\noindent\textbf{{{title}}} \hfill {{\small\color{{muted}} {date_str}}}\par\nobreak"
            )
            inst_line = meta
            if loc:
                inst_line = rf"{meta} \textperiodcentered{{}} {loc}"
            lines.append(rf"{{\small\color{{muted}} {inst_line}}}\par")
            details = item.get("details") or []
            if details:
                lines.append(r"\begin{list}{}{\leftmargin=1.0em \itemsep=0.8pt \topsep=1pt \parsep=0pt}")
                for detail in details:
                    text = str(detail)
                    if ": " in text:
                        prefix, rest = text.split(": ", 1)
                        lines.append(
                            rf"  \item {{\small \textbf{{{tex_escape(prefix)}:}} {tex_escape(rest)}}}"
                        )
                    else:
                        lines.append(rf"  \item {{\small {tex_escape(text)}}}")
                lines.append(r"\end{list}")
            if idx < len(edu_mod["items"]) - 1:
                lines.append(r"\vspace{3.5pt}")
        lines.append("")

    # 3. Publications (split into Articles/TDR and Theses; omit citation counts)
    if publications:
        articles = [
            p for p in publications if "thesis" not in str(p.get("meta") or "").lower()
        ]
        theses = [
            p for p in publications if "thesis" in str(p.get("meta") or "").lower()
        ]
        lines.append(r"\cvsection{Publications}")

        def emit_pub_group(group: list[dict[str, Any]], subheading: str | None) -> None:
            if not group:
                return
            if subheading:
                lines.append(rf"\cvsubhead{{{tex_escape(subheading)}}}")
            lines.append(r"\begin{list}{\textcolor{accent}{\scriptsize$\bullet$}}{\leftmargin=1.1em \itemsep=3pt \topsep=1pt \parsep=0pt}")
            for pub in group:
                title = tex_escape(pub.get("title") or "")
                date_str = tex_escape(pub.get("date") or "")
                authors = format_authors(str(pub.get("summary") or ""), author_highlight)
                pub_links = format_pub_links(pub.get("links"))
                tail_bits: list[str] = []
                if date_str:
                    tail_bits.append(f"({date_str})")
                if pub_links:
                    tail_bits.append(pub_links)
                tail = " ".join(tail_bits)
                body = rf"\textbf{{{title}}}."
                if authors:
                    body += f" {authors}."
                if tail:
                    body += rf" {{\color{{muted}} {tail}}}"
                lines.append(rf"  \item {{\small {body}}}")
            lines.append(r"\end{list}")

        if articles and theses:
            emit_pub_group(articles, "Articles & Technical Reports")
            emit_pub_group(theses, "Theses")
        else:
            emit_pub_group(publications, None)
        lines.append("")

    # 4. Selected Talks & Seminars
    talks_mod = module_map.get("talks")
    if talks_mod and talks_mod.get("items"):
        lines.append(r"\cvsection{Selected Talks \& Seminars}")
        lines.append(r"{\small\begin{tabularx}{\textwidth}{@{}p{21mm}X@{}}")
        for item in talks_mod["items"]:
            date_str = tex_escape(item.get("date") or "")
            title = tex_escape(item.get("title") or "")
            meta = tex_escape(item.get("meta") or "")
            loc = tex_escape(item.get("location") or "")
            tlinks = format_talk_links(item.get("links"))
            details = ", ".join(x for x in [meta, loc] if x)
            right_cell = rf"\textbf{{{title}}}"
            if details:
                right_cell += rf" --- \textcolor{{muted}}{{{details}}}"
            if tlinks:
                right_cell += rf" {tlinks}"
            lines.append(rf"  \textcolor{{muted}}{{{date_str}}} & {right_cell} \\[2.5pt]")
        lines.append(r"\end{tabularx}}")
        lines.append("")

    # Extract Experience groups
    exp_mod = module_map.get("experience")
    exp_groups = {
        str(g.get("id")): g for g in (exp_mod.get("groups") or [])
    } if exp_mod else {}

    # 5. Teaching Experience
    teaching = exp_groups.get("teaching")
    if teaching and teaching.get("items"):
        lines.append(r"\cvsection{Teaching Experience}")
        lines.append(r"{\small\begin{tabularx}{\textwidth}{@{}p{27mm}X@{}}")
        for item in teaching["items"]:
            date_str = tex_escape(item.get("date") or "")
            title = tex_escape(item.get("title") or "")
            meta = tex_escape(item.get("meta") or "")
            loc = tex_escape(item.get("location") or "")
            meta_parts = [x for x in [meta, loc] if x]
            right_cell = rf"\textbf{{{title}}}"
            if meta_parts:
                joined_meta = r" \textperiodcentered{} ".join(meta_parts)
                right_cell += rf" \textperiodcentered{{}} \textcolor{{muted}}{{{joined_meta}}}"
            lines.append(rf"  \textcolor{{muted}}{{{date_str}}} & {right_cell} \\[1.8pt]")
        lines.append(r"\end{tabularx}}")
        lines.append("")

    # 6. Conferences, Workshops & Schools
    activities = exp_groups.get("activities")
    if activities and activities.get("items"):
        lines.append(r"\cvsection{Conferences, Workshops \& Schools}")
        lines.append(r"{\small\begin{tabularx}{\textwidth}{@{}p{39mm}X@{}}")
        for item in activities["items"]:
            date_str = normalize_date_range(str(item.get("date") or ""))
            title = tex_escape(item.get("title") or "")
            meta = tex_escape(item.get("meta") or "")
            right_cell = rf"\textbf{{{title}}}"
            if meta:
                right_cell += rf", \textcolor{{muted}}{{{meta}}}"
            lines.append(rf"  \textcolor{{muted}}{{{date_str}}} & {right_cell} \\[1.8pt]")
        lines.append(r"\end{tabularx}}")
        lines.append("")

    # 7. Honours & Awards
    awards = exp_groups.get("awards")
    if awards and awards.get("items"):
        lines.append(r"\cvsection{Honours \& Awards}")
        lines.append(r"{\small\begin{tabularx}{\textwidth}{@{}p{21mm}X@{}}")
        for item in awards["items"]:
            date_str = normalize_date_range(str(item.get("date") or ""))
            title = tex_escape(item.get("title") or "")
            lines.append(rf"  \textcolor{{muted}}{{{date_str}}} & {title} \\[1.5pt]")
        lines.append(r"\end{tabularx}}")
        lines.append("")

    # 8. Academic Service & Memberships
    positions = exp_groups.get("positions")
    if positions and positions.get("items"):
        lines.append(r"\cvsection{Academic Service \& Memberships}")
        lines.append(r"{\small\begin{tabularx}{\textwidth}{@{}p{21mm}X@{}}")
        for item in positions["items"]:
            date_str = normalize_date_range(str(item.get("date") or ""))
            title = tex_escape(item.get("title") or "")
            lines.append(rf"  \textcolor{{muted}}{{{date_str}}} & {title} \\[1.5pt]")
        lines.append(r"\end{tabularx}}")
        lines.append("")

    # 9. Computing Skills & Languages
    skills = cv_cfg.get("skills") or []
    languages = str(cv_cfg.get("languages") or "").strip()
    if skills or languages:
        lines.append(r"\cvsection{Computing Skills \& Languages}")
        lines.append(r"{\small\begin{tabularx}{\textwidth}{@{}p{33mm}X@{}}")
        for row in skills:
            cat = tex_escape(row.get("category") or "")
            items_str = tex_escape(row.get("items") or "")
            lines.append(rf"  \textbf{{{cat}}} & {items_str} \\[1.8pt]")
        if languages:
            lines.append(rf"  \textbf{{Languages}} & {tex_escape(languages)} \\[1.8pt]")
        lines.append(r"\end{tabularx}}")
        lines.append("")

    # Optional References (omitted when empty)
    references = cv_cfg.get("references") or []
    if references:
        lines.append(r"\cvsection{References}")
        for ref in references:
            r_name = tex_escape(ref.get("name") or "")
            r_affil = tex_escape(ref.get("affiliation") or "")
            r_email = str(ref.get("email") or "").strip()
            parts = [rf"\textbf{{{r_name}}}"]
            if r_affil:
                parts.append(r_affil)
            if r_email:
                parts.append(tex_href(f"mailto:{r_email}", r_email))
            lines.append(rf"{{\small {' -- '.join(parts)}}}\par\vspace{{1.5pt}}")
        lines.append("")

    lines.append(r"\end{document}")
    lines.append("")
    return "\n".join(lines)


def find_pdflatex() -> str:
    found = shutil.which("pdflatex")
    if found:
        return found
    for candidate in (
        "/home/hao/.local/bin/pdflatex",
        "/home/hao/.TinyTeX/bin/x86_64-linux/pdflatex",
        "/usr/bin/pdflatex",
    ):
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate
    raise RuntimeError("pdflatex executable not found on PATH or standard locations")


def compile_pdf(tex_path: pathlib.Path, pdf_path: pathlib.Path) -> tuple[int | None, str]:
    pdflatex = find_pdflatex()
    pdf_path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="build_cv_") as tmpdir:
        tmp = pathlib.Path(tmpdir)
        cmd = [
            pdflatex,
            "-interaction=nonstopmode",
            "-halt-on-error",
            f"-output-directory={tmp}",
            str(tex_path),
        ]
        log_output = ""
        for _ in range(2):
            proc = subprocess.run(cmd, cwd=str(ROOT), capture_output=True, text=True)
            log_output = proc.stdout + "\n" + proc.stderr
            if proc.returncode != 0:
                log_file = tmp / f"{tex_path.stem}.log"
                if log_file.exists():
                    log_output = log_file.read_text(encoding="utf-8", errors="replace")
                raise RuntimeError(
                    f"pdflatex failed with exit code {proc.returncode}:\n{log_output[-3000:]}"
                )

        compiled_pdf = tmp / f"{tex_path.stem}.pdf"
        if not compiled_pdf.exists():
            raise RuntimeError(f"Expected PDF was not produced: {compiled_pdf}")
        shutil.copy2(compiled_pdf, pdf_path)

        log_file = tmp / f"{tex_path.stem}.log"
        full_log = log_file.read_text(encoding="utf-8", errors="replace") if log_file.exists() else log_output
        pages = None
        m = re.search(r"Output written on .*?\((\d+)\s+pages?", full_log)
        if m:
            pages = int(m.group(1))
        return pages, full_log


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build LaTeX CV from _data/*.yml")
    parser.add_argument("--tex-only", action="store_true", help="Only write the .tex file without compiling PDF")
    args = parser.parse_args(argv)

    profile = load_yaml(DATA_DIR / "profile.yml") or {}
    modules = load_yaml(DATA_DIR / "modules.yml") or []
    publications = load_yaml(DATA_DIR / "publications.yml") or []
    cv_cfg = load_yaml(DATA_DIR / "cv.yml") or {}

    tex_rel = str(cv_cfg.get("output_tex") or "cv/cv.tex")
    pdf_rel = str(cv_cfg.get("output_pdf") or "assets/cv/Hao_Yang_CV.pdf")
    tex_path = ROOT / tex_rel
    pdf_path = ROOT / pdf_rel

    tex_path.parent.mkdir(parents=True, exist_ok=True)
    tex_source = build_tex(profile, modules, publications, cv_cfg)
    tex_path.write_text(tex_source, encoding="utf-8")
    print(f"Wrote {tex_path}")

    if not args.tex_only:
        pages, log_text = compile_pdf(tex_path, pdf_path)
        overfull = [line for line in log_text.splitlines() if "Overfull \\hbox" in line]
        page_note = f"{pages} page(s)" if pages is not None else "unknown pages"
        print(f"Compiled {pdf_path} ({page_note}, {len(overfull)} overfull hbox warnings)")
        for line in overfull:
            print(f"  {line}")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"CV build failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
