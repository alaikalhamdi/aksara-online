# Setup

## Local

1. Install Node.js 20.9+ and run `npm install`.
2. `cp .env.example .env.local` (PowerShell: `Copy-Item .env.example .env.local`).
3. Fill in the values from the Supabase project (below).
4. `npm run dev` and open http://localhost:3000. To test on a phone on the same Wi-Fi, open `http://<your-computer-ip>:3000`.

## Local database (recommended for development)

Needs Docker Desktop running. The first start downloads the Supabase images (a few GB).

```bash
npx supabase start      # starts Postgres, API, Studio; applies supabase/migrations
npx supabase status -o env   # prints the local URL and keys
```

Put the local `API_URL`, `PUBLISHABLE_KEY` and `SECRET_KEY` values into `.env.local` as `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY`, then import the roster:

```bash
npm run roster -- "path/to/roster.csv" --apply
```

`npx supabase db reset` wipes the local database and re-applies all migrations. `npx supabase stop` shuts it down. Local Studio (table viewer) runs at http://localhost:54323.

## Hosted Supabase

1. Create a project at https://supabase.com/dashboard. Choose the region closest to the dorm (e.g. Singapore, `ap-southeast-1`, for Indonesia).
2. In the project dashboard, open the API keys settings and copy the **Project URL**, the **publishable** key and a **secret** key into `.env.local`. (If the dashboard shows the older `anon` / `service_role` keys instead, they fill the same two roles.)
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY` (server only, never share or commit)
   - Also set `PETUGAS_ACCESS_CODE` in `.env.local` (server only) to the shared club passcode used to unlock `/absen/petugas` and `/logbook`.
3. Install the Supabase CLI (`npx supabase --help` works without a global install), then link the project:
   ```bash
   npx supabase login
   npx supabase init        # only once; creates supabase/config.toml
   npx supabase link --project-ref <project-ref>
   ```
4. Schema changes:
   ```bash
   npx supabase migration new <description>   # write SQL in the new file
   npx supabase db push                        # apply to the linked project
   npx supabase gen types typescript --linked > src/lib/supabase/database.types.ts
   ```

## Vercel

Production: https://aksara-online.vercel.app (Vercel project `aksara-online`, team "Alaikal's projects", Hobby plan). The function region is pinned to Singapore (`sin1`, next to the database) in [vercel.json](../vercel.json).

**How deploys work.** The GitHub repo (`alaikalyuan/aksara-online`, public) is connected to the Vercel project through Vercel's GitHub integration. Every push to `main` deploys production; pushes to other branches and pull requests get preview URLs (previews require signing in to Vercel). Build status shows on each commit in GitHub and in the Vercel dashboard.

The repo and the Vercel project must belong to the same person (or, later, the same club-owned account): Vercel's Hobby plan only connects repos the Vercel account's GitHub user can install its app on. Other people push as repo collaborators.

**One-time setup** (already done for the current project):

1. Create the Vercel project from the repo (vercel.com/new), or connect an existing project: Project → Settings → Git → Connect Git Repository.
2. Add the variables above (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and `PETUGAS_ACCESS_CODE`) for Production and Preview (Project → Settings → Environment Variables). Mark `SUPABASE_SECRET_KEY` and `PETUGAS_ACCESS_CODE` as sensitive.
3. The region comes from `vercel.json`; no setting needed.

**Manual deploy from a computer** (fallback): `npx vercel deploy --prod`. This uploads the folder *as it is*, including uncommitted changes, so commit first.

**Rollback:** Vercel dashboard → Project → Deployments → pick an earlier deployment → Promote to Production.

## QR codes

Generate QR codes only once the production URL is final (custom domain or `*.vercel.app`). Point them directly at the form path, e.g. `https://<domain>/absen` and `https://<domain>/absen/petugas`, so a scan opens the form with no extra tap.
