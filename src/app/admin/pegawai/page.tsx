import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin-nav";
import { requirePengurus } from "@/lib/admin-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { AddStaffForm, EditStaffForm, StaffStatusForm } from "./staff-forms";

export const metadata: Metadata = { title: "Pegawai & Mentor" };

export default function Page() {
  return (
    <>
      <h1 className="page-title">Pegawai &amp; Mentor</h1>
      <Suspense fallback={<p>Memuat…</p>}>
        <StaffContent />
      </Suspense>
    </>
  );
}

async function StaffContent() {
  const pengurus = await requirePengurus();

  const { data, error } = await createAdminClient()
    .from("people")
    .select("id, full_name, nickname, jabatan, moved_out_at")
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

  return (
    <>
      <AdminNav pengurus={pengurus} active="pegawai" />

      <div className="space-y-6">
        <p className="rounded-lg border border-line-soft bg-card p-3 text-sm text-ink-muted">
          Daftar pegawai, pengasuh, dan mentor asrama yang diizinkan meminjam
          buku di <strong>Logbook Peminjaman</strong>. Pegawai tidak ikut
          mengisi absensi pengunjung (<code>/absen</code>) dan tidak tersentuh
          saat pembaruan data penghuni tahunan.
        </p>

        <section
          aria-labelledby="heading-tambah-pegawai"
          className="card p-4"
        >
          <h2 id="heading-tambah-pegawai" className="mb-3 text-lg font-semibold">
            Tambah pegawai / mentor
          </h2>
          <AddStaffForm />
        </section>

        <section aria-labelledby="heading-daftar-pegawai" className="space-y-3">
          <h2 id="heading-daftar-pegawai" className="text-lg font-semibold">
            Daftar pegawai &amp; mentor ({activeCount} aktif)
          </h2>

          {rows.length === 0 ? (
            <p className="card p-4">
              Belum ada data pegawai atau mentor.
            </p>
          ) : (
            <ul className="space-y-3">
              {rows.map((s) => {
                const isActive = s.moved_out_at === null;
                return (
                  <li
                    key={s.id}
                    className="card p-4"
                  >
                    <div className="mb-1">
                      <span
                        className={
                          isActive
                            ? "inline-block rounded-lg border border-ok-line bg-ok-bg px-2 py-0.5 text-xs font-semibold text-ok"
                            : "inline-block rounded-lg bg-line-soft px-2 py-0.5 text-xs font-semibold text-ink"
                        }
                      >
                        {isActive ? "Aktif" : "Nonaktif"}
                      </span>
                    </div>

                    <p className="font-semibold">{s.full_name}</p>
                    <p className="text-sm text-ink-muted">
                      {s.jabatan ? s.jabatan : "Pegawai"}
                      {s.nickname ? ` · Panggilan: ${s.nickname}` : ""}
                    </p>

                    <div className="mt-3 space-y-2">
                      <details className="card p-2">
                        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-plum">
                          Edit data
                        </summary>
                        <div className="mt-2 border-t border-line-soft pt-2">
                          <EditStaffForm
                            personId={s.id}
                            fullName={s.full_name}
                            jabatan={s.jabatan}
                            nickname={s.nickname}
                          />
                        </div>
                      </details>

                      <details className="card p-2">
                        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-plum">
                          Status aktif
                        </summary>
                        <div className="mt-2 border-t border-line-soft pt-2">
                          <StaffStatusForm
                            personId={s.id}
                            isActive={isActive}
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
