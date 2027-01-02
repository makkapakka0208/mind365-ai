"use client";

import { RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";

import { HomeMoodPicker } from "@/components/dashboard/home-journal";
import { Dialog } from "@/components/ui/dialog";
import type { useJournalDraft } from "@/lib/use-journal-draft";
import type { DailyLog } from "@/types";

function getGreeting(date: Date) {
  const hour = date.getHours();
  if (hour < 5) return "Good night";
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function DiarySearch({ logs, onClose, onOpen }: { logs: DailyLog[]; onClose: () => void; onOpen: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLocaleLowerCase();
  const matches = logs.filter((log) => [log.date, log.thoughts, log.reading, ...log.tags]
    .some((text) => text.toLocaleLowerCase().includes(term))).slice(0, 8);

  return (
    <Dialog open onClose={onClose} title="搜索日记">
      <input className="home-search-input" aria-label="搜索日记" placeholder="日期、正文或标签" value={query}
        onChange={(event) => setQuery(event.target.value)} autoFocus />
      {matches.length ? (
        <ul className="home-weather-results">
          {matches.map((log) => (
            <li key={log.id}>
              <button type="button" onClick={() => { onClose(); onOpen(log.id); }}>
                <time dateTime={log.date}>{log.date}</time>
                <span>{log.thoughts.trim() || log.reading.trim() || "已记录心情"}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm" role="status">{term ? "没有找到匹配的日记。" : "还没有日记。"}</p>}
    </Dialog>
  );
}

export function HomeDesktopHeader({ now, logs, hasLog, journal, onOpenLog, onRefresh }: {
  now: Date;
  logs: DailyLog[];
  hasLog: boolean;
  journal: ReturnType<typeof useJournalDraft>;
  onOpenLog: (id: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const [searching, setSearching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [status, setStatus] = useState("");

  async function refresh() {
    setRefreshing(true);
    setStatus("");
    try {
      await onRefresh();
      setStatus("已更新概览");
    } catch {
      setStatus("部分数据暂未刷新");
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <header className="home-desktop-header">
      <div>
        <h1 lang="en" suppressHydrationWarning>{getGreeting(now)}</h1>
        <p suppressHydrationWarning>{now.getFullYear()}年{now.getMonth() + 1}月{now.getDate()}日 · 周{"日一二三四五六"[now.getDay()]}</p>
      </div>
      <div className="home-desktop-tools">
        <span lang="en">MOOD</span>
        <HomeMoodPicker hasLog={hasLog} journal={journal} />
        <div className="home-desktop-actions">
          <button type="button" aria-label="搜索日记" onClick={() => setSearching(true)}><Search size={17} aria-hidden="true" /></button>
          <button type="button" aria-label="刷新概览" disabled={refreshing} onClick={refresh}>
            <RefreshCw size={17} aria-hidden="true" className={refreshing ? "animate-spin" : undefined} />
          </button>
        </div>
        <span className="sr-only" role="status">{status}</span>
      </div>
      {searching && createPortal(<DiarySearch logs={logs} onClose={() => setSearching(false)} onOpen={onOpenLog} />, document.body)}
    </header>
  );
}
