"use client";

import { Settings2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { setReadingSource, useReadingSource, type ReadingSource } from "@/lib/reading-source";

import styles from "./reading-sync-section.module.css";

export function ReadingSourceButton({ onChange }: { onChange: () => void }) {
  const { scope, user, source } = useReadingSource();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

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

  return (
    <>
      <button type="button" className={styles.sourceButton} disabled={!scope}
        onClick={() => { setError(""); setOpen(true); }}>
        <Settings2 size={17} aria-hidden="true" />
        <span>书架来源</span>
      </button>
      {open && createPortal(
        <Dialog open onClose={() => setOpen(false)} title="书架来源">
          <div className="space-y-3">
            <p className="text-sm leading-6" style={{ color: "var(--v5-ink2)" }}>
              选择微信读书后，书架显示已同步的书目、进度和阅读时长。可随时切回 Mind365 书架。
            </p>
            {user && source === "local" && (
              <Button className="w-full" onClick={() => choose("sync")} type="button" variant="secondary">
                使用我的微信读书同步
              </Button>
            )}
            {!user && <Link className="block text-sm underline" href="/login">登录后可读取本账号已有的同步</Link>}
            {source === "sync" && <Button className="w-full" onClick={() => choose("local")} type="button" variant="secondary">切回 Mind365 书架</Button>}
            {error && <p role="alert" className="text-sm" style={{ color: "var(--m-danger)" }}>{error}</p>}
          </div>
        </Dialog>,
        document.body,
      )}
    </>
  );
}
