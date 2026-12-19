/**
 * When a shift template is edited, existing shifts still pointing at it are updated only if they
 * still match the pre-edit template snapshot (not individually customised).
 * Mirrors Android `TemplateLinkedShiftSync` (MissionBoard-Android #26).
 */

export type TemplateAppearance = {
  name: string;
  startMinutes: number;
  endMinutes: number;
  color: string;
  textColor: string;
};

export type LinkedShiftRow = {
  id: string;
  user_id: string;
  start_at: string;
  end_at: string;
  title: string | null;
  note: string | null;
  color: string | null;
  text_color: string | null;
  template_id: string | null;
  status: string;
};

export type LinkedShiftPatch = {
  id: string;
  start_at: string;
  end_at: string;
  title: string;
  color: string;
  text_color: string;
};

export function appearanceFromTemplate(t: {
  name: string | null;
  default_start_minutes: number;
  default_end_minutes: number;
  color: string | null;
  text_color: string | null;
}): TemplateAppearance {
  return {
    name: (t.name ?? "").trim(),
    startMinutes: t.default_start_minutes,
    endMinutes: t.default_end_minutes,
    color: t.color || "#3B82F6",
    textColor: t.text_color || "#FFFFFF",
  };
}

type Parts = { y: number; m: number; d: number; h: number; mi: number; s: number };

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string | undefined): Intl.DateTimeFormat {
  const key = timeZone ?? "";
  let f = formatterCache.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      ...(timeZone ? { timeZone } : {}),
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatterCache.set(key, f);
  }
  return f;
}

/** True when `tz` is a usable IANA time zone for Intl. */
export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || !tz.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function partsOf(ms: number, tz: string | undefined): Parts {
  const out: Record<string, number> = {};
  for (const p of formatter(tz).formatToParts(new Date(ms))) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return {
    y: out.year,
    m: out.month,
    d: out.day,
    h: out.hour % 24,
    mi: out.minute,
    s: out.second,
  };
}

/** Offset (local wall clock − UTC) in ms at instant `ms`. */
function offsetAt(ms: number, tz: string | undefined): number {
  const p = partsOf(ms, tz);
  const wall = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s);
  return wall - Math.floor(ms / 1000) * 1000;
}

/** Wall-clock time in `tz` (undefined = runtime zone) → instant ms. */
function zonedToMs(
  y: number,
  m: number,
  d: number,
  minutes: number,
  tz: string | undefined
): number {
  const wall = Date.UTC(y, m - 1, d, Math.floor(minutes / 60), minutes % 60, 0, 0);
  let guess = wall - offsetAt(wall, tz);
  const off2 = offsetAt(guess, tz);
  guess = wall - off2;
  return guess;
}

function clampMinutes(n: number) {
  return Math.min(1439, Math.max(0, Math.floor(n)));
}

/**
 * Template range on the calendar day of `startAt` in `tz`.
 * Overnight when end < start; equal times → 24h. Same rules as web `appliedRangeOnDay`.
 */
export function appliedRangeForShiftDay(
  startAt: Date,
  startMinutes: number,
  endMinutes: number,
  tz: string | undefined
): { start: number; end: number } {
  const day = partsOf(startAt.getTime(), tz);
  const startM = clampMinutes(startMinutes);
  const endM = clampMinutes(endMinutes);
  const start = zonedToMs(day.y, day.m, day.d, startM, tz);
  const endDay = new Date(Date.UTC(day.y, day.m - 1, day.d + (endM < startM ? 1 : 0)));
  let end = zonedToMs(
    endDay.getUTCFullYear(),
    endDay.getUTCMonth() + 1,
    endDay.getUTCDate(),
    endM,
    tz
  );
  if (end <= start) end = start + 24 * 60 * 60 * 1000;
  return { start, end };
}

function sameMinute(a: number, b: number) {
  return Math.floor(a / 60000) === Math.floor(b / 60000);
}

export function titleMatches(shiftTitle: string | null | undefined, oldName: string): boolean {
  const title = (shiftTitle ?? "").trim();
  return title.length === 0 || title === oldName.trim();
}

export function colorEq(a: string | null | undefined, b: string | null | undefined): boolean {
  return (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();
}

export function sameAppearance(a: TemplateAppearance, b: TemplateAppearance): boolean {
  return (
    a.name === b.name &&
    a.startMinutes === b.startMinutes &&
    a.endMinutes === b.endMinutes &&
    colorEq(a.color, b.color) &&
    colorEq(a.textColor, b.textColor)
  );
}

export function matchesOldTemplate(
  shift: LinkedShiftRow,
  templateId: string,
  old: TemplateAppearance,
  tz: string | undefined
): boolean {
  if (shift.status !== "scheduled" || shift.template_id !== templateId) return false;
  if (!titleMatches(shift.title, old.name)) return false;
  if (!colorEq(shift.color, old.color) || !colorEq(shift.text_color, old.textColor)) return false;
  const start = new Date(shift.start_at);
  const end = new Date(shift.end_at);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return false;
  const expected = appliedRangeForShiftDay(start, old.startMinutes, old.endMinutes, tz);
  return sameMinute(start.getTime(), expected.start) && sameMinute(end.getTime(), expected.end);
}

/** Patches for linked shifts that still look like the old template. Notes are not touched. */
export function patchesForUneditedLinkedShifts(
  shifts: LinkedShiftRow[],
  templateId: string,
  old: TemplateAppearance,
  next: TemplateAppearance,
  tz: string | undefined
): LinkedShiftPatch[] {
  if (sameAppearance(old, next)) return [];
  const patches: LinkedShiftPatch[] = [];
  for (const shift of shifts) {
    if (!matchesOldTemplate(shift, templateId, old, tz)) continue;
    const range = appliedRangeForShiftDay(
      new Date(shift.start_at),
      next.startMinutes,
      next.endMinutes,
      tz
    );
    patches.push({
      id: shift.id,
      start_at: new Date(range.start).toISOString(),
      end_at: new Date(range.end).toISOString(),
      title: next.name,
      color: next.color,
      text_color: next.textColor,
    });
  }
  return patches;
}
