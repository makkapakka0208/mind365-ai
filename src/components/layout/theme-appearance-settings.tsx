"use client";

import { ChevronDown, ImagePlus, Palette } from "lucide-react";
import { useId, useRef, useState } from "react";

import { captureStorageScope } from "@/lib/account-storage";
import { useAuth } from "@/lib/auth";
import {
  APPEARANCE_ACCENTS,
  APPEARANCE_SLIDERS,
  builtinThemePhoto,
  setThemeLook,
  themeLookDefaults,
  useBackgroundPalette,
  useThemeLook,
  type ThemeLook,
} from "@/lib/theme-appearance";
import { prepareThemeBackground, setThemeBackground, useThemeBackground } from "@/lib/theme-background";
import { useDarkTheme, useMobileViewport } from "@/lib/theme-colors";
import type { ThemePreference } from "@/lib/theme";
import { LightSettingIcon } from "@/components/layout/light-setting-icon";

export function ThemeAppearanceSettings({ theme }: { theme: ThemePreference }) {
  const { user, loading } = useAuth();
  const scope = loading ? null : user?.id ?? "guest";
  const mobile = useMobileViewport();
  const dark = useDarkTheme();
  const saved = useThemeBackground(scope, theme);
  const look = useThemeLook(scope, theme);
  const defaults = themeLookDefaults(theme, dark);
  const [expanded, setExpanded] = useState(false);
  const palette = useBackgroundPalette(expanded ? saved ?? builtinThemePhoto(theme, mobile) : null);
  const input = useRef<HTMLInputElement>(null);
  const sliderId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function choose(file: File) {
    if (!scope) return;
    const stillActive = captureStorageScope();
    setBusy(true);
    setError("");
    try {
      const image = await prepareThemeBackground(file);
      if (stillActive()) setThemeBackground(scope, theme, image);
    } catch (cause) {
      if (stillActive()) {
        const quota = cause instanceof DOMException && cause.name === "QuotaExceededError";
        const fileError = cause instanceof Error && cause.message.startsWith("请");
        setError(quota ? "浏览器空间不足，请移除一张自选背景后重试。" : fileError ? cause.message : "无法保存背景，请试试另一张图片。");
      }
    } finally {
      setBusy(false);
    }
  }

  function saveLook(patch: ThemeLook | null) {
    if (!scope) return;
    try {
      setThemeLook(scope, theme, patch);
      setError("");
    } catch {
      setError("无法保存调节，请检查浏览器的本地存储。");
    }
  }

  function resetBackground() {
    if (!scope) return;
    try {
      setThemeBackground(scope, theme, null);
      setError("");
    } catch {
      setError("无法恢复默认背景，请重试。");
    }
  }

  const currentColor = look.accent === "auto" ? palette[0] ?? defaults.accent : look.accent ?? defaults.accent;
  return (
    <div className="theme-look-settings">
      <div className="theme-look-background">
        <div>
          <p className="flex items-center gap-2 font-semibold"><LightSettingIcon emoji="🖼️"><ImagePlus size={16} /></LightSettingIcon>背景图片</p>
          <p className="theme-look-hint">为当前主题选图，图片仅保存在当前浏览器。</p>
        </div>
        <div className="theme-look-actions">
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
          <button type="button" className="theme-look-button" disabled={busy || !scope} onClick={() => input.current?.click()}>
            <ImagePlus size={16} aria-hidden="true" />
            {busy ? "正在处理…" : saved ? "更换图片" : "选择图片"}
          </button>
          {saved && <button type="button" className="theme-look-button" disabled={busy} onClick={resetBackground}>恢复默认背景</button>}
        </div>
      </div>
      <details className="theme-look-details" onToggle={(event) => setExpanded(event.currentTarget.open)}>
        <summary>
          <LightSettingIcon emoji="🎨"><Palette size={17} /></LightSettingIcon>
          <span>自定义当前主题</span>
          <ChevronDown size={17} aria-hidden="true" />
        </summary>
        <div className="theme-look-controls">
          {APPEARANCE_SLIDERS.map((slider) => {
            const value = look[slider.key] ?? defaults[slider.key];
            const id = sliderId + slider.key;
            return (
              <div className="theme-look-slider" key={slider.key}>
                <label htmlFor={id}>{slider.label}</label>
                <input
                  aria-valuetext={value + slider.unit}
                  disabled={!scope}
                  id={id}
                  min={slider.min}
                  max={slider.max}
                  onChange={(event) => saveLook({ [slider.key]: Number(event.currentTarget.value) })}
                  type="range"
                  value={value}
                />
                <output htmlFor={id}>{value}{slider.unit}</output>
              </div>
            );
          })}

          {palette.length > 0 && (
            <fieldset className="theme-look-colors">
              <legend>从背景图取色</legend>
              <div className="theme-look-swatches">
                <button aria-label="跟随背景图的颜色" aria-pressed={look.accent === "auto"} className="theme-look-swatch"
                  disabled={!scope} onClick={() => saveLook({ accent: "auto" })} title="跟随背景图的颜色"
                  style={{ background: palette[0] }} type="button" />
                {palette.slice(1).map((color, index) => (
                  <button key={color} aria-label={`背景色 ${index + 2}`} aria-pressed={look.accent === color}
                    className="theme-look-swatch" disabled={!scope} onClick={() => saveLook({ accent: color })}
                    style={{ background: color }} type="button" />
                ))}
              </div>
            </fieldset>
          )}

          <fieldset className="theme-look-colors">
            <legend>主题色</legend>
            <div className="theme-look-swatches">
              {APPEARANCE_ACCENTS.map(({ label, color }) => (
                <button key={color} aria-label={label} aria-pressed={look.accent !== "auto" && currentColor === color}
                  className="theme-look-swatch" disabled={!scope} onClick={() => saveLook({ accent: color })}
                  style={{ background: color }} title={label} type="button" />
              ))}
              <label className="theme-look-color-picker">
                <input aria-label="自选颜色" disabled={!scope} type="color" value={currentColor}
                  onChange={(event) => saveLook({ accent: event.currentTarget.value })} />
              </label>
            </div>
          </fieldset>

          <button className="theme-look-button" disabled={!scope || !Object.keys(look).length}
            type="button" onClick={() => saveLook(null)}>
            恢复调节默认
          </button>
        </div>
      </details>
      {error && <p className="theme-look-error" role="alert">{error}</p>}
    </div>
  );
}
