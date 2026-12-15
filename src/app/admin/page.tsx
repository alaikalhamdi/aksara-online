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
      <h1 className="page-title">Admin Pengurus</h1>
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
            <p className="rounded-lg border border-ok-line bg-ok-bg p-3 text-ok">
              Tidak ada yang perlu ditindaklanjuti.
            </p>
          ) : (
            <ul className="space-y-2">
              {activePengurusCount < 2 && (
                <li className="rounded-lg border-2 border-warn bg-warn-bg p-3 text-warn">
                  Baru ada {activePengurusCount} pengurus aktif. Tambahkan
                  minimal 1 pengurus lagi agar klub tidak terkunci.{" "}
                  <Link href="/admin/anggota" className="btn-secondary btn-sm mt-2 flex w-fit">
                    Kelola anggota
                  </Link>
                </li>
              )}
              {unlinkedPengurusCount > 0 && (
                <li className="rounded-lg border-2 border-warn bg-warn-bg p-3 text-warn">
                  Ada {unlinkedPengurusCount} pengurus yang belum memiliki akun
                  login admin.{" "}
                  <Link href="/admin/anggota" className="btn-secondary btn-sm mt-2 flex w-fit">
                    Aktifkan akun
                  </Link>
                </li>
              )}
              {overdueLoansCount > 0 && (
                <li className="rounded-lg border-2 border-err-line bg-err-bg p-3 text-err">
                  Ada {overdueLoansCount} buku terlambat dikembalikan.{" "}
                  <Link href="/logbook" className="btn-secondary btn-sm mt-2 flex w-fit">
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
            <p className="text-sm text-ink-muted">
              Hari ini: {formatWibDateLabel(todayWib)}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="card p-4">
              <p className="text-sm text-ink-muted">Kunjungan hari ini</p>
              <p className="text-2xl font-bold">{todayVisitsCount}</p>
            </div>
            <div className="card p-4">
              <p className="text-sm text-ink-muted">Absen jaga hari ini</p>
              <p className="text-2xl font-bold">{todayShiftsCount}</p>
            </div>
            <div className="card p-4">
              <p className="text-sm text-ink-muted">Buku sedang dipinjam</p>
              <p className="text-2xl font-bold">{openLoansCount}</p>
              {overdueLoansCount > 0 && (
                <p className="text-sm font-semibold text-err">
                  {overdueLoansCount} terlambat
                </p>
              )}
            </div>
            <div className="card p-4">
              <p className="text-sm text-ink-muted">Anggota klub aktif</p>
              <p className="text-2xl font-bold">{activeMembersCount}</p>
              <p className="text-sm text-ink-muted">
                {activePengurusCount} pengurus
              </p>
            </div>
            <div className="card p-4">
              <p className="text-sm text-ink-muted">Penghuni aktif</p>
              <p className="text-2xl font-bold">{activeResidentsCount}</p>
              <p className="text-sm text-ink-muted">
                {movedOutCount} pascahuni
              </p>
            </div>
            <div className="card p-4">
              <p className="text-sm text-ink-muted">Pegawai / mentor aktif</p>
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
                className="btn-secondary justify-start"
              >
                Kelola anggota & pengurus
              </Link>
            </li>
            <li>
              <Link
                href="/admin/penghuni"
                className="btn-secondary justify-start"
              >
                Kelola data penghuni
              </Link>
            </li>
            <li>
              <Link
                href="/admin/pegawai"
                className="btn-secondary justify-start"
              >
                Kelola pegawai & mentor
              </Link>
            </li>
            <li>
              <Link
                href="/logbook"
                className="btn-secondary justify-start"
              >
                Buka logbook peminjaman
              </Link>
            </li>
            <li>
              <Link
                href="/absen/petugas"
                className="btn-secondary justify-start"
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
            <p className="card p-4 text-sm text-ink-muted">
              Belum ada catatan perubahan admin.
            </p>
          ) : (
            <ul className="space-y-2">
              {recentLogs.map((item) => {
                const dateStr = getWibParts(new Date(item.at)).date;
                return (
                  <li
                    key={item.id}
                    className="card p-3 text-sm"
                  >
                    <p className="font-semibold">{formatLogSummary(item)}</p>
                    <p className="text-ink-muted">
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
