"use client";

import { BookOpen, ChevronRight, Clock3, Library, RotateCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import ReactMarkdown from "react-markdown";

import { getAuthSupabaseClient, useAuth } from "@/lib/auth";
import { useBooks } from "@/lib/books";
import { formatReadingMinutes, readingDate, safeReadingUrl } from "@/lib/reading-sync";
import { useGlassMobile } from "@/lib/theme-colors";

import styles from "./reading-sync-section.module.css";

type ReadingState = { books_source_at: number | null; time_source_at: number | null; synced_at: string };
type Chapter = { chapterUid: string; chapterNumber: number; chapterTitle: string };
type ReadingBook = {
  book_id: string;
  title: string;
  author: string;
  cover_url: string | null;
  deep_link: string | null;
  progress: number | null;
  current_chapter: Chapter | null;
  last_read_at: number | null;
};
type ReadingPeriod = { grain: "day" | "month"; period_start: string; minutes: number };
type Guide = { book_id: string; chapter_uid: string; book_title: string; chapter_title: string; chapter_number: number };
type Snapshot = { owner: string; sync: ReadingState; books: ReadingBook[]; periods: ReadingPeriod[]; guides: Guide[] };

const panel = {
  background: "var(--v5-card)", border: "1px solid var(--v5-rule)",
  borderRadius: 22, boxShadow: "var(--v5-sh-1)", color: "var(--v5-ink)",
};
const quiet = { color: "var(--v5-ink3)" };
const serif = { fontFamily: "var(--v5-serif)" };

const readingTabs = [
  { id: "shelf", label: "书架", Icon: Library },
  { id: "guides", label: "导读", Icon: BookOpen },
  { id: "time", label: "时长", Icon: Clock3 },
] as const;
type ReadingTab = (typeof readingTabs)[number]["id"];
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

function GuideReader({ owner, guide }: { owner: string; guide: Guide }) {
  const [markdown, setMarkdown] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    async function fetchGuide() {
      try {
        const result = await getAuthSupabaseClient().from("reading_sync_guides").select("markdown")
          .eq("owner_id", owner).eq("book_id", guide.book_id).eq("chapter_uid", guide.chapter_uid)
          .abortSignal(abort.signal).maybeSingle();
        if (abort.signal.aborted) return;
        if (result.error || !result.data) setError(true);
        else setMarkdown(result.data.markdown);
      } catch {
        if (!abort.signal.aborted) setError(true);
      }
    }
    void fetchGuide();
    return () => abort.abort();
  }, [owner, guide.book_id, guide.chapter_uid, retry]);

  if (error) return (
    <button type="button" className="text-sm underline" onClick={() => { setError(false); setRetry((n) => n + 1); }}>
      导读加载失败，重试
    </button>
  );
  if (markdown === null) return <p aria-live="polite" className="text-sm" style={quiet}>正在加载导读…</p>;
  return (
    <div className="space-y-3 break-words text-sm leading-7 [&_h1]:text-xl [&_h2]:text-base [&_h2]:font-semibold [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5">
      <ReactMarkdown skipHtml components={{
        img: () => null,
        a: ({ children }) => <span>{children}</span>,
      }}>{markdown}</ReactMarkdown>
    </div>
  );
}

// Matches the original shelf's stable cover colors, spine and 3:4 proportions.
function BookCard({ book }: { book: ReadingBook }) {
  const cover = safeReadingUrl(book.cover_url, "cover");
  const link = safeReadingUrl(book.deep_link, "link");
  const section = book.current_chapter;
  return (
    <li style={panel} className="min-w-0 p-3 sm:p-4">
      <div className="flex items-start gap-3">
        <div className="relative grid aspect-[3/4] w-12 shrink-0 place-items-center overflow-hidden rounded-md"
          style={{ background: "rgba(var(--v5-accent-rgb),0.08)", color: "var(--v5-accent)" }}>
          <BookOpen size={17} aria-hidden="true" />
          {cover && (
            // eslint-disable-next-line @next/next/no-img-element -- Covers use optional third-party URLs.
            <img className="absolute inset-0 h-full w-full object-cover" src={cover} alt="" referrerPolicy="no-referrer"
              loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-base font-semibold" style={serif}>{book.title}</h3>
          {book.author && <p className="text-xs" style={quiet}>{book.author}</p>}
          <p className="mt-2 break-words text-xs" style={quiet}>{section?.chapterTitle ?? "暂无已确认的当前章节"}</p>
          {book.progress !== null && (
            <div className="mt-1.5 flex items-center gap-2">
              <progress className="h-1.5 min-w-0 flex-1 accent-[var(--v5-accent)]" max={100} value={book.progress} aria-label="阅读进度" />
              <span className="text-xs">{book.progress}%</span>
            </div>
          )}
          {book.last_read_at && <p className="mt-1.5 text-xs" style={quiet}>最近阅读 {timeLabel(book.last_read_at)}</p>}
          {link && <a className="mt-2 inline-block text-xs underline" href={link}>在微信读书打开</a>}
        </div>
      </div>
    </li>
  );
}

function BookCover({ book }: { book: Pick<ReadingBook, "book_id" | "title" | "cover_url"> }) {
  const cover = safeReadingUrl(book.cover_url, "cover");
  let hue = 0;
  for (const char of book.title || book.book_id) hue = (hue * 31 + char.charCodeAt(0)) % 360;
  return (
    <div className={styles.cover} aria-hidden="true" style={{ "--book-hue": hue } as CSSProperties}>
      <span>{book.title}</span>
      {cover && (
        // eslint-disable-next-line @next/next/no-img-element -- WeRead covers are optional external assets.
        <img src={cover} alt="" referrerPolicy="no-referrer" loading="lazy"
          onError={(event) => { event.currentTarget.hidden = true; }} />
      )}
    </div>
  );
}

export function ReadingResumeCard() {
  const { user, loading } = useAuth();
  const owner = user?.id;
  const localBooks = useBooks();
  const [recent, setRecent] = useState<{ owner: string; book: ReadingBook } | null>(null);

  useEffect(() => {
    if (!owner || loading) return;
    const userId = owner;
    const abort = new AbortController();
    const client = getAuthSupabaseClient();

    async function load() {
      const { data, error } = await activeReadingBooks(client, userId, abort.signal).limit(1).maybeSingle();
      if (abort.signal.aborted) return;
      setRecent(!error && data ? { owner: userId, book: data } : null);
    }

    void load().catch(() => {
      if (!abort.signal.aborted) setRecent(null);
    });
    return () => abort.abort();
  }, [owner, loading]);

  if (loading) return null;
  const synced = recent?.owner === owner ? recent?.book : undefined;
  const local = localBooks.filter((book) => book.status === "reading")
    .sort((first, second) => (second.updatedAt ?? second.createdAt).localeCompare(first.updatedAt ?? first.createdAt))[0];
  const book = synced ?? (local ? { book_id: local.id, title: local.title, cover_url: null, progress: local.progress } : null);
  if (!book) return null;

  return (
    <section className={styles.resume} aria-label="继续阅读">
      <h2 className={styles.label}>继续阅读</h2>
      <Link href={synced ? "/library#reading-room" : "/library#bookshelf"} className={styles.resumeCard}>
        <BookCover key={book.book_id} book={book} />
        <div className="min-w-0">
          <h3 className={styles.resumeTitle}>{book.title}</h3>
          {synced?.current_chapter?.chapterTitle && <p className={styles.meta}>{synced.current_chapter.chapterTitle}</p>}
          <BookProgress book={book} />
        </div>
        <ChevronRight size={17} aria-hidden="true" />
      </Link>
    </section>
  );
}

function BookProgress({ book, compact = false }: { book: Pick<ReadingBook, "title" | "progress">; compact?: boolean }) {
  if (book.progress === null) return null;
  return (
    <div className={compact ? styles.coverProgress : styles.featureProgress}>
      <progress max={100} value={book.progress} aria-label={book.title + "阅读进度"} />
      <span>{book.progress}%</span>
    </div>
  );
}

export function ReadingSyncSection() {
  const { user, loading } = useAuth();
  const mobileShelf = useGlassMobile();
  const owner = user?.id;
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [failedOwner, setFailedOwner] = useState<string | null>(null);
  const [tab, setTab] = useState<ReadingTab>("shelf");
  const [selected, setSelected] = useState<{ owner: string; id: string } | null>(null);
  const featureHeading = useRef<HTMLHeadingElement>(null);
  const [openGuide, setOpenGuide] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const today = readingDate();
  const month = today.slice(0, 7) + "-01";
  useEffect(() => {
    if (!owner || loading) return;
    const abort = new AbortController();

    async function load() {
      if (!owner) return;
      try {
        const client = getAuthSupabaseClient();
        const base = await client.from("reading_sync_state").select("books_source_at,time_source_at,synced_at")
          .eq("owner_id", owner).abortSignal(abort.signal).maybeSingle();
        if (abort.signal.aborted) return;
        if (base.error) throw base.error;
        if (!base.data) {
          setSnapshot((prior) => prior?.owner === owner ? null : prior);
          return;
        }
        const [books, periods, guides] = await Promise.all([
          activeReadingBooks(client, owner, abort.signal),
          client.from("reading_sync_periods").select("grain,period_start,minutes").eq("owner_id", owner)
            .or("grain.eq.month,period_start.eq." + today).order("period_start", { ascending: false }).limit(180).abortSignal(abort.signal),
          client.from("reading_sync_guides").select("book_id,chapter_uid,book_title,chapter_title,chapter_number")
            .eq("owner_id", owner).order("book_title").order("chapter_number").limit(1000).abortSignal(abort.signal),
        ]);
        if (abort.signal.aborted) return;
        if (books.error || periods.error || guides.error) throw books.error ?? periods.error ?? guides.error;
        setSnapshot({ owner, sync: base.data, books: books.data ?? [], periods: periods.data ?? [], guides: guides.data ?? [] });
        setFailedOwner(null);
      } catch {
        if (!abort.signal.aborted) setFailedOwner(owner);
      }
    }
    void load();
    return () => abort.abort();
  }, [owner, loading, refresh, today]);

  if (loading || !owner || snapshot?.owner !== owner) return null;

  const dayMinutes = snapshot.periods.find((row) => row.grain === "day" && row.period_start === today)?.minutes;
  const monthMinutes = snapshot.periods.find((row) => row.grain === "month" && row.period_start === month)?.minutes;
  const history = snapshot.periods.filter((row) => row.grain === "month" && row.period_start !== month);
  const byBook = new Map<string, Guide[]>();
  for (const guide of snapshot.guides) {
    const current = byBook.get(guide.book_id) ?? [];
    current.push(guide);
    byBook.set(guide.book_id, current);
  }

  const guideList = (
    <>
      {byBook.size === 0 && <p className="text-sm" style={quiet}>暂无已同步导读。</p>}
      {[...byBook.entries()].map(([id, guides]) => (
        <details key={id} className="mb-2 p-3" style={panel} open={mobileShelf && openGuide?.startsWith(owner + ":" + id + ":") || undefined}>
          <summary className="cursor-pointer text-sm" style={serif}>{guides[0].book_title} · {guides.length} 章</summary>
          <ul className="mt-2 space-y-2">{guides.map((guide) => {
            const key = owner + ":" + id + ":" + guide.chapter_uid;
            return <li key={key}>
              <button type="button" className="w-full py-2 text-left text-sm underline"
                aria-expanded={openGuide === key}
                onClick={() => setOpenGuide((prior) => prior === key ? null : key)}>
                第 {guide.chapter_number} 章 · {guide.chapter_title}
              </button>
              {openGuide === key && <GuideReader key={key} owner={owner} guide={guide} />}
            </li>;
          })}</ul>
        </details>
      ))}
    </>
  );
  const readingTime = (
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="p-3" style={panel}><dt style={quiet}>今日时长</dt><dd className="mt-1" style={serif}>{formatReadingMinutes(dayMinutes)}</dd></div>
        <div className="p-3" style={panel}><dt style={quiet}>本月时长</dt><dd className="mt-1" style={serif}>{formatReadingMinutes(monthMinutes)}</dd></div>
      </dl>
  );
  const monthHistory = history.length > 0 && (
    <details className="text-sm" style={quiet}>
        <summary className="cursor-pointer py-1">历史月份</summary>
        <dl className="mt-2 space-y-1">{history.map((row) => (
          <div className="flex justify-between gap-3" key={row.period_start}>
            <dt>{row.period_start.slice(0, 7)}</dt><dd>{formatReadingMinutes(row.minutes)}</dd>
          </div>
        ))}</dl>
    </details>
  );
  const freshness = <>进度更新 {timeLabel(snapshot.sync.books_source_at)} · 时长更新 {timeLabel(snapshot.sync.time_source_at)}</>;
  const retryReading = () => setRefresh((n) => n + 1);
  const refreshError = failedOwner === owner
    ? <p role="status" className="text-xs" style={quiet}>暂时无法刷新，显示上次读取的数据。</p>
    : null;

  if (!mobileShelf) {
    return (
      <section aria-label="共读小屋" className="space-y-4 p-4 sm:p-6" style={panel}>
        <header className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="v5-eyebrow">微信读书</span>
            <h2 className="text-xl font-semibold" style={serif}>共读小屋</h2>
          </div>
          <button type="button" aria-label="刷新共读数据" className="inline-flex items-center gap-1.5 rounded-full px-2 py-2 text-xs"
            style={quiet} onClick={retryReading}>
            <RotateCw size={13} aria-hidden="true" />刷新
          </button>
        </header>
        {readingTime}
        <p className="text-xs leading-5" style={quiet}>{freshness}</p>
        {refreshError}
        {monthHistory}
        <div>
          <h3 className="mb-2 v5-eyebrow">正在读</h3>
          {snapshot.books.length ? (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">{snapshot.books.map((book) => (
              <BookCard key={book.book_id} book={book} />
            ))}</ul>
          ) : <p className="text-sm" style={quiet}>暂无在读书目。</p>}
        </div>
        <div>
          <h3 className="mb-2 v5-eyebrow">已同步导读</h3>
          {guideList}
        </div>
      </section>
    );
  }

  const featured = snapshot.books.find((book) => selected?.owner === owner && selected.id === book.book_id) ?? snapshot.books[0];
  const shelf = snapshot.books.filter((book) => book !== featured);
  const featuredLink = featured && safeReadingUrl(featured.deep_link, "link");
  const featuredGuide = featured && byBook.get(featured.book_id)
    ?.find((guide) => guide.chapter_uid === featured.current_chapter?.chapterUid);

  return (
    <section id="reading-room" aria-label="共读小屋" className={styles.section}>
      <header className={styles.header}>
        <h2 className={styles.sectionTitle}>共读小屋</h2>
        <button type="button" aria-label="刷新共读数据" className={styles.refresh}
          onClick={retryReading}>
          <RotateCw size={17} aria-hidden="true" />
        </button>
      </header>
      <div className={styles.tabs} role="group" aria-label="共读小屋栏目">
        {readingTabs.map(({ id, label, Icon }) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
            <Icon size={17} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      <div className={styles.body}>
        {refreshError}
        {tab === "shelf" && (
          <>
            <h3 className={styles.label}>在读</h3>
            {featured ? (
              <article className={styles.feature}>
                <BookCover key={featured.book_id} book={featured} />
                <div className="min-w-0">
                  <h4 className={styles.featureTitle} ref={featureHeading} tabIndex={-1}>{featured.title}</h4>
                  {featured.author && <p className={styles.meta}>{featured.author}</p>}
                  <BookProgress book={featured} />
                  <p className={styles.chapter}>{featured.current_chapter?.chapterTitle ?? "暂无已确认的当前章节"}</p>
                  {featured.last_read_at && <p className={styles.meta}>最近阅读 {timeLabel(featured.last_read_at)}</p>}
                  {featuredGuide && (
                    <button type="button" className={styles.readLink} onClick={() => {
                      setTab("guides");
                      setOpenGuide(owner + ":" + featuredGuide.book_id + ":" + featuredGuide.chapter_uid);
                    }}>
                      查看本章导读 <span aria-hidden="true">→</span>
                    </button>
                  )}
                  {featuredLink && <a className={featuredGuide ? styles.secondaryLink : styles.readLink} href={featuredLink}>在微信读书打开 <span aria-hidden="true">→</span></a>}
                </div>
              </article>
            ) : <p className={styles.meta}>暂无在读书目。</p>}
            {shelf.length > 0 && (
              <>
                <h3 className={styles.label}>书架 <span>{shelf.length} 本</span></h3>
                <ul className={styles.shelf}>{shelf.map((book) => (
                  <li key={book.book_id}>
                    <button type="button" className={styles.book} onClick={() => {
                      setSelected({ owner, id: book.book_id });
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
          </>
        )}
        {tab === "guides" && (
          <>
            <h3 className={styles.label}>已同步导读</h3>
            {guideList}
          </>
        )}
        {tab === "time" && (
          <>
            <h3 className={styles.label}>阅读时长</h3>
            {readingTime}
            <div className="mt-3">{monthHistory}</div>
          </>
        )}
        <p className={styles.freshness}>{freshness}</p>
      </div>
    </section>
  );
}
