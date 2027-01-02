"use client";

import { ChevronDown, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { ConfirmButton } from "@/components/ui/confirm-button";
import { captureStorageScope } from "@/lib/account-storage";
import { apiFetch } from "@/lib/api";
import { calculateGoalProgress } from "@/lib/life-path";
import { currentWeekKey, loadGoals, loadMentorPlans, saveMentorPlan, todayKey } from "@/lib/life-path-storage";
import type { GoalPhase, MentorPlan, UserGoal, WeeklyPlan } from "@/types/life-path";

function emptyMentorPlan(goalId: string): MentorPlan {
  return {
    goalId,
    context: null,
    phases: [],
    phasesGeneratedAt: null,
    weeklyPlan: null,
    weeklyGeneratedAt: null,
    dailySuggestion: null,
    dailyGeneratedAt: null,
    adjustNote: null,
  };
}

function deadlineText(deadline: string, daysLeft: number | null) {
  if (daysLeft === null) return `截止 ${deadline}`;
  if (daysLeft === 0) return `截止 ${deadline}（今天）`;
  const remaining = daysLeft > 0 ? `剩 ${daysLeft} 天` : `已过 ${-daysLeft} 天`;
  return `截止 ${deadline}（${remaining}）`;
}

type SuggestionAction = "breakdown" | "weekly";

function GoalSuggestions({
  goal,
  plan,
  onPlanUpdated,
}: {
  goal: UserGoal;
  plan?: MentorPlan;
  onPlanUpdated: (plan: MentorPlan) => void;
}) {
  const [loading, setLoading] = useState<SuggestionAction | null>(null);
  const [error, setError] = useState("");
  const phases = plan?.phases ?? [];
  const weekly = plan?.weeklyGeneratedAt === currentWeekKey() ? plan.weeklyPlan : null;

  async function generate(action: SuggestionAction) {
    const sameAccount = captureStorageScope();
    const week = currentWeekKey();
    const { id, title, currentValue, targetValue, deadline } = goal;
    setLoading(action);
    setError("");
    try {
      const response = await apiFetch("/api/life-path-mentor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, goal: { title, currentValue, targetValue, deadline }, today: todayKey() }),
      });
      const { available, data, message } = await response.json() as {
        available: boolean;
        data?: { phases?: GoalPhase[] } & Partial<WeeklyPlan>;
        message?: string;
      };
      if (!sameAccount()) return;
      if (!response.ok || !available || !data) {
        setError(message || "暂时无法生成 AI 建议，请稍后重试。");
        return;
      }
      const latestGoal = loadGoals().find((item) => item.id === id);
      if (!latestGoal) return;
      if (latestGoal.title !== title || latestGoal.currentValue !== currentValue ||
          latestGoal.targetValue !== targetValue || latestGoal.deadline !== deadline) {
        setError("目标已更新，请按最新进度重新生成。");
        return;
      }
      const saved = loadMentorPlans()[id] ?? emptyMentorPlan(id);
      if (action === "breakdown") {
        if (!Array.isArray(data.phases) || data.phases.length === 0) {
          setError("AI 没有生成阶段计划，请重试。");
          return;
        }
        saved.phases = data.phases;
        saved.phasesGeneratedAt = new Date().toISOString();
      } else {
        if (!Array.isArray(data.actions) || data.actions.length === 0) {
          setError("AI 没有生成本周建议，请重试。");
          return;
        }
        saved.weeklyPlan = { focus: data.focus ?? "", actions: data.actions, reminder: data.reminder ?? "" };
        saved.weeklyGeneratedAt = week;
      }
      saveMentorPlan(saved);
      onPlanUpdated(saved);
    } catch {
      if (sameAccount()) setError("暂时无法生成 AI 建议，请稍后重试。");
    } finally {
      setLoading(null);
    }
  }

  return (
    <details className="life-goal-suggestions">
      <summary>AI 建议 <ChevronDown size={17} aria-hidden="true" /></summary>
      <div className="life-goal-suggestion-body">
        {error && <p className="life-goal-error" role="alert">{error}</p>}
        <section>
          <header>
            <h4>目标阶段</h4>
            <button disabled={loading !== null} onClick={() => void generate("breakdown")} type="button">
              {loading === "breakdown" ? <><Loader2 size={13} className="animate-spin" />生成中…</> : phases.length ? "重新生成计划" : "生成计划"}
            </button>
          </header>
          {phases.length ? (
            <ol>
              {phases.map((phase) => (
                <li key={phase.index}>
                  <strong>{phase.title}</strong>{" "}
                  <small>{phase.progressRange}{phase.isCurrent ? " · 当前阶段" : ""}</small>
                  <p>{phase.description}</p>
                  {!!phase.keyActions?.length && <ul>{phase.keyActions.map((action, i) => <li key={i}>{action}</li>)}</ul>}
                </li>
              ))}
            </ol>
          ) : <p>还没有阶段计划</p>}
        </section>
        <section>
          <header>
            <h4>本周建议</h4>
            <button disabled={loading !== null} onClick={() => void generate("weekly")} type="button">
              {loading === "weekly" ? <><Loader2 size={13} className="animate-spin" />生成中…</> : weekly ? "重新生成本周建议" : "生成本周建议"}
            </button>
          </header>
          {weekly ? (
            <>
              {weekly.focus && <p><strong>{weekly.focus}</strong></p>}
              <ul>{weekly.actions.map((action, i) => <li key={i}>{action}</li>)}</ul>
              {weekly.reminder && <p>{weekly.reminder}</p>}
            </>
          ) : <p>本周还没有建议</p>}
        </section>
      </div>
    </details>
  );
}

export function GoalCards({
  goals,
  plans,
  onAdd,
  onEdit,
  onDelete,
  onPlanUpdated,
}: {
  goals: UserGoal[];
  plans: Record<string, MentorPlan>;
  onAdd: () => void;
  onEdit: (goal: UserGoal) => void;
  onDelete: (id: string) => void;
  onPlanUpdated: (plan: MentorPlan) => void;
}) {
  const rows = goals.map((goal) => ({ goal, progress: calculateGoalProgress(goal) })).sort((a, b) => {
    if (a.progress.isCompleted !== b.progress.isCompleted) return a.progress.isCompleted ? 1 : -1;
    return (a.goal.deadline ?? "9999-12-31").localeCompare(b.goal.deadline ?? "9999-12-31");
  });

  return (
    <section aria-label="目标" className="life-goals">
      <header className="life-goals-heading">
        <h2><i aria-hidden="true">goals</i> 目标</h2>
        <button onClick={onAdd} type="button"><Plus size={16} aria-hidden="true" />新目标</button>
      </header>
      {rows.length === 0 && <p className="life-goal-card life-goal-empty">还没有人生目标</p>}
      {rows.map(({ goal, progress }) => (
        <article aria-labelledby={`goal-title-${goal.id}`} className="life-goal-card" key={goal.id}>
          <div className="life-goal-heading">
            <h3 id={`goal-title-${goal.id}`}>{goal.title}</h3>
            <div className="life-goal-actions">
              <button aria-label="编辑目标" onClick={() => onEdit(goal)} type="button"><Pencil size={17} aria-hidden="true" /></button>
              <ConfirmButton confirmLabel="确认删除" onConfirm={() => onDelete(goal.id)} title="删除目标">
                <Trash2 size={17} aria-hidden="true" />
              </ConfirmButton>
            </div>
          </div>
          <p className="life-goal-deadline">
            {goal.deadline ? deadlineText(goal.deadline, progress.daysLeft) : "未设截止日"}
          </p>
          <div className="life-goal-numbers" data-completed={progress.isCompleted}>
            <strong>{progress.percentage}%</strong>
            <span>{goal.currentValue.toLocaleString()} / {goal.targetValue.toLocaleString()}</span>
            <span>{progress.isCompleted ? "已完成" : `还差 ${progress.remaining.toLocaleString()}`}</span>
          </div>
          <div
            aria-label="目标进度"
            aria-valuemax={100}
            aria-valuemin={0}
            aria-valuenow={progress.percentage}
            className="life-goal-progress"
            data-completed={progress.isCompleted}
            role="progressbar"
          >
            <span style={{ width: `${progress.percentage}%` }} />
          </div>
          <GoalSuggestions goal={goal} onPlanUpdated={onPlanUpdated} plan={plans[goal.id]} />
        </article>
      ))}
    </section>
  );
}
