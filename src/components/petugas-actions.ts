"use server";

import { redirect } from "next/navigation";
import {
  clearPetugasCookie,
  getAccessCode,
  getActiveMemberById,
  hasValidPetugasGate,
  setPetugasCookie,
  verifyAccessCode,
} from "@/lib/petugas";
import {
  ALLOWED_PETUGAS_PATHS,
  type PetugasReturnPath,
} from "@/lib/petugas-types";

export type GateFormState = {
  error?: string;
};

function safeReturnTo(value: FormDataEntryValue | null): PetugasReturnPath {
  const str = typeof value === "string" ? value : "";
  return (ALLOWED_PETUGAS_PATHS as readonly string[]).includes(str)
    ? (str as PetugasReturnPath)
    : "/absen/petugas";
}

export async function unlockPetugas(
  _prev: GateFormState,
  formData: FormData,
): Promise<GateFormState> {
  if (!getAccessCode()) {
    return { error: "Kode petugas belum diatur oleh pengurus." };
  }

  const code = String(formData.get("access_code") ?? "");
  if (!verifyAccessCode(code)) {
    return { error: "Kode petugas salah. Cek lagi di grup klub." };
  }

  await setPetugasCookie("gate");
  redirect(safeReturnTo(formData.get("return_to")));
}

export async function choosePetugasMember(
  _prev: GateFormState,
  formData: FormData,
): Promise<GateFormState> {
  if (!(await hasValidPetugasGate())) {
    return {
      error: "Sesi terkunci. Muat ulang halaman lalu masukkan kode petugas.",
    };
  }

  const memberId = String(formData.get("member_id") ?? "");
  const member = await getActiveMemberById(memberId);
  if (!member) {
    return { error: "Pilih nama kamu dari daftar petugas." };
  }

  await setPetugasCookie(`member:${member.id}`);
  redirect(safeReturnTo(formData.get("return_to")));
}

export async function switchPetugasMember(formData: FormData) {
  if (await hasValidPetugasGate()) {
    await setPetugasCookie("gate");
  } else {
    await clearPetugasCookie();
  }
  redirect(safeReturnTo(formData.get("return_to")));
}

export async function lockPetugasSession(formData: FormData) {
  await clearPetugasCookie();
  redirect(safeReturnTo(formData.get("return_to")));
}
