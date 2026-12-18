"use client";

import { useState } from "react";
import { Plus, SlidersHorizontal } from "lucide-react";
import { Drawer } from "@/components/admin/drawer";
import { formatWhatsappDisplay } from "@/lib/roster";
import {
  AddResidentForm,
  EditResidentForm,
  KeepsAccessForm,
  MovedOutForm,
} from "./resident-forms";

export type ResidentItem = {
  id: string;
  full_name: string;
  nickname: string | null;
  angkatan: number | null;
  kampus: string | null;
  whatsapp: string | null;
  moved_out_at: string | null;
  keeps_access: boolean;
};

export function ResidentsTable({
  residents,
}: {
  residents: ResidentItem[];
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected =
    selectedId !== null
      ? (residents.find((r) => r.id === selectedId) ?? null)
      : null;

  return (
    <>
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft px-5 py-3.5">
          <p className="text-sm text-ink-muted">
            Menampilkan{" "}
            <strong className="tabular-nums text-ink">{residents.length}</strong>{" "}
            penghuni
            {residents.length === 100
              ? " (maks. 100 hasil, perjelas pencarian)"
              : ""}
          </p>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="btn-primary admin-btn"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah penghuni
          </button>
        </div>

        {residents.length === 0 ? (
          <p role="status" className="px-5 py-10 text-center text-sm text-ink-muted">
            Tidak ada penghuni yang cocok dengan filter ini.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Nama lengkap</th>
                  <th>Panggilan</th>
                  <th>Kampus</th>
                  <th>Angkatan</th>
                  <th>WhatsApp</th>
                  <th>Status</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {residents.map((r) => {
                  const isMovedOut = r.moved_out_at !== null;
                  const badgeClass = !isMovedOut
                    ? "inline-block rounded-md border border-ok-line bg-ok-bg px-2 py-0.5 text-xs font-semibold text-ok"
                    : r.keeps_access
                      ? "inline-block rounded-md border border-warn bg-warn-bg px-2 py-0.5 text-xs font-semibold text-warn"
                      : "inline-block rounded-md bg-line-soft px-2 py-0.5 text-xs font-semibold text-ink";

                  const badgeText = !isMovedOut
                    ? "Aktif"
                    : r.keeps_access
                      ? "Pascahuni · Akses tetap"
                      : "Pascahuni";

                  return (
                    <tr key={r.id}>
                      <td className="font-semibold text-ink">{r.full_name}</td>
                      <td className="text-ink-muted">{r.nickname || "—"}</td>
                      <td className="whitespace-nowrap text-ink">
                        {r.kampus ?? "—"}
                      </td>
                      <td className="whitespace-nowrap tabular-nums text-ink">
                        {r.angkatan ?? "—"}
                      </td>
                      <td className="whitespace-nowrap tabular-nums text-ink-muted">
                        {r.whatsapp ? formatWhatsappDisplay(r.whatsapp) : "—"}
                      </td>
                      <td className="whitespace-nowrap">
                        <span className={badgeClass}>{badgeText}</span>
                      </td>
                      <td className="whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedId(r.id)}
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
        title="Tambah penghuni baru"
        subtitle="Penghuni baru langsung bisa mengisi absensi pengunjung"
      >
        <AddResidentForm />
      </Drawer>

      <Drawer
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title={selected?.full_name ?? "Kelola penghuni"}
        subtitle={
          selected
            ? `${selected.kampus ?? "-"} · Angkatan ${selected.angkatan ?? "-"}`
            : undefined
        }
      >
        {selected && (
          <div className="space-y-6">
            <section className="card p-4">
              <h3 className="mb-3 font-serif text-base font-bold text-ink">
                Edit data penghuni
              </h3>
              <EditResidentForm
                personId={selected.id}
                fullName={selected.full_name}
                kampus={selected.kampus ?? ""}
                angkatan={selected.angkatan ?? 0}
                nickname={selected.nickname}
                whatsapp={selected.whatsapp}
              />
            </section>

            <section className="card p-4">
              <h3 className="mb-2 font-serif text-base font-bold text-ink">
                Status tinggal
              </h3>
              <MovedOutForm
                personId={selected.id}
                isMovedOut={selected.moved_out_at !== null}
              />
            </section>

            <section className="card p-4">
              <h3 className="mb-2 font-serif text-base font-bold text-ink">
                Izin akses perpustakaan
              </h3>
              <KeepsAccessForm
                personId={selected.id}
                keepsAccess={selected.keeps_access}
              />
            </section>
          </div>
        )}
      </Drawer>
    </>
  );
}
