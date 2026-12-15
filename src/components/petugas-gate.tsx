import { listActiveMembers, type PetugasSession } from "@/lib/petugas";
import {
  memberGreetingName,
  type ActiveMember,
  type PetugasReturnPath,
} from "@/lib/petugas-types";
import { lockPetugasSession, switchPetugasMember } from "./petugas-actions";
import { MemberPickerForm, UnlockForm } from "./petugas-gate-forms";

export async function PetugasGatePrompt({
  session,
  returnTo,
}: {
  session: Exclude<PetugasSession, { status: "ready" }>;
  returnTo: PetugasReturnPath;
}) {
  if (session.status === "unconfigured") {
    return (
      <p
        role="alert"
        className="rounded border-2 border-amber-700 bg-amber-50 p-4 text-amber-950"
      >
        Akses petugas belum dikonfigurasi. Pengurus perlu mengatur{" "}
        <code>PETUGAS_ACCESS_CODE</code> terlebih dahulu.
      </p>
    );
  }

  if (session.status === "locked") {
    return (
      <>
        <p className="mb-4">
          Khusus anggota Perpustakaan Aksara Garuda. Masukkan kode petugas dari
          grup klub.
        </p>
        <UnlockForm returnTo={returnTo} />
      </>
    );
  }

  const members = await listActiveMembers();

  if (members.length === 0) {
    return (
      <div className="space-y-4">
        <p role="status" className="rounded border border-neutral-300 p-4">
          Belum ada daftar anggota klub yang aktif di sistem. Pengurus perlu
          menambahkan anggota terlebih dahulu.
        </p>
        <form action={lockPetugasSession}>
          <input type="hidden" name="return_to" value={returnTo} />
          <button
            type="submit"
            className="text-blue-700 underline underline-offset-2"
          >
            Keluar
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p>
        Pilih nama kamu. Cukup sekali: setelah ini HP kamu akan mengingatnya.
      </p>
      <MemberPickerForm members={members} returnTo={returnTo} />
      <form action={lockPetugasSession}>
        <input type="hidden" name="return_to" value={returnTo} />
        <button
          type="submit"
          className="text-blue-700 underline underline-offset-2"
        >
          Keluar
        </button>
      </form>
    </div>
  );
}

export function PetugasBanner({
  member,
  returnTo,
}: {
  member: ActiveMember;
  returnTo: PetugasReturnPath;
}) {
  return (
    <div className="mb-6 rounded border border-neutral-300 p-4">
      <p className="text-lg">
        Halo, <strong>{memberGreetingName(member)}</strong>!
      </p>
      <p className="text-neutral-700">
        {member.full_name} ·{" "}
        {member.role === "pengurus" ? "Pengurus" : "Anggota"}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <form action={switchPetugasMember}>
          <input type="hidden" name="return_to" value={returnTo} />
          <button
            type="submit"
            className="text-blue-700 underline underline-offset-2"
          >
            Bukan kamu? Ganti nama
          </button>
        </form>
        <form action={lockPetugasSession}>
          <input type="hidden" name="return_to" value={returnTo} />
          <button
            type="submit"
            className="text-neutral-700 underline underline-offset-2"
          >
            Keluar
          </button>
        </form>
      </div>
    </div>
  );
}
