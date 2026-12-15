export type ActiveMember = {
  id: string; // club_members.id
  person_id: string; // people.id
  role: "anggota" | "pengurus";
  full_name: string;
  nickname: string | null;
};

export type PetugasReturnPath = "/absen/petugas" | "/logbook";

export const ALLOWED_PETUGAS_PATHS: readonly PetugasReturnPath[] = [
  "/absen/petugas",
  "/logbook",
];

/** Label shown in the member dropdown: "Panggilan (Nama Lengkap)" when distinct. */
export function formatMemberLabel(
  member: Pick<ActiveMember, "full_name" | "nickname">,
): string {
  const nickname = member.nickname?.trim();
  if (
    nickname &&
    nickname.localeCompare(member.full_name.trim(), "id", { sensitivity: "accent" }) !== 0 &&
    nickname.toLowerCase() !== member.full_name.trim().toLowerCase()
  ) {
    return `${nickname} (${member.full_name})`;
  }
  return member.full_name;
}

/** Greeting name: nickname if set, otherwise short first name like /absen. */
export function memberGreetingName(
  member: Pick<ActiveMember, "full_name" | "nickname">,
): string {
  const nickname = member.nickname?.trim();
  if (nickname) return nickname;

  const words = member.full_name.trim().split(/\s+/);
  const first = words[0] ?? member.full_name;
  return (first.length <= 2 || first.endsWith(".")) && words[1]
    ? `${first} ${words[1]}`
    : first;
}
