import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin-nav";
import { requirePengurus } from "@/lib/admin-auth";
import { formatShortWibDate } from "@/lib/loans-types";
import {
  MIN_QUERY_LENGTH,
  describePerson,
  getPerson,
  searchPeople,
  toNameKey,
} from "@/lib/people";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  AddMemberForm,
  EndMembershipForm,
  NicknameForm,
  PengurusAccountForm,
  ReactivateMemberForm,
  RoleToggleForm,
} from "./member-forms";

export const metadata: Metadata = { title: "Anggota Klub" };

type RawPerson = {
  id: string;
  full_name: string;
  nickname: string | null;
  angkatan: number | null;
  kampus: string | null;
};

type RawClubMember = {
  id: string;
  person_id: string;
  role: string;
  user_id: string | null;
  joined_on: string;
  ended_on: string | null;
  people: RawPerson | RawPerson[] | null;
};

type MemberRow = {
  id: string;
  person_id: string;
  role: "anggota" | "pengurus";
  user_id: string | null;
  joined_on: string;
  ended_on: string | null;
  full_name: string;
  nickname: string | null;
  angkatan: number | null;
  kampus: string | null;
};

function normalizeMember(row: RawClubMember): MemberRow | null {
  const person = Array.isArray(row.people) ? row.people[0] : row.people;
  if (!person) return null;
  return {
    id: row.id,
    person_id: row.person_id,
    role: row.role === "pengurus" ? "pengurus" : "anggota",
    user_id: row.user_id,
    joined_on: row.joined_on,
    ended_on: row.ended_on,
    full_name: person.full_name,
    nickname: person.nickname,
    angkatan: person.angkatan,
    kampus: person.kampus,
  };
}

export default function Page({
  searchParams,
}: PageProps<"/admin/anggota">) {
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Anggota Klub</h1>
      <Suspense fallback={<p>Memuat…</p>}>
        <MembersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function MembersContent({
  searchParams,
}: Pick<PageProps<"/admin/anggota">, "searchParams">) {
  const pengurus = await requirePengurus();
  const params = await searchParams;
  const cari = typeof params.cari === "string" ? params.cari.slice(0, 100) : "";
  const tambahId = typeof params.tambah === "string" ? params.tambah : "";

  const admin = createAdminClient();
  const [membersRes, authUsersRes] = await Promise.all([
    admin
      .from("club_members")
      .select(
        "id, person_id, role, user_id, joined_on, ended_on, people!inner(id, full_name, nickname, angkatan, kampus)",
      ),
    admin.auth.admin.listUsers({ page: 1, perPage: 200 }),
  ]);

  if (membersRes.error) {
    throw new Error(`Club members lookup failed: ${membersRes.error.message}`);
  }
  if (authUsersRes.error) {
    throw new Error(`Auth users lookup failed: ${authUsersRes.error.message}`);
  }

  const emailByUserId = new Map<string, string>();
  for (const u of authUsersRes.data.users) {
    if (u.email) emailByUserId.set(u.id, u.email);
  }

  const allMembers: MemberRow[] = [];
  for (const row of (membersRes.data ?? []) as RawClubMember[]) {
    const normalized = normalizeMember(row);
    if (normalized) allMembers.push(normalized);
  }

  const activeMembers = allMembers
    .filter((m) => m.ended_on === null)
    .sort((a, b) => {
      if (a.role !== b.role) return a.role === "pengurus" ? -1 : 1;
      return a.full_name.localeCompare(b.full_name, "id");
    });

  const formerMembers = allMembers
    .filter((m) => m.ended_on !== null)
    .sort((a, b) => a.full_name.localeCompare(b.full_name, "id"));

  const activePengurusCount = activeMembers.filter(
    (m) => m.role === "pengurus",
  ).length;
  const activePersonIds = new Set(activeMembers.map((m) => m.person_id));

  const candidatePerson =
    tambahId && !activePersonIds.has(tambahId)
      ? await getPerson(tambahId, ["penghuni"])
      : null;
  const pickInvalid =
    Boolean(tambahId) && (!candidatePerson || activePersonIds.has(tambahId));

  const tooShort = cari !== "" && toNameKey(cari).length < MIN_QUERY_LENGTH;
  const searchResults =
    cari && !tooShort
      ? (await searchPeople(cari, ["penghuni"])).filter(
          (p) => !activePersonIds.has(p.id),
        )
      : [];

  return (
    <>
      <AdminNav pengurus={pengurus} active="anggota" />

      <div className="space-y-8">
        <p className="rounded border border-neutral-300 bg-neutral-50 p-3 text-sm text-neutral-800">
          Daftar anggota Perpustakaan Aksara Garuda. Semua{" "}
          <strong>anggota</strong> bisa mengisi absen jaga dan logbook.{" "}
          <strong>Pengurus</strong> bisa mengakses halaman admin ini. Mantan
          anggota tetap memiliki akses masuk perpustakaan secara otomatis.
        </p>

        <section aria-labelledby="heading-aktif" className="space-y-3">
          <h2 id="heading-aktif" className="text-lg font-semibold">
            Anggota aktif ({activeMembers.length} · {activePengurusCount}{" "}
            pengurus)
          </h2>

          {activeMembers.length === 0 ? (
            <p className="rounded border border-neutral-300 p-4">
              Belum ada anggota aktif.
            </p>
          ) : (
            <ul className="space-y-3">
              {activeMembers.map((m) => {
                const isPengurus = m.role === "pengurus";
                const isSolePengurus = isPengurus && activePengurusCount <= 1;
                const linkedEmail = m.user_id
                  ? emailByUserId.get(m.user_id)
                  : undefined;

                return (
                  <li
                    key={m.id}
                    className="rounded border border-neutral-300 p-4"
                  >
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span
                        className={
                          isPengurus
                            ? "inline-block rounded bg-blue-700 px-2 py-0.5 text-xs font-semibold text-white"
                            : "inline-block rounded bg-neutral-200 px-2 py-0.5 text-xs font-semibold text-neutral-900"
                        }
                      >
                        {isPengurus ? "Pengurus" : "Anggota"}
                      </span>
                      {m.nickname && (
                        <span className="text-sm text-neutral-700">
                          Panggilan: {m.nickname}
                        </span>
                      )}
                    </div>

                    <p className="font-semibold">{m.full_name}</p>
                    <p className="text-sm text-neutral-700">
                      {m.kampus} · Angkatan {m.angkatan} · Bergabung{" "}
                      {formatShortWibDate(m.joined_on)}
                    </p>

                    {isPengurus && (
                      <p className="mt-1 text-sm">
                        {linkedEmail ? (
                          <span className="text-green-900">
                            Akun admin aktif: <strong>{linkedEmail}</strong>
                          </span>
                        ) : (
                          <span className="font-semibold text-amber-900">
                            Belum punya akun login admin
                          </span>
                        )}
                      </p>
                    )}

                    <div className="mt-3 space-y-2">
                      <details className="rounded border border-neutral-300 p-2">
                        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">
                          Edit panggilan
                        </summary>
                        <div className="mt-2 pt-2 border-t border-neutral-200">
                          <NicknameForm
                            memberId={m.id}
                            currentNickname={m.nickname}
                          />
                        </div>
                      </details>

                      <details className="rounded border border-neutral-300 p-2">
                        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">
                          Ubah peran
                        </summary>
                        <div className="mt-2 pt-2 border-t border-neutral-200">
                          {isSolePengurus ? (
                            <p className="text-sm text-neutral-700">
                              Pengurus terakhir tidak bisa diturunkan.
                              Promosikan anggota lain terlebih dahulu.
                            </p>
                          ) : (
                            <RoleToggleForm
                              memberId={m.id}
                              currentRole={m.role}
                            />
                          )}
                        </div>
                      </details>

                      {isPengurus && (
                        <details className="rounded border border-neutral-300 p-2">
                          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">
                            Akun login admin
                          </summary>
                          <div className="mt-2 pt-2 border-t border-neutral-200">
                            <PengurusAccountForm
                              memberId={m.id}
                              hasAccount={Boolean(m.user_id)}
                            />
                          </div>
                        </details>
                      )}

                      <details className="rounded border border-neutral-300 p-2">
                        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">
                          Akhiri keanggotaan
                        </summary>
                        <div className="mt-2 pt-2 border-t border-neutral-200">
                          {isSolePengurus ? (
                            <p className="text-sm text-neutral-700">
                              Keanggotaan pengurus terakhir tidak bisa
                              diakhiri.
                            </p>
                          ) : (
                            <EndMembershipForm memberId={m.id} />
                          )}
                        </div>
                      </details>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          id="tambah-anggota"
          aria-labelledby="heading-tambah"
          className="space-y-4 rounded border border-neutral-300 p-4"
        >
          <h2 id="heading-tambah" className="text-lg font-semibold">
            Tambah anggota klub
          </h2>

          {candidatePerson ? (
            <div className="space-y-4">
              <div className="rounded border border-neutral-300 bg-neutral-50 p-3">
                <p className="text-sm text-neutral-700">Penghuni dipilih</p>
                <p className="font-semibold">{candidatePerson.full_name}</p>
                <p className="text-sm text-neutral-700">
                  {describePerson(candidatePerson)}
                </p>
                <p className="mt-2 text-sm">
                  <Link href="/admin/anggota#tambah-anggota">
                    Pilih orang lain
                  </Link>
                </p>
              </div>
              <AddMemberForm personId={candidatePerson.id} />
            </div>
          ) : (
            <div className="space-y-4">
              {pickInvalid && (
                <p
                  role="alert"
                  className="rounded border-2 border-red-700 bg-red-50 p-3 text-sm text-red-900"
                >
                  Penghuni tidak ditemukan atau sudah menjadi anggota aktif.
                </p>
              )}

              <form
                action="/admin/anggota#tambah-anggota"
                method="get"
                role="search"
              >
                <label htmlFor="cari" className="mb-1 block font-semibold">
                  Cari nama penghuni
                </label>
                <div className="flex gap-2">
                  <input
                    id="cari"
                    name="cari"
                    type="search"
                    defaultValue={cari}
                    required
                    minLength={MIN_QUERY_LENGTH}
                    autoComplete="off"
                    autoCapitalize="words"
                    className="min-w-0 flex-1 rounded border border-neutral-500 px-3"
                  />
                  <button
                    type="submit"
                    className="rounded bg-blue-700 px-4 font-semibold text-white"
                  >
                    Cari
                  </button>
                </div>
                <p className="mt-1 text-sm text-neutral-700">
                  Minimal {MIN_QUERY_LENGTH} huruf. Hanya menampilkan penghuni
                  yang belum menjadi anggota aktif.
                </p>
              </form>

              {tooShort && (
                <p role="status" className="text-sm">
                  Ketik minimal {MIN_QUERY_LENGTH} huruf.
                </p>
              )}

              {cari && !tooShort && searchResults.length === 0 && (
                <p role="status" className="text-sm">
                  Tidak ada penghuni baru yang cocok dengan pencarian ini.
                </p>
              )}

              {searchResults.length > 0 && (
                <ul className="space-y-2">
                  {searchResults.map((r) => (
                    <li key={r.id}>
                      <Link
                        href={`/admin/anggota?tambah=${r.id}#tambah-anggota`}
                        className="block rounded border border-neutral-400 px-3 py-2 text-inherit no-underline hover:border-blue-700 hover:bg-blue-50"
                      >
                        <span className="block font-semibold">
                          {r.full_name}
                        </span>
                        <span className="block text-sm text-neutral-700">
                          {describePerson(r)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        {formerMembers.length > 0 && (
          <details className="rounded border border-neutral-300 p-4">
            <summary className="flex min-h-11 cursor-pointer items-center text-lg font-semibold">
              Mantan anggota ({formerMembers.length})
            </summary>
            <ul className="mt-4 space-y-3">
              {formerMembers.map((m) => (
                <li
                  key={m.id}
                  className="rounded border border-neutral-300 p-3 text-sm"
                >
                  <p className="font-semibold">{m.full_name}</p>
                  <p className="text-neutral-700">
                    {m.kampus} · Angkatan {m.angkatan} · Selesai{" "}
                    {m.ended_on ? formatShortWibDate(m.ended_on) : "-"}
                  </p>
                  <div className="mt-2">
                    <ReactivateMemberForm memberId={m.id} />
                  </div>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </>
  );
}
