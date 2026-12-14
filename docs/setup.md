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

1. Push the repository to GitHub (or GitLab / Bitbucket).
2. Import it at https://vercel.com/new. Framework preset: Next.js; no build settings to change.
3. Project Settings → Environment Variables: add the three variables above for Production and Preview.
4. Project Settings → Functions: set the region to match the Supabase region (e.g. `sin1` for Singapore).
5. Deploy. Every push to `main` deploys production; other branches get preview URLs.

## QR codes

Generate QR codes only once the production URL is final (custom domain or `*.vercel.app`). Point them directly at the form path, e.g. `https://<domain>/absen` and `https://<domain>/absen/petugas`, so a scan opens the form with no extra tap.
