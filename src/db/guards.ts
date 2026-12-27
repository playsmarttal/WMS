import { sql } from "drizzle-orm";
import { getDb } from "@/db";

/**
 * Delta for databases created before awaiting_stock / scan_events.
 * Fresh databases get the same objects from drizzle push; these statements are safe to repeat.
 * The ledger trigger is the POC6 append-only guard.
 */
export async function applyGuards() {
  const db = getDb();
  await db.execute(sql`
    DO $$
    BEGIN
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'awaiting_stock';
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END $$
  `);
  await db.execute(sql`
    ALTER TABLE pick_task_lines
    ADD COLUMN IF NOT EXISTS location_scanned boolean NOT NULL DEFAULT false
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS scan_events (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      kind text NOT NULL,
      client_scan_id text NOT NULL UNIQUE,
      duration_ms integer NOT NULL,
      user_id uuid REFERENCES users(id),
      entity_id text,
      created_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS orders_external_id_unique ON orders (external_id)
  `);
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION inventory_transactions_append_only()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      RAISE EXCEPTION 'inventory_transactions is append-only';
    END;
    $$
  `);
  await db.execute(sql`
    DROP TRIGGER IF EXISTS inventory_transactions_no_update ON inventory_transactions
  `);
  await db.execute(sql`
    CREATE TRIGGER inventory_transactions_no_update
    BEFORE UPDATE OR DELETE ON inventory_transactions
    FOR EACH ROW
    EXECUTE FUNCTION inventory_transactions_append_only()
  `);
}
