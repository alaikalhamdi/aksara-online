"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentMember } from "@/lib/petugas";
import {
  MAX_PHOTOS_PER_KIND,
  MIN_PHOTOS_PER_KIND,
  computeShiftDate,
  formatWibTime,
  isAllowedImageType,
  isShiftNumber,
  type AllowedImageType,
  type PhotoKind,
  type ShiftNumber,
} from "@/lib/shifts";

const SHIFT_PHOTOS_BUCKET = "shift-photos";
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const EXT_BY_MIME: Record<AllowedImageType, "jpg" | "png" | "webp"> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export type UploadPlanRequest = {
  shift: number;
  photos: { kind: PhotoKind; contentType: string }[];
};

export type UploadPlanResult =
  | { status: "error"; message: string }
  | {
      status: "already_checked_in";
      shift: ShiftNumber;
      shiftDate: string;
      submittedTime: string;
    }
  | {
      status: "ok";
      shift: ShiftNumber;
      shiftDate: string;
      uploads: {
        kind: PhotoKind;
        path: string;
        signedUrl: string;
        contentType: AllowedImageType;
      }[];
    };

export type SubmitCheckinRequest = {
  shift: number;
  shiftDate: string;
  photos: { kind: PhotoKind; path: string }[];
};

export type SubmitCheckinResult =
  | { status: "error"; message: string }
  | {
      status: "ok";
      shift: ShiftNumber;
      shiftDate: string;
      submittedTime: string;
      alreadyRecorded: boolean;
    };

function isPhotoKind(value: unknown): value is PhotoKind {
  return value === "kondisi" || value === "audit";
}

function validatePhotoCounts(
  photos: readonly { kind: unknown }[],
): string | null {
  if (!Array.isArray(photos) || photos.length === 0) {
    return "Unggah minimal 1 foto kondisi perpustakaan dan 1 foto bukti audit buku.";
  }

  let kondisi = 0;
  let audit = 0;
  for (const photo of photos) {
    if (!isPhotoKind(photo?.kind)) {
      return "Jenis foto tidak valid.";
    }
    if (photo.kind === "kondisi") kondisi += 1;
    else audit += 1;
  }

  if (kondisi < MIN_PHOTOS_PER_KIND || audit < MIN_PHOTOS_PER_KIND) {
    return "Minimal 1 foto kondisi perpustakaan dan 1 foto bukti audit buku wajib diunggah.";
  }
  if (kondisi > MAX_PHOTOS_PER_KIND || audit > MAX_PHOTOS_PER_KIND) {
    return `Maksimal ${MAX_PHOTOS_PER_KIND} foto per bagian.`;
  }

  return null;
}

function buildOwnedPathPattern(
  memberId: string,
  shiftDate: string | null,
  shift: ShiftNumber | null,
  kind: PhotoKind | null,
): RegExp {
  const datePart = shiftDate ?? "\\d{4}-\\d{2}-\\d{2}";
  const shiftPart = shift ? String(shift) : "[123]";
  const kindPart = kind ?? "(?:kondisi|audit)";
  return new RegExp(
    `^${datePart}/shift-${shiftPart}/${memberId}/${kindPart}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png|webp)$`,
  );
}

/**
 * Step 1 of shift check-in: authorize the member, verify they haven't already
 * checked in for this shift, and issue short-lived signed upload URLs.
 */
export async function requestShiftUploadUrls(
  input: UploadPlanRequest,
): Promise<UploadPlanResult> {
  const member = await getCurrentMember();
  if (!member) {
    return {
      status: "error",
      message: "Sesi petugas tidak ditemukan. Muat ulang halaman lalu masuk lagi.",
    };
  }

  if (!isShiftNumber(input?.shift)) {
    return { status: "error", message: "Pilih shift yang valid." };
  }

  const countError = validatePhotoCounts(input.photos ?? []);
  if (countError) {
    return { status: "error", message: countError };
  }

  const normalizedPhotos: { kind: PhotoKind; contentType: AllowedImageType }[] =
    [];
  for (const photo of input.photos) {
    if (!isAllowedImageType(photo.contentType)) {
      return {
        status: "error",
        message: "Format foto tidak didukung. Gunakan JPG, PNG, atau WebP.",
      };
    }
    normalizedPhotos.push({
      kind: photo.kind,
      contentType: photo.contentType,
    });
  }

  const shiftDate = computeShiftDate(input.shift);
  const supabase = createAdminClient();

  const { data: existing, error: existingError } = await supabase
    .from("shift_checkins")
    .select("submitted_at")
    .eq("member_id", member.id)
    .eq("shift_date", shiftDate)
    .eq("shift", input.shift)
    .maybeSingle();

  if (existingError) {
    throw new Error(`Shift check-in lookup failed: ${existingError.message}`);
  }
  if (existing) {
    return {
      status: "already_checked_in",
      shift: input.shift,
      shiftDate,
      submittedTime: formatWibTime(existing.submitted_at),
    };
  }

  const signedResults = await Promise.all(
    normalizedPhotos.map(async (photo) => {
      const ext = EXT_BY_MIME[photo.contentType];
      const path = `${shiftDate}/shift-${input.shift}/${member.id}/${photo.kind}-${randomUUID()}.${ext}`;
      const { data, error } = await supabase.storage
        .from(SHIFT_PHOTOS_BUCKET)
        .createSignedUploadUrl(path, { upsert: false });
      return { photo, data, error };
    }),
  );

  const uploads: {
    kind: PhotoKind;
    path: string;
    signedUrl: string;
    contentType: AllowedImageType;
  }[] = [];

  for (const item of signedResults) {
    if (item.error || !item.data) {
      console.error("createSignedUploadUrl failed", item.error);
      return {
        status: "error",
        message: "Gagal menyiapkan unggahan foto. Coba lagi.",
      };
    }
    uploads.push({
      kind: item.photo.kind,
      path: item.data.path,
      signedUrl: item.data.signedUrl,
      contentType: item.photo.contentType,
    });
  }

  return {
    status: "ok",
    shift: input.shift,
    shiftDate,
    uploads,
  };
}

/**
 * Step 2 of shift check-in: verify all photos exist in private storage, then
 * record the check-in and photo metadata.
 */
export async function submitShiftCheckin(
  input: SubmitCheckinRequest,
): Promise<SubmitCheckinResult> {
  const member = await getCurrentMember();
  if (!member) {
    return {
      status: "error",
      message: "Sesi petugas tidak ditemukan. Muat ulang halaman lalu masuk lagi.",
    };
  }

  if (!isShiftNumber(input?.shift)) {
    return { status: "error", message: "Shift tidak valid." };
  }

  if (typeof input.shiftDate !== "string" || !ISO_DATE_RE.test(input.shiftDate)) {
    return { status: "error", message: "Tanggal shift tidak valid." };
  }

  // Tolerate crossing midnight while uploads are in flight, without letting the
  // client arbitrarily backdate or forward-date a shift.
  const now = new Date();
  const validDates = new Set([
    computeShiftDate(input.shift, now),
    computeShiftDate(input.shift, new Date(now.getTime() - 10 * 60_000)),
  ]);
  if (!validDates.has(input.shiftDate)) {
    return {
      status: "error",
      message: "Tanggal shift sudah berganti. Muat ulang halaman lalu coba lagi.",
    };
  }

  const countError = validatePhotoCounts(input.photos ?? []);
  if (countError) {
    return { status: "error", message: countError };
  }

  const seenPaths = new Set<string>();
  for (const photo of input.photos) {
    if (typeof photo.path !== "string" || seenPaths.has(photo.path)) {
      return { status: "error", message: "Daftar foto tidak valid." };
    }
    const expectedPattern = buildOwnedPathPattern(
      member.id,
      input.shiftDate,
      input.shift,
      photo.kind,
    );
    if (!expectedPattern.test(photo.path)) {
      return { status: "error", message: "Path foto tidak valid." };
    }
    seenPaths.add(photo.path);
  }

  const supabase = createAdminClient();
  const paths = input.photos.map((p) => p.path);

  const existenceChecks = await Promise.all(
    paths.map((path) => supabase.storage.from(SHIFT_PHOTOS_BUCKET).exists(path)),
  );
  if (existenceChecks.some((res) => res.error || !res.data)) {
    return {
      status: "error",
      message: "Salah satu foto belum selesai terunggah. Coba kirim ulang.",
    };
  }

  const { data: checkin, error: checkinError } = await supabase
    .from("shift_checkins")
    .insert({
      member_id: member.id,
      shift_date: input.shiftDate,
      shift: input.shift,
    })
    .select("id, submitted_at")
    .single();

  if (checkinError) {
    if (checkinError.code === "23505") {
      try {
        await supabase.storage.from(SHIFT_PHOTOS_BUCKET).remove(paths);
      } catch {
        // Best-effort cleanup of duplicate-race uploads.
      }
      const { data: existing } = await supabase
        .from("shift_checkins")
        .select("submitted_at")
        .eq("member_id", member.id)
        .eq("shift_date", input.shiftDate)
        .eq("shift", input.shift)
        .maybeSingle();
      revalidatePath("/absen/petugas");
      return {
        status: "ok",
        shift: input.shift,
        shiftDate: input.shiftDate,
        submittedTime: existing
          ? formatWibTime(existing.submitted_at)
          : formatWibTime(new Date().toISOString()),
        alreadyRecorded: true,
      };
    }

    console.error("submitShiftCheckin insert failed", checkinError);
    return {
      status: "error",
      message: "Gagal menyimpan absen jaga. Coba lagi.",
    };
  }

  const { error: photosError } = await supabase.from("shift_photos").insert(
    input.photos.map((photo) => ({
      checkin_id: checkin.id,
      kind: photo.kind,
      storage_path: photo.path,
    })),
  );

  if (photosError) {
    console.error("shift_photos insert failed", photosError);
    await supabase.from("shift_checkins").delete().eq("id", checkin.id);
    return {
      status: "error",
      message: "Gagal menyimpan catatan foto absen jaga. Coba lagi.",
    };
  }

  revalidatePath("/absen/petugas");
  return {
    status: "ok",
    shift: input.shift,
    shiftDate: input.shiftDate,
    submittedTime: formatWibTime(checkin.submitted_at),
    alreadyRecorded: false,
  };
}

/** Best-effort cleanup when a multi-photo upload fails partway through. */
export async function cleanupShiftUploads(paths: string[]): Promise<void> {
  const member = await getCurrentMember();
  if (!member || !Array.isArray(paths) || paths.length === 0) return;

  const ownedPattern = buildOwnedPathPattern(member.id, null, null, null);
  const safePaths = paths.filter(
    (p): p is string => typeof p === "string" && ownedPattern.test(p),
  );
  if (safePaths.length === 0) return;

  try {
    await createAdminClient()
      .storage.from(SHIFT_PHOTOS_BUCKET)
      .remove(safePaths);
  } catch {
    // Best-effort cleanup only.
  }
}
