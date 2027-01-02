"use client";

import { BookOpen, ChevronRight, RotateCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { getAuthSupabaseClient } from "@/lib/auth";
import { useBooks } from "@/lib/books";
import { formatReadingMinutes, readingDate, safeReadingUrl, type ReadingBook, type ReadingPeriod, type ReadingState } from "@/lib/reading-sync";
import { useReadingSource } from "@/lib/reading-source";

import styles from "./reading-sync-section.module.css";

const panel = {
  background: "var(--v5-card)", border: "1px solid var(--v5-rule)",
  borderRadius: 22, boxShadow: "var(--v5-sh-1)", color: "var(--v5-ink)",
};
const quiet = { color: "var(--v5-ink3)" };
const serif = { fontFamily: "var(--v5-serif)" };

function activeReadingBooks(client: ReturnType<typeof getAuthSupabaseClient>, owner: string, signal: AbortSignal) {
  return client.from("reading_sync_books").select("book_id,title,author,cover_url,deep_link,progress,current_chapter,last_read_at")
    .eq("owner_id", owner).eq("active", true).order("last_read_at", { ascending: false, nullsFirst: false })
    .abortSignal(signal);
}

function timeLabel(value?: number | null) {
  if (!value) return "暂无数据";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(value * 1000));
}

export function BookCover({ book, thumbnail = false }: {
  book: Pick<ReadingBook, "book_id" | "title" | "cover_url">;
  thumbnail?: boolean;
}) {
  const cover = safeReadingUrl(book.cover_url, "cover");
  let hue = 0;
  for (const char of book.title || book.book_id) hue = (hue * 31 + char.charCodeAt(0)) % 360;
  return (
    <div className={styles.cover} aria-hidden="true" style={{ "--book-hue": hue } as CSSProperties}>
      {thumbnail ? <BookOpen size={22} aria-hidden="true" /> : <span>{book.title}</span>}
      {cover && (
        // eslint-disable-next-line @next/next/no-img-element -- WeRead covers are optional external assets.
        <img src={cover} alt="" referrerPolicy="no-referrer" loading="lazy"
          onError={(event) => { event.currentTarget.hidden = true; }} />
      )}
    </div>
  );
}

export function ReadingResumeCard({ compact = false, refreshVersion = 0, detail }: {
  compact?: boolean;
  refreshVersion?: number;
  detail?: ReactNode;
}) {
  const { user, loading, source } = useReadingSource();
  const localBooks = useBooks();
  const owner = source === "sync" ? user?.id : undefined;
  const [recent, setRecent] = useState<{ owner: string; book: ReadingBook } | null>(null);

  useEffect(() => {
    if (!owner) return;
    const abort = new AbortController();
    void (async () => {
      try {
        const { data } = await activeReadingBooks(getAuthSupabaseClient(), owner, abort.signal).limit(1).maybeSingle();
        if (!abort.signal.aborted) setRecent(data ? { owner, book: data } : null);
      } catch {
        if (!abort.signal.aborted) setRecent(null);
      }
    })();
    return () => abort.abort();
  }, [owner, refreshVersion]);

  if (loading) return null;
  const synced = recent && recent.owner === owner ? recent.book : null;
  const local = source === "local" ? localBooks.filter((book) => book.status === "reading")
    .sort((first, second) => (second.updatedAt ?? second.createdAt).localeCompare(first.updatedAt ?? first.createdAt))[0] : null;
  const book = synced ?? (local ? { book_id: local.id, title: local.title, cover_url: null, progress: local.progress } : null);
  if (!book) return detail ?? null;

  return (
    <section className={compact ? `${styles.resume} ${styles.resumeCompact}` : styles.resume} aria-label="继续阅读">
      <div className={styles.resumeHeader}>
        <h2 className={styles.label}>继续阅读</h2>
        {detail}
      </div>
      <Link href={synced ? "/library#reading-room" : "/library#bookshelf"} className={styles.resumeCard}>
        <BookCover key={book.book_id} book={book} thumbnail />
        <div className="min-w-0">
          <h3 className={styles.resumeTitle} title={compact ? book.title : undefined}>{book.title}</h3>
          {!compact && synced?.current_chapter?.chapterTitle && <p className={styles.meta}>{synced.current_chapter.chapterTitle}</p>}
          <BookProgress book={book} />
        </div>
        <ChevronRight size={17} aria-hidden="true" />
      </Link>
    </section>
  );
}

export function BookProgress({ book, compact = false }: { book: Pick<ReadingBook, "title" | "progress">; compact?: boolean }) {
  if (book.progress === null) return null;
  return (
    <div className={compact ? styles.coverProgress : styles.featureProgress}>
      <progress max={100} value={book.progress} aria-label={book.title + "阅读进度"} />
      <span>{book.progress}%</span>
    </div>
  );
}

export function ReadingSyncSection({ owner }: { owner: string }) {
  const [books, setBooks] = useState<ReadingBook[] | null>(null);
  const [periods, setPeriods] = useState<ReadingPeriod[] | null>(null);
  const [sync, setSync] = useState<ReadingState | null>(null);
  const [booksError, setBooksError] = useState(false);
  const [periodsError, setPeriodsError] = useState(false);
  const [selectedId, setSelectedId] = useState<string>();
  const featureHeading = useRef<HTMLHeadingElement>(null);
  const [refresh, setRefresh] = useState(0);
  const today = readingDate();
  const month = today.slice(0, 7) + "-01";

  useEffect(() => {
    const abort = new AbortController();

    async function load() {
      const client = getAuthSupabaseClient();
      const queries = await Promise.allSettled([
        activeReadingBooks(client, owner, abort.signal),
        client.from("reading_sync_periods").select("grain,period_start,minutes").eq("owner_id", owner)
          .or("grain.eq.month,and(grain.eq.day,period_start.eq." + today + ")")
          .order("period_start", { ascending: false }).limit(180).abortSignal(abort.signal),
        client.from("reading_sync_state").select("books_source_at,time_source_at,synced_at")
          .eq("owner_id", owner).abortSignal(abort.signal).maybeSingle(),
      ] as const);
      if (abort.signal.aborted) return;
      const [shelfResult, timeResult, stateResult] = queries;
      const booksFailed = shelfResult.status === "rejected" || Boolean(shelfResult.value.error);
      const timeFailed = timeResult.status === "rejected" || Boolean(timeResult.value.error);
      setBooksError(booksFailed);
      setPeriodsError(timeFailed);
      if (shelfResult.status === "fulfilled" && !shelfResult.value.error) setBooks(shelfResult.value.data ?? []);
      if (timeResult.status === "fulfilled" && !timeResult.value.error) setPeriods(timeResult.value.data ?? []);
      if (stateResult.status === "fulfilled" && !stateResult.value.error) setSync(stateResult.value.data);
    }

    void load().catch(() => {
      if (!abort.signal.aborted) {
        setBooksError(true);
        setPeriodsError(true);
      }
    });
    return () => abort.abort();
  }, [owner, refresh, today]);

  const dayMinutes = periods?.find((row) => row.grain === "day" && row.period_start === today)?.minutes;
  const monthMinutes = periods?.find((row) => row.grain === "month" && row.period_start === month)?.minutes;
  const history = periods?.filter((row) => row.grain === "month" && row.period_start !== month) ?? [];
  const featured = books?.find((book) => book.book_id === selectedId) ?? books?.[0];
  const shelf = books?.filter((book) => book !== featured) ?? [];
  const featuredLink = featured && safeReadingUrl(featured.deep_link, "link");

  return (
    <section id="reading-room" aria-label="微信读书书架" className={styles.section}>
      <header className={styles.header}>
        <span className={styles.sectionTitle}>微信读书</span>
        <button type="button" aria-label="刷新微信读书数据" className={styles.refresh}
          onClick={() => setRefresh((n) => n + 1)}>
          <RotateCw size={17} aria-hidden="true" />
        </button>
      </header>
      <div className={styles.body}>
        {booksError && <p role="status" className={styles.meta}>书架暂时无法刷新，可点右上角重试。</p>}
        {featured ? (
          <>
            <h3 className={styles.label}>在读</h3>
            <article className={styles.feature}>
              <BookCover key={featured.book_id} book={featured} />
              <div className="min-w-0">
                <p className={styles.featureKicker}>正在读</p>
                <h4 className={styles.featureTitle} ref={featureHeading} tabIndex={-1}>{featured.title}</h4>
                {featured.author && <p className={styles.meta}>{featured.author}</p>}
                <BookProgress book={featured} />
                <p className={styles.chapter}>{featured.current_chapter?.chapterTitle ?? "暂无已确认的当前章节"}</p>
                {featured.last_read_at && <p className={styles.meta}>最近阅读 {timeLabel(featured.last_read_at)}</p>}
                {featuredLink && <a className={styles.readLink} href={featuredLink}>在微信读书打开 <span aria-hidden="true">→</span></a>}
              </div>
            </article>
          </>
        ) : !booksError && (
          <p role="status" className={styles.empty}>
            {books === null ? "正在读取微信读书书架…" : sync ? "暂无在读书目。" : "这个账号还没有同步微信读书书目。"}
          </p>
        )}
        {shelf.length > 0 && (
          <>
            <h3 className={styles.label}>书架 <span>{shelf.length} 本</span></h3>
            <ul className={styles.shelf}>{shelf.map((book) => (
              <li key={book.book_id}>
                <button type="button" className={styles.book} onClick={() => {
                  setSelectedId(book.book_id);
                  requestAnimationFrame(() => featureHeading.current?.focus());
                }}>
                  <div className={styles.bookWrap}>
                    <BookCover book={book} />
                    <BookProgress book={book} compact />
                  </div>
                  <span className={styles.bookName}>{book.title}</span>
                </button>
              </li>
            ))}</ul>
          </>
        )}
        {sync?.books_source_at && <p className={styles.freshness}>书架更新 {timeLabel(sync.books_source_at)}</p>}

        <section className="mt-6 space-y-3" aria-label="微信读书阅读时长">
          <h3 className={styles.label}>阅读时长</h3>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="p-3" style={panel}><dt style={quiet}>今日时长</dt><dd className="mt-1" style={serif}>{formatReadingMinutes(dayMinutes)}</dd></div>
            <div className="p-3" style={panel}><dt style={quiet}>本月时长</dt><dd className="mt-1" style={serif}>{formatReadingMinutes(monthMinutes)}</dd></div>
          </dl>
          {periodsError && <p role="status" className={styles.meta}>时长暂时无法刷新，可点右上角重试。</p>}
          {!periodsError && periods === null && <p role="status" className={styles.meta}>正在读取阅读时长…</p>}
          {!periodsError && periods && monthMinutes === undefined && <p className={styles.meta}>本月时长尚未从微信读书同步。</p>}
          {history.length > 0 && (
            <details className="text-sm" style={quiet}>
              <summary className="cursor-pointer py-1">历史月份</summary>
              <dl className="mt-2 space-y-1">{history.map((row) => (
                <div className="flex justify-between gap-3" key={row.period_start}>
                  <dt>{row.period_start.slice(0, 7)}</dt><dd>{formatReadingMinutes(row.minutes)}</dd>
                </div>
              ))}</dl>
            </details>
          )}
          {sync?.time_source_at && <p className={styles.freshness}>时长更新 {timeLabel(sync.time_source_at)}</p>}
        </section>
      </div>
    </section>
  );
}
