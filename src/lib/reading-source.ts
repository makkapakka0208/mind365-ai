"use client";

import { useSyncExternalStore } from "react";
import { useAuth } from "@/lib/auth";

export type ReadingSource = "local" | "sync";
const changed = "mind365:reading-source";

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(changed, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(changed, notify);
  };
}

function sourceKey(scope: string) {
  return "mind365:reading-source:" + scope;
}

export function useReadingSource() {
  const { user, loading } = useAuth();
  const scope = loading ? null : user?.id ?? "guest";
  const source = useSyncExternalStore(subscribe, (): ReadingSource => {
    try {
      const saved = scope && localStorage.getItem(sourceKey(scope));
      if (saved === "sync" && user) return "sync";
    } catch { /* Storage can be disabled in private browsing. */ }
    return "local";
  }, () => "local");
  return { source, scope, user, loading };
}

export function setReadingSource(scope: string, source: ReadingSource) {
  localStorage.setItem(sourceKey(scope), source);
  window.dispatchEvent(new Event(changed));
}
