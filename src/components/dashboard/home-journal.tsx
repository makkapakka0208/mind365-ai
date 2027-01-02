"use client";

import { ImagePlus, Mic, Pencil } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { MoodChoices, moodFaceForScore, type Mood } from "@/components/ui/mood-faces";
import type { useJournalDraft } from "@/lib/use-journal-draft";
import type { DailyLog } from "@/types";

const FEEDBACK: Record<Mood, string> = {
  happy: "真好，愿这份开心多停留一会儿。",
  calm: "就这样慢一点，也很好。",
  low: "今天辛苦了，可以先歇一会儿。",
};

type DraftSession = ReturnType<typeof useJournalDraft>;

export function HomeMoodPicker({ hasLog, journal }: {
  hasLog: boolean;
  journal: DraftSession;
}) {
  const { draft, change } = journal;
  const [feedback, setFeedback] = useState<{ text: string } | null>(null);
  const mood = hasLog || draft.savedAt ? moodFaceForScore(draft.mood) : null;

  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(null), 3200);
    return () => window.clearTimeout(timer);
  }, [feedback]);

  return (
    <div role="group" aria-label="情绪选择">
      <MoodChoices selected={mood} onSelect={({ face, score }) => {
        change("mood", score);
        setFeedback({ text: FEEDBACK[face] });
      }} />
      {feedback && createPortal(<p role="status" className="glass-mood-toast">{feedback.text}</p>, document.body)}
    </div>
  );
}

interface BrowserRecognition extends EventTarget {
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
}

export function HomeJournal({ date, log, journal, compact = false }: {
  date: string;
  log: DailyLog | null;
  journal: DraftSession;
  compact?: boolean;
}) {
  const { draft, status, change } = journal;
  const input = useRef<HTMLTextAreaElement>(null);
  const recognition = useRef<BrowserRecognition | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState("");
  const editorHref = `/daily-log?date=${date}`;

  useEffect(() => () => {
    const active = recognition.current;
    recognition.current = null;
    active?.abort();
  }, []);

  function dictation() {
    if (recognition.current) {
      recognition.current.stop();
      return;
    }
    const browser = window as Window & {
      SpeechRecognition?: new () => BrowserRecognition;
      webkitSpeechRecognition?: new () => BrowserRecognition;
    };
    const Recognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceMessage("当前浏览器不支持听写，可使用系统键盘的语音输入。");
      return;
    }
    const instance = new Recognition();
    instance.lang = "zh-CN";
    instance.addEventListener("result", (event) => {
      if (recognition.current !== instance) return;
      const result = (event as Event & { results?: ArrayLike<ArrayLike<{ transcript: string }>> }).results;
      const text = result?.[0]?.[0]?.transcript.trim();
      if (!text) return;
      const content = input.current?.value ?? "";
      change("thoughts", content && !content.endsWith("\n") ? content + "\n" + text : content + text);
      setVoiceMessage("");
    });
    instance.addEventListener("error", () => {
      if (recognition.current !== instance) return;
      setVoiceMessage("听写未完成，请检查麦克风权限或使用键盘语音输入。");
    });
    instance.addEventListener("end", () => {
      if (recognition.current !== instance) return;
      recognition.current = null;
      setListening(false);
    });
    try {
      recognition.current = instance;
      instance.start();
      setVoiceMessage("");
      setListening(true);
    } catch {
      recognition.current = null;
      setVoiceMessage("无法启动听写，可检查麦克风权限。");
    }
  }

  return (
    <section className="home-journal-card" data-compact={compact || undefined} aria-labelledby="home-journal-title">
      <header className="home-journal-heading">
        <h2 id="home-journal-title">{compact ? <span lang="en">Today&apos;s note</span> : <><Pencil size={21} aria-hidden="true" />写下今天…</>}</h2>
        {compact ? <Link aria-label="打开日记编辑器" href={editorHref + "#journal-writing"}><Pencil size={17} aria-hidden="true" /></Link>
          : <HomeMoodPicker hasLog={!!log} journal={journal} />}
      </header>
      {compact && <p className="home-journal-date"><time dateTime={date}>{date}</time>{log ? " · 已记录" : " · 还没有记录，写点什么吧。"}</p>}
      <textarea ref={input} aria-label={compact ? "起笔写日记" : "写下今天"} value={draft.thoughts} onChange={(event) => change("thoughts", event.target.value)}
        placeholder="倾听内心的声音，记录当下的瞬间…" />
      <footer className="home-journal-actions">
        <div className="home-journal-shortcuts">
          <Link aria-label="添加图片" href={editorHref + "#journal-photos"}><ImagePlus size={15} aria-hidden="true" />{compact ? "图片" : "添加图片"}</Link>
          {compact && (
            <>
              <button type="button" onClick={dictation} aria-pressed={listening} title="使用浏览器语音识别">
                <Mic size={15} aria-hidden="true" />{listening ? "停止听写" : "语音"}
              </button>
              <button type="button" onClick={() => input.current?.focus()}><Pencil size={15} aria-hidden="true" />随手记</button>
            </>
          )}
        </div>
        <Link className="home-journal-start" href={editorHref + "#journal-writing"}>{log || draft.thoughts.trim() ? "继续记录" : compact ? "现在写一条" : "开始记录"}</Link>
        <p className="home-journal-status" role="status">{voiceMessage || (listening ? "正在听写…" : status)}</p>
      </footer>
    </section>
  );
}
