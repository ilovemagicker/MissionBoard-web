"use client";

import React, { FormEvent, useMemo, useState, useTransition } from "react";
import { createMissionAction } from "@/app/actions/missions";
import { FlagIconPicker, DEFAULT_FLAG_ICON } from "@/components/flag-icon";
import { t, tf } from "@/lib/i18n";
import { countDraftSteps, extractChecklist } from "@/lib/checklist-import";
import { deviceTimezone } from "@/lib/start-reminder";
import type { Locale, ProfileRow, RecurrenceFrequency } from "@/lib/types";

const WEEKDAY_KEYS = [
  { iso: 1, key: "weekdayShortMon" as const },
  { iso: 2, key: "weekdayShortTue" as const },
  { iso: 3, key: "weekdayShortWed" as const },
  { iso: 4, key: "weekdayShortThu" as const },
  { iso: 5, key: "weekdayShortFri" as const },
  { iso: 6, key: "weekdayShortSat" as const },
  { iso: 7, key: "weekdayShortSun" as const },
];

export function CreateMissionForm({
  locale,
  spaceId,
  members,
  profiles,
  startReminderEnabled = true,
}: {
  locale: Locale;
  spaceId: string;
  members: { user_id: string; role: string }[];
  profiles: Record<string, ProfileRow>;
  startReminderEnabled?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [repeat, setRepeat] = useState(false);
  const [frequency, setFrequency] = useState<RecurrenceFrequency>("daily");
  const defaultWeekday = useMemo(() => {
    const d = new Date().getDay();
    return d === 0 ? 7 : d;
  }, []);
  const [weekdays, setWeekdays] = useState<number[]>([defaultWeekday]);
  const [endMode, setEndMode] = useState<"never" | "onDate" | "afterCount">(
    "never"
  );
  const [flagIcon, setFlagIcon] = useState<string>(DEFAULT_FLAG_ICON);
  const [description, setDescription] = useState("");
  const [skipChecklistConvert, setSkipChecklistConvert] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [titlePreview, setTitlePreview] = useState("");
  const checklistExtracted = useMemo(
    () => extractChecklist(description),
    [description]
  );
  const pendingChecklistSteps = useMemo(
    () => countDraftSteps(checklistExtracted.steps),
    [checklistExtracted]
  );

  function toggleWeekday(iso: number) {
    setWeekdays((prev) =>
      prev.includes(iso) ? prev.filter((x) => x !== iso) : [...prev, iso].sort()
    );
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("space_id", spaceId);
    fd.set("recurrence_enabled", repeat ? "1" : "0");
    fd.set("start_timezone", deviceTimezone());
    if (skipChecklistConvert) fd.set("skip_checklist_convert", "1");
    if (repeat) {
      fd.set("recurrence_frequency", frequency);
      fd.set("recurrence_weekdays", weekdays.join(","));
      fd.set("recurrence_timezone", deviceTimezone());
    }
    setError(null);
    startTransition(async () => {
      const res = await createMissionAction(fd);
      if (res?.error) setError(res.error);
    });
  }

  return (
    <form
      onSubmit={onSubmit}
      className="w-full max-w-[720px] space-y-4 rounded-lg border border-slate-200 bg-white p-5 max-lg:pb-20 dark:border-slate-700 dark:bg-slate-900"
    >
      {error && (
        <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
      )}
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-700">{t(locale, "title")}</span>
        <input
          name="title"
          required
          value={titlePreview}
          onChange={(e) => setTitlePreview(e.target.value)}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand/30 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
        />
      </label>
      <label className="block text-sm">
        <span className="mb-1 block font-medium text-slate-700">
          {t(locale, "description")}
        </span>
        <textarea
          name="description"
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand/30"
        />
        {pendingChecklistSteps > 0 && !skipChecklistConvert && (
          <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-600 dark:bg-slate-950">
            <div className="mb-1 flex items-center justify-between gap-2">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                {tf(locale, "checklistPreviewTitle", { count: pendingChecklistSteps })}
              </p>
              <span className="text-xs text-slate-400">{t(locale, "preview")}</span>
            </div>
            <div className="space-y-0.5">
              {(() => {
                const render = (
                  steps: typeof checklistExtracted.steps,
                  depth = 0
                ): React.ReactNode =>
                  steps.map((s, i) => (
                    <div key={depth + "-" + i} style={{ paddingLeft: depth * 12 }}>
                      <div className="flex items-start gap-1.5 text-sm text-slate-700 dark:text-slate-200">
                        <span className="mt-0.5 text-slate-400">☐</span>
                        <span>{s.title}</span>
                      </div>
                      {s.children.length > 0 ? render(s.children, depth + 1) : null}
                    </div>
                  ));
                return render(checklistExtracted.steps);
              })()}
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {t(locale, "checklistPreviewHint")}
            </p>
            <button
              type="button"
              onClick={() => setSkipChecklistConvert(true)}
              className="mt-2 text-xs font-semibold text-slate-600 underline hover:text-slate-900 dark:text-slate-300"
            >
              {t(locale, "skipChecklistConvert")}
            </button>
          </div>
        )}
        {pendingChecklistSteps > 0 && skipChecklistConvert && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-500 dark:border-slate-600">
            <span>{t(locale, "skipChecklistConvert")}</span>
            <button
              type="button"
              onClick={() => setSkipChecklistConvert(false)}
              className="font-semibold text-brand"
            >
              {t(locale, "preview")}
            </button>
          </div>
        )}
      </label>
      <FlagIconPicker
        locale={locale}
        value={flagIcon}
        onChange={setFlagIcon}
        name="flag_icon"
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">
            {t(locale, "startDate")}
          </span>
          <input
            type="date"
            name="start_date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">
            {t(locale, "dueDate")}
          </span>
          <input
            type="date"
            name="due_date"
            className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
          />
        </label>
      </div>
<label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">
            {t(locale, "priority")}
          </span>
          <select
            name="priority"
            defaultValue="medium"
            className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
          >
            <option value="high">{t(locale, "priorityHigh")}</option>
            <option value="medium">{t(locale, "priorityMedium")}</option>
            <option value="low">{t(locale, "priorityLow")}</option>
            <option value="none">{t(locale, "priorityNone")}</option>
          </select>
        </label>

      <div className="border-t border-slate-200 pt-3 dark:border-slate-700">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="text-sm font-semibold text-brand"
        >
          {showAdvanced ? t(locale, "formAdvancedHide") : t(locale, "formAdvancedShow")}
        </button>
      </div>

      {showAdvanced && (
      <div className="space-y-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
        {t(locale, "formAdvanced")}
      </p>
      {startReminderEnabled && (
        <fieldset className="space-y-3 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/80">
          <p className="text-sm font-semibold text-slate-800">
            {t(locale, "startReminderSection")}
          </p>
          <p className="text-[11px] text-slate-500">
            {t(locale, "startReminderPushNote")}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                {t(locale, "startTime")}
              </span>
              <input
                type="time"
                name="start_time"
                value={startTime}
                disabled={!startDate}
                onChange={(e) => setStartTime(e.target.value)}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm disabled:bg-slate-100"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                {t(locale, "startReminder")}
              </span>
              <select
                name="start_reminder_minutes"
                defaultValue="default"
                disabled={!startDate || !startTime}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm disabled:bg-slate-100"
              >
                <option value="default">{t(locale, "startReminderDefault")}</option>
                <option value="0">{t(locale, "startReminderOff")}</option>
                <option value="15">{t(locale, "startReminder15")}</option>
                <option value="60">{t(locale, "startReminder60")}</option>
                <option value="1440">{t(locale, "startReminder1440")}</option>
              </select>
            </label>
          </div>
          {!startDate && (
            <p className="text-[11px] text-slate-400">
              {t(locale, "startReminderNeedDate")}
            </p>
          )}
          {startDate && !startTime && (
            <p className="text-[11px] text-slate-400">
              {t(locale, "startReminderNeedTime")}
            </p>
          )}
        </fieldset>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">
            {t(locale, "decisionMaker")}
          </span>
          <select
            name="decision_maker_id"
            defaultValue=""
            className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"
          >
            <option value="">{t(locale, "decisionMakerNone")}</option>
            {members.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {profiles[m.user_id]?.display_name || m.user_id.slice(0, 8)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-[11px] text-slate-400">{t(locale, "decisionMakerHint")}</p>

      <fieldset className="space-y-3 rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/80">
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <input
            type="checkbox"
            checked={repeat}
            onChange={(e) => setRepeat(e.target.checked)}
            className="h-4 w-4"
          />
          {t(locale, "recurrenceToggle")}
        </label>
        {repeat && (
          <>
            <p className="text-[11px] text-slate-500">
              {t(locale, "recurrenceCreateHint")}
            </p>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                {t(locale, "recurrenceFrequency")}
              </span>
              <select
                value={frequency}
                onChange={(e) =>
                  setFrequency(e.target.value as RecurrenceFrequency)
                }
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="daily">{t(locale, "recurrenceDaily")}</option>
                <option value="weekly">{t(locale, "recurrenceWeekly")}</option>
                <option value="monthly">{t(locale, "recurrenceMonthly")}</option>
                <option value="interval">{t(locale, "recurrenceInterval")}</option>
              </select>
            </label>
            {frequency === "weekly" && (
              <div>
                <p className="mb-1 text-sm font-medium text-slate-700">
                  {t(locale, "recurrenceWeekdays")}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {WEEKDAY_KEYS.map((w) => (
                    <button
                      key={w.iso}
                      type="button"
                      onClick={() => toggleWeekday(w.iso)}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        weekdays.includes(w.iso)
                          ? "bg-brand text-white"
                          : "bg-white text-slate-600 ring-1 ring-slate-200"
                      }`}
                    >
                      {t(locale, w.key)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {frequency === "monthly" && (
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">
                  {t(locale, "recurrenceMonthDay")}
                </span>
                <input
                  type="number"
                  name="recurrence_month_day"
                  min={1}
                  max={31}
                  defaultValue={new Date().getDate()}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                />
              </label>
            )}
            {frequency === "interval" && (
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-slate-700">
                  {t(locale, "recurrenceIntervalDays")}
                </span>
                <input
                  type="number"
                  name="recurrence_interval_days"
                  min={1}
                  max={365}
                  defaultValue={2}
                  className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                />
              </label>
            )}
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                {t(locale, "recurrenceTime")}
              </span>
              <input
                type="time"
                name="recurrence_time"
                defaultValue="09:00"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              />
            </label>
            <p className="text-[11px] text-slate-400">
              {t(locale, "recurrenceTimeHint")}
            </p>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-slate-700">
                {t(locale, "recurrenceEnd")}
              </span>
              <select
                name="recurrence_end_mode"
                value={endMode}
                onChange={(e) =>
                  setEndMode(e.target.value as typeof endMode)
                }
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="never">{t(locale, "recurrenceEndNever")}</option>
                <option value="onDate">{t(locale, "recurrenceEndOnDate")}</option>
                <option value="afterCount">
                  {t(locale, "recurrenceEndAfterCount")}
                </option>
              </select>
            </label>
            {endMode === "onDate" && (
              <input
                type="date"
                name="recurrence_end_on"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              />
            )}
            {endMode === "afterCount" && (
              <input
                type="number"
                name="recurrence_max_count"
                min={1}
                max={1000}
                defaultValue={10}
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              />
            )}
          </>
        )}
      </fieldset>

      </div>
      )}

      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 flex justify-end border-t border-slate-200 bg-white/95 px-4 py-2 backdrop-blur dark:border-slate-700 dark:bg-slate-950/95 lg:static lg:border-t lg:bg-transparent lg:px-0 lg:pb-0 lg:pt-4 lg:backdrop-blur-none">
        <button
          type="submit"
          disabled={pending || (repeat && frequency === "weekly" && weekdays.length === 0)}
          className="inline-flex h-11 min-w-[7rem] items-center justify-center rounded-lg bg-brand px-4 text-sm font-semibold text-white hover:bg-brand/90 disabled:opacity-50 lg:h-9"
        >
          {pending ? t(locale, "loading") : t(locale, "create")}
        </button>
      </div>
    </form>
  );
}
