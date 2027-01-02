"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

import { useGoals } from "@/lib/habits";
import { refreshLifePathState } from "@/lib/life-path-storage";

export function TodaySection() {
  const goals = useGoals();
  useEffect(() => { void refreshLifePathState(); }, []);
  const active = goals.filter((goal) => goal.targetValue > 0 && Number.isFinite(goal.currentValue));
  if (active.length === 0) return null;

  return (
    <details className="home-goal-summary">
      <summary>
        <span>目标进度</span>
        <ChevronDown size={15} aria-hidden="true" />
      </summary>
      <ul>
        {active.map((goal) => {
          const percentage = Math.max(0, Math.min(100, Math.round(goal.currentValue / goal.targetValue * 100)));
          return (
            <li key={goal.id}>
              <span title={goal.title}>{goal.title}</span>
              <progress max={100} value={percentage} aria-label={goal.title + "进度"} />
              <span>{percentage}%</span>
            </li>
          );
        })}
      </ul>
      <Link href="/life-path?view=goals">查看目标</Link>
    </details>
  );
}
