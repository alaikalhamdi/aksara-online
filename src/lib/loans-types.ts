export const LOAN_BORROWER_KINDS = ["penghuni", "pegawai"] as const;

export const LOAN_DAYS = 7;
export const EXTEND_DAYS = 7;

export const CALL_NUMBER_MAX_LENGTH = 40;
export const TITLE_MAX_LENGTH = 300;
export const NOTE_MAX_LENGTH = 300;
export const CALL_NUMBER_RE = /^[0-9]{3}/;

export const DEWEY_CATEGORIES: Readonly<Record<number, string>> = {
  0: "Ilmu Komputer & Karya Umum",
  1: "Filsafat & Psikologi",
  2: "Agama",
  3: "Ilmu-ilmu Sosial",
  4: "Bahasa",
  5: "Sains, Ilmu Pengetahuan",
  6: "Teknologi & Ilmu Terapan",
  7: "Kesenian & Rekreasi",
  8: "Kesusastraan",
  9: "Sejarah & Geografi",
};

export function getDeweyCategory(
  callNumberOrClass: string | number,
): string | null {
  if (typeof callNumberOrClass === "number") {
    return DEWEY_CATEGORIES[callNumberOrClass] ?? null;
  }
  const trimmed = callNumberOrClass.trim();
  if (!CALL_NUMBER_RE.test(trimmed)) return null;
  return DEWEY_CATEGORIES[Number(trimmed[0])] ?? null;
}

export function addCalendarDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

export function calendarDaysBetween(
  fromIsoDate: string,
  toIsoDate: string,
): number {
  const [fy, fm, fd] = fromIsoDate.split("-").map(Number);
  const [ty, tm, td] = toIsoDate.split("-").map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / 86_400_000);
}

const shortWibDateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function formatShortWibDate(isoDate: string): string {
  return shortWibDateFormatter.format(new Date(`${isoDate}T12:00:00+07:00`));
}

export type LoanStatus =
  | "dipinjam"
  | "terlambat"
  | "selesai"
  | "dikembalikan_telat";

export function deriveLoanStatus(
  loan: { due_on: string; returned_on: string | null },
  todayWib: string,
): { status: LoanStatus; label: string; daysOverdue: number } {
  if (loan.returned_on === null) {
    const daysOverdue = calendarDaysBetween(loan.due_on, todayWib);
    if (daysOverdue > 0) {
      return { status: "terlambat", label: "Terlambat", daysOverdue };
    }
    return { status: "dipinjam", label: "Sedang dipinjam", daysOverdue: 0 };
  }

  const daysLate = calendarDaysBetween(loan.due_on, loan.returned_on);
  if (daysLate > 0) {
    return {
      status: "dikembalikan_telat",
      label: "Dikembalikan telat",
      daysOverdue: daysLate,
    };
  }
  return { status: "selesai", label: "Selesai", daysOverdue: 0 };
}

export type LoanRecord = {
  id: number;
  person_id: string;
  borrower: {
    id: string;
    kind: "penghuni" | "pegawai";
    full_name: string;
    angkatan: number | null;
    kampus: string | null;
    jabatan: string | null;
    whatsapp: string | null;
  };
  call_number: string;
  title: string;
  dewey_class: number;
  borrowed_on: string;
  due_on: string;
  extended_at: string | null;
  returned_on: string | null;
  note: string | null;
  lent_by_name: string;
  received_by_name: string | null;
};

export function buildLoanWhatsappUrl(params: {
  whatsapp: string;
  borrowerName: string;
  bookTitle: string;
  dueOnLabel: string;
  daysOverdue: number;
}): string {
  const text =
    params.daysOverdue > 0
      ? `Halo ${params.borrowerName}, ini pengingat dari Perpustakaan Aksara Garuda AMN Surabaya. Buku "${params.bookTitle}" yang dipinjam telah melewati jatuh tempo (${params.dueOnLabel}, terlambat ${params.daysOverdue} hari). Mohon segera dikembalikan atau konfirmasi perpanjangan ke petugas perpustakaan. Terima kasih.`
      : `Halo ${params.borrowerName}, ini pesan dari Perpustakaan Aksara Garuda AMN Surabaya terkait peminjaman buku "${params.bookTitle}" (jatuh tempo ${params.dueOnLabel}). Terima kasih.`;

  return `https://wa.me/${params.whatsapp}?text=${encodeURIComponent(text)}`;
}

export function filterLoans(
  loans: readonly LoanRecord[],
  query: string,
): LoanRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...loans];

  return loans.filter(
    (loan) =>
      loan.borrower.full_name.toLowerCase().includes(q) ||
      loan.title.toLowerCase().includes(q) ||
      loan.call_number.toLowerCase().includes(q) ||
      (loan.note ?? "").toLowerCase().includes(q),
  );
}
