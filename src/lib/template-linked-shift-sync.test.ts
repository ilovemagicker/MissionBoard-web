import { test } from "node:test";
import assert from "node:assert/strict";
import {
  appliedRangeForShiftDay,
  matchesOldTemplate,
  patchesForUneditedLinkedShifts,
  type LinkedShiftRow,
  type TemplateAppearance,
} from "./template-linked-shift-sync.ts";

const HK = "Asia/Hong_Kong";
const tid = "tp-morning";
const morning: TemplateAppearance = {
  name: "Morning",
  startMinutes: 420,
  endMinutes: 900,
  color: "#3B82F6",
  textColor: "#FFFFFF",
};
const early: TemplateAppearance = {
  name: "Early",
  startMinutes: 480,
  endMinutes: 960,
  color: "#F59E0B",
  textColor: "#111827",
};

/** Build an ISO instant for a wall-clock time in a fixed-offset zone (+hours). */
function iso(day: string, minutes: number, offsetH = 8, dayOffset = 0) {
  const [y, m, d] = day.split("-").map(Number);
  const ms =
    Date.UTC(y, m - 1, d + dayOffset, Math.floor(minutes / 60), minutes % 60) -
    offsetH * 3600_000;
  return new Date(ms).toISOString();
}

function linked(o: Partial<LinkedShiftRow> & { startMin?: number; endMin?: number; endNextDay?: boolean; day?: string; offsetH?: number } = {}): LinkedShiftRow {
  const day = o.day ?? "2026-10-06";
  const off = o.offsetH ?? 8;
  const startMin = o.startMin ?? 420;
  const endMin = o.endMin ?? 900;
  const endNext = o.endNextDay ?? endMin <= startMin;
  return {
    id: o.id ?? "sh-1",
    user_id: o.user_id ?? "mia",
    start_at: o.start_at ?? iso(day, startMin, off),
    end_at: o.end_at ?? iso(day, endMin, off, endNext ? 1 : 0),
    title: o.title === undefined ? "Morning" : o.title,
    note: o.note ?? null,
    color: o.color === undefined ? "#3B82F6" : o.color,
    text_color: o.text_color === undefined ? "#FFFFFF" : o.text_color,
    template_id: o.template_id === undefined ? tid : o.template_id,
    status: o.status ?? "scheduled",
  };
}

test("unedited linked shift matches old template", () => {
  assert.equal(matchesOldTemplate(linked(), tid, morning, HK), true);
});

test("seconds are ignored (compare to the minute)", () => {
  const s = linked();
  s.start_at = s.start_at.replace(":00.000Z", ":41.000Z");
  assert.equal(matchesOldTemplate(s, tid, morning, HK), true);
});

test("blank title still counts as unedited", () => {
  assert.equal(matchesOldTemplate(linked({ title: null }), tid, morning, HK), true);
  assert.equal(matchesOldTemplate(linked({ title: "  " }), tid, morning, HK), true);
});

test("color comparison is case-insensitive", () => {
  assert.equal(
    matchesOldTemplate(linked({ color: "#3b82f6", text_color: "#ffffff" }), tid, morning, HK),
    true
  );
});

test("note does not participate in matching", () => {
  assert.equal(matchesOldTemplate(linked({ note: "anything" }), tid, morning, HK), true);
});

test("edited time / title / colour do not match", () => {
  assert.equal(matchesOldTemplate(linked({ startMin: 480, endMin: 960 }), tid, morning, HK), false);
  assert.equal(matchesOldTemplate(linked({ endMin: 960 }), tid, morning, HK), false);
  assert.equal(matchesOldTemplate(linked({ title: "Custom" }), tid, morning, HK), false);
  assert.equal(matchesOldTemplate(linked({ color: "#8B5CF6" }), tid, morning, HK), false);
  assert.equal(matchesOldTemplate(linked({ text_color: "#111827" }), tid, morning, HK), false);
});

test("other template, no template, or cancelled does not match", () => {
  assert.equal(matchesOldTemplate(linked({ template_id: "tp-other" }), tid, morning, HK), false);
  assert.equal(matchesOldTemplate(linked({ template_id: null }), tid, morning, HK), false);
  assert.equal(matchesOldTemplate(linked({ status: "cancelled" }), tid, morning, HK), false);
});

test("overnight unedited shift matches and is moved with overnight end", () => {
  const night: TemplateAppearance = { name: "夜", startMinutes: 22 * 60, endMinutes: 6 * 60, color: "#8B5CF6", textColor: "#FFFFFF" };
  const nightNew: TemplateAppearance = { ...night, name: "夜班", startMinutes: 23 * 60, endMinutes: 7 * 60 };
  const s = linked({ startMin: 22 * 60, endMin: 6 * 60, title: "夜", color: "#8B5CF6", template_id: "tp-night" });
  assert.equal(matchesOldTemplate(s, "tp-night", night, HK), true);
  const [p] = patchesForUneditedLinkedShifts([s], "tp-night", night, nightNew, HK);
  assert.equal(p.start_at, iso("2026-10-06", 23 * 60));
  assert.equal(p.end_at, iso("2026-10-06", 7 * 60, 8, 1));
  assert.equal(p.title, "夜班");
});

test("day shift changed to overnight template ends next day", () => {
  const nightNew: TemplateAppearance = { ...morning, startMinutes: 22 * 60, endMinutes: 6 * 60 };
  const [p] = patchesForUneditedLinkedShifts([linked()], tid, morning, nightNew, HK);
  assert.equal(p.start_at, iso("2026-10-06", 22 * 60));
  assert.equal(p.end_at, iso("2026-10-06", 6 * 60, 8, 1));
});

test("equal start/end means 24h", () => {
  const r = appliedRangeForShiftDay(new Date(iso("2026-10-06", 600)), 540, 540, HK);
  assert.equal(r.end - r.start, 24 * 3600_000);
});

test("patches only unedited linked shifts", () => {
  const rows = [
    linked({ id: "sh-unedited", note: "keep me" }),
    linked({ id: "sh-time", startMin: 480, endMin: 960 }),
    linked({ id: "sh-title", title: "Custom" }),
    linked({ id: "sh-other", template_id: "tp-other" }),
    linked({ id: "sh-cancelled", status: "cancelled" }),
    linked({ id: "sh-blank", title: null, day: "2026-11-02" }),
  ];
  const patches = patchesForUneditedLinkedShifts(rows, tid, morning, early, HK);
  assert.deepEqual(patches.map((p) => p.id), ["sh-unedited", "sh-blank"]);
  const p = patches[0];
  assert.equal(p.title, "Early");
  assert.equal(p.color, "#F59E0B");
  assert.equal(p.text_color, "#111827");
  assert.equal(p.start_at, iso("2026-10-06", 480));
  assert.equal(p.end_at, iso("2026-10-06", 960));
  assert.equal(patches[1].start_at, iso("2026-11-02", 480));
  assert.equal("note" in p, false);
});

test("no patches when appearance unchanged (colour case only)", () => {
  const same = { ...morning, color: "#3b82f6" };
  assert.deepEqual(patchesForUneditedLinkedShifts([linked()], tid, morning, same, HK), []);
});

test("UTC zone: early-morning HK shift belongs to previous UTC day but matches in HK zone", () => {
  const s = linked({ startMin: 420 });
  assert.equal(matchesOldTemplate(s, tid, morning, HK), true);
  assert.equal(matchesOldTemplate(s, tid, morning, "UTC"), false);
});

test("DST zone keeps wall-clock time", () => {
  const NY = "America/New_York";
  // 2026-03-07 is before US DST start (Mar 8 2026); shift at 07:00 EST (UTC-5)
  const s = linked({ day: "2026-03-07", offsetH: -5 });
  assert.equal(matchesOldTemplate(s, tid, morning, NY), true);
  const [p] = patchesForUneditedLinkedShifts([s], tid, morning, early, NY);
  // 2026-03-07 still EST
  assert.equal(p.start_at, iso("2026-03-07", 480, -5));
});

test("undefined zone falls back to runtime zone", () => {
  const start = new Date(2026, 9, 6, 7, 0);
  const end = new Date(2026, 9, 6, 15, 0);
  const s = linked({ start_at: start.toISOString(), end_at: end.toISOString() });
  assert.equal(matchesOldTemplate(s, tid, morning, undefined), true);
});
