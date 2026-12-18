# Self-hosted Supabase (Docker Compose)

Trimmed self-hosted Supabase stack for **Aksara Garuda Online** running on this machine.

## Included services (7 containers)

- `db` (`supabase/postgres:17.6.1.136`) — Postgres 17 bound to `127.0.0.1:5432`
- `api-gw` (`envoyproxy/envoy:v1.39.6`) — API gateway on port `8000` (supports `sb_publishable_` / `sb_secret_` opaque keys)
- `auth` (`supabase/gotrue:v2.199.0`) — Email + Password auth for `/admin`
- `rest` (`postgrest/postgrest:v14.18`) — Data API (`public` schema)
- `storage` (`supabase/storage-api:v1.98.7`) — File-backed storage for private `shift-photos` bucket (image transformation disabled)
- `meta` (`supabase/postgres-meta:v0.100.1`) — Postgres metadata service for Studio
- `studio` (`supabase/studio`) — Web admin UI at `http://localhost:8000`

## Excluded services

To keep memory and CPU usage minimal, unused Supabase components were omitted:

- `analytics` (Logflare) & `vector` (log collection)
- `realtime`
- `functions` (Edge Runtime)
- `imgproxy` (image transformation)
- `supavisor` (connection pooler — Postgres is connected directly)

## Commands

Run inside `supabase/self-hosted/`:

```bash
# Start all containers
docker compose up -d

# Check status / logs
docker compose ps
docker compose logs -f

# Stop (keeps database and storage volumes)
docker compose down
```

## Studio access

- URL: `http://localhost:8000`
- Credentials: `DASHBOARD_USERNAME` and `DASHBOARD_PASSWORD` in `supabase/self-hosted/.env` (gitignored).

## First-time setup (already done if migrated)

```bash
cp .env.example .env
sh utils/generate-keys.sh --update-env
sh utils/add-new-auth-keys.sh --update-env
docker compose up -d
```
