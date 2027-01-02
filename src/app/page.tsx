"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { DiaryBookModalPortal, FeaturedBookPreview } from "@/components/dashboard/featured-book-preview";
import { HomeCheckIn } from "@/components/dashboard/glass-home-stats";
import { HomeTodoCard } from "@/components/dashboard/home-todo-card";
import { getYearStats, YearDial } from "@/components/dashboard/time-hero";
import { TodayNote, TodaySection } from "@/components/dashboard/today-section";
import { ReadingResumeCard } from "@/components/library/reading-sync-section";
import { RestPlanHomeCard } from "@/components/rest-plan/rest-plan-board";
import { CountUp } from "@/components/ui/count-up";
import { PageTransition } from "@/components/ui/page-transition";
import { Panel } from "@/components/ui/panel";
import { sortLogsByDate } from "@/lib/analytics";
import { toISODate } from "@/lib/date";
import { useDailyLogsStore, useQuotesStore, useTimeEntriesStore } from "@/lib/storage-store";
import type { Quote } from "@/types";

function getGreeting(date: Date) {
  const hour = date.getHours();
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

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
  const logs = useDailyLogsStore();
  const quotes = useQuotesStore();
  const timeEntries = useTimeEntriesStore();
  const [now, setNow] = useState(() => new Date());
  const [activeIndex, setActiveIndex] = useState(0);
  const [diaryModalId, setDiaryModalId] = useState<string | null>(null);
  const today = toISODate(now);
  const todayLog = logs.find((log) => log.date === today);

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

  return (
    <PageTransition className="home-dashboard">
      <header className="glass-home-heading">
        <h1 lang="en" suppressHydrationWarning>{getGreeting(now)}</h1>
      </header>

      <div className="home-overview">
        <div className="home-calendar-area">
          <HomeCheckIn logs={logs} today={today} />
        </div>
        <div className="home-overview-side">
          <div className="glass-home-duo">
            <TodayNote log={todayLog} />
            <HomeTodoCard />
          </div>
          <ReadingResumeCard />
          {dailyQuote && (
            <figure className="home-quote">
              <blockquote>{dailyQuote.text}</blockquote>
              {dailyQuote.author && <figcaption>{dailyQuote.author}</figcaption>}
            </figure>
          )}
        </div>
      </div>

      <TodaySection onOpenLog={setDiaryModalId} />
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
