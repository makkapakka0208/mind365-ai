import type { ReactNode } from "react";

export function LightSettingIcon({ children, emoji }: { children: ReactNode; emoji: string }) {
  return (
    <span className="theme-setting-icon" aria-hidden="true">
      <span>{children}</span>
      <span className="theme-setting-emoji">{emoji}</span>
    </span>
  );
}
