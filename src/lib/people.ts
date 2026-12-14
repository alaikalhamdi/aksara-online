import "server-only";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { toNameKey } from "@/lib/roster";

export { toNameKey };

export type PersonKind = "penghuni" | "pegawai";

export type Person = {
  id: string;
  kind: PersonKind;
  full_name: string;
  angkatan: number | null;
  kampus: string | null;
  jabatan: string | null;
};

const PERSON_COLUMNS = "id, kind, full_name, angkatan, kampus, jabatan";

/** Cookie that remembers who uses this phone for /absen. Holds only the person's uuid. */
export const PERSON_COOKIE = "ag_person";
export const PERSON_COOKIE_MAX_AGE = 60 * 60 * 24 * 180; // about one semester

export const MIN_QUERY_LENGTH = 3;
const MAX_RESULTS = 6;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Who may use the library: people still at the dorm, plus those who keep access. PostgREST filter. */
const HAS_ACCESS = "moved_out_at.is.null,keeps_access.is.true";

/**
 * Name search. Returns at most a handful of matches and only the fields needed to
 * tell people apart, so the list of people can't be dumped from outside.
 */
export async function searchPeople(query: string, kinds: readonly PersonKind[]): Promise<Person[]> {
  const key = toNameKey(query);
  if (key.length < MIN_QUERY_LENGTH) return [];

  // `key` contains only [a-z0-9], so it is safe inside a LIKE pattern and a PostgREST filter.
  const { data, error } = await createAdminClient()
    .from("people")
    .select(PERSON_COLUMNS)
    .in("kind", kinds)
    .or(HAS_ACCESS)
    .like("name_key", `%${key}%`)
    .order("full_name")
    .limit(MAX_RESULTS);

  if (error) throw new Error(`People search failed: ${error.message}`);
  return data;
}

export async function getPerson(id: string, kinds: readonly PersonKind[]): Promise<Person | null> {
  if (!UUID_RE.test(id)) return null;
  const { data, error } = await createAdminClient()
    .from("people")
    .select(PERSON_COLUMNS)
    .eq("id", id)
    .in("kind", kinds)
    .or(HAS_ACCESS)
    .maybeSingle();

  if (error) throw new Error(`Person lookup failed: ${error.message}`);
  return data;
}

/** The person remembered on this phone, re-checked against the database on every call. */
export async function getRememberedPerson(kinds: readonly PersonKind[]): Promise<Person | null> {
  const id = (await cookies()).get(PERSON_COOKIE)?.value;
  return id ? getPerson(id, kinds) : null;
}

/** Second line under a name: "ITS · Angkatan 25" for residents, the job title for staff. */
export function describePerson(p: Pick<Person, "kind" | "kampus" | "angkatan" | "jabatan">): string {
  if (p.kind === "pegawai") return p.jabatan ? `Pegawai · ${p.jabatan}` : "Pegawai";
  return `${p.kampus} · Angkatan ${p.angkatan}`;
}
