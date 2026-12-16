// Visit purposes from the original Google Form. Codes must match the check
// constraint on visits.purposes in supabase/migrations.
export const PURPOSES = [
  { code: "membaca", label: "Membaca buku" },
  { code: "belajar", label: "Belajar / mengerjakan tugas / persiapan ujian" },
  { code: "pinjam_kembali", label: "Meminjam / mengembalikan buku" },
  { code: "komputer", label: "Menggunakan fasilitas komputer" },
  { code: "lainnya", label: "Lainnya" },
] as const;

export type PurposeCode = (typeof PURPOSES)[number]["code"];

export const PURPOSE_CODES: readonly string[] = PURPOSES.map((p) => p.code);

export const PURPOSE_SHORT_LABELS: Readonly<Record<PurposeCode, string>> = {
  membaca: "Membaca",
  belajar: "Belajar",
  pinjam_kembali: "Pinjam / Kembali",
  komputer: "Komputer",
  lainnya: "Lainnya",
};

export const OTHER_MAX_LENGTH = 200;

/** Who can check in at /absen. Staff (pegawai) may only borrow books, not check in (decided 2026-12-14). */
export const VISITOR_KINDS = ["penghuni"] as const;
