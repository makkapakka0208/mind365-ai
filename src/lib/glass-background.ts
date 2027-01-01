"use client";

import { useSyncExternalStore } from "react";

const PREFIX = "mind365:glass-background:";
const CHANGED = "mind365:glass-background-changed";
const EMPTY = () => null;

function subscribe(update: () => void) {
  window.addEventListener(CHANGED, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(CHANGED, update);
    window.removeEventListener("storage", update);
  };
}

export function useGlassBackground(scope: string | null) {
  return useSyncExternalStore(subscribe, () => {
    if (!scope) return null;
    try {
      const value = localStorage.getItem(PREFIX + scope);
      return value && /^data:image\/jpeg;base64,[a-z0-9+/=]+$/i.test(value) ? value : null;
    } catch {
      return null;
    }
  }, EMPTY);
}

export function setGlassBackground(scope: string, value: string | null) {
  if (value) localStorage.setItem(PREFIX + scope, value);
  else localStorage.removeItem(PREFIX + scope);
  window.dispatchEvent(new Event(CHANGED));
}

export async function prepareGlassBackground(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 20 * 1024 * 1024) {
    throw new Error("请选择 20 MB 以内的 JPG、PNG 或 WebP 图片。");
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("当前浏览器无法处理这张图片。");
    context.fillStyle = "#f1f7fd";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.78);
  } finally {
    URL.revokeObjectURL(url);
  }
}
