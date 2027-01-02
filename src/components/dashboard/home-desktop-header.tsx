"use client";

import { HomeDateWeather } from "@/components/dashboard/home-date-weather";
import { HomeMoodPicker } from "@/components/dashboard/home-journal";
import { toISODate } from "@/lib/date";
import type { useJournalDraft } from "@/lib/use-journal-draft";

function getGreeting(date: Date) {
  const hour = date.getHours();
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function HomeDesktopHeader({ now, hasLog, journal }: {
  now: Date;
  hasLog: boolean;
  journal: ReturnType<typeof useJournalDraft>;
}) {
  return (
    <header className="home-desktop-header">
      <div>
        <h1 lang="en" suppressHydrationWarning>{getGreeting(now)}</h1>
        <div className="home-desktop-date">
          <time dateTime={toISODate(now)} suppressHydrationWarning>
            {now.getFullYear()}年{now.getMonth() + 1}月{now.getDate()}日 · 周{"日一二三四五六"[now.getDay()]}
          </time>
          <HomeDateWeather date={toISODate(now)} inline />
        </div>
      </div>
      <div className="home-desktop-tools">
        <span lang="en">MOOD</span>
        <HomeMoodPicker hasLog={hasLog} journal={journal} />
      </div>
    </header>
  );
}
