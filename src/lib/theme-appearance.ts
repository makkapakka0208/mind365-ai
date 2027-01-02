"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";

import type { ThemePreference } from "@/lib/theme";

export const APPEARANCE_SLIDERS = [
  { key: "imageStrength", label: "背景图浓淡", min: 0, max: 100, unit: "%" },
  { key: "veil", label: "蒙一层白雾", min: 0, max: 80, unit: "%" },
  { key: "cardOpacity", label: "卡片不透明度", min: 10, max: 100, unit: "%" },
  { key: "blur", label: "毛玻璃模糊", min: 0, max: 40, unit: "px" },
] as const;

export const APPEARANCE_ACCENTS = [
  { label: "雾蓝", color: "#7fbbec" }, { label: "樱粉", color: "#eda3b5" },
  { label: "豆绿", color: "#94c48f" }, { label: "奶杏", color: "#e7b483" },
  { label: "薰衣草", color: "#b4a3e2" }, { label: "湖青", color: "#79c4c0" },
  { label: "燕麦", color: "#c2a98e" },
] as const;

type SliderKey = typeof APPEARANCE_SLIDERS[number]["key"];
export type ThemeLook = Partial<Record<SliderKey, number>> & { accent?: string };
const DEFAULT_LOOK: ThemeLook = {};
const NO_PALETTE: string[] = [];
const CHANGED = "mind365:theme-look-changed";
const HEX = /^#[a-f0-9]{6}$/i;

const LOOK_DEFAULTS: Record<ThemePreference, [number, number, number, string]> = {
  glass: [35, 54, 16, "#f0c9de"],
  light: [55, 28, 16, "#7fbbec"],
  dark: [40, 100, 0, "#c89a6e"],
  system: [65, 100, 0, "#8b5e3c"],
  plaster: [100, 52, 22, "#8a6630"],
  patina: [100, 50, 22, "#d0a867"],
  sky: [100, 42, 26, "#4aa8ff"],
  sakura: [55, 52, 26, "#d4668c"],
};

export function themeLookDefaults(theme: ThemePreference, dark: boolean): Required<ThemeLook> {
  const [imageStrength, cardOpacity, blur, accent] = LOOK_DEFAULTS[theme === "system" && dark ? "dark" : theme];
  return { imageStrength, veil: theme === "light" ? 18 : 0, cardOpacity, blur, accent };
}

export function builtinThemePhoto(theme: ThemePreference, mobile: boolean): string | null {
  switch (theme) {
    case "light": return "/textures/rain-night-sea.jpg";
    case "glass": return mobile ? "/textures/rain-night-sea.jpg" : null;
    case "plaster": return "/textures/plaster.jpg";
    case "patina": return "/textures/patina.jpg";
    case "sky": return "/textures/sky-light.jpg";
    case "sakura": return "/textures/sakura.jpg";
    default: return null;
  }
}

function storageKey(scope: string, theme: ThemePreference) {
  return `mind365:theme-look:${scope}:${theme}`;
}

function readLook(raw: string | null): ThemeLook {
  if (!raw) return DEFAULT_LOOK;
  try {
    const values: unknown = JSON.parse(raw);
    if (!values || typeof values !== "object" || Array.isArray(values)) return DEFAULT_LOOK;
    const saved = values as Record<string, unknown>;
    const look: ThemeLook = {};
    for (const slider of APPEARANCE_SLIDERS) {
      const value = saved[slider.key];
      if (typeof value === "number" && Number.isFinite(value)) {
        look[slider.key] = Math.round(Math.max(slider.min, Math.min(value, slider.max)));
      }
    }
    if (typeof saved.accent === "string" && (saved.accent === "auto" || HEX.test(saved.accent))) {
      look.accent = saved.accent.toLowerCase();
    }
    return look;
  } catch {
    return DEFAULT_LOOK;
  }
}

function subscribe(notify: () => void) {
  window.addEventListener(CHANGED, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(CHANGED, notify);
    window.removeEventListener("storage", notify);
  };
}

export function useThemeLook(scope: string | null, theme: ThemePreference) {
  const raw = useSyncExternalStore(subscribe, () => {
    try {
      return scope ? localStorage.getItem(storageKey(scope, theme)) : null;
    } catch {
      return null;
    }
  }, () => null);
  return useMemo(() => readLook(raw), [raw]);
}

export function setThemeLook(scope: string, theme: ThemePreference, patch: ThemeLook | null) {
  const key = storageKey(scope, theme);
  if (patch) {
    const prior = readLook(localStorage.getItem(key));
    localStorage.setItem(key, JSON.stringify({ ...prior, ...patch }));
  } else {
    localStorage.removeItem(key);
  }
  window.dispatchEvent(new Event(CHANGED));
}

function toHex(red: number, green: number, blue: number) {
  return "#" + [red, green, blue].map((channel) => Math.round(channel).toString(16).padStart(2, "0")).join("");
}

async function paletteFromImage(source: string) {
  const image = new Image();
  image.src = source;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return NO_PALETTE;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const bins = new Map<number, { red: number; green: number; blue: number; count: number; weight: number }>();
  let sumRed = 0, sumGreen = 0, sumBlue = 0, total = 0;
  for (let index = 0; index < pixels.length; index += 4) {
    if (pixels[index + 3] < 128) continue;
    const red = pixels[index], green = pixels[index + 1], blue = pixels[index + 2];
    sumRed += red;
    sumGreen += green;
    sumBlue += blue;
    total++;
    const high = Math.max(red, green, blue), low = Math.min(red, green, blue);
    if (high - low < 26 || high < 42 || low > 225) continue;
    const key = (red >> 5) * 64 + (green >> 5) * 8 + (blue >> 5);
    const bin = bins.get(key) ?? { red: 0, green: 0, blue: 0, count: 0, weight: 0 };
    bin.red += red;
    bin.green += green;
    bin.blue += blue;
    bin.count++;
    bin.weight += high - low;
    bins.set(key, bin);
  }
  const colors: string[] = [];
  const samples: number[][] = [];
  const binsByWeight = [...bins.values()].sort((first, second) => second.weight - first.weight);
  for (const bin of binsByWeight) {
    const red = bin.red / bin.count, green = bin.green / bin.count, blue = bin.blue / bin.count;
    const distinct = samples.every(([r, g, b]) => Math.hypot(red - r, green - g, blue - b) > 70);
    if (distinct) {
      samples.push([red, green, blue]);
      colors.push(toHex(red, green, blue));
    }
    if (colors.length === 3) break;
  }
  if (!colors.length && total) colors.push(toHex(sumRed / total, sumGreen / total, sumBlue / total));
  return colors;
}

export function useBackgroundPalette(source: string | null) {
  const [palette, setPalette] = useState<{ source: string; colors: string[] } | null>(null);
  useEffect(() => {
    if (!source) return;
    let active = true;
    void paletteFromImage(source).then((colors) => {
      if (active) setPalette({ source, colors });
    }).catch(() => {
      if (active) setPalette({ source, colors: NO_PALETTE });
    });
    return () => { active = false; };
  }, [source]);
  return source && palette?.source === source ? palette.colors : NO_PALETTE;
}
