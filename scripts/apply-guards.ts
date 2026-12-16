import { config } from "dotenv";
import { applyGuards } from "../src/db/guards";

config({ path: ".env.local" });

applyGuards()
  .then(() => {
    console.log("Guards applied: awaiting_stock, scan_events, append-only ledger.");
    process.exit(0);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
