import "server-only";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type PengurusUser = {
  memberId: string;
  personId: string;
  userId: string;
  email: string;
  fullName: string;
  nickname: string | null;
};

type RawPersonName = {
  full_name: string;
  nickname: string | null;
};

type RawPengurusRow = {
  id: string;
  person_id: string;
  people: RawPersonName | RawPersonName[] | null;
};

export async function getCurrentPengurus(): Promise<PengurusUser | null> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) return null;

  const { data, error: memberError } = await createAdminClient()
    .from("club_members")
    .select("id, person_id, people!inner(full_name, nickname)")
    .eq("user_id", user.id)
    .eq("role", "pengurus")
    .is("ended_on", null)
    .maybeSingle();

  if (memberError) {
    throw new Error(`Pengurus lookup failed: ${memberError.message}`);
  }
  if (!data) return null;

  const row = data as RawPengurusRow;
  const person = Array.isArray(row.people) ? row.people[0] : row.people;
  if (!person) return null;

  return {
    memberId: row.id,
    personId: row.person_id,
    userId: user.id,
    email: user.email ?? "",
    fullName: person.full_name,
    nickname: person.nickname,
  };
}

export async function requirePengurus(): Promise<PengurusUser> {
  const pengurus = await getCurrentPengurus();
  if (!pengurus) {
    redirect("/admin/login");
  }
  return pengurus;
}

export async function countActivePengurus(): Promise<number> {
  const { count, error } = await createAdminClient()
    .from("club_members")
    .select("*", { count: "exact", head: true })
    .eq("role", "pengurus")
    .is("ended_on", null);

  if (error) {
    throw new Error(`Pengurus count failed: ${error.message}`);
  }
  return count ?? 0;
}

const PASSWORD_ALPHABET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

/**
 * Generates an unambiguous 12-character temporary password formatted as
 * XXXX-XXXX-XXXX (~69 bits entropy), easy to share and type on a phone.
 */
export function generateTemporaryPassword(): string {
  const limit = 256 - (256 % PASSWORD_ALPHABET.length);
  const chars: string[] = [];

  while (chars.length < 12) {
    const buf = randomBytes(24);
    for (const byte of buf) {
      if (byte >= limit) continue;
      chars.push(PASSWORD_ALPHABET[byte % PASSWORD_ALPHABET.length]);
      if (chars.length === 12) break;
    }
  }

  return `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8, 12).join("")}`;
}
