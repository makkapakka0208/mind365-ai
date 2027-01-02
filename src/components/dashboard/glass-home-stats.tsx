"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { MonthCalendarThumb } from "@/components/daily-log/month-calendar-thumb";
import { MoodChoices, moodFaceForScore, type Mood } from "@/components/ui/mood-faces";
import type { DailyLog } from "@/types";

const FEEDBACK: Record<Mood, string> = {
  happy: "真好，愿这份开心多停留一会儿。",
  calm: "就这样慢一点，也很好。",
  low: "今天辛苦了，可以先歇一会儿。",
};

export function HomeCheckIn({ logs, today }: {
  logs: DailyLog[];
  today: string;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Mood | null>(null);
  const [feedback, setFeedback] = useState<{ text: string } | null>(null);
  const todayLog = logs.find((log) => log.date === today);
  const active = selected ?? (todayLog ? moodFaceForScore(todayLog.mood) : null);
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 3200);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  return (
    <>
      <section aria-label="情绪" className="glass-mood-row">
        <h2 lang="en">Mood</h2>
        <MoodChoices selected={active} onSelect={({ face }) => {
          setSelected(face);
          setFeedback({ text: FEEDBACK[face] });
        }} />
      </section>

      <MonthCalendarThumb fullMonth logs={logs} viewingDate={today}
        onPick={(date) => router.push(`/daily-log?date=${date}`)} />
      {feedback && createPortal(<p role="status" className="glass-mood-toast">{feedback.text}</p>, document.body)}
    </>
  );
}
