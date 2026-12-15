"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPerson } from "@/lib/people";
import { getCurrentMember } from "@/lib/petugas";
import { getWibParts } from "@/lib/shifts";
import {
  CALL_NUMBER_MAX_LENGTH,
  CALL_NUMBER_RE,
  EXTEND_DAYS,
  LOAN_BORROWER_KINDS,
  LOAN_DAYS,
  NOTE_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  addCalendarDays,
  formatShortWibDate,
  getDeweyCategory,
} from "@/lib/loans-types";

export type CreateLoanState =
  | { status: "idle" }
  | {
      status: "error";
      message: string;
      callNumber?: string;
      title?: string;
      note?: string;
    }
  | {
      status: "ok";
      loanId: number;
      title: string;
      callNumber: string;
      category: string;
      borrowerName: string;
      dueOn: string;
    };

export type LoanActionState =
  | { status: "idle" }
  | { status: "error"; message: string }
  | { status: "ok"; message: string };

function parsePositiveIntId(raw: FormDataEntryValue | null): number | null {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!/^[1-9][0-9]*$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

function collapseWhitespace(raw: FormDataEntryValue | null): string {
  return String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function createLoan(
  _prev: CreateLoanState,
  formData: FormData,
): Promise<CreateLoanState> {
  const member = await getCurrentMember();
  if (!member) {
    return {
      status: "error",
      message: "Sesi petugas tidak ditemukan. Muat ulang halaman lalu masuk lagi.",
    };
  }

  const personId = String(formData.get("person_id") ?? "").trim();
  const callNumber = String(formData.get("call_number") ?? "").trim();
  const title = collapseWhitespace(formData.get("title"));
  const note = collapseWhitespace(formData.get("note"));

  const echo = { callNumber, title, note };

  const borrower = await getPerson(personId, LOAN_BORROWER_KINDS);
  if (!borrower) {
    return {
      status: "error",
      message: "Peminjam tidak ditemukan atau tidak lagi memiliki akses.",
      ...echo,
    };
  }

  if (!CALL_NUMBER_RE.test(callNumber)) {
    return {
      status: "error",
      message:
        "Nomor panggil harus dimulai dengan 3 angka Dewey (contoh: 813/Abc/L-1).",
      ...echo,
    };
  }
  if (callNumber.length > CALL_NUMBER_MAX_LENGTH) {
    return {
      status: "error",
      message: `Nomor panggil maksimal ${CALL_NUMBER_MAX_LENGTH} karakter.`,
      ...echo,
    };
  }

  if (!title) {
    return {
      status: "error",
      message: "Judul buku wajib diisi.",
      ...echo,
    };
  }
  if (title.length > TITLE_MAX_LENGTH) {
    return {
      status: "error",
      message: `Judul buku maksimal ${TITLE_MAX_LENGTH} karakter.`,
      ...echo,
    };
  }

  if (note.length > NOTE_MAX_LENGTH) {
    return {
      status: "error",
      message: `Keterangan tambahan maksimal ${NOTE_MAX_LENGTH} karakter.`,
      ...echo,
    };
  }

  const borrowedOn = getWibParts().date;
  const dueOn = addCalendarDays(borrowedOn, LOAN_DAYS);

  const { data, error } = await createAdminClient()
    .from("loans")
    .insert({
      person_id: borrower.id,
      call_number: callNumber,
      title,
      borrowed_on: borrowedOn,
      due_on: dueOn,
      note: note || null,
      lent_by: member.id,
    })
    .select("id, dewey_class, due_on")
    .single();

  if (error || !data) {
    console.error("createLoan insert failed", error);
    return {
      status: "error",
      message: "Gagal mencatat peminjaman. Coba lagi.",
      ...echo,
    };
  }

  revalidatePath("/logbook");

  return {
    status: "ok",
    loanId: data.id,
    title,
    callNumber,
    category: getDeweyCategory(data.dewey_class) ?? "",
    borrowerName: borrower.full_name,
    dueOn: data.due_on,
  };
}

export async function extendLoan(
  _prev: LoanActionState,
  formData: FormData,
): Promise<LoanActionState> {
  const member = await getCurrentMember();
  if (!member) {
    return {
      status: "error",
      message: "Sesi petugas tidak ditemukan. Muat ulang halaman lalu masuk lagi.",
    };
  }

  const loanId = parsePositiveIntId(formData.get("loan_id"));
  if (!loanId) {
    return { status: "error", message: "Data peminjaman tidak valid." };
  }

  const supabase = createAdminClient();
  const { data: loan, error: fetchError } = await supabase
    .from("loans")
    .select("id, due_on, extended_at, returned_on")
    .eq("id", loanId)
    .maybeSingle();

  if (fetchError) {
    throw new Error(`Loan lookup failed: ${fetchError.message}`);
  }
  if (!loan) {
    return { status: "error", message: "Data peminjaman tidak ditemukan." };
  }
  if (loan.returned_on !== null) {
    return { status: "error", message: "Buku ini sudah dikembalikan." };
  }
  if (loan.extended_at !== null) {
    return {
      status: "error",
      message: "Peminjaman ini sudah pernah diperpanjang.",
    };
  }

  const nextDueOn = addCalendarDays(loan.due_on, EXTEND_DAYS);
  const { data: updated, error: updateError } = await supabase
    .from("loans")
    .update({
      due_on: nextDueOn,
      extended_at: new Date().toISOString(),
    })
    .eq("id", loanId)
    .is("returned_on", null)
    .is("extended_at", null)
    .select("id")
    .maybeSingle();

  if (updateError) {
    console.error("extendLoan update failed", updateError);
    return {
      status: "error",
      message: "Gagal memperpanjang jatuh tempo. Coba lagi.",
    };
  }
  if (!updated) {
    return {
      status: "error",
      message: "Status peminjaman sudah berubah. Muat ulang halaman.",
    };
  }

  revalidatePath("/logbook");

  return {
    status: "ok",
    message: `Jatuh tempo diperpanjang sampai ${formatShortWibDate(nextDueOn)}.`,
  };
}

export async function returnLoan(
  _prev: LoanActionState,
  formData: FormData,
): Promise<LoanActionState> {
  const member = await getCurrentMember();
  if (!member) {
    return {
      status: "error",
      message: "Sesi petugas tidak ditemukan. Muat ulang halaman lalu masuk lagi.",
    };
  }

  const loanId = parsePositiveIntId(formData.get("loan_id"));
  if (!loanId) {
    return { status: "error", message: "Data peminjaman tidak valid." };
  }

  const supabase = createAdminClient();
  const { data: loan, error: fetchError } = await supabase
    .from("loans")
    .select("id, borrowed_on, returned_on")
    .eq("id", loanId)
    .maybeSingle();

  if (fetchError) {
    throw new Error(`Loan lookup failed: ${fetchError.message}`);
  }
  if (!loan) {
    return { status: "error", message: "Data peminjaman tidak ditemukan." };
  }
  if (loan.returned_on !== null) {
    return {
      status: "error",
      message: "Buku ini sudah ditandai dikembalikan.",
    };
  }

  const todayWib = getWibParts().date;
  const returnedOn = todayWib < loan.borrowed_on ? loan.borrowed_on : todayWib;

  const { data: updated, error: updateError } = await supabase
    .from("loans")
    .update({
      returned_on: returnedOn,
      received_by: member.id,
    })
    .eq("id", loanId)
    .is("returned_on", null)
    .select("id")
    .maybeSingle();

  if (updateError) {
    console.error("returnLoan update failed", updateError);
    return {
      status: "error",
      message: "Gagal mencatat pengembalian buku. Coba lagi.",
    };
  }
  if (!updated) {
    return {
      status: "error",
      message: "Status peminjaman sudah berubah. Muat ulang halaman.",
    };
  }

  revalidatePath("/logbook");

  return {
    status: "ok",
    message: "Buku ditandai dikembalikan.",
  };
}
