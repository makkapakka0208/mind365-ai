"use client";

import { ImagePlus } from "lucide-react";
import { useRef, useState } from "react";

import { captureStorageScope } from "@/lib/account-storage";
import { useAuth } from "@/lib/auth";
import { prepareGlassBackground, setGlassBackground, useGlassBackground } from "@/lib/glass-background";

export function GlassBackgroundSettings() {
  const { user, loading } = useAuth();
  const scope = loading ? null : user?.id ?? "guest";
  const saved = useGlassBackground(scope);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function choose(file: File) {
    if (!scope) return;
    const stillActive = captureStorageScope();
    setBusy(true);
    setError("");
    try {
      const image = await prepareGlassBackground(file);
      if (stillActive()) setGlassBackground(scope, image);
    } catch (cause) {
      if (stillActive()) {
        setError(cause instanceof Error && cause.message.startsWith("请选择") ? cause.message : "无法保存背景，请试试另一张图片。");
      }
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    if (!scope) return;
    try {
      setGlassBackground(scope, null);
      setError("");
    } catch {
      setError("无法恢复默认背景，请重试。");
    }
  }

  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--v5-rule)] pt-4">
      <div>
        <p className="text-sm font-semibold">背景图片</p>
        <p className="mt-1 text-xs text-[var(--v5-ink3)]">图片仅保存在这台设备的当前浏览器。</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void choose(file);
          }}
          ref={input}
          type="file"
        />
        <button type="button" className="glass-small-button" disabled={busy || !scope} onClick={() => input.current?.click()}>
          <ImagePlus size={16} aria-hidden="true" />
          {busy ? "正在处理…" : "选择图片"}
        </button>
        {saved && <button type="button" className="glass-small-button" disabled={busy} onClick={reset}>恢复默认背景</button>}
      </div>
      {error && <p role="alert" className="w-full text-xs text-[var(--m-danger)]">{error}</p>}
    </div>
  );
}
