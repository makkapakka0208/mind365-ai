"use client";

import { useSyncExternalStore } from "react";

import type { ThemePreference } from "@/lib/theme";

const CHANGED = "mind365:theme-background-changed";
const EMPTY = () => null;
const MAX_ENCODED_BYTES = 240_000;

function backgroundKey(scope: string, theme: ThemePreference) {
  // The rain-night theme keeps the key used by earlier versions.
  return theme === "glass" ? `mind365:glass-background:${scope}` : `mind365:theme-background:${scope}:${theme}`;
}

function subscribe(update: () => void) {
  window.addEventListener(CHANGED, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(CHANGED, update);
    window.removeEventListener("storage", update);
  };
}

export function useThemeBackground(scope: string | null, theme: ThemePreference) {
  return useSyncExternalStore(subscribe, () => {
    if (!scope) return null;
    try {
      const value = localStorage.getItem(backgroundKey(scope, theme));
      return value && /^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(value) ? value : null;
    } catch {
      return null;
    }
  }, EMPTY);
}

export function setThemeBackground(scope: string, theme: ThemePreference, value: string | null) {
  const key = backgroundKey(scope, theme);
  if (value) localStorage.setItem(key, value);
  else localStorage.removeItem(key);
  window.dispatchEvent(new Event(CHANGED));
}

export async function prepareThemeBackground(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 20 * 1024 * 1024) {
    throw new Error("请选择 20 MB 以内的 JPG、PNG 或 WebP 图片。");
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const longestEdge = Math.max(image.naturalWidth, image.naturalHeight);
    if (longestEdge === 0) throw new Error("无法读取这张图片。");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("当前浏览器无法处理这张图片。");
    // Keep room in browser storage for the other themes and diary data.
    for (const maxEdge of [1600, 1200, 900, 640]) {
      const scale = Math.min(1, maxEdge / longestEdge);
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.fillStyle = "#f1f7fd";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const encoded = canvas.toDataURL("image/jpeg", maxEdge === 640 ? .68 : .8);
      if (encoded.length <= MAX_ENCODED_BYTES) return encoded;
    }
    throw new Error("请缩小图片后再试。");
  } finally {
    URL.revokeObjectURL(url);
  }
}
