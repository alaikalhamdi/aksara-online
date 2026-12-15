@AGENTS.md

# Aksara Garuda Online

Library hub for Perpustakaan Aksara Garuda (Asrama Mahasiswa Nusantara). Registered residents only. Replaces a Google Sheets + Forms system. Read [README.md](README.md) for the overview and [docs/roadmap.md](docs/roadmap.md) for the current phase before starting work.

## Commands

- `npm run dev`: dev server
- `npm run check`: lint + typecheck + build. Run it before calling any task done.
- `npm run typecheck`: `next typegen && tsc --noEmit` (`LayoutProps`/`PageProps` globals come from typegen)

## Stack facts that differ from older Next.js

- Next.js 16.5. Read `node_modules/next/dist/docs/` before using an API you are unsure of.
- `cacheComponents: true`. Anything that reads `cookies()`, `headers()`, `searchParams` or uncached data must sit inside `<Suspense>`, or the build fails. Static parts prerender into the shell.
- With `partialPrefetching: true`, `cookies()` resolves during runtime prefetch prerendering, so call `await io()` (`next/cache`) before helpers that read `Date.now()`/`new Date()` (already handled in `src/lib/supabase/server.ts` and `src/lib/petugas.ts`).
- Middleware is called **Proxy** (`src/proxy.ts`). It refreshes the Supabase session on `/admin/:path*` only.
- `cookies()`, `headers()`, `params` and `searchParams` are async.

## Priorities (in this order)

1. Speed and performance: small JS, Server Components by default, no client libraries without a clear need.
2. Responsiveness: phone first. Forms are opened by scanning a QR code.
3. Simplicity: plain UI, few dependencies, no UI kit, no web fonts, no animation libraries. Visual direction (colors, buttons instead of text links, layout) is in [DESIGN.md](DESIGN.md).
4. Accessibility: semantic HTML, labels on every input, visible focus, 44px tap targets, WCAG AA contrast.

## Rules

- **UI text is Bahasa Indonesia**; code, comments and docs are English. `<html lang="id">`.
- **Forms post through Server Actions** and must work before JS loads (progressive enhancement). Validate on the server; HTML attributes (`required`, `inputmode`, `autocomplete`) for the client.
- **Personal data** (attendance, lending): RLS enabled on every table, no anonymous `select` policies on these tables.
- **Roster / real data**: never copy the resident CSV or real names into the repo (docs, seeds, tests). Use made-up examples. `*.csv` is gitignored.
- **People (`public.people`) are keyed by uuid.** `kind` is `penghuni` (resident; identity = name + angkatan + kampus; managed by the roster sync) or `pegawai` (staff/mentor; identity = name; added by pengurus). The legacy 5-digit UID is dropped. Never delete people: leaving sets `moved_out_at`. Access = `moved_out_at is null or keeps_access`. Use `src/lib/people.ts` for lookups.
- **Dates and times are WIB (Asia/Jakarta).** Store instants as `timestamptz`; store calendar days (shift_date, borrowed_on, due_on) as `date` computed in WIB on the server.
- **Derived values are computed, not stored:** loan status, book category (from the Dewey call number), late check-ins, month/week.
- **Uploads (shift photos)** go straight from the phone to the private `shift-photos` bucket via server-issued signed upload URLs; Server Actions only record paths (they accept at most 1 MB).
- `src/lib/roster.ts` is run directly by Node (scripts/): keep it free of Next.js imports and `@/` paths.
- **Secrets**: `SUPABASE_SECRET_KEY` is server-only and bypasses RLS. Use it only via `src/lib/supabase/admin.ts`, only in Server Actions / Route Handlers after validating input. Never prefix a secret with `NEXT_PUBLIC_`.
- **Schema changes** go in `supabase/migrations/*.sql`, committed. Never change the schema only in the dashboard.
- **Review before applying to Supabase.** Before running any migration or schema-changing SQL on the hosted project (Supabase connector or CLI), show the user the schema it creates or changes: tables, columns with types and defaults, constraints, indexes, RLS/grants, and the full SQL. Then wait for their explicit approval. Approval covers that migration only.
- Don't invent form fields or table columns. The form and logbook formats come from the existing Google Forms; ask if they are not in `docs/`.
- Use the Supabase clients in `src/lib/supabase/`; don't create clients ad hoc.
- Update `docs/roadmap.md` when a phase item is done or a decision is made.

More detail: [docs/architecture.md](docs/architecture.md), [docs/conventions.md](docs/conventions.md), [docs/setup.md](docs/setup.md).
