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

1. New Web Service from this GitHub repo (Blueprint or manual).
2. Set env vars (do not commit them):

| Variable | Where |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable/anon key |
| `DATABASE_URL` | Supabase **pooler** connection string (port 6543) |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role (server only) |

3. Build: `npm ci && npm run build` · Start: `npm run start`
4. Health check: `/api/health`

## PoC scope

In: synthetic Hebrew catalog, simulated channel, pick queue (same-day first), pack verify, stub carrier label, inventory ledger, roles, ops counts.

Out for now: live Bug/Mirakl/carrier, gifts engine, receiving, returns, cycle count.
