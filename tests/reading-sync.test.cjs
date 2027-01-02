const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

const moduleRef = { exports: {} };
vm.runInNewContext(ts.transpileModule(
  fs.readFileSync(path.join(__dirname, "../src/lib/reading-sync.ts"), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }
).outputText, { exports: moduleRef.exports, URL });
const { readingDate, formatReadingMinutes, safeReadingUrl } = moduleRef.exports;

test("today is based on the same Shanghai date as the WeRead export", () => {
  assert.equal(readingDate(new Date("2026-10-31T16:00:01Z")), "2026-11-01");
});
test("a missing period differs from a verified zero and minutes are never multiplied", () => {
  assert.equal(formatReadingMinutes(undefined), "暂无数据");
  assert.equal(formatReadingMinutes(0), "0 分钟");
  assert.equal(formatReadingMinutes(62), "1 小时 2 分钟");
});
test("book URLs cannot send the browser to arbitrary or local hosts", () => {
  assert.equal(safeReadingUrl("http://127.0.0.1:8787/", "cover"), null);
  assert.equal(safeReadingUrl("https://qpic.cn.evil.test/foo", "cover"), null);
  assert.equal(safeReadingUrl("https://me:pw@weread.qq.com/path", "link"), null);
  assert.equal(safeReadingUrl("weread://bookDetail?bookId=1", "cover"), null);
  assert.equal(safeReadingUrl("weread://bookDetail?bookId=1", "link"), "weread://bookDetail?bookId=1");
  assert.equal(safeReadingUrl("https://wfqqreader-1252317822.image.myqcloud.com/cover.jpg", "cover"),
    "https://wfqqreader-1252317822.image.myqcloud.com/cover.jpg");
});
