import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { History, Users, UserMinus } from "lucide-react";
import { AdminLogList } from "@/components/admin/admin-log-list";
import { PageFallback, Panel, StatCard } from "@/components/admin/analytics-ui";
import { requirePengurus } from "@/lib/admin-auth";
import { listRosterSyncLogs } from "@/lib/admin-log";
import { formatShortWibDate } from "@/lib/loans-types";
import { getWibParts } from "@/lib/shifts";
import { createAdminClient } from "@/lib/supabase/admin";
import { RosterSyncWizard } from "./roster-wizard";

export const metadata: Metadata = { title: "Sinkron Roster" };

export default function Page() {
  return (
    <Suspense fallback={<PageFallback title="Sinkron Roster Penghuni" />}>
      <RosterContent />
    </Suspense>
  );
}

async function RosterContent() {
  await requirePengurus();
  const admin = createAdminClient();

  const [aktifRes, pascaRes, keepsRes, syncLogs] = await Promise.all([
    admin
      .from("people")
      .select("id", { count: "exact", head: true })
      .eq("kind", "penghuni")
      .is("moved_out_at", null),
    admin
      .from("people")
      .select("id", { count: "exact", head: true })
      .eq("kind", "penghuni")
      .not("moved_out_at", "is", null),
    admin
      .from("people")
      .select("id", { count: "exact", head: true })
      .eq("kind", "penghuni")
      .not("moved_out_at", "is", null)
      .eq("keeps_access", true),
    listRosterSyncLogs(10),
  ]);

  if (aktifRes.error) throw new Error(aktifRes.error.message);
  if (pascaRes.error) throw new Error(pascaRes.error.message);
  if (keepsRes.error) throw new Error(keepsRes.error.message);

  const aktifCount = aktifRes.count ?? 0;
  const pascaCount = pascaRes.count ?? 0;
  const keepsCount = keepsRes.count ?? 0;

  const latestSync = syncLogs[0] ?? null;
  const latestSyncValue = latestSync
    ? formatShortWibDate(getWibParts(new Date(latestSync.at)).date)
    : "Belum tercatat";
  const latestSyncSub = latestSync
    ? `Oleh ${latestSync.actorName}`
    : "Belum pernah dijalankan melalui panel";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line-soft pb-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink sm:text-3xl">
            Sinkron Roster Penghuni
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            Perbarui daftar penghuni dari ekspor CSV tahunan, per angkatan
            (seperti rekap resmi asrama), atau susulan tengah tahun tanpa
            membuka terminal. Penghuni lama tidak pernah dihapus agar riwayat
            kunjungan dan peminjaman tetap utuh.
          </p>
        </div>

        <Link
          href="/admin/penghuni"
          className="btn-secondary admin-btn admin-btn-sm shrink-0"
        >
          Kelola Penghuni Manual
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Penghuni Aktif" value={aktifCount} icon={Users}>
          Tinggal di asrama saat ini
        </StatCard>
        <StatCard label="Pascahuni" value={pascaCount} icon={UserMinus}>
          {keepsCount} orang tetap memiliki izin akses perpustakaan
        </StatCard>
        <StatCard label="Terakhir Sinkron" value={latestSyncValue} icon={History}>
          {latestSyncSub}
        </StatCard>
      </div>

      <RosterSyncWizard />

      <Panel
        title="Riwayat Sinkronisasi Roster"
        subtitle="10 sinkronisasi terakhir melalui panel admin"
      >
        <AdminLogList items={syncLogs} />
      </Panel>
    </div>
  );
}
