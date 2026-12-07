# Monetization Activation Checklist (Affiliates + AdSense)

## Phase 1: High-Commission Developer & Privacy Affiliates (20%–30% Recurring)

Before publishing or right after deploying your live URL, configure your product or affiliate links in `config/catalog.json` (`affiliates[]`) and rebuild with `python3 -B scripts/build_site.py`:

1. **DigitalOcean Affiliate / Partner** (25% / $200 credit referral) → attach to `cron`, `regex`, `json` suites.
2. **1Password Developer / Proton Partner** (25%–30% recurring) → attach to `units` (JWT), `pdf`, `image` suites.
3. **ShortPixel / Image CDN** (30% recurring) → attach to `image` suite for users needing bulk API automation.

All partner links are pre-configured with `rel="sponsored noopener noreferrer"` and an explicit FTC disclosure banner.

## Phase 2: Google AdSense Activation (Once Indexed & Receiving Organic Traffic)

1. Ensure your custom domain is connected, `privacy/`, `about/`, `contact/`, and all 6 tool pages are indexed in Google Search Console (typically 2–4 weeks of steady content/traffic).
2. Add your AdSense Publisher ID (`ca-pub-XXXXXXXXXXXXXXXX`) to `config/catalog.json` → `site.adsense_publisher_id`.
3. Update `src/templates/_headers` CSP `script-src` and `connect-src` to permit Google AdSense domains when enabling display ads, and keep tool execution 100% local.
4. Rebuild `dist/` and redeploy to Cloudflare Pages.
