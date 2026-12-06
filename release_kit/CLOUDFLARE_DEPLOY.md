# Cloudflare Pages `$0/month` Deployment Guide (3 Minutes)

This site compiles to a pure static `dist/` folder with **zero Node.js build steps** and **unlimited free bandwidth** on Cloudflare Pages.

## Option A: Direct Drag-and-Drop Upload (Fastest, No Git Required)

1. Run `python3 -B scripts/build_site.py` (or upload the pre-built `dist/` folder directly).
2. Log in to **Cloudflare Dashboard** → **Workers & Pages** → **Create** → **Pages** → **Direct Upload**.
3. Name the project (e.g. `zeroupload-tools`), drag the `dist/` directory into the upload box, and click **Deploy site**.
4. Verify your live URL (`https://zeroupload-tools.pages.dev`) serves `_headers` (`connect-src 'none'`).

## Option B: GitHub Auto-Deploy

1. Push `track3_web_tools_seo/privacy-micro-tools-hub/` to a public or private GitHub repository.
2. In **Cloudflare Pages** → **Connect to Git**, select the repository:
   - **Build command**: `python3 -B scripts/build_site.py`
   - **Build output directory**: `dist`
3. (Optional) Bind a low-cost custom `.dev` / `.tools` domain (~$10–$12/year) and update `site.base_url` in `config/catalog.json`, then rebuild so `canonical` URLs and `sitemap.xml` match your custom domain.

## Post-Deploy SEO Indexing (2 Minutes)

1. Submit `https://<your-domain>/sitemap.xml` in **Google Search Console** and **Bing Webmaster Tools**.
2. Inspect at least 2 tool URLs (e.g. `/tools/cron-expression-builder/` and `/tools/json-formatter-diff-csv/`) and click **Request Indexing**.
