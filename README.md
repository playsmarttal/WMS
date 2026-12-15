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

This app is a **Node** web service (see `render.yaml` `runtime: node`). There is **no Dockerfile**.

### Critical dashboard setting (fixes `open Dockerfile: no such file`)

If deploy fails with `failed to read dockerfile: open Dockerfile: no such file or directory`, the service Environment is still **Docker**. `render.yaml` alone does not override an existing Docker service.

1. Open the service → **Settings**.
2. Set **Environment** to **Node** (not Docker).
3. Clear any **Dockerfile path** field (leave empty).
4. Confirm **Build Command**: `npm ci && npm run build`
5. Confirm **Start Command**: `npm run start` (binds `0.0.0.0` and `$PORT` via `package.json`)
6. Confirm **Health Check Path**: `/api/health`
7. **Manual Deploy** → deploy the latest `main`.

### Create or sync the service

1. New Web Service from this GitHub repo (Blueprint `render.yaml` or manual Node).
2. Set env vars on the service (Environment tab) — required or the deploy/runtime will fail:

| Variable | Where |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable/anon key |
| `DATABASE_URL` | Supabase **pooler** URL (port 6543) with `?sslmode=require` if not already present |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role / secret key (server only) |

3. After first successful deploy, seed demo data once (from this machine or a one-off Render shell):

```bash
npm run db:seed
```

### Common Render failures

- **Docker / missing Dockerfile** — dashboard Environment must be **Node**; clear Dockerfile path (see above).
- **Missing env vars** — Blueprint `sync: false` does not fill values; set them manually.
- **Wrong Node** — repo pins Node 22 via `.node-version` / `engines` / `NODE_VERSION`.
- **Health check failing** — start must bind `0.0.0.0` and `$PORT` (`npm run start`).
- **DB errors at runtime** — use the pooler connection string; append `sslmode=require`.

## PoC scope

In: synthetic Hebrew catalog, simulated channel, pick queue (same-day first), pack verify, stub carrier label, inventory ledger, roles, ops counts.

Out for now: live Bug/Mirakl/carrier, gifts engine, receiving, returns, cycle count.
