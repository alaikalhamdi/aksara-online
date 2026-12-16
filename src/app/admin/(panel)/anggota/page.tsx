import type { Metadata } from "next";
import { Suspense } from "react";
import { requirePengurus } from "@/lib/admin-auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { MembersTable, type ClubMemberItem } from "./members-table";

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

function normalizeMember(
  row: RawClubMember,
  emailByUserId: Map<string, string>,
): ClubMemberItem | null {
  const person = Array.isArray(row.people) ? row.people[0] : row.people;
  if (!person) return null;
  return {
    id: row.id,
    person_id: row.person_id,
    role: row.role === "pengurus" ? "pengurus" : "anggota",
    user_id: row.user_id,
    linked_email: row.user_id ? (emailByUserId.get(row.user_id) ?? null) : null,
    joined_on: row.joined_on,
    ended_on: row.ended_on,
    full_name: person.full_name,
    nickname: person.nickname,
    angkatan: person.angkatan,
    kampus: person.kampus,
  };
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <h1 className="page-title">Anggota Klub</h1>
          <p className="text-sm text-ink-muted">Memuat data anggota…</p>
        </div>
      }
    >
      <MembersContent />
    </Suspense>
  );
}

async function MembersContent() {
  await requirePengurus();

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

  const allMembers: ClubMemberItem[] = [];
  for (const row of (membersRes.data ?? []) as RawClubMember[]) {
    const normalized = normalizeMember(row, emailByUserId);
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
  const unlinkedPengurusCount = activeMembers.filter(
    (m) => m.role === "pengurus" && m.user_id === null,
  ).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line-soft pb-4">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink sm:text-3xl">
            Anggota Klub
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            Semua <strong>anggota</strong> bisa mengisi absen jaga dan logbook.{" "}
            <strong>Pengurus</strong> bisa mengakses panel admin ini. Mantan
            anggota tetap memiliki akses masuk perpustakaan secara otomatis.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-md border border-line-soft bg-card px-2.5 py-1 font-semibold tabular-nums text-ink">
            {activeMembers.length} anggota aktif
          </span>
          <span className="rounded-md bg-plum px-2.5 py-1 font-semibold tabular-nums text-paper">
            {activePengurusCount} pengurus
          </span>
          {unlinkedPengurusCount > 0 && (
            <span className="rounded-md border border-warn bg-warn-bg px-2.5 py-1 font-semibold tabular-nums text-warn">
              {unlinkedPengurusCount} belum punya akun admin
            </span>
          )}
        </div>
      </div>

      <MembersTable
        activeMembers={activeMembers}
        formerMembers={formerMembers}
      />
    </div>
  );
}
