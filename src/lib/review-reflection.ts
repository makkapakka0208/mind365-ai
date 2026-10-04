import { accountStorage } from "@/lib/account-storage";
import { hasDiaryConsent } from "@/lib/ai-consent";
﻿import { apiFetch } from "@/lib/api";
import { parseReadingHours } from "@/lib/analytics";
import { toISODate } from "@/lib/date";
import { buildReviewActivity } from "@/lib/review-activity";
import type { DailyLog, ReviewReport } from "@/types";

export type ReviewPeriod = "week" | "month" | "year";

type StoredReviewBucket = "weekly" | "monthly" | "yearly";

interface ReviewBucketMap {
  weekly: Record<string, string>;
  monthly: Record<string, string>;
  yearly: Record<string, string>;
}

export interface ReviewResponse {
  available?: boolean;
  message?: string;
  reflection?: string | null;
}

export interface ReviewSummary {
  averageMood: number;
  entries: number;
  totalReadingHours: number;
  totalStudyHours: number;
}

const REVIEW_STORAGE_KEY = "reviews";

function createEmptyReviews(): ReviewBucketMap {
  return {
    weekly: {},
    monthly: {},
    yearly: {},
  };
}

function isStringRecord(value: unknown): value is Record<string, string> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? Object.values(value).every((item) => typeof item === "string")
    : false;
}

function normalizeStoredReviews(value: unknown): ReviewBucketMap {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return createEmptyReviews();
  }

  const record = value as Record<string, unknown>;

  return {
    weekly: isStringRecord(record.weekly) ? record.weekly : {},
    monthly: isStringRecord(record.monthly) ? record.monthly : {},
    yearly: isStringRecord(record.yearly) ? record.yearly : {},
  };
}

function getReviewBucket(period: ReviewPeriod): StoredReviewBucket {
  if (period === "week") {
    return "weekly";
  }

  if (period === "month") {
    return "monthly";
  }

  return "yearly";
}

function readStoredReviews(): ReviewBucketMap {
  if (typeof window === "undefined") {
    return createEmptyReviews();
  }

  const raw = accountStorage.getItem(REVIEW_STORAGE_KEY);

  if (!raw) {
    return createEmptyReviews();
  }

  try {
    return normalizeStoredReviews(JSON.parse(raw) as unknown);
  } catch {
    return createEmptyReviews();
  }
}

function writeStoredReviews(reviews: ReviewBucketMap) {
  if (typeof window === "undefined") {
    return;
  }

  accountStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(reviews));
}

export function getCurrentWeekKey(reference: Date = new Date()): string {
  const utcDate = new Date(Date.UTC(reference.getFullYear(), reference.getMonth(), reference.getDate()));
  const day = utcDate.getUTCDay() || 7;

  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - day);

  const isoYear = utcDate.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNumber = Math.ceil((((utcDate.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);

  return `${isoYear}-W${String(weekNumber).padStart(2, "0")}`;
}

export function getCurrentMonthKey(reference: Date = new Date()): string {
  return `${reference.getFullYear()}-${String(reference.getMonth() + 1).padStart(2, "0")}`;
}

export function getCurrentYearKey(reference: Date = new Date()): string {
  return String(reference.getFullYear());
}

export function getCurrentReviewKey(period: ReviewPeriod, reference: Date = new Date()): string {
  if (period === "week") {
    return getCurrentWeekKey(reference);
  }

  if (period === "month") {
    return getCurrentMonthKey(reference);
  }

  return getCurrentYearKey(reference);
}

export function getSavedReview(period: ReviewPeriod, reference: Date = new Date()): string {
  const bucket = getReviewBucket(period);
  const key = getCurrentReviewKey(period, reference);
  const reviews = readStoredReviews();

  return reviews[bucket][key] ?? "";
}

/**
 * 这一周 / 这个月是否已经复盘过：生成过 AI 复盘，或保存过对应周期的复盘报告，都算。
 * 周一时提示的是刚过去的那一周，所以周一也把上一周算进来。
 */
export function isReviewDone(period: "week" | "month", reference: Date, reports: ReviewReport[]): boolean {
  const reviews = readStoredReviews();
  const bucket = getReviewBucket(period);

  if (period === "month") {
    const key = getCurrentMonthKey(reference);
    if (reviews[bucket][key]) return true;
    return reports.some((r) => r.period === "month" && r.rangeStart.slice(0, 7) === key);
  }

  const refs = [reference];
  if (reference.getDay() === 1) {
    const lastWeek = new Date(reference);
    lastWeek.setDate(lastWeek.getDate() - 7);
    refs.push(lastWeek);
  }
  return refs.some((ref) => {
    if (reviews[bucket][getCurrentWeekKey(ref)]) return true;
    // 该周周一（本地日期）落在报告的起止日期内
    const monday = new Date(ref);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const iso = toISODate(monday);
    return reports.some((r) => r.period === "week" && r.rangeStart <= iso && iso <= r.rangeEnd);
  });
}

export function saveReview(period: ReviewPeriod, reflection: string, reference: Date = new Date()): string {
  const bucket = getReviewBucket(period);
  const key = getCurrentReviewKey(period, reference);
  const reviews = readStoredReviews();

  reviews[bucket][key] = reflection;
  writeStoredReviews(reviews);

  return key;
}

export interface WeeklyGoals {
  weeklyStudyTarget: number;
  weeklyReadingTarget: number;
}

export function buildReviewPayload(
  period: ReviewPeriod,
  logs: DailyLog[],
  range: { end: Date; start: Date },
  summary: ReviewSummary,
  goals?: WeeklyGoals,
  includeJournalText = true,
) {
  const payload: Record<string, unknown> = {
    entries: logs.map((log) => ({
      date: log.date,
      emotionScore: log.mood,
      // 未授权读取日记时不发送正文（服务端也会兜底清空）
      journalText: includeJournalText ? log.thoughts : "",
      readingHours: parseReadingHours(log.reading),
      studyHours: log.studyHours,
    })),
    period,
    range: {
      end: toISODate(range.end),
      start: toISODate(range.start),
    },
    summary,
  };
  if (goals && (goals.weeklyStudyTarget > 0 || goals.weeklyReadingTarget > 0)) {
    payload.goals = goals;
  }
  return payload;
}

/**
 * 请求 AI 复盘。服务端以纯文本流返回正文，每收到一段就调用
 * onDelta(累计全文)，UI 可边生成边渲染；配置缺失/出错时服务端
 * 返回 JSON，走原来的一次性逻辑。
 */
export async function requestAiReflection(
  period: ReviewPeriod,
  logs: DailyLog[],
  range: { end: Date; start: Date },
  summary: ReviewSummary,
  onDelta?: (fullText: string) => void,
  goals?: WeeklyGoals,
): Promise<ReviewResponse> {
  const response = await apiFetch("/api/ai-review", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ...buildReviewPayload(period, logs, range, summary, goals, await hasDiaryConsent()),
      // 日记之外的记录（习惯、任务、待办、周末计划、金句、读书…）：没写进日记的事也要算进复盘
      activity: buildReviewActivity(range),
    }),
  });

  const contentType = response.headers.get("content-type") ?? "";

  // 非流式（错误、未配置 AI、网关不支持流）→ 原 JSON 逻辑
  if (contentType.includes("application/json")) {
    const data = (await response.json()) as ReviewResponse;
    if (!response.ok) {
      return {
        available: false,
        message: data.message ?? "AI 复盘生成失败。",
        reflection: null,
      };
    }
    return data;
  }

  if (!response.ok || !response.body) {
    return { available: false, message: "AI 复盘生成失败。", reflection: null };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let fullText = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    fullText += decoder.decode(value, { stream: true });
    if (fullText && onDelta) onDelta(fullText);
  }
  fullText = (fullText + decoder.decode()).trim();

  if (!fullText) {
    return { available: false, message: "模型没有返回有效内容。", reflection: null };
  }
  return { available: true, reflection: fullText };
}
