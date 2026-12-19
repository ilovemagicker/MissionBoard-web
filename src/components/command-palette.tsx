"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

type Hit = { id: string; title: string; status: string };

export function CommandPalette({
  locale,
  spaceId,
}: {
  locale: Locale;
  spaceId: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((v) => !v);
      }
      if (e.key === "Escape") setOpen(false);
    }
    function onOpen() {
      setOpen(true);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("mb-open-cmdk", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mb-open-cmdk", onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setQ("");
      setHits([]);
      setActive(0);
      return;
    }
    const input = document.getElementById("mb-cmdk-input") as HTMLInputElement | null;
    input?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (!spaceId) {
      setHits([]);
      return;
    }
    const query = q.trim();
    let cancelled = false;
    const handle = window.setTimeout(async () => {
      setLoading(true);
      try {
        const supabase = createClient();
        let req = supabase
          .from("missions")
          .select("id,title,status")
          .eq("space_id", spaceId)
          .is("archived_at", null)
          .order("updated_at", { ascending: false })
          .limit(20);
        if (query) {
          req = req.ilike("title", "%" + query + "%");
        }
        const { data } = await req;
        if (!cancelled) {
          setHits((data as Hit[]) ?? []);
          setActive(0);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [open, q, spaceId]);

  const emptyLabel = useMemo(() => {
    if (!spaceId) return t(locale, "commandPaletteNoSpace");
    return t(locale, "commandPaletteEmpty");
  }, [locale, spaceId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center bg-slate-900/40 px-4 pt-[12vh]">
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Close"
        onClick={() => setOpen(false)}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(locale, "commandPaletteTitle")}
        className="relative z-10 w-full max-w-lg overflow-hidden rounded-lg border border-slate-200 bg-white shadow-2xl dark:border-slate-600 dark:bg-slate-900"
      >
        <div className="border-b border-slate-200 px-3 py-2 dark:border-slate-700">
          <input
            id="mb-cmdk-input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((i) => Math.min(i + 1, Math.max(hits.length - 1, 0)));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter" && hits[active]) {
                e.preventDefault();
                window.location.href = "/app/missions/" + hits[active].id;
              }
            }}
            placeholder={t(locale, "commandPaletteHint")}
            className="h-10 w-full bg-transparent text-sm outline-none dark:text-slate-100"
          />
        </div>
        <ul className="max-h-80 overflow-y-auto py-1">
          {loading && hits.length === 0 ? (
            <li className="px-3 py-3 text-sm text-slate-500">…</li>
          ) : hits.length === 0 ? (
            <li className="px-3 py-3 text-sm text-slate-500">{emptyLabel}</li>
          ) : (
            hits.map((h, i) => (
              <li key={h.id}>
                <Link
                  href={"/app/missions/" + h.id}
                  onClick={() => setOpen(false)}
                  onMouseEnter={() => setActive(i)}
                  className={
                    "flex items-center justify-between gap-3 px-3 py-2 text-sm " +
                    (i === active
                      ? "bg-brand/10 text-brand"
                      : "text-slate-800 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800")
                  }
                >
                  <span className="truncate font-medium">{h.title}</span>
                  <span className="shrink-0 text-xs text-slate-400">{h.status}</span>
                </Link>
              </li>
            ))
          )}
        </ul>
        <div className="border-t border-slate-200 px-3 py-1.5 text-[11px] text-slate-400 dark:border-slate-700">
          ⌘K / Ctrl+K
        </div>
      </div>
    </div>
  );
}
