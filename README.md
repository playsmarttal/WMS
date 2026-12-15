# PlaySmart WMS (PoC)

Hebrew-first warehouse PoC: order → allocate → pick → pack → label.

## Stack

- **App:** Next.js (App Router) + TypeScript + Tailwind
- **DB:** Supabase Postgres via Drizzle ORM
- **Auth (next):** Supabase Auth
- **Host:** Render (see `render.yaml`)
- **Repo:** https://github.com/playsmarttal/WMS

## Local setup

1. Copy env template:

```bash
cp .env.example .env.local
```

2. Fill `.env.local` with Supabase URL, publishable key, pooler `DATABASE_URL`, and service role key (Dashboard → Project Settings → API / Database).

3. Install and run:

```bash
npm install
npm run db:push   # applies PoC schema to Supabase
npm run dev
```

Open http://localhost:3000

## Render

1. New Web Service from this GitHub repo (Blueprint `render.yaml` or manual).
2. Set env vars on the service (Environment tab) — required or the deploy/runtime will fail:

| Variable | Where |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable/anon key |
| `DATABASE_URL` | Supabase **pooler** URL (port 6543) with `?sslmode=require` if not already present |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role / secret key (server only) |

3. Build command: `npm ci && npm run build`
4. Start command: `npx next start -H 0.0.0.0 -p $PORT`
5. Health check path: `/api/health`
6. After first successful deploy, seed demo data once (from this machine or a one-off Render shell):

```bash
npm run db:seed
```

### Common Render failures

- **Missing env vars** — Blueprint `sync: false` does not fill values; set them manually.
- **Wrong Node** — repo pins Node 22 via `.node-version` / `engines`.
- **Health check failing** — start must bind `0.0.0.0` and `$PORT` (see start command above).
- **DB errors at runtime** — use the pooler connection string; append `sslmode=require`.

## PoC scope

In: synthetic Hebrew catalog, simulated channel, pick queue (same-day first), pack verify, stub carrier label, inventory ledger, roles, ops counts.

Out for now: live Bug/Mirakl/carrier, gifts engine, receiving, returns, cycle count.
