import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin-nav";
import { requirePengurus } from "@/lib/admin-auth";
import { listRecentAdminLogs, type AdminLogItem } from "@/lib/admin-log";
import { calendarDaysBetween, formatShortWibDate } from "@/lib/loans-types";
import { formatWibDateLabel, formatWibTime, getWibParts } from "@/lib/shifts";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Admin Pengurus" };

const ACTION_LABELS: Readonly<Record<string, string>> = {
  bootstrap_pengurus: "Aktifkan pengurus pertama (CLI)",
  add_club_member: "Tambah anggota klub",
  reactivate_club_member: "Aktifkan kembali anggota klub",
  update_member_nickname: "Ubah nama panggilan",
  change_member_role: "Ubah peran anggota",
  end_club_membership: "Akhiri keanggotaan klub",
  activate_pengurus_account: "Aktifkan akun admin pengurus",
  reset_pengurus_password: "Buat kata sandi sementara pengurus",
  change_password: "Ganti kata sandi sendiri",
  add_resident: "Tambah penghuni",
  edit_resident: "Ubah data penghuni",
  mark_resident_moved_out: "Tandai pascahuni",
  readmit_resident: "Aktifkan kembali penghuni",
  toggle_resident_access: "Ubah izin akses perpustakaan",
  add_staff: "Tambah pegawai / mentor",
  edit_staff: "Ubah data pegawai / mentor",
  deactivate_staff: "Nonaktifkan pegawai / mentor",
  reactivate_staff: "Aktifkan kembali pegawai / mentor",
};

function formatLogSummary(item: AdminLogItem): string {
  const label = ACTION_LABELS[item.action] ?? item.action;
  const details = item.details;
  const name =
    typeof details.full_name === "string"
      ? details.full_name
      : typeof details.name === "string"
        ? details.name
        : null;
  const role = typeof details.role === "string" ? details.role : null;
  const parts = [label];
  if (name) parts.push(name);
  if (role) parts.push(`(${role})`);
  return parts.join(" · ");
}

export default function Page() {
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Admin Pengurus</h1>
      <Suspense fallback={<p>Memuat…</p>}>
        <DashboardContent />
      </Suspense>
    </>
  );
}

async function DashboardContent() {
  const pengurus = await requirePengurus();

  const now = new Date();
  const todayWib = getWibParts(now).date;
  const todayStartIso = `${todayWib}T00:00:00+07:00`;
  const admin = createAdminClient();

  const [
    membersRes,
    activeResidentsRes,
    movedOutRes,
    activeStaffRes,
    openLoansRes,
    todayVisitsRes,
    todayShiftsRes,
    recentLogs,
  ] = await Promise.all([
    admin.from("club_members").select("id, role, user_id").is("ended_on", null),
    admin
      .from("people")
      .select("*", { count: "exact", head: true })
      .eq("kind", "penghuni")
      .is("moved_out_at", null),
    admin
      .from("people")
      .select("*", { count: "exact", head: true })
      .eq("kind", "penghuni")
      .not("moved_out_at", "is", null),
    admin
      .from("people")
      .select("*", { count: "exact", head: true })
      .eq("kind", "pegawai")
      .is("moved_out_at", null),
    admin.from("loans").select("due_on").is("returned_on", null),
    admin
      .from("visits")
      .select("*", { count: "exact", head: true })
      .gte("arrived_at", todayStartIso),
    admin
      .from("shift_checkins")
      .select("*", { count: "exact", head: true })
      .eq("shift_date", todayWib),
    listRecentAdminLogs(10),
  ]);

  if (membersRes.error) throw new Error(membersRes.error.message);
  if (activeResidentsRes.error) throw new Error(activeResidentsRes.error.message);
  if (movedOutRes.error) throw new Error(movedOutRes.error.message);
  if (activeStaffRes.error) throw new Error(activeStaffRes.error.message);
  if (openLoansRes.error) throw new Error(openLoansRes.error.message);
  if (todayVisitsRes.error) throw new Error(todayVisitsRes.error.message);
  if (todayShiftsRes.error) throw new Error(todayShiftsRes.error.message);

  const activeMembers = membersRes.data ?? [];
  const activeMembersCount = activeMembers.length;
  const activePengurus = activeMembers.filter((m) => m.role === "pengurus");
  const activePengurusCount = activePengurus.length;
  const unlinkedPengurusCount = activePengurus.filter(
    (m) => m.user_id === null,
  ).length;

  const activeResidentsCount = activeResidentsRes.count ?? 0;
  const movedOutCount = movedOutRes.count ?? 0;
  const activeStaffCount = activeStaffRes.count ?? 0;
  const todayVisitsCount = todayVisitsRes.count ?? 0;
  const todayShiftsCount = todayShiftsRes.count ?? 0;

  const openLoans = openLoansRes.data ?? [];
  const openLoansCount = openLoans.length;
  const overdueLoansCount = openLoans.filter(
    (l) => calendarDaysBetween(l.due_on, todayWib) > 0,
  ).length;

  const hasAlerts =
    activePengurusCount < 2 ||
    unlinkedPengurusCount > 0 ||
    overdueLoansCount > 0;

  return (
    <>
      <AdminNav pengurus={pengurus} active="ringkasan" />

      <div className="space-y-6">
        <section aria-labelledby="heading-perhatian" className="space-y-2">
          <h2 id="heading-perhatian" className="text-lg font-semibold">
            Perlu perhatian
          </h2>
          {!hasAlerts ? (
            <p className="rounded border border-green-700 bg-green-50 p-3 text-green-900">
              Semua kondisi dasar aman.
            </p>
          ) : (
            <ul className="space-y-2">
              {activePengurusCount < 2 && (
                <li className="rounded border-2 border-amber-700 bg-amber-50 p-3 text-amber-950">
                  Baru ada {activePengurusCount} pengurus aktif. Tambahkan
                  minimal 1 pengurus lagi agar klub tidak terkunci.{" "}
                  <Link href="/admin/anggota" className="font-semibold">
                    Kelola anggota
                  </Link>
                </li>
              )}
              {unlinkedPengurusCount > 0 && (
                <li className="rounded border-2 border-amber-700 bg-amber-50 p-3 text-amber-950">
                  Ada {unlinkedPengurusCount} pengurus yang belum memiliki akun
                  login admin.{" "}
                  <Link href="/admin/anggota" className="font-semibold">
                    Aktifkan akun
                  </Link>
                </li>
              )}
              {overdueLoansCount > 0 && (
                <li className="rounded border-2 border-red-700 bg-red-50 p-3 text-red-900">
                  Ada {overdueLoansCount} buku terlambat dikembalikan.{" "}
                  <Link href="/logbook" className="font-semibold">
                    Buka logbook
                  </Link>
                </li>
              )}
            </ul>
          )}
        </section>

        <section aria-labelledby="heading-ringkasan" className="space-y-3">
          <div>
            <h2 id="heading-ringkasan" className="text-lg font-semibold">
              Ringkasan data
            </h2>
            <p className="text-sm text-neutral-700">
              Hari ini: {formatWibDateLabel(todayWib)}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded border border-neutral-300 p-4">
              <p className="text-sm text-neutral-700">Kunjungan hari ini</p>
              <p className="text-2xl font-bold">{todayVisitsCount}</p>
            </div>
            <div className="rounded border border-neutral-300 p-4">
              <p className="text-sm text-neutral-700">Absen jaga hari ini</p>
              <p className="text-2xl font-bold">{todayShiftsCount}</p>
            </div>
            <div className="rounded border border-neutral-300 p-4">
              <p className="text-sm text-neutral-700">Buku sedang dipinjam</p>
              <p className="text-2xl font-bold">{openLoansCount}</p>
              {overdueLoansCount > 0 && (
                <p className="text-sm font-semibold text-red-800">
                  {overdueLoansCount} terlambat
                </p>
              )}
            </div>
            <div className="rounded border border-neutral-300 p-4">
              <p className="text-sm text-neutral-700">Anggota klub aktif</p>
              <p className="text-2xl font-bold">{activeMembersCount}</p>
              <p className="text-sm text-neutral-700">
                {activePengurusCount} pengurus
              </p>
            </div>
            <div className="rounded border border-neutral-300 p-4">
              <p className="text-sm text-neutral-700">Penghuni aktif</p>
              <p className="text-2xl font-bold">{activeResidentsCount}</p>
              <p className="text-sm text-neutral-700">
                {movedOutCount} pascahuni
              </p>
            </div>
            <div className="rounded border border-neutral-300 p-4">
              <p className="text-sm text-neutral-700">Pegawai / mentor aktif</p>
              <p className="text-2xl font-bold">{activeStaffCount}</p>
            </div>
          </div>
        </section>

        <section aria-labelledby="heading-cepat" className="space-y-2">
          <h2 id="heading-cepat" className="text-lg font-semibold">
            Menu cepat
          </h2>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <li>
              <Link
                href="/admin/anggota"
                className="flex min-h-11 items-center rounded border border-neutral-300 px-3 font-semibold no-underline hover:border-blue-700"
              >
                Kelola anggota & pengurus
              </Link>
            </li>
            <li>
              <Link
                href="/admin/penghuni"
                className="flex min-h-11 items-center rounded border border-neutral-300 px-3 font-semibold no-underline hover:border-blue-700"
              >
                Kelola data penghuni
              </Link>
            </li>
            <li>
              <Link
                href="/admin/pegawai"
                className="flex min-h-11 items-center rounded border border-neutral-300 px-3 font-semibold no-underline hover:border-blue-700"
              >
                Kelola pegawai & mentor
              </Link>
            </li>
            <li>
              <Link
                href="/logbook"
                className="flex min-h-11 items-center rounded border border-neutral-300 px-3 font-semibold no-underline hover:border-blue-700"
              >
                Buka logbook peminjaman
              </Link>
            </li>
            <li>
              <Link
                href="/absen/petugas"
                className="flex min-h-11 items-center rounded border border-neutral-300 px-3 font-semibold no-underline hover:border-blue-700"
              >
                Buka absensi petugas
              </Link>
            </li>
          </ul>
        </section>

        <section aria-labelledby="heading-log" className="space-y-3">
          <h2 id="heading-log" className="text-lg font-semibold">
            Aktivitas admin terbaru
          </h2>
          {recentLogs.length === 0 ? (
            <p className="rounded border border-neutral-300 p-4 text-sm text-neutral-700">
              Belum ada catatan perubahan admin.
            </p>
          ) : (
            <ul className="space-y-2">
              {recentLogs.map((item) => {
                const dateStr = getWibParts(new Date(item.at)).date;
                return (
                  <li
                    key={item.id}
                    className="rounded border border-neutral-300 p-3 text-sm"
                  >
                    <p className="font-semibold">{formatLogSummary(item)}</p>
                    <p className="text-neutral-700">
                      Oleh {item.actorName} · {formatShortWibDate(dateStr)},{" "}
                      {formatWibTime(item.at)} WIB
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
