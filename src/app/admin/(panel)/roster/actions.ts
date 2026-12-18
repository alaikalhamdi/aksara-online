"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { getCurrentPengurus, type PengurusUser } from "@/lib/admin-auth";
import { writeAdminLog } from "@/lib/admin-log";
import {
  countActiveInScope,
  isMassRemoval,
  parseAngkatanValue,
  parseRoster,
  planSync,
  resolveSyncPlan,
  type DetectedRosterColumns,
  type ExistingResident,
  type RenameDecision,
  type RosterMode,
  type SyncPlan,
} from "@/lib/roster";
import { createAdminClient } from "@/lib/supabase/admin";

const MAX_CSV_BYTES = 512 * 1024;
const CHUNK_SIZE = 200;

export type { RosterMode };

export type RosterPreviewData = {
  mode: RosterMode;
  fileName: string;
  fingerprint: string;
  sourceRows: number;
  parsedCount: number;
  existingTotal: number;
  currentActiveCount: number;
  activeInScopeCount: number;
  scopedAngkatans: number[];
  skippedInactive: number;
  usedDefaultAngkatan: boolean;
  defaultAngkatan: number | null;
  columns: DetectedRosterColumns;
  notes: string[];
  plan: SyncPlan;
};

export type PreviewResult =
  | { status: "error"; message: string }
  | { status: "ok"; preview: RosterPreviewData };

export type RosterApplySummary = {
  mode: RosterMode;
  fileName: string;
  scopedAngkatans: number[];
  added: number;
  renamed: number;
  returning: number;
  spellingUpdates: number;
  whatsappUpdates: number;
  leaving: number;
  leavingKeepsAccess: number;
  staying: number;
  forcedLargeRemoval: boolean;
};

export type ApplyResult =
  | { status: "error" | "stale"; message: string }
  | { status: "ok"; summary: RosterApplySummary };

function sanitizeFileName(raw: string): string {
  const cleaned = raw.replace(/[\r\n\t]+/g, " ").trim();
  return cleaned.slice(0, 120) || "roster.csv";
}

async function resolveActor(
  actionName: string,
): Promise<{ actor: PengurusUser } | { error: string }> {
  try {
    const actor = await getCurrentPengurus();
    if (!actor) {
      return { error: "Sesi berakhir. Silakan masuk lagi." };
    }
    return { actor };
  } catch (err) {
    console.error(`${actionName} auth lookup failed`, err);
    return { error: "Gagal memeriksa sesi admin." };
  }
}

async function fetchAllResidents(): Promise<ExistingResident[]> {
  const admin = createAdminClient();
  const rows: ExistingResident[] = [];
  const pageSize = 1000;

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await admin
      .from("people")
      .select("id, kind, full_name, angkatan, kampus, whatsapp, moved_out_at, keeps_access")
      .eq("kind", "penghuni")
      .order("id")
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(`Gagal membaca data penghuni: ${error.message}`);
    }

    const batch = (data ?? []) as ExistingResident[];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }

  return rows;
}

function computePlanFingerprint(
  existing: ExistingResident[],
  mode: RosterMode,
  csvText: string,
  defaultAngkatan: number | null,
): string {
  const hash = createHash("sha256");
  hash.update(mode);
  hash.update("\n");
  hash.update(defaultAngkatan === null ? "" : String(defaultAngkatan));
  hash.update("\n");
  hash.update(csvText);
  hash.update("\n");

  const sorted = [...existing].sort((a, b) => a.id.localeCompare(b.id));
  for (const r of sorted) {
    hash.update(
      `${r.id}|${r.full_name}|${r.angkatan}|${r.kampus}|${r.whatsapp ?? ""}|${r.moved_out_at ?? ""}|${r.keeps_access ? "1" : "0"}\n`,
    );
  }
  return hash.digest("hex");
}

function validateCsvInput(
  csvText: unknown,
  mode: unknown,
  rawDefaultAngkatan: unknown,
):
  | { ok: true; csvText: string; mode: RosterMode; defaultAngkatan: number | null }
  | { ok: false; message: string } {
  if (mode !== "sync" && mode !== "sync_angkatan" && mode !== "add") {
    return { ok: false, message: "Mode sinkronisasi tidak valid." };
  }
  if (typeof csvText !== "string" || !csvText.trim()) {
    return { ok: false, message: "Pilih file CSV terlebih dahulu." };
  }
  if (Buffer.byteLength(csvText, "utf8") > MAX_CSV_BYTES) {
    return {
      ok: false,
      message: "Ukuran file CSV terlalu besar (maksimal 512 KB).",
    };
  }

  let defaultAngkatan: number | null = null;
  if (rawDefaultAngkatan !== undefined && rawDefaultAngkatan !== null) {
    if (typeof rawDefaultAngkatan !== "string" && typeof rawDefaultAngkatan !== "number") {
      return {
        ok: false,
        message: "Angkatan bawaan harus berupa angka 2 digit (mis. 26) atau 4 digit (mis. 2026).",
      };
    }
    const rawStr = String(rawDefaultAngkatan).trim();
    if (rawStr !== "") {
      const parsed = parseAngkatanValue(rawStr);
      if (parsed === null) {
        return {
          ok: false,
          message: "Angkatan bawaan harus berupa angka 2 digit (mis. 26) atau 4 digit (mis. 2026).",
        };
      }
      defaultAngkatan = parsed;
    }
  }

  return { ok: true, csvText, mode, defaultAngkatan };
}

function revalidateRosterRoutes() {
  revalidatePath("/admin");
  revalidatePath("/admin/roster");
  revalidatePath("/admin/penghuni");
  revalidatePath("/admin/anggota");
  revalidatePath("/admin/aktivitas");
  revalidatePath("/absen");
  revalidatePath("/logbook");
}

export async function previewRosterSync(input: {
  csvText: string;
  fileName: string;
  mode: RosterMode;
  defaultAngkatan?: number | string | null;
}): Promise<PreviewResult> {
  const resolvedActor = await resolveActor("previewRosterSync");
  if ("error" in resolvedActor) {
    return { status: "error", message: resolvedActor.error };
  }

  const valid = validateCsvInput(input.csvText, input.mode, input.defaultAngkatan);
  if (!valid.ok) return { status: "error", message: valid.message };

  let roster: ReturnType<typeof parseRoster>;
  try {
    roster = parseRoster(valid.csvText, { defaultAngkatan: valid.defaultAngkatan });
  } catch (err) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : "Format CSV tidak dapat dibaca.",
    };
  }

  if (roster.entries.length === 0) {
    return {
      status: "error",
      message: "File CSV tidak berisi baris penghuni aktif yang valid.",
    };
  }

  let existing: ExistingResident[];
  try {
    existing = await fetchAllResidents();
  } catch (err) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : "Gagal membaca data penghuni.",
    };
  }

  const plan = planSync(roster.entries, existing, valid.mode);
  const currentActiveCount = existing.filter((r) => !r.moved_out_at).length;
  const activeInScopeCount = countActiveInScope(existing, roster.entries, valid.mode);
  const fingerprint = computePlanFingerprint(
    existing,
    valid.mode,
    valid.csvText,
    valid.defaultAngkatan,
  );

  return {
    status: "ok",
    preview: {
      mode: valid.mode,
      fileName: sanitizeFileName(input.fileName),
      fingerprint,
      sourceRows: roster.sourceRows,
      parsedCount: roster.entries.length,
      existingTotal: existing.length,
      currentActiveCount,
      activeInScopeCount,
      scopedAngkatans: roster.angkatans,
      skippedInactive: roster.skippedInactive,
      usedDefaultAngkatan: roster.usedDefaultAngkatan,
      defaultAngkatan: valid.defaultAngkatan,
      columns: roster.columns,
      notes: roster.notes,
      plan,
    },
  };
}

export async function applyRosterSync(input: {
  csvText: string;
  fileName: string;
  mode: RosterMode;
  defaultAngkatan?: number | string | null;
  fingerprint: string;
  decisions: Record<string, RenameDecision>;
  confirmLargeRemoval: boolean;
}): Promise<ApplyResult> {
  const resolvedActor = await resolveActor("applyRosterSync");
  if ("error" in resolvedActor) {
    return { status: "error", message: resolvedActor.error };
  }
  const { actor } = resolvedActor;

  const valid = validateCsvInput(input.csvText, input.mode, input.defaultAngkatan);
  if (!valid.ok) return { status: "error", message: valid.message };

  if (typeof input.fingerprint !== "string" || !input.fingerprint) {
    return {
      status: "stale",
      message: "Pratinjau tidak valid. Silakan periksa ulang CSV.",
    };
  }

  let roster: ReturnType<typeof parseRoster>;
  try {
    roster = parseRoster(valid.csvText, { defaultAngkatan: valid.defaultAngkatan });
  } catch (err) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : "Format CSV tidak dapat dibaca.",
    };
  }

  if (roster.entries.length === 0) {
    return {
      status: "error",
      message: "File CSV tidak berisi baris penghuni aktif yang valid.",
    };
  }

  let existing: ExistingResident[];
  try {
    existing = await fetchAllResidents();
  } catch (err) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : "Gagal membaca data penghuni.",
    };
  }

  const fingerprint = computePlanFingerprint(
    existing,
    valid.mode,
    valid.csvText,
    valid.defaultAngkatan,
  );
  if (fingerprint !== input.fingerprint) {
    return {
      status: "stale",
      message:
        'Data penghuni di database berubah sejak pratinjau dibuat. Silakan klik "Periksa ulang CSV" terlebih dahulu.',
    };
  }

  const plan = planSync(roster.entries, existing, valid.mode);
  const resolvedResult = resolveSyncPlan(plan, input.decisions ?? {});
  if (!resolvedResult.ok) {
    return { status: "error", message: resolvedResult.error };
  }
  const { resolved } = resolvedResult;

  const activeInScopeCount = countActiveInScope(existing, roster.entries, valid.mode);
  const largeRemoval = isMassRemoval(activeInScopeCount, resolved.leaving.length);
  if (largeRemoval && !input.confirmLargeRemoval) {
    return {
      status: "error",
      message:
        "Centang konfirmasi peringatan penghuni pascahuni massal terlebih dahulu.",
    };
  }

  const stayingPatches = new Map<string, { full_name?: string; whatsapp?: string }>();
  for (const { entry, resident } of resolved.spellingUpdates) {
    stayingPatches.set(resident.id, { full_name: entry.full_name });
  }
  for (const { entry, resident } of resolved.whatsappUpdates) {
    if (entry.whatsapp === null) continue;
    const prev = stayingPatches.get(resident.id) ?? {};
    stayingPatches.set(resident.id, { ...prev, whatsapp: entry.whatsapp });
  }

  const totalChanges =
    resolved.added.length +
    resolved.renamed.length +
    resolved.returning.length +
    stayingPatches.size +
    resolved.leaving.length;

  const fileName = sanitizeFileName(input.fileName);
  const leavingKeepsAccess = resolved.leaving.filter((r) => r.keeps_access).length;

  if (totalChanges === 0) {
    return {
      status: "ok",
      summary: {
        mode: valid.mode,
        fileName,
        scopedAngkatans: roster.angkatans,
        added: 0,
        renamed: 0,
        returning: 0,
        spellingUpdates: 0,
        whatsappUpdates: 0,
        leaving: 0,
        leavingKeepsAccess: 0,
        staying: resolved.staying.length,
        forcedLargeRemoval: false,
      },
    };
  }

  const admin = createAdminClient();
  const partialFailure = (step: string, errMessage: string): ApplyResult => ({
    status: "error",
    message: `Sebagian perubahan gagal disimpan pada tahap ${step} (${errMessage}). Klik "Periksa ulang CSV" untuk melihat sisa perubahan dan lanjutkan.`,
  });

  // Apply updates before inserts so resolved renames free or update existing rows cleanly.
  for (const { entry, resident } of resolved.renamed) {
    const { error } = await admin
      .from("people")
      .update({
        full_name: entry.full_name,
        ...(entry.whatsapp !== null ? { whatsapp: entry.whatsapp } : {}),
      })
      .eq("id", resident.id);
    if (error) return partialFailure("perubahan nama", error.message);
  }

  for (const { entry, resident } of resolved.returning) {
    const { error } = await admin
      .from("people")
      .update({
        moved_out_at: null,
        full_name: entry.full_name,
        ...(entry.whatsapp !== null ? { whatsapp: entry.whatsapp } : {}),
      })
      .eq("id", resident.id);
    if (error) return partialFailure("aktivasi kembali penghuni", error.message);
  }

  for (const [residentId, patch] of stayingPatches) {
    const { error } = await admin
      .from("people")
      .update(patch)
      .eq("id", residentId);
    if (error) return partialFailure("pembaruan data penghuni", error.message);
  }

  for (let i = 0; i < resolved.added.length; i += CHUNK_SIZE) {
    const chunk = resolved.added.slice(i, i + CHUNK_SIZE);
    const { error } = await admin.from("people").insert(
      chunk.map(({ full_name, angkatan, kampus, whatsapp }) => ({
        kind: "penghuni" as const,
        full_name,
        angkatan,
        kampus,
        whatsapp,
      })),
    );
    if (error) return partialFailure("penambahan penghuni baru", error.message);
  }

  if (resolved.leaving.length > 0) {
    const movedOutAt = new Date().toISOString();
    for (let i = 0; i < resolved.leaving.length; i += CHUNK_SIZE) {
      const chunkIds = resolved.leaving.slice(i, i + CHUNK_SIZE).map((r) => r.id);
      const { error } = await admin
        .from("people")
        .update({ moved_out_at: movedOutAt })
        .in("id", chunkIds);
      if (error) return partialFailure("penandaan pascahuni", error.message);
    }
  }

  try {
    await writeAdminLog({
      actorId: actor.memberId,
      action: "sync_roster",
      targetTable: "people",
      details: {
        mode: valid.mode,
        file_name: fileName,
        source_rows: roster.sourceRows,
        parsed_count: roster.entries.length,
        scoped_angkatans: roster.angkatans,
        skipped_inactive: roster.skippedInactive,
        default_angkatan: valid.defaultAngkatan,
        added: resolved.added.length,
        renamed: resolved.renamed.length,
        returning: resolved.returning.length,
        spelling_updates: resolved.spellingUpdates.length,
        whatsapp_updates: resolved.whatsappUpdates.length,
        leaving: resolved.leaving.length,
        leaving_keeps_access: leavingKeepsAccess,
        staying: resolved.staying.length,
        forced_large_removal: largeRemoval,
      },
    });
  } catch (logErr) {
    console.error("sync_roster audit log failed", logErr);
  }

  revalidateRosterRoutes();

  return {
    status: "ok",
    summary: {
      mode: valid.mode,
      fileName,
      scopedAngkatans: roster.angkatans,
      added: resolved.added.length,
      renamed: resolved.renamed.length,
      returning: resolved.returning.length,
      spellingUpdates: resolved.spellingUpdates.length,
      whatsappUpdates: resolved.whatsappUpdates.length,
      leaving: resolved.leaving.length,
      leavingKeepsAccess,
      staying: resolved.staying.length,
      forcedLargeRemoval: largeRemoval,
    },
  };
}
