"use client";

import { CalendarDays, CheckCircle2, ChevronDown, ChevronUp, Paperclip } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useCallback, useEffect, useMemo, useState } from "react";

import { MonthCalendarThumb } from "@/components/daily-log/month-calendar-thumb";
import { DiaryBookModalPortal } from "@/components/dashboard/featured-book-preview";
import { Button } from "@/components/ui/button";
import { ImageUploader } from "@/components/ui/image-uploader";
import { PageTransition, StaggerItem } from "@/components/ui/page-transition";
import { Textarea } from "@/components/ui/textarea";
import { sortLogsByDate } from "@/lib/analytics";
import { getTodayISODate, getWeekRange, parseISODate, toISODate } from "@/lib/date";
import { isBase64DataUrl, migrateBase64Images } from "@/lib/image-storage";
import {
  calculateAlignmentScore,
  calculateAlignmentScoreWeighted,
  detectActions,
  fuseActions,
  goalsToDirections,
} from "@/lib/life-path";
import { detectActionsByRules } from "@/lib/life-path-rules";
import { loadGoals } from "@/lib/life-path-storage";
import { saveDailyLog, updateDailyLog } from "@/lib/storage";
import { useDailyLogsStore, useTimeEntriesStore } from "@/lib/storage-store";
import { useImageMigration } from "@/lib/use-image-migration";
import { useJournalDraft } from "@/lib/use-journal-draft";
import { captureStorageScope } from "@/lib/account-storage";
import type { DailyLog } from "@/types";
import type { AlignmentResult, UserGoal } from "@/types/life-path";

// ── Score helpers ─────────────────────────────────────────────────────────────

function scoreColor(score: number): string {
  if (score >= 65) return "#4a9b6f";
  if (score >= 40) return "#c4813a";
  return "#c0392b";
}

function scoreBg(score: number): string {
  if (score >= 65) return "rgba(74,155,111,0.10)";
  if (score >= 40) return "rgba(196,129,58,0.10)";
  return "rgba(192,57,43,0.08)";
}

function computeAlignment(content: string, goals: UserGoal[]): AlignmentResult | null {
  if (!content.trim()) return null;

  const directions = goalsToDirections(goals);

  if (directions.length > 0) {
    const detectedActions = detectActions(content, directions);
    return calculateAlignmentScore(
      { id: "temp", date: "", content, detectedActions },
      directions,
    );
  }

  // No goals with behaviors configured — fall back to universal rule matching.
  const ruleActions = detectActionsByRules(content);
  if (ruleActions.length === 0) return null;
  const { score } = calculateAlignmentScoreWeighted(fuseActions(ruleActions, []));
  return {
    score,
    positiveMatches: ruleActions.filter((a) => a.category === "positive").map((a) => a.type),
    negativeMatches: ruleActions.filter((a) => a.category === "negative").map((a) => a.type),
    breakdown: [],
  };
}

const MOODS = [
  { emoji: "😔", label: "很低落", value: 2 },
  { emoji: "😐", label: "平静", value: 4 },
  { emoji: "🙂", label: "还可以", value: 6 },
  { emoji: "😊", label: "开心", value: 8 },
  { emoji: "😄", label: "很好", value: 10 },
] as const;

function createId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `log-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getTagList(value: string) {
  return value
    .split(/[,\s，、]+/)
    .map((tag) => tag.trim().replace(/^#/, ""))
    .filter(Boolean);
}

function RecentEntryButton({
  active,
  log,
  onClick,
  alignmentScore,
}: {
  active: boolean;
  log: DailyLog;
  onClick: () => void;
  alignmentScore?: number;
}) {
  const preview = log.thoughts.trim().replace(/\s+/g, " ").slice(0, 82);

  return (
    <button
      className="group w-full rounded-[18px] px-4 py-3 text-left transition duration-300 hover:-translate-y-0.5"
      onClick={onClick}
      style={{
        background: active ? "rgba(156, 98, 58, 0.16)" : "var(--m-paper-soft)",
        border: `1px solid ${active ? "rgba(156, 98, 58, 0.28)" : "rgba(130, 89, 57, 0.10)"}`,
        boxShadow: active ? "0 14px 26px rgba(110, 72, 43, 0.10)" : "none",
      }}
      type="button"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs tracking-[0.14em]" style={{ color: "var(--v5-ink3)" }}>
          {log.date.slice(5).replace("-", "/")}
        </span>
        <div className="flex items-center gap-2">
          {alignmentScore !== undefined && (
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums"
              style={{ background: scoreBg(alignmentScore), color: scoreColor(alignmentScore) }}
            >
              {alignmentScore}
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-xs italic" style={{ color: "var(--v5-ink2)" }}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: "#99643f" }} />
            mood {log.mood}/10
          </span>
        </div>
      </div>
      <p className="mt-3 line-clamp-2 text-sm leading-7" style={{ color: "var(--v5-ink2)" }}>
        {preview || "这一页还留着安静的空白。"}
      </p>
      {log.tags.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {log.tags.slice(0, 3).map((tag) => (
            <span className="text-xs italic" key={tag} style={{ color: "var(--v5-accent)" }}>
              #{tag}
            </span>
          ))}
        </div>
      ) : null}
    </button>
  );
}

export default function DailyLogPage() {
  return (
    <Suspense>
      <DailyLogInner />
    </Suspense>
  );
}

function DailyLogInner() {
  const todayIso = getTodayISODate();
  const searchParams = useSearchParams();
  const requestedDate = searchParams.get("date");
  const initialDate = requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
    && toISODate(parseISODate(requestedDate)) === requestedDate ? requestedDate : todayIso;
  const allLogs = useDailyLogsStore();
  const timeEntries = useTimeEntriesStore();
  const logs = sortLogsByDate(allLogs, "desc");
  const recentLogs = logs.slice(0, 4);

  const [viewingDate, setViewingDate] = useState(initialDate);
  const [diaryModalId, setDiaryModalId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [alignmentResult, setAlignmentResult] = useState<AlignmentResult | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [goals, setGoals] = useState<UserGoal[]>([]);

  useEffect(() => {
    setGoals(loadGoals());
  }, []);

  useImageMigration();

  const existingLog = useMemo(
    () => allLogs.find((log) => log.date === viewingDate) ?? null,
    [allLogs, viewingDate],
  );
  const { draft, status: draftStatus, change, markSaved, canSwitch } = useJournalDraft(viewingDate, existingLog);
  const { mood, thoughts, tags, images } = draft;
  const setMood = (value: number) => change("mood", value);
  const setThoughts = (value: string) => change("thoughts", value);
  const setTags = (value: string) => change("tags", value);
  const [tagDraft, setTagDraft] = useState("");
  const setImages = (value: string[]) => change("images", value);
  const pickDate = async (date: string) => {
    if (date === viewingDate || isSaving) return;
    if (!(await canSwitch())) return;
    setViewingDate(date);
  };
  const isFuture = viewingDate > todayIso;
  const weekStart = getWeekRange(parseISODate(viewingDate)).start;
  const journalWeek = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart);
    date.setDate(date.getDate() + index);
    return { date: toISODate(date), day: date.getDate(), weekday: "日一二三四五六"[date.getDay()] };
  });
  const recordedDays = new Set(allLogs.map((log) => log.date));
  const masthead = useMemo(() => {
    const [y, m, d] = viewingDate.split("-").map(Number);
    const sameYear = y === Number(todayIso.slice(0, 4));
    const weekday = "周" + "日一二三四五六"[new Date(y, m - 1, d).getDay()];
    const line = viewingDate === todayIso
      ? "把今天的故事，轻轻留在这里。"
      : isFuture
        ? "这一天还没有到来。"
        : "回到这一天，补上或重读它的故事。";
    return {
      title: `${sameYear ? "" : `${y} 年 `}${m} 月 ${d} 日`,
      weekday,
      line,
    };
  }, [viewingDate, todayIso, isFuture]);
  const tagList = useMemo(() => getTagList(tags), [tags]);
  /** 把输入框里的文字转成标签，合并进已有标签（去重） */
  const commitTagDraft = (raw: string) => {
    const added = getTagList(raw).filter((t) => !tagList.includes(t));
    if (added.length) setTags([...tagList, ...added].map((t) => `#${t}`).join(" "));
    setTagDraft("");
  };

  // 常用标签：所有日记里出现最多的 6 个，排除已经加上的
  const suggestedTags = useMemo(() => {
    const count = new Map<string, number>();
    for (const log of allLogs) for (const tag of log.tags) count.set(tag, (count.get(tag) ?? 0) + 1);
    return [...count.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([tag]) => tag)
      .filter((tag) => !tagList.includes(tag))
      .slice(0, 6);
  }, [allLogs, tagList]);
  const activeMood = MOODS.reduce((nearest, item) => (
    Math.abs(item.value - mood) < Math.abs(nearest.value - mood) ? item : nearest
  ), MOODS[0]);

  useEffect(() => {
    setMessage("");
    setAlignmentResult(null);
    setShowBreakdown(false);
  }, [viewingDate]);

  useEffect(() => {
    if (!existingLog) return;
    const hasBase64 = existingLog.images?.some(isBase64DataUrl);
    if (!hasBase64) return;

    let cancelled = false;
    (async () => {
      const { urls, changed } = await migrateBase64Images(existingLog.images ?? []);
      if (cancelled || !changed) return;
      await updateDailyLog({ ...existingLog, images: urls });
    })();
    return () => {
      cancelled = true;
    };
  }, [existingLog]);

  const onSubmit = useCallback(async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isFuture || isSaving) return;
    const active = captureStorageScope();

    setIsSaving(true);
    setMessage("");

    try {
      const baseFields = {
        date: viewingDate,
        images,
        mood,
        reading: existingLog?.reading ?? "",
        studyHours: existingLog?.studyHours ?? 0,
        tags: [...new Set([...tagList, ...getTagList(tagDraft)])],
        thoughts: thoughts.trim(),
      };

      const result = existingLog
        ? await updateDailyLog({ ...existingLog, ...baseFields }, draft.base)
        : await saveDailyLog({
            id: createId(),
            createdAt: new Date().toISOString(),
            ...baseFields,
          });

      if (!active()) return;
      markSaved(draft, result.logs.find(log => log.date === viewingDate && log.thoughts === thoughts.trim()));
      setMessage(result.synced ? "已保存，并同步到 Supabase。" : "已保存到本地，等待云端同步。");
      const freshGoals = loadGoals();
      setGoals(freshGoals);
      setAlignmentResult(computeAlignment(thoughts.trim(), freshGoals));
      setShowBreakdown(false);
    } catch (error) {
      setMessage(`保存失败：${error instanceof Error ? error.message : "未知错误"}`);
    } finally {
      setIsSaving(false);
    }
  }, [existingLog, images, isFuture, isSaving, mood, tagList, tagDraft, thoughts, viewingDate, draft, markSaved]);

  return (
    <>
      <PageTransition className="daily-log-v5 mx-auto max-w-[1460px] space-y-6 pb-8">
        {/* 刊头：日期即标题，那句话退为斜体副标题；无卡片，底部一条发丝线 */}
        <header className="daily-log-masthead">
          <h1 className="daily-log-masthead-title">{masthead.title}</h1>
          <p className="daily-log-masthead-sub">
            {masthead.weekday} · {masthead.line}
          </p>
        </header>

        <div className="glass-diary-week" role="group" aria-label="选择记录日期">
          {journalWeek.map(({ date, day, weekday }) => (
            <button
              key={date}
              type="button"
              aria-label={`${date}，周${weekday}${recordedDays.has(date) ? "，有记录" : ""}`}
              aria-pressed={date === viewingDate}
              aria-current={date === todayIso ? "date" : undefined}
              data-recorded={recordedDays.has(date) || undefined}
              disabled={isSaving}
              onClick={() => void pickDate(date)}
            >
              <span>{weekday}</span>
              <strong>{day}</strong>
            </button>
          ))}
        </div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_540px]">
          <StaggerItem index={0}>
            <form className="daily-log-paper" id="journal-form" onSubmit={onSubmit}>
              {draftStatus && <p className="mb-3 text-sm" role="status">{draftStatus}</p>}
              <div className="daily-log-paper-header mb-7 flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="v5-eyebrow">WRITING SPACE</p>
                  <h2 className="mt-3 text-[28px] font-semibold leading-tight tracking-[-0.02em]" style={{ color: "var(--v5-ink)" }}>
                    {existingLog ? "继续整理这一页" : "写一页新的日记"}
                  </h2>
                </div>
                <Button
                  className="daily-log-save rounded-full px-7"
                  disabled={isSaving || isFuture}
                  size="lg"
                  type="submit"
                  variant="primary"
                >
                  <Paperclip className="mr-2" size={16} />
                  {isSaving ? "保存中..." : existingLog ? "写下来" : "保存日记"}
                </Button>
              </div>

              <section>
                <div className="mb-5 flex items-center justify-between gap-3">
                  <p className="text-sm font-medium" style={{ color: "var(--v5-ink)" }}>
                    今天的心情
                  </p>
                  <span className="text-sm italic" style={{ color: "var(--v5-ink3)" }}>
                    {activeMood.label} · mood {mood}/10
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-2 sm:gap-3">
                  {MOODS.map((item) => {
                    const selected = item.value === activeMood.value;
                    return (
                      <button
                        className="daily-log-mood"
                        aria-pressed={selected}
                        key={item.value}
                        onClick={() => setMood(item.value)}
                        style={{
                          background: selected ? "var(--m-paper-hi)" : "var(--m-paper-soft)",
                          borderColor: selected ? "rgba(var(--v5-accent-rgb), 0.55)" : "var(--v5-rule)",
                          boxShadow: selected
                            ? "0 10px 24px rgba(var(--v5-accent-rgb), 0.18)"
                            : "0 6px 16px rgba(var(--v5-shadow-rgb), 0.05)",
                        }}
                        type="button"
                      >
                        <span className="block text-lg leading-tight sm:text-2xl">{item.emoji}</span>
                        <span className="mt-0.5 block whitespace-nowrap text-[11.5px] sm:mt-1.5 sm:text-sm" style={{ color: selected ? "var(--v5-accent)" : "var(--v5-ink3)" }}>
                          {item.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="mt-8">
                <Textarea
                  className="daily-log-textarea"
                  onChange={(event) => setThoughts(event.target.value)}
                  placeholder="今天发生了什么？从一个画面、一句话、一个念头开始就好..."
                  value={thoughts}
                />
                <div className="mt-3 space-y-2 text-xs" style={{ color: "var(--v5-ink3)" }}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span>{thoughts.length} 字</span>
                    {message ? (
                      <div
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5"
                        style={{ background: "rgba(74,155,111,0.08)", color: "var(--m-success)" }}
                      >
                        <CheckCircle2 size={13} />
                        <span>{message}</span>
                        {alignmentResult && (
                          <>
                            <span className="opacity-30">·</span>
                            <span style={{ color: "var(--v5-ink3)" }}>对齐分</span>
                            <div
                              className="relative h-1.5 w-14 overflow-hidden rounded-full"
                              style={{ background: "rgba(0,0,0,0.08)" }}
                            >
                              <div
                                className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
                                style={{
                                  width: `${alignmentResult.score}%`,
                                  background: scoreColor(alignmentResult.score),
                                }}
                              />
                            </div>
                            <span
                              className="font-semibold tabular-nums"
                              style={{ color: scoreColor(alignmentResult.score) }}
                            >
                              {alignmentResult.score}
                            </span>
                            <button
                              className="rounded-full p-0.5 transition hover:bg-black/5"
                              onClick={() => setShowBreakdown((prev: boolean) => !prev)}
                              title={showBreakdown ? "收起" : "查看方向明细"}
                              type="button"
                            >
                              {showBreakdown
                                ? <ChevronUp size={11} style={{ color: "var(--v5-ink3)" }} />
                                : <ChevronDown size={11} style={{ color: "var(--v5-ink3)" }} />}
                            </button>
                          </>
                        )}
                      </div>
                    ) : null}
                  </div>

                  {showBreakdown && alignmentResult && alignmentResult.breakdown.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pl-1">
                      {alignmentResult.breakdown.map((dir: import("@/types/life-path").DirectionBreakdown) => (
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                          key={dir.directionId}
                          style={{
                            background: dir.delta > 0
                              ? "rgba(74,155,111,0.10)"
                              : dir.delta < 0
                                ? "rgba(192,57,43,0.08)"
                                : "rgba(0,0,0,0.05)",
                            color: dir.delta > 0
                              ? "#4a9b6f"
                              : dir.delta < 0
                                ? "#c0392b"
                                : "var(--v5-ink3)",
                          }}
                        >
                          {dir.directionName}
                          {dir.delta > 0 ? " ▲" : dir.delta < 0 ? " ▼" : " —"}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* 标签 + 照片：左右两个框，内容压紧 */}
              <div className="mt-6 grid gap-4 lg:grid-cols-2">
                <section className="daily-log-soft-panel" style={{ padding: "14px 16px" }}>
                  <label className="v5-eyebrow mb-2 block" htmlFor="journal-tags">标签</label>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {tagList.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          title="点一下移除"
                          className="rounded-full px-3 py-1 text-[13.5px] transition-opacity hover:opacity-70"
                          style={{ background: "rgba(var(--v5-accent-rgb),0.12)", color: "var(--v5-accent)", fontFamily: "var(--v5-serif)", fontStyle: "italic" }}
                          onClick={() => setTags(tagList.filter((t) => t !== tag).map((t) => `#${t}`).join(" "))}
                        >
                          #{tag} ×
                        </button>
                      ))}
                      <input
                        id="journal-tags"
                        className="min-w-[180px] flex-1 bg-transparent py-1.5 text-[15px] outline-none placeholder:text-[var(--v5-ink-mute)]"
                        onBlur={() => commitTagDraft(tagDraft)}
                        onChange={(event) => {
                          const value = event.target.value;
                          // 输入空格或逗号就转成一个标签
                          if (/[\s,，、]$/.test(value)) commitTagDraft(value);
                          else setTagDraft(value);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault(); // 不要触发表单提交
                            commitTagDraft(tagDraft);
                          } else if (event.key === "Backspace" && !tagDraft && tagList.length) {
                            setTags(tagList.slice(0, -1).map((t) => `#${t}`).join(" "));
                          }
                        }}
                        placeholder={tagList.length ? "再加一个…" : "输入标签，空格或回车确认"}
                        style={{ color: "var(--v5-ink)", fontFamily: "var(--v5-serif)" }}
                        type="text"
                        value={tagDraft}
                      />
                    </div>
                    {suggestedTags.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5" style={{ fontFamily: "var(--v5-serif)", fontSize: 13.5 }}>
                        <span style={{ color: "var(--v5-ink3)" }}>常用</span>
                        {suggestedTags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            className="italic transition-colors hover:text-[var(--v5-accent)]"
                            style={{ color: "var(--v5-ink2)" }}
                            onClick={() => setTags([...tagList, tag].map((t) => `#${t}`).join(" "))}
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                <section className="daily-log-soft-panel" style={{ padding: "14px 16px" }}>
                  <span className="v5-eyebrow mb-2 block">今天的画面</span>
                  <ImageUploader compact images={images} onChange={setImages} />
                </section>
              </div>

              {isFuture ? (
                <p className="mt-5 rounded-[16px] px-4 py-3 text-sm" style={{ background: "rgba(192,57,43,0.06)", color: "#9b463d" }}>
                  未来的页面还没展开，先回到今天写下这一刻。
                </p>
              ) : null}
            </form>
          </StaggerItem>

          <StaggerItem index={1}>
            <aside className="space-y-5 xl:sticky xl:top-6">
              <div className="daily-log-side-card">
                <MonthCalendarThumb logs={allLogs} onPick={pickDate} viewingDate={viewingDate} />
              </div>

              <div className="daily-log-side-card daily-log-archive">
                <div className="mb-5 flex items-start justify-between">
                  <div>
                    <span className="v5-eyebrow" style={{ fontSize: 11 }}>
                      ARCHIVE
                    </span>
                    <h3 className="mt-1 text-[24px] font-semibold leading-tight tracking-[-0.02em]" style={{ color: "var(--v5-ink)" }}>
                      最近写下的
                    </h3>
                  </div>
                  <CalendarDays size={18} style={{ color: "var(--v5-accent)" }} />
                </div>

                {recentLogs.length > 0 ? (
                  <div className="space-y-3">
                    {recentLogs.map((log) => {
                      const result = computeAlignment(log.thoughts, goals);
                      return (
                        <RecentEntryButton
                          active={log.date === viewingDate}
                          alignmentScore={result?.score}
                          key={log.id}
                          log={log}
                          onClick={() => setDiaryModalId(log.id)}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-[18px] px-4 py-8 text-center text-sm leading-7" style={{ color: "var(--v5-ink3)" }}>
                    还没有日记。第一篇会在这里安静出现。
                  </div>
                )}
              </div>
            </aside>
          </StaggerItem>
        </div>
      </PageTransition>

      <DiaryBookModalPortal
        entries={logs}
        entryId={diaryModalId}
        timeEntries={timeEntries}
        onClose={() => setDiaryModalId(null)}
        onEdit={(entry) => {
          pickDate(entry.date);
          setDiaryModalId(null);
          setTimeout(() => {
            document.getElementById("journal-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 100);
        }}
      />
    </>
  );
}
