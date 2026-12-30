import assert from "node:assert/strict";
import { test } from "node:test";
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
