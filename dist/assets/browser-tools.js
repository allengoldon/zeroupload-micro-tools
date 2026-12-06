/**
 * ZeroUpload Micro-Tools Hub · Interactive Browser Workbench Renderer
 * Connects ZeroUploadCore & native Browser APIs (Canvas, WebCrypto, FileReader, Blob)
 * with zero server uploads.
 */
(function (global) {
  "use strict";

  var Core = global.ZeroUploadCore;

  function escapeHtml(str) {
    return String(str === undefined || str === null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 250);
  }

  function copyText(text, btn) {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(String(text || "")).then(function () {
      if (!btn) return;
      var orig = btn.textContent;
      btn.textContent = "Copied!";
      setTimeout(function () { btn.textContent = orig; }, 1200);
    });
  }

  // ---------------------------------------------------------------------------
  // Suite 1: JSON & CSV Workbench
  // ---------------------------------------------------------------------------
  function mountJsonSuite(container) {
    var sampleJson = JSON.stringify({
      service: "checkout-api",
      version: "2.4.0",
      items: [
        { sku: "PRO-100", price: 29, currency: "USD" },
        { sku: "TEAM-500", price: 79, currency: "USD" }
      ],
      limits: { ratePerMin: 120, burst: 30 }
    }, null, 2);

    var sampleRight = JSON.stringify({
      service: "checkout-api",
      version: "2.5.0",
      items: [
        { sku: "PRO-100", price: 29, currency: "USD" },
        { sku: "TEAM-500", price: 89, currency: "USD" }
      ],
      limits: { ratePerMin: 180, timeoutSec: 15 }
    }, null, 2);

    container.innerHTML = [
      '<div class="card">',
      '  <div class="toolbar">',
      '    <button type="button" class="btn btn-primary" data-act="fmt2">Format (2 spaces)</button>',
      '    <button type="button" class="btn" data-act="fmt4">Format (4 spaces)</button>',
      '    <button type="button" class="btn" data-act="sort">Sort Keys</button>',
      '    <button type="button" class="btn" data-act="min">Minify</button>',
      '    <button type="button" class="btn" data-act="to-csv">JSON → CSV</button>',
      '    <button type="button" class="btn" data-act="to-json">CSV → JSON</button>',
      '    <button type="button" class="btn" data-act="sample">Load Sample</button>',
      '    <button type="button" class="btn" data-act="dl-csv">Download CSV</button>',
      '  </div>',
      '  <div class="grid-2">',
      '    <div class="field-group">',
      '      <label for="zu-json-in">Input (JSON or CSV)</label>',
      '      <textarea id="zu-json-in">' + escapeHtml(sampleJson) + '</textarea>',
      '    </div>',
      '    <div class="field-group">',
      '      <label for="zu-json-out">Output</label>',
      '      <textarea id="zu-json-out" readonly></textarea>',
      '    </div>',
      '  </div>',
      '  <div id="zu-json-status" class="status-box">Ready. 100% local in browser memory.</div>',
      '  <div class="grid-2" style="margin-top:12px;">',
      '    <div>',
      '      <label for="zu-jpath">JSONPath Query (e.g. <code>$.items[*].price</code>)</label>',
      '      <div class="toolbar">',
      '        <input type="text" id="zu-jpath" value="$.items[*].price" style="flex:1;">',
      '        <button type="button" class="btn" data-act="query">Run Query</button>',
      '      </div>',
      '      <div id="zu-jpath-out" class="mono-box"></div>',
      '    </div>',
      '    <div>',
      '      <label for="zu-json-diff-right">Structural Diff Target (Compare Input vs Right JSON)</label>',
      '      <textarea id="zu-json-diff-right" style="min-height:110px;">' + escapeHtml(sampleRight) + '</textarea>',
      '      <div class="toolbar"><button type="button" class="btn" data-act="diff">Compare Diff</button></div>',
      '      <div id="zu-diff-out" class="mono-box"></div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join("\n");

    var inEl = container.querySelector("#zu-json-in");
    var outEl = container.querySelector("#zu-json-out");
    var statusEl = container.querySelector("#zu-json-status");
    var jpathEl = container.querySelector("#zu-jpath");
    var jpathOut = container.querySelector("#zu-jpath-out");
    var diffRightEl = container.querySelector("#zu-json-diff-right");
    var diffOut = container.querySelector("#zu-diff-out");

    function runFmt(opts) {
      var res = Core.formatJson(inEl.value, opts);
      if (res.ok) {
        outEl.value = res.output;
        statusEl.className = "status-box ok";
        statusEl.textContent = "Valid JSON (" + res.stats.type + ") · Keys: " + res.stats.keys +
          " · Depth: " + res.stats.maxDepth + " · Output chars: " + res.stats.outputChars;
      } else {
        statusEl.className = "status-box err";
        var locTxt = res.errorLine ? " (line " + res.errorLine + ", col " + res.errorCol + ")" : "";
        statusEl.textContent = "JSON Error" + locTxt + ": " + res.error;
      }
    }

    function runQuery() {
      var res = Core.queryJsonPath(inEl.value, jpathEl.value);
      jpathOut.textContent = res.ok ? res.output : ("Error: " + res.error);
    }

    function runDiff() {
      var res = Core.diffJson(inEl.value, diffRightEl.value);
      if (!res.ok) {
        diffOut.textContent = "Diff Error: " + res.error;
        return;
      }
      if (res.identical) {
        diffOut.textContent = "Objects are structurally identical.";
        return;
      }
      diffOut.innerHTML = res.entries.map(function (e) {
        var valTxt = e.status === "changed"
          ? JSON.stringify(e.leftValue) + " -> " + JSON.stringify(e.rightValue)
          : JSON.stringify(e.status === "added" ? e.rightValue : e.leftValue);
        return '<div><span class="pill ' + e.status + '">' + e.status.toUpperCase() + '</span> <code>' +
          escapeHtml(e.path) + '</code>: ' + escapeHtml(valTxt) + '</div>';
      }).join("");
    }

    container.addEventListener("click", function (ev) {
      var act = ev.target && ev.target.getAttribute("data-act");
      if (!act) return;
      if (act === "fmt2") runFmt({ indent: 2 });
      if (act === "fmt4") runFmt({ indent: 4 });
      if (act === "sort") runFmt({ indent: 2, sortKeys: true });
      if (act === "min") runFmt({ minify: true });
      if (act === "sample") { inEl.value = sampleJson; runFmt({ indent: 2 }); }
      if (act === "to-csv") {
        var cRes = Core.jsonToCsv(inEl.value, ",");
        if (cRes.ok) {
          outEl.value = cRes.csv;
          statusEl.className = "status-box ok";
          statusEl.textContent = "Converted " + cRes.rowCount + " row(s), " + cRes.columns.length + " column(s) to RFC-4180 CSV.";
        } else {
          statusEl.className = "status-box err";
          statusEl.textContent = "CSV Conversion Error: " + cRes.error;
        }
      }
      if (act === "to-json") {
        var jRes = Core.csvToJson(inEl.value, "auto");
        outEl.value = jRes.json;
        statusEl.className = "status-box ok";
        statusEl.textContent = "Parsed " + jRes.rowCount + " CSV row(s) using delimiter '" + jRes.delimiter + "'.";
      }
      if (act === "dl-csv") {
        var content = outEl.value || Core.jsonToCsv(inEl.value, ",").csv;
        downloadBlob(new Blob([content], { type: "text/csv;charset=utf-8" }), "converted-data.csv");
      }
      if (act === "query") runQuery();
      if (act === "diff") runDiff();
    });

    runFmt({ indent: 2 });
    runQuery();
    runDiff();
  }

  // ---------------------------------------------------------------------------
  // Suite 2: Cron Builder & Simulator
  // ---------------------------------------------------------------------------
  function mountCronSuite(container) {
    container.innerHTML = [
      '<div class="card">',
      '  <div class="toolbar">',
      '    <button type="button" class="btn btn-sm" data-cron="*/5 * * * *">Every 5 min</button>',
      '    <button type="button" class="btn btn-sm" data-cron="0 * * * *">Hourly</button>',
      '    <button type="button" class="btn btn-sm" data-cron="30 9 * * 1-5">Weekdays 09:30</button>',
      '    <button type="button" class="btn btn-sm" data-cron="0 0 1 * *">Monthly 1st 00:00</button>',
      '    <button type="button" class="btn btn-sm" data-cron="15 14 1,15 * *">1st &amp; 15th 14:15</button>',
      '  </div>',
      '  <div class="grid-3">',
      '    <div class="field-group">',
      '      <label for="zu-cron-expr">5-Field Cron Expression</label>',
      '      <input type="text" id="zu-cron-expr" value="30 9 * * 1-5">',
      '    </div>',
      '    <div class="field-group">',
      '      <label for="zu-cron-tz">Timezone</label>',
      '      <select id="zu-cron-tz"><option value="UTC">UTC</option><option value="LOCAL">Browser Local Time</option></select>',
      '    </div>',
      '    <div class="field-group">',
      '      <label for="zu-cron-count">Upcoming Runs</label>',
      '      <input type="number" id="zu-cron-count" min="1" max="50" value="10">',
      '    </div>',
      '  </div>',
      '  <div id="zu-cron-desc" class="status-box ok"></div>',
      '  <div class="field-group">',
      '    <label>Next Scheduled Execution Timestamps</label>',
      '    <div id="zu-cron-runs" class="mono-box"></div>',
      '  </div>',
      '</div>'
    ].join("\n");

    var exprEl = container.querySelector("#zu-cron-expr");
    var tzEl = container.querySelector("#zu-cron-tz");
    var cntEl = container.querySelector("#zu-cron-count");
    var descEl = container.querySelector("#zu-cron-desc");
    var runsEl = container.querySelector("#zu-cron-runs");

    function updateCron() {
      var res = Core.getNextCronRuns(exprEl.value, cntEl.value, null, tzEl.value);
      if (!res.ok) {
        descEl.className = "status-box err";
        descEl.textContent = "Invalid Cron: " + res.error;
        runsEl.textContent = "";
        return;
      }
      descEl.className = "status-box ok";
      descEl.textContent = res.description + " (" + res.timezone + ")";
      runsEl.textContent = res.runs.map(function (iso, idx) {
        return (idx + 1) + ". " + iso;
      }).join("\n");
    }

    container.addEventListener("click", function (ev) {
      var preset = ev.target && ev.target.getAttribute("data-cron");
      if (preset) {
        exprEl.value = preset;
        updateCron();
      }
    });
    exprEl.addEventListener("input", updateCron);
    tzEl.addEventListener("change", updateCron);
    cntEl.addEventListener("input", updateCron);
    updateCron();
  }

  // ---------------------------------------------------------------------------
  // Suite 3: Regex Tester & Extractor
  // ---------------------------------------------------------------------------
  function mountRegexSuite(container) {
    var defaultText = "2026-12-06T10:15:00Z INFO user_id=u_8492 ip=192.168.10.24 email=ops@example.com\n" +
      "2026-12-06T10:16:12Z WARN user_id=u_9011 ip=10.0.4.18 email=billing@acme.io";

    container.innerHTML = [
      '<div class="card">',
      '  <div class="toolbar">',
      '    <button type="button" class="btn btn-sm" data-rx="[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}">Email</button>',
      '    <button type="button" class="btn btn-sm" data-rx="\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b">IPv4</button>',
      '    <button type="button" class="btn btn-sm" data-rx="\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}Z">ISO Timestamp</button>',
      '    <button type="button" class="btn btn-sm" data-rx="(?<key>user_id|ip)=([\\w.]+)">Named Group</button>',
      '  </div>',
      '  <div class="grid-2">',
      '    <div class="field-group">',
      '      <label for="zu-rx-pat">Regular Expression Pattern</label>',
      '      <input type="text" id="zu-rx-pat" value="([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\\.[a-zA-Z]{2,})">',
      '    </div>',
      '    <div class="field-group">',
      '      <label for="zu-rx-flags">Flags (g, i, m, s, u)</label>',
      '      <input type="text" id="zu-rx-flags" value="g">',
      '    </div>',
      '  </div>',
      '  <div class="grid-2">',
      '    <div class="field-group">',
      '      <label for="zu-rx-text">Test Text / Log Lines</label>',
      '      <textarea id="zu-rx-text">' + escapeHtml(defaultText) + '</textarea>',
      '    </div>',
      '    <div class="field-group">',
      '      <label for="zu-rx-rep">Optional Replace Template (e.g. <code>$1@[REDACTED]</code>)</label>',
      '      <input type="text" id="zu-rx-rep" value="$1@[REDACTED]">',
      '      <label style="margin-top:10px;">Live Highlight Preview</label>',
      '      <div id="zu-rx-hl" class="mono-box highlight-preview" style="min-height:110px;"></div>',
      '    </div>',
      '  </div>',
      '  <div id="zu-rx-status" class="status-box"></div>',
      '  <div class="grid-2">',
      '    <div><label>Extracted Matches &amp; Capture Groups</label><div id="zu-rx-matches" class="mono-box"></div></div>',
      '    <div><label>Replace Preview &amp; Snippets</label><div id="zu-rx-replace" class="mono-box"></div></div>',
      '  </div>',
      '</div>'
    ].join("\n");

    var patEl = container.querySelector("#zu-rx-pat");
    var flgEl = container.querySelector("#zu-rx-flags");
    var txtEl = container.querySelector("#zu-rx-text");
    var repEl = container.querySelector("#zu-rx-rep");
    var hlEl = container.querySelector("#zu-rx-hl");
    var stEl = container.querySelector("#zu-rx-status");
    var mEl = container.querySelector("#zu-rx-matches");
    var rEl = container.querySelector("#zu-rx-replace");

    function updateRegex() {
      var res = Core.runRegexTest(patEl.value, flgEl.value, txtEl.value, repEl.value);
      if (!res.ok) {
        stEl.className = "status-box err";
        stEl.textContent = "Regex Syntax Error: " + res.error;
        hlEl.textContent = txtEl.value;
        mEl.textContent = "";
        rEl.textContent = "";
        return;
      }
      stEl.className = "status-box ok";
      stEl.textContent = "Matched " + res.matchCount + " occurrence(s) with flags /" + res.flags + "/.";

      var src = txtEl.value;
      var html = "";
      var cursor = 0;
      for (var i = 0; i < res.matches.length; i++) {
        var m = res.matches[i];
        if (m.index < cursor) continue;
        html += escapeHtml(src.slice(cursor, m.index));
        html += "<mark>" + escapeHtml(src.slice(m.index, m.end) || "∅") + "</mark>";
        cursor = m.end;
      }
      html += escapeHtml(src.slice(cursor));
      hlEl.innerHTML = html;

      mEl.textContent = res.matches.length === 0
        ? "No matches."
        : res.matches.slice(0, 100).map(function (item, idx) {
            return "#" + (idx + 1) + " [" + item.index + ":" + item.end + "] " + JSON.stringify(item.match) +
              (item.groups.length ? " | groups=" + JSON.stringify(item.groups) : "") +
              (item.namedGroups ? " | named=" + JSON.stringify(item.namedGroups) : "");
          }).join("\n");

      rEl.textContent = "Replace output:\n" + (res.replaced || "") +
        "\n\nJavaScript: new RegExp(" + JSON.stringify(patEl.value) + ", " + JSON.stringify(res.flags) + ")" +
        "\nPython: re.compile(r" + JSON.stringify(patEl.value) + ")";
    }

    container.addEventListener("click", function (ev) {
      var rx = ev.target && ev.target.getAttribute("data-rx");
      if (rx) { patEl.value = rx; updateRegex(); }
    });
    patEl.addEventListener("input", updateRegex);
    flgEl.addEventListener("input", updateRegex);
    txtEl.addEventListener("input", updateRegex);
    repEl.addEventListener("input", updateRegex);
    updateRegex();
  }

  // ---------------------------------------------------------------------------
  // Suite 4: Image Compressor, Resizer, WebP Converter & EXIF Stripper
  // ---------------------------------------------------------------------------
  function mountImageSuite(container) {
    container.innerHTML = [
      '<div class="card">',
      '  <div class="dropzone" id="zu-img-drop">',
      '    <strong>Select or drop an image (PNG / JPEG / WebP)</strong>',
      '    <p style="margin:6px 0 0;color:var(--text-muted);font-size:0.85rem;">Re-encoded on local HTML5 Canvas to compress &amp; strip GPS/EXIF metadata. Zero upload.</p>',
      '    <input type="file" id="zu-img-file" accept="image/*" style="margin-top:10px;max-width:300px;">',
      '  </div>',
      '  <div class="grid-3" style="margin-top:14px;">',
      '    <div class="field-group">',
      '      <label for="zu-img-fmt">Output Format</label>',
      '      <select id="zu-img-fmt"><option value="image/webp">WebP (Smallest Web)</option><option value="image/jpeg">JPEG (Photo)</option><option value="image/png">PNG (Lossless)</option></select>',
      '    </div>',
      '    <div class="field-group">',
      '      <label for="zu-img-qual">Quality (0.10 - 1.00)</label>',
      '      <input type="number" id="zu-img-qual" min="0.1" max="1" step="0.05" value="0.82">',
      '    </div>',
      '    <div class="field-group">',
      '      <label for="zu-img-maxw">Max Width px (0 = keep original)</label>',
      '      <input type="number" id="zu-img-maxw" min="0" value="0">',
      '    </div>',
      '  </div>',
      '  <div class="toolbar">',
      '    <button type="button" class="btn btn-primary" id="zu-img-run">Compress &amp; Strip EXIF</button>',
      '    <button type="button" class="btn" id="zu-img-dl" disabled>Download Processed Image</button>',
      '  </div>',
      '  <div id="zu-img-status" class="status-box">Select any local image file to inspect dimensions and strip metadata.</div>',
      '  <hr style="border:none;border-top:1px solid var(--border);margin:16px 0;">',
      '  <h3>Aspect Ratio &amp; 300 DPI Print Calculator</h3>',
      '  <div class="grid-3">',
      '    <div><label for="zu-im-w">Width (px)</label><input type="number" id="zu-im-w" value="1920"></div>',
      '    <div><label for="zu-im-h">Height (px)</label><input type="number" id="zu-im-h" value="1080"></div>',
      '    <div><label for="zu-im-tw">Target Width (px)</label><input type="number" id="zu-im-tw" value="1200"></div>',
      '  </div>',
      '  <div id="zu-im-calc" class="mono-box" style="margin-top:10px;"></div>',
      '</div>'
    ].join("\n");

    var fileEl = container.querySelector("#zu-img-file");
    var fmtEl = container.querySelector("#zu-img-fmt");
    var qualEl = container.querySelector("#zu-img-qual");
    var maxwEl = container.querySelector("#zu-img-maxw");
    var runBtn = container.querySelector("#zu-img-run");
    var dlBtn = container.querySelector("#zu-img-dl");
    var statusEl = container.querySelector("#zu-img-status");
    var loadedFile = null;
    var lastBlob = null;
    var lastName = "cleaned-image.webp";

    fileEl.addEventListener("change", function () {
      loadedFile = fileEl.files && fileEl.files[0] ? fileEl.files[0] : null;
      if (loadedFile) {
        statusEl.className = "status-box";
        statusEl.textContent = "Loaded locally: " + loadedFile.name + " (" + (loadedFile.size / 1024).toFixed(1) + " KB). Click Compress & Strip EXIF.";
      }
    });

    runBtn.addEventListener("click", function () {
      if (!loadedFile) {
        statusEl.className = "status-box warn";
        statusEl.textContent = "Please choose a local image file first.";
        return;
      }
      var img = new Image();
      var objUrl = URL.createObjectURL(loadedFile);
      img.onload = function () {
        URL.revokeObjectURL(objUrl);
        var maxW = parseInt(maxwEl.value, 10) || 0;
        var outW = img.naturalWidth;
        var outH = img.naturalHeight;
        if (maxW > 0 && outW > maxW) {
          outH = Math.max(1, Math.round((outH * maxW) / outW));
          outW = maxW;
        }
        var canvas = document.createElement("canvas");
        canvas.width = outW;
        canvas.height = outH;
        var ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, outW, outH);
        var mime = fmtEl.value;
        var q = Math.min(1, Math.max(0.1, parseFloat(qualEl.value) || 0.82));
        canvas.toBlob(function (blob) {
          if (!blob) {
            statusEl.className = "status-box err";
            statusEl.textContent = "Browser could not encode format " + mime + ".";
            return;
          }
          lastBlob = blob;
          var ext = mime.split("/")[1];
          lastName = loadedFile.name.replace(/\.[^.]+$/, "") + "-clean." + ext;
          dlBtn.disabled = false;
          var pct = loadedFile.size > 0 ? Math.round((1 - blob.size / loadedFile.size) * 100) : 0;
          statusEl.className = "status-box ok";
          statusEl.textContent = "Done! " + outW + "x" + outH + " px · Original: " +
            (loadedFile.size / 1024).toFixed(1) + " KB -> Clean (EXIF stripped): " +
            (blob.size / 1024).toFixed(1) + " KB (" + pct + "% delta).";
        }, mime, q);
      };
      img.onerror = function () {
        URL.revokeObjectURL(objUrl);
        statusEl.className = "status-box err";
        statusEl.textContent = "Failed to decode image in browser.";
      };
      img.src = objUrl;
    });

    dlBtn.addEventListener("click", function () {
      if (lastBlob) downloadBlob(lastBlob, lastName);
    });

    var wEl = container.querySelector("#zu-im-w");
    var hEl = container.querySelector("#zu-im-h");
    var twEl = container.querySelector("#zu-im-tw");
    var calcEl = container.querySelector("#zu-im-calc");

    function updateMetrics() {
      var m = Core.computeImageMetrics(wEl.value, hEl.value, twEl.value, 300);
      calcEl.textContent = m.ok
        ? "Aspect Ratio: " + m.aspectRatio + " | Megapixels: " + m.megapixels +
          " MP | Scaled: " + m.scaledWidth + "x" + m.scaledHeight +
          " px | 300 DPI Print: " + m.printInches.width + "\" x " + m.printInches.height + "\""
        : ("Error: " + m.error);
    }
    wEl.addEventListener("input", updateMetrics);
    hEl.addEventListener("input", updateMetrics);
    twEl.addEventListener("input", updateMetrics);
    updateMetrics();
  }

  // ---------------------------------------------------------------------------
  // Suite 5: Zero-Upload PDF Toolkit (Images/Text to PDF + Local Inspector)
  // ---------------------------------------------------------------------------
  function mountPdfSuite(container) {
    container.innerHTML = [
      '<div class="card">',
      '  <div class="grid-2">',
      '    <div>',
      '      <h3>1. Local PDF Metadata &amp; Link Inspector</h3>',
      '      <p style="color:var(--text-muted);font-size:0.86rem;">Read PDF version, page count, encryption, Info tags, and embedded URLs offline.</p>',
      '      <input type="file" id="zu-pdf-in" accept="application/pdf,.pdf">',
      '      <div id="zu-pdf-inspect" class="mono-box" style="margin-top:10px;min-height:140px;">Choose a local .pdf file or generate one on the right to inspect.</div>',
      '    </div>',
      '    <div>',
      '      <h3>2. Zero-Upload Images / Text → PDF Builder</h3>',
      '      <div class="field-group">',
      '        <label for="zu-pdf-size">Page Size</label>',
      '        <select id="zu-pdf-size"><option value="A4">A4 (595 x 842 pt)</option><option value="LETTER">US Letter (612 x 792 pt)</option><option value="FIT">Fit to Image</option></select>',
      '      </div>',
      '      <div class="field-group">',
      '        <label for="zu-pdf-imgs">Option A: Select Local Images (PNG / JPEG / WebP)</label>',
      '        <input type="file" id="zu-pdf-imgs" accept="image/*" multiple>',
      '      </div>',
      '      <div class="field-group">',
      '        <label for="zu-pdf-text">Option B: Quick Text Note → Clean PDF (separate pages with <code>---</code>)</label>',
      '        <textarea id="zu-pdf-text" style="min-height:95px;">ZeroUpload PDF Export\nGenerated 100% locally in your browser.\n---\nPage 2: Confidential Notes Stay On Device.</textarea>',
      '      </div>',
      '      <div class="toolbar">',
      '        <button type="button" class="btn btn-primary" id="zu-pdf-build-imgs">Build Images PDF</button>',
      '        <button type="button" class="btn" id="zu-pdf-build-txt">Build Text PDF</button>',
      '      </div>',
      '      <div id="zu-pdf-build-status" class="status-box">Ready. Generated PDFs are assembled as local Uint8Array blobs.</div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join("\n");

    var pdfIn = container.querySelector("#zu-pdf-in");
    var inspectOut = container.querySelector("#zu-pdf-inspect");
    var sizeEl = container.querySelector("#zu-pdf-size");
    var imgsEl = container.querySelector("#zu-pdf-imgs");
    var txtEl = container.querySelector("#zu-pdf-text");
    var buildStatus = container.querySelector("#zu-pdf-build-status");

    function renderInspection(bytes, label) {
      var info = Core.inspectPdfBytes(bytes);
      if (!info.ok) {
        inspectOut.textContent = "Inspection Error: " + info.error;
        return;
      }
      inspectOut.textContent = [
        "File: " + label,
        "PDF Version: " + info.pdfVersion + " | Valid xref/EOF: " + info.hasXref,
        "Size: " + info.byteSize + " bytes | Pages: " + info.pageCount + " | Encrypted: " + info.encrypted,
        "Metadata: " + JSON.stringify(info.metadata, null, 2),
        "URLs in streams (" + info.urlsFound.length + "): " + (info.urlsFound.join(", ") || "none")
      ].join("\n");
    }

    pdfIn.addEventListener("change", function () {
      var f = pdfIn.files && pdfIn.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        renderInspection(new Uint8Array(reader.result), f.name);
      };
      reader.readAsArrayBuffer(f);
    });

    container.querySelector("#zu-pdf-build-txt").addEventListener("click", function () {
      var pages = txtEl.value.split(/\n---\n/);
      var pdfBytes = Core.buildSimpleTextPdf(pages);
      renderInspection(pdfBytes, "local-notes.pdf");
      downloadBlob(new Blob([pdfBytes], { type: "application/pdf" }), "local-notes.pdf");
      buildStatus.className = "status-box ok";
      buildStatus.textContent = "Generated " + pages.length + "-page Text PDF (" + pdfBytes.length + " bytes).";
    });

    container.querySelector("#zu-pdf-build-imgs").addEventListener("click", function () {
      var files = imgsEl.files;
      if (!files || files.length === 0) {
        buildStatus.className = "status-box warn";
        buildStatus.textContent = "Select one or more local images first.";
        return;
      }
      var tasks = [];
      for (var i = 0; i < files.length; i++) {
        tasks.push(fileToJpegPayload(files[i]));
      }
      Promise.all(tasks).then(function (frames) {
        var pdfBytes = Core.buildImagesPdf(frames, { pageSize: sizeEl.value });
        renderInspection(pdfBytes, "images-bundle.pdf");
        downloadBlob(new Blob([pdfBytes], { type: "application/pdf" }), "images-bundle.pdf");
        buildStatus.className = "status-box ok";
        buildStatus.textContent = "Generated " + frames.length + "-page Image PDF (" + pdfBytes.length + " bytes).";
      }).catch(function (err) {
        buildStatus.className = "status-box err";
        buildStatus.textContent = "PDF Build Error: " + err.message;
      });
    });
  }

  function fileToJpegPayload(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        URL.revokeObjectURL(url);
        var canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        var ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(function (blob) {
          if (!blob) return reject(new Error("Canvas JPEG export failed"));
          var reader = new FileReader();
          reader.onload = function () {
            resolve({
              width: canvas.width,
              height: canvas.height,
              bytes: new Uint8Array(reader.result)
            });
          };
          reader.readAsArrayBuffer(blob);
        }, "image/jpeg", 0.88);
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("Could not decode image " + file.name));
      };
      img.src = url;
    });
  }

  // ---------------------------------------------------------------------------
  // Suite 6: Developer Units, Unix Timestamp, Base64, JWT & WebCrypto Hash/UUID
  // ---------------------------------------------------------------------------
  function mountUnitsSuite(container) {
    var sampleJwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9." +
      "eyJzdWIiOiJ1c2VyXzQyIiwicm9sZSI6ImFkbWluIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjE5MDAwMDAwMDB9." +
      "demo_signature";

    container.innerHTML = [
      '<div class="card">',
      '  <div class="grid-2">',
      '    <div>',
      '      <h3>Storage &amp; Bandwidth Units (SI vs IEC)</h3>',
      '      <div class="toolbar">',
      '        <input type="number" id="zu-u-val" value="5" style="max-width:140px;">',
      '        <select id="zu-u-unit" style="max-width:120px;"><option>GB</option><option>GiB</option><option>MB</option><option>MiB</option><option>TB</option><option>TiB</option><option>KB</option><option>B</option></select>',
      '      </div>',
      '      <div id="zu-u-out" class="mono-box"></div>',
      '    </div>',
      '    <div>',
      '      <h3>Unix Timestamp &lt;-&gt; ISO-8601</h3>',
      '      <div class="toolbar">',
      '        <input type="text" id="zu-ts-in" value="1765012426" style="flex:1;">',
      '        <button type="button" class="btn btn-sm" id="zu-ts-now">Now</button>',
      '      </div>',
      '      <div id="zu-ts-out" class="mono-box"></div>',
      '    </div>',
      '  </div>',
      '  <hr style="border:none;border-top:1px solid var(--border);margin:16px 0;">',
      '  <div class="grid-2">',
      '    <div>',
      '      <h3>UTF-8 Base64 &amp; Local SHA-256 / UUID v4</h3>',
      '      <textarea id="zu-b64-in" style="min-height:95px;">Hello ZeroUpload 🚀</textarea>',
      '      <div class="toolbar">',
      '        <button type="button" class="btn btn-sm" data-b64="enc">Encode Base64</button>',
      '        <button type="button" class="btn btn-sm" data-b64="encurl">Base64URL</button>',
      '        <button type="button" class="btn btn-sm" data-b64="dec">Decode</button>',
      '        <button type="button" class="btn btn-sm" data-b64="sha">SHA-256</button>',
      '        <button type="button" class="btn btn-sm" data-b64="uuid">UUID v4</button>',
      '      </div>',
      '      <div id="zu-b64-out" class="mono-box"></div>',
      '    </div>',
      '    <div>',
      '      <h3>Offline JWT Header &amp; Payload Inspector</h3>',
      '      <textarea id="zu-jwt-in" style="min-height:95px;">' + escapeHtml(sampleJwt) + '</textarea>',
      '      <div id="zu-jwt-out" class="mono-box" style="margin-top:8px;"></div>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join("\n");

    var uVal = container.querySelector("#zu-u-val");
    var uUnit = container.querySelector("#zu-u-unit");
    var uOut = container.querySelector("#zu-u-out");
    function updateStorage() {
      var res = Core.convertStorageUnits(uVal.value, uUnit.value);
      if (!res.ok) { uOut.textContent = res.error; return; }
      uOut.textContent = JSON.stringify(res.units, null, 2) +
        "\nTransfer time: 100Mbps=" + res.transferSeconds["100Mbps"] + "s, 1Gbps=" + res.transferSeconds["1Gbps"] + "s";
    }
    uVal.addEventListener("input", updateStorage);
    uUnit.addEventListener("change", updateStorage);
    updateStorage();

    var tsIn = container.querySelector("#zu-ts-in");
    var tsOut = container.querySelector("#zu-ts-out");
    function updateTs() {
      var res = Core.convertTimestamp(tsIn.value);
      tsOut.textContent = res.ok ? JSON.stringify(res, null, 2) : ("Error: " + res.error);
    }
    container.querySelector("#zu-ts-now").addEventListener("click", function () {
      tsIn.value = String(Math.floor(Date.now() / 1000));
      updateTs();
    });
    tsIn.addEventListener("input", updateTs);
    updateTs();

    var b64In = container.querySelector("#zu-b64-in");
    var b64Out = container.querySelector("#zu-b64-out");
    container.addEventListener("click", function (ev) {
      var act = ev.target && ev.target.getAttribute("data-b64");
      if (!act) return;
      if (act === "enc") b64Out.textContent = Core.encodeBase64Utf8(b64In.value, false);
      if (act === "encurl") b64Out.textContent = Core.encodeBase64Utf8(b64In.value, true);
      if (act === "dec") {
        var d = Core.decodeBase64Utf8(b64In.value);
        b64Out.textContent = d.ok ? d.output : ("Error: " + d.error);
      }
      if (act === "uuid") {
        if (global.crypto && global.crypto.randomUUID) {
          b64Out.textContent = "UUID v4: " + global.crypto.randomUUID();
        } else {
          b64Out.textContent = "WebCrypto randomUUID unavailable in this context.";
        }
      }
      if (act === "sha") {
        if (global.crypto && global.crypto.subtle) {
          var bytes = new TextEncoder().encode(b64In.value);
          global.crypto.subtle.digest("SHA-256", bytes).then(function (buf) {
            var arr = Array.prototype.slice.call(new Uint8Array(buf));
            var hex = arr.map(function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
            b64Out.textContent = "SHA-256: " + hex;
          });
        } else {
          b64Out.textContent = "WebCrypto subtle.digest requires HTTPS or localhost.";
        }
      }
    });

    var jwtIn = container.querySelector("#zu-jwt-in");
    var jwtOut = container.querySelector("#zu-jwt-out");
    function updateJwt() {
      var res = Core.decodeJwt(jwtIn.value);
      jwtOut.textContent = res.ok ? JSON.stringify(res, null, 2) : ("Error: " + res.error);
    }
    jwtIn.addEventListener("input", updateJwt);
    updateJwt();
  }

  var MOUNT_MAP = {
    json: mountJsonSuite,
    cron: mountCronSuite,
    regex: mountRegexSuite,
    image: mountImageSuite,
    pdf: mountPdfSuite,
    units: mountUnitsSuite
  };

  function mountSuite(suiteId, container) {
    var fn = MOUNT_MAP[suiteId];
    if (fn && container) {
      fn(container);
    }
  }

  global.ZeroUploadWorkbench = {
    mountSuite: mountSuite,
    copyText: copyText
  };
})(typeof window !== "undefined" ? window : globalThis);
