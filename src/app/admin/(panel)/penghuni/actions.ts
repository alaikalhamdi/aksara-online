"use server";

import { revalidatePath } from "next/cache";
import { getCurrentPengurus, type PengurusUser } from "@/lib/admin-auth";
import { writeAdminLog } from "@/lib/admin-log";
import { normalizeWhatsapp } from "@/lib/roster";
import { createAdminClient } from "@/lib/supabase/admin";

export type ResidentActionState =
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

function parseAngkatan(raw: FormDataEntryValue | null): number | null {
  const s = String(raw ?? "").trim();
  if (!/^[0-9]{1,2}$/.test(s)) return null;
  const n = Number(s);
  return n >= 0 && n <= 99 ? n : null;
}

function revalidateResidentRoutes() {
  revalidatePath("/admin/penghuni");
  revalidatePath("/admin");
  revalidatePath("/admin/anggota");
  revalidatePath("/absen");
  revalidatePath("/logbook");
}

async function safeRecordResidentLog(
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
): Promise<{ actor: PengurusUser } | { error: ResidentActionState }> {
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

export async function addResident(
  _prev: ResidentActionState,
  formData: FormData,
): Promise<ResidentActionState> {
  const resolved = await resolveActor("addResident");
  if ("error" in resolved) return resolved.error;
  const { actor } = resolved;

  const fullName = collapseWhitespace(formData.get("full_name"));
  const kampus = collapseWhitespace(formData.get("kampus"));
  const angkatan = parseAngkatan(formData.get("angkatan"));
  const nickname = collapseWhitespace(formData.get("nickname")) || null;
  const rawWhatsapp = collapseWhitespace(formData.get("whatsapp"));
  const whatsapp = rawWhatsapp ? normalizeWhatsapp(rawWhatsapp) : null;

  if (!fullName || fullName.length > 120) {
    return {
      status: "error",
      message: "Nama lengkap wajib diisi (maks. 120 karakter).",
    };
  }
  if (!kampus || kampus.length > 40) {
    return {
      status: "error",
      message: "Kampus wajib diisi (maks. 40 karakter).",
    };
  }
  if (angkatan === null) {
    return {
      status: "error",
      message: "Angkatan harus berupa 1 atau 2 digit angka (mis. 25).",
    };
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
        kind: "penghuni",
        full_name: fullName,
        kampus,
        angkatan,
        nickname,
        whatsapp,
      })
      .select("id")
      .single();

    if (error || !inserted) {
      if (error?.code === "23505") {
        return {
          status: "error",
          message:
            "Penghuni dengan nama, kampus, dan angkatan tersebut sudah terdaftar.",
        };
      }
      return { status: "error", message: "Gagal menambahkan penghuni baru." };
    }
    insertedId = inserted.id;
  } catch (err) {
    console.error("addResident failed", err);
    return { status: "error", message: "Gagal menambahkan penghuni baru." };
  }

  await safeRecordResidentLog({
    actorId: actor.memberId,
    action: "add_resident",
    targetTable: "people",
    targetId: insertedId,
    details: { full_name: fullName, kampus, angkatan, has_whatsapp: Boolean(whatsapp) },
  });

  revalidateResidentRoutes();
  return {
    status: "ok",
    message: `Penghuni "${fullName}" ditambahkan.`,
    createdAt: Date.now(),
  };
}

export async function updateResident(
  _prev: ResidentActionState,
  formData: FormData,
): Promise<ResidentActionState> {
  const resolved = await resolveActor("updateResident");
  if ("error" in resolved) return resolved.error;
  const { actor } = resolved;

  const personId = String(formData.get("person_id") ?? "").trim();
  const fullName = collapseWhitespace(formData.get("full_name"));
  const kampus = collapseWhitespace(formData.get("kampus"));
  const angkatan = parseAngkatan(formData.get("angkatan"));
  const nickname = collapseWhitespace(formData.get("nickname")) || null;
  const rawWhatsapp = collapseWhitespace(formData.get("whatsapp"));
  const whatsapp = rawWhatsapp ? normalizeWhatsapp(rawWhatsapp) : null;

  if (!UUID_RE.test(personId)) {
    return { status: "error", message: "Data penghuni tidak valid." };
  }
  if (!fullName || fullName.length > 120) {
    return {
      status: "error",
      message: "Nama lengkap wajib diisi (maks. 120 karakter).",
    };
  }
  if (!kampus || kampus.length > 40) {
    return {
      status: "error",
      message: "Kampus wajib diisi (maks. 40 karakter).",
    };
  }
  if (angkatan === null) {
    return { status: "error", message: "Angkatan harus berupa 1 atau 2 digit angka." };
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
      console.error("updateResident lookup failed", fetchError);
      return { status: "error", message: "Gagal memeriksa data penghuni." };
    }
    if (!existing || existing.kind !== "penghuni") {
      return { status: "error", message: "Penghuni tidak ditemukan." };
    }

    const { error: updateError } = await admin
      .from("people")
      .update({
        full_name: fullName,
        kampus,
        angkatan,
        nickname,
        whatsapp,
      })
      .eq("id", personId);

    if (updateError) {
      if (updateError.code === "23505") {
        return {
          status: "error",
          message:
            "Penghuni dengan nama, kampus, dan angkatan tersebut sudah ada.",
        };
      }
      return { status: "error", message: "Gagal memperbarui data penghuni." };
    }
  } catch (err) {
    console.error("updateResident failed", err);
    return { status: "error", message: "Gagal memperbarui data penghuni." };
  }

  await safeRecordResidentLog({
    actorId: actor.memberId,
    action: "edit_resident",
    targetTable: "people",
    targetId: personId,
    details: { full_name: fullName, kampus, angkatan, nickname, has_whatsapp: Boolean(whatsapp) },
  });

  revalidateResidentRoutes();
  return { status: "ok", message: "Data penghuni diperbarui." };
}

export async function setResidentMovedOut(
  _prev: ResidentActionState,
  formData: FormData,
): Promise<ResidentActionState> {
  const resolved = await resolveActor("setResidentMovedOut");
  if ("error" in resolved) return resolved.error;
  const { actor } = resolved;

  const personId = String(formData.get("person_id") ?? "").trim();
  const movedOut = String(formData.get("moved_out") ?? "") === "true";

  if (!UUID_RE.test(personId)) {
    return { status: "error", message: "Data penghuni tidak valid." };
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
      console.error("setResidentMovedOut lookup failed", fetchError);
      return { status: "error", message: "Gagal memeriksa data penghuni." };
    }
    if (!target || target.kind !== "penghuni") {
      return { status: "error", message: "Penghuni tidak ditemukan." };
    }

    const { error: updateError } = await admin
      .from("people")
      .update({ moved_out_at: movedOut ? new Date().toISOString() : null })
      .eq("id", personId);

    if (updateError) {
      return { status: "error", message: "Gagal mengubah status tinggal." };
    }
    targetFullName = target.full_name;
  } catch (err) {
    console.error("setResidentMovedOut failed", err);
    return { status: "error", message: "Gagal mengubah status tinggal." };
  }

  await safeRecordResidentLog({
    actorId: actor.memberId,
    action: movedOut ? "mark_resident_moved_out" : "readmit_resident",
    targetTable: "people",
    targetId: personId,
    details: { full_name: targetFullName },
  });

  revalidateResidentRoutes();
  return {
    status: "ok",
    message: movedOut
      ? "Ditandai sebagai pascahuni."
      : "Diaktifkan kembali sebagai penghuni.",
  };
}

export async function setResidentKeepsAccess(
  _prev: ResidentActionState,
  formData: FormData,
): Promise<ResidentActionState> {
  const resolved = await resolveActor("setResidentKeepsAccess");
  if ("error" in resolved) return resolved.error;
  const { actor } = resolved;

  const personId = String(formData.get("person_id") ?? "").trim();
  const keepsAccess = String(formData.get("keeps_access") ?? "") === "true";

  if (!UUID_RE.test(personId)) {
    return { status: "error", message: "Data penghuni tidak valid." };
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
      console.error("setResidentKeepsAccess lookup failed", fetchError);
      return { status: "error", message: "Gagal memeriksa data penghuni." };
    }
    if (!target || target.kind !== "penghuni") {
      return { status: "error", message: "Penghuni tidak ditemukan." };
    }

    const { error: updateError } = await admin
      .from("people")
      .update({ keeps_access: keepsAccess })
      .eq("id", personId);

    if (updateError) {
      return { status: "error", message: "Gagal mengubah izin akses." };
    }
    targetFullName = target.full_name;
  } catch (err) {
    console.error("setResidentKeepsAccess failed", err);
    return { status: "error", message: "Gagal mengubah izin akses." };
  }

  await safeRecordResidentLog({
    actorId: actor.memberId,
    action: "toggle_resident_access",
    targetTable: "people",
    targetId: personId,
    details: { full_name: targetFullName, keeps_access: keepsAccess },
  });

  revalidateResidentRoutes();
  return {
    status: "ok",
    message: keepsAccess
      ? "Akses tetap perpustakaan diaktifkan."
      : "Akses tetap perpustakaan dicabut.",
  };
}
