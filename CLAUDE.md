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
- Middleware is called **Proxy** (`src/proxy.ts`). There is none yet.
- `cookies()`, `headers()`, `params` and `searchParams` are async.

## Priorities (in this order)

1. Speed and performance: small JS, Server Components by default, no client libraries without a clear need.
2. Responsiveness: phone first. Forms are opened by scanning a QR code.
3. Simplicity: plain UI, few dependencies, no UI kit, no web fonts, no animation libraries.
4. Accessibility: semantic HTML, labels on every input, visible focus, 44px tap targets, WCAG AA contrast.

## Rules

- **UI text is Bahasa Indonesia**; code, comments and docs are English. `<html lang="id">`.
- **Forms post through Server Actions** and must work before JS loads (progressive enhancement). Validate on the server; HTML attributes (`required`, `inputmode`, `autocomplete`) for the client.
- **Personal data** (attendance, lending): RLS enabled on every table, no anonymous `select` policies on these tables.
- **Secrets**: `SUPABASE_SECRET_KEY` is server-only and bypasses RLS. Use it only via `src/lib/supabase/admin.ts`, only in Server Actions / Route Handlers after validating input. Never prefix a secret with `NEXT_PUBLIC_`.
- **Schema changes** go in `supabase/migrations/*.sql`, committed. Never change the schema only in the dashboard.
- Don't invent form fields or table columns. The form and logbook formats come from the existing Google Forms; ask if they are not in `docs/`.
- Use the Supabase clients in `src/lib/supabase/`; don't create clients ad hoc.
- Update `docs/roadmap.md` when a phase item is done or a decision is made.

More detail: [docs/architecture.md](docs/architecture.md), [docs/conventions.md](docs/conventions.md), [docs/setup.md](docs/setup.md).
