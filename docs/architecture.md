# Architecture

## Overview

```
Phone (QR scan) ──► Vercel (Next.js 16) ──► Supabase (Postgres + Auth)
                     Server Components         RLS on every table
                     Server Actions            migrations in supabase/migrations
```

The browser talks to Next.js; Next.js talks to Supabase. Pages render on the server and send HTML first, so a form is usable as soon as the HTML arrives, even on a slow connection.

## Rendering: Cache Components

`cacheComponents: true` is on (Next.js 16 default for new apps).

- Everything that does not depend on the request is **prerendered into a static shell** and served from Vercel's edge cache.
- Anything that reads the request (`cookies()`, `headers()`, `searchParams`) or uncached data must be inside `<Suspense>`; it **streams in** after the shell. Outside a boundary this is a build error.
- Data that is the same for everyone (e.g. published news) uses `'use cache'` with `cacheTag`, and is revalidated when it changes (`revalidateTag` / `updateTag` in the Server Action that writes it).

Read `node_modules/next/dist/docs/app/getting-started/caching.md` and `.../guides/authentication-with-cache-components.md` before building auth-dependent pages.

## Forms: Server Actions + progressive enhancement

Attendance and logbook forms are plain `<form action={serverAction}>`:

1. Works before JavaScript loads; JS only improves it (pending state, inline errors via `useActionState`).
2. Validation happens in the Server Action. HTML attributes (`required`, `inputmode`, `pattern`, `autocomplete`) give fast client feedback for free.
3. The action writes to Supabase and returns a result the page shows, with the status region marked `role="status"` / `aria-live`.

## Supabase clients (`src/lib/supabase/`)

| File | Key | RLS | Where |
| --- | --- | --- | --- |
| `server.ts` | publishable + visitor's session cookie | applies | Server Components, Server Actions, Route Handlers |
| `client.ts` | publishable | applies | Client Components (avoid unless needed) |
| `admin.ts` | secret | **bypassed** | Server Actions / Route Handlers only, after validating input |

Env vars are read lazily (`src/lib/env.ts`), so `next build` does not need them.

### Why an admin client exists

Residents never sign in: they pick their name, and a cookie remembers them. Anonymous visitors must never be able to read the list of people or anyone's attendance, so every table has RLS on with no policies. Server code decides who may do what (the visitor cookie for /absen, the signed-in club member for everything else) and then uses the admin client. The secret key never reaches the browser.

### Club member sign-in

Access is split between `anggota` (shift check-ins and lending) and `pengurus` (`/admin`):

- **`anggota` (`/absen/petugas`, `/logbook`):** Enter the shared `PETUGAS_ACCESS_CODE` once, then pick their name from the active `club_members` list. Both the gate and the chosen `club_members.id` are stored in an HMAC-signed `httpOnly` cookie (`ag_petugas`, ~1 semester), checked through `src/lib/petugas.ts`. Rotating `PETUGAS_ACCESS_CODE` invalidates all existing cookies.
- **`pengurus` (`/admin`):** Sign in with Supabase Auth (Email + Password), linked via `club_members.user_id`. The very first pengurus is bootstrapped once via `npm run pengurus -- "<email>"`, after which pengurus add members and activate/reset new pengurus login accounts directly in `/admin/anggota` using one-time temporary passwords (and change their own password in `/admin/akun`). Google OAuth can still be layered on later if desired. Keeping member resolution behind `getPetugasSession()` in `src/lib/petugas.ts` lets us switch `anggota` to Supabase Auth later without changing the form pages.

### Photo uploads

Server Actions accept at most 1 MB and Vercel functions about 4.5 MB, so shift photos never pass through them. The page compresses each photo in the browser (~300 KB), asks the server for a one-time signed upload URL per file, uploads straight to the private `shift-photos` bucket, then submits the check-in with the file paths. This page needs JavaScript; members use their own phones.

### Sessions and Proxy

`src/proxy.ts` refreshes the Supabase Auth session cookie on each `/admin/*` request using the `@supabase/ssr` cookie pattern, limited by `matcher: ["/admin/:path*"]` so QR form pages (`/absen`, `/absen/petugas`, `/logbook`) stay fast and never touch Supabase Auth.

## Database

- Schema lives in `supabase/migrations/` as SQL, applied with the Supabase connector or CLI after the user has reviewed it. The dashboard is for viewing, not for schema changes.
- Every table: `enable row level security` with no policies, and `revoke all ... from anon, authenticated`. Access control lives in server code. Also `grant select, insert, update, delete ... to service_role` (and `usage, select` on its sequences): this project does not grant service_role access to new tables automatically, so without it the server gets "permission denied".
- Timestamps are `timestamptz`, stored in UTC; display in `Asia/Jakarta` (adjust if the dorm is elsewhere).

## Hosting

- Vercel, connected to the Git repository: preview deploys per branch, production from `main`.
- Env vars set in Vercel project settings (see [setup.md](setup.md)).
- Pick the Vercel function region closest to the Supabase project region to keep round trips short.
