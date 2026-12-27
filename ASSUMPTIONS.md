# PoC assumptions register

Source: [System Specification Requirements v0.1](https://docs.google.com/document/d/1cIqZF4VhquM4l6j2inspcZIFCEwqXhlfDP4q4QaLbbY).  
Each row has an owner and a status (`open`, `confirmed`, `corrected`) and points at an open-question id. Stakeholders should confirm or correct the open rows.

| ID | Owner | Status | Question | Assumption |
|----|-------|--------|----------|------------|
| A1 | Tal | open | QA1 | The warehouse system is the stock and location master for the PoC. Catalog and price ownership stays on QA1. |
| A2 | Tal | open | QA7 | The PoC channel is a simulated website adapter. Re-sending the same external order id returns the original order. |
| A3 | Ofir | corrected | QA4 | Full reservation moves the order to waiting for picking. A shortage moves it to awaiting stock and reserves nothing. |
| A4 | Ofir | open | QA5 | Last units go to same-day first, then the earlier order. The other order stays awaiting stock. |
| A5 | Ofir | open | QA6 | Short pick records the scanned quantity as found and writes the missing quantity on the ledger without moving stock. The order goes on hold. Operations can explain it, release a finished short pick to packing, or cancel and restock. Who may do that in production stays open. |
| A6 | Tal | open | QA8 | Carrier is simulated (`PS-SIM-*` plus an HTML label). A failed call leaves the order in packing with no label and no stock change. Retry creates one label. |
| A7 | Tal | open | QA9 | No personal customer data. Product and coupon records may be imported without customer details. |
| A8 | Ofir | open | QB1 | Cancel during pick releases the reservation and restocks scanned units. Cancel after handover is out of the PoC. |
| A9 | Tal | open | QA12 | Cookie session switcher. Failed logins are audited. Supabase Auth waits until after the go/no-go. |
| A10 | Ofir | open | QB2 | One parcel per order. Multi-parcel stays open. |
| A11 | Tal | open | QA10 | Receiving, returns, cycle count, purchasing, and influencer commissions are later phases. |
| A12 | Ofir | open | QA11 | On-hand stock is the append-only ledger. Reservations reduce availability. The database rejects ledger updates and deletes. |

Kept in this file. It is not a screen in the app.
