"use client";

import { LogIn, Settings2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CSSProperties } from "react";

import { MobileTabBar } from "@/components/layout/mobile-tab-bar";
import { desktopNavItems } from "@/components/layout/nav-items";
import { SmartActionCard } from "@/components/layout/smart-action-card";
import { BrandLoader } from "@/components/ui/brand-loader";
import { OnlineStatus } from "@/components/pwa/online-status";
import { PWAInstallPrompt } from "@/components/pwa/install-prompt";
import { ServiceWorkerRegister } from "@/components/pwa/sw-register";
import { useAuth } from "@/lib/auth";
import { useGlassBackground } from "@/lib/glass-background";
import { useThemeTint } from "@/lib/theme-colors";

interface AppShellProps {
  children: React.ReactNode;
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

const PATH_GROUPS: Record<string, string[]> = {
  "/": ["/"],
  "/daily-log": ["/daily-log", "/record", "/journal"],
  "/timeline": ["/timeline"],
  "/library": ["/library", "/quotes"],
  "/notes": ["/notes"],
  "/review": ["/review", "/weekly-review", "/monthly-review", "/yearly-review", "/review-history"],
  "/analytics": ["/analytics"],
  "/life-path": ["/life-path", "/week-plan"],
  "/settings": ["/settings", "/me"],
};

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const { loading, authConfigured, user } = useAuth();
  const background = useGlassBackground(loading ? null : user?.id ?? "guest");
  const cute = useThemeTint() === "sakura";

  // Login page should render without the shell
  if (pathname === "/login") {
    return <>{children}</>;
  }

  // When auth is configured, keep the shell stable while the session hydrates.
  if (authConfigured && loading) {
    return (
      <div
        className="v5-page-bg shell-viewport flex items-center justify-center"
      >
        <BrandLoader />
      </div>
    );
  }

  const isActive = (href: string) => {
    const matchers = PATH_GROUPS[href] ?? [href];
    return matchers.some((matcher) => (matcher === "/" ? pathname === "/" : pathname.startsWith(matcher)));
  };
  return (
    <div
      className="v5-page-bg shell-viewport relative overflow-hidden"
      style={{ color: "var(--v5-ink)", "--glass-photo": background ? `url("${background}")` : undefined } as CSSProperties}
    >
      <div className="shell-frame mx-auto flex h-full w-full max-w-[1500px]">

        {/* Existing sidebar becomes a header in the rain-night theme. */}
        <aside
          aria-label="主导航"
          className="shell-chrome hidden h-full shrink-0 flex-col md:flex"
          style={{
            width: 240,
            background: "transparent",
            padding: "24px 16px",
          }}
        >
          {/* Logo */}
          <Link href="/" className="shell-brand flex items-center gap-2.5" style={{ padding: "0 12px 28px" }}>
            <span
              className="shell-logo-mark grid place-items-center"
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                background: "var(--v5-accent)",
                color: "#fff",
                fontFamily: "var(--v5-serif)",
                fontVariationSettings: '"opsz" 144',
                fontSize: 16,
                fontWeight: 500,
                letterSpacing: "-0.02em",
              }}
            >
              M
            </span>
            <div>
              <span
                className="shell-logo-text"
                style={{
                  fontFamily: "var(--v5-serif)",
                  fontSize: 17,
                  fontWeight: 500,
                  color: "var(--v5-ink)",
                  letterSpacing: "-0.01em",
                }}
              >
                Mind365
              </span>
              <span className="shell-logo-sub">Journal · Anno {new Date().getFullYear()}</span>
            </div>
          </Link>

          {/* Nav list */}
          <nav aria-label="桌面主导航" className="shell-nav grid" style={{ gap: 2 }}>
            {desktopNavItems.map((item, index) => {
              const Icon = cute ? item.cuteIcon : item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  aria-current={active ? "page" : undefined}
                  className="shell-nav-link flex items-center"
                  href={item.href}
                  key={item.href}
                  style={{
                    gap: 12,
                    padding: "10px 12px",
                    borderRadius: 10,
                    border: active ? "1px solid var(--v5-rule)" : "1px solid transparent",
                    fontFamily: "var(--v5-serif)",
                    fontSize: 14.5,
                    fontWeight: active ? 500 : 400,
                    background: active ? "var(--v5-nav-active-bg)" : "transparent",
                    boxShadow: active ? "var(--v5-nav-active-shadow)" : "none",
                    color: active ? "var(--v5-ink)" : "var(--v5-ink2)",
                    transition:
                      "background var(--v5-dur-fast) var(--v5-ease), color var(--v5-dur-fast) var(--v5-ease)",
                  }}
                  onMouseEnter={(e) => {
                    if (!active) e.currentTarget.style.background = "var(--v5-nav-hover-bg)";
                  }}
                  onMouseLeave={(e) => {
                    if (!active) e.currentTarget.style.background = "transparent";
                  }}
                >
                  <span aria-hidden className="shell-nav-num">{ROMAN[index]}</span>
                  <Icon
                    className="shell-nav-icon"
                    size={16}
                    color={active ? "var(--v5-accent)" : "var(--v5-ink3)"}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="shell-spacer" style={{ flex: 1 }} />

          <div className="shell-tools">
            {/* Login / register nudge when not signed in */}
            {authConfigured && !loading && !user && (
              <Link
                href="/login"
                className="shell-sign-in mb-3 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm transition-colors hover:opacity-80"
                style={{
                  background: "rgba(139,94,60,0.08)",
                  color: "var(--v5-accent)",
                  border: "1px solid rgba(139,94,60,0.15)",
                }}
              >
                <LogIn size={15} />
                登录 / 注册
              </Link>
            )}

            <div className="shell-smart"><SmartActionCard /></div>
            <Link href="/settings#appearance" className="shell-appearance" aria-label="外观设置">
              <Settings2 size={19} aria-hidden="true" />
            </Link>
          </div>
        </aside>

        {/* ── Main Content Area — floating card on desktop, edge-to-edge on mobile ── */}
        <div className="shell-content flex h-full min-w-0 flex-1 flex-col overflow-hidden">
          <main className="v5-main-card m-scroll-hidden h-full flex-1 overflow-y-auto px-4 pb-28 pt-5 sm:px-6 md:pb-16 md:pt-8">
            {children}
          </main>
        </div>
      </div>

      <MobileTabBar />
      <OnlineStatus />
      <PWAInstallPrompt />
      <ServiceWorkerRegister />
    </div>
  );
}
