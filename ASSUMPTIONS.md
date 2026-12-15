# PoC assumptions register

Source: [System Specification Requirements v0.1](https://docs.google.com/document/d/1cIqZF4VhquM4l6j2inspcZIFCEwqXhlfDP4q4QaLbbY).  
Stakeholders should confirm or correct each item.

| ID | Assumption |
|----|------------|
| A1 | Phase‑1 done bar = PoC Acceptance section (not full Storman parity). |
| A2 | All channel/carrier/email integrations are simulated adapters. |
| A3 | ORD-11: allocate reserves stock; shortage → `on_hold`. |
| A4 | Short pick: mark line short; pick may complete; order → `on_hold` (not pack). |
| A5 | Cancel during pick: release allocations, restock via adjustment, order → `cancelled`. |
| A6 | Gift stock checked at ingest/allocate and pick start. Gift *rules* engine is post-PoC. |
| A7 | Box suggestion = smallest seeded box by volume; optional for packer. |
| A8 | Carrier stub: `PS-SIM-*` tracking + HTML label; handover scan → `handed_to_carrier`. |
| A9 | PoC uses cookie session switcher (`wms_user_email`, httpOnly). Header impersonation only if `WMS_ALLOW_HEADER_AUTH=1`. Optional `WMS_API_TOKEN`. Not Supabase Auth yet. |
| A10 | Open questions (gift OOS ship-without, commission, multi-parcel, lot/serial, ORD-7) remain open. |
| A11 | Receiving, cycle count, returns, purchasing, influencer CRM = later phases. |
| A12 | On-hand stock = inventory ledger (+to −from); reservations reduce availability. |
| A13 | Browser IndexedDB caches catalog (TTL) and a scan outbox for flaky Wi‑Fi; `clientScanId` keeps replay idempotent. Queue/task/stock stay server-authoritative. Last basket barcode is `localStorage`. |

Also mirrored in-app at `/assumptions`.
