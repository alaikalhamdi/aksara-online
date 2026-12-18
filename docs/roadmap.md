# Roadmap

Each phase ends with something usable. Schema and form fields for the petugas form and the logbook wait until their current Google Forms / Sheets formats are shared; this file does not guess them.

## Phase 0: Foundation ✅

- [x] Next.js 16 app (TypeScript, App Router, Tailwind, ESLint, Cache Components)
- [x] Supabase client helpers (`server`, `client`, `admin`) with lazy env loading
- [x] Base layout: `lang="id"`, system fonts, skip link, focus styles, tap-target and iOS zoom rules
- [x] Placeholder routes: `/berita`, `/absen`, `/absen/petugas`, `/logbook`
- [x] README, CLAUDE.md, docs
- [x] Git repository, pushed to GitHub (private)

## Phase 1: Access model and data foundation

- [x] Access model for residents decided: name search + remembered phone (see Decisions)
- [x] Visitor form + roster formats recorded in [formats.md](formats.md)
- [x] Hosted Supabase project created (`aksara-online`, Singapore)
- [x] Full schema written as 4 migrations: people + visits, club members + admin log, shifts + photos, loans
- [x] Migrations reviewed and applied to the hosted project (2026-12-14); public key verified to have no access; server key granted access (migration 5)
- [x] Email + Password auth enabled in Supabase Auth for `pengurus` (`/admin/login`, `src/proxy.ts`), plus one-time bootstrap CLI (`npm run pengurus`) and active `club_members` seeded (23 members)
- [x] Roster sync script (yearly sync, mid-year add, dry-run report, safety stops)
- [x] Roster imported into the hosted project (2026-12-14, 449 residents)
- [x] Petugas form + logbook formats; add them to [formats.md](formats.md)
- [ ] Generate database types (`supabase gen types`) into `src/lib/supabase/database.types.ts`

## Phase 2: Absensi pengunjung (`/absen`)

- [x] `visits` table + migration
- [x] Name search (GET form) → pick name (Server Action, sets cookie) → tick purposes → submit; works without JS
- [x] Arrival time set by the server; re-scans within 10 minutes don't double-count
- [x] Success / error states announced to screen readers
- [x] Tested end to end against the hosted project (2026-12-14), at phone width and without JS: search, pick, validation, record, 10-minute duplicate, Ganti nama, not found, moved-out resident. Ticked purposes are kept after a validation error
- [ ] Rate limiting on name search (if abuse shows up)
- [x] Printable QR code pointing at the production URL (`/admin/qr`: direct static SVG + printable posters, no third-party redirect)
- [ ] Test on a real low-end Android phone over mobile data

## Phase 3: Pengurus (club-run administration) and handover

Goal: each new generation of Aksara Garuda can run the system from the website alone, without help from previous members and without touching code, the terminal or the Supabase dashboard. See [admin.md](admin.md) for the full proposal.

- [ ] Accounts owned by the club, not a person: GitHub organization, Supabase organization and Vercel team under a club-owned Google account; at least 2 current pengurus as owners
- [x] `club_members` table + Email/Password sign-in for `pengurus` (Supabase Auth) + `src/proxy.ts` session refresh on `/admin/:path*`
- [x] `/admin` home: what needs attention (open/overdue loans, pengurus count, unlinked pengurus accounts), summary counts, and recent `admin_log`
- [x] Roster page (`/admin/roster`): upload the yearly CSV in the browser → preview (new / staying / moving out / interactive typo resolution) → confirm (2026-12-16). Same logic as `npm run roster`
- [x] Residents page (`/admin/penghuni`): search, add, edit, mark moved out / re-admit, toggle "keeps access"
- [x] People page (`/admin/pegawai`): add / edit / deactivate staff (pegawai)
- [x] Club members page (`/admin/anggota`): add from people, set role and nickname, activate/reset pengurus login accounts, end/reactivate membership (members keep access automatically)
- [ ] Shift schedule page: edit the weekly grid per semester
- [x] Admin statistics split into pages (2026-12-16): `/admin` shows a short summary with "Lebih lanjut" buttons to `/admin/kunjungan`, `/admin/logbook`, `/admin/absensi` and `/admin/aktivitas`; ranges 1 hari / 7 hari / 30 hari / Semester / Semua via `?range=`
- [ ] Visits page: CSV export (the today / date range view is `/admin/kunjungan`)
- [ ] "Serah terima" (handover) page: a yearly checklist inside the app, with links to each step
- [x] Guard rails: cannot remove or demote the last pengurus; every admin change logged (`admin_log`)
- [x] Short help text on every admin page, in Bahasa Indonesia

## Phase 4: Absensi petugas (`/absen/petugas`)

- [x] Shift attendance tables + migration (`shift_schedule`, `shift_checkins`, `shift_photos`, private `shift-photos` bucket)
- [x] Form at `/absen/petugas` using the shared `Kode Petugas` gate (`src/lib/petugas.ts`), compressed photo uploads via signed URLs, and 1–3 photos each for `kondisi` + `audit`
- [x] Set `PETUGAS_ACCESS_CODE` locally, populate `club_members` (23 members), and verify `/absen/petugas` end to end against Supabase (2026-12-15)
- [x] Who is on duty / shift history in `/admin` (`/admin/absensi`: today's check-ins, per-member recap, recent check-ins)

## Phase 5: Logbook peminjaman (`/logbook`)

- [x] Loans table + migration (`loans`, Dewey class generated from call number)
- [x] Record a loan, extend (+7 days once), and record a return (`/logbook` using the shared `Kode Petugas` gate; supports both `penghuni` and `pegawai`)
- [x] List of open loans with overdue loans highlighted, plus search filter and recent returned history
- [x] Decide whether a book catalogue table is needed or free-text titles are enough (decided 2026-12-14: free-text titles + Dewey call numbers)
- [ ] Optional borrowing limits / overdue blocks once confirmed by the club

## Phase 6: Berita (`/berita`)

- [ ] Posts table + migration
- [ ] List and detail pages, cached (`use cache`) and revalidated on publish
- [ ] Create / edit form in `/admin`

## Phase 7: Launch

- [x] Vercel project created and deployed (2026-12-14): https://aksara-online.vercel.app, region `sin1`, deploys on push through Vercel's GitHub integration. Repo moved to `alaikalyuan/aksara-online` (public) so the repo and Vercel share one account
- [ ] Move the Vercel project to a club-owned team; production domain
- [ ] Import historical data from the Google Sheets (if wanted)
- [ ] QR codes printed and placed
- [ ] First handover rehearsal: a club member who did not build the system runs the yearly checklist alone

## Decisions

- **2026-12-16: Optional `people.whatsapp` for overdue book reminders.** Stored as digits-only international format (e.g. `6281234567890`) via roster CSV import (`Nomor WhatsApp` / fallback `No. HP`) or manual edit in `/admin/penghuni` and `/admin/pegawai`. Used only by signed-in petugas (`/logbook`) and pengurus (`/admin`, `/admin/logbook`) to open pre-filled `https://wa.me/...` reminder links; never selected or exposed on public `/absen`.
- **2026-12-15: Visual direction in [DESIGN.md](../DESIGN.md).** Cream page (`#FCE6C1`), plum accent (`#75212E`), system serif headings, no blue text links (every link is styled as a button), light theme only. Applied to every page.
- **2026-12-15: `pengurus` sign in to `/admin` with Email + Password (Supabase Auth).** `src/proxy.ts` refreshes sessions only on `/admin/:path*`, keeping QR routes fast. During handover, existing pengurus create and link new pengurus accounts directly in `/admin/anggota` with a one-time temporary password (zero extra schema migration and no external SMTP setup; users change their password in `/admin/akun`). Google sign-in can still be layered onto the same `club_members.user_id` later if wanted.
- **2026-12-15: Split petugas access (`anggota` vs `pengurus`).** Club members (`anggota`) unlock `/absen/petugas` and `/logbook` with a shared club passcode (`PETUGAS_ACCESS_CODE`) and pick their name from the active `club_members` dropdown, stored in an HMAC-signed `httpOnly` cookie (`ag_petugas` via `src/lib/petugas.ts`). Real Supabase Auth (Google or email) is reserved for `pengurus` in `/admin` (Phase 3), and can later replace the cookie inside `getPetugasSession()` if wanted.
- **2026-12-14: Repo public, owned by the same account as Vercel.** The original owner account cannot run GitHub Actions (billing lock), and Vercel's Hobby plan only connects repos of its own account, so the repo moved to `alaikalyuan/aksara-online` and deploys through Vercel's GitHub integration. The full history was checked for keys and personal data before making it public. Long-term: move both to a club-owned account.

- **2026-12-14: Residents identify by name.** On the first visit a resident searches their name (min. 3 letters, max. 6 results showing name, kampus, angkatan) and taps it; an httpOnly cookie remembers the resident on that phone for ~1 semester. Later visits: tick purpose, submit. Anyone could still pick another person's name, as before; the QR is inside the library and petugas can see the day's visitors.
- **2026-12-14: The legacy 5-digit UID is dropped.** 49 residents had none and 12 numbers were shared. Identity is name + angkatan + kampus; rows have an internal uuid.
- **2026-12-14: Yearly turnover via roster sync.** The yearly roster CSV is the list of current residents. People missing from it are marked moved out (never deleted). Moved-out residents lose access, except ex club members (`keeps_access`).
- **2026-12-14: No check-out time** on visitor attendance.
- **2026-12-14: Staff and mentors (pegawai) can borrow books** alongside residents. They are added by pengurus (not by the roster sync) and found by name like residents.
- **2026-12-14: Staff (pegawai) can only borrow.** They do not check in at `/absen` and are not shown in its name search.
- **2026-12-14: No hard limits on the shift schedule.** Several people per shift; "1 shift per person" is a guideline only.
- **2026-12-14: Loans record the petugas** who lent (`lent_by`) and received (`received_by`) each book, automatically.
- **2026-12-14: Fresh start.** The old logbook and attendance sheets stay as archives; nothing is imported.
- **2026-12-14: Book categories come from the Dewey call number** (first digit); titles are typed. No book catalogue for now.
- **2026-12-14: Shift proof photos go to Supabase Storage** (private bucket, compressed on the phone).
- **2026-12-14: The system must be run by the club without its builders.** Admin tasks live in the website (`/admin`), and accounts belong to the club (Phase 3).

## Open decisions

The full checklist for the club and the pengasuh, in Bahasa Indonesia, is in [to-confirm.md](to-confirm.md).

1. **Optional future upgrade to Google sign-in:** `pengurus` now use Supabase Email + Password in `/admin` and `anggota` use `Kode Petugas` (`PETUGAS_ACCESS_CODE`) for `/absen/petugas` and `/logbook`. Google sign-in can be added later if the club prefers OAuth.
2. **Is Berita readable without being a resident?** Public is simpler and cacheable.
3. **Data retention:** how long attendance and lending records are kept, when moved-out residents' data is removed, and how long shift photos are kept.
4. **Borrowing limit:** maximum books out per person; can someone with an overdue book borrow more? (Club to confirm.)
5. **Late returns:** any consequence or reminder? (Club to confirm.)
