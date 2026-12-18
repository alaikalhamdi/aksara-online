import type { Metadata } from "next";
import { Suspense } from "react";
import { requirePengurus } from "@/lib/admin-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { StaffTable } from "./staff-table";

export const metadata: Metadata = { title: "Pegawai & Mentor" };

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <h1 className="page-title">Pegawai &amp; Mentor</h1>
          <p className="text-sm text-ink-muted">Memuat data pegawai…</p>
        </div>
      }
    >
      <StaffContent />
    </Suspense>
  );
}

async function StaffContent() {
  await requirePengurus();

  const { data, error } = await createAdminClient()
    .from("people")
    .select("id, full_name, nickname, jabatan, whatsapp, moved_out_at")
    .eq("kind", "pegawai")
    .order("full_name");

  if (error) {
    throw new Error(`Staff lookup failed: ${error.message}`);
  }

  const rows = (data ?? []).sort((a, b) => {
    const aActive = a.moved_out_at === null ? 0 : 1;
    const bActive = b.moved_out_at === null ? 0 : 1;
    if (aActive !== bActive) return aActive - bActive;
    return a.full_name.localeCompare(b.full_name, "id");
  });

  const activeCount = rows.filter((r) => r.moved_out_at === null).length;
  const inactiveCount = rows.length - activeCount;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line-soft pb-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink sm:text-3xl">
            Pegawai &amp; Mentor
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            Daftar pegawai, pengasuh, dan mentor asrama yang diizinkan meminjam
            buku di Logbook Peminjaman. Pegawai tidak mengisi{" "}
            <code>/absen</code> dan tidak tersentuh pembaruan roster tahunan.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-md border border-ok-line bg-ok-bg px-2.5 py-1 font-semibold tabular-nums text-ok">
            {activeCount} aktif
          </span>
          {inactiveCount > 0 && (
            <span className="rounded-md border border-line-soft bg-card px-2.5 py-1 font-semibold tabular-nums text-ink-muted">
              {inactiveCount} nonaktif
            </span>
          )}
        </div>
      </div>

      <StaffTable staff={rows} />
    </div>
  );
}
