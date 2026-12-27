# PlaySmart WMS (MVP)

Hebrew-first warehouse system: users, catalog, simulated channels, receiving, locations, pick, pack, handover, returns, counts, promotions, reports, and notices.

BI, MCP, and agents are outside this MVP. Sales channels and the courier are simulated. Warehouse notices go out by email, Telegram, and WhatsApp, and stay simulated until the host has provider secrets. One order ships as one parcel. Data is synthetic.

## Stack

- **App:** Next.js (App Router) + TypeScript + Tailwind
- **DB:** Postgres via Drizzle ORM
- **Auth:** Google sign-in when the Google email matches an active user. Local email sign-in is available only outside production.
- **Host:** Render (see `render.yaml`)

## Local setup

1. Create a local database and copy the env template:

```bash
createdb playsmart_mvp
cp .env.example .env.local
```

2. Install, apply the schema, and seed synthetic data:

```bash
npm install
npm run db:push
npm run db:seed
npm run dev
```

Open http://localhost:3000 and sign in with an active seeded email, for example `tal@playsmart.local`.

The demo shop is a separate app. Start the warehouse, the shop, and the sidecar services:

```bash
npm run dev
npm run dev:shop
npm run dev:services
```

The shop is at http://localhost:3001/shop. It reads catalog and availability from the warehouse API and posts checkout orders to the warehouse. It does not import warehouse domain code.

## Checks

```bash
npm run test:unit
npm run test:scenarios
npm run test:mvp
npm run build
npm run build:shop
```

CI runs the same checks and blocks deploy when they fail.

## Render

Each process is a **Node** web service (see `render.yaml` `runtime: node`). There is **no Dockerfile**. The warehouse, shop, notify, channels, shipping, MCP, agent, and BI services share one Postgres until a later database split.

If deploy fails with `failed to read dockerfile: open Dockerfile: no such file or directory`, the service Environment is still **Docker**.

1. Open the service → **Settings**.
2. Set **Environment** to **Node** (not Docker).
3. Clear any **Dockerfile path** field.
4. Confirm **Build Command**: `npm ci && npm run build`
5. Confirm **Start Command**: `npm run start`
6. Confirm **Health Check Path**: `/api/health`

Set these on the service:

| Variable | Where |
|---|---|
| `DATABASE_URL` | Same Postgres connection string on warehouse, notify, channels, shipping, and BI |
| `SERVICE_TOKEN` | Shared secret on every service |
| `WAREHOUSE_URL` | Warehouse public URL, on shop and MCP |
| `SHOP_URL` / `NEXT_PUBLIC_SHOP_URL` | Shop public URL, on the warehouse |
| `NOTIFY_URL` / `CHANNELS_URL` / `SHIPPING_URL` | Sidecar URLs, on the warehouse |
| `MCP_URL` | MCP URL, on the agent runtime |
| `GOOGLE_CLIENT_ID` | Google OAuth client, warehouse only |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client, warehouse only |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | Optional live email, notify service only |
| `RESEND_API_KEY` | Optional live email when SMTP is unset, notify service only |
| `TELEGRAM_BOT_TOKEN` | Optional live Telegram bot, notify service only |
| `WHATSAPP_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` | Optional live WhatsApp Cloud API, notify service only |

Do not set `WMS_ALLOW_HEADER_AUTH` or `WMS_LOCAL_SIGNIN` on Render.

Seed demo data once after the first deploy:

```bash
npm run db:seed
```

The build also runs `scripts/seed-storefront.mjs`, which adds any missing demo-shop products and opening stock on an existing database.

## MVP scope

The MVP keeps the PoC floor flow and adds the client warehouse path:

- Admin user management, role screens, and Google sign-in against an active user
- Product create, edit, import, and stock age
- Simulated channel orders, idempotent external id, and channel updates for on-hand and tracking
- Order desk cancel and edit rules, including operations approval after picking starts
- Purchase orders, receiving with a location scan, damaged quantity, and putaway
- Location create and stock moves
- Courier label, or packing slip and store manifest for store-run and self-pickup
- Unpack and relabel, handover scan, returns, cycle count, and reasoned adjustments
- Item history, policies, gift rules, commission report, guessed reports, and email, Telegram, and WhatsApp notices
- Offline scan outbox from the PoC, using any working scanner, printer, and screen

Guessed reports stay in place until the Storeman report list arrives.

## Documentation

- Product requirements: [PlaySmart WMS System Specification & Requirements](https://docs.google.com/document/d/1cIqZF4VhquM4l6j2inspcZIFCEwqXhlfDP4q4QaLbbY)
- Screen-level implementation notes: [`IMPLEMENTATION.md`](IMPLEMENTATION.md)

The requirements document holds product behavior. Layout, control placement, and one-off interaction details stay in `IMPLEMENTATION.md`.
