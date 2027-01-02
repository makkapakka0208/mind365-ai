"use client";

import { useLayoutEffect } from "react";

import { builtinThemePhoto, themeLookDefaults, useBackgroundPalette, useThemeLook } from "@/lib/theme-appearance";
import { useThemeBackground } from "@/lib/theme-background";
import { useDarkTheme, useMobileViewport, useThemePreference } from "@/lib/theme-colors";
import { THEME_CHANGE_EVENT } from "@/lib/theme";

type RGB = [number, number, number];
const CARD_TOKENS = [
  "--v5-card", "--v5-card-soft", "--v5-card-grad", "--m-base-light",
  "--m-paper-hi", "--m-paper-lo", "--m-paper-soft", "--glass-bg",
];

function rgb(color: string): RGB | null {
  const value = color.trim();
  // Production CSS may shorten rgb()/rgba() to three-, four- or eight-digit hex.
  if (/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)) {
    if (value.length <= 5) {
      return [1, 2, 3].map((index) => parseInt(value[index], 16) * 17) as RGB;
    }
    return [1, 3, 5].map((index) => parseInt(value.slice(index, index + 2), 16)) as RGB;
  }
  const parts = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(value);
  return parts ? [Number(parts[1]), Number(parts[2]), Number(parts[3])] : null;
}

function luminance(color: RGB) {
  const [red, green, blue] = color.map((byte) => {
    const channel = byte / 255;
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
  });
  return red * .2126 + green * .7152 + blue * .0722;
}

function readableAccent(color: RGB, surface: RGB): RGB {
  const light = luminance(surface);
  const target = light > .179 ? 0 : 255;
  for (let step = 0; step < 20; step++) {
    const current = color.map((channel) => Math.round(channel + (target - channel) * step / 20)) as RGB;
    const ink = luminance(current);
    if ((Math.max(light, ink) + .05) / (Math.min(light, ink) + .05) >= 4.5) return current;
  }
  return [target, target, target];
}

export function useAppliedThemeAppearance(scope: string | null) {
  const theme = useThemePreference();
  const dark = useDarkTheme();
  const mobile = useMobileViewport();
  const photo = useThemeBackground(scope, theme);
  const look = useThemeLook(scope, theme);
  const builtinPhoto = builtinThemePhoto(theme, mobile);
  const palette = useBackgroundPalette(look.accent === "auto" ? photo ?? builtinPhoto : null);
  const accent = look.accent === "auto" ? palette[0] : look.accent;

  useLayoutEffect(() => {
    const wallpaper = Boolean(photo && theme !== "glass") || look.imageStrength !== undefined || look.veil !== undefined;
    if (!wallpaper && look.blur === undefined && look.cardOpacity === undefined && !accent) return;

    const root = document.documentElement;
    const applied = new Map<string, string>();
    const computed = getComputedStyle(root);
    if (wallpaper) {
      const defaults = themeLookDefaults(theme, dark);
      const strength = look.imageStrength ?? defaults.imageStrength;
      applied.set("--look-photo", photo ? `url("${photo}")` : `var(--look-builtin-photo, none)`);
      applied.set("--look-image-strength", `${strength}%`);
      applied.set("--look-veil", String((look.veil ?? defaults.veil) / 100));
    }
    if (look.blur !== undefined) applied.set("--look-blur", `${look.blur}px`);
    if (look.cardOpacity !== undefined) {
      const opacity = look.cardOpacity / 100;
      applied.set("--look-card-alpha", String(opacity));
      for (const property of CARD_TOKENS) {
        const color = rgb(computed.getPropertyValue(property));
        if (color) applied.set(property, `rgba(${color.join(", ")}, ${opacity})`);
      }
    }
    const color = accent ? rgb(accent) : null;
    if (color && accent) {
      const surface = rgb(computed.getPropertyValue("--v5-surface")) ?? (dark ? [32, 28, 35] : [250, 247, 242]);
      const ink = `rgb(${readableAccent(color, surface).join(", ")})`;
      const [red, green, blue] = color;
      const darkInk = luminance(color) > .179;
      const onAccent = darkInk ? "#18141d" : "#ffffff";
      const onAccentRgb = darkInk ? "24, 20, 29" : "255, 255, 255";
      for (const property of ["--v5-accent", "--m-accent", "--v5-accent-deep"]) applied.set(property, ink);
      for (const property of ["--look-accent", "--v5-accent-soft", "--v5-accent-fill", "--v5-accent-fill-ring", "--v5-pill-bg"]) {
        applied.set(property, accent);
      }
      for (const property of ["--v5-accent-fill-ink", "--v5-pill-ink", "--m-on-accent"]) applied.set(property, onAccent);
      applied.set("--look-accent-ink", onAccent);
      applied.set("--look-accent-text", ink);
      applied.set("--look-accent-hi", `color-mix(in srgb, ${accent} 75%, #fff)`);
      applied.set("--v5-pill-hover", `color-mix(in srgb, ${accent} 85%, ${onAccent})`);
      applied.set("--v5-accent-rgb", `${red}, ${green}, ${blue}`);
      applied.set("--m-on-accent-rgb", onAccentRgb);
      applied.set("--v5-accent-bg", `rgba(${red}, ${green}, ${blue}, .13)`);
    }
    root.toggleAttribute("data-look-wallpaper", wallpaper);
    root.toggleAttribute("data-look-blur", look.blur !== undefined);
    root.toggleAttribute("data-look-card", look.cardOpacity !== undefined);
    for (const [property, value] of applied) root.style.setProperty(property, value);
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));

    return () => {
      root.removeAttribute("data-look-wallpaper");
      root.removeAttribute("data-look-blur");
      root.removeAttribute("data-look-card");
      for (const property of applied.keys()) root.style.removeProperty(property);
      window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
    };
  }, [theme, dark, photo, look, accent]);

  return theme === "glass" ? photo : null;
}
