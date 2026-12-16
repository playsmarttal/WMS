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

Matches [spec PoC Acceptance](https://docs.google.com/document/d/1cIqZF4VhquM4l6j2inspcZIFCEwqXhlfDP4q4QaLbbY):

In: Hebrew RTL + externalized UI strings (`src/i18n/he.ts`), simulated order entry (idempotent external id, source recorded at entry) + allocation (awaiting stock, same-day then earliest), pick (basket, scan identifies the line, location scan then product scan, short/wrong scan/cancel), pack (verify, notes, box suggest, stub carrier label, one simulated carrier failure that leaves the order in packing), handover, append-only inventory ledger + stock age, roles (including admin) + failed-login audit, ops dashboard (status counts, on-hold release / explain / cancel, order source for ops and marketing), assumptions register (`ASSUMPTIONS.md`), go/no-go (`GO-NO-GO.md`), browser IndexedDB catalog cache + scan outbox (plus last-basket in `localStorage`).

Recorded on purpose, and not rolled back to the v0.1 document:

- Scan times stay in the database. The ops screen does not show the count, median, or 95th percentile.
- The audit table shows date `DD/MM/YY` and time `HH:MM` in Asia/Jerusalem.
- The CEO and the developer can undo a reversible audit row. The original row stays, and the reversal is its own row.
- A pick scan selects the open line. The picker does not tap the line first.
- The back control stays the plain arrow.

On an existing database, run `npm run db:guard` once after deploy so `awaiting_stock`, `scan_events`, and the ledger trigger exist.

Out (later phases): live Bug/Mirakl/carrier/email, gift *rules* engine, receiving/putaway UI, returns, cycle count, purchasing, Supabase Auth login, influencer commissions.

## Tests & security

```bash
npm run test:unit        # fast, no DB
npm run test:scenarios   # against DATABASE_URL
npm test                 # both
```

CI on the default branch runs both via `.github/workflows/poc.yml`:

```yaml
name: PoC
on:
  push:
    branches: [main]
  pull_request:
jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16
        env:
          POSTGRES_PASSWORD: postgres
          POSTGRES_DB: wms
        ports: ["5432:5432"]
        options: >-
          --health-cmd "pg_isready -U postgres"
          --health-interval 5s
          --health-timeout 5s
          --health-retries 10
    env:
      DATABASE_URL: postgres://postgres:postgres@localhost:5432/wms
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run test:unit
      - run: npx drizzle-kit push --force
      - run: npm run db:seed
      - run: npm run test:scenarios
```

See `SECURITY.md` for PoC auth, headers, XSS, and optional `WMS_API_TOKEN`.
