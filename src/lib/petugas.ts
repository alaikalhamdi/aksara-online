import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatMemberLabel, type ActiveMember } from "@/lib/petugas-types";

export const PETUGAS_COOKIE = "ag_petugas";
export const PETUGAS_COOKIE_MAX_AGE = 60 * 60 * 24 * 180; // ~1 semester

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PetugasSession =
  | { status: "unconfigured" }
  | { status: "locked" }
  | { status: "pick_member" }
  | { status: "ready"; member: ActiveMember };

type RawPersonRef = {
  full_name: string;
  nickname: string | null;
};

type RawClubMemberRow = {
  id: string;
  person_id: string;
  role: string;
  people: RawPersonRef | RawPersonRef[] | null;
};

function toActiveMember(row: RawClubMemberRow): ActiveMember | null {
  const person = Array.isArray(row.people) ? row.people[0] : row.people;
  if (!person) return null;
  return {
    id: row.id,
    person_id: row.person_id,
    role: row.role === "pengurus" ? "pengurus" : "anggota",
    full_name: person.full_name,
    nickname: person.nickname,
  };
}

export function getAccessCode(): string | null {
  return process.env.PETUGAS_ACCESS_CODE?.trim() || null;
}

function getSigningKey(): Buffer | null {
  const accessCode = getAccessCode();
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!accessCode || !secretKey) return null;
  // Incorporate the access code so rotating PETUGAS_ACCESS_CODE invalidates existing cookies.
  return createHmac("sha256", secretKey)
    .update(`petugas-v1:${accessCode}`)
    .digest();
}

export function verifyAccessCode(input: string): boolean {
  const expected = getAccessCode();
  const candidate = input.trim();
  if (!expected || !candidate) return false;

  const expectedDigest = createHash("sha256").update(expected).digest();
  const candidateDigest = createHash("sha256").update(candidate).digest();
  return timingSafeEqual(expectedDigest, candidateDigest);
}

export function signPetugasPayload(payload: string, key: Buffer): string {
  const sig = createHmac("sha256", key).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export function verifyPetugasToken(token: string, key: Buffer): string | null {
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;

  const payload = token.slice(0, dot);
  const sigHex = token.slice(dot + 1);
  const expectedHex = createHmac("sha256", key).update(payload).digest("hex");

  const sigBuf = Buffer.from(sigHex, "utf8");
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;

  return timingSafeEqual(sigBuf, expectedBuf) ? payload : null;
}

export async function setPetugasCookie(
  payload: "gate" | `member:${string}`,
): Promise<void> {
  const key = getSigningKey();
  if (!key) {
    throw new Error(
      "Missing environment variable PETUGAS_ACCESS_CODE or SUPABASE_SECRET_KEY.",
    );
  }

  (await cookies()).set(PETUGAS_COOKIE, signPetugasPayload(payload, key), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: PETUGAS_COOKIE_MAX_AGE,
  });
}

export async function clearPetugasCookie(): Promise<void> {
  (await cookies()).delete(PETUGAS_COOKIE);
}

export async function listActiveMembers(): Promise<ActiveMember[]> {
  const { data, error } = await createAdminClient()
    .from("club_members")
    .select("id, person_id, role, people!inner(full_name, nickname)")
    .is("ended_on", null);

  if (error) {
    throw new Error(`Club member list failed: ${error.message}`);
  }

  const members: ActiveMember[] = [];
  for (const row of (data ?? []) as RawClubMemberRow[]) {
    const member = toActiveMember(row);
    if (member) members.push(member);
  }

  members.sort((a, b) =>
    formatMemberLabel(a).localeCompare(formatMemberLabel(b), "id"),
  );
  return members;
}

export async function getActiveMemberById(
  memberId: string,
): Promise<ActiveMember | null> {
  if (!UUID_RE.test(memberId)) return null;

  const { data, error } = await createAdminClient()
    .from("club_members")
    .select("id, person_id, role, people!inner(full_name, nickname)")
    .eq("id", memberId)
    .is("ended_on", null)
    .maybeSingle();

  if (error) {
    throw new Error(`Club member lookup failed: ${error.message}`);
  }
  if (!data) return null;

  return toActiveMember(data as RawClubMemberRow);
}

/**
 * Single auth seam for /absen/petugas and /logbook. Today uses the shared
 * Kode Petugas + member cookie; later can check Supabase Auth first.
 */
export async function getPetugasSession(): Promise<PetugasSession> {
  // Opt callers out of runtime prefetch prerendering before reading cookies/clock.
  await io();
  // Read cookies before checking env so Cache Components treats callers as request-time dynamic.
  const token = (await cookies()).get(PETUGAS_COOKIE)?.value;
  if (!getAccessCode()) {
    return { status: "unconfigured" };
  }

  const key = getSigningKey();
  const payload = key && token ? verifyPetugasToken(token, key) : null;
  if (!payload) {
    return { status: "locked" };
  }

  if (payload === "gate") {
    return { status: "pick_member" };
  }

  if (payload.startsWith("member:")) {
    const memberId = payload.slice("member:".length);
    const member = await getActiveMemberById(memberId);
    if (member) {
      return { status: "ready", member };
    }
    return { status: "pick_member" };
  }

  return { status: "locked" };
}

export async function getCurrentMember(): Promise<ActiveMember | null> {
  const session = await getPetugasSession();
  return session.status === "ready" ? session.member : null;
}

export async function hasValidPetugasGate(): Promise<boolean> {
  const session = await getPetugasSession();
  return session.status === "pick_member" || session.status === "ready";
}
