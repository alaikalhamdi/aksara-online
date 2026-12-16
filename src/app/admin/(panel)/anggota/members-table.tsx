"use client";

import { useState, useTransition } from "react";
import { Plus, Search, SlidersHorizontal } from "lucide-react";
import { Drawer } from "@/components/admin/drawer";
import { formatShortWibDate } from "@/lib/loans-types";
import {
  searchResidentCandidates,
  type ResidentCandidate,
} from "./actions";
import {
  AddMemberForm,
  EndMembershipForm,
  NicknameForm,
  PengurusAccountForm,
  ReactivateMemberForm,
  RoleToggleForm,
} from "./member-forms";

export type ClubMemberItem = {
  id: string;
  person_id: string;
  role: "anggota" | "pengurus";
  user_id: string | null;
  linked_email: string | null;
  joined_on: string;
  ended_on: string | null;
  full_name: string;
  nickname: string | null;
  angkatan: number | null;
  kampus: string | null;
};

type RoleFilter = "semua" | "pengurus" | "anggota";

function AddMemberDrawerBody() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ResidentCandidate[]>([]);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [picked, setPicked] = useState<ResidentCandidate | null>(null);
  const [isSearching, startSearch] = useTransition();

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setSearchError(null);
    startSearch(async () => {
      const res = await searchResidentCandidates(query);
      if (res.status === "error") {
        setSearchError(res.message);
        return;
      }
      setResults(res.results);
      setSearched(true);
    });
  }

  if (picked) {
    return (
      <div className="space-y-4">
        <div className="card p-4">
          <p className="text-xs font-semibold text-ink-muted">Penghuni dipilih</p>
          <p className="mt-0.5 font-semibold text-ink">{picked.full_name}</p>
          <p className="text-sm text-ink-muted">
            {picked.kampus ?? "-"} · Angkatan {picked.angkatan ?? "-"}
          </p>
          <button
            type="button"
            onClick={() => setPicked(null)}
            className="btn-quiet admin-btn-sm mt-3"
          >
            Pilih orang lain
          </button>
        </div>

        <AddMemberForm personId={picked.id} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleSearch} className="space-y-2">
        <label
          htmlFor="member-candidate-search"
          className="block text-sm font-semibold text-ink"
        >
          Cari nama penghuni
        </label>
        <div className="flex gap-2">
          <input
            id="member-candidate-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            minLength={3}
            required
            autoComplete="off"
            placeholder="Minimal 3 huruf…"
            className="admin-input min-w-0 flex-1"
          />
          <button
            type="submit"
            disabled={isSearching}
            className="btn-primary admin-btn shrink-0"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            {isSearching ? "Mencari…" : "Cari"}
          </button>
        </div>
        <p className="text-xs text-ink-muted">
          Hanya menampilkan penghuni aktif yang belum terdaftar sebagai anggota
          klub.
        </p>
      </form>

      {searchError && (
        <p
          role="alert"
          className="rounded-lg border-2 border-err-line bg-err-bg p-3 text-sm text-err"
        >
          {searchError}
        </p>
      )}

      {searched && !searchError && results.length === 0 && (
        <p role="status" className="text-sm text-ink-muted">
          Tidak ada penghuni baru yang cocok dengan pencarian ini.
        </p>
      )}

      {results.length > 0 && (
        <ul className="space-y-2">
          {results.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => setPicked(r)}
                className="w-full rounded-lg border border-line bg-card px-3.5 py-2.5 text-left transition-colors hover:border-plum hover:bg-plum-tint"
              >
                <span className="block font-semibold text-ink">
                  {r.full_name}
                </span>
                <span className="block text-xs text-ink-muted">
                  {r.kampus ?? "-"} · Angkatan {r.angkatan ?? "-"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function MembersTable({
  activeMembers,
  formerMembers,
}: {
  activeMembers: ClubMemberItem[];
  formerMembers: ClubMemberItem[];
}) {
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("semua");
  const [addOpen, setAddOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const activePengurusCount = activeMembers.filter(
    (m) => m.role === "pengurus",
  ).length;

  const q = query.trim().toLowerCase();
  const filteredActive = activeMembers.filter((m) => {
    if (roleFilter !== "semua" && m.role !== roleFilter) return false;
    if (!q) return true;
    return (
      m.full_name.toLowerCase().includes(q) ||
      (m.nickname ?? "").toLowerCase().includes(q) ||
      (m.kampus ?? "").toLowerCase().includes(q) ||
      (m.linked_email ?? "").toLowerCase().includes(q)
    );
  });

  const selected =
    selectedId !== null
      ? (activeMembers.find((m) => m.id === selectedId) ?? null)
      : null;

  const isSolePengurus =
    selected !== null &&
    selected.role === "pengurus" &&
    activePengurusCount <= 1;

  return (
    <>
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft px-5 py-3.5">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Cari anggota klub"
              placeholder="Cari nama, panggilan, kampus, atau email…"
              className="admin-input w-full sm:max-w-xs"
            />
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
              aria-label="Filter peran anggota"
              className="admin-select w-full sm:w-40"
            >
              <option value="semua">Semua peran</option>
              <option value="pengurus">Pengurus</option>
              <option value="anggota">Anggota</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="btn-primary admin-btn"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Tambah anggota
          </button>
        </div>

        {filteredActive.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-ink-muted">
            {activeMembers.length === 0
              ? "Belum ada anggota aktif."
              : "Tidak ada anggota yang cocok dengan pencarian ini."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Nama &amp; Panggilan</th>
                  <th>Kampus / Angkatan</th>
                  <th>Peran</th>
                  <th>Akun Admin</th>
                  <th>Bergabung</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredActive.map((m) => {
                  const isPengurus = m.role === "pengurus";
                  return (
                    <tr key={m.id}>
                      <td>
                        <p className="font-semibold text-ink">{m.full_name}</p>
                        {m.nickname && (
                          <p className="text-xs text-ink-muted">
                            Panggilan: {m.nickname}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-ink-muted">
                        {m.kampus ?? "—"} · Akt{" "}
                        <span className="tabular-nums">{m.angkatan ?? "—"}</span>
                      </td>
                      <td className="whitespace-nowrap">
                        <span
                          className={
                            isPengurus
                              ? "inline-block rounded-md bg-plum px-2 py-0.5 text-xs font-semibold text-paper"
                              : "inline-block rounded-md bg-line-soft px-2 py-0.5 text-xs font-semibold text-ink"
                          }
                        >
                          {isPengurus ? "Pengurus" : "Anggota"}
                        </span>
                      </td>
                      <td className="text-xs">
                        {!isPengurus ? (
                          <span className="text-ink-muted">—</span>
                        ) : m.linked_email ? (
                          <span className="font-medium text-ok">
                            {m.linked_email}
                          </span>
                        ) : (
                          <span className="font-semibold text-warn">
                            Belum aktif
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap tabular-nums text-ink-muted">
                        {formatShortWibDate(m.joined_on)}
                      </td>
                      <td className="whitespace-nowrap text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedId(m.id)}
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

      {formerMembers.length > 0 && (
        <details className="card overflow-hidden">
          <summary className="flex min-h-12 cursor-pointer items-center justify-between px-5 py-3 font-serif text-base font-bold text-plum">
            <span>Mantan anggota ({formerMembers.length})</span>
            <span className="font-sans text-xs font-normal text-ink-muted">
              Klik untuk melihat atau mengaktifkan kembali
            </span>
          </summary>
          <div className="overflow-x-auto border-t border-line-soft">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Nama</th>
                  <th>Kampus / Angkatan</th>
                  <th>Selesai</th>
                  <th className="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {formerMembers.map((m) => (
                  <tr key={m.id}>
                    <td className="font-semibold text-ink">{m.full_name}</td>
                    <td className="text-ink-muted">
                      {m.kampus ?? "—"} · Akt{" "}
                      <span className="tabular-nums">{m.angkatan ?? "—"}</span>
                    </td>
                    <td className="whitespace-nowrap tabular-nums text-ink-muted">
                      {m.ended_on ? formatShortWibDate(m.ended_on) : "—"}
                    </td>
                    <td className="text-right">
                      <div className="inline-block text-left">
                        <ReactivateMemberForm memberId={m.id} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      <Drawer
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Tambah anggota klub"
        subtitle="Cari penghuni asrama lalu tentukan peran dan nama panggilan"
      >
        <AddMemberDrawerBody />
      </Drawer>

      <Drawer
        open={selected !== null}
        onClose={() => setSelectedId(null)}
        title={selected?.full_name ?? "Kelola anggota"}
        subtitle={
          selected
            ? `${selected.role === "pengurus" ? "Pengurus" : "Anggota"} · ${
                selected.kampus ?? "-"
              } · Angkatan ${selected.angkatan ?? "-"}`
            : undefined
        }
      >
        {selected && (
          <div className="space-y-5">
            <section className="card p-4">
              <h3 className="mb-2 font-serif text-base font-bold text-ink">
                Nama panggilan (jadwal shift)
              </h3>
              <NicknameForm
                memberId={selected.id}
                currentNickname={selected.nickname}
              />
            </section>

            <section className="card p-4">
              <h3 className="mb-2 font-serif text-base font-bold text-ink">
                Peran di klub
              </h3>
              {isSolePengurus ? (
                <p className="text-sm text-ink-muted">
                  Pengurus terakhir tidak bisa diturunkan. Promosikan anggota
                  lain terlebih dahulu.
                </p>
              ) : (
                <RoleToggleForm
                  memberId={selected.id}
                  currentRole={selected.role}
                />
              )}
            </section>

            {selected.role === "pengurus" && (
              <section className="card p-4">
                <h3 className="mb-2 font-serif text-base font-bold text-ink">
                  Akun login admin
                </h3>
                {selected.linked_email && (
                  <p className="mb-2 text-xs text-ok">
                    Email aktif: <strong>{selected.linked_email}</strong>
                  </p>
                )}
                <PengurusAccountForm
                  memberId={selected.id}
                  hasAccount={Boolean(selected.user_id)}
                />
              </section>
            )}

            <section className="card p-4">
              <h3 className="mb-2 font-serif text-base font-bold text-ink">
                Akhiri keanggotaan
              </h3>
              {isSolePengurus ? (
                <p className="text-sm text-ink-muted">
                  Keanggotaan pengurus terakhir tidak bisa diakhiri.
                </p>
              ) : (
                <EndMembershipForm memberId={selected.id} />
              )}
            </section>
          </div>
        )}
      </Drawer>
    </>
  );
}
