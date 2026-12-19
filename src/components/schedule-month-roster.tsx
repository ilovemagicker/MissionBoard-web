"use client";

import { useMemo } from "react";
import { leaveEntriesOnDay } from "@/components/schedule-leave-panel";
import {
  addDays,
  daysInMonth,
  mondayFirstWeekday,
  startOfMonth,
  toDateKey,
} from "@/lib/calendar";
import { t } from "@/lib/i18n";
import type {
  LeaveEntryRow,
  Locale,
  ProfileRow,
  ShiftRow,
  ShiftTemplateRow,
} from "@/lib/types";

type Member = { user_id: string; role: string; nickname: string | null };

/** Hong Kong general holidays (same list as iOS MonthRosterView). */
const HK_HOLIDAYS = new Set([
  "2026-01-01", "2026-02-17", "2026-02-18", "2026-02-19", "2026-04-03", "2026-04-04",
  "2026-04-06", "2026-04-07", "2026-05-01", "2026-05-25", "2026-06-19", "2026-07-01",
  "2026-09-26", "2026-10-01", "2026-10-19", "2026-12-25", "2026-12-26",
  "2027-01-01", "2027-02-06", "2027-02-08", "2027-02-09", "2027-03-26", "2027-03-27",
  "2027-03-29", "2027-04-05", "2027-05-01", "2027-05-13", "2027-06-09", "2027-07-01",
  "2027-09-16", "2027-10-01", "2027-10-08", "2027-12-25", "2027-12-27",
]);

export function isRosterRedDay(date: Date, key: string) {
  const wd = date.getDay();
  return wd === 0 || wd === 6 || HK_HOLIDAYS.has(key);
}

export function rosterMemberLabel(
  userId: string,
  members: Member[],
  profiles: Record<string, ProfileRow>,
  fallback: string
) {
  const nick = members.find((m) => m.user_id === userId)?.nickname?.trim();
  if (nick) return nick;
  const name = profiles[userId]?.display_name?.trim();
  if (name) return name;
  return fallback;
}

function hhmm(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
}

/** iOS shiftDisplayTitle: shift.title → template name → null (then show time). */
export function rosterShiftTitle(shift: ShiftRow, templates: ShiftTemplateRow[]) {
  const title = shift.title?.trim();
  if (title) return title;
  if (shift.template_id) {
    const name = templates.find((x) => x.id === shift.template_id)?.name?.trim();
    if (name) return name;
  }
  return null;
}

/** One roster cell, styled like iOS RosterCellLabel. */
export function RosterCellContent({
  shifts,
  onLeave,
  paintTarget,
  leaveLabel,
  templates,

}: {
  shifts: ShiftRow[];
  onLeave: boolean;
  paintTarget: boolean;
  leaveLabel: string;
  templates: ShiftTemplateRow[];
}) {
  if (shifts.length > 0) {
    const s = shifts[0];
    const title = rosterShiftTitle(s, templates);
    return (
      <span
        className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[5px] px-px text-center"
        style={{
          backgroundColor: s.color || "#3B5BDB",
          color: s.text_color || "#FFFFFF",
        }}
        title={title || undefined}
      >
        {title ? (
          <span
            className={`line-clamp-2 break-all font-semibold leading-tight ${
              "text-[11px] lg:text-xs"
            }`}
          >
            {title}
          </span>
        ) : (
          <>
            <span className="flex flex-col text-[11px] font-semibold leading-[1.05] tabular-nums lg:hidden">
              <span>{hhmm(s.start_at)}</span>
              <span>{hhmm(s.end_at)}</span>
            </span>
            <span className="hidden text-xs font-semibold tabular-nums lg:inline">
              {hhmm(s.start_at)}-{hhmm(s.end_at)}
            </span>
          </>
        )}
        {shifts.length > 1 ? (
          <span
            className="absolute right-[3px] top-[3px] h-[5px] w-[5px] rounded-full"
            style={{ backgroundColor: s.text_color || "#FFFFFF" }}
            aria-hidden
          />
        ) : null}
      </span>
    );
  }
  if (onLeave) {
    return (
      <span className="flex h-full w-full items-center justify-center rounded-[5px] bg-orange-600/[0.12] text-[11px] font-bold text-orange-600 dark:bg-orange-400/[0.22] dark:text-orange-400">
        {leaveLabel}
      </span>
    );
  }
  if (paintTarget) {
    return (
      <span className="flex h-full w-full items-center justify-center rounded-[5px] border border-dashed border-brand/60 text-[13px] font-semibold text-brand/80">
        ＋
      </span>
    );
  }
  return null;
}

export function ScheduleMonthRoster({
  locale,
  cursor,
  members,
  profiles,
  templates,
  shiftsByDay,
  leaveEntries,
  selectedKey,
  paintMode,
  canEdit,
  onSelectCell,
  onPaintCell,
  onPrevMonth,
  onNextMonth,
  onThisMonth,
}: {
  locale: Locale;
  /** First day of the displayed month */
  cursor: Date;
  members: Member[];
  profiles: Record<string, ProfileRow>;
  templates: ShiftTemplateRow[];
  shiftsByDay: Map<string, ShiftRow[]>;
  leaveEntries: LeaveEntryRow[];
  selectedKey: string;
  paintMode: boolean;
  canEdit: boolean;
  onSelectCell: (userId: string, dayKey: string) => void;
  onPaintCell: (userId: string, dayKey: string) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onThisMonth: () => void;
}) {
  const rows = members.filter((m) => m.role !== "viewer");
  const todayKey = toDateKey(new Date());
  const now = new Date();
  const isCurrentMonth =
    cursor.getFullYear() === now.getFullYear() &&
    cursor.getMonth() === now.getMonth();

  const weeks = useMemo(() => {
    const first = startOfMonth(cursor);
    const lead = mondayFirstWeekday(first);
    const total = daysInMonth(cursor);
    const weekCount = Math.ceil((lead + total) / 7);
    const start = addDays(first, -lead);
    return Array.from({ length: weekCount }, (_, w) =>
      Array.from({ length: 7 }, (_, i) => {
        const date = addDays(start, w * 7 + i);
        const key = toDateKey(date);
        return {
          date,
          key,
          col: i,
          inMonth: date.getMonth() === cursor.getMonth(),
          isToday: key === todayKey,
          red: isRosterRedDay(date, key),
        };
      })
    );
  }, [cursor, todayKey]);

  const letters = useMemo(() => {
    // iOS: CJK/JA/KO use the last character of the weekday name; English the first letter.
    const names = [
      "weekdayShortMon",
      "weekdayShortTue",
      "weekdayShortWed",
      "weekdayShortThu",
      "weekdayShortFri",
      "weekdayShortSat",
      "weekdayShortSun",
    ] as const;
    return names.map((n) => {
      const s = t(locale, n);
      return locale === "en" ? s.slice(0, 1).toUpperCase() : s.slice(-1);
    });
  }, [locale]);

  const monthTitle = cursor.toLocaleDateString(
    locale === "en" ? "en-US" : locale === "ja" ? "ja-JP" : locale === "ko" ? "ko-KR" : locale,
    { year: "numeric", month: "long" }
  );

  const nameCol = "w-[19%] min-w-[54px] max-w-[92px] lg:max-w-[180px]";

  return (
    <div className="space-y-2.5">
      {/* Month chrome: ‹  December 2026  › */}
      <div className="flex items-center gap-1.5 rounded-[14px] border border-slate-200 bg-white p-1.5">
        <button
          type="button"
          onClick={onPrevMonth}
          className="inline-flex h-10 w-10 items-center justify-center"
          aria-label={t(locale, "prevMonth")}
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-base font-semibold text-slate-800">
            ‹
          </span>
        </button>
        <div className="flex flex-1 items-center justify-center gap-1.5">
          <h2 className="text-base font-semibold tabular-nums text-slate-900">
            {monthTitle}
          </h2>
          {!isCurrentMonth ? (
            <button
              type="button"
              onClick={onThisMonth}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-brand hover:bg-brand/10"
              aria-label={t(locale, "scheduleRosterThisMonth")}
              title={t(locale, "scheduleRosterThisMonth")}
            >
              ↺
            </button>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onNextMonth}
          className="inline-flex h-10 w-10 items-center justify-center"
          aria-label={t(locale, "nextMonth")}
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-base font-semibold text-slate-800">
            ›
          </span>
        </button>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-[14px] border border-slate-200 bg-white px-4 py-8 text-center text-sm text-slate-500">
          {t(locale, "scheduleEmptyDay")}
        </p>
      ) : (
        <div className="space-y-2.5">
          {weeks.map((week, wi) => (
            <div
              key={wi}
              className="overflow-hidden rounded-[14px] border border-slate-200 bg-white"
            >
              <div className="flex border-b border-slate-200">
                <div className={`${nameCol} shrink-0`} />
                {week.map((day) => (
                  <div
                    key={day.key}
                    className={`flex h-[38px] min-w-0 flex-1 items-center justify-center ${
                      day.inMonth ? "" : "opacity-35"
                    }`}
                  >
                    <div
                      className={`flex h-[34px] w-[calc(100%-4px)] flex-col items-center justify-center rounded-[7px] ${
                        day.isToday ? "ring-[1.5px] ring-inset ring-brand" : ""
                      }`}
                    >
                      <span
                        className={`text-[11px] font-semibold leading-tight ${
                          day.red ? "text-red-600/85" : "text-slate-500"
                        }`}
                      >
                        {letters[day.col]}
                      </span>
                      <span
                        className={`text-sm leading-tight tabular-nums ${
                          day.isToday ? "font-bold" : "font-semibold"
                        } ${day.red ? "text-red-600" : "text-slate-900"}`}
                      >
                        {day.date.getDate()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
              {rows.map((mem) => {
                return (
                  <div
                    key={mem.user_id}
                    className="flex border-b border-slate-900/[0.06] last:border-b-0"
                  >
                    <div
                      className={`${nameCol} flex h-10 shrink-0 items-center px-1.5 text-xs font-semibold leading-tight text-slate-800 lg:h-12 lg:px-3 lg:text-sm`}
                    >
                      <span className="line-clamp-2 break-all">
                        {rosterMemberLabel(
                          mem.user_id,
                          members,
                          profiles,
                          t(locale, "scheduleMemberFallback")
                        )}
                      </span>
                    </div>
                    {week.map((day) => {
                      const shifts = (shiftsByDay.get(day.key) ?? [])
                        .filter((s) => s.user_id === mem.user_id)
                        .slice()
                        .sort(
                          (a, b) =>
                            new Date(a.start_at).getTime() -
                            new Date(b.start_at).getTime()
                        );
                      const onLeave = leaveEntriesOnDay(
                        leaveEntries,
                        day.key
                      ).some((e) => e.user_id === mem.user_id);
                      const paintable =
                        paintMode && canEdit && shifts.length === 0 && !onLeave;
                      const selected = day.key === selectedKey;
                      return (
                        <button
                          key={day.key}
                          type="button"
                          onClick={() => {
                            if (paintMode && canEdit) onPaintCell(mem.user_id, day.key);
                            else onSelectCell(mem.user_id, day.key);
                          }}
                          className={`flex h-10 min-w-0 flex-1 items-center justify-center p-[3px] transition hover:bg-slate-50 lg:h-12 ${
                            day.inMonth ? "" : "opacity-40"
                          } ${selected && paintMode ? "bg-brand/[0.05]" : ""}`}
                          aria-label={`${rosterMemberLabel(
                            mem.user_id,
                            members,
                            profiles,
                            t(locale, "scheduleMemberFallback")
                          )} ${day.key}`}
                        >
                          <RosterCellContent
                            shifts={shifts}
                            onLeave={onLeave}
                            paintTarget={paintable}
                            leaveLabel={t(locale, "scheduleLeaveBadge")}
                            templates={templates}
                          />
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
