# Formats

Source formats from the old Google Forms / Sheets system, and how the new app maps them. **Never paste real roster rows or other personal data into this file or anywhere in the repo.**

## Resident roster ("DATA PENGHUNI AMN SBY" & Official Dorm Excel Exports)

Google Sheet or official AMN Surabaya Excel workbook, exported as CSV (`,`, `;`, or tab-delimited, including Excel `sep=;` headers and multiline column headers). One row per resident.

### Accepted formats and column aliases

1. **Legacy sheet (`DATA PENGHUNI AMN SBY`)**: `Nama Lengkap`, `Angkatan` (2 digits), `Kampus` (`ITS` / `UNAIR` / `UNESA` / `UPNVJT`), plus ignored `No`, `5 Dijit ID`, `No. HP`.
2. **Official dorm Excel (`DATA MENTAH (FINAL)`, `DATA MENTAH BATCH 1/2`, `All Data reguler`, `All Data Proaktif`)**:
   - **Name**: `Nama Lengkap` or `Nama` (`people.full_name`; ALL-CAPS names are title-cased; invisible Unicode formatting characters are stripped).
   - **Campus**: `Kampus`, `Universitas`, `Universitas diterima di AMN pada hasil Pengumuman`, `Perguruan Tinggi`, `Asal Kampus`, or fallback `Kode Kampus` (`02`/`2` → `ITS`, `03`/`3` → `UNAIR`, `38` → `UNESA`, `63` → `UPNVJT`). Full university names (e.g. `Institut Teknologi Sepuluh Nopember`, `Universitas Airlangga`, `Universitas Negeri Surabaya`, `UPN Veteran Jawa Timur`, `Universitas Pembangunan Nasional "Veteran" Jawa Timur`) are automatically normalized to `ITS`, `UNAIR`, `UNESA`, `UPNVJT`.
   - **Angkatan**: `Angkatan`, `Tahun Masuk`, `Thn Masuk`, or first 2 digits of `NIMP` / `NIMP AMN SBY` (`people.angkatan`; accepts 2-digit like `26` or 4-digit like `2026`). For single-cohort sheets without any angkatan column (such as `DATA MENTAH (FINAL)`), the admin specifies the cohort year in `/admin/roster` (or `--angkatan 26` in the CLI).
   - **Status (optional)**: `Status Penghuni` / `Status`. When present and non-empty, only `AKTIF` rows are imported; non-`AKTIF` rows are skipped and reported in CSV notes. Blank status cells are treated as active.
   - **WhatsApp (optional)**: `Nomor WhatsApp` / `Nomor Whatsapp Aktif` / `WhatsApp` (or fallback `No. HP` / `Nomor Telfon Aktif` when WhatsApp is blank/absent). Stored in `people.whatsapp` as digits-only international format (e.g. `6281234567890`) for overdue loan reminders on `/logbook` and `/admin`, and never exposed on `/absen`. Existing numbers in the database are never overwritten when an uploaded CSV has no phone/WhatsApp column.
   - **Ignored on purpose**: `No.`, `Jenis Kelamin`, `Agama`, `Alamat Email`, `NIK`, `NISN`, `Prodi`, `Fakultas`, `Alamat`, `5 Dijit ID`, parent fields, etc.

| Column / Alias | Example (made up) | Used as |
| --- | --- | --- |
| Nama Lengkap / Nama | Budi Santoso | `people.full_name` (ALL-CAPS names are title-cased) |
| Angkatan / Tahun Masuk / NIMP | `26` / `2026` / `260102199` | `people.angkatan` (entry year, never changes for a person) |
| Kampus / Universitas / Kode Kampus | `Institut Teknologi Sepuluh Nopember` / `ITS` / `02` | `people.kampus` (normalized to `ITS`, `UNAIR`, `UNESA`, `UPNVJT`) |
| Status Penghuni / Status | `AKTIF` | Optional filter: non-empty values other than `AKTIF` are skipped |
| Nomor WhatsApp / No. HP | `6281234567890` / `0812-3456-7890` | `people.whatsapp` (optional, normalized digits for overdue loan reminders; never exposed on `/absen`) |
| All other columns | email, NIK, IDs, address | **ignored on purpose** (never stored) |

Identity is **name + angkatan + kampus**. Case, spaces and punctuation in names are ignored when matching, so "M. AULIA" and "M Aulia" are the same person.

Known issue in the 2026/2027 sheet: two people are listed twice (once in ALL CAPS). The sync merges rows with the same identity and reports them.

### Sync modes (`/admin/roster` & CLI)

```bash
npm run roster -- "path/to/roster.csv"                                  # dry run
npm run roster -- "path/to/roster.csv" --apply                          # full yearly sync (all cohorts)
npm run roster -- "path/to/roster.csv" --per-angkatan --angkatan 26 --apply  # single-cohort sync
npm run roster -- "path/to/roster.csv" --add --apply                    # mid-year: add/re-admit only
```

- **Full sync (`sync`)**: CSV is the complete list of current residents across all cohorts. Active residents missing from the CSV get `moved_out_at` set.
- **Per-angkatan sync (`sync_angkatan`)**: CSV is the complete list for the cohort(s) present in the CSV (e.g. an official `Akt 26` Excel export). Only active residents of those cohorts missing from the CSV get `moved_out_at` set; other cohorts are untouched.
- **Add only (`add`)**: only adds new residents or re-admits returning ones; nobody gets `moved_out_at` set.
- Residents are never deleted, so visit and loan history stays intact. Ex club members with `keeps_access` keep library access.
- Safety stops: interactive typo resolution when a name looks like a spelling change of someone moving out, and a confirmation check when >75% of active residents in scope would move out.

## Absensi pengunjung (visitor attendance)

Old Google Form "ABSENSI PENGUNJUNG PERPUS GARUDA AMN SBY":

| Old field | New app |
| --- | --- |
| Email (Google account) | Dropped |
| UID PERPUS (looked up by the resident in the public roster sheet) | Dropped. The resident searches their name once; the phone remembers them (httpOnly cookie, ~1 semester) |
| JAM DATANG (typed by the resident) | `visits.arrived_at`, set by the server |
| TUJUAN KUNJUNGAN (checkboxes + Other) | `visits.purposes` (codes) + `visits.purpose_other` |

Purpose codes: `membaca` (Membaca buku), `belajar` (Belajar / mengerjakan tugas / persiapan ujian), `pinjam_kembali` (Meminjam / mengembalikan buku), `komputer` (Menggunakan fasilitas komputer), `lainnya` (Lainnya + free text).

No check-out time is recorded (decided 2026-12-14).

## Absensi petugas ("ABSEN JAGA")

Temporary Google Form made by the 2026/2027 club generation. Description: members who don't check in are not counted.

| Old field | Notes |
| --- | --- |
| Google account (email, name, photo) | Recorded automatically by Google Forms |
| Nama (text, required) | Free text |
| SHIFT (radio, required) | SHIFT 1 / SHIFT 2 / SHIFT 3 |
| BUKTI JAGA DAN AUDIT (file upload, required) | Photo(s) of the library as proof of the shift; up to 5 files, max 10 MB each |

### Shifts

| Shift | Time (WIB) |
| --- | --- |
| Shift I | 09.00 – 13.00 |
| Shift II | 13.00 – 17.00 |
| Shift III | 17.00 – 21.00 |

On weekdays, Shift I and II are covered by dorm administrators and mentors, so club shifts then are optional.

### Shift schedule ("Jadwal Shift Jaga Perpus 2026/2027")

Google Sheet grid: rows = days (Senin–Minggu, 2 slots per day), columns = Shift I–III, cells = member nicknames (made-up example: "budi", "Citra_X"). Note on the sheet: "Per orang 1 shift" (each person takes one shift a week). A guideline, not enforced by the system. A shift can have several people.

The schedule is a plan, not a rule: members swap shifts, cover for others, or help while visiting. Attendance must accept any member on any shift.

### What attendance is used for (2026-12-14)

Measuring member performance: picking staff of the month, and finding members who neglect their shifts.

### Proof photos (2026-12-14)

At least two kinds, both required:

1. **Kondisi perpustakaan**: the state of the library at the end of the shift.
2. **Audit buku**: proof of the book audit done during the shift (checking which books to keep and which to rotate out for newer, more relevant ones).

Members usually fill in the form close to or after the end of their shift, so there is no hard time restriction.

## Club members ("NAMA" list)

Google Sheet with one column, NAMA: full names, often shortened or misspelled compared with the roster (made-up examples: "Budi S." for "Budi Santoso", "Citra Dewy" for "Citra Dewi"). A second column "RAPAT" is a leftover and is ignored.

Checked 2026-12-14 against the roster: 23 members → 13 exact name matches, 6 clear partial matches (abbreviated last names), 4 with typos that need a human to confirm. Exact matching is not enough: linking members to residents must be a pick-from-roster step with suggestions, done once by a pengurus.

The shift schedule uses nicknames that often can't be derived from the full name, so a member needs a `panggilan` (nickname) field.

## Logbook peminjaman ("Perbaikan Logbook", tab Logbook2026)

Google Sheet, one row per borrowed book (several rows when one person borrows several books on the same day). Filled in by the petugas on duty; borrowers never touch it. Other tabs: Database, Dashboard (locked), weekly tabs ("WEEK 1 (1-7 NOV 24)").

| Column | Example (made up) | Reading |
| --- | --- | --- |
| Column 1 | 09/12/2026 | Loan date |
| UID | 25112 | Borrower's legacy UID; sometimes a phone number (628…) when the borrower has no UID |
| NAMA PEMINJAM | Budi Santoso / "❌ UID Tidak Dikenal" | Looked up from UID; fails for unknown UIDs (and for some valid ones) |
| NO. PANGGIL BUKU | 813/Abc/L-1 | Call number: Dewey class / first 3 letters of author / first letter of title, optional copy suffix (-1, -2) |
| JUDUL BUKU | (title) | Free text |
| KATEGORI BUKU | Kesusastraan | Matches the Dewey hundreds of the call number (see below) |
| STATUS PERPANJANG | ☑ | Loan extended |
| JATUH TEMPO PADA | 16/12/2026 | Due date: loan date + 7 days, + 14 days when extended |
| TANGGAL KEMBALI | 14/12/2026 | Return date, empty while borrowed |
| STATUS BUKU | SEDANG DIPINJAM | Derived: SEDANG DIPINJAM (out, not due), TERLAMBAT (out, past due), SELESAI (returned on time), DIKEMBALIKAN TELAT (returned late) |
| KETERANGAN TAMBAHAN | "a.n. Budi", "Citra akt 25" | Free notes; mostly the real borrower's name when the UID lookup failed, sometimes non-residents (e.g. dorm staff) |
| BULAN, MINGGU KE | Desember, Minggu 2 | Derived from the loan date, for reports |

The library follows the Dewey Decimal Classification. The category comes from the first digit of the call number:

| Call number | Kategori |
| --- | --- |
| 0xx | Ilmu Komputer & Karya Umum |
| 1xx | Filsafat & Psikologi |
| 2xx | Agama |
| 3xx | Ilmu-ilmu Sosial |
| 4xx | Bahasa |
| 5xx | Sains, Ilmu Pengetahuan |
| 6xx | Teknologi & Ilmu Terapan |
| 7xx | Kesenian & Rekreasi |
| 8xx | Kesusastraan |
| 9xx | Sejarah & Geografi |

Titles are typed by hand (there is no book catalogue). Copy suffixes (-1, -2) mark physical copies of the same title.

Observations: status, category, month and week can all be computed instead of typed. The real problem is borrower identity: on the Dashboard, 144 of 334 loans (43%) show "UID Tidak Dikenal". 112 of 334 (34%) were returned late.

### Tab "Database" (borrower lookup)

UID lookup table: No, Nama Lengkap, Angkatan/Jabatan, Kampus/Instansi, 5 Dijit ID, No. HP (incomplete). Dorm staff and mentors (pegawai) are also allowed to borrow: they were entered with their phone number in place of a UID and a nickname as the name. The new system identifies them by name like residents, so phone numbers are not needed.

### Tab "Dashboard"

Pivot tables and charts: loans per category, loans per borrower, loans per status, filterable by month.

### Decisions (2026-12-14)

- The new system starts fresh; the old logbook is kept as an archive, not imported.
- Borrowing limit and late-return consequences: to be confirmed by the club.
