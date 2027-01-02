import { sortLogsByDate } from "@/lib/analytics";
import { getTodayISODate, parseISODate } from "@/lib/date";
import type { DailyLog } from "@/types";

function daysSinceLastLog(logs: DailyLog[]): number {
  if (logs.length === 0) return Infinity;
  const sorted = sortLogsByDate(logs, "desc");
  const last = parseISODate(sorted[0].date);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  last.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today.getTime() - last.getTime()) / 86_400_000));
}

/** Sun (0) or Mon (1) → weekly review window. */
function isWeeklyReviewDue(reference: Date = new Date()): boolean {
  const day = reference.getDay();
  return day === 0 || day === 1;
}

/** Last 3 days of the month → monthly review window. */
function isMonthlyReviewDue(reference: Date = new Date()): boolean {
  const ref = new Date(reference);
  const lastDay = new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate();
  return ref.getDate() >= lastDay - 2;
}

interface NextAction {
  message: string;
  ctaLabel: string;
  ctaHref: string;
  /** Cosmetic accent color for the card. */
  tone: "warm" | "alert" | "info";
}

/**
 * Picks the single most relevant next action based on current state.
 * Priority order:
 *   1. No log today and gap >= 1 day  → 写一条
 *   2. Weekly review window           → 进入复盘
 *   3. Default                        → 本周主线或写一条新记录
 */
export function getNextAction(
  logs: DailyLog[],
  reference: Date = new Date(),
  /** 这个周期是否已经复盘过；做过就不再提示复盘 */
  reviewDone: { week?: boolean; month?: boolean } = {},
): NextAction {
  const todayIso = getTodayISODate();
  const todayLog = logs.find((l) => l.date === todayIso);
  const gap = daysSinceLastLog(logs);

  // 1. Long gap
  if (!todayLog) {
    if (gap === Infinity) {
      return {
        message: "你还没有第一条记录",
        ctaLabel: "现在写一条 →",
        ctaHref: "/record",
        tone: "warm",
      };
    }
    if (gap >= 3) {
      return {
        message: `你已经 ${gap} 天没写日记了`,
        ctaLabel: "现在写一条 →",
        ctaHref: "/record",
        tone: "alert",
      };
    }
    if (gap >= 1) {
      return {
        message: gap === 1 ? "今天还没记 · 别让节奏断在这一天" : `已经 ${gap} 天没写了`,
        ctaLabel: "现在写一条 →",
        ctaHref: "/record",
        tone: "warm",
      };
    }
  }

  // 2. Review window（已复盘过的周期跳过）
  if (isWeeklyReviewDue(reference) && !reviewDone.week) {
    return {
      message: "本周到了复盘时间",
      ctaLabel: "进入周复盘 →",
      ctaHref: "/weekly-review",
      tone: "info",
    };
  }
  if (isMonthlyReviewDue(reference) && !reviewDone.month) {
    return {
      message: "本月接近尾声，回顾一下",
      ctaLabel: "进入月复盘 →",
      ctaHref: "/monthly-review",
      tone: "info",
    };
  }

  if (todayLog) {
    return {
      message: "今日已记录 · 节奏正稳",
      ctaLabel: "看看本周主线 →",
      ctaHref: "/week-plan",
      tone: "info",
    };
  }
  return {
    message: "记一段今天的状态",
    ctaLabel: "现在写一条 →",
    ctaHref: "/record",
    tone: "warm",
  };
}
