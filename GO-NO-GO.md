# PoC go / no-go

Recommendation: **go to Phase 2 (validation)**. Do not cut over from Storman.

The PoC shows that one in-house app can take a simulated paid order through reservation, location-then-product pick, pack, a stub label, and handover, on synthetic Hebrew data. It does not show that the floor can leave Storman.

## What worked

- Same-day orders sort first. A pick cannot start without a basket.
- Shortage does not reserve stock. The order waits in awaiting stock. Same-day, then the earlier order, takes the last unit.
- A pick asks for the location scan, then the product. A repeat of the same scan does not double-count. A short pick sends the order to operations instead of packing.
- Packing checks each scan, prints a stub label, can reprint it, and a handover scan finishes the order.
- Picker, packer, ops, and admin are enforced on the APIs. A failed login is written to the audit log.
- The ledger is append-only in the database. Reported on-hand is computed from it.

## What was hard

- The first build treated a shortage as on hold, the same status as a short pick. Those are different queues, and the acceptance test needs both.
- Reservation has to be one database transaction. Two orders for the last unit were able to both succeed when the check and the write were separate.
- The pick screen showed the location but accepted a product scan immediately. The floor sequence is location, then product.

## What Storman does that this PoC skips

Receiving and putaway, returns, cycle count, purchasing, real website / Bug / Mirakl connectors, a named carrier, tax invoices, and influencer coupon reports. Those are the parity list, not the proof this phase asked for.

## Measured results

Scan handling time is stored per successful scan and shown on the ops screen as a count, a median, and a 95th percentile. There is no 100-order floor run yet, so those numbers are not a baseline for the performance target. Run a shift of synthetic orders and read `/ops` before treating the figure as the NFR-9 baseline.

Automated tests for allocation, pick, pack, and the ledger run in CI on every change to the default branch.

## Still open before anyone calls this production

QA1 (who owns the catalog), QA6 (who clears a short pick), QA8 (which carrier), QA10 (whether an ERP exists), and QA12 (production hosting and auth). Domain error text is still mixed Hebrew and English. That is a POC1 miss to finish in validation, not a reason to keep building later-phase modules first.
