import { test } from "node:test";
import assert from "node:assert/strict";
import {
  countDraftSteps,
  draftStepsToRows,
  extractChecklist,
} from "./checklist-import.ts";

// Mirrors iOS MarkdownTaskImportTests / Android MarkdownTaskImportTest cases.

test("osaka-style bare [ ] with tab children is extracted", () => {
  const text = [
    "為行程製作男士打包清單。",
    "",
    "[ ]  準備衣物分層",
    "\t[ ]  底層：L1 保暖透 1 套",
    "\t[ ]  中層：抓絨 1 件",
    "[ ]  準備鞋子與配件",
    "\t[ ]  舒適步行鞋 1 雙",
    "[ ]  確認不帶 L7\uFFFC",
  ].join("\n");
  const r = extractChecklist(text);
  assert.equal(r.remainingDescription, "為行程製作男士打包清單。");
  assert.deepEqual(
    r.steps.map((s) => s.title),
    ["準備衣物分層", "準備鞋子與配件", "確認不帶 L7"]
  );
  assert.deepEqual(
    r.steps[0].children.map((s) => s.title),
    ["底層：L1 保暖透 1 套", "中層：抓絨 1 件"]
  );
  assert.deepEqual(r.steps[1].children.map((s) => s.title), ["舒適步行鞋 1 雙"]);
  assert.equal(countDraftSteps(r.steps), 6);
});

test("extract leaves prose before and after the list", () => {
  const text = [
    "為行程製作男士打包清單。",
    "晚上約 22:45 下機。",
    "",
    "[ ]  準備衣物分層",
    "\t[ ]  底層：L1",
    "[ ]  確認不帶 L7",
    "",
    "另外記得充電。",
  ].join("\n");
  const r = extractChecklist(text);
  assert.equal(
    r.remainingDescription,
    "為行程製作男士打包清單。\n晚上約 22:45 下機。\n\n另外記得充電。"
  );
  assert.deepEqual(r.steps.map((s) => s.title), ["準備衣物分層", "確認不帶 L7"]);
  assert.deepEqual(r.steps[0].children.map((s) => s.title), ["底層：L1"]);
  assert.equal(countDraftSteps(r.steps), 3);
});

test("plain bullets, numbered notes and bracketed words stay prose", () => {
  const text = [
    "Remember to buy milk and eggs.",
    "- This is just a dash note, not a checkbox",
    "1. Also a numbered note",
    "[Apple] is a company",
    "Contact [x] if needed in a sentence",
  ].join("\n");
  const r = extractChecklist(text);
  assert.equal(r.steps.length, 0);
  assert.equal(r.remainingDescription, text.trim());
});

test("dash / star / plus checkboxes and checked boxes", () => {
  const text = ["Notes stay.", "", "- [ ] Dash box", "* [ ] Star box", "  - [x] Nested", "+ [X] Plus"].join("\n");
  const r = extractChecklist(text);
  assert.equal(r.remainingDescription, "Notes stay.");
  assert.deepEqual(r.steps.map((s) => s.title), ["Dash box", "Star box", "Plus"]);
  assert.deepEqual(r.steps[1].children.map((s) => s.title), ["Nested"]);
});

test("mixed prefixes and 2-space indent", () => {
  const text = ["* [ ] Star", "- [x] Dash checked", "  [ ] Child bare", "[ ] Sibling bare"].join("\n");
  const r = extractChecklist(text);
  assert.equal(r.remainingDescription, "");
  assert.deepEqual(r.steps.map((s) => s.title), ["Star", "Dash checked", "Sibling bare"]);
  assert.deepEqual(r.steps[1].children.map((s) => s.title), ["Child bare"]);
});

test("CRLF and empty checkbox lines", () => {
  const r = extractChecklist("a\r\n[ ] one\r\n[ ]\r\n[ ] two");
  // "[ ]" with no title is not a checkbox item (stays as prose), like mobile.
  assert.deepEqual(r.steps.map((s) => s.title), ["one", "two"]);
  assert.equal(r.remainingDescription, "a\n[ ]");
});

test("empty / null description", () => {
  assert.equal(extractChecklist("").steps.length, 0);
  assert.equal(extractChecklist(null).remainingDescription, "");
});

function ids() {
  let n = 0;
  return () => `id${++n}`;
}

test("nested rows keep parent ids and sibling order", () => {
  const r = extractChecklist("[ ] Parent\n\t[ ] Child A\n\t[ ] Child B\n[ ] Next");
  const rows = draftStepsToRows(r.steps, { nested: true, newId: ids() });
  assert.deepEqual(
    rows.map((x) => [x.id, x.title, x.parentStepId, x.orderIndex]),
    [
      ["id1", "Parent", null, 0],
      ["id2", "Child A", "id1", 0],
      ["id3", "Child B", "id1", 1],
      ["id4", "Next", null, 1],
    ]
  );
});

test("converted rows are appended after existing top-level steps", () => {
  const r = extractChecklist("[ ] A\n[ ] B");
  const rows = draftStepsToRows(r.steps, { nested: true, topOrderOffset: 3, newId: ids() });
  assert.deepEqual(rows.map((x) => x.orderIndex), [3, 4]);
});

test("flat mode keeps level in titles", () => {
  const r = extractChecklist("[ ] Parent\n  [ ] Child\n    [ ] Grand");
  const rows = draftStepsToRows(r.steps, { nested: false, topOrderOffset: 1, newId: ids() });
  assert.deepEqual(
    rows.map((x) => [x.title, x.parentStepId, x.orderIndex]),
    [
      ["Parent", null, 1],
      ["Parent · Child", null, 2],
      ["Parent · Child · Grand", null, 3],
    ]
  );
});

test("levels deeper than 5 are dropped", () => {
  const text = [0, 1, 2, 3, 4, 5].map((d) => "  ".repeat(d) + `[ ] L${d}`).join("\n");
  const r = extractChecklist(text);
  const nested = draftStepsToRows(r.steps, { nested: true, newId: ids() });
  assert.deepEqual(nested.map((x) => x.title), ["L0", "L1", "L2", "L3", "L4"]);
  const flat = draftStepsToRows(r.steps, { nested: false, newId: ids() });
  assert.equal(flat.length, 5);
});
