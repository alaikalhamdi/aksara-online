# Roadmap

Each phase ends with something usable. Schema and form fields for Phases 2 to 4 wait until the current Google Forms / Sheets formats are shared; this file does not guess them.

## Phase 0: Foundation ✅

- [x] Next.js 16 app (TypeScript, App Router, Tailwind, ESLint, Cache Components)
- [x] Supabase client helpers (`server`, `client`, `admin`) with lazy env loading
- [x] Base layout: `lang="id"`, system fonts, skip link, focus styles, tap-target and iOS zoom rules
- [x] Placeholder routes: `/berita`, `/absen`, `/absen/petugas`, `/logbook`
- [x] README, CLAUDE.md, docs
- [x] Git repository initialized (first commit pending)

## Phase 1: Access model and data foundation

- [ ] Decide the open questions below (access model first)
- [ ] Receive current form + logbook formats; add them to `docs/formats.md`
- [ ] Create the Supabase project and link Vercel ([setup.md](setup.md))
- [ ] First migration: roster of registered residents, club members, roles; RLS policies
- [ ] Sign-in for club members / admins (if chosen), plus `src/proxy.ts` to refresh sessions
- [ ] Generate database types (`supabase gen types`) into `src/lib/supabase/database.types.ts`

## Phase 2: Absensi pengunjung (`/absen`)

- [ ] Attendance table + migration
- [ ] Form as a Server Action; works without JS; one screen on a phone
- [ ] Clear success / error states, announced to screen readers
- [ ] Printable QR code pointing at the production URL
- [ ] Test on a real low-end Android phone over mobile data

## Phase 3: Absensi petugas (`/absen/petugas`)

- [ ] Shift attendance table + migration
- [ ] Form, same approach as Phase 2
- [ ] View of who is on duty / shift history for club admins

## Phase 4: Logbook peminjaman (`/logbook`)

- [ ] Loans table + migration (fields from the current logbook format)
- [ ] Record a loan, record a return
- [ ] List of open loans, overdue loans highlighted
- [ ] Decide whether a book catalogue table is needed or free-text titles are enough

## Phase 5: Berita (`/berita`)

- [ ] Posts table + migration
- [ ] Public / resident list and detail pages, cached (`use cache`) and revalidated on publish
- [ ] Simple create / edit form for admins

## Phase 6: Migration and launch

- [ ] CSV export of attendance and loans (keeps the spreadsheet workflow possible)
- [ ] Import historical data from the Google Sheets
- [ ] Production deploy, QR codes printed and placed
- [ ] Handover notes for the next club generation

## Open decisions

1. **How are residents identified on the QR forms?** This shapes the whole schema. Options:
   - **Roster lookup (recommended):** residents type an ID (e.g. NIM or room number); the server checks it against a `residents` table that is never readable by the public. No login, fastest on a phone. Risk: someone could enter another resident's ID; acceptable for attendance, and the QR sits inside the library.
   - **Per-resident login** (Supabase Auth, magic link or password): strongest identity, but adds friction to every first visit and needs every resident's email.
   - **Shared code** shown in the library: simplest, but identifies no one.
2. **Club members / functionaries:** same roster approach with a role flag, or a real login? Logbook and news editing should require a login either way (recommended: Supabase Auth for club members only).
3. **Is Berita readable without being a resident?** Public is simpler and cacheable; residents-only needs the access model from (1).
4. **Who maintains the resident roster**, and how often (each semester)? Import from a spreadsheet is likely.
5. **Data retention:** how long attendance and lending records are kept.
