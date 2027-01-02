"use client";

import { useSyncExternalStore } from "react";
import { useAuth } from "@/lib/auth";
import type { ReadingSnapshot } from "@/lib/reading-sync";

export type ReadingSource = "local" | "sync" | "file";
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
      if (saved === "file" || (saved === "sync" && user)) return saved;
    } catch { /* Storage can be disabled in private browsing. */ }
    return "local";
  }, () => "local");
  return { source, scope, user, loading };
}

export function setReadingSource(scope: string, source: ReadingSource) {
  localStorage.setItem(sourceKey(scope), source);
  window.dispatchEvent(new Event(changed));
}

function openFiles(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("mind365-reading-imports", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("snapshots");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadReadingFile(scope: string): Promise<ReadingSnapshot | null> {
  const db = await openFiles();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("snapshots").objectStore("snapshots").get(scope);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export async function saveReadingFile(scope: string, data: ReadingSnapshot) {
  const db = await openFiles();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("snapshots", "readwrite");
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore("snapshots").put(data, scope);
    });
  } finally { db.close(); }
}
