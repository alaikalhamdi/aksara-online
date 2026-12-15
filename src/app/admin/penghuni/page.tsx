import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin-nav";
import { requirePengurus } from "@/lib/admin-auth";
import { toNameKey } from "@/lib/roster";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  AddResidentForm,
  EditResidentForm,
  KeepsAccessForm,
  MovedOutForm,
} from "./resident-forms";

export const metadata: Metadata = { title: "Data Penghuni" };

type StatusFilter = "aktif" | "pascahuni" | "akses_khusus" | "semua";

function parseStatus(raw: unknown): StatusFilter {
  if (raw === "pascahuni") return "pascahuni";
  if (raw === "akses_khusus") return "akses_khusus";
  if (raw === "semua") return "semua";
  return "aktif";
}

export default function Page({
  searchParams,
}: PageProps<"/admin/penghuni">) {
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Data Penghuni</h1>
      <Suspense fallback={<p>Memuat…</p>}>
        <ResidentsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ResidentsContent({
  searchParams,
}: Pick<PageProps<"/admin/penghuni">, "searchParams">) {
  const pengurus = await requirePengurus();
  const params = await searchParams;
  const cari = typeof params.cari === "string" ? params.cari.slice(0, 100) : "";
  const status = parseStatus(params.status);
  const nameKeyQuery = toNameKey(cari);

  const admin = createAdminClient();

  let listQuery = admin
    .from("people")
    .select(
      "id, full_name, nickname, angkatan, kampus, moved_out_at, keeps_access",
    )
    .eq("kind", "penghuni")
    .order("full_name")
    .limit(50);

  if (status === "aktif") {
    listQuery = listQuery.is("moved_out_at", null);
  } else if (status === "pascahuni") {
    listQuery = listQuery.not("moved_out_at", "is", null);
  } else if (status === "akses_khusus") {
    listQuery = listQuery
      .not("moved_out_at", "is", null)
      .eq("keeps_access", true);
  }

  if (nameKeyQuery) {
    listQuery = listQuery.like("name_key", `%${nameKeyQuery}%`);
  }

  const [aktifCountRes, pascaCountRes, keepsCountRes, listRes] =
    await Promise.all([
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
        .eq("kind", "penghuni")
        .not("moved_out_at", "is", null)
        .eq("keeps_access", true),
      listQuery,
    ]);

  if (aktifCountRes.error) throw new Error(aktifCountRes.error.message);
  if (pascaCountRes.error) throw new Error(pascaCountRes.error.message);
  if (keepsCountRes.error) throw new Error(keepsCountRes.error.message);
  if (listRes.error) throw new Error(listRes.error.message);

  const residents = listRes.data ?? [];

  return (
    <>
      <AdminNav pengurus={pengurus} active="penghuni" />

      <div className="space-y-6">
        <p className="rounded border border-neutral-300 bg-neutral-50 p-3 text-sm text-neutral-800">
          Kelola daftar penghuni asrama. Penghuni tidak pernah dihapus dari
          database agar riwayat kunjungan dan peminjaman tetap tersimpan.
          Pascahuni tidak bisa absen atau meminjam buku, kecuali memiliki{" "}
          <strong>akses tetap</strong> (misalnya mantan anggota klub).
        </p>

        <p className="text-sm text-neutral-700">
          <strong>{aktifCountRes.count ?? 0}</strong> penghuni aktif ·{" "}
          <strong>{pascaCountRes.count ?? 0}</strong> pascahuni (
          {keepsCountRes.count ?? 0} dengan akses tetap)
        </p>

        <details className="rounded border border-neutral-300 p-4">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
            Tambah penghuni baru
          </summary>
          <div className="mt-3 border-t border-neutral-200 pt-3">
            <AddResidentForm />
          </div>
        </details>

        <form action="/admin/penghuni" method="get" className="space-y-3">
          <div>
            <label htmlFor="cari" className="mb-1 block font-semibold">
              Cari nama penghuni
            </label>
            <input
              id="cari"
              name="cari"
              type="search"
              defaultValue={cari}
              autoComplete="off"
              placeholder="Ketik sebagian nama…"
              className="w-full rounded border border-neutral-500 px-3"
            />
          </div>

          <div>
            <label htmlFor="status" className="mb-1 block font-semibold">
              Filter status
            </label>
            <div className="flex flex-wrap gap-2">
              <select
                id="status"
                name="status"
                defaultValue={status}
                className="min-w-0 flex-1 rounded border border-neutral-500 bg-white px-3"
              >
                <option value="aktif">Penghuni aktif</option>
                <option value="pascahuni">Pascahuni</option>
                <option value="akses_khusus">Pascahuni (akses tetap)</option>
                <option value="semua">Semua penghuni</option>
              </select>
              <button
                type="submit"
                className="rounded bg-blue-700 px-4 font-semibold text-white"
              >
                Tampilkan
              </button>
            </div>
          </div>

          {(cari || status !== "aktif") && (
            <p className="text-sm">
              <Link href="/admin/penghuni">Reset filter</Link>
            </p>
          )}
        </form>

        <section aria-labelledby="heading-hasil" className="space-y-3">
          <h2 id="heading-hasil" className="text-sm text-neutral-700">
            Menampilkan {residents.length} penghuni
            {residents.length === 50 ? " (maks. 50 hasil, perjelas pencarian)" : ""}
          </h2>

          {residents.length === 0 ? (
            <p role="status" className="rounded border border-neutral-300 p-4">
              Tidak ada penghuni yang cocok.
            </p>
          ) : (
            <ul className="space-y-3">
              {residents.map((r) => {
                const isMovedOut = r.moved_out_at !== null;
                const badgeClass = !isMovedOut
                  ? "inline-block rounded bg-green-50 border border-green-700 px-2 py-0.5 text-xs font-semibold text-green-900"
                  : r.keeps_access
                    ? "inline-block rounded bg-amber-50 border border-amber-700 px-2 py-0.5 text-xs font-semibold text-amber-950"
                    : "inline-block rounded bg-neutral-200 px-2 py-0.5 text-xs font-semibold text-neutral-900";

                const badgeText = !isMovedOut
                  ? "Aktif"
                  : r.keeps_access
                    ? "Pascahuni · Tetap punya akses"
                    : "Pascahuni · Tidak punya akses";

                return (
                  <li
                    key={r.id}
                    className="rounded border border-neutral-300 p-4"
                  >
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <span className={badgeClass}>{badgeText}</span>
                    </div>

                    <p className="font-semibold">{r.full_name}</p>
                    <p className="text-sm text-neutral-700">
                      {r.kampus} · Angkatan {r.angkatan}
                      {r.nickname ? ` · Panggilan: ${r.nickname}` : ""}
                    </p>

                    <div className="mt-3 space-y-2">
                      <details className="rounded border border-neutral-300 p-2">
                        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">
                          Edit data
                        </summary>
                        <div className="mt-2 border-t border-neutral-200 pt-2">
                          <EditResidentForm
                            personId={r.id}
                            fullName={r.full_name}
                            kampus={r.kampus ?? ""}
                            angkatan={r.angkatan ?? 0}
                            nickname={r.nickname}
                          />
                        </div>
                      </details>

                      <details className="rounded border border-neutral-300 p-2">
                        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">
                          Status tinggal
                        </summary>
                        <div className="mt-2 border-t border-neutral-200 pt-2">
                          <MovedOutForm
                            personId={r.id}
                            isMovedOut={isMovedOut}
                          />
                        </div>
                      </details>

                      <details className="rounded border border-neutral-300 p-2">
                        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">
                          Izin akses perpustakaan
                        </summary>
                        <div className="mt-2 border-t border-neutral-200 pt-2">
                          <KeepsAccessForm
                            personId={r.id}
                            keepsAccess={r.keeps_access}
                          />
                        </div>
                      </details>
                    </div>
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
