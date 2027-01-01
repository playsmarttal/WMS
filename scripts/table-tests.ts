import assert from "node:assert/strict";
import { test } from "node:test";
import { statusOrder } from "../src/domain/status-tone";
import { pageSizeOf, readPageSizes } from "../src/lib/page-sizes";
import { nextSort, parseSort, sortRows } from "../src/lib/sort";

test("rows sort both ways, with empty cells last each time", () => {
  const rows = [{ v: 10 }, { v: null }, { v: 9 }, { v: 100 }];
  assert.deepEqual(sortRows(rows, (row) => row.v, "asc").map((row) => row.v), [9, 10, 100, null]);
  assert.deepEqual(sortRows(rows, (row) => row.v, "desc").map((row) => row.v), [100, 10, 9, null]);
});

test("text sorts in Hebrew order, and numbers inside it by size", () => {
  assert.deepEqual(sortRows(["SIM-10", "SIM-9"], (row) => row, "asc"), ["SIM-9", "SIM-10"]);
  assert.deepEqual(sortRows(["תמר", "אבי", "דנה"], (row) => row, "asc"), ["אבי", "דנה", "תמר"]);
});

test("orders sort by how far they are in the warehouse", () => {
  const statuses = ["labeled", "in_picking", "handed_over", "waiting_for_packing"];
  assert.deepEqual(sortRows(statuses, statusOrder, "asc"), ["in_picking", "waiting_for_packing", "labeled", "handed_over"]);
});

test("pressing a column turns it round, and another column starts over", () => {
  assert.deepEqual(nextSort({ column: "a", direction: "asc" }, "a"), { column: "a", direction: "desc" });
  assert.deepEqual(nextSort({ column: "a", direction: "desc" }, "b"), { column: "b", direction: "asc" });
});

test("a sort from the address is used only for a known column", () => {
  const fallback = { column: "date", direction: "desc" } as const;
  assert.deepEqual(parseSort("user:asc", ["date", "user"], fallback), { column: "user", direction: "asc" });
  for (const bad of [null, "", "user", "password:asc", "user:sideways"]) assert.equal(parseSort(bad, ["date", "user"], fallback), fallback);
});

test("a screen keeps its own number of rows, and the rest use the default", () => {
  const sizes = readPageSizes({ rowsPerPage: 50, pageRows: { "/desk": 10, "/stock": 7 } });
  assert.equal(pageSizeOf(sizes, "/desk"), 10);
  assert.equal(pageSizeOf(sizes, "/stock"), 50);
  assert.equal(pageSizeOf(readPageSizes(null), "/desk"), 25);
});
