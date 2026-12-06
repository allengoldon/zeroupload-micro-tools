/**
 * Comprehensive Unit Tests for ZeroUploadCore (runs in macOS JavaScriptCore jsc)
 */
(function () {
  "use strict";

  var Core = ZeroUploadCore;
  var passed = 0;

  function assert(cond, msg) {
    if (!cond) {
      throw new Error("ASSERTION FAILED: " + msg);
    }
  }

  function assertEqual(actual, expected, msg) {
    if (actual !== expected) {
      throw new Error("ASSERTION FAILED (" + msg + "): expected " + JSON.stringify(expected) + ", got " + JSON.stringify(actual));
    }
  }

  // Test 1: JSON formatting, sorting, query, diff, and RFC-4180 CSV round-trip
  (function testJsonAndCsv() {
    var fmt = Core.formatJson('{"b":1,"a":{"d":2,"c":3}}', { indent: 2, sortKeys: true });
    assert(fmt.ok, "formatJson ok");
    assert(fmt.output.indexOf('"a"') < fmt.output.indexOf('"b"'), "sortKeys orders a before b");
    assertEqual(fmt.stats.keys, 4, "json key count");

    var bad = Core.formatJson('{"a": 1,\n"b": }', {});
    assert(!bad.ok && bad.error !== null, "invalid json rejected");

    var q = Core.queryJsonPath('{"items":[{"price":10},{"price":25}]}', "$.items[*].price");
    assert(q.ok && q.count === 2, "jsonpath wildcard");
    assertEqual(JSON.stringify(q.value), "[10,25]", "jsonpath values");

    var d = Core.diffJson('{"a":1,"b":2,"x":[1]}', '{"a":1,"b":9,"c":3,"x":[1,2]}');
    assert(d.ok && !d.identical, "diff detected");
    assertEqual(d.summary.changed, 1, "diff changed count");
    assertEqual(d.summary.added, 2, "diff added count");

    var csvRes = Core.jsonToCsv('[{"name":"Alice, Bob","note":"He said \\"hi\\"","meta":{"tier":1}}]', ",");
    assert(csvRes.ok && csvRes.rowCount === 1, "jsonToCsv rowCount");
    assert(csvRes.csv.indexOf('"Alice, Bob"') !== -1, "RFC4180 comma quoted");
    assert(csvRes.csv.indexOf('"He said ""hi"""') !== -1, "RFC4180 quote doubled");

    var roundTrip = Core.csvToJson("\uFEFF" + csvRes.csv, "auto");
    assert(roundTrip.ok && roundTrip.rowCount === 1, "csvToJson BOM stripped");
    assertEqual(roundTrip.data[0].name, "Alice, Bob", "csvToJson comma preserved");
    assertEqual(roundTrip.data[0].note, 'He said "hi"', "csvToJson quotes preserved");
    assertEqual(roundTrip.data[0]["meta.tier"], "1", "flattened nested object preserved");
    passed++;
  })();

  // Test 2: Cron parser & deterministic UTC next-run simulator
  (function testCron() {
    var desc = Core.describeCron("30 9 * * MON-FRI");
    assert(desc.ok, "cron MON-FRI valid");
    assert(desc.description.indexOf("09:30") !== -1, "cron explains 09:30");

    // 2026-12-04 is Friday; next weekday 09:30 UTC runs after 2026-12-04T09:00:00Z
    // should be Fri Dec 4 09:30, then skip Sat/Sun to Mon Dec 7 09:30!
    var runs = Core.getNextCronRuns("30 9 * * 1-5", 3, "2026-12-04T09:00:00Z", "UTC");
    assert(runs.ok && runs.runs.length === 3, "cron next 3 runs");
    assertEqual(runs.runs[0], "2026-12-04T09:30:00.000Z", "cron run 1 Friday");
    assertEqual(runs.runs[1], "2026-12-07T09:30:00.000Z", "cron run 2 Monday");
    assertEqual(runs.runs[2], "2026-12-08T09:30:00.000Z", "cron run 3 Tuesday");

    var badCron = Core.describeCron("99 * * * *");
    assert(!badCron.ok, "out-of-range cron rejected");
    passed++;
  })();

  // Test 3: Regex safe matcher (groups, named groups, zero-length protection)
  (function testRegex() {
    var r = Core.runRegexTest("(?<user>[a-z]+)@([a-z.]+)", "g", "a@b.io and c@d.dev", "$1@[MASKED]");
    assert(r.ok && r.matchCount === 2, "regex matchCount=2");
    assertEqual(r.matches[0].namedGroups.user, "a", "named group");
    assertEqual(r.replaced, "a@[MASKED] and c@[MASKED]", "replace output");

    // Zero-length match must terminate cleanly instead of infinite loop
    var zl = Core.runRegexTest("a*", "g", "bbb", null);
    assert(zl.ok && zl.matchCount === 4, "zero-length match advances safely");

    var badRx = Core.runRegexTest("[unclosed", "g", "test", null);
    assert(!badRx.ok, "invalid regex returns error");
    passed++;
  })();

  // Test 4: Units, Timestamp, UTF-8 Base64, JWT & Image Metrics
  (function testUnitsJwtAndImage() {
    var st = Core.convertStorageUnits(1, "GiB");
    assert(st.ok && st.bytes === 1073741824, "1 GiB == 1024^3 bytes");

    var tsSec = Core.convertTimestamp("1700000000");
    assert(tsSec.ok && tsSec.milliseconds === 1700000000000, "unix seconds detected");
    var tsMs = Core.convertTimestamp("1700000000123");
    assert(tsMs.ok && tsMs.seconds === 1700000000, "unix millis detected");

    var raw = "ZeroUpload 隐私测试 🚀";
    var b64 = Core.encodeBase64Utf8(raw, false);
    var dec = Core.decodeBase64Utf8(b64);
    assert(dec.ok && dec.output === raw, "UTF-8 Base64 round-trip");

    var jwt = Core.encodeBase64Utf8('{"alg":"HS256","typ":"JWT"}', true) + "." +
              Core.encodeBase64Utf8('{"sub":"dev_1","exp":1800000000}', true) + ".sig";
    var jwtRes = Core.decodeJwt(jwt, 1700000000);
    assert(jwtRes.ok && jwtRes.payload.sub === "dev_1" && jwtRes.timing.expired === false, "JWT decode");

    var im = Core.computeImageMetrics(1920, 1080, 1280, 300);
    assert(im.ok && im.aspectRatio === "16:9" && im.scaledHeight === 720, "image aspect ratio & scale");
    passed++;
  })();

  // Test 5: Pure-JS PDF 1.4 Builder & Inspector round-trip
  (function testPdfBuilderAndInspector() {
    var textPdf = Core.buildSimpleTextPdf(["Hello ZeroUpload Page 1", "Page 2 (escaped parens)"]);
    var inspect1 = Core.inspectPdfBytes(textPdf);
    assert(inspect1.ok, "text PDF valid");
    assertEqual(inspect1.pdfVersion, "1.4", "PDF 1.4 header");
    assertEqual(inspect1.pageCount, 2, "2 pages detected");
    assert(inspect1.hasXref, "xref + EOF present");

    // Synthetic minimal JPEG bytes (SOI + EOI) for image PDF builder test
    var fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
    var imgPdf = Core.buildImagesPdf([{ width: 800, height: 600, bytes: fakeJpeg }], { pageSize: "A4" });
    var inspect2 = Core.inspectPdfBytes(imgPdf);
    assert(inspect2.ok && inspect2.pageCount === 1 && inspect2.hasXref, "image PDF valid");
    passed++;
  })();

  print("ALL_JS_TESTS_PASSED=" + passed);
})();
