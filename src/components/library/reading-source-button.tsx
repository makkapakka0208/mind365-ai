"use client";

import { Settings2, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { captureStorageScope } from "@/lib/account-storage";
import { parseReadingSnapshot } from "@/lib/reading-sync";
import { loadReadingFile, saveReadingFile, setReadingSource, useReadingSource, type ReadingSource } from "@/lib/reading-source";

import styles from "./reading-sync-section.module.css";

export function ReadingSourceButton({ onChange }: { onChange: () => void }) {
  const { scope, user, source } = useReadingSource();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [savedFileScope, setSavedFileScope] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!scope || !open) return;
    let cancelled = false;
    void loadReadingFile(scope).then((snapshot) => {
      if (!cancelled) setSavedFileScope(snapshot ? scope : null);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [open, scope]);

  function choose(next: ReadingSource) {
    if (!scope) return;
    try {
      setReadingSource(scope, next);
      onChange();
      setOpen(false);
    } catch {
      setError("无法保存来源选择，请检查浏览器存储。");
    }
  }

  async function importFile(file: File) {
    if (!scope) return;
    const stillActive = captureStorageScope();
    setError("");
    setBusy(true);
    try {
      if (file.size > 2_500_000) throw new Error("请选择 2.5 MB 以内的微信读书 JSON 快照。");
      let contents: unknown;
      try { contents = JSON.parse(await file.text()); }
      catch { throw new Error("这个文件不是有效的 JSON。"); }
      const snapshot = parseReadingSnapshot(contents);
      if (!stillActive()) return;
      await saveReadingFile(scope, snapshot);
      if (stillActive()) {
        setSavedFileScope(scope);
        choose("file");
      }
    } catch (cause) {
      if (stillActive()) setError(cause instanceof Error ? cause.message : "无法导入，请重试。");
    } finally { setBusy(false); }
  }

  return (
    <>
      <button type="button" className={styles.sourceButton} disabled={!scope}
        onClick={() => { setError(""); setOpen(true); }}>
        <Settings2 size={17} aria-hidden="true" />
        <span>{source === "local" ? "导入微信读书" : "书架来源"}</span>
      </button>
      {open && createPortal(
        <Dialog open onClose={() => { if (!busy) setOpen(false); }} title="书架来源">
          <div className="space-y-3">
            <p className="text-sm leading-6" style={{ color: "var(--v5-ink2)" }}>
              选择微信读书后，书架只显示它的书目、进度、时长和已有导读。可随时切回 Mind365。
            </p>
            {user ? (
              <Button className="w-full" disabled={busy} onClick={() => choose("sync")} type="button" variant="secondary">
                使用我的微信读书同步
              </Button>
            ) : <Link className="block text-sm underline" href="/login">登录后可读取本账号已有的同步</Link>}
            {source !== "file" && scope && savedFileScope === scope && (
              <Button className="w-full" disabled={busy} onClick={() => choose("file")} type="button" variant="secondary">
                使用上次导入的文件
              </Button>
            )}
            <input accept=".json,application/json" aria-label="微信读书 JSON 文件" className="sr-only" ref={fileInput} type="file"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void importFile(file);
              }} />
            <Button className="w-full" disabled={busy} onClick={() => fileInput.current?.click()} type="button" variant="secondary">
              <Upload size={16} aria-hidden="true" /> {busy ? "正在导入…" : "导入共读小屋 JSON"}
            </Button>
            <p className="text-xs" style={{ color: "var(--v5-ink3)" }}>导入的文件保存在当前浏览器。</p>
            {source !== "local" && <Button disabled={busy} onClick={() => choose("local")} type="button" variant="ghost">切回 Mind365 书架</Button>}
            {error && <p role="alert" className="text-sm" style={{ color: "var(--m-danger)" }}>{error}</p>}
          </div>
        </Dialog>,
        document.body,
      )}
    </>
  );
}
