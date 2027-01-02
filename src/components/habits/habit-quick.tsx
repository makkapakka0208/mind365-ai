"use client";

import { Check, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { dayState, indexLogs, logKey, setHabitLog, useHabitLogs, useHabits } from "@/lib/habits";
import type { Habit } from "@/types/life-path";

/**
 * 首页打卡使用每日目标量。改量和补记在习惯管理页完成。
 */

function QuickChip({ habit, amount, state, date }: { habit: Habit; amount: number; state: string; date: string }) {
  const [busy, setBusy] = useState(false);
  const done = state === "done";
  const rest = state === "rest";

  if (done || rest) {
    return (
      // 已完成：不再用填色胶囊，只是一行带勾的文字，把注意力留给还没做的
      <span className="home-habit-checked">
        {rest ? (
          `${habit.name} · 今天休息`
        ) : (
          <>
            <Check size={14} strokeWidth={2.2} style={{ color: "var(--v5-accent)" }} />
            <span style={{ color: "var(--v5-ink2)" }}>{habit.name}</span> {amount} {habit.unit}
          </>
        )}
      </span>
    );
  }

  return (
    <button
      type="button"
      disabled={busy}
      aria-label={`打卡 ${habit.name} ${habit.dailyTarget} ${habit.unit}`}
      onClick={async () => {
        setBusy(true);
        try {
          // 做了一部分时，点一下补足到每日目标
          await setHabitLog(habit, date, Math.max(amount, habit.dailyTarget));
        } finally {
          setBusy(false);
        }
      }}
      className="home-habit-check"
    >
      <span>{habit.name}</span> <span>{state === "partial" ? `${amount}/${habit.dailyTarget}` : habit.dailyTarget} {habit.unit}</span>
    </button>
  );
}

export function HomeHabitCard({ today, strip = false }: { today: string; strip?: boolean }) {
  const habits = useHabits();
  const logs = useHabitLogs();
  const index = useMemo(() => indexLogs(logs), [logs]);
  const active = habits.filter((h) => !h.archivedAt);
  const statuses = active.map((habit) => ({ habit, state: dayState(habit, today, index, today) }));
  const completed = statuses.filter(({ state }) => state === "done").length;
  const planned = statuses.filter(({ state }) => state !== "rest").length;
  const href = "/life-path?view=habits";

  return (
    <section className="glass-todo-card home-habit-card" data-strip={strip || undefined} aria-label="习惯打卡">
      <Link href={href} className="glass-todo-heading" aria-label="打开习惯打卡">
        <span>习惯打卡</span><ChevronRight size={17} aria-hidden="true" />
      </Link>
      {statuses.length ? (
        <>
          <div className="home-habit-progress">
            <span>{planned ? `今日已完成 ${completed}/${planned}` : "今天休息"}</span>
            {strip && <Link href={href}>改量 / 补记</Link>}
          </div>
          <div className="home-habit-list">
            {statuses.slice(0, strip ? 6 : 3).map(({ habit, state }) => (
              <QuickChip key={habit.id} habit={habit} state={state} date={today} amount={index.get(logKey(habit.id, today))?.amount ?? 0} />
            ))}
          </div>
          {statuses.length > (strip ? 6 : 3) && <Link className="home-habit-progress" href={href}>查看全部习惯</Link>}
        </>
      ) : <Link className="glass-todo-empty" href={href}>添加第一个习惯</Link>}
    </section>
  );
}
