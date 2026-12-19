"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { setActiveSpaceAction } from "@/app/actions/prefs";
import { roleLabel, t } from "@/lib/i18n";
import type { Locale, SpaceWithRole } from "@/lib/types";

export function SpaceSwitcher({
  spaces,
  activeSpaceId,
  label,
  locale,
}: {
  spaces: SpaceWithRole[];
  activeSpaceId: string | null;
  label: string;
  locale: Locale;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const rootRef = useRef<HTMLDivElement>(null);
  const active = spaces.find((s) => s.id === activeSpaceId) ?? spaces[0] ?? null;

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  if (spaces.length === 0) {
    return <span className="text-sm text-slate-500 dark:text-slate-400">{label}</span>;
  }

  function select(id: string) {
    setOpen(false);
    if (id === activeSpaceId) return;
    startTransition(async () => {
      await setActiveSpaceAction(id);
    });
  }

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        disabled={pending}
        onClick={() => setOpen((v) => !v)}
        className="flex max-w-[14rem] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-800 outline-none hover:bg-slate-50 focus:border-brand focus:ring-1 focus:ring-brand/30 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="truncate">{active?.name ?? label}</span>
        <svg className="h-3.5 w-3.5 shrink-0 text-slate-400" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
          <path d="M5.25 7.5L10 12.25 14.75 7.5" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-1 w-64 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-600 dark:bg-slate-900">
          <ul role="listbox" className="max-h-64 overflow-y-auto py-1">
            {spaces.map((s) => {
              const selected = s.id === (activeSpaceId ?? spaces[0].id);
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => select(s.id)}
                    className={
                      "flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left text-sm " +
                      (selected
                        ? "bg-brand/10 text-brand"
                        : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800")
                    }
                  >
                    <span className="truncate font-medium">{s.name}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {roleLabel(locale, s.role)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-slate-200 dark:border-slate-700">
            <Link
              href="/app/spaces"
              onClick={() => setOpen(false)}
              className="block px-3 py-2 text-sm font-medium text-brand hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {t(locale, "goToSpaceSettings")}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
