"use client";

import { BookHeart, BookOpen, ChartNoAxesColumn, Compass, Feather, Grid2x2, House, NotebookPen, ScanSearch, Settings, Settings2, Sparkles, Sprout } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useTabMode } from "@/lib/tab-mode";
import { useThemeTint } from "@/lib/theme-colors";

const MATCHERS: Record<string, string[]> = {
  "/": ["/"],
  "/daily-log": ["/daily-log", "/record", "/journal"],
  "/review": ["/review", "/weekly-review", "/monthly-review", "/yearly-review", "/review-history"],
  "/library": ["/library", "/quotes"],
  "/life-path": ["/life-path", "/week-plan"],
  "/settings": ["/settings", "/me"],
};

const ENGLISH_LABELS: Record<string, string> = {
  "/": "Home",
  "/review": "Review",
  "/daily-log": "Record",
  "/library": "Reading",
  "/life-path": "Goals",
  "/settings": "More",
};

interface Tab {
  label: string;
  href: string;
  icon: LucideIcon;
  lightIcon?: LucideIcon;
}

export function MobileTabBar() {
  const pathname = usePathname();
  const tabMode = useTabMode();
  // 卡通主题换用圆润图标
  const tint = useThemeTint();
  const cute = tint === "sakura";

  const record: Tab = { label: "记录", href: "/daily-log", icon: cute ? Feather : NotebookPen };
  const review: Tab = { label: "复盘", href: "/review", icon: cute ? Sparkles : ScanSearch, lightIcon: ChartNoAxesColumn };
  const floatingDock = tint === "glass" || tint === "light";
  const middleTabs = floatingDock ? [review, record] : [record, review];
  const tabs: Tab[] = [
    { label: "首页", href: "/", icon: cute ? House : Grid2x2, lightIcon: House },
    ...middleTabs,
    tabMode === "lifepath"
      ? { label: "主线", href: "/life-path", icon: cute ? Sprout : Compass }
      : { label: "书库", href: "/library", icon: cute ? BookHeart : BookOpen },
    { label: "我的", href: "/settings", icon: cute ? Settings : Settings2 },
  ];

  const isActive = (href: string) => {
    const matchers = MATCHERS[href] ?? [href];
    return matchers.some((matcher) => (matcher === "/" ? pathname === "/" : pathname.startsWith(matcher)));
  };

  return (
    <nav aria-label="手机主导航" className="m-tab-bar md:hidden">
      {tabs.map((tab) => {
        const Icon = tint === "light" ? tab.lightIcon ?? tab.icon : tab.icon;
        const active = isActive(tab.href);
        const central = floatingDock && tab.href === record.href;

        return (
          <Link aria-current={active ? "page" : undefined} aria-label={tab.label}
            className={active ? "active" : ""} data-central={central || undefined} href={tab.href} key={tab.href}>
            <span className="m-tab-icon" aria-hidden="true">
              <Icon size={18} />
            </span>
            {tint === "light" && <span className="m-tab-label" aria-hidden="true">{ENGLISH_LABELS[tab.href]}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
