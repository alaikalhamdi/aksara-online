"use server";

import { revalidatePath } from "next/cache";
import { getCurrentPengurus, type PengurusUser } from "@/lib/admin-auth";
import { writeAdminLog } from "@/lib/admin-log";
import { normalizeWhatsapp } from "@/lib/roster";
import { createAdminClient } from "@/lib/supabase/admin";

export type StaffActionState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "ok"; message: string; createdAt?: number };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function collapseWhitespace(raw: FormDataEntryValue | null): string {
  return String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

function revalidateStaffRoutes() {
  revalidatePath("/admin/pegawai");
  revalidatePath("/admin");
  revalidatePath("/logbook");
}

async function safeRecordStaffLog(
  entry: Parameters<typeof writeAdminLog>[0],
): Promise<void> {
  try {
    await writeAdminLog(entry);
  } catch (logErr) {
    console.error(`${entry.action} audit log failed`, logErr);
  }
}

async function resolveActor(
  actionName: string,
): Promise<{ actor: PengurusUser } | { error: StaffActionState }> {
  try {
    const actor = await getCurrentPengurus();
    if (!actor) {
      return {
        error: { status: "error", message: "Sesi berakhir. Silakan masuk lagi." },
      };
    }
    return { actor };
  } catch (err) {
    console.error(`${actionName} auth lookup failed`, err);
    return {
      error: { status: "error", message: "Gagal memeriksa sesi admin." },
    };
  }
}

export async function addStaff(
  _prev: StaffActionState,
  formData: FormData,
): Promise<StaffActionState> {
  const resolved = await resolveActor("addStaff");
  if ("error" in resolved) return resolved.error;
  const { actor } = resolved;

  const fullName = collapseWhitespace(formData.get("full_name"));
  const jabatan = collapseWhitespace(formData.get("jabatan")) || null;
  const nickname = collapseWhitespace(formData.get("nickname")) || null;
  const rawWhatsapp = collapseWhitespace(formData.get("whatsapp"));
  const whatsapp = rawWhatsapp ? normalizeWhatsapp(rawWhatsapp) : null;

  if (!fullName || fullName.length > 120) {
    return {
      status: "error",
      message: "Nama lengkap wajib diisi (maks. 120 karakter).",
    };
  }
  if (jabatan && jabatan.length > 60) {
    return { status: "error", message: "Jabatan maksimal 60 karakter." };
  }
  if (nickname && nickname.length > 40) {
    return { status: "error", message: "Nama panggilan maksimal 40 karakter." };
  }
  if (rawWhatsapp && whatsapp === null) {
    return {
      status: "error",
      message:
        "Nomor WhatsApp tidak valid. Masukkan 8–15 digit angka (mis. 0812… atau 62812…).",
    };
  }

  let insertedId: string;
  try {
    const { data: inserted, error } = await createAdminClient()
      .from("people")
      .insert({
        kind: "pegawai",
        full_name: fullName,
        jabatan,
        nickname,
        whatsapp,
      })
      .select("id")
      .single();

    if (error || !inserted) {
      if (error?.code === "23505") {
        return {
          status: "error",
          message: "Pegawai atau mentor dengan nama tersebut sudah terdaftar.",
        };
      }
      return { status: "error", message: "Gagal menambahkan pegawai / mentor." };
    }
    insertedId = inserted.id;
  } catch (err) {
    console.error("addStaff failed", err);
    return { status: "error", message: "Gagal menambahkan pegawai / mentor." };
  }

  await safeRecordStaffLog({
    actorId: actor.memberId,
    action: "add_staff",
    targetTable: "people",
    targetId: insertedId,
    details: { full_name: fullName, jabatan, has_whatsapp: Boolean(whatsapp) },
  });

  revalidateStaffRoutes();
  return {
    status: "ok",
    message: `"${fullName}" ditambahkan.`,
    createdAt: Date.now(),
  };
}

export async function updateStaff(
  _prev: StaffActionState,
  formData: FormData,
): Promise<StaffActionState> {
  const resolved = await resolveActor("updateStaff");
  if ("error" in resolved) return resolved.error;
  const { actor } = resolved;

  const personId = String(formData.get("person_id") ?? "").trim();
  const fullName = collapseWhitespace(formData.get("full_name"));
  const jabatan = collapseWhitespace(formData.get("jabatan")) || null;
  const nickname = collapseWhitespace(formData.get("nickname")) || null;
  const rawWhatsapp = collapseWhitespace(formData.get("whatsapp"));
  const whatsapp = rawWhatsapp ? normalizeWhatsapp(rawWhatsapp) : null;

  if (!UUID_RE.test(personId)) {
    return { status: "error", message: "Data pegawai tidak valid." };
  }
  if (!fullName || fullName.length > 120) {
    return {
      status: "error",
      message: "Nama lengkap wajib diisi (maks. 120 karakter).",
    };
  }
  if (jabatan && jabatan.length > 60) {
    return { status: "error", message: "Jabatan maksimal 60 karakter." };
  }
  if (nickname && nickname.length > 40) {
    return { status: "error", message: "Nama panggilan maksimal 40 karakter." };
  }
  if (rawWhatsapp && whatsapp === null) {
    return {
      status: "error",
      message:
        "Nomor WhatsApp tidak valid. Masukkan 8–15 digit angka (mis. 0812… atau 62812…).",
    };
  }

  try {
    const admin = createAdminClient();
    const { data: existing, error: fetchError } = await admin
      .from("people")
      .select("id, kind")
      .eq("id", personId)
      .maybeSingle();

    if (fetchError) {
      console.error("updateStaff lookup failed", fetchError);
      return { status: "error", message: "Gagal memeriksa data pegawai." };
    }
    if (!existing || existing.kind !== "pegawai") {
      return { status: "error", message: "Pegawai tidak ditemukan." };
    }

    const { error: updateError } = await admin
      .from("people")
      .update({
        full_name: fullName,
        jabatan,
        nickname,
        whatsapp,
      })
      .eq("id", personId);

    if (updateError) {
      if (updateError.code === "23505") {
        return {
          status: "error",
          message: "Pegawai atau mentor dengan nama tersebut sudah ada.",
        };
      }
      return { status: "error", message: "Gagal memperbarui data pegawai." };
    }
  } catch (err) {
    console.error("updateStaff failed", err);
    return { status: "error", message: "Gagal memperbarui data pegawai." };
  }

  await safeRecordStaffLog({
    actorId: actor.memberId,
    action: "edit_staff",
    targetTable: "people",
    targetId: personId,
    details: { full_name: fullName, jabatan, nickname, has_whatsapp: Boolean(whatsapp) },
  });

  revalidateStaffRoutes();
  return { status: "ok", message: "Data pegawai diperbarui." };
}

export async function setStaffActive(
  _prev: StaffActionState,
  formData: FormData,
): Promise<StaffActionState> {
  const resolved = await resolveActor("setStaffActive");
  if ("error" in resolved) return resolved.error;
  const { actor } = resolved;

  const personId = String(formData.get("person_id") ?? "").trim();
  const active = String(formData.get("active") ?? "") === "true";

  if (!UUID_RE.test(personId)) {
    return { status: "error", message: "Data pegawai tidak valid." };
  }

  let targetFullName: string;
  try {
    const admin = createAdminClient();
    const { data: target, error: fetchError } = await admin
      .from("people")
      .select("id, kind, full_name")
      .eq("id", personId)
      .maybeSingle();

    if (fetchError) {
      console.error("setStaffActive lookup failed", fetchError);
      return { status: "error", message: "Gagal memeriksa data pegawai." };
    }
    if (!target || target.kind !== "pegawai") {
      return { status: "error", message: "Pegawai tidak ditemukan." };
    }

    const { error: updateError } = await admin
      .from("people")
      .update({ moved_out_at: active ? null : new Date().toISOString() })
      .eq("id", personId);

    if (updateError) {
      return { status: "error", message: "Gagal mengubah status aktif." };
    }
    targetFullName = target.full_name;
  } catch (err) {
    console.error("setStaffActive failed", err);
    return { status: "error", message: "Gagal mengubah status aktif." };
  }

  await safeRecordStaffLog({
    actorId: actor.memberId,
    action: active ? "reactivate_staff" : "deactivate_staff",
    targetTable: "people",
    targetId: personId,
    details: { full_name: targetFullName },
  });

  revalidateStaffRoutes();
  return {
    status: "ok",
    message: active
      ? "Pegawai / mentor diaktifkan kembali."
      : "Pegawai / mentor dinonaktifkan.",
  };
}
