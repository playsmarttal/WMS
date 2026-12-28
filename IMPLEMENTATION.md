# Implementation backlog

Working notes for the current UI and defect pass. This file is the implementation record so the requirements document does not have to be re-read for screen-level work.

The source requirements remain in [PlaySmart WMS System Specification & Requirements](https://docs.google.com/document/d/1cIqZF4VhquM4l6j2inspcZIFCEwqXhlfDP4q4QaLbbY). Only product behavior belongs there. Layout, control placement, and one-off interaction details stay here.

The product-level items from this pass are written into that document as USR-11 to USR-13, SYS-1, SYS-3, PRD-6, PAK-1, PAK-15, HLD-1, PRM-23, NFR-14, and the matching Interface, Style Guide, Policies, PoC Acceptance, and MVP Acceptance text.

A later spec cleanup kept Open Questions as the decision source, restored QA2 and QA3, pointed stale requirement IDs at the current rows, and filled the empty Workflow, Acronyms, and acceptance gaps. Screen-level notes stay in this file.

## What belongs in the requirements document

These items change product behavior, access, or recorded warehouse rules:

| Item | Why it is a requirement |
|---|---|
| Brand mark opens the home screen | Home is the starting point after login (Interface: Home Screen). |
| Home sits at the top of navigation; categories open as folders of allowed views | USR-10 / style guide: the sidebar shows only the screens the role may use. |
| User card opens a settings menu; logout is an action inside that menu | Session handling, not a one-click sign-out. |
| Settings are stored as key/value pairs and shown as named, described controls | Interface: Settings. Keys stay internal. |
| Policies have a name and a description of the warehouse rule | SYS-1 and the Policies tab. Keys stay internal. |
| Item history shows the product lifecycle | HIS-3. |
| Packing can open a basket and reach the pack task | PAK-1. A hang after **פתח אריזה** is a defect against that requirement. |
| Product list supports multi-field filters | Same filtering idea as ORD-5, applied to products. |
| Create/edit forms use in-app overlays | NFR-14. |

## What stays in this implementation record

These items are screen layout, copy, or control behavior. They are too granular for the requirements document:

- Move **הזמנות אחרונות** on **סקירה תפעולית** into the right-hand column under **קצב הטיפול במחסן**.
- Throughput chart resolution presets: 0.5, 1, 2, 4 in hours and in days.
- Clicking **ברקוד סלסלה** on the pack station selects the current text.
- Restyle loading and waiting states to the current cards, type, and tokens.
- Pack station: orders higher on the screen; basket scan as a bottom action like picking; remove unused space.
- Product create is a button that opens an overlay with the full product form.
- Putaway (**אחסון סחורה**) and the other console forms that currently sit on the page move into overlays.
- Promotions tables must not show raw ids under **משימה**.
- **הסבר** on a held order: keep it. Release and cancel already ask for a reason, but **הסבר** writes a note and leaves the order on hold.

## Answers recorded during this pass

- `commissionValue` on the promotions screen is the influencer commission **percentage**. Seeded rows use `10`, meaning 10%. The commission report currently totals revenue minus discount and does not multiply by this percentage.
- **הסבר** is not redundant. **שחרור לאריזה** and **בטל הזמנה** change the order. **הסבר** only records the note in the audit log.

## Status

| ID | Change | Status |
|---|---|---|
| I-1 | PlaySmart mark navigates home | done |
| I-2 | Recent orders under throughput on the ops board | done |
| I-3 | Keep hold **הסבר**; clarify that it does not change status | done |
| I-4 | Throughput resolution presets in hours and days | done |
| I-5 | Pack basket field selects all text on click | done |
| I-6 | Pack **פתח אריזה** must open the task instead of hanging | done |
| I-7 | Restyle loading and waiting screens | done |
| I-8 | Redesign pack station layout | done |
| I-9 | Home at the top of navigation | done |
| I-10 | Category folders with the views inside | done |
| I-11 | Product create/edit overlay | done |
| I-12 | Product multi-field filters | done |
| I-13 | Overlay forms on putaway and other console views | done |
| I-14 | Human-readable promotions tables | done |
| I-15 | Label `commissionValue` as a percentage | done |
| I-16 | User menu with logout | done |
| I-17 | Settings as described controls, including theme | done |
| I-18 | Policies as named, described rules | done |
| I-19 | Item history shows lifecycle rows | done |
| I-20 | Notices send through email, Telegram, and WhatsApp adapters | done |
