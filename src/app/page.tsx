"use client";

import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { DiaryBookModalPortal, FeaturedBookPreview } from "@/components/dashboard/featured-book-preview";
import { HomeCalendar } from "@/components/dashboard/glass-home-stats";
import { HomeDateWeather } from "@/components/dashboard/home-date-weather";
import { HomeDesktopHeader } from "@/components/dashboard/home-desktop-header";
import { HomeJournal } from "@/components/dashboard/home-journal";
import { HomeTodoCard } from "@/components/dashboard/home-todo-card";
import { getYearStats, YearDial } from "@/components/dashboard/time-hero";
import { HomeProgressSummary, TodaySection } from "@/components/dashboard/today-section";
import { HomeHabitCard } from "@/components/habits/habit-quick";
import { ReadingResumeCard } from "@/components/library/reading-sync-section";
import { RestPlanHomeCard } from "@/components/rest-plan/rest-plan-board";
import { CountUp } from "@/components/ui/count-up";
import { PageTransition } from "@/components/ui/page-transition";
import { Panel } from "@/components/ui/panel";
import { sortLogsByDate } from "@/lib/analytics";
import { toISODate } from "@/lib/date";
import { refreshLifePathState } from "@/lib/life-path-storage";
import { refreshDailyLogs, refreshQuotes, refreshTodos } from "@/lib/storage";
import { useDailyLogsStore, useQuotesStore, useTimeEntriesStore } from "@/lib/storage-store";
import { useMobileViewport, useThemeTint } from "@/lib/theme-colors";
import { useJournalDraft } from "@/lib/use-journal-draft";
import type { Quote } from "@/types";

const SERIF = '"Noto Serif SC", "Songti SC", serif';

// Mobile Home · time card with pendulum analog clock (design: OverviewScreen)
function HomePendulumCard() {
  const { year: yr, month, daysInYear, daysPassed, daysLeft, yearPct: pct } = getYearStats();

  return (
    <div
      className="rounded-[20px] p-[22px]"
      style={{
        background: "var(--m-base-light)",
        border: "1px solid var(--m-rule)",
        boxShadow: "var(--m-shadow-out)",
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex items-baseline gap-1.5">
            <span className="font-bold leading-none" style={{ fontSize: 44, color: "var(--m-ink)", letterSpacing: "-0.04em", fontFamily: "var(--m-font-display)" }}>
              {yr}
            </span>
            <span className="text-[13px]" style={{ color: "var(--m-ink3)" }}>年</span>
          </div>
          <div className="mt-3.5 flex items-center gap-4">
            <div>
              <CountUp value={String(daysPassed)} className="block font-bold leading-none" style={{ fontSize: 26, color: "var(--m-accent)", letterSpacing: "-0.03em", fontFamily: "var(--m-font-display)" }} />
              <span className="text-[11px]" style={{ color: "var(--m-ink3)" }}>天已过</span>
            </div>
            <div className="h-[26px] w-px" style={{ background: "var(--v5-rule-strong)" }} />
            <div>
              <CountUp value={String(daysLeft)} className="block font-normal leading-none" style={{ fontSize: 26, color: "var(--m-ink)", letterSpacing: "-0.03em", fontFamily: "var(--m-font-display)" }} />
              <span className="text-[11px]" style={{ color: "var(--m-ink3)" }}>天未至</span>
            </div>
          </div>
        </div>

        {/* 年轮（与桌面端 TimeHero 同一组件的紧凑版） */}
        <YearDial year={yr} month={month} daysInYear={daysInYear} daysPassed={daysPassed} size={116} compact />
      </div>

      {/* Progress bar */}
      <div className="relative mt-4" style={{ height: 1, background: "rgba(var(--v5-ink-rgb),0.10)" }}>
        <div className="absolute left-0 top-0" style={{ height: 1, width: `${pct}%`, background: "var(--m-accent)" }} />
      </div>
      <div className="mt-1.5 flex justify-between" style={{ fontSize: 10.5, color: "var(--m-ink3)" }}>
        <span>1 月</span>
        <span>已走完 {pct}%</span>
        <span>12 月</span>
      </div>

      <Link href="/timeline" className="mt-3.5 block" style={{ fontSize: 13.5, color: "var(--m-accent)", fontFamily: SERIF }}>
        翻开旧日记忆 →
      </Link>
    </div>
  );
}

function getDailyQuote(quotes: Quote[], today: Date): Quote | null {
  if (quotes.length === 0) return null;
  const startOfYear = new Date(today.getFullYear(), 0, 0);
  const dayNumber = Math.floor((today.getTime() - startOfYear.getTime()) / 86400000);
  return quotes[dayNumber % quotes.length] ?? null;
}

export default function HomePage() {
  const router = useRouter();
  const logs = useDailyLogsStore();
  const quotes = useQuotesStore();
  const timeEntries = useTimeEntriesStore();
  const compactOverview = useThemeTint() === "glass";
  const mobile = useMobileViewport();
  const [now, setNow] = useState(() => new Date());
  const [activeIndex, setActiveIndex] = useState(0);
  const [diaryModalId, setDiaryModalId] = useState<string | null>(null);
  const [calendarDate, setCalendarDate] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const today = toISODate(now);
  const focusDate = mobile ? today : calendarDate ?? today;
  const focusLog = logs.find((log) => log.date === focusDate) ?? null;
  const journal = useJournalDraft(focusDate, focusLog, false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const allLogsSorted = useMemo(() => sortLogsByDate(logs, "desc"), [logs]);
  const recentLogs = allLogsSorted.slice(0, 6);
  const safeIndex = Math.min(activeIndex, Math.max(0, recentLogs.length - 1));
  const activeEntry = recentLogs[safeIndex];
  const dailyQuote = getDailyQuote(quotes, now);

  function turnPage(offset: number) {
    const count = recentLogs.length;
    if (count <= 1) return;
    setActiveIndex((index) => (Math.min(index, count - 1) + count + offset) % count);
  }

  async function pickDate(date: string) {
    if (!(await journal.canSwitch())) return;
    if (mobile) router.push(`/daily-log?date=${date}`);
    else setCalendarDate(date);
  }

  async function refreshOverview() {
    await Promise.all([refreshDailyLogs({ force: true }), refreshTodos(), refreshQuotes(), refreshLifePathState()]);
    setRefreshVersion((value) => value + 1);
  }

  const more = (
    <>
      <div className="home-planning">
        <HomePendulumCard />
        <RestPlanHomeCard />
      </div>

      {activeEntry && (
        <Panel className="p-4 sm:p-7">
          <h2 className="home-section-title mb-4">精选记录</h2>
          <FeaturedBookPreview entry={activeEntry} onClick={() => setDiaryModalId(activeEntry.id)} />
          {recentLogs.length > 1 && (
            <div className="mt-4 flex items-center justify-between">
              <span className="v5-eyebrow">{safeIndex + 1} / {recentLogs.length}</span>
              <div className="home-featured-actions">
                <button aria-label="上一页记录" onClick={() => turnPage(-1)} type="button"><ChevronLeft size={17} /></button>
                <button aria-label="下一页记录" onClick={() => turnPage(1)} type="button"><ChevronRight size={17} /></button>
              </div>
            </div>
          )}
        </Panel>
      )}
    </>
  );

  return (
    <PageTransition className={mobile ? "home-dashboard home-mobile" : "home-dashboard home-desktop"}>
      {mobile ? (
        <>
          <HomeDateWeather date={today} />
          <HomeJournal key={today} date={today} log={focusLog} journal={journal} />
        </>
      ) : (
        <HomeDesktopHeader key={focusDate} now={now} logs={allLogsSorted} hasLog={!!focusLog}
          journal={journal} onOpenLog={setDiaryModalId} onRefresh={refreshOverview} />
      )}

      <div className="home-overview">
        <div className="home-calendar-area">
          <HomeCalendar key={mobile ? "mobile" : "desktop"} collapsible={!mobile || compactOverview} defaultMonth={!mobile}
            logs={logs} date={focusDate} onPick={pickDate} />
          {!mobile && <HomeHabitCard today={today} strip />}
        </div>
        <div className="home-overview-side">
          <div className="glass-home-duo">
            {mobile ? <HomeHabitCard today={today} /> : <HomeJournal key={focusDate} compact date={focusDate} log={focusLog} journal={journal} />}
            <HomeTodoCard showQuickAdd={!mobile} />
          </div>
          {mobile && compactOverview && <HomeProgressSummary today={today} />}
          <ReadingResumeCard compact={!mobile} refreshVersion={refreshVersion} />
          {dailyQuote && (mobile ? (
            <figure className="home-quote">
              <blockquote>{dailyQuote.text}</blockquote>
              {dailyQuote.author && <figcaption>{dailyQuote.author}</figcaption>}
            </figure>
          ) : (
            <details className="home-quote-detail">
              <summary title={dailyQuote.text}>{dailyQuote.text}</summary>
              <figure className="home-quote">
                <blockquote>{dailyQuote.text}</blockquote>
                {dailyQuote.author && <figcaption>{dailyQuote.author}</figcaption>}
              </figure>
            </details>
          ))}
        </div>
      </div>

      <TodaySection desktop={!mobile} compactProgress={mobile && compactOverview} onOpenLog={setDiaryModalId} />
      {mobile ? more : (
        <details className="home-more">
          <summary>更多概览 <ChevronDown size={15} aria-hidden="true" /></summary>
          {more}
        </details>
      )}

      <DiaryBookModalPortal
        entries={allLogsSorted}
        entryId={diaryModalId}
        timeEntries={timeEntries}
        onClose={() => setDiaryModalId(null)}
        onEdit={(entry) => {
          setDiaryModalId(null);
          window.location.href = `/daily-log?date=${entry.date}`;
        }}
      />
    </PageTransition>
  );
}
