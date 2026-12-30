# PlaySmart WMS (MVP)

Hebrew-first warehouse system: users, catalog, simulated channels, receiving, locations, pick, pack, handover, returns, counts, promotions, reports, and notices.

This repository is the warehouse only. Pick, pack, stock, orders, and inventory stay here. The demo shop, notice delivery, sales-channel updates, courier labels, MCP, agent runtime, and BI live in separate GitHub repositories and talk to the warehouse over HTTP.

BI, MCP, and agents are outside this MVP. Sales channels and the courier are simulated. Warehouse notices go out by email, Telegram, and WhatsApp, and stay simulated until the notify service has provider secrets. One order ships as one parcel. Data is synthetic.

## Stack

- **App:** Next.js (App Router) + TypeScript + Tailwind
- **DB:** Postgres via Drizzle ORM
- **Auth:** Google sign-in when the Google email matches an active user. Local email sign-in is available only outside production.
- **Host:** Render (see `render.yaml`)
- **Shared HTTP contract:** [`@playsmart/contract`](https://github.com/playsmarttal/contract) (`github:playsmarttal/contract`)

## Related repositories

- Shop: https://github.com/playsmarttal/shop
- Notify: https://github.com/playsmarttal/notify
- Channels: https://github.com/playsmarttal/channels
- Shipping: https://github.com/playsmarttal/shipping
- MCP: https://github.com/playsmarttal/mcp
- Agent: https://github.com/playsmarttal/agent
- BI: https://github.com/playsmarttal/bi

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

3. Clone and start the separate services when you need the shop or sidecars:

```bash
npm run clone:services
npm run dev:services
npm start --prefix .services/shop
```

The shop is at http://localhost:3001/shop. It reads catalog and availability from the warehouse API and posts checkout orders to the warehouse. `/shop` on the warehouse redirects to the shop URL.

## Checks

```bash
npm run clone:services
npm run test:unit
npm run test:scenarios
npm run test:mvp
npm run build
```

CI clones the published service repos, runs the warehouse checks, and blocks deploy when they fail.

## Render

The warehouse is a **Node** web service (see `render.yaml` `runtime: node`). There is **no Dockerfile**. Shop, notify, channels, shipping, MCP, agent, and BI deploy from their own repositories. They share one Postgres until a later database split.

If deploy fails with `failed to read dockerfile: open Dockerfile: no such file or directory`, the service Environment is still **Docker**.

1. Open the service → **Settings**.
2. Set **Environment** to **Node** (not Docker).
3. Clear any **Dockerfile path** field.
4. Confirm **Build Command**: `npm ci && npm run build`
5. Confirm **Start Command**: `npm run start`
6. Confirm **Health Check Path**: `/api/health`

Set these on the warehouse service:

| Variable | Where |
|---|---|
| `DATABASE_URL` | Warehouse Postgres connection string |
| `SERVICE_TOKEN` | Shared secret on every service |
| `SHOP_URL` / `NEXT_PUBLIC_SHOP_URL` | Shop public URL |
| `NOTIFY_URL` / `CHANNELS_URL` / `SHIPPING_URL` | Sidecar URLs |
| `GOOGLE_CLIENT_ID` | Google OAuth client |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client |

Notification provider secrets belong on the notify service only.

Do not set `WMS_ALLOW_HEADER_AUTH` or `WMS_LOCAL_SIGNIN` on Render.

The build only compiles the app. It never opens the database, so a branch or preview build cannot change data.

### Database changes

Run these by hand, from a shell where `DATABASE_URL` points at the intended database:

| Command | What it does |
|---|---|
| `npm run release` | Applies migrations that have not run yet |
| `npm run db:seed-empty` | Adds demo data, only when the database has no users |
| `npm run db:add-admin -- name@example.com "Full name"` | Makes one person an admin. Refuses a disabled user |

When a pull request adds a file under `migrations/`, back up the database and run `npm run release` before the new version goes live. On a paid Render instance, set **Pre-Deploy Command** to `npm run release` instead, and Render runs it before each deploy. Free instances do not support that setting.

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

## Reports (`/reports`) and user activity (`/users/activity`)

- **Reports:** open orders by stage and stock that runs out within 14 days are always "now". Sales, best sellers, unsold stock and commissions follow the chosen period, which includes today.
- **Net sales** are after line and order discounts, without cancelled or returned orders. Commission is a percentage of net sales. The rules are in `src/domain/report.ts`.
- **User activity** is for admins. It reads the action log and the scan log: last sign-in, sign-ins, refused sign-ins, actions and scans per user. A sign-in lasts up to 30 days on a device, so few sign-ins do not mean little work.

## Tables

Every column title sorts the table, and pressing it again turns the order round. The arrow shows only on the active column. Rows per page are kept per screen and per person (`user_details`, migration `008`). The default is set under "ההגדרות שלי".

## Charts and dates

Two typed dates replace the quick periods until they are cleared. Pressing a column of a chart opens it in smaller steps: a week into days, and a day into hours. Best sellers open the product's sales over any period. `GET /api/series` serves these charts, open to the roles of the screen that shows each one.

## Delivery times

"תפעול ורכש" in the insights shows each product's average days from order to first delivery, and every purchase order on its way. A number typed for a product wins over the average, and a date typed for an order wins over the worked-out one. The forecast uses both. It suggests adding units to an order that is already on its way, and warns when the shelf runs out before it arrives.

## Alerts

In settings, an admin adds a recipient: a user, or someone who is not a user, such as a Telegram group. For each one they choose alerts (missing gift, order problem, failed integration, password request) and channels. Only channels that are switched on are offered. A user's addresses come from their details. A different one can be typed for alerts only; without one, alerts follow the user's details when they change. Choices are stored in `notice_people` and `notice_contacts`. Migration `008` moves the old recipient lists there once.

A password request names the person who asked and never holds the link. Only admins can receive it.

Telegram cannot find a person by phone number. "חיבור דרך הבוט" makes a link to the bot of this environment. The person opens it and presses Start, and "בדיקה" fills in their ID.

## Looking through another role

An admin can choose "צפייה בתור תפקיד" in the user menu and use the system with that one role. The server applies it to every request, so screens, data and refusals are the ones that role gets. It can only take rights away. Actions are real and are logged under the admin's own name. It ends with "חזרה לתפקיד שלי", at sign-out, or when the browser closes.

## QA role

`qa` ("בדיקות") opens every working screen and changes nothing: the server refuses every change. Users, settings and policies stay closed, and customer names, phones and addresses are not sent while picking and packing. On staging, give testers "ניהול" instead, so they can test actions. A second role adds that role's actions.

## Documentation

- Product requirements: [PlaySmart WMS System Specification & Requirements](https://docs.google.com/document/d/1cIqZF4VhquM4l6j2inspcZIFCEwqXhlfDP4q4QaLbbY)
- Screen-level implementation notes: [`IMPLEMENTATION.md`](IMPLEMENTATION.md)

The requirements document holds product behavior. Layout, control placement, and one-off interaction details stay in `IMPLEMENTATION.md`.

## Business insights (`/bi`)

One screen, "תובנות", that opens on a view for each role. The server checks the role as well.

| View | Roles | Shows |
|---|---|---|
| Management | admin (can open every view) | Totals, stock to order, channels, influencers, products |
| Marketing | marketing | Influencers, rising and falling products, likely reasons |
| Sales | sales | Channels, rising and falling products, likely reasons |
| Operations and purchasing | ops, operations, purchasing | Stock forecast and suggested orders |

To change who sees what, edit `src/domain/bi-views.ts`.

- **History:** needs at least 8 weeks of orders. Before that, the screen offers made-up sales, clearly labelled. They are generated in memory and never saved.
- **Reasons are guesses** from our own data: season, influencer code, days without stock, price, one large order, new product, or a whole category moving. The system cannot see market trends, competitors or outside advertising, and says so when it finds no reason.
- **Influencers** are matched by coupon code. Cancelled and returned orders do not count. Commission is a percentage of sales after discounts.
- **Forecast:** cancelled orders are ignored; gifts count, because they use stock. Rises before Hanukkah, Purim, Passover, Rosh Hashana and the start of the school year are learned once there are 26 weeks of history, and follow the Hebrew calendar.
- **Limits:** weeks when a product was out of stock look like low demand, delivery time is one value for all suppliers, and only shop catalogue products have a category.

## Sign-in

Google always works. Two more ways can be turned on in settings, and both are off by default:

- **Password** (`login_password`), with a username or email. An admin creates a one-time link for each user, from the users screen. "Forgot password" emails a link, through `/send-private` on the notify service, which saves nothing.
- **Fingerprint or face** (`login_passkey`), using passkeys. Each person adds their own device under "כניסה ואבטחה". Only a public key is stored, never a fingerprint.

Rules: at least 12 characters; 8 wrong tries lock password sign-in for 15 minutes; links are stored as digests and work once (30 minutes by email, 72 hours from an admin); a new password signs out every other device; adding a first password or a device needs a sign-in from the last 15 minutes.

`APP_ORIGIN` sets the address used in links and for fingerprints. Without it, Render's own address is used. Saved fingerprints belong to one address, so after a move to a new domain people add their devices again.
