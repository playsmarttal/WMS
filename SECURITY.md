# Security (PoC)

## Current controls

| Control | Behavior |
|---|---|
| Role gates | Mutating APIs require an allowed role (`picker` / `packer` / `ops` / `sales`). |
| Session cookie | `wms_user_email` is signed and **httpOnly** (+ `secure` in production). The server refuses it 12 hours after sign-in. Signing out or deactivating a user ends all their sessions, on every device. |
| Header impersonation | `x-wms-user-email` only when `WMS_ALLOW_HEADER_AUTH=1` (or `NODE_ENV=test`). |
| Optional API token | If `WMS_API_TOKEN` is set, mutating calls need matching `x-wms-api-token`. |
| Input validation | Zod schemas on pick/pack/order/handover/session bodies. |
| Label XSS | Recipient/tracking fields HTML-escaped on `/api/pack/label/[id]`. |
| HTTP headers | `X-Frame-Options`, `nosniff`, CSP, `Referrer-Policy`, `Permissions-Policy`. |

## Not in PoC (later)

- Supabase Auth / real login
- CSRF tokens (same-site cookie + no cross-origin writes assumed)
- Rate limiting / WAF
- Field-level encryption for PII at rest (rely on Supabase)

## Render checklist

1. Keep secrets only in Render env (`DATABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, optional `WMS_API_TOKEN`, and notification provider keys `SMTP_PASS`, `RESEND_API_KEY`, `TELEGRAM_BOT_TOKEN`, `WHATSAPP_TOKEN`).
2. Do **not** set `WMS_ALLOW_HEADER_AUTH=1` in production.
3. Prefer setting `WMS_API_TOKEN` once UI can send it (or keep unset for open PoC demo).
