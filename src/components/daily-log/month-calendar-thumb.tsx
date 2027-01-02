"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useId, useMemo, useState } from "react";

import { getTodayISODate, parseISODate, toISODate } from "@/lib/date";
import type { DailyLog } from "@/types";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const HOME_WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

function mondayFirstIndex(jsDay: number): number {
  return (jsDay + 6) % 7;
}

/** 心情色阶：取当前主题强调色的深浅（原来写死的棕色和粉 / 蓝主题不搭） */
const MOOD_ALPHAS = [0.22, 0.38, 0.55, 0.72, 0.9];
function moodAlpha(mood: number): number {
  return MOOD_ALPHAS[Math.max(0, Math.min(MOOD_ALPHAS.length - 1, Math.round((mood - 2) / 2)))];
}
function moodColor(mood: number): string {
  const a = moodAlpha(mood);
  // 同色系渐变：左上浅、右下深
  return `linear-gradient(135deg, rgba(var(--v5-accent-rgb), ${(a * 0.55).toFixed(2)}), rgba(var(--v5-accent-rgb), ${a}))`;
}

const MONTH_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

type Cell =
  | { kind: "blank" }
  | {
      kind: "day";
      date: string;
      day: number;
      isToday: boolean;
      isFuture: boolean;
      isViewing: boolean;
      mood: number | null;
    };

function calendarDay(date: Date, viewingDate: string, today: string, moods: Map<string, number>): Cell {
  const iso = toISODate(date);
  return {
    kind: "day",
    date: iso,
    day: date.getDate(),
    isToday: iso === today,
    isFuture: iso > today,
    isViewing: iso === viewingDate,
    mood: moods.get(iso) ?? null,
  };
}

function shiftDay(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function buildMonthGrid(
  cursorYear: number,
  cursorMonth: number,
  viewingDate: string,
  todayIso: string,
  moodByDate: Map<string, number>,
  sundayFirst: boolean,
): Cell[] {
  const firstOfMonth = new Date(cursorYear, cursorMonth - 1, 1);
  const daysInMonth = new Date(cursorYear, cursorMonth, 0).getDate();
  const leadingBlanks = sundayFirst ? firstOfMonth.getDay() : mondayFirstIndex(firstOfMonth.getDay());

  const cells: Cell[] = [];
  for (let i = 0; i < leadingBlanks; i += 1) {
    cells.push({ kind: "blank" });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(calendarDay(new Date(cursorYear, cursorMonth - 1, day), viewingDate, todayIso, moodByDate));
  }
  while (cells.length % 7 !== 0) cells.push({ kind: "blank" });
  return cells;
}

interface MonthCalendarThumbProps {
  logs: DailyLog[];
  viewingDate: string;
  onPick: (date: string) => void;
  fullMonth?: boolean;
  collapsible?: boolean;
  defaultMonth?: boolean;
}

function CalendarSprig({ right = false }: { right?: boolean }) {
  return (
    <svg className={right ? "streak-sprig streak-sprig-right" : "streak-sprig"} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M4 44C14 34 22 22 26 6" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M10 36c-5-1-7-5-6-9 4 1 7 5 6 9zM15 29c-5-2-6-6-5-10 4 2 6 6 5 10zM20 21c-4-3-5-7-3-10 3 2 5 6 3 10zM13 38c4-3 9-3 12 0-4 3-9 3-12 0zM18 30c4-3 9-3 12-1-4 4-9 4-12 1zM22 21c4-3 8-4 11-2-3 4-8 5-11 2z"
        fill="currentColor" opacity=".55" />
      <circle cx="27" cy="5" r="2" fill="currentColor" />
    </svg>
  );
}

function CalendarStar({ lower = false }: { lower?: boolean }) {
  return (
    <svg className={lower ? "streak-star streak-star-lower" : "streak-star"} viewBox="0 0 10 10" aria-hidden="true">
      <path d="M5 0l1.2 3.8L10 5 6.2 6.2 5 10 3.8 6.2 0 5l3.8-1.2z" fill="currentColor" />
    </svg>
  );
}

export function MonthCalendarThumb({
  logs,
  viewingDate,
  onPick,
  fullMonth = false,
  collapsible = false,
  defaultMonth = false,
}: MonthCalendarThumbProps) {
  const todayIso = getTodayISODate();
  const today = parseISODate(todayIso);
  const viewingDateObj = parseISODate(viewingDate);
  const [monthCursor, setMonthCursor] = useState<Date | null>(null);
  const [weekCursor, setWeekCursor] = useState<Date | null>(null);
  const [monthExpanded, setMonthExpanded] = useState(defaultMonth);
  const daysId = useId();
  const compact = fullMonth && collapsible;
  const showWeek = compact && !monthExpanded;
  const weekDate = weekCursor ?? viewingDateObj;
  const monthDate = monthCursor ?? viewingDateObj;
  const cursor = showWeek ? weekDate : monthDate;
  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const [mobileExpanded, setMobileExpanded] = useState(false);

  const moodByDate = useMemo(() => {
    const m = new Map<string, number>();
    for (const log of logs) m.set(log.date, log.mood);
    return m;
  }, [logs]);

  const weekStart = shiftDay(weekDate, -weekDate.getDay());
  const cells = showWeek
    ? Array.from({ length: 7 }, (_, i) => calendarDay(shiftDay(weekStart, i), viewingDate, todayIso, moodByDate))
    : buildMonthGrid(year, month + 1, viewingDate, todayIso, moodByDate, fullMonth);

  function getCurrentWeekCells() {
    const viewingInCursor =
      viewingDateObj.getFullYear() === year && viewingDateObj.getMonth() === month;
    if (viewingInCursor) {
      const idx = cells.findIndex((c) => c.kind === "day" && c.date === viewingDate);
      if (idx >= 0) {
        const rowStart = Math.floor(idx / 7) * 7;
        return cells.slice(rowStart, rowStart + 7);
      }
    }

    const monday = shiftDay(viewingDateObj, -mondayFirstIndex(viewingDateObj.getDay()));
    return Array.from({ length: 7 }, (_, i) => calendarDay(shiftDay(monday, i), viewingDate, todayIso, moodByDate));
  }

  const canGoNext = showWeek
    ? toISODate(shiftDay(weekStart, 6)) < todayIso
    : year < today.getFullYear() || (year === today.getFullYear() && month < today.getMonth());

  function turn(offset: number) {
    if (offset > 0 && !canGoNext) return;
    if (showWeek) {
      const next = shiftDay(weekDate, offset * 7);
      setWeekCursor(next > today ? null : next);
    } else {
      setMonthCursor(new Date(year, month + offset, 1));
    }
  }

  function togglePeriod() {
    const viewingInMonth = year === viewingDateObj.getFullYear() && month === viewingDateObj.getMonth();
    if (showWeek) {
      setMonthCursor(new Date(year, month, 1));
    } else if (defaultMonth && viewingInMonth) {
      setWeekCursor(null);
    } else if (weekDate.getFullYear() !== year || weekDate.getMonth() !== month) {
      setWeekCursor(viewingInMonth ? null : new Date(year, month, 1));
    }
    setMonthExpanded(showWeek);
  }

  return (
    <div className={fullMonth ? "streak-month" : "daily-log-calendar"} role={fullMonth ? "group" : undefined}
      aria-label={fullMonth ? "日历" : undefined} data-view={compact ? (showWeek ? "week" : "month") : undefined}>
      {fullMonth && !compact && <><CalendarSprig /><CalendarSprig right /><CalendarStar /><CalendarStar lower /></>}
      <div className={fullMonth ? "streak-month-heading" : "flex items-start justify-between"}>
        <button
          aria-label={showWeek ? "上一周" : "上一个月"}
          className="daily-log-calendar-arrow"
          onClick={() => turn(-1)}
          type="button"
        >
          <ChevronLeft size={18} />
        </button>

        {fullMonth ? (
          <div className="streak-month-name" aria-live="polite">
            <span lang="en">{MONTH_EN[month]}</span>
            {year !== today.getFullYear() && <span className="streak-month-year">{year}</span>}
          </div>
        ) : (
          <div className="text-center">
            <div className="text-[24px] font-semibold tracking-[-0.02em]" style={{ color: "var(--v5-ink)" }}>
              {year} 年 {month + 1} 月
            </div>
            <div className="mt-1 text-xs italic" style={{ color: "var(--v5-ink3)" }}>
              {MONTH_EN[month]}, {canGoNext ? "remembered" : "in passing"}
            </div>
          </div>
        )}

        <button
          aria-label={showWeek ? "下一周" : "下一个月"}
          className="daily-log-calendar-arrow disabled:cursor-not-allowed disabled:opacity-30"
          disabled={!canGoNext}
          onClick={() => turn(1)}
          type="button"
        >
          <ChevronRight size={18} />
        </button>
        {compact ? (
          <button type="button" className="streak-month-toggle" aria-expanded={monthExpanded} aria-controls={daysId} onClick={togglePeriod}>
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z" />
            </svg>
            {showWeek ? "月视图" : "周视图"}
          </button>
        ) : fullMonth && (
          <svg className="streak-month-moon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z" />
          </svg>
        )}
      </div>

      {fullMonth && !compact && (
        <svg className="streak-month-flourish" viewBox="0 0 320 14" aria-hidden="true">
          <path d="M8 7h128M184 7h128" stroke="currentColor" strokeWidth=".8" />
          <path d="M160 1l3 6-3 6-3-6z" fill="currentColor" />
          <circle cx="146" cy="7" r="1.6" fill="currentColor" />
          <circle cx="174" cy="7" r="1.6" fill="currentColor" />
        </svg>
      )}
      <div className={fullMonth ? "streak-month-weekdays" : "mt-7 grid grid-cols-7 gap-2 text-center text-xs font-medium"} style={fullMonth ? undefined : { color: "var(--v5-ink3)" }}>
        {(fullMonth ? HOME_WEEKDAYS : WEEKDAYS).map((w, index) => (
          <div key={index} aria-label={fullMonth ? "星期" + "日一二三四五六"[index] : undefined}>{w}</div>
        ))}
      </div>

      <div id={daysId} className={fullMonth ? "streak-month-days" : "mt-3 hidden grid-cols-7 gap-2 md:grid"}>
        {cells.map((cell, i) => (
          <CalendarCell cell={cell} key={`m-${i}`} onPick={onPick} fullMonth={fullMonth} selectable={defaultMonth} />
        ))}
      </div>

      {!fullMonth && <div className="md:hidden">
        <div className="mt-3 grid grid-cols-7 gap-2">
          {(mobileExpanded ? cells : getCurrentWeekCells()).map((cell, i) => (
            <CalendarCell cell={cell} key={`mob-${i}`} onPick={onPick} />
          ))}
        </div>
        <div className="mt-4 flex justify-center">
          <button
            className="text-xs"
            onClick={() => setMobileExpanded((v) => !v)}
            style={{ color: "var(--v5-accent)" }}
            type="button"
          >
            {mobileExpanded ? "收起" : "展开整月"}
          </button>
        </div>
      </div>}
    </div>
  );
}

function CalendarCell({
  cell,
  onPick,
  fullMonth = false,
  selectable = false,
}: {
  cell: Cell;
  onPick: (date: string) => void;
  fullMonth?: boolean;
  selectable?: boolean;
}) {
  if (cell.kind === "blank") {
    return <div aria-hidden="true" className={fullMonth ? undefined : "aspect-square"} />;
  }

  const { date, day, isFuture, isViewing, mood } = cell;
  const hasMood = mood !== null;

  if (fullMonth) {
    return (
      <button
        aria-current={cell.isToday ? "date" : undefined}
        aria-pressed={selectable ? isViewing : undefined}
        aria-label={`查看 ${date}${hasMood ? "，有记录" : ""}`}
        className="streak-month-day"
        data-recorded={hasMood || undefined}
        data-viewing={isViewing || undefined}
        disabled={isFuture}
        onClick={() => onPick(date)}
        type="button"
      >
        <span>{day}</span>
      </button>
    );
  }

  return (
    <button
      aria-label={`查看 ${date}${hasMood ? ` 心情 ${mood}/10` : ""}`}
      className="daily-log-calendar-cell"
      disabled={isFuture}
      onClick={() => onPick(date)}
      style={{
        background: hasMood ? moodColor(mood) : "rgba(255, 255, 255, 0.28)",
        borderColor: isViewing
          ? "var(--v5-accent)"
          : "rgba(var(--v5-ink-rgb), 0.10)",
        // 浅色格子用正文色，深色格子用白字
        color: hasMood ? (moodAlpha(mood) >= 0.55 ? "var(--m-on-accent)" : "var(--v5-ink)") : "var(--v5-ink2)",
        opacity: isFuture ? 0.28 : 1,
        boxShadow: isViewing ? "inset 0 0 0 2px var(--v5-accent)" : undefined,
      }}
      type="button"
    >
      {day}
    </button>
  );
}
