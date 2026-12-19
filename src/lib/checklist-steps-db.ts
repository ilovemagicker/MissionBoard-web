import type { SupabaseClient } from "@supabase/supabase-js";
import {
  draftStepsToRows,
  type ChecklistStepRow,
  type DraftStep,
} from "@/lib/checklist-import";
import { isSchemaMissingError } from "@/lib/errors";

/** True when mission_steps.parent_step_id (033) is available. */
export async function stepTreeAvailable(supabase: SupabaseClient): Promise<boolean> {
  const { error } = await supabase.from("mission_steps").select("parent_step_id").limit(1);
  if (error && isSchemaMissingError(error)) return false;
  return true;
}

/** Count existing top-level steps of a mission. */
export async function countTopLevelSteps(
  supabase: SupabaseClient,
  missionId: string,
  nested: boolean
): Promise<number> {
  let q = supabase
    .from("mission_steps")
    .select("id", { count: "exact", head: true })
    .eq("mission_id", missionId);
  if (nested) q = q.is("parent_step_id", null);
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

/**
 * Insert checklist steps (parents before children). All rows are inserted as not-done.
 * Returns the inserted ids; on failure, inserted rows are removed again and the error is thrown.
 */
export async function insertChecklistSteps(
  supabase: SupabaseClient,
  missionId: string,
  steps: DraftStep[],
  opts: { nested: boolean; topOrderOffset: number }
): Promise<{ rows: ChecklistStepRow[] }> {
  const rows = draftStepsToRows(steps, opts);
  const inserted: string[] = [];
  try {
    for (const row of rows) {
      const payload: Record<string, unknown> = {
        id: row.id,
        mission_id: missionId,
        title: row.title,
        order_index: row.orderIndex,
        is_done: false,
      };
      if (opts.nested && row.parentStepId) payload.parent_step_id = row.parentStepId;
      const { error } = await supabase.from("mission_steps").insert(payload);
      if (error) throw error;
      inserted.push(row.id);
    }
  } catch (err) {
    if (inserted.length > 0) {
      await supabase.from("mission_steps").delete().in("id", inserted);
    }
    throw err;
  }
  return { rows };
}
