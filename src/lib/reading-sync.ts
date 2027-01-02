const READING_ZONE = "Asia/Shanghai";

export type ReadingState = { books_source_at: number | null; time_source_at: number | null; synced_at: string };
export type ReadingChapter = { chapterUid: string; chapterNumber: number; chapterTitle: string };
export type ReadingBook = {
  book_id: string;
  title: string;
  author: string;
  cover_url: string | null;
  deep_link: string | null;
  progress: number | null;
  current_chapter: ReadingChapter | null;
  last_read_at: number | null;
};
export type ReadingPeriod = { grain: "day" | "month"; period_start: string; minutes: number };
export type ReadingGuide = {
  book_id: string; chapter_uid: string; book_title: string;
  chapter_title: string; chapter_number: number; markdown?: string;
};
export type ReadingSnapshot = { sync: ReadingState; books: ReadingBook[]; periods: ReadingPeriod[]; guides: ReadingGuide[] };

function invalidSnapshot(): never {
  throw new Error("请选择共读小屋导出的微信读书 JSON 快照。");
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalidSnapshot();
  return value as Record<string, unknown>;
}

function rows(value: unknown, maximum: number): unknown[] {
  if (!Array.isArray(value) || value.length > maximum) return invalidSnapshot();
  return value;
}

function text(value: unknown, maximum: number, optional = false): string {
  if (typeof value !== "string" || value.length > maximum || (!optional && !value.trim())) return invalidSnapshot();
  return value;
}

function identifier(value: unknown) {
  const key = text(value, 100);
  if (!/^[a-zA-Z0-9_-]+$/.test(key)) return invalidSnapshot();
  return key;
}

function integer(value: unknown, min: number, max: number) {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) return invalidSnapshot();
  return value;
}

function timestamp(value: unknown) {
  return value == null ? null : integer(value, 1, 253402300799);
}

export function parseReadingSnapshot(value: unknown): ReadingSnapshot {
  const snapshot = record(value);
  if (snapshot.schemaVersion !== 1) return invalidSnapshot();
  const booksAt = timestamp(snapshot.booksUpdatedAt);
  if (booksAt === null) return invalidSnapshot();

  const books = rows(snapshot.books, 100).map((value): ReadingBook => {
    const book = record(value);
    const chapter = book.currentChapter == null ? null : record(book.currentChapter);
    return {
      book_id: identifier(book.bookId),
      title: text(book.title, 300),
      author: text(book.author, 300, true),
      cover_url: safeReadingUrl(typeof book.coverUrl === "string" ? book.coverUrl : null, "cover"),
      deep_link: safeReadingUrl(typeof book.deepLink === "string" ? book.deepLink : null, "link"),
      progress: book.progress == null ? null : integer(book.progress, 0, 100),
      current_chapter: chapter ? {
        chapterUid: identifier(chapter.chapterUid),
        chapterNumber: integer(chapter.chapterNumber, 1, 2147483647),
        chapterTitle: text(chapter.chapterTitle, 500),
      } : null,
      last_read_at: timestamp(book.lastReadAt),
    };
  }).sort((a, b) => (b.last_read_at ?? 0) - (a.last_read_at ?? 0));

  const periods = rows(snapshot.periods, 6000).map((value): ReadingPeriod => {
    const period = record(value);
    const { grain } = period;
    if (grain !== "day" && grain !== "month") return invalidSnapshot();
    const start = text(period.periodStart, 10);
    const date = new Date(start + "T00:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !Number.isFinite(date.valueOf()) ||
        date.toISOString().slice(0, 10) !== start || (grain === "month" && !start.endsWith("-01"))) return invalidSnapshot();
    return { grain, period_start: start, minutes: integer(period.minutes, 0, grain === "day" ? 1440 : 44640) };
  }).sort((a, b) => b.period_start.localeCompare(a.period_start));

  const guides = rows(snapshot.guides, 100).map((value): ReadingGuide => {
    const guide = record(value);
    return {
      book_id: identifier(guide.bookId),
      chapter_uid: identifier(guide.chapterUid),
      book_title: text(guide.bookTitle, 300),
      chapter_title: text(guide.chapterTitle, 500),
      chapter_number: integer(guide.chapterNumber, 1, 2147483647),
      markdown: text(guide.markdown, 262144),
    };
  }).sort((a, b) => a.book_title.localeCompare(b.book_title) || a.chapter_number - b.chapter_number);

  if (new Set(books.map((book) => book.book_id)).size !== books.length ||
      new Set(periods.map((period) => period.grain + ":" + period.period_start)).size !== periods.length ||
      new Set(guides.map((guide) => guide.book_id + ":" + guide.chapter_uid)).size !== guides.length) return invalidSnapshot();

  return {
    sync: { books_source_at: booksAt, time_source_at: timestamp(snapshot.readingTimeUpdatedAt), synced_at: new Date(booksAt * 1000).toISOString() },
    books, periods, guides,
  };
}

export function readingDate(now = new Date()) {
  const values = new Intl.DateTimeFormat("en-CA", {
    timeZone: READING_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(now);
  const part = (key: string) => values.find((item) => item.type === key)?.value;
  return [part("year"), part("month"), part("day")].join("-");
}

export function formatReadingMinutes(minutes: number | null | undefined) {
  if (minutes == null || !Number.isInteger(minutes) || minutes < 0) return "暂无数据";
  if (minutes < 60) return minutes + " 分钟";
  const tail = minutes % 60;
  return Math.floor(minutes / 60) + " 小时" + (tail ? " " + tail + " 分钟" : "");
}

export function safeReadingUrl(value: string | null | undefined, kind: "cover" | "link") {
  if (!value || value.length > 2000 || /[\u0000-\u0020]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || !url.hostname) return null;
    if (kind === "link" && url.protocol === "weread:") return url.href;
    if (url.protocol !== "https:") return null;
    const allowedHosts = ["qq.com", "qpic.cn", "myqcloud.com", "weread.com"];
    return allowedHosts.some((host) => url.hostname === host || url.hostname.endsWith("." + host))
      ? url.href
      : null;
  } catch {
    return null;
  }
}
