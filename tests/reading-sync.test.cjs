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
const { readingDate, formatReadingMinutes, safeReadingUrl, parseReadingSnapshot } = moduleRef.exports;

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

const fixture = {
  schemaVersion: 1,
  booksUpdatedAt: 1764806400,
  readingTimeUpdatedAt: 1764806500,
  books: [{
    bookId: "book-1", title: "测试读本", author: "", coverUrl: "https://unrelated.test/cover", deepLink: null,
    progress: 0, currentChapter: { chapterUid: "chapter-1", chapterNumber: 1, chapterTitle: "测试章节" }, lastReadAt: null,
  }],
  periods: [{ grain: "day", periodStart: "2025-12-04", minutes: 0 }],
  guides: [{
    bookId: "book-1", chapterUid: "chapter-1", bookTitle: "测试读本",
    chapterTitle: "测试章节", chapterNumber: 1, markdown: "# 测试导读",
  }],
};

test("a local WeRead export keeps zero values and strips unrelated fields and URLs", () => {
  const result = parseReadingSnapshot({ ...fixture, credentials: { invalid: "fixture" } });
  assert.equal(result.books[0].progress, 0);
  assert.equal(result.books[0].cover_url, null);
  assert.equal(result.periods[0].minutes, 0);
  assert.equal(result.guides[0].markdown, "# 测试导读");
  assert.equal("credentials" in result, false);
});

test("a local WeRead export rejects duplicate books and invalid reading dates", () => {
  assert.throws(() => parseReadingSnapshot({ ...fixture, books: [...fixture.books, ...fixture.books] }));
  assert.throws(() => parseReadingSnapshot({
    ...fixture, periods: [{ grain: "day", periodStart: "2025-02-30", minutes: 0 }],
  }));
});
