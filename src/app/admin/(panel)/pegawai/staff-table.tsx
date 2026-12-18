"use client";

import { useState } from "react";
import { Plus, SlidersHorizontal } from "lucide-react";
import { Drawer } from "@/components/admin/drawer";
import { formatWhatsappDisplay } from "@/lib/roster";
import { AddStaffForm, EditStaffForm, StaffStatusForm } from "./staff-forms";

export type StaffItem = {
  id: string;
  full_name: string;
  nickname: string | null;
  jabatan: string | null;
  whatsapp: string | null;
  moved_out_at: string | null;
};

type StatusFilter = "semua" | "aktif" | "nonaktif";

export function StaffTable({ staff }: { staff: StaffItem[] }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("semua");
  const [addOpen, setAddOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const q = query.trim().toLowerCase();
  const filtered = staff.filter((s) => {
    const isActive = s.moved_out_at === null;
    if (statusFilter === "aktif" && !isActive) return false;
    if (statusFilter === "nonaktif" && isActive) return false;
    if (!q) return true;
    return (
      s.full_name.toLowerCase().includes(q) ||
      (s.jabatan ?? "").toLowerCase().includes(q) ||
      (s.nickname ?? "").toLowerCase().includes(q)
    );
  });

  const selected =
    selectedId !== null
      ? (staff.find((s) => s.id === selectedId) ?? null)
      : null;

  return (
    <>
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft px-5 py-3.5">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Cari pegawai atau mentor"
              placeholder="Cari nama, jabatan, atau panggilan…"
              className="admin-input w-full sm:max-w-xs"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="Filter status pegawai"
              className="admin-select w-full sm:w-40"
            >
              <option value="semua">Semua status</option>
              <option value="aktif">Aktif saja</option>
              <option value="nonaktif">Nonaktif</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="btn-primary admin-btn"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah pegawai
          </button>
        </div>

        {filtered.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-ink-muted">
            {staff.length === 0
              ? "Belum ada data pegawai atau mentor."
              : "Tidak ada pegawai yang cocok dengan pencarian ini."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Nama lengkap</th>
                  <th>Jabatan</th>
                  <th>Panggilan</th>
                  <th>WhatsApp</th>
                  <th>Status</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => {
                  const isActive = s.moved_out_at === null;
                  return (
                    <tr key={s.id}>
                      <td className="font-semibold text-ink">{s.full_name}</td>
                      <td className="text-ink">{s.jabatan || "Pegawai"}</td>
                      <td className="text-ink-muted">{s.nickname || "—"}</td>
                      <td className="whitespace-nowrap tabular-nums text-ink-muted">
                        {s.whatsapp ? formatWhatsappDisplay(s.whatsapp) : "—"}
                      </td>
                      <td className="whitespace-nowrap">
                        <span
                          className={
                            isActive
                              ? "inline-block rounded-md border border-ok-line bg-ok-bg px-2 py-0.5 text-xs font-semibold text-ok"
                              : "inline-block rounded-md bg-line-soft px-2 py-0.5 text-xs font-semibold text-ink"
                          }
                        >
                          {isActive ? "Aktif" : "Nonaktif"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedId(s.id)}
                          className="btn-secondary admin-btn admin-btn-sm"
                        >
                          <SlidersHorizontal
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Kelola
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Drawer
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Tambah pegawai / mentor"
        subtitle="Diizinkan meminjam buku lewat Logbook Peminjaman"
      >
        <AddStaffForm />
      </Drawer>

      <Drawer
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title={selected?.full_name ?? "Kelola pegawai"}
        subtitle={selected?.jabatan || "Pegawai / Mentor"}
      >
        {selected && (
          <div className="space-y-6">
            <section className="card p-4">
              <h3 className="mb-3 font-serif text-base font-bold text-ink">
                Edit data pegawai / mentor
              </h3>
              <EditStaffForm
                personId={selected.id}
                fullName={selected.full_name}
                jabatan={selected.jabatan}
                nickname={selected.nickname}
                whatsapp={selected.whatsapp}
              />
            </section>

            <section className="card p-4">
              <h3 className="mb-2 font-serif text-base font-bold text-ink">
                Status aktif
              </h3>
              <StaffStatusForm
                personId={selected.id}
                isActive={selected.moved_out_at === null}
              />
            </section>
          </div>
        )}
      </Drawer>
    </>
  );
}
