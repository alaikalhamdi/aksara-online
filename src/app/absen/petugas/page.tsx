import type { Metadata } from "next";
import { Suspense } from "react";
import { PetugasBanner, PetugasGatePrompt } from "@/components/petugas-gate";
import { getPetugasSession } from "@/lib/petugas";
import { memberGreetingName } from "@/lib/petugas-types";
import {
  computeShiftDate,
  defaultShiftForNow,
  formatWibDateLabel,
  formatWibTime,
  getWibParts,
  isShiftNumber,
  type ShiftNumber,
} from "@/lib/shifts";
import { createAdminClient } from "@/lib/supabase/admin";
import { ShiftForm, type RecentCheckin } from "./shift-form";

export const metadata: Metadata = { title: "Absensi Petugas" };

export default function Page() {
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Absensi Petugas</h1>
      <Suspense fallback={<p>Memuat…</p>}>
        <PetugasCheckIn />
      </Suspense>
    </>
  );
}

async function PetugasCheckIn() {
  const session = await getPetugasSession();
  if (session.status !== "ready") {
    return (
      <PetugasGatePrompt session={session} returnTo="/absen/petugas" />
    );
  }

  const now = new Date();
  const wib = getWibParts(now);
  const defaultShift = defaultShiftForNow(now);
  const shiftDates: Record<ShiftNumber, string> = {
    1: computeShiftDate(1, now),
    2: computeShiftDate(2, now),
    3: computeShiftDate(3, now),
  };
  const uniqueDates = [...new Set(Object.values(shiftDates))];

  const { data, error } = await createAdminClient()
    .from("shift_checkins")
    .select("shift, shift_date, submitted_at")
    .eq("member_id", session.member.id)
    .in("shift_date", uniqueDates)
    .order("shift", { ascending: true });

  if (error) {
    throw new Error(`Shift check-in lookup failed: ${error.message}`);
  }

  const recentCheckins: RecentCheckin[] = [];
  for (const row of data ?? []) {
    if (!isShiftNumber(row.shift)) continue;
    recentCheckins.push({
      shift: row.shift,
      shiftDate: row.shift_date,
      submittedTime: formatWibTime(row.submitted_at),
    });
  }

  return (
    <>
      <PetugasBanner member={session.member} returnTo="/absen/petugas" />
      <ShiftForm
        memberGreeting={memberGreetingName(session.member)}
        defaultShift={defaultShift}
        shiftDates={shiftDates}
        todayLabel={formatWibDateLabel(wib.date)}
        shift3YesterdayNote={shiftDates[3] !== wib.date}
        recentCheckins={recentCheckins}
      />
    </>
  );
}
