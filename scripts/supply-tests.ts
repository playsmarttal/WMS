import assert from "node:assert/strict";
import { test } from "node:test";
import { buildForecast } from "../src/domain/forecast";
import { averageLeadDays, expectedOn, purchaseAdvice, usualLeadDays, type OpenPurchase } from "../src/domain/supply";
import { buildSeries } from "../src/lib/series";

const order = (id: string, date: string): OpenPurchase => ({
  id, productId: "a", sku: "A", description: "a", supplier: "s", quantity: 5, orderedOn: "2026-12-01", expectedOn: date, manual: false,
});

test("a number set by hand wins over the average, and the average over nothing", () => {
  assert.equal(averageLeadDays([10, 13]), 12);
  assert.equal(averageLeadDays([0]), 1);
  assert.equal(averageLeadDays([]), null);
  assert.equal(usualLeadDays({ averageDays: 12, manualDays: 30 }), 30);
  assert.equal(usualLeadDays({ averageDays: 12, manualDays: null }), 12);
  assert.equal(expectedOn("2026-12-01", null, 10), "2026-12-11");
  assert.equal(expectedOn("2026-12-01", "2027-01-05", 10), "2027-01-05");
});

test("more stock is added to the open order that comes next, and a late arrival is reported", () => {
  const open = [order("later", "2027-02-01"), order("next", "2027-01-20"), order("overdue", "2026-12-20")];
  const advice = purchaseAdvice({ suggestedQty: 8, stockoutDay: "2027-01-10" }, open, "2026-12-30");
  assert.deepEqual(advice, {
    increase: { id: "next", quantity: 8 },
    gap: { from: "2027-01-10", until: "2027-01-20" },
  });
  assert.deepEqual(purchaseAdvice({ suggestedQty: 0, stockoutDay: "2027-03-01" }, open, "2026-12-30"), { increase: null, gap: null });
  assert.equal(purchaseAdvice({ suggestedQty: 8, stockoutDay: null }, [], "2026-12-30").increase, null);
});

test("a product with a longer delivery time must be ordered earlier", () => {
  const today = "2026-12-29";
  const sales = Array.from({ length: 84 }, (_, i) => ({
    productId: "a", day: new Date(Date.parse(today) - (i + 1) * 86_400_000).toISOString().slice(0, 10), quantity: 1,
  }));
  const run = (leadDays?: number) =>
    buildForecast([{ productId: "a", sku: "A", description: "a", available: 60, incoming: 0, leadDays }], sales, { today, leadDays: 14, coverDays: 28 }).rows[0];
  assert.equal(run().orderByDay, run(14).orderByDay);
  assert.ok(run(40).orderByDay! < run().orderByDay!);
  assert.equal(run(150).state, "now");
});

test("a chart shows hours for one day, and its parts add up", () => {
  const day = { from: "2026-12-30", to: "2026-12-30" };
  const hours = buildSeries(day, ["count"], [{ key: "09", count: 2 }, { key: "23", count: 1 }]);
  assert.equal(hours.unit, "hour");
  assert.equal(hours.points.length, 24);
  assert.deepEqual([hours.points[9].label, hours.points[9].value, hours.totals.count], ["09:00", 2, 3]);
  const week = buildSeries({ from: "2026-12-24", to: "2026-12-30" }, ["count"], [{ key: "2026-12-30", count: "4" }]);
  assert.deepEqual([week.unit, week.points.length, week.points[6].value], ["day", 7, 4]);
});
