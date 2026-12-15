# Aksara Garuda Online

Online hub for **Perpustakaan Aksara Garuda**, the library of Asrama Mahasiswa Nusantara. The library is open to registered residents only; no outside guests.

It replaces the Google Sheets + Google Forms system inherited from earlier club generations.

## Features (planned)

| Route | Feature | Who uses it |
| --- | --- | --- |
| `/berita` | News feed about the library | Residents |
| `/absen` | Visitor attendance form, opened from a QR code on a phone | Residents visiting the library |
| `/absen/petugas` | Shift attendance form, opened the same way | Aksara Garuda club members on duty |
| `/logbook` | Book lending logbook | Club members on duty |
| `/admin` | Administration panel (members, residents, staff) | Club officers (`pengurus`) |

Status of each phase is tracked in [docs/roadmap.md](docs/roadmap.md).

## Priorities

In order: **speed and performance, responsiveness (phone first), simplicity, accessibility.** The site should be plain and fast, not flashy. Most visits come from a phone scanning a QR code, often on a slow connection.

## Tech stack

- [Next.js](https://nextjs.org) 16 (App Router, TypeScript, Cache Components enabled)
- [Supabase](https://supabase.com) (Postgres + Auth, Row Level Security)
- [Vercel](https://vercel.com) for hosting
- Tailwind CSS 4 for styling, system fonts only

## Getting started

Requirements: Node.js 20.9 or newer, npm.

```bash
npm install
cp .env.example .env.local   # then fill in the Supabase values
npm run dev                  # http://localhost:3000
```

The app builds and the placeholder pages run without `.env.local`. Anything that talks to Supabase needs it. Setting up the Supabase project and Vercel is described in [docs/setup.md](docs/setup.md).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types, then `tsc --noEmit` |
| `npm run check` | lint + typecheck + build; run before every commit |
| `npm run roster -- "<roster.csv>" [--add] [--apply]` | Sync the resident roster (dry run without `--apply`); see [docs/formats.md](docs/formats.md) |
| `npm run pengurus -- "<email>" [--person-id=<uuid>]` | Create & link the first pengurus login account in Supabase Auth |

## Documentation

- [docs/roadmap.md](docs/roadmap.md): phases, what is done, open decisions
- [docs/architecture.md](docs/architecture.md): how the app is put together and why
- [docs/conventions.md](docs/conventions.md): coding, UI, accessibility and performance rules
- [docs/setup.md](docs/setup.md): Supabase, Vercel and local environment setup
- [docs/formats.md](docs/formats.md): old form / sheet formats and how they map to the database
- [docs/admin.md](docs/admin.md): how the club runs the system without its builders
- [docs/to-confirm.md](docs/to-confirm.md): open questions for the club and pengasuh (Bahasa Indonesia)
- [CLAUDE.md](CLAUDE.md): instructions for AI coding agents working in this repo

## Project structure

```
src/
  app/                 routes (App Router); one folder per page
  components/          shared UI components
  lib/
    env.ts             lazy environment variable access
    roster.ts          roster CSV parsing + yearly sync planning (shared with scripts/)
    people.ts          name search / lookup of residents and staff
    supabase/          Supabase clients: server, client (browser), admin (secret key)
scripts/               Node scripts (roster sync)
supabase/
  config.jsonc         local Supabase stack config
  migrations/          SQL migrations (schema + RLS policies), committed to git
docs/                  project documentation
```
