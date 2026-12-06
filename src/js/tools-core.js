/**
 * ZeroUpload Micro-Tools Hub · Pure Deterministic Core Engine
 * Runs 100% locally in Browser, Web Workers, or JavaScriptCore (jsc) with zero dependencies.
 */
(function (root) {
  "use strict";

  // ---------------------------------------------------------------------------
  // 1. JSON, Path Query, Structural Diff & RFC-4180 CSV Converter
  // ---------------------------------------------------------------------------

  function computeJsonStats(value, depth) {
    var d = depth || 0;
    if (value === null || typeof value !== "object") {
      return { keys: 0, nodes: 1, maxDepth: d };
    }
    var keys = 0;
    var nodes = 1;
    var maxDepth = d;
    if (Array.isArray(value)) {
      for (var i = 0; i < value.length; i++) {
        var childArr = computeJsonStats(value[i], d + 1);
        keys += childArr.keys;
        nodes += childArr.nodes;
        if (childArr.maxDepth > maxDepth) maxDepth = childArr.maxDepth;
      }
    } else {
      var objKeys = Object.keys(value);
      keys += objKeys.length;
      for (var j = 0; j < objKeys.length; j++) {
        var childObj = computeJsonStats(value[objKeys[j]], d + 1);
        keys += childObj.keys;
        nodes += childObj.nodes;
        if (childObj.maxDepth > maxDepth) maxDepth = childObj.maxDepth;
      }
    }
    return { keys: keys, nodes: nodes, maxDepth: maxDepth };
  }

  function sortObjectDeep(value) {
    if (Array.isArray(value)) {
      return value.map(sortObjectDeep);
    }
    if (value !== null && typeof value === "object") {
      var sorted = {};
      var keys = Object.keys(value).sort();
      for (var i = 0; i < keys.length; i++) {
        sorted[keys[i]] = sortObjectDeep(value[keys[i]]);
      }
      return sorted;
    }
    return value;
  }

  function extractJsonErrorLocation(errMsg, raw) {
    var msg = String(errMsg || "Invalid JSON");
    var posMatch = msg.match(/position\s+(\d+)/i);
    if (posMatch) {
      var pos = parseInt(posMatch[1], 10);
      var prefix = raw.slice(0, pos);
      var lines = prefix.split(/\r?\n/);
      return { line: lines.length, col: lines[lines.length - 1].length + 1 };
    }
    var lineColMatch = msg.match(/line\s+(\d+)\s+column\s+(\d+)/i);
    if (lineColMatch) {
      return {
        line: parseInt(lineColMatch[1], 10),
        col: parseInt(lineColMatch[2], 10)
      };
    }
    return { line: null, col: null };
  }

  function formatJson(raw, options) {
    var opts = options || {};
    var text = String(raw || "");
    var indent = opts.indent !== undefined ? opts.indent : 2;
    var sortKeys = Boolean(opts.sortKeys);
    var minify = Boolean(opts.minify);

    try {
      var parsed = JSON.parse(text);
      var target = sortKeys ? sortObjectDeep(parsed) : parsed;
      var output = minify ? JSON.stringify(target) : JSON.stringify(target, null, indent);
      var stats = computeJsonStats(parsed, 0);
      return {
        ok: true,
        output: output,
        stats: {
          type: Array.isArray(parsed) ? "array" : (parsed === null ? "null" : typeof parsed),
          keys: stats.keys,
          nodes: stats.nodes,
          maxDepth: stats.maxDepth,
          inputChars: text.length,
          outputChars: output.length
        },
        error: null,
        errorLine: null,
        errorCol: null
      };
    } catch (err) {
      var loc = extractJsonErrorLocation(err.message, text);
      return {
        ok: false,
        output: "",
        stats: null,
        error: err.message,
        errorLine: loc.line,
        errorCol: loc.col
      };
    }
  }

  function parseJsonPathTokens(pathStr) {
    var s = String(pathStr || "").trim();
    if (!s || s === "$") return [];
    if (s.charAt(0) === "$") s = s.slice(1);
    if (s.charAt(0) === ".") s = s.slice(1);

    var tokens = [];
    var re = /([^.\[\]]+)|\[(\*|\d+|"[^"]*"|'[^']*')\]/g;
    var match;
    while ((match = re.exec(s)) !== null) {
      if (match[1] !== undefined) {
        tokens.push(match[1]);
      } else if (match[2] !== undefined) {
        var inner = match[2];
        if (inner === "*") {
          tokens.push("*");
        } else if (/^\d+$/.test(inner)) {
          tokens.push(parseInt(inner, 10));
        } else {
          tokens.push(inner.slice(1, -1));
        }
      }
    }
    return tokens;
  }

  function queryJsonPath(raw, pathStr) {
    try {
      var data = typeof raw === "string" ? JSON.parse(raw) : raw;
      var tokens = parseJsonPathTokens(pathStr);
      var current = [data];

      for (var i = 0; i < tokens.length; i++) {
        var tok = tokens[i];
        var next = [];
        for (var j = 0; j < current.length; j++) {
          var node = current[j];
          if (node === null || typeof node !== "object") continue;
          if (tok === "*") {
            if (Array.isArray(node)) {
              for (var k = 0; k < node.length; k++) next.push(node[k]);
            } else {
              var ks = Object.keys(node);
              for (var m = 0; m < ks.length; m++) next.push(node[ks[m]]);
            }
          } else if (typeof tok === "number" && Array.isArray(node)) {
            if (tok >= 0 && tok < node.length) next.push(node[tok]);
          } else if (Object.prototype.hasOwnProperty.call(node, String(tok))) {
            next.push(node[String(tok)]);
          }
        }
        current = next;
      }

      var resultValue = current.length === 0 ? undefined : (current.length === 1 && String(pathStr).indexOf("[*]") === -1 ? current[0] : current);
      return {
        ok: true,
        count: current.length,
        value: resultValue,
        output: resultValue === undefined ? "undefined (no match)" : JSON.stringify(resultValue, null, 2),
        error: null
      };
    } catch (err) {
      return { ok: false, count: 0, value: undefined, output: "", error: err.message };
    }
  }

  function isPlainObject(v) {
    return v !== null && typeof v === "object" && !Array.isArray(v);
  }

  function collectDiff(left, right, path, entries) {
    if (left === right) return;
    if (isPlainObject(left) && isPlainObject(right)) {
      var seen = {};
      var allKeys = Object.keys(left).concat(Object.keys(right)).sort();
      for (var i = 0; i < allKeys.length; i++) {
        var k = allKeys[i];
        if (seen[k]) continue;
        seen[k] = true;
        var childPath = path ? path + "." + k : k;
        var hasL = Object.prototype.hasOwnProperty.call(left, k);
        var hasR = Object.prototype.hasOwnProperty.call(right, k);
        if (!hasL) {
          entries.push({ path: childPath, status: "added", leftValue: undefined, rightValue: right[k] });
        } else if (!hasR) {
          entries.push({ path: childPath, status: "removed", leftValue: left[k], rightValue: undefined });
        } else {
          collectDiff(left[k], right[k], childPath, entries);
        }
      }
      return;
    }
    if (Array.isArray(left) && Array.isArray(right)) {
      var maxLen = Math.max(left.length, right.length);
      for (var idx = 0; idx < maxLen; idx++) {
        var arrPath = path + "[" + idx + "]";
        if (idx >= left.length) {
          entries.push({ path: arrPath, status: "added", leftValue: undefined, rightValue: right[idx] });
        } else if (idx >= right.length) {
          entries.push({ path: arrPath, status: "removed", leftValue: left[idx], rightValue: undefined });
        } else {
          collectDiff(left[idx], right[idx], arrPath, entries);
        }
      }
      return;
    }
    entries.push({ path: path || "$", status: "changed", leftValue: left, rightValue: right });
  }

  function diffJson(leftRaw, rightRaw) {
    try {
      var left = JSON.parse(String(leftRaw || ""));
      var right = JSON.parse(String(rightRaw || ""));
      var entries = [];
      collectDiff(left, right, "$", entries);
      var summary = { added: 0, removed: 0, changed: 0 };
      for (var i = 0; i < entries.length; i++) {
        summary[entries[i].status] += 1;
      }
      return {
        ok: true,
        identical: entries.length === 0,
        summary: summary,
        entries: entries,
        error: null
      };
    } catch (err) {
      return { ok: false, identical: false, summary: { added: 0, removed: 0, changed: 0 }, entries: [], error: err.message };
    }
  }

  function escapeCsvCell(val, delimiter) {
    if (val === null || val === undefined) return "";
    var s = typeof val === "object" ? JSON.stringify(val) : String(val);
    if (s.indexOf(delimiter) !== -1 || s.indexOf('"') !== -1 || s.indexOf("\n") !== -1 || s.indexOf("\r") !== -1) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  function flattenRow(obj, prefix, out) {
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var fullKey = prefix ? prefix + "." + k : k;
      var val = obj[k];
      if (isPlainObject(val)) {
        flattenRow(val, fullKey, out);
      } else {
        out[fullKey] = val;
      }
    }
  }

  function jsonToCsv(raw, delimiter) {
    var sep = delimiter || ",";
    try {
      var parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
      var rows = Array.isArray(parsed) ? parsed : [parsed];
      if (rows.length === 0) {
        return { ok: true, csv: "", rowCount: 0, columns: [], error: null };
      }
      var flatRows = [];
      var colSeen = {};
      var columns = [];
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        var flat = {};
        if (isPlainObject(row)) {
          flattenRow(row, "", flat);
        } else {
          flat.value = row;
        }
        flatRows.push(flat);
        var ks = Object.keys(flat);
        for (var j = 0; j < ks.length; j++) {
          if (!colSeen[ks[j]]) {
            colSeen[ks[j]] = true;
            columns.push(ks[j]);
          }
        }
      }
      var lines = [columns.map(function (c) { return escapeCsvCell(c, sep); }).join(sep)];
      for (var r = 0; r < flatRows.length; r++) {
        var lineCells = [];
        for (var c = 0; c < columns.length; c++) {
          lineCells.push(escapeCsvCell(flatRows[r][columns[c]], sep));
        }
        lines.push(lineCells.join(sep));
      }
      return { ok: true, csv: lines.join("\n"), rowCount: flatRows.length, columns: columns, error: null };
    } catch (err) {
      return { ok: false, csv: "", rowCount: 0, columns: [], error: err.message };
    }
  }

  function detectCsvDelimiter(sample) {
    var candidates = [",", ";", "\t", "|"];
    var firstLine = String(sample || "").split(/\r?\n/)[0] || "";
    var best = ",";
    var bestScore = -1;
    for (var i = 0; i < candidates.length; i++) {
      var sep = candidates[i];
      var count = firstLine.split(sep).length - 1;
      if (count > bestScore) {
        bestScore = count;
        best = sep;
      }
    }
    return best;
  }

  function parseCsvRows(text, delimiter) {
    var cleaned = String(text || "").replace(/^\uFEFF/, "");
    var sep = (!delimiter || delimiter === "auto") ? detectCsvDelimiter(cleaned) : delimiter;
    var rows = [];
    var row = [];
    var cell = "";
    var inQuotes = false;

    for (var i = 0; i < cleaned.length; i++) {
      var ch = cleaned.charAt(i);
      if (inQuotes) {
        if (ch === '"') {
          if (i + 1 < cleaned.length && cleaned.charAt(i + 1) === '"') {
            cell += '"';
            i++;
          } else {
            inQuotes = false;
          }
        } else {
          cell += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === sep) {
          row.push(cell);
          cell = "";
        } else if (ch === "\r") {
          if (i + 1 < cleaned.length && cleaned.charAt(i + 1) === "\n") i++;
          row.push(cell);
          rows.push(row);
          row = [];
          cell = "";
        } else if (ch === "\n") {
          row.push(cell);
          rows.push(row);
          row = [];
          cell = "";
        } else {
          cell += ch;
        }
      }
    }
    if (cell.length > 0 || row.length > 0) {
      row.push(cell);
      rows.push(row);
    }
    return { rows: rows.filter(function (r) { return !(r.length === 1 && r[0] === ""); }), delimiter: sep };
  }

  function csvToJson(csvText, delimiter) {
    var parsed = parseCsvRows(csvText, delimiter);
    if (parsed.rows.length === 0) {
      return { ok: true, json: "[]", data: [], delimiter: parsed.delimiter, rowCount: 0, error: null };
    }
    var headers = parsed.rows[0].map(function (h, idx) {
      var t = String(h || "").trim();
      return t || ("col_" + (idx + 1));
    });
    var items = [];
    for (var r = 1; r < parsed.rows.length; r++) {
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        obj[headers[c]] = c < parsed.rows[r].length ? parsed.rows[r][c] : "";
      }
      items.push(obj);
    }
    return {
      ok: true,
      json: JSON.stringify(items, null, 2),
      data: items,
      delimiter: parsed.delimiter,
      rowCount: items.length,
      error: null
    };
  }

  // ---------------------------------------------------------------------------
  // 2. Standard 5-Field Cron Expression Parser, Explainer & Next-Run Simulator
  // ---------------------------------------------------------------------------

  var MONTH_NAMES = {
    JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
    JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12
  };

  var DOW_NAMES = {
    SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6
  };

  var DOW_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTH_LABELS = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function parseCronTokenValue(raw, min, max, nameMap, isDow) {
    var upper = raw.toUpperCase();
    var val;
    if (nameMap && Object.prototype.hasOwnProperty.call(nameMap, upper)) {
      val = nameMap[upper];
    } else if (/^\d+$/.test(upper)) {
      val = parseInt(upper, 10);
      if (isDow && val === 7) val = 0;
    } else {
      throw new Error("Invalid token '" + raw + "'");
    }
    if (val < min || val > max) {
      throw new Error("Value " + val + " out of range [" + min + ".." + max + "]");
    }
    return val;
  }

  function parseCronField(expr, min, max, nameMap, isDow) {
    var allowed = {};
    var parts = String(expr).split(",");
    var isWildcard = expr === "*";

    for (var i = 0; i < parts.length; i++) {
      var part = parts[i].trim();
      if (!part) throw new Error("Empty cron segment in '" + expr + "'");
      var slashSplit = part.split("/");
      if (slashSplit.length > 2) throw new Error("Invalid step syntax '" + part + "'");
      var rangePart = slashSplit[0];
      var step = 1;
      if (slashSplit.length === 2) {
        if (!/^\d+$/.test(slashSplit[1]) || parseInt(slashSplit[1], 10) <= 0) {
          throw new Error("Invalid step '" + slashSplit[1] + "'");
        }
        step = parseInt(slashSplit[1], 10);
      }

      var start, end;
      if (rangePart === "*") {
        start = min;
        end = max;
      } else if (rangePart.indexOf("-") !== -1) {
        var bounds = rangePart.split("-");
        if (bounds.length !== 2) throw new Error("Invalid range '" + rangePart + "'");
        start = parseCronTokenValue(bounds[0], min, max, nameMap, isDow);
        end = parseCronTokenValue(bounds[1], min, max, nameMap, isDow);
        if (start > end) throw new Error("Range start > end in '" + rangePart + "'");
      } else {
        start = parseCronTokenValue(rangePart, min, max, nameMap, isDow);
        end = slashSplit.length === 2 ? max : start;
      }

      for (var v = start; v <= end; v += step) {
        allowed[v] = true;
      }
    }

    var values = Object.keys(allowed).map(function (k) { return parseInt(k, 10); }).sort(function (a, b) { return a - b; });
    return { raw: expr, isWildcard: isWildcard, values: values, set: allowed };
  }

  function formatTimeText(hour, minute) {
    var hh = (hour < 10 ? "0" : "") + hour;
    var mm = (minute < 10 ? "0" : "") + minute;
    return hh + ":" + mm;
  }

  function describeCron(expr) {
    var trimmed = String(expr || "").trim().replace(/\s+/g, " ");
    var parts = trimmed.split(" ");
    if (parts.length !== 5) {
      return { ok: false, error: "Expected 5 fields (minute hour day-of-month month day-of-week), got " + parts.length };
    }
    try {
      var minute = parseCronField(parts[0], 0, 59, null, false);
      var hour = parseCronField(parts[1], 0, 23, null, false);
      var dom = parseCronField(parts[2], 1, 31, null, false);
      var month = parseCronField(parts[3], 1, 12, MONTH_NAMES, false);
      var dow = parseCronField(parts[4], 0, 6, DOW_NAMES, true);

      var timeDesc;
      if (minute.isWildcard && hour.isWildcard) {
        timeDesc = "Every minute";
      } else if (minute.raw.indexOf("*/") === 0 && hour.isWildcard) {
        timeDesc = "Every " + minute.raw.slice(2) + " minutes";
      } else if (minute.values.length === 1 && hour.isWildcard) {
        timeDesc = "At minute " + (minute.values[0] < 10 ? "0" : "") + minute.values[0] + " past every hour";
      } else if (minute.values.length === 1 && hour.values.length === 1) {
        timeDesc = "At " + formatTimeText(hour.values[0], minute.values[0]);
      } else {
        timeDesc = "At minute(s) [" + parts[0] + "] during hour(s) [" + parts[1] + "]";
      }

      var clauses = [timeDesc];
      if (!dom.isWildcard && !dow.isWildcard) {
        clauses.push("on day-of-month [" + dom.values.join(", ") + "] or on " + dow.values.map(function (d) { return DOW_LABELS[d]; }).join(", "));
      } else if (!dom.isWildcard) {
        clauses.push("on day " + dom.values.join(", ") + " of the month");
      } else if (!dow.isWildcard) {
        if (dow.values.join(",") === "1,2,3,4,5") {
          clauses.push("Monday through Friday");
        } else if (dow.values.join(",") === "0,6") {
          clauses.push("Saturday and Sunday");
        } else {
          clauses.push("on " + dow.values.map(function (d) { return DOW_LABELS[d]; }).join(", "));
        }
      }
      if (!month.isWildcard) {
        clauses.push("in " + month.values.map(function (m) { return MONTH_LABELS[m]; }).join(", "));
      }

      return {
        ok: true,
        normalized: trimmed,
        description: clauses.join(", "),
        fields: { minute: minute, hour: hour, dom: dom, month: month, dow: dow },
        error: null
      };
    } catch (err) {
      return { ok: false, normalized: trimmed, description: "", fields: null, error: err.message };
    }
  }

  function getNextCronRuns(expr, count, fromInput, timezone) {
    var parsed = describeCron(expr);
    if (!parsed.ok) {
      return { ok: false, runs: [], error: parsed.error, description: "" };
    }
    var n = Math.min(Math.max(parseInt(count || 10, 10), 1), 50);
    var tz = (timezone || "UTC").toUpperCase();
    var baseDate = fromInput ? new Date(fromInput) : new Date();
    if (isNaN(baseDate.getTime())) {
      return { ok: false, runs: [], error: "Invalid reference timestamp", description: parsed.description };
    }

    // Start at the next whole minute
    var cursorMs = Math.floor(baseDate.getTime() / 60000) * 60000 + 60000;
    var f = parsed.fields;
    var runs = [];
    // Up to ~4 years of jumps/iterations
    var maxSteps = 2105280;
    var steps = 0;

    while (runs.length < n && steps < maxSteps) {
      steps++;
      var d = new Date(cursorMs);
      var yr = tz === "LOCAL" ? d.getFullYear() : d.getUTCFullYear();
      var mo = (tz === "LOCAL" ? d.getMonth() : d.getUTCMonth()) + 1;
      var dom = tz === "LOCAL" ? d.getDate() : d.getUTCDate();
      var dow = tz === "LOCAL" ? d.getDay() : d.getUTCDay();
      var hr = tz === "LOCAL" ? d.getHours() : d.getUTCHours();
      var mn = tz === "LOCAL" ? d.getMinutes() : d.getUTCMinutes();

      if (!f.month.set[mo]) {
        cursorMs = tz === "LOCAL"
          ? new Date(yr, mo, 1, 0, 0, 0, 0).getTime()
          : Date.UTC(yr, mo, 1, 0, 0, 0, 0);
        continue;
      }

      var domMatch = Boolean(f.dom.set[dom]);
      var dowMatch = Boolean(f.dow.set[dow]);
      var dayMatches = (!f.dom.isWildcard && !f.dow.isWildcard)
        ? (domMatch || dowMatch)
        : (domMatch && dowMatch);

      if (!dayMatches) {
        cursorMs = tz === "LOCAL"
          ? new Date(yr, mo - 1, dom + 1, 0, 0, 0, 0).getTime()
          : Date.UTC(yr, mo - 1, dom + 1, 0, 0, 0, 0);
        continue;
      }

      if (!f.hour.set[hr]) {
        cursorMs = tz === "LOCAL"
          ? new Date(yr, mo - 1, dom, hr + 1, 0, 0, 0).getTime()
          : Date.UTC(yr, mo - 1, dom, hr + 1, 0, 0, 0);
        continue;
      }

      if (f.minute.set[mn]) {
        runs.push(d.toISOString());
      }
      cursorMs += 60000;
    }

    return {
      ok: true,
      timezone: tz,
      description: parsed.description,
      runs: runs,
      error: null
    };
  }

  // ---------------------------------------------------------------------------
  // 3. Regex Safe Matcher & Group Extractor
  // ---------------------------------------------------------------------------

  function runRegexTest(pattern, flags, text, replaceTemplate) {
    var pat = String(pattern || "");
    var rawFlags = String(flags || "");
    var allowedFlags = "gimsuy";
    var deduped = "";
    for (var i = 0; i < rawFlags.length; i++) {
      var ch = rawFlags.charAt(i);
      if (allowedFlags.indexOf(ch) !== -1 && deduped.indexOf(ch) === -1) {
        deduped += ch;
      }
    }

    try {
      var regex = new RegExp(pat, deduped);
      var source = String(text || "");
      var matches = [];
      var maxMatches = 2000;

      if (deduped.indexOf("g") !== -1) {
        var m;
        while ((m = regex.exec(source)) !== null && matches.length < maxMatches) {
          matches.push({
            index: m.index,
            end: m.index + m[0].length,
            match: m[0],
            groups: m.slice(1),
            namedGroups: m.groups || null
          });
          if (m[0].length === 0) {
            regex.lastIndex += 1;
          }
        }
      } else {
        var single = regex.exec(source);
        if (single) {
          matches.push({
            index: single.index,
            end: single.index + single[0].length,
            match: single[0],
            groups: single.slice(1),
            namedGroups: single.groups || null
          });
        }
      }

      var replaced = replaceTemplate !== undefined && replaceTemplate !== null
        ? source.replace(new RegExp(pat, deduped), String(replaceTemplate))
        : null;

      return {
        ok: true,
        flags: deduped,
        matchCount: matches.length,
        truncated: matches.length >= maxMatches,
        matches: matches,
        replaced: replaced,
        error: null
      };
    } catch (err) {
      return {
        ok: false,
        flags: deduped,
        matchCount: 0,
        truncated: false,
        matches: [],
        replaced: null,
        error: err.message
      };
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Developer Units, Timestamps, UTF-8 Base64 & Local JWT Decoder
  // ---------------------------------------------------------------------------

  var STORAGE_FACTORS = {
    B: 1,
    KB: 1e3,
    MB: 1e6,
    GB: 1e9,
    TB: 1e12,
    KiB: 1024,
    MiB: Math.pow(1024, 2),
    GiB: Math.pow(1024, 3),
    TiB: Math.pow(1024, 4)
  };

  function convertStorageUnits(value, fromUnit) {
    var num = Number(value);
    var unit = String(fromUnit || "MB");
    if (!isFinite(num) || num < 0) {
      return { ok: false, error: "Enter a non-negative finite number" };
    }
    if (!Object.prototype.hasOwnProperty.call(STORAGE_FACTORS, unit)) {
      return { ok: false, error: "Unsupported unit: " + unit };
    }
    var bytes = num * STORAGE_FACTORS[unit];
    var units = {};
    var keys = Object.keys(STORAGE_FACTORS);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      units[k] = Number((bytes / STORAGE_FACTORS[k]).toPrecision(8));
    }
    var bits = bytes * 8;
    return {
      ok: true,
      bytes: bytes,
      units: units,
      transferSeconds: {
        "100Mbps": Number((bits / 1e8).toFixed(3)),
        "1Gbps": Number((bits / 1e9).toFixed(4)),
        "10Gbps": Number((bits / 1e10).toFixed(5))
      },
      error: null
    };
  }

  function convertTimestamp(input) {
    var raw = String(input === undefined || input === null ? "" : input).trim();
    if (!raw) return { ok: false, error: "Empty timestamp input" };
    var date;
    if (/^-?\d+(\.\d+)?$/.test(raw)) {
      var n = Number(raw);
      // Heuristic: >= 1e12 treated as milliseconds, else seconds
      var ms = Math.abs(n) >= 1e12 ? n : n * 1000;
      date = new Date(ms);
    } else {
      date = new Date(raw);
    }
    if (isNaN(date.getTime())) {
      return { ok: false, error: "Could not parse timestamp or ISO-8601 date" };
    }
    return {
      ok: true,
      seconds: Math.floor(date.getTime() / 1000),
      milliseconds: date.getTime(),
      isoUtc: date.toISOString(),
      rfc2822: date.toUTCString(),
      error: null
    };
  }

  var B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

  function bytesToBase64(bytes) {
    var out = "";
    for (var i = 0; i < bytes.length; i += 3) {
      var b0 = bytes[i];
      var b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
      var b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
      var triplet = (b0 << 16) | (b1 << 8) | b2;
      out += B64_CHARS.charAt((triplet >> 18) & 63);
      out += B64_CHARS.charAt((triplet >> 12) & 63);
      out += i + 1 < bytes.length ? B64_CHARS.charAt((triplet >> 6) & 63) : "=";
      out += i + 2 < bytes.length ? B64_CHARS.charAt(triplet & 63) : "=";
    }
    return out;
  }

  function base64ToBytes(b64) {
    var clean = String(b64 || "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
    while (clean.length % 4 !== 0) clean += "=";
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) {
      throw new Error("Invalid Base64 characters");
    }
    var out = [];
    for (var i = 0; i < clean.length; i += 4) {
      var c0 = B64_CHARS.indexOf(clean.charAt(i));
      var c1 = B64_CHARS.indexOf(clean.charAt(i + 1));
      var c2 = clean.charAt(i + 2) === "=" ? -1 : B64_CHARS.indexOf(clean.charAt(i + 2));
      var c3 = clean.charAt(i + 3) === "=" ? -1 : B64_CHARS.indexOf(clean.charAt(i + 3));
      out.push((c0 << 2) | (c1 >> 4));
      if (c2 !== -1) out.push(((c1 & 15) << 4) | (c2 >> 2));
      if (c3 !== -1) out.push(((c2 & 3) << 6) | c3);
    }
    return new Uint8Array(out);
  }

  function encodeUtf8Bytes(str) {
    var utf8Str = unescape(encodeURIComponent(String(str)));
    var arr = new Uint8Array(utf8Str.length);
    for (var i = 0; i < utf8Str.length; i++) {
      arr[i] = utf8Str.charCodeAt(i);
    }
    return arr;
  }

  function decodeUtf8Bytes(bytes) {
    var raw = "";
    for (var i = 0; i < bytes.length; i++) {
      raw += String.fromCharCode(bytes[i]);
    }
    return decodeURIComponent(escape(raw));
  }

  function encodeBase64Utf8(str, urlSafe) {
    var encoded = bytesToBase64(encodeUtf8Bytes(str));
    if (urlSafe) {
      return encoded.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }
    return encoded;
  }

  function decodeBase64Utf8(b64) {
    try {
      var text = decodeUtf8Bytes(base64ToBytes(b64));
      return { ok: true, output: text, error: null };
    } catch (err) {
      return { ok: false, output: "", error: err.message };
    }
  }

  function decodeJwt(token, referenceUnixSec) {
    var parts = String(token || "").trim().split(".");
    if (parts.length !== 3 || !parts[0] || !parts[1]) {
      return { ok: false, error: "JWT must have 3 dot-separated segments (header.payload.signature)" };
    }
    var h = decodeBase64Utf8(parts[0]);
    var p = decodeBase64Utf8(parts[1]);
    if (!h.ok || !p.ok) {
      return { ok: false, error: "Failed to Base64URL-decode JWT segments" };
    }
    try {
      var header = JSON.parse(h.output);
      var payload = JSON.parse(p.output);
      var nowSec = referenceUnixSec !== undefined ? referenceUnixSec : Math.floor(Date.now() / 1000);
      var expired = typeof payload.exp === "number" ? payload.exp < nowSec : null;
      return {
        ok: true,
        header: header,
        payload: payload,
        signaturePresent: parts[2].length > 0,
        timing: {
          issuedAtIso: typeof payload.iat === "number" ? new Date(payload.iat * 1000).toISOString() : null,
          expiresAtIso: typeof payload.exp === "number" ? new Date(payload.exp * 1000).toISOString() : null,
          expired: expired
        },
        error: null
      };
    } catch (err) {
      return { ok: false, error: "JWT segment is not valid JSON: " + err.message };
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Image Aspect Ratio & Print DPI Math Helpers
  // ---------------------------------------------------------------------------

  function gcd(a, b) {
    var x = Math.abs(Math.round(a));
    var y = Math.abs(Math.round(b));
    while (y !== 0) {
      var t = y;
      y = x % y;
      x = t;
    }
    return x || 1;
  }

  function computeImageMetrics(width, height, targetWidth, dpi) {
    var w = Number(width);
    var h = Number(height);
    if (!(w > 0 && h > 0)) {
      return { ok: false, error: "Width and height must be positive numbers" };
    }
    var g = gcd(w, h);
    var ratioW = Math.round(w / g);
    var ratioH = Math.round(h / g);
    var scaledHeight = targetWidth > 0 ? Math.round((Number(targetWidth) * h) / w) : h;
    var useDpi = Number(dpi) > 0 ? Number(dpi) : 300;
    return {
      ok: true,
      aspectRatio: ratioW + ":" + ratioH,
      megapixels: Number(((w * h) / 1e6).toFixed(2)),
      scaledWidth: targetWidth > 0 ? Math.round(Number(targetWidth)) : Math.round(w),
      scaledHeight: scaledHeight,
      printInches: {
        width: Number((w / useDpi).toFixed(2)),
        height: Number((h / useDpi).toFixed(2)),
        dpi: useDpi
      },
      error: null
    };
  }

  // ---------------------------------------------------------------------------
  // 6. Pure-JS Zero-Upload PDF 1.4 Generator & Inspector
  // ---------------------------------------------------------------------------

  function strToAsciiBytes(str) {
    var out = new Uint8Array(str.length);
    for (var i = 0; i < str.length; i++) {
      out[i] = str.charCodeAt(i) & 0xff;
    }
    return out;
  }

  function concatByteChunks(chunks) {
    var total = 0;
    for (var i = 0; i < chunks.length; i++) total += chunks[i].length;
    var out = new Uint8Array(total);
    var offset = 0;
    for (var j = 0; j < chunks.length; j++) {
      out.set(chunks[j], offset);
      offset += chunks[j].length;
    }
    return out;
  }

  function escapePdfString(s) {
    return String(s || "")
      .replace(/[^\x20-\x7e]/g, "?")
      .replace(/\\/g, "\\\\")
      .replace(/\(/g, "\\(")
      .replace(/\)/g, "\\)");
  }

  function assemblePdfFromObjects(objects) {
    var chunks = [strToAsciiBytes("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")];
    var byteLen = chunks[0].length;
    var offsets = [0]; // object 0 is always free

    for (var i = 0; i < objects.length; i++) {
      offsets.push(byteLen);
      var objHeader = strToAsciiBytes((i + 1) + " 0 obj\n");
      var objBody = typeof objects[i] === "string" ? strToAsciiBytes(objects[i]) : objects[i];
      var objFooter = strToAsciiBytes("\nendobj\n");
      chunks.push(objHeader, objBody, objFooter);
      byteLen += objHeader.length + objBody.length + objFooter.length;
    }

    var xrefStart = byteLen;
    var xrefLines = ["xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n"];
    for (var k = 1; k < offsets.length; k++) {
      var offStr = String(offsets[k]);
      while (offStr.length < 10) offStr = "0" + offStr;
      xrefLines.push(offStr + " 00000 n \n");
    }
    xrefLines.push(
      "trailer\n<< /Size " + (objects.length + 1) + " /Root 1 0 R >>\n" +
      "startxref\n" + xrefStart + "\n%%EOF\n"
    );
    chunks.push(strToAsciiBytes(xrefLines.join("")));
    return concatByteChunks(chunks);
  }

  function buildSimpleTextPdf(pagesText, options) {
    var opts = options || {};
    var pageW = Number(opts.pageWidthPt) || 595;  // A4 width
    var pageH = Number(opts.pageHeightPt) || 842; // A4 height
    var fontSize = Number(opts.fontSize) || 11;
    var pages = Array.isArray(pagesText) && pagesText.length > 0 ? pagesText : [""];

    // Object 1: Catalog, Object 2: Pages, Object 3: Helvetica Font
    // Each page uses 2 objects: Page object + Content stream object
    var objects = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      "", // placeholder for Pages
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
    ];

    var pageIds = [];
    for (var i = 0; i < pages.length; i++) {
      var pageObjId = 4 + i * 2;
      var contentObjId = pageObjId + 1;
      pageIds.push(pageObjId + " 0 R");

      var lines = String(pages[i] || "").split(/\r?\n/);
      var streamOps = ["BT", "/F1 " + fontSize + " Tf", "48 " + (pageH - 56) + " Td", (fontSize + 4) + " TL"];
      for (var l = 0; l < lines.length; l++) {
        streamOps.push("(" + escapePdfString(lines[l]) + ") Tj T*");
      }
      streamOps.push("ET");
      var streamBody = streamOps.join("\n");

      objects.push(
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pageW + " " + pageH + "] " +
        "/Resources << /Font << /F1 3 0 R >> >> /Contents " + contentObjId + " 0 R >>"
      );
      objects.push("<< /Length " + streamBody.length + " >>\nstream\n" + streamBody + "\nendstream");
    }

    objects[1] = "<< /Type /Pages /Count " + pageIds.length + " /Kids [" + pageIds.join(" ") + "] >>";
    return assemblePdfFromObjects(objects);
  }

  function buildImagesPdf(jpegImages, options) {
    if (!Array.isArray(jpegImages) || jpegImages.length === 0) {
      throw new Error("At least one JPEG image is required");
    }
    var opts = options || {};
    var preset = String(opts.pageSize || "A4").toUpperCase();
    var margin = opts.marginPt !== undefined ? Number(opts.marginPt) : 24;

    // Object 1: Catalog, Object 2: Pages
    // Per image: 3 objects -> Page, Content stream, Image XObject
    var objects = [
      "<< /Type /Catalog /Pages 2 0 R >>",
      ""
    ];
    var pageIds = [];

    for (var i = 0; i < jpegImages.length; i++) {
      var img = jpegImages[i];
      var iw = Math.max(1, Number(img.width) || 100);
      var ih = Math.max(1, Number(img.height) || 100);
      var rawBytes = img.bytes instanceof Uint8Array ? img.bytes : new Uint8Array(img.bytes);

      var pw, ph;
      if (preset === "LETTER") {
        pw = 612; ph = 792;
      } else if (preset === "FIT") {
        pw = iw + margin * 2; ph = ih + margin * 2;
      } else {
        pw = 595; ph = 842; // A4
      }

      var availW = Math.max(10, pw - margin * 2);
      var availH = Math.max(10, ph - margin * 2);
      var scale = Math.min(availW / iw, availH / ih);
      var drawW = Number((iw * scale).toFixed(2));
      var drawH = Number((ih * scale).toFixed(2));
      var x = Number(((pw - drawW) / 2).toFixed(2));
      var y = Number(((ph - drawH) / 2).toFixed(2));

      var pageObjId = 3 + i * 3;
      var contentObjId = pageObjId + 1;
      var imgObjId = pageObjId + 2;
      pageIds.push(pageObjId + " 0 R");

      var contentStr = "q\n" + drawW + " 0 0 " + drawH + " " + x + " " + y + " cm\n/Im1 Do\nQ\n";
      objects.push(
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + pw + " " + ph + "] " +
        "/Resources << /XObject << /Im1 " + imgObjId + " 0 R >> >> /Contents " + contentObjId + " 0 R >>"
      );
      objects.push("<< /Length " + contentStr.length + " >>\nstream\n" + contentStr + "\nendstream");
      objects.push(concatByteChunks([
        strToAsciiBytes(
          "<< /Type /XObject /Subtype /Image /Width " + iw + " /Height " + ih +
          " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length " + rawBytes.length + " >>\nstream\n"
        ),
        rawBytes,
        strToAsciiBytes("\nendstream")
      ]));
    }

    objects[1] = "<< /Type /Pages /Count " + pageIds.length + " /Kids [" + pageIds.join(" ") + "] >>";
    return assemblePdfFromObjects(objects);
  }

  function decodePdfField(text, key) {
    var re = new RegExp("/" + key + "\\s*\\(([^)]{0,500})\\)");
    var m = text.match(re);
    if (!m) return null;
    return m[1].replace(/\\([()\\])/g, "$1");
  }

  function inspectPdfBytes(bytes) {
    var arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    if (arr.length < 8) {
      return { ok: false, error: "File is too small to be a valid PDF" };
    }
    // Decode as Latin-1 so byte offsets and ASCII tokens remain intact
    var limit = Math.min(arr.length, 4 * 1024 * 1024);
    var chars = [];
    for (var i = 0; i < limit; i++) {
      chars.push(String.fromCharCode(arr[i]));
    }
    var text = chars.join("");
    var verMatch = text.match(/%PDF-(\d\.\d)/);
    if (!verMatch) {
      return { ok: false, error: "Missing %PDF- header signature" };
    }

    var pageMatches = text.match(/\/Type\s*\/Page\b(?!s)/g);
    var pagesCountMatch = text.match(/\/Type\s*\/Pages[\s\S]{0,200}?\/Count\s+(\d+)/);
    var pageCount = pageMatches ? pageMatches.length : (pagesCountMatch ? parseInt(pagesCountMatch[1], 10) : 0);

    var urlMatches = text.match(/https?:\/\/[^\s)>"'\\]{4,200}/g) || [];
    var urlSeen = {};
    var uniqueUrls = [];
    for (var u = 0; u < urlMatches.length; u++) {
      if (!urlSeen[urlMatches[u]]) {
        urlSeen[urlMatches[u]] = true;
        uniqueUrls.push(urlMatches[u]);
      }
    }

    return {
      ok: true,
      pdfVersion: verMatch[1],
      byteSize: arr.length,
      pageCount: pageCount,
      encrypted: /\/Encrypt\b/.test(text),
      hasXref: /xref/.test(text) && /%%EOF/.test(text),
      metadata: {
        title: decodePdfField(text, "Title"),
        author: decodePdfField(text, "Author"),
        creator: decodePdfField(text, "Creator"),
        producer: decodePdfField(text, "Producer"),
        creationDate: decodePdfField(text, "CreationDate")
      },
      urlsFound: uniqueUrls.slice(0, 25),
      error: null
    };
  }

  var api = {
    formatJson: formatJson,
    queryJsonPath: queryJsonPath,
    diffJson: diffJson,
    jsonToCsv: jsonToCsv,
    csvToJson: csvToJson,
    describeCron: describeCron,
    getNextCronRuns: getNextCronRuns,
    runRegexTest: runRegexTest,
    convertStorageUnits: convertStorageUnits,
    convertTimestamp: convertTimestamp,
    encodeBase64Utf8: encodeBase64Utf8,
    decodeBase64Utf8: decodeBase64Utf8,
    decodeJwt: decodeJwt,
    computeImageMetrics: computeImageMetrics,
    buildSimpleTextPdf: buildSimpleTextPdf,
    buildImagesPdf: buildImagesPdf,
    inspectPdfBytes: inspectPdfBytes
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.ZeroUploadCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
