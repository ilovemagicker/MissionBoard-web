"use client";

import { leaveEntriesOnDay } from "@/components/schedule-leave-panel";
import {
  isRosterRedDay,
  RosterCellContent,
  rosterMemberLabel,
} from "@/components/schedule-month-roster";
import { addDays, startOfWeekMonday, toDateKey } from "@/lib/calendar";
import { t, weekdaysMonFirst } from "@/lib/i18n";
import type {
  LeaveEntryRow,
  Locale,
  ProfileRow,
  ShiftRow,
  ShiftTemplateRow,
} from "@/lib/types";

type Member = { user_id: string; role: string; nickname: string | null };

/**
 * 週視圖 — laid out like the iOS week roster (MemberDutyView):
 * ‹ range › chrome card, then one card with a fixed member column and seven day
 * columns that always fit the width (no horizontal scroll).
 */
export function ScheduleWeekMatrix({
  locale,
  weekAnchorKey,
  members,
  profiles,
  templates,
  shiftsByDay,
  leaveEntries,
  selectedKey,
  paintMode,
  paintTargetUserId,
  currentUserId,
  canEdit,
  onSelectDay,
  onSelectCell,
  onPaintCell,
  onPrevWeek,
  onNextWeek,
  onThisWeek,
}: {
  locale: Locale;
  /** Any date key inside the visible week */
  weekAnchorKey: string;
  members: Member[];
  profiles: Record<string, ProfileRow>;
  templates: ShiftTemplateRow[];
  shiftsByDay: Map<string, ShiftRow[]>;
  leaveEntries: LeaveEntryRow[];
  selectedKey: string;
  paintMode: boolean;
  paintTargetUserId: string;
  currentUserId: string;
  canEdit: boolean;
  onSelectDay: (dayKey: string) => void;
  onSelectCell: (userId: string, dayKey: string) => void;
  onPaintCell: (userId: string, dayKey: string) => void;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onThisWeek: () => void;
}) {
  const [y, m, d] = weekAnchorKey.split("-").map(Number);
  const weekStart = startOfWeekMonday(new Date(y, m - 1, d));
  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekKeys = weekDates.map(toDateKey);
  const todayKey = toDateKey(new Date());
  const isCurrentWeek =
    toDateKey(weekStart) === toDateKey(startOfWeekMonday(new Date()));
  const weekdays = weekdaysMonFirst(locale);

  const rows = members.filter((mem) => mem.role !== "viewer");

  const rangeLabel = (() => {
    const first = weekDates[0];
    const last = weekDates[6];
    const fmt = (dt: Date) => `${dt.getMonth() + 1}/${dt.getDate()}`;
    const base = `${fmt(first)} – ${fmt(last)}`;
    if (first.getFullYear() !== new Date().getFullYear()) {
      return `${first.getFullYear()} ${base}`;
    }
    return base;
  })();

  let onCount = 0;
  let leaveCount = 0;
  let emptyCount = 0;
  for (const mem of rows) {
    for (const key of weekKeys) {
      const shifts = (shiftsByDay.get(key) ?? []).filter(
        (s) => s.user_id === mem.user_id
      );
      const onLeave = leaveEntriesOnDay(leaveEntries, key).some(
        (e) => e.user_id === mem.user_id
      );
      if (shifts.length > 0) onCount += 1;
      else if (onLeave) leaveCount += 1;
      else emptyCount += 1;
    }
  }

  const summary = t(locale, "scheduleWeekSummary")
    .replace("{on}", String(onCount))
    .replace("{leave}", String(leaveCount))
    .replace("{empty}", String(emptyCount));

  function dayHeadcount(key: string) {
    return new Set((shiftsByDay.get(key) ?? []).map((s) => s.user_id)).size;
  }

  function dayHasLeave(key: string) {
    return leaveEntriesOnDay(leaveEntries, key).length > 0;
  }

  const nameCol = "w-[19%] min-w-[54px] max-w-[92px] lg:max-w-[180px]";
  const fallback = t(locale, "scheduleMemberFallback");

  return (
    <div className="space-y-2.5">
      {/* Week chrome: ‹ 9/28 – 10/4 › */}
      <div className="flex items-center gap-2 rounded-[14px] border border-slate-200 bg-white p-1.5">
        <button
          type="button"
          onClick={onPrevWeek}
          className="inline-flex h-10 w-10 items-center justify-center"
          aria-label={t(locale, "prevMonth")}
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-base font-semibold text-slate-800">
            ‹
          </span>
        </button>
        <div className="flex flex-1 flex-col items-center">
          <div className="flex items-center gap-1.5">
            <p className="text-base font-semibold tabular-nums text-slate-900">
              {rangeLabel}
            </p>
            {!isCurrentWeek ? (
              <button
                type="button"
                onClick={onThisWeek}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-brand hover:bg-brand/10"
                aria-label={t(locale, "scheduleBackThisWeek")}
                title={t(locale, "scheduleBackThisWeek")}
              >
                ↺
              </button>
            ) : null}
          </div>
          <p className="text-xs text-slate-500">{summary}</p>
        </div>
        <button
          type="button"
          onClick={onNextWeek}
          className="inline-flex h-10 w-10 items-center justify-center"
          aria-label={t(locale, "nextMonth")}
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-base font-semibold text-slate-800">
            ›
          </span>
        </button>
      </div>

      <div className="overflow-hidden rounded-[14px] border border-slate-200 bg-white">
        <div className="flex border-b border-slate-200">
          <div
            className={`${nameCol} flex h-14 shrink-0 items-center px-1.5 text-[11px] font-semibold text-slate-500 lg:px-3`}
          >
            {t(locale, "scheduleMemberColumn")}
          </div>
          {weekDates.map((dt, i) => {
            const key = weekKeys[i];
            const isToday = key === todayKey;
            const selected = key === selectedKey;
            const count = dayHeadcount(key);
            const hasLeave = dayHasLeave(key);
            const red = isRosterRedDay(dt, key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectDay(key)}
                className={`flex h-14 min-w-0 flex-1 flex-col items-center justify-center ${
                  selected ? "bg-brand/[0.06]" : ""
                }`}
              >
                <span
                  className={`text-[11px] font-semibold leading-tight ${
                    isToday ? "text-brand" : red ? "text-red-600/85" : "text-slate-500"
                  }`}
                >
                  {weekdays[i]}
                </span>
                <span
                  className={`text-sm leading-tight tabular-nums ${
                    isToday ? "font-bold text-brand" : "font-semibold"
                  } ${!isToday && red ? "text-red-600" : ""} ${
                    !isToday && !red ? "text-slate-900" : ""
                  }`}
                >
                  {dt.getDate()}
                </span>
                <span className="flex items-center gap-0.5 text-[10px] font-semibold leading-tight">
                  {count === 0 && hasLeave ? (
                    <span className="text-orange-600">
                      {t(locale, "scheduleLeaveBadge")}
                    </span>
                  ) : count === 0 ? (
                    <span className="text-slate-300">
                      {t(locale, "scheduleEmptyCell")}
                    </span>
                  ) : (
                    <span className="tabular-nums text-brand">{count}</span>
                  )}
                  {hasLeave && count > 0 ? (
                    <span className="h-[5px] w-[5px] rounded-full bg-orange-600" aria-hidden />
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>

        {rows.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm text-slate-500">
            {t(locale, "scheduleEmptyDay")}
          </p>
        ) : (
          rows.map((mem) => (
            <div
              key={mem.user_id}
              className="flex border-b border-slate-900/[0.06] last:border-b-0"
            >
              <div
                className={`${nameCol} flex h-14 shrink-0 items-center px-1.5 text-xs font-semibold leading-tight text-slate-800 lg:h-16 lg:px-3 lg:text-sm`}
              >
                <span className="line-clamp-2 break-all">
                  {mem.user_id === currentUserId
                    ? t(locale, "scheduleForMe")
                    : rosterMemberLabel(mem.user_id, members, profiles, fallback)}
                </span>
              </div>
              {weekKeys.map((key) => {
                const selected = key === selectedKey;
                const shifts = (shiftsByDay.get(key) ?? [])
                  .filter((s) => s.user_id === mem.user_id)
                  .slice()
                  .sort(
                    (a, b) =>
                      new Date(a.start_at).getTime() -
                      new Date(b.start_at).getTime()
                  );
                const onLeave = leaveEntriesOnDay(leaveEntries, key).some(
                  (e) => e.user_id === mem.user_id
                );
                const occupied = shifts.length > 0;
                const paintable = paintMode && canEdit && !occupied && !onLeave;
                return (
                  <button
                    key={`${mem.user_id}-${key}`}
                    type="button"
                    onClick={() => {
                      if (paintMode && canEdit) {
                        onPaintCell(mem.user_id, key);
                      } else {
                        onSelectCell(mem.user_id, key);
                      }
                    }}
                    className={`flex h-14 min-w-0 flex-1 items-center justify-center p-[3px] transition hover:bg-slate-50 lg:h-16 ${
                      selected ? "bg-brand/[0.04]" : ""
                    } ${
                      paintMode &&
                      paintTargetUserId === mem.user_id &&
                      !occupied
                        ? "bg-violet-50/60"
                        : ""
                    }`}
                    aria-label={`${rosterMemberLabel(
                      mem.user_id,
                      members,
                      profiles,
                      fallback
                    )} ${key}`}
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
          ))
        )}
      </div>
    </div>
  );
}
