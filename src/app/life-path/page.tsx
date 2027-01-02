"use client";

import { ArrowLeft, CalendarDays, CircleCheck, Compass, ListTodo, Loader2, Target } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";

import { HabitBoard } from "@/components/habits/habit-board";
import { GoalCards } from "@/components/life-path/goal-cards";
import { RestPlanBoard } from "@/components/rest-plan/rest-plan-board";
import { QuadrantTodos } from "@/components/todo/quadrant-todos";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PageTitle } from "@/components/ui/page-title";
import { PageTransition } from "@/components/ui/page-transition";
import { ACCOUNT_STORAGE_EVENT, captureStorageScope } from "@/lib/account-storage";
import {
  deleteMentorPlan,
  enrichAndSaveGoals,
  loadGoals,
  loadMentorPlans,
  refreshLifePathState,
  saveGoals,
} from "@/lib/life-path-storage";
import type { MentorPlan, UserGoal } from "@/types/life-path";

import "./life-path.css";

function parseTags(value: string): string[] {
  return value.split(/[,，、\s]+/).map((s) => s.trim()).filter(Boolean);
}

const ENTRIES = [
  { id: "goals", title: "目标设定", detail: "查看目标进度与 AI 建议", icon: Target },
  { id: "habits", title: "习惯打卡", detail: "打卡并查看本周完成情况", icon: CircleCheck },
  { id: "todo", title: "TODO", detail: "按重要和紧急程度整理待办", icon: ListTodo },
  { id: "rest-plan", title: "周末计划", detail: "安排周末的活动与休息", icon: CalendarDays },
] as const;

export default function LifePathPage() {
  return (
    <Suspense fallback={<PageTitle eyebrow="LIFE PATH" icon={Compass} title="人生主线" />}>
      <LifePathContent />
    </Suspense>
  );
}

function LifePathContent() {
  const router = useRouter();
  const view = useSearchParams().get("view");
  const entry = ENTRIES.find(({ id }) => view === id);
  useEffect(() => {
    if (view) return;
    const legacy = ENTRIES.find(({ id }) => window.location.hash === `#${id}`);
    if (legacy) router.replace(`/life-path?view=${legacy.id}`, { scroll: false });
  }, [router, view]);

  const [goals, setGoals] = useState<UserGoal[]>([]);
  const [mentorPlans, setMentorPlans] = useState<Record<string, MentorPlan>>({});

  // ── Add goal dialog ──────────────────────────────────────────────────────────
  const [addOpen, setAddOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftTarget, setDraftTarget] = useState("");
  const [draftCurrent, setDraftCurrent] = useState("");
  const [draftDeadline, setDraftDeadline] = useState("");
  const [draftPositive, setDraftPositive] = useState("");
  const [draftNegative, setDraftNegative] = useState("");
  const [enriching, setEnriching] = useState(false);

  // ── Update progress dialog ───────────────────────────────────────────────────
  const [editGoal, setEditGoal] = useState<UserGoal | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editTarget, setEditTarget] = useState("");
  const [editDeadline, setEditDeadline] = useState("");
  const [editCurrent, setEditCurrent] = useState("");
  const [editPositive, setEditPositive] = useState("");
  const [editNegative, setEditNegative] = useState("");

  useEffect(() => {
    let disposed = false;
    const reload = () => {
      setGoals(loadGoals());
      setMentorPlans(loadMentorPlans());
    };
    const syncAccount = () => {
      if (disposed) return;
      const sameAccount = captureStorageScope();
      reload();
      void refreshLifePathState().then(() => {
        if (!disposed && sameAccount()) reload();
      });
    };
    queueMicrotask(syncAccount);
    window.addEventListener(ACCOUNT_STORAGE_EVENT, syncAccount);
    return () => {
      disposed = true;
      window.removeEventListener(ACCOUNT_STORAGE_EVENT, syncAccount);
    };
  }, []);

  const handleMentorUpdate = (plan: MentorPlan) => {
    setMentorPlans((prev) => ({ ...prev, [plan.goalId]: plan }));
  };

  // ── Add goal ─────────────────────────────────────────────────────────────────
  const openAdd = () => {
    setDraftTitle(""); setDraftTarget(""); setDraftCurrent(""); setDraftDeadline("");
    setDraftPositive(""); setDraftNegative("");
    setAddOpen(true);
  };

  const submitAdd = (e: FormEvent) => {
    e.preventDefault();
    const target = Number(draftTarget);
    if (!draftTitle.trim() || !target) return;
    const newGoal: UserGoal = {
      id: crypto.randomUUID(),
      title: draftTitle.trim(),
      targetValue: target,
      currentValue: Number(draftCurrent) || 0,
      ...(draftDeadline ? { deadline: draftDeadline } : {}),
      ...(draftPositive.trim() ? { positiveActions: parseTags(draftPositive) } : {}),
      ...(draftNegative.trim() ? { negativeActions: parseTags(draftNegative) } : {}),
    };
    const next = [...goals, newGoal];
    setGoals(next);
    setAddOpen(false);
    setEnriching(true);
    void enrichAndSaveGoals(next).then((enriched) => {
      setGoals(enriched);
      setEnriching(false);
    }).catch(() => { saveGoals(next); setEnriching(false); });
  };

  // ── Edit goal ─────────────────────────────────────────────────────────────────
  const openEdit = (goal: UserGoal) => {
    setEditGoal(goal);
    setEditTitle(goal.title);
    setEditTarget(String(goal.targetValue));
    setEditDeadline(goal.deadline ?? "");
    setEditCurrent(String(goal.currentValue));
    setEditPositive((goal.positiveActions ?? []).join(", "));
    setEditNegative((goal.negativeActions ?? []).join(", "));
  };

  const submitEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!editGoal) return;
    const target = Number(editTarget);
    if (!editTitle.trim() || !(target > 0)) return;
    const { deadline: _oldDeadline, ...rest } = editGoal;
    void _oldDeadline;
    const updated: UserGoal = {
      ...rest,
      title: editTitle.trim(),
      targetValue: target,
      ...(editDeadline ? { deadline: editDeadline } : {}),
      currentValue: Math.max(0, Number(editCurrent) || 0),
      positiveActions: editPositive.trim() ? parseTags(editPositive) : [],
      negativeActions: editNegative.trim() ? parseTags(editNegative) : [],
      // Clear AI enrichment so it re-runs with the new keywords
      aiPositivePatterns: undefined,
      aiNegativePatterns: undefined,
      aiEnrichedAt: undefined,
    };
    const next = goals.map((g) => g.id === editGoal.id ? updated : g);
    setGoals(next);
    setEditGoal(null);
    setEnriching(true);
    void enrichAndSaveGoals(next).then((enriched) => {
      setGoals(enriched);
      setEnriching(false);
    }).catch(() => { saveGoals(next); setEnriching(false); });
  };

  // ── Delete goal ───────────────────────────────────────────────────────────────
  const deleteGoal = (id: string) => {
    const next = goals.filter((g) => g.id !== id);
    setGoals(next); saveGoals(next);
    deleteMentorPlan(id);
    setMentorPlans((prev) => { const n = { ...prev }; delete n[id]; return n; });
  };

  return (
    <PageTransition className="space-y-6 md:space-y-8">
      {entry ? (
        <header className="life-path-section-heading">
          <Link aria-label="返回人生主线" href="/life-path"><ArrowLeft size={18} aria-hidden="true" /></Link>
          <h2>{entry.title}</h2>
        </header>
      ) : (
        <div>
          <PageTitle eyebrow="LIFE PATH" icon={Compass} title="人生主线" />
          <nav aria-label="人生主线功能" className="life-path-entries">
            {ENTRIES.map(({ id, title, detail, icon: Icon }) => (
              <Link className="life-goal-card life-path-entry" href={`/life-path?view=${id}`} key={id}>
                <Icon size={27} strokeWidth={1.7} aria-hidden="true" />
                <strong>{title}</strong>
                <span>{detail}</span>
              </Link>
            ))}
          </nav>
        </div>
      )}
      {entry?.id === "goals" && (
        <>
          {enriching && (
            <p className="flex items-center gap-1.5 text-xs" style={{ color: "var(--v5-accent)" }}>
              <Loader2 className="animate-spin" size={11} />
              AI 正在扩展行为关键词，稍后日记对齐分会更精准…
            </p>
          )}
          <GoalCards
            goals={goals}
            onAdd={openAdd}
            onDelete={deleteGoal}
            onEdit={openEdit}
            onPlanUpdated={handleMentorUpdate}
            plans={mentorPlans}
          />
        </>
      )}
      {entry?.id === "habits" && <HabitBoard onLogged={() => setGoals(loadGoals())} />}
      {entry?.id === "todo" && <QuadrantTodos />}
      {entry?.id === "rest-plan" && <RestPlanBoard />}

      {/* ── Add Goal Dialog ── */}
      <Dialog onClose={() => setAddOpen(false)} open={entry?.id === "goals" && addOpen} title="新增人生目标">
        <form className="space-y-4" onSubmit={submitAdd}>
          <label className="grid gap-1.5 text-sm font-medium" style={{ color: "var(--m-ink)" }}>
            目标名称 *
            <Input autoFocus onChange={(e) => setDraftTitle(e.target.value)} placeholder="例：存款达到 100 万" required value={draftTitle} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1.5 text-sm font-medium" style={{ color: "var(--m-ink)" }}>
              目标值 *
              <Input min="1" onChange={(e) => setDraftTarget(e.target.value)} placeholder="1000000" required type="number" value={draftTarget} />
            </label>
            <label className="grid gap-1.5 text-sm font-medium" style={{ color: "var(--m-ink)" }}>
              当前进度
              <Input min="0" onChange={(e) => setDraftCurrent(e.target.value)} placeholder="0" type="number" value={draftCurrent} />
            </label>
          </div>
          <label className="grid gap-1.5 text-sm font-medium" style={{ color: "var(--m-ink)" }}>
            截止日期（选填）
            <Input onChange={(e) => setDraftDeadline(e.target.value)} type="date" value={draftDeadline} />
          </label>
          <div className="border-t pt-3" style={{ borderColor: "var(--m-rule)" }}>
            <p className="mb-3 text-xs font-medium" style={{ color: "var(--m-ink2)" }}>
              日记对齐行为（选填）· 填写后日记会自动计算与此目标的对齐分
            </p>
            <label className="grid gap-1.5 text-sm font-medium" style={{ color: "var(--m-ink)" }}>
              推进目标的行为
              <Input onChange={(e) => setDraftPositive(e.target.value)} placeholder="例：跑步, 健身, 早睡（逗号分隔）" value={draftPositive} />
              {parseTags(draftPositive).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {parseTags(draftPositive).map((t) => (
                    <span key={t} style={{ background: "rgba(74,155,111,0.10)", color: "#4a9b6f", borderRadius: 999, padding: "1px 8px", fontSize: 11 }}>{t}</span>
                  ))}
                </div>
              )}
            </label>
            <label className="mt-3 grid gap-1.5 text-sm font-medium" style={{ color: "var(--m-ink)" }}>
              阻碍目标的行为
              <Input onChange={(e) => setDraftNegative(e.target.value)} placeholder="例：熬夜, 久坐, 拖延（逗号分隔）" value={draftNegative} />
              {parseTags(draftNegative).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {parseTags(draftNegative).map((t) => (
                    <span key={t} style={{ background: "rgba(192,57,43,0.08)", color: "#c0392b", borderRadius: 999, padding: "1px 8px", fontSize: 11 }}>{t}</span>
                  ))}
                </div>
              )}
            </label>
            <p className="mt-2 text-xs" style={{ color: "var(--m-ink3)" }}>不填也能靠通用规则打分，AI 会自动扩展关键词变体。</p>
          </div>
          <div className="flex justify-end gap-3 pt-1">
            <Button onClick={() => setAddOpen(false)} type="button" variant="ghost">取消</Button>
            <Button disabled={!draftTitle.trim() || !draftTarget} type="submit" variant="primary">确认添加</Button>
          </div>
        </form>
      </Dialog>

      {/* ── Edit Goal Dialog ── */}
      <Dialog onClose={() => setEditGoal(null)} open={entry?.id === "goals" && editGoal !== null} title={editGoal ? `编辑目标 — ${editGoal.title}` : "编辑目标"}>
        {editGoal && (
          <form className="space-y-4" onSubmit={submitEdit}>
            <label className="grid gap-1.5 text-sm font-medium" style={{ color: "var(--m-ink)" }}>
              目标名称 *
              <Input autoFocus onChange={(e) => setEditTitle(e.target.value)} required value={editTitle} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1.5 text-sm font-medium" style={{ color: "var(--m-ink)" }}>
                目标值 *
                <Input min="0" onChange={(e) => setEditTarget(e.target.value)} required step="any" type="number" value={editTarget} />
              </label>
              <label className="grid gap-1.5 text-sm font-medium" style={{ color: "var(--m-ink)" }}>
                当前进度
                <Input min="0" onChange={(e) => setEditCurrent(e.target.value)} placeholder={String(editGoal.currentValue)} step="any" type="number" value={editCurrent} />
              </label>
            </div>
            <label className="grid gap-1.5 text-sm font-medium" style={{ color: "var(--m-ink)" }}>
              <span className="flex items-center justify-between">
                截止日期（选填）
                {editDeadline && (
                  <button className="text-xs font-normal" onClick={() => setEditDeadline("")} style={{ color: "var(--m-ink3)" }} type="button">
                    清除
                  </button>
                )}
              </span>
              <Input onChange={(e) => setEditDeadline(e.target.value)} type="date" value={editDeadline} />
            </label>
            <div className="border-t pt-3" style={{ borderColor: "var(--m-rule)" }}>
              <p className="mb-3 text-xs font-medium" style={{ color: "var(--m-ink2)" }}>日记对齐行为</p>
              <label className="grid gap-1.5 text-sm font-medium" style={{ color: "var(--m-ink)" }}>
                推进目标的行为
                <Input onChange={(e) => setEditPositive(e.target.value)} placeholder="例：跑步, 健身, 早睡" value={editPositive} />
                {parseTags(editPositive).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {parseTags(editPositive).map((t) => (
                      <span key={t} style={{ background: "rgba(74,155,111,0.10)", color: "#4a9b6f", borderRadius: 999, padding: "1px 8px", fontSize: 11 }}>{t}</span>
                    ))}
                  </div>
                )}
              </label>
              <label className="mt-3 grid gap-1.5 text-sm font-medium" style={{ color: "var(--m-ink)" }}>
                阻碍目标的行为
                <Input onChange={(e) => setEditNegative(e.target.value)} placeholder="例：熬夜, 久坐, 拖延" value={editNegative} />
                {parseTags(editNegative).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {parseTags(editNegative).map((t) => (
                      <span key={t} style={{ background: "rgba(192,57,43,0.08)", color: "#c0392b", borderRadius: 999, padding: "1px 8px", fontSize: 11 }}>{t}</span>
                    ))}
                  </div>
                )}
              </label>
            </div>
            <div className="flex items-center justify-end gap-3 pt-1">
              <ConfirmButton
                className="mr-auto text-sm"
                confirmLabel="再点一次删除"
                onConfirm={() => {
                  deleteGoal(editGoal.id);
                  setEditGoal(null);
                }}
                style={{ color: "var(--m-ink3)" }}
              >
                删除目标
              </ConfirmButton>
              <Button onClick={() => setEditGoal(null)} type="button" variant="ghost">取消</Button>
              <Button disabled={!editTitle.trim() || !(Number(editTarget) > 0)} type="submit" variant="primary">保存</Button>
            </div>
          </form>
        )}
      </Dialog>
    </PageTransition>
  );
}
