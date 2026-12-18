import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { memberGreetingName } from "@/lib/petugas-types";
import { calendarDaysBetween, type LoanRecord } from "@/lib/loans-types";

const LOAN_SELECT =
  "id, person_id, call_number, title, dewey_class, borrowed_on, due_on, extended_at, returned_on, note, " +
  "borrower:people!person_id(id, kind, full_name, angkatan, kampus, jabatan, whatsapp), " +
  "lender:club_members!lent_by(id, people(full_name, nickname)), " +
  "receiver:club_members!received_by(id, people(full_name, nickname))";

type RawBorrower = {
  id: string;
  kind: string;
  full_name: string;
  angkatan: number | null;
  kampus: string | null;
  jabatan: string | null;
  whatsapp: string | null;
};

type RawPersonName = {
  full_name: string;
  nickname: string | null;
};

type RawMemberRef = {
  id: string;
  people: RawPersonName | RawPersonName[] | null;
};

type RawLoanRow = {
  id: number;
  person_id: string;
  call_number: string;
  title: string;
  dewey_class: number;
  borrowed_on: string;
  due_on: string;
  extended_at: string | null;
  returned_on: string | null;
  note: string | null;
  borrower: RawBorrower | RawBorrower[] | null;
  lender: RawMemberRef | RawMemberRef[] | null;
  receiver: RawMemberRef | RawMemberRef[] | null;
};

function unwrapOne<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function extractMemberName(
  ref: RawMemberRef | RawMemberRef[] | null | undefined,
): string | null {
  const member = unwrapOne(ref);
  if (!member) return null;
  const person = unwrapOne(member.people);
  return person ? memberGreetingName(person) : null;
}

function toLoanRecord(row: RawLoanRow): LoanRecord | null {
  const borrower = unwrapOne(row.borrower);
  if (!borrower) return null;

  return {
    id: row.id,
    person_id: row.person_id,
    borrower: {
      id: borrower.id,
      kind: borrower.kind === "pegawai" ? "pegawai" : "penghuni",
      full_name: borrower.full_name,
      angkatan: borrower.angkatan,
      kampus: borrower.kampus,
      jabatan: borrower.jabatan,
      whatsapp: borrower.whatsapp ?? null,
    },
    call_number: row.call_number,
    title: row.title,
    dewey_class: row.dewey_class,
    borrowed_on: row.borrowed_on,
    due_on: row.due_on,
    extended_at: row.extended_at,
    returned_on: row.returned_on,
    note: row.note,
    lent_by_name: extractMemberName(row.lender) ?? "Petugas",
    received_by_name: extractMemberName(row.receiver),
  };
}

function mapLoanRows(rows: unknown[] | null): LoanRecord[] {
  const result: LoanRecord[] = [];
  for (const row of (rows ?? []) as RawLoanRow[]) {
    const loan = toLoanRecord(row);
    if (loan) result.push(loan);
  }
  return result;
}

export async function listOpenLoans(): Promise<LoanRecord[]> {
  const { data, error } = await createAdminClient()
    .from("loans")
    .select(LOAN_SELECT)
    .is("returned_on", null)
    .order("due_on", { ascending: true })
    .order("id", { ascending: false })
    .limit(500);

  if (error) {
    throw new Error(`Open loans lookup failed: ${error.message}`);
  }
  return mapLoanRows(data);
}

export async function listRecentReturnedLoans(
  limit: number = 30,
): Promise<LoanRecord[]> {
  const { data, error } = await createAdminClient()
    .from("loans")
    .select(LOAN_SELECT)
    .not("returned_on", "is", null)
    .order("returned_on", { ascending: false })
    .order("updated_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Returned loans lookup failed: ${error.message}`);
  }
  return mapLoanRows(data);
}

export async function getBorrowerOpenLoanSummary(
  personId: string,
  todayWib: string,
): Promise<{ openCount: number; overdueCount: number }> {
  const { data, error } = await createAdminClient()
    .from("loans")
    .select("due_on")
    .eq("person_id", personId)
    .is("returned_on", null);

  if (error) {
    throw new Error(`Borrower loan summary failed: ${error.message}`);
  }

  let openCount = 0;
  let overdueCount = 0;
  for (const row of data ?? []) {
    openCount += 1;
    if (calendarDaysBetween(row.due_on, todayWib) > 0) {
      overdueCount += 1;
    }
  }
  return { openCount, overdueCount };
}
