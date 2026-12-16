import { and, eq, inArray, sql } from "drizzle-orm";
import { getDb, type Db } from "@/db";
import {
  orderLines,
  orderStatusHistory,
  orders,
  products,
  stockAllocations,
} from "@/db/schema";
import { winningClaimIds, type Claim } from "@/domain/claim";
import { recordAudit } from "@/domain/audit";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

type LocRow = {
  location_id: string;
  on_hand: number;
};

async function txRows<T>(tx: Tx, query: ReturnType<typeof sql>): Promise<T[]> {
  const result = await tx.execute(query);
  if (Array.isArray(result)) return result as T[];
  const withRows = result as unknown as { rows?: T[] };
  return withRows.rows ?? [];
}

async function setStatus(
  tx: Tx,
  orderId: string,
  from: string,
  to: "waiting_for_picking" | "awaiting_stock",
  userId?: string,
) {
  if (from === to) return;
  await tx
    .update(orders)
    .set({ status: to, updatedAt: new Date() })
    .where(eq(orders.id, orderId));
  await tx.insert(orderStatusHistory).values({
    orderId,
    status: to,
    userId: userId ?? null,
  });
}

async function freeByLocation(tx: Tx, productId: string): Promise<LocRow[]> {
  return txRows<LocRow>(
    tx,
    sql`
      with loc_bal as (
        select location_id, sum(delta)::int as on_hand
        from (
          select to_location_id as location_id, quantity as delta
          from inventory_transactions
          where product_id = ${productId} and to_location_id is not null
          union all
          select from_location_id as location_id, -quantity as delta
          from inventory_transactions
          where product_id = ${productId} and from_location_id is not null
        ) x
        where location_id is not null
        group by location_id
      ),
      reserved as (
        select location_id, coalesce(sum(quantity), 0)::int as qty
        from stock_allocations
        where product_id = ${productId} and status = 'reserved'
        group by location_id
      )
      select l.id as location_id,
        (loc_bal.on_hand - coalesce(reserved.qty, 0))::int as on_hand
      from loc_bal
      join locations l on l.id = loc_bal.location_id
      left join reserved on reserved.location_id = l.id
      where (loc_bal.on_hand - coalesce(reserved.qty, 0)) > 0
        and l.location_type <> 'quarantine'
      order by
        case when l.location_type = 'pick' then 0 else 1 end,
        l.row, l.column, l.bin
    `,
  );
}

/**
 * POC3 / QA4 / QA5: reserve every line or move the order to awaiting_stock.
 * Same-day orders, then earlier orders, take the last unit. The decision is
 * one transaction so two concurrent orders cannot both reserve it.
 */
export async function allocateOrder(orderId: string, userId?: string) {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);
    if (!order) throw new Error("Order not found");
    if (order.status !== "new" && order.status !== "awaiting_stock") {
      throw new Error(`Cannot allocate order in status ${order.status}`);
    }

    const pendingProducts = await txRows<{ product_id: string }>(
      tx,
      sql`
        select distinct ol.product_id
        from order_lines ol
        join orders o on o.id = ol.order_id
        where o.status in ('new', 'awaiting_stock')
      `,
    );
    const lockIds = [...new Set(pendingProducts.map((row) => row.product_id))].sort();
    for (const productId of lockIds) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${productId}))`);
    }

    const targetLines = await tx
      .select({ line: orderLines, product: products })
      .from(orderLines)
      .innerJoin(products, eq(orderLines.productId, products.id))
      .where(eq(orderLines.orderId, orderId));
    if (targetLines.length === 0) throw new Error("Order has no lines");

    const productIds = [...new Set(targetLines.map((row) => row.product.id))];
    const overlap = await txRows<{ id: string }>(
      tx,
      sql`
        select distinct o.id
        from orders o
        join order_lines ol on ol.order_id = o.id
        where o.status in ('new', 'awaiting_stock')
          and ol.product_id in (${sql.join(
            productIds.map((id) => sql`${id}`),
            sql`, `,
          )})
      `,
    );
    const candidateIds = [...new Set([orderId, ...overlap.map((row) => row.id)])];

    const candidateOrders = await tx
      .select()
      .from(orders)
      .where(inArray(orders.id, candidateIds));
    const candidateLines = await tx
      .select({ line: orderLines, product: products })
      .from(orderLines)
      .innerJoin(products, eq(orderLines.productId, products.id))
      .where(inArray(orderLines.orderId, candidateIds));

    const lineIds = candidateLines.map((row) => row.line.id);
    const stockProductIds = [
      ...new Set(candidateLines.map((row) => row.product.id)),
    ];
    if (lineIds.length > 0) {
      await tx
        .delete(stockAllocations)
        .where(
          and(
            inArray(stockAllocations.orderLineId, lineIds),
            eq(stockAllocations.status, "reserved"),
          ),
        );
    }

    const balanceRows = await txRows<{ product_id: string; on_hand: number }>(
      tx,
      sql`
        select product_id,
          (
            coalesce(sum(case when to_location_id is not null then quantity else 0 end), 0)
            - coalesce(sum(case when from_location_id is not null then quantity else 0 end), 0)
          )::int as on_hand
        from inventory_transactions
        where product_id in (${sql.join(
          stockProductIds.map((id) => sql`${id}`),
          sql`, `,
        )})
        group by product_id
      `,
    );
    const reservedRows = await txRows<{ product_id: string; qty: number }>(
      tx,
      sql`
        select product_id, coalesce(sum(quantity), 0)::int as qty
        from stock_allocations
        where status = 'reserved'
          and product_id in (${sql.join(
            stockProductIds.map((id) => sql`${id}`),
            sql`, `,
          )})
        group by product_id
      `,
    );
    const reserved = new Map(reservedRows.map((row) => [row.product_id, Number(row.qty)]));
    const available = new Map<string, number>();
    for (const id of stockProductIds) {
      const onHand = Number(balanceRows.find((row) => row.product_id === id)?.on_hand ?? 0);
      available.set(id, onHand - (reserved.get(id) ?? 0));
    }

    const claims: Claim[] = candidateOrders.map((candidate) => ({
      id: candidate.id,
      type: candidate.type,
      createdAt: candidate.createdAt.getTime(),
      lines: candidateLines
        .filter((row) => row.line.orderId === candidate.id)
        .map((row) => ({ productId: row.product.id, qty: row.line.quantity })),
    }));
    const winners = winningClaimIds(available, claims);

    for (const candidate of candidateOrders) {
      if (!winners.has(candidate.id)) continue;
      const lines = candidateLines.filter((row) => row.line.orderId === candidate.id);
      for (const row of lines) {
        let remaining = row.line.quantity;
        const locs = await freeByLocation(tx, row.product.id);
        for (const loc of locs) {
          if (remaining <= 0) break;
          const take = Math.min(remaining, Number(loc.on_hand));
          if (take <= 0) continue;
          await tx.insert(stockAllocations).values({
            orderLineId: row.line.id,
            productId: row.product.id,
            locationId: loc.location_id,
            quantity: take,
            status: "reserved",
          });
          remaining -= take;
        }
        if (remaining > 0) {
          throw new Error(`${row.product.sku}: could not place ${remaining}`);
        }
      }
      await setStatus(tx, candidate.id, candidate.status, "waiting_for_picking", userId);
    }

    const shortages: string[] = [];
    if (!winners.has(orderId)) {
      for (const row of targetLines) {
        const have = available.get(row.product.id) ?? 0;
        shortages.push(
          `${row.product.sku}: need ${row.line.quantity}, available ${have}` +
            (row.line.type === "gift" ? " (gift)" : ""),
        );
      }
      await setStatus(tx, orderId, order.status, "awaiting_stock", userId);
      await recordAudit({
        userId,
        action: "allocate_awaiting_stock",
        entityType: "order",
        entityId: orderId,
        detail: shortages.join("; "),
      });
      return { status: "awaiting_stock" as const, shortages, orderId };
    }

    await recordAudit({
      userId,
      action: "allocate_ok",
      entityType: "order",
      entityId: orderId,
    });
    return { status: "waiting_for_picking" as const, shortages, orderId };
  });
}
