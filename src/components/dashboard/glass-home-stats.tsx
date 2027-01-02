"use client";

import { MonthCalendarThumb } from "@/components/daily-log/month-calendar-thumb";
import type { DailyLog } from "@/types";

export function HomeCalendar({ logs, date, collapsible, defaultMonth, onPick }: {
  logs: DailyLog[];
  date: string;
  collapsible: boolean;
  defaultMonth: boolean;
  onPick: (date: string) => void;
}) {
  return <MonthCalendarThumb fullMonth collapsible={collapsible} defaultMonth={defaultMonth} logs={logs} viewingDate={date} onPick={onPick} />;
}
