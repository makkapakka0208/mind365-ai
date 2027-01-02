/**
 * 主题偏好：浅色 / 深色 / 跟随系统，外加
 * - 质感主题（灰泥 / 铜绿）：html[data-skin]，纹理 + 毛玻璃 + 衬线复古排版（skins.css）；铜绿同时是深色，复用深色覆盖。
 * - 配色主题（浅色 / 卡通 / 浅粉）：html[data-tint]；浅粉也启用深色。
 * 明暗通过 html[data-theme="dark"] 生效。未设置时默认灰泥。
 * 首屏内联脚本使用相同的主题选项和颜色。
 */

export type ThemeSkin = "plaster" | "patina";
export type ThemeTint = "light" | "sakura" | "glass";
export type ThemePreference = "dark" | "system" | ThemeSkin | ThemeTint;

const SKINS: ThemeSkin[] = ["plaster", "patina"];
const TINTS: ThemeTint[] = ["light", "sakura", "glass"];

export const THEME_STORAGE_KEY = "mind365-theme";
export const THEME_CHANGE_EVENT = "mind365:theme-changed";

const DARK_META_COLOR = "#1b140e";
const LIGHT_META_COLOR = "#8B5E3C";
const STYLED_META_COLOR: Record<ThemeSkin | ThemeTint, string> = {
  light: "#f1f7fd",
  plaster: "#ece8df",
  patina: "#1f2b2c",
  sakura: "#f5e6e9",
  glass: "#292d3d",
};

const STORED_PREFS: ThemePreference[] = ["dark", "system", ...SKINS, ...TINTS];

/** 没有保存过偏好时的默认主题。 */
export const DEFAULT_THEME = "plaster" satisfies ThemePreference;

export const DEFAULT_THEME_COLOR = STYLED_META_COLOR[DEFAULT_THEME];

export const themeInitScript = `(function(){
  try {
    var root=document.documentElement;
    var value=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});
    if(value==="sky")value="light";
    var pref=${JSON.stringify(STORED_PREFS)}.includes(value)?value:${JSON.stringify(DEFAULT_THEME)};
    var dark=pref==="dark"||pref==="patina"||pref==="glass"||(pref==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);
    if(dark)root.setAttribute("data-theme","dark");
    if(${JSON.stringify(SKINS)}.includes(pref))root.setAttribute("data-skin",pref);
    if(${JSON.stringify(TINTS)}.includes(pref))root.setAttribute("data-tint",pref);
    else root.removeAttribute("data-tint");
    var meta=document.querySelector('meta[name="theme-color"]');
    if(meta)meta.content=${JSON.stringify(STYLED_META_COLOR)}[pref]||(dark?${JSON.stringify(DARK_META_COLOR)}:${JSON.stringify(LIGHT_META_COLOR)});
  } catch {}
})();`;

export function getThemePreference(): ThemePreference {
  if (typeof window === "undefined") return DEFAULT_THEME;
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    const pref = (raw === "sky" ? "light" : raw) as ThemePreference | null;
    return pref && STORED_PREFS.includes(pref) ? pref : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

function systemPrefersDark(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function resolveTheme(pref: ThemePreference): "light" | "dark" {
  if (pref === "system") return systemPrefersDark() ? "dark" : "light";
  if (pref === "dark" || pref === "patina" || pref === "glass") return "dark";
  return "light";
}

function applyTheme(pref: ThemePreference) {
  const resolved = resolveTheme(pref);
  const skin = (SKINS as string[]).includes(pref) ? (pref as ThemeSkin) : null;
  const tint = (TINTS as string[]).includes(pref) ? (pref as ThemeTint) : null;
  const root = document.documentElement;
  if (resolved === "dark") {
    root.setAttribute("data-theme", "dark");
  } else {
    root.removeAttribute("data-theme");
  }
  if (skin) {
    root.setAttribute("data-skin", skin);
  } else {
    root.removeAttribute("data-skin");
  }
  if (tint) {
    root.setAttribute("data-tint", tint);
  } else {
    root.removeAttribute("data-tint");
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const styled = skin ?? tint;
    const color = styled ? STYLED_META_COLOR[styled] : resolved === "dark" ? DARK_META_COLOR : LIGHT_META_COLOR;
    meta.setAttribute("content", color);
  }
}

export function setThemePreference(pref: ThemePreference) {
  if (typeof window === "undefined") return;
  // 显式保存「跟随系统」，区分用户选择和默认主题。
  window.localStorage.setItem(THEME_STORAGE_KEY, pref);
  applyTheme(pref);
  window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
}

/** 跟随系统时响应系统切换。模块加载即注册（仅浏览器）。 */
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
    applyTheme(getThemePreference());
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  });
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", () => {
      if (getThemePreference() === "system") {
        applyTheme("system");
        window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
      }
    });
}
