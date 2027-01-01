"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { MonthCalendarThumb } from "@/components/daily-log/month-calendar-thumb";
import type { DailyLog } from "@/types";

const MOODS = [
  { face: "happy", label: "开心" },
  { face: "calm", label: "平静" },
  { face: "low", label: "低落" },
] as const;

type Mood = typeof MOODS[number]["face"];

function moodFace(score: number): Mood {
  if (score >= 8) return "happy";
  if (score >= 4) return "calm";
  return "low";
}

// Facial features follow the three icons in the reading nook.
function MoodFace({ face }: { face: Mood }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {face !== "low" && (
        <g fill="#ffb4c4" stroke="none" opacity={face === "calm" ? .7 : 1}>
          <ellipse cx="6.6" cy="14" rx="1.9" ry="1.2" />
          <ellipse cx="17.4" cy="14" rx="1.9" ry="1.2" />
        </g>
      )}
      {face !== "calm" && (
        <g fill="currentColor" stroke="none">
          <circle cx="8.5" cy={face === "happy" ? 10.6 : 10.8} r="1.3" />
          <circle cx="15.5" cy={face === "happy" ? 10.6 : 10.8} r="1.3" />
        </g>
      )}
      {face === "happy" && <path d="M9.4 13.4q2.6 2.8 5.2 0" />}
      {face === "calm" && <path d="M7.4 10.8h2.2M14.4 10.8h2.2M10.4 14.2q1.6.9 3.2 0" />}
      {face === "low" && (
        <>
          <path d="M10 15.4q2-1.4 4 0" />
          <path d="M16 12.9c.5.8.9 1.3.9 1.8a.9.9 0 0 1-1.8 0c0-.5.4-1 .9-1.8z" fill="#9fd0f5" stroke="none" />
        </>
      )}
    </svg>
  );
}

export function GlassHomeStats({ logs, weeklyLogs, today }: {
  logs: DailyLog[];
  weeklyLogs: DailyLog[];
  today: string;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Mood | null>(null);
  const counts: Record<Mood, number> = { happy: 0, calm: 0, low: 0 };
  for (const log of weeklyLogs) counts[moodFace(log.mood)] += 1;
  const todayLog = weeklyLogs.find((log) => log.date === today);
  const active = selected ?? (todayLog ? moodFace(todayLog.mood) : null);
  const selectedLabel = MOODS.find(({ face }) => face === selected)?.label;

  return (
    <>
      <section aria-label="本周情绪" className="glass-mood-row">
        <div>
          <h2 lang="en">Mood</h2>
          <p role="status" className="glass-mood-count">
            {selected && `${selectedLabel} · 本周 ${counts[selected]} 次`}
          </p>
        </div>
        <div className="glass-mood-faces">
          {MOODS.map(({ face, label }) => (
            <button key={face} type="button" aria-pressed={active === face}
              aria-label={`${label}，本周 ${counts[face]} 次`}
              onClick={() => setSelected((prior) => prior === face ? null : face)}>
              <MoodFace face={face} />
            </button>
          ))}
        </div>
      </section>

      <MonthCalendarThumb fullMonth logs={logs} viewingDate={today}
        onPick={(date) => router.push(`/daily-log?date=${date}`)} />
    </>
  );
}
