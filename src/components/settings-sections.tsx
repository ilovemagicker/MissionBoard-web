"use client";

import React from "react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

type SectionId = "profile" | "plan" | "notifications" | "mcp" | "account";

const SECTIONS: { id: SectionId; labelKey: Parameters<typeof t>[1] }[] = [
  { id: "profile", labelKey: "profileSection" },
  { id: "plan", labelKey: "monPlanQuotaTitle" },
  { id: "notifications", labelKey: "notificationsSection" },
  { id: "mcp", labelKey: "mcpSection" },
  { id: "account", labelKey: "accountSection" },
];

export function SettingsSections({
  locale,
  panels,
}: {
  locale: Locale;
  panels: Record<SectionId, React.ReactNode>;
}) {
  const [section, setSection] = useState<SectionId>("profile");
  const [mobileList, setMobileList] = useState(true);

  useEffect(() => {
    function applyHash() {
      const raw = window.location.hash.replace("#", "");
      if (SECTIONS.some((s) => s.id === raw)) {
        setSection(raw as SectionId);
        setMobileList(false);
      }
    }
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, []);

  function openSection(id: SectionId) {
    setSection(id);
    setMobileList(false);
    window.history.replaceState(null, "", "#" + id);
  }

  return (
    <div className="lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-8 lg:items-start">
      <nav className="mb-4 hidden flex-col gap-1 lg:sticky lg:top-16 lg:flex">
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => openSection(item.id)}
            className={
              "rounded-md px-2.5 py-1.5 text-left text-sm font-medium " +
              (section === item.id
                ? "bg-brand/10 text-brand"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800")
            }
          >
            {t(locale, item.labelKey)}
          </button>
        ))}
      </nav>

      {/* Narrow: section list */}
      <div className={"space-y-2 lg:hidden " + (mobileList ? "block" : "hidden")}>
        <Link
          href="/app/spaces"
          className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          {t(locale, "spacesInMe")}
          <span className="text-slate-400">→</span>
        </Link>
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => openSection(item.id)}
            className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-left text-sm font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            {t(locale, item.labelKey)}
            <span className="text-slate-400">→</span>
          </button>
        ))}
      </div>

      <div className={"space-y-4 " + (mobileList ? "hidden lg:block" : "block")}>
        <button type="button" onClick={() => setMobileList(true)} className="mb-2 text-sm font-semibold text-brand lg:hidden">
          ← {t(locale, "back")}
        </button>
        <div className="lg:hidden">
          <ThemeToggle locale={locale} />
        </div>
        <div className="hidden lg:block">
          <ThemeToggle locale={locale} />
        </div>
        {panels[section]}
      </div>
    </div>
  );
}
