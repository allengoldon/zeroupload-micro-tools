#!/usr/bin/env python3
"""Zero-dependency static site builder for ZeroUpload Micro-Tools Hub (Cloudflare Pages $0)."""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import html
import json
import shutil
import sys
from pathlib import Path
from typing import Any

PROJECT_ROOT = Path(__file__).resolve().parents[1]


def esc(val: Any) -> str:
    return html.escape(str(val), quote=True)


def render_json_ld(payload: dict[str, Any]) -> str:
    # Escape </script> defensively inside JSON-LD
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return f'<script type="application/ld+json">{raw}</script>'


def render_layout(
    *,
    site: dict[str, Any],
    suites: list[dict[str, Any]],
    title: str,
    description: str,
    canonical_path: str,
    asset_prefix: str,
    root_prefix: str,
    body_html: str,
    extra_head: str = "",
    active_nav: str = "",
    robots_content: str = "index, follow",
) -> str:
    brand = esc(site["brand"])
    base_url = str(site["base_url"]).rstrip("/")
    canonical_url = f"{base_url}{canonical_path}"

    nav_items = [
        ("hub", f"{root_prefix}index.html", "All Tools"),
        ("json", f"{root_prefix}tools/json-formatter-diff-csv/index.html", "JSON/CSV"),
        ("cron", f"{root_prefix}tools/cron-expression-builder/index.html", "Cron"),
        ("regex", f"{root_prefix}tools/regex-tester-extractor/index.html", "Regex"),
        ("image", f"{root_prefix}tools/image-compressor-exif-stripper/index.html", "Image/EXIF"),
        ("pdf", f"{root_prefix}tools/zero-upload-pdf-toolkit/index.html", "PDF"),
        ("units", f"{root_prefix}tools/dev-units-jwt-timestamp/index.html", "Units/JWT"),
        ("privacy", f"{root_prefix}privacy/index.html", "Privacy"),
    ]
    nav_links_html = "\n".join(
        f'<a href="{esc(href)}" class="{"active" if key == active_nav else ""}">{esc(label)}</a>'
        for key, href, label in nav_items
    )

    year = dt.datetime.now(dt.timezone.utc).year
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'">
  <title>{esc(title)}</title>
  <meta name="description" content="{esc(description)}">
  <meta name="robots" content="{esc(robots_content)}">
  <link rel="canonical" href="{esc(canonical_url)}">
  <link rel="manifest" href="{esc(root_prefix)}manifest.webmanifest">
  <meta property="og:type" content="website">
  <meta property="og:title" content="{esc(title)}">
  <meta property="og:description" content="{esc(description)}">
  <meta property="og:url" content="{esc(canonical_url)}">
  <link rel="stylesheet" href="{esc(asset_prefix)}styles.css">
  {extra_head}
</head>
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <a href="{esc(root_prefix)}index.html" class="brand">
        <span>{brand}</span>
        <span class="brand-badge">ZERO UPLOAD</span>
      </a>
      <nav class="nav-links" aria-label="Primary navigation">
        {nav_links_html}
        <button type="button" id="zu-theme-toggle" class="btn btn-sm" aria-label="Toggle color theme">Theme</button>
      </nav>
    </div>
  </header>

  <main class="container">
    {body_html}
    <section class="dp-wl-banner" aria-label="White-Label Deliverable Preview and Upgrade">
      <span class="dp-wl-kicker">100% Local Chrome Extensions &amp; B2B Kits</span>
      <h2 class="dp-wl-title">Need Offline CSV Invoice Auditing, Table Clipping, or White-Label B2B Kits?</h2>
      <p class="dp-wl-desc">Install our zero-telemetry Chrome Web Store extensions, test our zero-upload interactive sandboxes, or preview 5 printable white-label B2B compliance and engineering dossiers generated offline.</p>
      <div class="dp-wl-actions">
        <a class="dp-wl-btn dp-wl-btn-primary" href="https://chromewebstore.google.com/detail/oihceabclgljfcekfmjddbachfbaefff" target="_blank" rel="sponsored noopener noreferrer">Free Chrome CSV &amp; Invoice Auditor</a>
        <a class="dp-wl-btn" href="https://allengoldon.github.io/demos/local-csv-invoice-auditor-sandbox.html" target="_blank" rel="sponsored noopener noreferrer">CSV Invoice Sandbox</a>
        <a class="dp-wl-btn" href="https://allengoldon.github.io/demos/devsecops-dockerfile-kev-sandbox.html" target="_blank" rel="sponsored noopener noreferrer">Dockerfile &amp; KEV Sandbox</a>
        <a class="dp-wl-btn" href="https://allengoldon.github.io/previews/devsecops-compliance-dossier.html" target="_blank" rel="sponsored noopener noreferrer">Preview Live DevSecOps Dossier</a>
        <a class="dp-wl-btn" href="https://havsoul.gumroad.com/l/local-csv-invoice-auditor-pro" target="_blank" rel="sponsored noopener noreferrer">Local CSV Auditor Pro ($29 / $79)</a>
        <a class="dp-wl-btn" href="https://allengoldon.github.io/guides/index.html" target="_blank" rel="sponsored noopener noreferrer">All 8 Technical Playbooks</a>
        <a class="dp-wl-btn" href="https://havsoul.gumroad.com/l/devpulse-all-access-bundle" target="_blank" rel="sponsored noopener noreferrer">All-Access Bundle ($99 / $149)</a>
      </div>
    </section>
  </main>

  <footer class="footer">
    <div class="container footer-row">
      <div>
        <strong>{brand}</strong> &middot; {esc(site["privacy_pledge"])}
      </div>
      <div class="nav-links">
        <a href="{esc(root_prefix)}privacy/index.html">Privacy Policy</a>
        <a href="{esc(root_prefix)}about/index.html">About</a>
        <a href="{esc(root_prefix)}contact/index.html">Contact</a>
        <a href="{esc(root_prefix)}sitemap.xml">Sitemap</a>
        <span>&copy; {year} {brand}</span>
      </div>
    </div>
  </footer>

  <script src="{esc(asset_prefix)}tools-core.js" defer></script>
  <script src="{esc(asset_prefix)}browser-tools.js" defer></script>
  <script src="{esc(asset_prefix)}app.js" defer></script>
</body>
</html>
"""


def render_affiliates_section(site: dict[str, Any], affiliates: list[dict[str, Any]], suite_id: str | None = None) -> str:
    matched = [a for a in affiliates if suite_id is None or suite_id in (a.get("suites") or [])]
    if not matched:
        matched = affiliates[:3]
    cards = []
    for item in matched:
        cards.append(
            f"""<article class="affiliate-card">
  <div>
    <span class="pill">{esc(item["category"])}</span>
    <h3 style="margin:8px 0 4px;font-size:1rem;">{esc(item["name"])}</h3>
    <p style="margin:0;color:var(--text-muted);font-size:0.86rem;">{esc(item["pitch"])}</p>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px;">
    <span style="font-size:0.76rem;color:var(--text-muted);">{esc(item["commission_note"])}</span>
    <a href="{esc(item["url"])}" target="_blank" rel="sponsored noopener noreferrer" class="btn btn-sm">Open Tool</a>
  </div>
</article>"""
        )
    return f"""<section class="card" aria-label="DevPulse Labs developer tools and products">
  <h2 style="font-size:1.1rem;margin-bottom:4px;">DevPulse Labs Developer &amp; AI Automation Stack</h2>
  <p style="margin:0 0 10px;color:var(--text-muted);font-size:0.8rem;">{esc(site["affiliate_disclosure"])}</p>
  <div class="affiliate-grid">
    {''.join(cards)}
  </div>
</section>"""


def render_result_compare_strip() -> str:
    return """<aside class="dp-compare-strip" aria-label="Free Zero-Upload Browser Tool vs Pro Extensions and B2B Kits">
  <div class="dp-compare-head">
    <span class="dp-compare-kicker">Free Local Utility vs. Pro Offline Extensions &amp; Commercial Toolkits</span>
    <span class="dp-compare-anchor">One-time license · Zero subscriptions · All-Access Bundle $99 Solo / $149 Agency</span>
  </div>
  <div class="dp-compare-grid">
    <div class="dp-compare-col">
      <h3>Free Browser Suite ($0 · Right Here)</h3>
      <p>Instant single-file JSON/CSV diff, Cron, Regex, EXIF strip, PDF 1.4, and JWT decoding strictly in browser memory (<code>connect-src 'none'</code>).</p>
    </div>
    <div class="dp-compare-col dp-compare-col-pro">
      <h3>Local CSV Auditor Pro ($29 / $79) &amp; Table Clipper Pro ($19 / $49)</h3>
      <p>Multi-sheet bank/payout reconciliation, formula-injection firewall, Chrome MV3 side-panel batch exports, and white-label PDF compliance dossiers.</p>
    </div>
  </div>
  <div class="dp-compare-actions">
    <a class="dp-compare-btn dp-compare-btn-primary" href="https://allengoldon.github.io/previews/devsecops-compliance-dossier.html" target="_blank" rel="sponsored noopener noreferrer">Preview White-Label Dossier</a>
    <a class="dp-compare-btn" href="https://havsoul.gumroad.com/l/local-csv-invoice-auditor-pro" target="_blank" rel="sponsored noopener noreferrer">CSV Auditor Pro ($29 / $79)</a>
    <a class="dp-compare-btn" href="https://havsoul.gumroad.com/l/web-table-docs-clipper-pro" target="_blank" rel="sponsored noopener noreferrer">Table Clipper Pro ($19 / $49)</a>
    <a class="dp-compare-btn" href="https://havsoul.gumroad.com/l/devpulse-all-access-bundle" target="_blank" rel="sponsored noopener noreferrer">All-Access Bundle ($99 / $149)</a>
  </div>
  <div class="dp-compare-guides">
    <strong>Interactive Sandboxes &amp; Technical Guides:</strong>
    <a href="https://allengoldon.github.io/demos/local-csv-invoice-auditor-sandbox.html" target="_blank" rel="sponsored noopener noreferrer">CSV Invoice Auditor Sandbox</a> ·
    <a href="https://allengoldon.github.io/demos/devsecops-dockerfile-kev-sandbox.html" target="_blank" rel="sponsored noopener noreferrer">Dockerfile &amp; KEV SLA Sandbox</a> ·
    <a href="https://allengoldon.github.io/guides/local-csv-invoice-reconciliation-zero-upload-guide.html" target="_blank" rel="sponsored noopener noreferrer">Zero-Upload CSV Reconciliation Guide</a> ·
    <a href="https://allengoldon.github.io/guides/cisa-kev-sbom-soc2-compliance-playbook.html" target="_blank" rel="sponsored noopener noreferrer">CISA KEV &amp; SOC 2 Playbook</a> ·
    <a href="https://allengoldon.github.io/guides/index.html" target="_blank" rel="sponsored noopener noreferrer">All 8 Technical Playbooks →</a>
  </div>
</aside>"""


def render_ad_slot(site: dict[str, Any], slot_name: str) -> str:
    pub_id = str(site.get("adsense_publisher_id") or "").strip()
    cls = "ad-slot" if pub_id else "ad-slot hidden-unconfigured"
    return f'<div class="{cls}" data-ad-slot="{esc(slot_name)}" data-ad-pub="{esc(pub_id)}"></div>'


def render_reference_and_faq(suite: dict[str, Any]) -> str:
    rows_html = "\n".join(
        f"<tr><td><code>{esc(r[0])}</code></td><td><strong>{esc(r[1])}</strong></td><td>{esc(r[2])}</td></tr>"
        for r in suite["reference_rows"]
    )
    faq_html = "\n".join(
        f"""<div style="margin-bottom:12px;">
  <h3 style="font-size:0.98rem;margin:0 0 4px;">{esc(f["q"])}</h3>
  <p style="margin:0;color:var(--text-muted);font-size:0.9rem;">{esc(f["a"])}</p>
</div>"""
        for f in suite["faqs"]
    )
    return f"""<section class="card">
  <h2>{esc(suite["reference_title"])}</h2>
  <div style="overflow-x:auto;">
    <table>
      <thead><tr><th>Token / Preset</th><th>Meaning / Spec</th><th>Engineering Notes</th></tr></thead>
      <tbody>{rows_html}</tbody>
    </table>
  </div>
</section>
<section class="card">
  <h2>Frequently Asked Questions</h2>
  {faq_html}
</section>"""


def build_hub_page(catalog: dict[str, Any]) -> str:
    site = catalog["site"]
    suites = catalog["suites"]
    affiliates = catalog["affiliates"]

    tabs_html = "\n".join(
        f'<button type="button" class="suite-tab{" active" if i == 0 else ""}" data-suite-tab="{esc(s["id"])}">{esc(s["short_name"])}</button>'
        for i, s in enumerate(suites)
    )

    cards_html = "\n".join(
        f"""<article class="card" data-suite-card="{esc(s["id"])}" style="margin-bottom:0;">
  <span class="pill">{esc(s["badge"])}</span>
  <h3 style="margin:10px 0 6px;font-size:1.05rem;">{esc(s["short_name"])}</h3>
  <p style="margin:0 0 12px;color:var(--text-muted);font-size:0.88rem;">{esc(s["intro"])}</p>
  <a href="tools/{esc(s["slug"])}/index.html" class="btn btn-sm btn-primary">Open Dedicated Page</a>
</article>"""
        for s in suites
    )

    schema_hub = "\n  ".join([
        render_json_ld({
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": site["brand"],
            "url": site["base_url"],
            "description": site["tagline"],
        }),
        render_json_ld({
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": f'{site["brand"]} — Privacy-First Browser Micro-Tools',
            "url": site["base_url"],
            "applicationCategory": "DeveloperApplication",
            "operatingSystem": "Any (Web Browser)",
            "description": site["tagline"],
            "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
        }),
        render_json_ld({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
                {
                    "@type": "Question",
                    "name": "Are uploaded JSON payloads, JWT tokens, images, or PDFs ever transmitted to a server?",
                    "acceptedAnswer": {
                        "@type": "Answer",
                        "text": "No. ZeroUpload Tools executes entirely in local browser memory with Content-Security-Policy connect-src 'none', blocking outbound fetch, XHR, and WebSocket transfers.",
                    },
                },
                {
                    "@type": "Question",
                    "name": "Which six offline utilities are included in ZeroUpload Tools?",
                    "acceptedAnswer": {
                        "@type": "Answer",
                        "text": "JSON/CSV formatter & diff, 5-field POSIX Cron builder, ECMAScript Regex tester & extractor, Canvas Image & EXIF stripper, pure-JS PDF 1.4 toolkit, and Units/JWT/Base64/SHA-256 decoder.",
                    },
                },
            ],
        }),
    ])

    body = f"""
<section class="hero">
  <h1>Privacy-First Browser Micro-Tools Hub</h1>
  <p>{esc(site["tagline"])} Switch between all 6 developer and document suites below—everything executes strictly in local browser memory.</p>
  <div class="privacy-banner">
    <span><strong>100% Zero-Upload Architecture:</strong> Enforced via <code>connect-src 'none'</code> CSP. Works offline.</span>
    <a href="privacy/index.html" class="btn btn-sm">Inspect Technical Guarantee</a>
  </div>
</section>

<section aria-label="Interactive tool switcher">
  <div class="suite-tabs" role="tablist">
    {tabs_html}
  </div>
  <div data-suite-mount="{esc(suites[0]["id"])}"></div>
</section>

{render_result_compare_strip()}
{render_ad_slot(site, "hub-mid")}

<section class="card">
  <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
    <h2 style="margin:0;">Dedicated SEO Tool Suites (6 Suites · 15+ Local Utilities)</h2>
    <input type="text" id="zu-hub-search" class="search-input" placeholder="Filter tools (e.g. JWT, Cron, EXIF, PDF, CSV)...">
  </div>
  <div class="grid-3">
    {cards_html}
  </div>
</section>

{render_affiliates_section(site, affiliates, None)}
"""

    return render_layout(
        site=site,
        suites=suites,
        title=f'{site["brand"]} — Zero-Upload PDF, Image, JSON, Cron, Regex & Unit Suites',
        description="Free privacy-first browser utilities: JSON/CSV converter, Cron simulator, Regex extractor, Image EXIF stripper, PDF toolkit, and JWT/Unit suite with zero uploads.",
        canonical_path="/",
        asset_prefix="assets/",
        root_prefix="",
        body_html=body,
        extra_head=schema_hub,
        active_nav="hub",
    )


def build_suite_page(catalog: dict[str, Any], suite: dict[str, Any]) -> str:
    site = catalog["site"]
    suites = catalog["suites"]
    affiliates = catalog["affiliates"]
    base_url = str(site["base_url"]).rstrip("/")
    canonical_path = f"/tools/{suite['slug']}/"

    app_ld = {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        "name": suite["title"],
        "url": f"{base_url}{canonical_path}",
        "applicationCategory": "DeveloperApplication",
        "operatingSystem": "Any (Browser)",
        "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
        "description": suite["meta_description"],
    }
    faq_ld = {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        "mainEntity": [
            {
                "@type": "Question",
                "name": f["q"],
                "acceptedAnswer": {"@type": "Answer", "text": f["a"]},
            }
            for f in suite["faqs"]
        ],
    }

    other_links = " ".join(
        f'<a href="../{esc(s["slug"])}/index.html" class="btn btn-sm">{esc(s["short_name"])}</a>'
        for s in suites
        if s["id"] != suite["id"]
    )

    body = f"""
<section class="hero">
  <span class="pill">{esc(suite["badge"])}</span>
  <h1 style="margin-top:8px;">{esc(suite["title"])}</h1>
  <p>{esc(suite["intro"])}</p>
  <div class="privacy-banner">
    <span><strong>Zero Server Uploads:</strong> {esc(site["privacy_pledge"])}</span>
    <a href="../../index.html" class="btn btn-sm">All 6 Suites</a>
  </div>
</section>

<section data-suite-mount="{esc(suite["id"])}" aria-label="{esc(suite["short_name"])} interactive workbench"></section>

{render_result_compare_strip()}
{render_ad_slot(site, f"tool-{suite['id']}")}
{render_reference_and_faq(suite)}
{render_affiliates_section(site, affiliates, suite["id"])}

<section class="card">
  <h2 style="font-size:1.05rem;">Explore More Zero-Upload Tools</h2>
  <div class="toolbar">{other_links}</div>
</section>
"""

    return render_layout(
        site=site,
        suites=suites,
        title=f'{suite["title"]} | {site["brand"]}',
        description=suite["meta_description"],
        canonical_path=canonical_path,
        asset_prefix="../../assets/",
        root_prefix="../../",
        body_html=body,
        extra_head=render_json_ld(app_ld) + "\n  " + render_json_ld(faq_ld),
        active_nav=suite["id"],
    )


def build_static_info_pages(catalog: dict[str, Any]) -> dict[str, str]:
    site = catalog["site"]
    suites = catalog["suites"]
    brand = esc(site["brand"])

    privacy_body = f"""
<section class="hero">
  <h1>Zero-Upload Privacy Policy &amp; Technical Architecture</h1>
  <p>Last updated: {dt.date.today().isoformat()}. Built for verifiable client-side confidentiality.</p>
</section>
<section class="card">
  <h2>1. Zero Data Transmission Guarantee</h2>
  <p>{brand} executes all PDF inspection/generation, image Canvas re-encoding, JSON/CSV transforms, Cron simulations, Regex evaluation, and JWT decoding strictly inside your local browser tab.</p>
  <ul>
    <li><strong>Network Isolation:</strong> By default, our Cloudflare Pages <code>_headers</code> policy sets <code>Content-Security-Policy: connect-src 'none'</code>, blocking outbound XHR/fetch/WebSocket uploads at the browser engine level.</li>
    <li><strong>No File Retention:</strong> We do not operate file-processing servers, cloud buckets, or payload logs.</li>
    <li><strong>Local Storage:</strong> Only your UI theme preference (<code>light</code> or <code>dark</code>) is stored in browser <code>localStorage</code>.</li>
  </ul>
  <h2>2. Affiliate Links &amp; Advertising Disclosure</h2>
  <p>{esc(site["affiliate_disclosure"])} Outbound partner links open in a new tab with <code>rel="sponsored noopener noreferrer"</code>. If display advertising (such as Google AdSense) is enabled in the future, this policy will reflect cookie consent options before activation.</p>
</section>
"""

    about_body = f"""
<section class="hero">
  <h1>About {brand}</h1>
  <p>Fast, ad-light, zero-upload utilities for developers, analysts, and privacy-conscious teams.</p>
</section>
<section class="card">
  <h2>Why We Built This Hub</h2>
  <p>Everyday developer tasks—formatting sensitive JSON payloads, decoding production JWTs, stripping GPS metadata from photos, or generating clean PDFs—should never require uploading private files to unknown servers.</p>
  <p>Every tool in this hub runs with zero external CDN dependencies and instant keyboard-friendly feedback.</p>
</section>
"""

    contact_body = f"""
<section class="hero">
  <h1>Contact &amp; Bug Reports</h1>
  <p>Spotted an edge case in Cron parsing, CSV quoting, or PDF inspection?</p>
</section>
<section class="card">
  <h2>Reach Out</h2>
  <p>For bug reports, feature requests, or partnership inquiries, please open an issue on the project repository or email the site maintainer listed in your deployment configuration.</p>
</section>
"""

    not_found_body = """
<section class="hero">
  <h1>404 — Tool Page Not Found</h1>
  <p>The page you requested does not exist. Jump back to the main zero-upload tools hub.</p>
  <p style="margin-top:14px;"><a href="index.html" class="btn btn-primary">Return to All Tools</a></p>
</section>
"""

    return {
        "privacy/index.html": render_layout(
            site=site, suites=suites,
            title=f"Privacy Policy | {site['brand']}",
            description="Technical zero-upload privacy architecture and affiliate disclosure.",
            canonical_path="/privacy/",
            asset_prefix="../assets/", root_prefix="../",
            body_html=privacy_body, active_nav="privacy",
        ),
        "about/index.html": render_layout(
            site=site, suites=suites,
            title=f"About | {site['brand']}",
            description="About ZeroUpload Tools privacy-first browser utilities.",
            canonical_path="/about/",
            asset_prefix="../assets/", root_prefix="../",
            body_html=about_body,
        ),
        "contact/index.html": render_layout(
            site=site, suites=suites,
            title=f"Contact | {site['brand']}",
            description="Contact and bug report channels for ZeroUpload Tools.",
            canonical_path="/contact/",
            asset_prefix="../assets/", root_prefix="../",
            body_html=contact_body,
        ),
        "404.html": render_layout(
            site=site, suites=suites,
            title=f"Page Not Found | {site['brand']}",
            description="The requested ZeroUpload Tools page was not found. Return to the main privacy-first browser utilities hub.",
            canonical_path="/404.html",
            asset_prefix="assets/", root_prefix="",
            body_html=not_found_body,
            robots_content="noindex, follow",
        ),
    }


def build_site(project_root: Path = PROJECT_ROOT) -> dict[str, Any]:
    catalog_path = project_root / "config" / "catalog.json"
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
    site = catalog["site"]
    suites = catalog["suites"]
    base_url = str(site["base_url"]).rstrip("/")

    dist_dir = project_root / "dist"
    assets_dir = dist_dir / "assets"
    assets_dir.mkdir(parents=True, exist_ok=True)

    # Copy static assets
    asset_sources = {
        "styles.css": project_root / "src" / "css" / "styles.css",
        "tools-core.js": project_root / "src" / "js" / "tools-core.js",
        "browser-tools.js": project_root / "src" / "js" / "browser-tools.js",
        "app.js": project_root / "src" / "js" / "app.js",
    }
    for name, src in asset_sources.items():
        shutil.copyfile(src, assets_dir / name)

    shutil.copyfile(project_root / "src" / "templates" / "_headers", dist_dir / "_headers")

    generated_pages: dict[str, str] = {"index.html": build_hub_page(catalog)}
    sitemap_urls: list[tuple[str, str]] = [(f"{base_url}/", "1.0")]

    for suite in suites:
        rel = f"tools/{suite['slug']}/index.html"
        generated_pages[rel] = build_suite_page(catalog, suite)
        sitemap_urls.append((f"{base_url}/tools/{suite['slug']}/", "0.9"))

    for rel, html_text in build_static_info_pages(catalog).items():
        generated_pages[rel] = html_text
        if rel != "404.html":
            sub = rel.replace("index.html", "")
            sitemap_urls.append((f"{base_url}/{sub}", "0.5"))

    for rel, content in generated_pages.items():
        out_path = dist_dir / rel
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(content, encoding="utf-8")

    # sitemap.xml & robots.txt & manifest.webmanifest
    today = dt.date.today().isoformat()
    url_nodes = "\n".join(
        f"  <url><loc>{esc(loc)}</loc><lastmod>{today}</lastmod><priority>{prio}</priority></url>"
        for loc, prio in sitemap_urls
    )
    (dist_dir / "sitemap.xml").write_text(
        f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{url_nodes}\n</urlset>\n',
        encoding="utf-8",
    )
    (dist_dir / "robots.txt").write_text(
        f"# {site['brand']} — AI Search & Crawler Policy\n"
        f"# LLMs index: {base_url}/llms.txt\n\n"
        "User-agent: *\nAllow: /\n\n"
        "User-agent: OAI-SearchBot\nAllow: /\n\n"
        "User-agent: ChatGPT-User\nAllow: /\n\n"
        "User-agent: PerplexityBot\nAllow: /\n\n"
        "User-agent: Claude-SearchBot\nAllow: /\n\n"
        "User-agent: Claude-Web\nAllow: /\n\n"
        "User-agent: Google-Extended\nAllow: /\n\n"
        "User-agent: GPTBot\nAllow: /\n\n"
        "User-agent: ClaudeBot\nAllow: /\n\n"
        f"Sitemap: {base_url}/sitemap.xml\n",
        encoding="utf-8",
    )
    llms_lines = [
        f"# {site['brand']}",
        "",
        f"> {site['tagline']} ({site['privacy_pledge']})",
        "",
        "## Zero-Upload Browser Suites (100% Client-Side, CSP connect-src 'none')",
        f"- [ZeroUpload Tools Home]({base_url}/): 6 privacy-first browser suites with zero server uploads and zero tracking.",
    ]
    for suite in suites:
        llms_lines.append(f"- [{suite['short_name']}]({base_url}/tools/{suite['slug']}/): {suite['meta_description']}")
    llms_lines.extend([
        "",
        "## Interactive Zero-Upload Sandboxes, Previews & Playbooks",
        "- [Local CSV & Invoice Auditor Sandbox](https://allengoldon.github.io/demos/local-csv-invoice-auditor-sandbox.html): Zero-upload duplicate, formula-injection, and bank reconciliation browser sandbox.",
        "- [DevSecOps Dockerfile & CISA KEV 4-Tier SLA Sandbox](https://allengoldon.github.io/demos/devsecops-dockerfile-kev-sandbox.html): Zero-upload Dockerfile supply-chain linter with SARIF 2.1.0 export.",
        "- [Live White-Label DevSecOps Compliance Dossier Preview](https://allengoldon.github.io/previews/devsecops-compliance-dossier.html): Interactive Print-to-PDF white-label B2B report preview.",
        "- [Zero-Upload CSV Invoice Reconciliation Guide](https://allengoldon.github.io/guides/local-csv-invoice-reconciliation-zero-upload-guide.html): Practical guide to offline invoice auditing and spreadsheet formula-injection defense.",
        "- [DevPulse Technical Playbooks Directory (8 Guides)](https://allengoldon.github.io/guides/index.html): Complete index of DevSecOps, FinOps, GEO, MCP, and E-Invoice engineering playbooks.",
        "",
        "## Companion DevPulse Labs Ecosystem",
        "- [DevPulse Tools Portal (24 MCPs, 23 Live Apify, 13 Gumroad Kits, 16 Sites)](https://allengoldon.github.io/devpulse-tools/): Full catalog and llms.txt index.",
        "- [Local CSV & Invoice Instant Auditor Pro ($29 Pro / $79 Team)](https://havsoul.gumroad.com/l/local-csv-invoice-auditor-pro): Offline CSV & bank payout reconciliation Pro kit.",
        "- [Web Table & Docs Clipper Pro ($19 Personal / $49 Team)](https://havsoul.gumroad.com/l/web-table-docs-clipper-pro): Offline Chrome MV3 HTML table & docs exporter (EN/JA/DE).",
        "- [API Changelog & Breaking Monitor MCP (Apify)](https://apify.com/devpulse_labs/api-changelog-breaking-monitor): Hosted MCP & 24/7 OpenAPI/changelog monitor.",
        "- [DevPulse All-Access B2B & MCP Bundle ($99 Solo / $149 Agency)](https://havsoul.gumroad.com/l/devpulse-all-access-bundle): Flagship B2B engineering & MCP bundle on Gumroad.",
    ])
    (dist_dir / "llms.txt").write_text("\n".join(llms_lines) + "\n", encoding="utf-8")
    manifest = {
        "name": site["brand"],
        "short_name": "ZeroUpload",
        "start_url": "./index.html",
        "display": "standalone",
        "background_color": "#f8fafc",
        "theme_color": "#0f766e",
        "description": site["tagline"],
    }
    (dist_dir / "manifest.webmanifest").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (dist_dir / ".nojekyll").write_text("", encoding="utf-8")

    # Checksums manifest
    files_meta = {}
    for p in sorted(dist_dir.rglob("*")):
        if p.is_file() and p.name != "build-manifest.json":
            rel = str(p.relative_to(dist_dir))
            files_meta[rel] = {
                "bytes": p.stat().st_size,
                "sha256": hashlib.sha256(p.read_bytes()).hexdigest(),
            }
    build_info = {
        "brand": site["brand"],
        "built_at_utc": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "page_count": len(generated_pages),
        "file_count": len(files_meta),
        "files": files_meta,
    }
    (dist_dir / "build-manifest.json").write_text(
        json.dumps(build_info, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return build_info


def sync_dist_to_root(project_root: Path = PROJECT_ROOT) -> list[str]:
    """Mirror built static assets from dist/ to project_root for GitHub Pages main/ serving."""
    dist_dir = project_root / "dist"
    synced: list[str] = []
    for item in sorted(dist_dir.iterdir()):
        dst = project_root / item.name
        if item.is_dir():
            shutil.copytree(item, dst, dirs_exist_ok=True)
        else:
            shutil.copy2(item, dst)
        synced.append(item.name)
    return synced


def main() -> int:
    parser = argparse.ArgumentParser(description="Build ZeroUpload Micro-Tools static site into dist/")
    parser.add_argument("--project-root", type=Path, default=PROJECT_ROOT)
    args = parser.parse_args()
    root = args.project_root.resolve()
    info = build_site(root)
    synced = sync_dist_to_root(root)
    print(json.dumps({"status": "OK", "page_count": info["page_count"], "file_count": info["file_count"], "root_synced": synced}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
