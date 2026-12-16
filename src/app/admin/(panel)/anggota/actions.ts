"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  countActivePengurus,
  generateTemporaryPassword,
  getCurrentPengurus,
  type PengurusUser,
} from "@/lib/admin-auth";
import { writeAdminLog } from "@/lib/admin-log";
import { MIN_QUERY_LENGTH, searchPeople, toNameKey } from "@/lib/people";
import { getWibParts } from "@/lib/shifts";
import { createAdminClient } from "@/lib/supabase/admin";

export type MemberActionState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | {
      status: "ok";
      message: string;
      email?: string;
      tempPassword?: string;
    };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NICKNAME_MAX_LENGTH = 40;

function collapseWhitespace(raw: FormDataEntryValue | null): string {
  return String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

function unwrapPerson(
  people:
    | { id?: string; full_name: string }
    | { id?: string; full_name: string }[]
    | null,
) {
  return Array.isArray(people) ? (people[0] ?? null) : people;
}

function revalidateMemberRoutes() {
  revalidatePath("/admin/anggota");
  revalidatePath("/admin");
  revalidatePath("/absen/petugas");
  revalidatePath("/logbook");
}

async function safeRecordMemberLog(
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
): Promise<{ actor: PengurusUser } | { error: MemberActionState }> {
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

export async function addClubMember(
  _prev: MemberActionState,
  formData: FormData,
): Promise<MemberActionState> {
  const resolved = await resolveActor("addClubMember");
  if ("error" in resolved) return resolved.error;
  const { actor } = resolved;

  const personId = String(formData.get("person_id") ?? "").trim();
  const roleRaw = String(formData.get("role") ?? "anggota");
  const role = roleRaw === "pengurus" ? "pengurus" : "anggota";
  const nickname = collapseWhitespace(formData.get("nickname"));

  if (!UUID_RE.test(personId)) {
    return { status: "error", message: "Data penghuni tidak valid." };
  }
  if (nickname.length > NICKNAME_MAX_LENGTH) {
    return {
      status: "error",
      message: `Nama panggilan maksimal ${NICKNAME_MAX_LENGTH} karakter.`,
    };
  }

  let targetId: string;
  let actionName: string;
  let personFullName: string;

  try {
    const admin = createAdminClient();
    const { data: person, error: personError } = await admin
      .from("people")
      .select("id, kind, full_name")
      .eq("id", personId)
      .maybeSingle();

    if (personError) {
      console.error("addClubMember resident lookup failed", personError);
      return { status: "error", message: "Gagal memeriksa data penghuni." };
    }
    if (!person || person.kind !== "penghuni") {
      return {
        status: "error",
        message: "Hanya penghuni yang dapat ditambahkan sebagai anggota klub.",
      };
    }
    personFullName = person.full_name;

    const { data: existing, error: existingError } = await admin
      .from("club_members")
      .select("id, ended_on")
      .eq("person_id", personId)
      .maybeSingle();

    if (existingError) {
      console.error("addClubMember member lookup failed", existingError);
      return { status: "error", message: "Gagal memeriksa keanggotaan klub." };
    }

    if (existing) {
      if (existing.ended_on === null) {
        return {
          status: "error",
          message: "Orang ini sudah terdaftar sebagai anggota aktif.",
        };
      }

      const { error: reactivateError } = await admin
        .from("club_members")
        .update({ ended_on: null, role })
        .eq("id", existing.id);

      if (reactivateError) {
        return {
          status: "error",
          message: "Gagal mengaktifkan kembali anggota klub.",
        };
      }
      targetId = existing.id;
      actionName = "reactivate_club_member";
    } else {
      const { data: inserted, error: insertError } = await admin
        .from("club_members")
        .insert({ person_id: personId, role })
        .select("id")
        .single();

      if (insertError || !inserted) {
        return { status: "error", message: "Gagal menambahkan anggota klub." };
      }
      targetId = inserted.id;
      actionName = "add_club_member";
    }

    if (nickname) {
      const { error: nickError } = await admin
        .from("people")
        .update({ nickname })
        .eq("id", personId);

      if (nickError) {
        return {
          status: "error",
          message:
            "Anggota ditambahkan, tetapi nama panggilan gagal disimpan.",
        };
      }
    }
  } catch (err) {
    console.error("addClubMember failed", err);
    return { status: "error", message: "Gagal menambahkan anggota klub." };
  }

  await safeRecordMemberLog({
    actorId: actor.memberId,
    action: actionName,
    targetTable: "club_members",
    targetId,
    details: {
      full_name: personFullName,
      role,
      ...(nickname ? { nickname } : {}),
    },
  });

  revalidateMemberRoutes();
  redirect("/admin/anggota");
}

export async function updateMemberNickname(
  _prev: MemberActionState,
  formData: FormData,
): Promise<MemberActionState> {
  const resolved = await resolveActor("updateMemberNickname");
  if ("error" in resolved) return resolved.error;
  const { actor } = resolved;

  const memberId = String(formData.get("member_id") ?? "").trim();
  const nicknameRaw = collapseWhitespace(formData.get("nickname"));
  const nickname = nicknameRaw || null;

  if (!UUID_RE.test(memberId)) {
    return { status: "error", message: "Data anggota tidak valid." };
  }
  if (nickname && nickname.length > NICKNAME_MAX_LENGTH) {
    return {
      status: "error",
      message: `Nama panggilan maksimal ${NICKNAME_MAX_LENGTH} karakter.`,
    };
  }

  let personId: string;
  let personFullName: string;

  try {
    const admin = createAdminClient();
    const { data: target, error: lookupError } = await admin
      .from("club_members")
      .select("id, person_id, people!inner(full_name)")
      .eq("id", memberId)
      .maybeSingle();

    if (lookupError) {
      console.error("updateMemberNickname lookup failed", lookupError);
      return { status: "error", message: "Gagal memeriksa data anggota." };
    }
    const person = target ? unwrapPerson(target.people) : null;
    if (!target || !person) {
      return { status: "error", message: "Anggota tidak ditemukan." };
    }

    const { error: updateError } = await admin
      .from("people")
      .update({ nickname })
      .eq("id", target.person_id);

    if (updateError) {
      return { status: "error", message: "Gagal memperbarui nama panggilan." };
    }
    personId = target.person_id;
    personFullName = person.full_name;
  } catch (err) {
    console.error("updateMemberNickname failed", err);
    return { status: "error", message: "Gagal memperbarui nama panggilan." };
  }

  await safeRecordMemberLog({
    actorId: actor.memberId,
    action: "update_member_nickname",
    targetTable: "people",
    targetId: personId,
    details: { full_name: personFullName, nickname },
  });

  revalidateMemberRoutes();
  return {
    status: "ok",
    message: nickname
      ? "Nama panggilan disimpan."
      : "Nama panggilan dihapus.",
  };
}

export async function changeMemberRole(
  _prev: MemberActionState,
  formData: FormData,
): Promise<MemberActionState> {
  const resolved = await resolveActor("changeMemberRole");
  if ("error" in resolved) return resolved.error;
  const { actor } = resolved;

  const memberId = String(formData.get("member_id") ?? "").trim();
  const roleRaw = String(formData.get("role") ?? "");
  const nextRole =
    roleRaw === "pengurus"
      ? "pengurus"
      : roleRaw === "anggota"
        ? "anggota"
        : null;

  if (!UUID_RE.test(memberId) || !nextRole) {
    return {
      status: "error",
      message: "Permintaan perubahan peran tidak valid.",
    };
  }

  let targetId: string;
  let personFullName: string;

  try {
    const admin = createAdminClient();
    const { data: target, error: lookupError } = await admin
      .from("club_members")
      .select("id, role, ended_on, people!inner(full_name)")
      .eq("id", memberId)
      .maybeSingle();

    if (lookupError) {
      console.error("changeMemberRole lookup failed", lookupError);
      return { status: "error", message: "Gagal memeriksa data anggota." };
    }
    const person = target ? unwrapPerson(target.people) : null;
    if (!target || !person || target.ended_on !== null) {
      return { status: "error", message: "Anggota aktif tidak ditemukan." };
    }

    if (target.role === nextRole) {
      return { status: "ok", message: "Peran tidak berubah." };
    }

    if (target.role === "pengurus" && nextRole === "anggota") {
      if ((await countActivePengurus()) <= 1) {
        return {
          status: "error",
          message:
            "Tidak bisa menurunkan pengurus terakhir. Promosikan anggota lain menjadi pengurus terlebih dahulu.",
        };
      }
    }

    const { error: updateError } = await admin
      .from("club_members")
      .update({ role: nextRole })
      .eq("id", target.id);

    if (updateError) {
      return { status: "error", message: "Gagal mengubah peran anggota." };
    }
    targetId = target.id;
    personFullName = person.full_name;
  } catch (err) {
    console.error("changeMemberRole failed", err);
    return { status: "error", message: "Gagal mengubah peran anggota." };
  }

  await safeRecordMemberLog({
    actorId: actor.memberId,
    action: "change_member_role",
    targetTable: "club_members",
    targetId,
    details: { full_name: personFullName, role: nextRole },
  });

  revalidateMemberRoutes();
  return { status: "ok", message: `Peran diubah menjadi ${nextRole}.` };
}

export async function endClubMembership(
  _prev: MemberActionState,
  formData: FormData,
): Promise<MemberActionState> {
  const resolved = await resolveActor("endClubMembership");
  if ("error" in resolved) return resolved.error;
  const { actor } = resolved;

  const memberId = String(formData.get("member_id") ?? "").trim();
  if (!UUID_RE.test(memberId)) {
    return { status: "error", message: "Data anggota tidak valid." };
  }

  let targetId: string;
  let personFullName: string;
  let endedOn: string;

  try {
    const admin = createAdminClient();
    const { data: target, error: lookupError } = await admin
      .from("club_members")
      .select("id, role, joined_on, ended_on, people!inner(full_name)")
      .eq("id", memberId)
      .maybeSingle();

    if (lookupError) {
      console.error("endClubMembership lookup failed", lookupError);
      return { status: "error", message: "Gagal memeriksa data anggota." };
    }
    const person = target ? unwrapPerson(target.people) : null;
    if (!target || !person || target.ended_on !== null) {
      return {
        status: "error",
        message: "Anggota tidak ditemukan atau sudah tidak aktif.",
      };
    }

    if (target.role === "pengurus" && (await countActivePengurus()) <= 1) {
      return {
        status: "error",
        message: "Tidak bisa mengakhiri keanggotaan pengurus terakhir.",
      };
    }

    const todayWib = getWibParts().date;
    endedOn = todayWib < target.joined_on ? target.joined_on : todayWib;

    const { error: updateError } = await admin
      .from("club_members")
      .update({ ended_on: endedOn })
      .eq("id", target.id);

    if (updateError) {
      return { status: "error", message: "Gagal mengakhiri keanggotaan." };
    }
    targetId = target.id;
    personFullName = person.full_name;
  } catch (err) {
    console.error("endClubMembership failed", err);
    return { status: "error", message: "Gagal mengakhiri keanggotaan." };
  }

  await safeRecordMemberLog({
    actorId: actor.memberId,
    action: "end_club_membership",
    targetTable: "club_members",
    targetId,
    details: { full_name: personFullName, ended_on: endedOn },
  });

  revalidateMemberRoutes();
  return {
    status: "ok",
    message: "Keanggotaan diakhiri. Akses perpustakaan tetap aktif.",
  };
}

export async function reactivateClubMember(
  _prev: MemberActionState,
  formData: FormData,
): Promise<MemberActionState> {
  const resolved = await resolveActor("reactivateClubMember");
  if ("error" in resolved) return resolved.error;
  const { actor } = resolved;

  const memberId = String(formData.get("member_id") ?? "").trim();
  if (!UUID_RE.test(memberId)) {
    return { status: "error", message: "Data anggota tidak valid." };
  }

  let targetId: string;
  let personFullName: string;

  try {
    const admin = createAdminClient();
    const { data: target, error: lookupError } = await admin
      .from("club_members")
      .select("id, ended_on, people!inner(full_name)")
      .eq("id", memberId)
      .maybeSingle();

    if (lookupError) {
      console.error("reactivateClubMember lookup failed", lookupError);
      return { status: "error", message: "Gagal memeriksa data anggota." };
    }
    const person = target ? unwrapPerson(target.people) : null;
    if (!target || !person || target.ended_on === null) {
      return { status: "error", message: "Anggota sudah aktif." };
    }

    const { error: updateError } = await admin
      .from("club_members")
      .update({ ended_on: null })
      .eq("id", target.id);

    if (updateError) {
      return {
        status: "error",
        message: "Gagal mengaktifkan kembali anggota.",
      };
    }
    targetId = target.id;
    personFullName = person.full_name;
  } catch (err) {
    console.error("reactivateClubMember failed", err);
    return {
      status: "error",
      message: "Gagal mengaktifkan kembali anggota.",
    };
  }

  await safeRecordMemberLog({
    actorId: actor.memberId,
    action: "reactivate_club_member",
    targetTable: "club_members",
    targetId,
    details: { full_name: personFullName },
  });

  revalidateMemberRoutes();
  return { status: "ok", message: "Keanggotaan diaktifkan kembali." };
}

export async function activatePengurusAccount(
  _prev: MemberActionState,
  formData: FormData,
): Promise<MemberActionState> {
  const resolved = await resolveActor("activatePengurusAccount");
  if ("error" in resolved) return resolved.error;
  const { actor } = resolved;

  const memberId = String(formData.get("member_id") ?? "").trim();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  if (!UUID_RE.test(memberId)) {
    return { status: "error", message: "Data pengurus tidak valid." };
  }
  if (!EMAIL_RE.test(email)) {
    return { status: "error", message: "Masukkan alamat email yang valid." };
  }

  let targetId: string;
  let personFullName: string;
  const tempPassword = generateTemporaryPassword();

  try {
    const admin = createAdminClient();
    const { data: target, error: lookupError } = await admin
      .from("club_members")
      .select("id, role, user_id, ended_on, people!inner(full_name)")
      .eq("id", memberId)
      .maybeSingle();

    if (lookupError) {
      console.error("activatePengurusAccount lookup failed", lookupError);
      return { status: "error", message: "Gagal memeriksa data pengurus." };
    }
    const person = target ? unwrapPerson(target.people) : null;
    if (!target || !person || target.ended_on !== null) {
      return { status: "error", message: "Pengurus aktif tidak ditemukan." };
    }
    if (target.role !== "pengurus") {
      return {
        status: "error",
        message: "Hanya pengurus yang dapat mengaktifkan akun admin.",
      };
    }
    if (target.user_id !== null) {
      return {
        status: "error",
        message: "Pengurus ini sudah memiliki akun login.",
      };
    }

    const { data: created, error: createError } =
      await admin.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
      });

    if (createError || !created.user) {
      return {
        status: "error",
        message:
          "Email sudah terdaftar di sistem autentikasi atau tidak valid.",
      };
    }

    const { data: linked, error: linkError } = await admin
      .from("club_members")
      .update({ user_id: created.user.id })
      .eq("id", target.id)
      .is("user_id", null)
      .select("id")
      .maybeSingle();

    if (linkError || !linked) {
      try {
        await admin.auth.admin.deleteUser(created.user.id);
      } catch (cleanupErr) {
        console.error(
          "activatePengurusAccount orphan user cleanup failed",
          cleanupErr,
        );
      }
      return {
        status: "error",
        message: "Gagal menautkan akun admin ke data pengurus.",
      };
    }

    targetId = target.id;
    personFullName = person.full_name;
  } catch (err) {
    console.error("activatePengurusAccount failed", err);
    return {
      status: "error",
      message: "Gagal membuat akun admin pengurus.",
    };
  }

  await safeRecordMemberLog({
    actorId: actor.memberId,
    action: "activate_pengurus_account",
    targetTable: "club_members",
    targetId,
    details: { full_name: personFullName, email },
  });

  revalidatePath("/admin/anggota");
  revalidatePath("/admin");

  return {
    status: "ok",
    message: "Akun admin aktif.",
    email,
    tempPassword,
  };
}

export async function resetPengurusPassword(
  _prev: MemberActionState,
  formData: FormData,
): Promise<MemberActionState> {
  const resolved = await resolveActor("resetPengurusPassword");
  if ("error" in resolved) return resolved.error;
  const { actor } = resolved;

  const memberId = String(formData.get("member_id") ?? "").trim();
  if (!UUID_RE.test(memberId)) {
    return { status: "error", message: "Data pengurus tidak valid." };
  }

  let targetId: string;
  let personFullName: string;
  const tempPassword = generateTemporaryPassword();

  try {
    const admin = createAdminClient();
    const { data: target, error: lookupError } = await admin
      .from("club_members")
      .select("id, role, user_id, ended_on, people!inner(full_name)")
      .eq("id", memberId)
      .maybeSingle();

    if (lookupError) {
      console.error("resetPengurusPassword lookup failed", lookupError);
      return { status: "error", message: "Gagal memeriksa data pengurus." };
    }
    const person = target ? unwrapPerson(target.people) : null;
    if (
      !target ||
      !person ||
      target.ended_on !== null ||
      target.role !== "pengurus" ||
      !target.user_id
    ) {
      return {
        status: "error",
        message: "Pengurus aktif dengan akun login tidak ditemukan.",
      };
    }

    const { error: resetError } = await admin.auth.admin.updateUserById(
      target.user_id,
      { password: tempPassword },
    );

    if (resetError) {
      return {
        status: "error",
        message: "Gagal membuat kata sandi sementara.",
      };
    }

    targetId = target.id;
    personFullName = person.full_name;
  } catch (err) {
    console.error("resetPengurusPassword failed", err);
    return {
      status: "error",
      message: "Gagal membuat kata sandi sementara.",
    };
  }

  await safeRecordMemberLog({
    actorId: actor.memberId,
    action: "reset_pengurus_password",
    targetTable: "club_members",
    targetId,
    details: { full_name: personFullName },
  });

  revalidatePath("/admin/anggota");

  return {
    status: "ok",
    message: "Kata sandi sementara dibuat.",
    tempPassword,
  };
}

export type ResidentCandidate = {
  id: string;
  full_name: string;
  angkatan: number | null;
  kampus: string | null;
};

export async function searchResidentCandidates(
  rawQuery: string,
): Promise<
  | { status: "ok"; results: ResidentCandidate[] }
  | { status: "error"; message: string }
> {
  const resolved = await resolveActor("searchResidentCandidates");
  if ("error" in resolved) {
    const message =
      resolved.error.status === "error"
        ? resolved.error.message
        : "Sesi admin tidak valid.";
    return { status: "error", message };
  }

  const query = rawQuery.slice(0, 100);
  if (toNameKey(query).length < MIN_QUERY_LENGTH) {
    return { status: "ok", results: [] };
  }

  try {
    const admin = createAdminClient();
    const [people, activeMembersRes] = await Promise.all([
      searchPeople(query, ["penghuni"]),
      admin.from("club_members").select("person_id").is("ended_on", null),
    ]);
    if (activeMembersRes.error) {
      return { status: "error", message: "Gagal mencari data penghuni." };
    }
    const activeIds = new Set(
      (activeMembersRes.data ?? []).map((m) => m.person_id),
    );
    return {
      status: "ok",
      results: people
        .filter((p) => !activeIds.has(p.id))
        .map((p) => ({
          id: p.id,
          full_name: p.full_name,
          angkatan: p.angkatan,
          kampus: p.kampus,
        })),
    };
  } catch (err) {
    console.error("searchResidentCandidates failed", err);
    return { status: "error", message: "Gagal mencari data penghuni." };
  }
}
