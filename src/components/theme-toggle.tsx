"use client";

import { useTheme } from "@/components/theme-provider";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import type { ThemePreference } from "@/lib/theme";

export function ThemeToggle({ locale }: { locale: Locale }) {
  const { preference, setPreference } = useTheme();
  const options: {
    id: ThemePreference;
    key: "darkModeSystem" | "darkModeLight" | "darkModeDark";
  }[] = [
    { id: "system", key: "darkModeSystem" },
    { id: "light", key: "darkModeLight" },
    { id: "dark", key: "darkModeDark" },
  ];

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <p className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
        {t(locale, "darkMode")}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setPreference(opt.id)}
            className={
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors " +
              (preference === opt.id
                ? "bg-brand text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700")
            }
          >
            {t(locale, opt.key)}
          </button>
        ))}
      </div>
    </div>
  );
}
