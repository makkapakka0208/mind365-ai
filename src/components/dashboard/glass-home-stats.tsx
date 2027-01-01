"use client";

import { useRouter } from "next/navigation";

import { MonthCalendarThumb } from "@/components/daily-log/month-calendar-thumb";
import type { DailyLog } from "@/types";

export function GlassHomeStats({
  logs, weeklyLogs, streak, today,
}: {
  logs: DailyLog[];
  weeklyLogs: DailyLog[];
  streak: number;
  today: string;
}) {
  const router = useRouter();
  const counts = { happy: 0, calm: 0, low: 0 };
  for (const log of weeklyLogs) {
    if (log.mood >= 8) counts.happy += 1;
    else if (log.mood >= 4) counts.calm += 1;
    else counts.low += 1;
  }
  const moods = [
    { face: "happy", label: "开心", count: counts.happy },
    { face: "calm", label: "平静", count: counts.calm },
    { face: "low", label: "低落", count: counts.low },
  ];

  return (
    <>
      <section aria-labelledby="glass-weekly-mood" className="glass-mood-card">
        <h2 id="glass-weekly-mood">本周情绪</h2>
        <dl className="glass-mood-faces">
          {moods.map(({ face, label, count }) => (
            <div key={face}>
              <dt>
                <span aria-hidden="true" className={`glass-face glass-face-${face}`}>
                  <span className="glass-face-mouth" />
                </span>
                {label}
              </dt>
              <dd>{count} 次</dd>
            </div>
          ))}
        </dl>
        {weeklyLogs.length === 0 && <p className="glass-mood-empty">本周还没有情绪记录</p>}
      </section>

      <section aria-labelledby="glass-record-streak" className="glass-streak-card">
        <header>
          <h2 id="glass-record-streak">连续记录</h2>
          <p><strong>{streak}</strong> 天</p>
        </header>
        <MonthCalendarThumb fullMonth logs={logs} viewingDate={today}
          onPick={(date) => router.push(`/daily-log?date=${date}`)} />
      </section>
    </>
  );
}
