/**
 * Checklist → steps, ported from the merged mobile implementations:
 * iOS MissionBoard-iOS#104 (3cb30dd) and Android MissionBoard-Android#25 (69e2889),
 * `MarkdownTaskImport.extractChecklist`.
 *
 * Pulls checkbox lines (`[ ]`, `[x]`, `- [ ]`, `* [ ]`, `+ [ ]`, with tab/space indent)
 * out of freeform description text. Plain bullets (`- note`) and numbered lists stay as
 * prose so ordinary notes are not mistaken for steps.
 */

/** App-side nest cap: 5 levels including the root (same as iOS StepTreeLimits.maxLevels). */
export const CHECKLIST_MAX_LEVELS = 5;

export type DraftStep = {
  title: string;
  children: DraftStep[];
};

export type ChecklistExtraction = {
  remainingDescription: string;
  steps: DraftStep[];
};

export type ChecklistStepRow = {
  id: string;
  title: string;
  parentStepId: string | null;
  orderIndex: number;
};

export function countDraftSteps(steps: DraftStep[]): number {
  return steps.reduce((n, s) => n + 1 + countDraftSteps(s.children), 0);
}

function normalizedLines(text: string): string[] {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\u00A0/g, " ")
    .replace(/\u3000/g, " ")
    .split("\n");
}

/** If `text` starts with `[ ]` / `[x]` / `[X]`, return the title after it. */
function stripCheckboxPrefix(text: string): string | null {
  if (!text.startsWith("[") || text.length < 3) return null;
  if (text[2] !== "]") return null;
  const mark = text[1];
  if (mark !== " " && mark !== "x" && mark !== "X") return null;
  return text.slice(3);
}

function cleanStepTitle(text: string): string {
  return text.replace(/\uFFFC/g, "").trim();
}

const UNICODE_WS = /^[\s\uFEFF]+/;

/** Checkbox-only list item. Returns indent + title, or null if the line is not a checkbox. */
function parseCheckboxItem(line: string): { indent: number; title: string } | null {
  let indent = 0;
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === " ") {
      indent += 1;
      i += 1;
    } else if (ch === "\t") {
      indent += 2;
      i += 1;
    } else {
      break;
    }
  }
  let rest = line.slice(i);
  let stripped: string | null;
  if (rest.startsWith("-") || rest.startsWith("*") || rest.startsWith("+")) {
    rest = rest.slice(1).replace(UNICODE_WS, "");
    stripped = stripCheckboxPrefix(rest);
    if (stripped === null) return null;
  } else {
    stripped = stripCheckboxPrefix(rest);
    if (stripped === null) return null;
  }
  const title = cleanStepTitle(stripped);
  return title ? { indent, title } : null;
}

function buildStepTree(items: { indent: number; title: string }[]): DraftStep[] {
  if (items.length === 0) return [];
  const minIndent = Math.min(...items.map((it) => it.indent));
  const roots: DraftStep[] = [];
  const stack: { level: number; children: DraftStep[] }[] = [];

  for (const item of items) {
    const level = Math.max(0, Math.floor((item.indent - minIndent) / 2));
    const node: DraftStep = { title: item.title, children: [] };
    while (stack.length > 0 && stack[stack.length - 1].level >= level) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(node);
      stack.push({ level, children: node.children });
    } else {
      stack[stack.length - 1].children.push(node);
      stack.push({ level, children: node.children });
    }
  }
  return roots;
}

export function extractChecklist(text: string | null | undefined): ChecklistExtraction {
  const lines = normalizedLines(text ?? "");
  const descLines: string[] = [];
  const stepLines: { indent: number; title: string }[] = [];
  let inList = false;

  for (const raw of lines) {
    const item = parseCheckboxItem(raw);
    if (item) {
      inList = true;
      stepLines.push(item);
      continue;
    }
    if (inList && raw.trim() === "") continue;
    inList = false;
    descLines.push(raw);
  }

  return {
    remainingDescription: descLines.join("\n").trim(),
    steps: buildStepTree(stepLines),
  };
}

function newId(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  // Fallback (very old runtimes): RFC 4122 v4-ish.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Turn draft steps into rows to insert.
 *
 * - nested: keep the tree via parentStepId; top-level rows start at `topOrderOffset`
 *   (existing top-level steps count), children start at 0. Levels deeper than
 *   CHECKLIST_MAX_LEVELS are dropped (same as iOS makeMissionSteps).
 * - not nested (step tree unavailable remotely): children become top-level rows whose
 *   titles keep the parent path (`Parent · Child`).
 *
 * Rows are returned parents-before-children.
 */
export function draftStepsToRows(
  steps: DraftStep[],
  opts: { nested: boolean; topOrderOffset?: number; newId?: () => string }
): ChecklistStepRow[] {
  const makeId = opts.newId ?? newId;
  const offset = opts.topOrderOffset ?? 0;
  const out: ChecklistStepRow[] = [];

  if (opts.nested) {
    const walk = (drafts: DraftStep[], parentId: string | null, depth: number, base: number) => {
      if (depth >= CHECKLIST_MAX_LEVELS) return;
      let i = 0;
      for (const draft of drafts) {
        const title = draft.title.trim();
        if (!title) continue;
        const id = makeId();
        out.push({ id, title, parentStepId: parentId, orderIndex: base + i });
        i += 1;
        if (draft.children.length > 0) walk(draft.children, id, depth + 1, 0);
      }
    };
    walk(steps, null, 0, offset);
  } else {
    const walk = (drafts: DraftStep[], ancestors: string[]) => {
      for (const draft of drafts) {
        const title = draft.title.trim();
        if (!title) continue;
        const path = [...ancestors, title];
        out.push({
          id: makeId(),
          title: path.join(" · "),
          parentStepId: null,
          orderIndex: offset + out.length,
        });
        if (draft.children.length > 0 && path.length < CHECKLIST_MAX_LEVELS) {
          walk(draft.children, path);
        }
      }
    };
    walk(steps, []);
  }
  return out;
}
