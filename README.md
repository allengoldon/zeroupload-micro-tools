# ZeroUpload Micro-Tools Hub (`privacy-micro-tools-hub`)

**Privacy-first, zero-upload browser micro-tools suite engineered for `$0/month` static hosting on Cloudflare Pages.**

All 6 suites run 100% locally in browser memory with zero external CDN dependencies and a strict `connect-src 'none'` Content Security Policy in `_headers`.

---

## Included Tool Suites (6 Dedicated SEO Pages + Unified Hub)

1. **JSON & CSV Suite** (`/tools/json-formatter-diff-csv/`): Formatter (2/4 spaces, sorted keys), minifier, exact line/column JSON error locator, JSONPath query (`$.items[*].price`), structural JSON Diff, and RFC-4180 bidirectional JSON ↔ CSV converter.
2. **Cron Builder & Simulator** (`/tools/cron-expression-builder/`): 5-field POSIX/GitHub Actions/Cloudflare Cron parser, plain-English explainer, and deterministic next-10 UTC/local run simulator.
3. **Regex Tester & Extractor** (`/tools/regex-tester-extractor/`): Live highlighting, capture & named groups, zero-length match infinite-loop protection, replace preview, and JS/Python snippets.
4. **Image Compressor & EXIF Stripper** (`/tools/image-compressor-exif-stripper/`): Local HTML5 Canvas re-encoding to WebP/JPEG/PNG (strips GPS/EXIF camera metadata), dimension resizer, and 300 DPI print/aspect-ratio calculator.
5. **Zero-Upload PDF Toolkit** (`/tools/zero-upload-pdf-toolkit/`): Pure-JS PDF 1.4 generator (multi-page Images-to-PDF & Text-to-PDF with byte-exact `xref` tables) + local PDF metadata, encryption, and embedded-URL inspector.
6. **Developer Units, Timestamp, Base64 & JWT Suite** (`/tools/dev-units-jwt-timestamp/`): Decimal (SI) vs Binary (IEC) storage/bandwidth math, Unix epoch ↔ ISO-8601 converter, UTF-8 Base64/Base64URL, WebCrypto SHA-256 & UUID v4, and offline JWT claim decoder.

---

## Local Build & Automated Testing

```bash
# Build static site into dist/ (0 external dependencies, Python 3.9+)
python3 -B scripts/build_site.py

# Run JS core tests (macOS JavaScriptCore) + Python SEO/PDF/link verification suite
python3 -B -m unittest discover -s tests -v
```

## Local Preview

```bash
python3 -m http.server 8080 --directory dist
```

Then open `http://localhost:8080` in any browser.

## Deployment

See [release_kit/CLOUDFLARE_DEPLOY.md](release_kit/CLOUDFLARE_DEPLOY.md) for the 3-minute `$0` Cloudflare Pages deployment steps and [release_kit/ADSENSE_AFFILIATE_SETUP.md](release_kit/ADSENSE_AFFILIATE_SETUP.md) for activating 20%–30% SaaS affiliate links and Google AdSense.
