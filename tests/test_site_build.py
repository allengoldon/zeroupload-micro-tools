"""Automated unit & SEO/build verification suite for ZeroUpload Micro-Tools Hub."""

from __future__ import annotations

import json
import re
import subprocess
import sys
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import build_site  # noqa: E402

JSC_BIN = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc")


def _run_js(script_files: list[str], eval_code: str | None = None) -> subprocess.CompletedProcess[str]:
    if JSC_BIN.is_file():
        cmd = [str(JSC_BIN), *script_files]
        if eval_code is not None:
            cmd.extend(["-e", eval_code])
        return subprocess.run(cmd, cwd=str(PROJECT_ROOT), capture_output=True, text=True, timeout=15, check=False)

    node_bin = subprocess.run(["which", "node"], capture_output=True, text=True, check=False).stdout.strip()
    if not node_bin:
        raise RuntimeError("Neither macOS jsc nor node is available to run JS core tests")

    # Combine files and polyfill jsc print() for Node.js CI runners
    loader = "globalThis.print = console.log;\n"
    for sf in script_files:
        loader += f"require({json.dumps(str((PROJECT_ROOT / sf).resolve()))});\n"
    if eval_code is not None:
        loader += eval_code + "\n"
    return subprocess.run([node_bin, "-e", loader], cwd=str(PROJECT_ROOT), capture_output=True, text=True, timeout=15, check=False)


class TestPrivacyMicroToolsHub(unittest.TestCase):
    def test_js_core_suite_in_jsc(self) -> None:
        proc = _run_js(["src/js/tools-core.js", "tests/test_tools_core.js"])
        self.assertEqual(proc.returncode, 0, msg=f"JS runner failed:\nSTDOUT:\n{proc.stdout}\nSTDERR:\n{proc.stderr}")
        self.assertIn("ALL_JS_TESTS_PASSED=5", proc.stdout)

    def test_js_pdf_xref_byte_offsets_are_exact(self) -> None:
        js_expr = (
            "var b = ZeroUploadCore.buildSimpleTextPdf(['Line A', 'Line B']);"
            "var out = []; for (var i=0;i<b.length;i++) out.push(b[i]);"
            "print(JSON.stringify(out));"
        )
        proc = _run_js(["src/js/tools-core.js"], eval_code=js_expr)
        self.assertEqual(proc.returncode, 0, msg=proc.stderr)
        pdf_bytes = bytes(json.loads(proc.stdout.strip()))
        self.assertTrue(pdf_bytes.startswith(b"%PDF-1.4\n"))
        self.assertTrue(pdf_bytes.endswith(b"%%EOF\n"))

        # Verify every xref entry offset actually lands on "<id> 0 obj"
        xref_pos = pdf_bytes.index(b"xref\n")
        startxref_m = re.search(rb"startxref\n(\d+)\n%%EOF", pdf_bytes)
        self.assertIsNotNone(startxref_m)
        self.assertEqual(int(startxref_m.group(1)), xref_pos)

        entries = re.findall(rb"(\d{10}) 00000 n ", pdf_bytes[xref_pos:])
        self.assertGreaterEqual(len(entries), 7)
        for idx, raw_off in enumerate(entries, start=1):
            off = int(raw_off)
            expected_prefix = f"{idx} 0 obj\n".encode("ascii")
            self.assertEqual(pdf_bytes[off : off + len(expected_prefix)], expected_prefix)

    def test_static_site_build_seo_links_and_privacy_headers(self) -> None:
        info = build_site.build_site(PROJECT_ROOT)
        self.assertEqual(info["page_count"], 11)

        dist = PROJECT_ROOT / "dist"
        for required in (
            "index.html",
            "404.html",
            "sitemap.xml",
            "robots.txt",
            "llms.txt",
            "_headers",
            "manifest.webmanifest",
            "build-manifest.json",
            "assets/styles.css",
            "assets/tools-core.js",
            "assets/browser-tools.js",
            "assets/app.js",
            "privacy/index.html",
            "about/index.html",
            "contact/index.html",
            ".nojekyll",
        ):
            self.assertTrue((dist / required).is_file(), msg=f"Missing built file: {required}")

        catalog_raw = (PROJECT_ROOT / "config" / "catalog.json").read_text(encoding="utf-8")
        self.assertNotIn("YOUR_REF_CODE", catalog_raw)

        manifest_data = json.loads((dist / "manifest.webmanifest").read_text(encoding="utf-8"))
        self.assertFalse(str(manifest_data["start_url"]).startswith("/"))

        headers_txt = (dist / "_headers").read_text(encoding="utf-8")
        self.assertIn("connect-src 'none'", headers_txt)
        self.assertIn("X-Content-Type-Options: nosniff", headers_txt)

        catalog = json.loads((PROJECT_ROOT / "config" / "catalog.json").read_text(encoding="utf-8"))
        titles: set[str] = set()
        html_files = sorted(dist.rglob("*.html"))
        self.assertEqual(len(html_files), 11)

        for html_path in html_files:
            content = html_path.read_text(encoding="utf-8")
            self.assertNotIn("YOUR_REF_CODE", content, msg=f"Placeholder found in {html_path}")
            title_m = re.search(r"<title>(.*?)</title>", content)
            self.assertIsNotNone(title_m, msg=f"Missing <title> in {html_path}")
            self.assertNotIn(title_m.group(1), titles, msg=f"Duplicate title in {html_path}")
            titles.add(title_m.group(1))

            self.assertRegex(content, r'<meta name="description" content="[^"]{20,}"')
            # Zero external CDN scripts/stylesheets allowed (canonical link is expected)
            for ext_script in re.findall(r'<script[^>]+src="https?://[^"]+"', content):
                self.fail(f"Forbidden external CDN script in {html_path}: {ext_script}")
            for ext_css in re.findall(r'<link[^>]+rel="stylesheet"[^>]+href="https?://[^"]+"', content):
                self.fail(f"Forbidden external CDN stylesheet in {html_path}: {ext_css}")

            # Validate every embedded JSON-LD block parses cleanly
            for ld_raw in re.findall(r'<script type="application/ld\+json">(.*?)</script>', content, flags=re.S):
                parsed_ld = json.loads(ld_raw)
                self.assertIn("@context", parsed_ld)

            # Verify all local href/src paths are relative (no leading '/') and resolve on disk
            for ref in re.findall(r'(?:href|src)="([^"#?]+)"', content):
                if ref.startswith("http://") or ref.startswith("https://"):
                    continue
                self.assertFalse(ref.startswith("/"), msg=f"Non-relative root path {ref} in {html_path}")
                target = (html_path.parent / ref).resolve()
                self.assertTrue(target.exists(), msg=f"Broken relative link {ref} in {html_path}")

            # Verify affiliate outbound links carry rel="sponsored noopener noreferrer"
            for anchor in re.findall(r'<a\b[^>]*href="https?://[^"]+"[^>]*>', content):
                self.assertIn('rel="sponsored noopener noreferrer"', anchor, msg=f"Missing sponsored rel on {anchor}")

        index_html = (dist / "index.html").read_text(encoding="utf-8")
        for expected_url in (
            "https://apify.com/devpulse_labs/api-changelog-breaking-monitor",
            "https://apify.com/devpulse_labs/rd-topic-radar-mcp",
            "https://apify.com/devpulse_labs/global-tender-radar-mcp",
            "https://github.com/allengoldon/ai-site-seo-llms-audit-mcp",
            "https://allengoldon.github.io/jp-de-freelance-tools/",
        ):
            self.assertIn(expected_url, index_html)

        sitemap_txt = (dist / "sitemap.xml").read_text(encoding="utf-8")
        for suite in catalog["suites"]:
            slug = suite["slug"]
            self.assertTrue((dist / "tools" / slug / "index.html").is_file())
            self.assertIn(f"/tools/{slug}/", sitemap_txt)


if __name__ == "__main__":
    unittest.main()
