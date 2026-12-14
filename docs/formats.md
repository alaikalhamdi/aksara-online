# Formats

Source formats from the old Google Forms / Sheets system, and how the new app maps them. **Never paste real roster rows or other personal data into this file or anywhere in the repo.**

## Resident roster ("DATA PENGHUNI AMN SBY")

Google Sheet, exported as CSV. One row per resident. A new sheet is made each academic year.

| Column | Example (made up) | Used as |
| --- | --- | --- |
| No | 12 | ignored |
| Nama Lengkap | Budi Santoso | `people.full_name` (ALL-CAPS names are title-cased) |
| Angkatan | 25 | `people.angkatan` (entry year, never changes for a person) |
| Kampus | ITS / UNAIR / UNESA / UPNVJT | `people.kampus` |
| 5 Dijit ID | 25112 | **ignored**: the legacy UID is dropped (decided 2026-12-14) |
| No. HP | | **ignored on purpose** (not imported) |

Identity is **name + angkatan + kampus**. Case, spaces and punctuation in names are ignored when matching, so "M. AULIA" and "M Aulia" are the same person.

Known issue in the 2026/2027 sheet: two people are listed twice (once in ALL CAPS). The sync merges rows with the same identity and reports them.

### Yearly sync

```bash
npm run roster -- "path/to/roster.csv"                 # dry run: new / staying / returning / moving out
npm run roster -- "path/to/roster.csv" --apply         # yearly: the CSV is the complete list of current residents
npm run roster -- "path/to/roster.csv" --add --apply   # mid-year: only add people, nobody moves out
```

- People missing from the new roster get `moved_out_at` set (never deleted; visit history stays). Ex club members with `keeps_access` keep library access.
- People who reappear are re-admitted.
- The run stops (unless `--force`) when a name looks like a spelling change of someone moving out, or when more than 75% of current residents would move out.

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
