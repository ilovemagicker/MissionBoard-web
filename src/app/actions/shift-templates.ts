"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/config";
import { formatError } from "@/lib/errors";
import { appliedRangeOnDay } from "@/lib/shift-templates";
import {
  appearanceFromTemplate,
  isValidTimeZone,
  patchesForUneditedLinkedShifts,
  type LinkedShiftRow,
} from "@/lib/template-linked-shift-sync";

async function requireAuthedClient() {
  if (!isSupabaseConfigured()) throw new Error("Supabase not configured");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not authenticated");
  return { supabase, user };
}

function revalidateSchedule() {
  revalidatePath("/app/schedule");
}

function clampMinutes(n: number) {
  return Math.min(1439, Math.max(0, Math.floor(n)));
}

/** Resolve assignee: self always; other members only if caller is space admin/owner. */
async function resolveShiftUserId(
  supabase: Awaited<ReturnType<typeof createClient>>,
  spaceId: string,
  callerId: string,
  requestedUserId: string | undefined
): Promise<string> {
  const target = requestedUserId?.trim() || callerId;
  if (target === callerId) return callerId;

  const { data: me, error: meErr } = await supabase
    .from("space_members")
    .select("role")
    .eq("space_id", spaceId)
    .eq("user_id", callerId)
    .maybeSingle();
  if (meErr) throw meErr;
  const role = me?.role as string | undefined;
  if (role !== "owner" && role !== "admin") {
    throw new Error("Only space admin/owner can create shifts for others");
  }

  const { data: targetRow, error: targetErr } = await supabase
    .from("space_members")
    .select("user_id,role")
    .eq("space_id", spaceId)
    .eq("user_id", target)
    .maybeSingle();
  if (targetErr) throw targetErr;
  if (!targetRow) throw new Error("Target is not a space member");
  if ((targetRow.role as string) === "viewer") {
    throw new Error("Cannot assign shifts to viewer members");
  }
  return target;
}

export async function createShiftTemplateAction(input: {
  spaceId: string;
  name: string;
  defaultStartMinutes: number;
  defaultEndMinutes: number;
  color: string;
  textColor: string;
}) {
  try {
    const { supabase, user } = await requireAuthedClient();
    const name = input.name.trim();
    if (!input.spaceId || !name) {
      throw new Error("Space and name are required");
    }
    const start = clampMinutes(input.defaultStartMinutes);
    const end = clampMinutes(input.defaultEndMinutes);
    const row = {
      space_id: input.spaceId,
      created_by: user.id,
      name,
      default_start_minutes: start,
      default_end_minutes: end,
      color: input.color || "#3B82F6",
      text_color: input.textColor || "#FFFFFF",
      owner_user_id: user.id,
    };

    let { data, error } = await supabase
      .from("shift_templates")
      .insert(row)
      .select("id")
      .single();

    // Pre-028: owner_user_id column missing → retry without it.
    if (error && /owner_user_id/i.test(error.message)) {
      const legacy = {
        space_id: row.space_id,
        created_by: row.created_by,
        name: row.name,
        default_start_minutes: row.default_start_minutes,
        default_end_minutes: row.default_end_minutes,
        color: row.color,
        text_color: row.text_color,
      };
      ({ data, error } = await supabase
        .from("shift_templates")
        .insert(legacy)
        .select("id")
        .single());
    }

    if (error) throw error;
    if (!data?.id) throw new Error("Create failed");
    revalidateSchedule();
    return { ok: true as const, id: data.id as string };
  } catch (err) {
    return { error: formatError(err) };
  }
}

export async function updateShiftTemplateAction(input: {
  id: string;
  name: string;
  defaultStartMinutes: number;
  defaultEndMinutes: number;
  color: string;
  textColor: string;
  /**
   * IANA time zone of the editor's device (e.g. "Asia/Hong_Kong"). Used to place template
   * minutes on each linked shift's start day. Falls back to the server zone when missing.
   */
  timeZone?: string;
}) {
  try {
    const { supabase } = await requireAuthedClient();
    const name = input.name.trim();
    if (!name) throw new Error("Name is required");
    const next = {
      name,
      default_start_minutes: clampMinutes(input.defaultStartMinutes),
      default_end_minutes: clampMinutes(input.defaultEndMinutes),
      color: input.color || "#3B82F6",
      text_color: input.textColor || "#FFFFFF",
    };

    // Snapshot before the update, to tell unedited linked shifts from customised ones.
    const { data: before, error: beforeError } = await supabase
      .from("shift_templates")
      .select(
        "id,space_id,name,default_start_minutes,default_end_minutes,color,text_color"
      )
      .eq("id", input.id)
      .maybeSingle();
    if (beforeError) throw beforeError;

    const { data: updatedRows, error } = await supabase
      .from("shift_templates")
      .update(next)
      .eq("id", input.id)
      .select("id");
    if (error) throw error;
    if (!updatedRows || updatedRows.length === 0) {
      throw new Error("Template not found or not editable");
    }

    let syncedShifts = 0;
    try {
    if (before) {
      const tz = isValidTimeZone(input.timeZone) ? input.timeZone : undefined;
      const oldAppearance = appearanceFromTemplate(before);
      const newAppearance = appearanceFromTemplate(next);
      const linked: LinkedShiftRow[] = [];
      const pageSize = 1000;
      for (let from = 0; ; from += pageSize) {
        const { data, error: shiftsError } = await supabase
          .from("shifts")
          .select(
            "id,user_id,start_at,end_at,title,note,color,text_color,template_id,status"
          )
          .eq("space_id", before.space_id as string)
          .eq("template_id", input.id)
          .eq("status", "scheduled")
          .order("start_at", { ascending: true })
          .order("id", { ascending: true })
          .range(from, from + pageSize - 1);
        if (shiftsError) throw shiftsError;
        const rows = (data ?? []) as LinkedShiftRow[];
        linked.push(...rows);
        if (rows.length < pageSize) break;
      }
      const patches = patchesForUneditedLinkedShifts(
        linked,
        input.id,
        oldAppearance,
        newAppearance,
        tz
      );
      for (const patch of patches) {
        const { error: patchError } = await supabase
          .from("shifts")
          .update({
            start_at: patch.start_at,
            end_at: patch.end_at,
            title: patch.title,
            color: patch.color,
            text_color: patch.text_color,
          })
          .eq("id", patch.id)
          .eq("status", "scheduled");
        if (patchError) throw patchError;
        syncedShifts += 1;
      }
    }
    } catch {
      // Template itself was saved; only reading/updating applied shifts failed.
      revalidateSchedule();
      return { error: "sync_partial" as const, syncPartial: true as const };
    }
    revalidateSchedule();
    return { ok: true as const, syncedShifts };
  } catch (err) {
    return { error: formatError(err) };
  }
}

export async function deleteShiftTemplateAction(id: string) {
  try {
    const { supabase } = await requireAuthedClient();
    const { error } = await supabase
      .from("shift_templates")
      .delete()
      .eq("id", id);
    if (error) throw error;
    revalidateSchedule();
    return { ok: true as const };
  } catch (err) {
    return { error: formatError(err) };
  }
}

/** Apply a template as a shift for the assignee on the given local day (YYYY-MM-DD). */
export async function applyShiftTemplateAction(input: {
  spaceId: string;
  templateId: string;
  dayKey: string;
  /** Assignee; defaults to current user. Admin/owner may set another member. */
  userId?: string;
}) {
  try {
    const { supabase, user } = await requireAuthedClient();
    if (!input.spaceId || !input.templateId || !/^\d{4}-\d{2}-\d{2}$/.test(input.dayKey)) {
      throw new Error("Space, template, and day are required");
    }

    const assigneeId = await resolveShiftUserId(
      supabase,
      input.spaceId,
      user.id,
      input.userId
    );

    const { data: template, error: fetchError } = await supabase
      .from("shift_templates")
      .select(
        "id,space_id,name,default_start_minutes,default_end_minutes,color,text_color"
      )
      .eq("id", input.templateId)
      .eq("space_id", input.spaceId)
      .single();

    if (fetchError) throw fetchError;
    if (!template) throw new Error("Template not found");

    const { start, end } = appliedRangeOnDay(
      input.dayKey,
      template.default_start_minutes as number,
      template.default_end_minutes as number
    );

    const { data, error } = await supabase
      .from("shifts")
      .insert({
        space_id: input.spaceId,
        user_id: assigneeId,
        start_at: start.toISOString(),
        end_at: end.toISOString(),
        title: (template.name as string)?.trim() || null,
        note: null,
        color: (template.color as string) || "#3B82F6",
        text_color: (template.text_color as string) || "#FFFFFF",
        template_id: template.id as string,
        source: "manual",
        status: "scheduled",
      })
      .select("id")
      .single();

    if (error) throw error;
    if (!data?.id) throw new Error("Apply failed");
    revalidateSchedule();
    return { ok: true as const, id: data.id as string };
  } catch (err) {
    return { error: formatError(err) };
  }
}
