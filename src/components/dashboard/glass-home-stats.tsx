"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { MonthCalendarThumb } from "@/components/daily-log/month-calendar-thumb";
import type { DailyLog } from "@/types";

const MOODS = [
  { face: "happy", label: "开心", message: "真好，愿这份开心多停留一会儿。" },
  { face: "calm", label: "平静", message: "就这样慢一点，也很好。" },
  { face: "low", label: "低落", message: "今天辛苦了，可以先歇一会儿。" },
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

export function GlassHomeStats({ logs, today }: {
  logs: DailyLog[];
  today: string;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Mood | null>(null);
  const [feedback, setFeedback] = useState<{ text: string } | null>(null);
  const todayLog = logs.find((log) => log.date === today);
  const active = selected ?? (todayLog ? moodFace(todayLog.mood) : null);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 3200);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  return (
    <>
      <section aria-label="情绪" className="glass-mood-row">
        <h2 lang="en">Mood</h2>
        <div className="glass-mood-faces">
          {MOODS.map(({ face, label, message }) => (
            <button key={face} type="button" aria-pressed={active === face}
              aria-label={label}
              onClick={() => {
                setSelected(face);
                setFeedback({ text: message });
              }}>
              <MoodFace face={face} />
            </button>
          ))}
        </div>
      </section>

      <MonthCalendarThumb fullMonth logs={logs} viewingDate={today}
        onPick={(date) => router.push(`/daily-log?date=${date}`)} />
      {feedback && createPortal(<p role="status" className="glass-mood-toast">{feedback.text}</p>, document.body)}
    </>
  );
}
