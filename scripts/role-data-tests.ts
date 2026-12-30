import assert from "node:assert/strict";
import { test } from "node:test";
import { canAccess, isReadOnly, SCREEN_ROLES, type Screen } from "../src/domain/access";
import { biViewsFor } from "../src/domain/bi-views";
import { maskContactsFor, packTaskFor } from "../src/domain/role-data";
import { lookupsFor, orderDetailFor } from "../src/domain/role-data";

const order = {
  id: "o1",
  externalId: "SIM-1",
  recipientName: "דנה",
  recipientPhone: "0501234567",
  recipientEmail: "dana@example.com",
  shipStreet: "אלנבי",
  shipHouseNumber: "10",
  shipCity: "תל אביב",
  couponCodeSnapshot: "DANA10",
  channelName: "website",
};

test("a picker gets an order without its source, phone or address", () => {
  assert.deepEqual(orderDetailFor(["picker"], order), {
    id: "o1",
    externalId: "SIM-1",
    recipientName: "דנה",
    shipCity: "תל אביב",
  });
});

test("only operations, sales and admins get the customer's email", () => {
  const { recipientEmail: email, ...withoutEmail } = order;
  for (const role of ["sales", "operations", "ops", "admin"]) {
    assert.equal(orderDetailFor([role], order).recipientEmail, email);
  }
  for (const role of ["packer", "marketing"]) {
    assert.deepEqual(orderDetailFor([role], order), withoutEmail);
  }
  assert.deepEqual(orderDetailFor(["picker", "packer"], order), withoutEmail);
});

test("form lookups carry names only, and orders only for roles that work with them", () => {
  const data = {
    products: [{ id: "p1", sku: "PS-1", description: "בובה", storePrice: "10", supplierName: "ספק" }],
    locations: [{ id: "l1", row: "A" }],
    orders: [{ ...order, status: "new", notes: "פרטי" }],
  };
  const products = [{ id: "p1", sku: "PS-1", description: "בובה" }];
  assert.deepEqual(lookupsFor(["picker"], data), { products, locations: data.locations, orders: [] });
  assert.deepEqual(lookupsFor(["operations"], data), {
    products,
    locations: data.locations,
    orders: [{ id: "o1", externalId: "SIM-1", status: "new" }],
  });
});

test("a tester opens every working screen, but not the admin ones", () => {
  const closed = (Object.keys(SCREEN_ROLES) as Screen[]).filter((screen) => !canAccess(["qa"], screen));
  assert.deepEqual(closed.sort(), ["policies", "settings", "users"]);
  assert.deepEqual(biViewsFor(["qa"]), ["marketing", "sales", "operations"]);
});

test("only a person whose single role is QA is read only", () => {
  assert.equal(isReadOnly(["qa"]), true);
  assert.equal(isReadOnly(["qa", "picker"]), false);
  assert.equal(isReadOnly([]), false);
});

test("a tester does not receive the customer's phone or street while packing", () => {
  const task = {
    id: "1",
    recipientName: "דנה",
    recipientPhone: "0501234567",
    shipStreet: "אלנבי",
    shipHouseNumber: "4",
    shipFloor: "2",
    shipApartment: "7",
  };
  assert.deepEqual(packTaskFor(["qa"], task), { id: "1", recipientName: "דנה" });
  assert.deepEqual(packTaskFor(["packer"], task), task);
});

test("a tester gets free text without emails or phones, and other roles get it whole", () => {
  const row = { id: "0501234567", notes: "dana@example.com 050-123-4567 להשאיר ליד הדלת, 2 יחידות" };
  assert.deepEqual(maskContactsFor(["qa"], row), { id: "0501234567", notes: "••• ••• להשאיר ליד הדלת, 2 יחידות" });
  assert.deepEqual(maskContactsFor(["qa", "sales"], row), row);
});
