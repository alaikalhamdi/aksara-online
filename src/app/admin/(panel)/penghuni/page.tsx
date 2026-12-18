import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requirePengurus } from "@/lib/admin-auth";
import { toNameKey } from "@/lib/roster";
import { createAdminClient } from "@/lib/supabase/admin";
import { ResidentsTable } from "./residents-table";

export const metadata: Metadata = { title: "Data Penghuni" };

type StatusFilter = "aktif" | "pascahuni" | "akses_khusus" | "semua";

function parseStatus(raw: unknown): StatusFilter {
  if (raw === "pascahuni") return "pascahuni";
  if (raw === "akses_khusus") return "akses_khusus";
  if (raw === "semua") return "semua";
  return "aktif";
}

function parseAngkatan(raw: unknown): number | null {
  if (typeof raw !== "string" || !/^[0-9]{1,2}$/.test(raw.trim())) return null;
  return Number(raw.trim());
}

export default function Page({
  searchParams,
}: PageProps<"/admin/penghuni">) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <h1 className="page-title">Data Penghuni</h1>
          <p className="text-sm text-ink-muted">Memuat data penghuni…</p>
        </div>
      }
    >
      <ResidentsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ResidentsContent({
  searchParams,
}: Pick<PageProps<"/admin/penghuni">, "searchParams">) {
  await requirePengurus();
  const params = await searchParams;
  const cari = typeof params.cari === "string" ? params.cari.slice(0, 100) : "";
  const status = parseStatus(params.status);
  const kampusFilter =
    typeof params.kampus === "string" ? params.kampus.trim().slice(0, 40) : "";
  const angkatanFilter = parseAngkatan(params.angkatan);
  const nameKeyQuery = toNameKey(cari);

  const admin = createAdminClient();

  let listQuery = admin
    .from("people")
    .select(
      "id, full_name, nickname, angkatan, kampus, whatsapp, moved_out_at, keeps_access",
    )
    .eq("kind", "penghuni")
    .order("full_name")
    .limit(100);

  if (status === "aktif") {
    listQuery = listQuery.is("moved_out_at", null);
  } else if (status === "pascahuni") {
    listQuery = listQuery.not("moved_out_at", "is", null);
  } else if (status === "akses_khusus") {
    listQuery = listQuery
      .not("moved_out_at", "is", null)
      .eq("keeps_access", true);
  }

  if (kampusFilter) {
    listQuery = listQuery.eq("kampus", kampusFilter);
  }
  if (angkatanFilter !== null) {
    listQuery = listQuery.eq("angkatan", angkatanFilter);
  }
  if (nameKeyQuery) {
    listQuery = listQuery.like("name_key", `%${nameKeyQuery}%`);
  }

  const [facetsRes, listRes] = await Promise.all([
    admin
      .from("people")
      .select("kampus, angkatan, moved_out_at, keeps_access")
      .eq("kind", "penghuni"),
    listQuery,
  ]);

  if (facetsRes.error) throw new Error(facetsRes.error.message);
  if (listRes.error) throw new Error(listRes.error.message);

  const allFacets = facetsRes.data ?? [];
  let aktifCount = 0;
  let pascaCount = 0;
  let keepsCount = 0;
  const campusSet = new Set<string>();
  const angkatanSet = new Set<number>();

  for (const row of allFacets) {
    if (row.moved_out_at === null) aktifCount += 1;
    else {
      pascaCount += 1;
      if (row.keeps_access) keepsCount += 1;
    }
    if (row.kampus) campusSet.add(row.kampus);
    if (row.angkatan !== null) angkatanSet.add(row.angkatan);
  }

  const campuses = [...campusSet].sort((a, b) => a.localeCompare(b, "id"));
  const angkatans = [...angkatanSet].sort((a, b) => b - a);
  const residents = listRes.data ?? [];
  const hasFilters = Boolean(
    cari || status !== "aktif" || kampusFilter || angkatanFilter !== null,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line-soft pb-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink sm:text-3xl">
            Data Penghuni
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            Penghuni tidak pernah dihapus agar riwayat kunjungan dan peminjaman
            tetap tersimpan. Pascahuni tidak bisa absen kecuali memiliki akses
            tetap.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-md border border-ok-line bg-ok-bg px-2.5 py-1 font-semibold tabular-nums text-ok">
            {aktifCount} aktif
          </span>
          <span className="rounded-md border border-line-soft bg-card px-2.5 py-1 font-semibold tabular-nums text-ink">
            {pascaCount} pascahuni
          </span>
          <span className="rounded-md border border-warn bg-warn-bg px-2.5 py-1 font-semibold tabular-nums text-warn">
            {keepsCount} akses tetap
          </span>
        </div>
      </div>

      <form
        action="/admin/penghuni"
        method="get"
        className="card flex flex-wrap items-end gap-3 p-4"
      >
        <div className="min-w-[200px] flex-1">
          <label htmlFor="cari" className="mb-1 block text-xs font-semibold text-ink-muted">
            Cari nama
          </label>
          <input
            id="cari"
            name="cari"
            type="search"
            defaultValue={cari}
            autoComplete="off"
            placeholder="Ketik sebagian nama…"
            className="admin-input w-full"
          />
        </div>

        <div className="w-full sm:w-44">
          <label htmlFor="status" className="mb-1 block text-xs font-semibold text-ink-muted">
            Status
          </label>
          <select
            id="status"
            name="status"
            defaultValue={status}
            className="admin-select w-full"
          >
            <option value="aktif">Penghuni aktif</option>
            <option value="pascahuni">Pascahuni</option>
            <option value="akses_khusus">Pascahuni (akses tetap)</option>
            <option value="semua">Semua penghuni</option>
          </select>
        </div>

        <div className="w-full sm:w-36">
          <label htmlFor="kampus" className="mb-1 block text-xs font-semibold text-ink-muted">
            Kampus
          </label>
          <select
            id="kampus"
            name="kampus"
            defaultValue={kampusFilter}
            className="admin-select w-full"
          >
            <option value="">Semua kampus</option>
            {campuses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="w-full sm:w-32">
          <label htmlFor="angkatan" className="mb-1 block text-xs font-semibold text-ink-muted">
            Angkatan
          </label>
          <select
            id="angkatan"
            name="angkatan"
            defaultValue={angkatanFilter !== null ? String(angkatanFilter) : ""}
            className="admin-select w-full"
          >
            <option value="">Semua</option>
            {angkatans.map((a) => (
              <option key={a} value={String(a)}>
                Angkatan {a}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button type="submit" className="btn-primary admin-btn">
            Tampilkan
          </button>
          {hasFilters && (
            <Link href="/admin/penghuni" className="btn-quiet admin-btn">
              Reset
            </Link>
          )}
        </div>
      </form>

      <ResidentsTable residents={residents} />
    </div>
  );
}
