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

Production: https://aksara-online.vercel.app (Vercel project `aksara-online`, team "Alaikal's projects", Hobby plan). The function region is pinned to Singapore (`sin1`, next to the database) in [vercel.json](../vercel.json).

**How deploys work.** Vercel's own GitHub integration is *not* used: the Vercel account and the GitHub repo owner are different accounts, so Vercel cannot connect to the repo. Instead, [.github/workflows/deploy.yml](../.github/workflows/deploy.yml) runs the Vercel CLI on every push to `main`; the build runs on Vercel with the environment variables stored in the Vercel project. Results show in the repo's **Actions** tab (✓ / ✗ per commit). To redeploy without a new commit: Actions → Deploy → Run workflow.

**One-time setup** (already done for the current project):

1. Sign in to the Vercel CLI: `npx vercel login`, as the account that owns the project.
2. Link the folder: `npx vercel link --project aksara-online`. It also tries to connect the GitHub repo and fails; that is expected.
3. Add the three variables above for Production and Preview (Vercel dashboard → Project → Settings → Environment Variables, or `npx vercel env add NAME production`). Mark `SUPABASE_SECRET_KEY` as sensitive.
4. Create a token at https://vercel.com/account/tokens (signed in to the same Vercel account) and save it in GitHub: repo → Settings → Secrets and variables → Actions → New repository secret, name `VERCEL_TOKEN`.
5. If the Vercel project is ever recreated or moved to another team, update `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` in the workflow (`.vercel/project.json` after `vercel link` has both).

**If deploys start failing with an auth error,** the token expired or was revoked: create a new one (step 4) and replace the secret.

**Manual deploy from a computer** (fallback): `npx vercel deploy --prod`. This uploads the folder *as it is*, including uncommitted changes, so commit first.

**Rollback:** Vercel dashboard → Project → Deployments → pick an earlier deployment → Promote to Production.

## QR codes

Generate QR codes only once the production URL is final (custom domain or `*.vercel.app`). Point them directly at the form path, e.g. `https://<domain>/absen` and `https://<domain>/absen/petugas`, so a scan opens the form with no extra tap.
