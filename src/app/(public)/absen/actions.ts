"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { PERSON_COOKIE, PERSON_COOKIE_MAX_AGE, getPerson, getRememberedPerson } from "@/lib/people";
import { OTHER_MAX_LENGTH, PURPOSE_CODES, VISITOR_KINDS } from "./purposes";

/** Re-scanning within this window doesn't create a second visit. */
const DUPLICATE_WINDOW_MINUTES = 10;

export type VisitState =
  | { status: "idle" }
  // purposes / other echo what was submitted, so the form keeps them after an error.
  | { status: "error"; message: string; purposes?: string[]; other?: string }
  | { status: "ok"; time: string; alreadyRecorded: boolean };

/** Step 1 (first visit only): the visitor picks their name from the search results. */
export async function selectPerson(formData: FormData) {
  const id = String(formData.get("person_id") ?? "");
  const person = await getPerson(id, VISITOR_KINDS);
  if (!person) redirect("/absen?galat=nama");

  (await cookies()).set(PERSON_COOKIE, person.id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: PERSON_COOKIE_MAX_AGE,
  });
  redirect("/absen");
}

/** "Bukan kamu? Ganti": forget the person remembered on this phone. */
export async function forgetPerson() {
  (await cookies()).delete(PERSON_COOKIE);
  redirect("/absen");
}

const timeFormat = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
});

/** Step 2: record the visit. Arrival time is set by the database, not the form. */
export async function recordVisit(_prev: VisitState, formData: FormData): Promise<VisitState> {
  const person = await getRememberedPerson(VISITOR_KINDS);
  if (!person) {
    return { status: "error", message: "Sesi tidak ditemukan. Muat ulang halaman lalu pilih nama kamu lagi." };
  }

  const purposes = [...new Set(formData.getAll("purposes").map(String))].filter((p) =>
    PURPOSE_CODES.includes(p),
  );
  if (purposes.length === 0) {
    return { status: "error", message: "Pilih minimal satu tujuan kunjungan." };
  }

  const otherText = String(formData.get("purpose_other") ?? "").replace(/\s+/g, " ").trim();
  const hasOther = purposes.includes("lainnya");
  if (hasOther && !otherText) {
    return { status: "error", message: "Tuliskan tujuan lainnya, atau hapus centang “Lainnya”.", purposes, other: otherText };
  }
  if (otherText.length > OTHER_MAX_LENGTH) {
    return { status: "error", message: `Tujuan lainnya maksimal ${OTHER_MAX_LENGTH} karakter.`, purposes, other: otherText };
  }

  const supabase = createAdminClient();

  const since = new Date(Date.now() - DUPLICATE_WINDOW_MINUTES * 60_000).toISOString();
  const { data: recent, error: recentError } = await supabase
    .from("visits")
    .select("arrived_at")
    .eq("person_id", person.id)
    .gte("arrived_at", since)
    .order("arrived_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (recentError) throw new Error(`Visit lookup failed: ${recentError.message}`);
  if (recent) {
    return { status: "ok", time: timeFormat.format(new Date(recent.arrived_at)), alreadyRecorded: true };
  }

  const { data, error } = await supabase
    .from("visits")
    .insert({
      person_id: person.id,
      purposes,
      purpose_other: hasOther ? otherText : null,
    })
    .select("arrived_at")
    .single();
  if (error) {
    console.error("recordVisit insert failed", error);
    return { status: "error", message: "Gagal menyimpan absensi. Coba lagi, atau lapor ke petugas.", purposes, other: otherText };
  }

  return { status: "ok", time: timeFormat.format(new Date(data.arrived_at)), alreadyRecorded: false };
}
