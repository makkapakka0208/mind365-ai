"use client";

import { useMemo, useSyncExternalStore } from "react";

import { DEFAULT_THEME, getThemePreference, THEME_CHANGE_EVENT, type ThemePreference } from "@/lib/theme";

/**
 * 把当前主题的 CSS 变量读成具体颜色，给 Chart.js 这类不能直接用 var() 的地方。
 * 切换主题（setThemePreference 会派发 THEME_CHANGE_EVENT）后自动重读。
 */

const VARS = ["--v5-accent-rgb", "--v5-ink-rgb", "--v5-ink", "--v5-ink2", "--v5-ink3", "--v5-surface", "--v5-rule"] as const;

function subscribe(cb: () => void) {
  window.addEventListener(THEME_CHANGE_EVENT, cb);
  return () => window.removeEventListener(THEME_CHANGE_EVENT, cb);
}

function snapshot() {
  const style = getComputedStyle(document.documentElement);
  return VARS.map((v) => style.getPropertyValue(v).trim()).join("|");
}

function readTint() {
  return document.documentElement.getAttribute("data-tint") ?? "";
}

export function useThemePreference() {
  return useSyncExternalStore<ThemePreference>(subscribe, getThemePreference, () => DEFAULT_THEME);
}

export function useDarkTheme() {
  return useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme === "dark", () => false);
}

/** 当前配色主题，未使用配色主题时为空串。 */
export function useThemeTint(): string {
  return useSyncExternalStore(subscribe, readTint, () => "");
}

const MOBILE_QUERY = "(max-width: 767px)";

function subscribeMobile(notify: () => void) {
  const query = window.matchMedia(MOBILE_QUERY);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

export function useMobileViewport() {
  return useSyncExternalStore(subscribeMobile, () => window.matchMedia(MOBILE_QUERY).matches, () => false);
}

export function useGlassMobile() {
  const mobile = useMobileViewport();
  return useThemeTint() === "glass" && mobile;
}

export interface ThemeColors {
  /** 强调色，按透明度取 */
  accent: (alpha?: number) => string;
  /** 正文色通道，按透明度取（网格线、空状态等） */
  inkA: (alpha: number) => string;
  ink: string;
  ink2: string;
  ink3: string;
  surface: string;
  rule: string;
}

export function useThemeColors(): ThemeColors {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "");
  return useMemo(() => {
    const [accentRgb, inkRgb, ink, ink2, ink3, surface, rule] = raw ? raw.split("|") : [];
    const a = accentRgb || "139, 94, 60";
    const i = inkRgb || "60, 50, 35";
    return {
      accent: (alpha = 1) => `rgba(${a}, ${alpha})`,
      inkA: (alpha) => `rgba(${i}, ${alpha})`,
      ink: ink || "#2a241d",
      ink2: ink2 || "#564b3e",
      ink3: ink3 || "#857865",
      surface: surface || "#ffffff",
      rule: rule || "rgba(60, 50, 35, 0.12)",
    };
  }, [raw]);
}
