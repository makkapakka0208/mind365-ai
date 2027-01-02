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
