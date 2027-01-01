"use client";

import { BookOpen, Clock3, Library, RotateCw } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import ReactMarkdown from "react-markdown";

import { getAuthSupabaseClient, useAuth } from "@/lib/auth";
import { formatReadingMinutes, readingDate, safeReadingUrl } from "@/lib/reading-sync";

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
function BookCover({ book }: { book: ReadingBook }) {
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

function BookProgress({ book, compact = false }: { book: ReadingBook; compact?: boolean }) {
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
          client.from("reading_sync_books").select("book_id,title,author,cover_url,deep_link,progress,current_chapter,last_read_at")
            .eq("owner_id", owner).eq("active", true).order("last_read_at", { ascending: false, nullsFirst: false }).abortSignal(abort.signal),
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

  const featured = snapshot.books.find((book) => selected?.owner === owner && selected.id === book.book_id) ?? snapshot.books[0];
  const shelf = snapshot.books.filter((book) => book !== featured);
  const featuredLink = featured && safeReadingUrl(featured.deep_link, "link");

  return (
    <section aria-label="共读小屋" className={styles.section}>
      <header className={styles.header}>
        <div>
          <h2 className={styles.wordmark}>Reading</h2>
          <p className={styles.subtitle}>共读小屋</p>
        </div>
        <button type="button" aria-label="刷新共读数据" className={styles.refresh}
          onClick={() => setRefresh((n) => n + 1)}>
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
        {failedOwner === owner && <p role="status" className="text-xs" style={quiet}>暂时无法刷新，显示上次读取的数据。</p>}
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
                  {featuredLink && <a className={styles.readLink} href={featuredLink}>在微信读书打开 <span aria-hidden="true">→</span></a>}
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
            {byBook.size === 0 && <p className={styles.meta}>暂无已同步导读。</p>}
            {[...byBook.entries()].map(([id, guides]) => (
              <details key={id} className="mb-2 p-3" style={panel}>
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
        )}
        {tab === "time" && (
          <>
            <h3 className={styles.label}>阅读时长</h3>
            <dl className="mb-3 grid grid-cols-2 gap-3 text-sm">
              <div className="p-3" style={panel}><dt style={quiet}>今日时长</dt><dd className="mt-1 text-lg" style={serif}>{formatReadingMinutes(dayMinutes)}</dd></div>
              <div className="p-3" style={panel}><dt style={quiet}>本月时长</dt><dd className="mt-1 text-lg" style={serif}>{formatReadingMinutes(monthMinutes)}</dd></div>
            </dl>
            {history.length > 0 && <details className="text-sm" style={quiet}>
              <summary className="cursor-pointer py-1">历史月份</summary>
              <dl className="mt-2 space-y-1">{history.map((row) => (
                <div className="flex justify-between gap-3" key={row.period_start}>
                  <dt>{row.period_start.slice(0, 7)}</dt><dd>{formatReadingMinutes(row.minutes)}</dd>
                </div>
              ))}</dl>
            </details>}
          </>
        )}
        <p className={styles.freshness}>
          进度更新 {timeLabel(snapshot.sync.books_source_at)} · 时长更新 {timeLabel(snapshot.sync.time_source_at)}
        </p>
      </div>
    </section>
  );
}
