"use client";

import { useEffect, useMemo, useState } from "react";
import { ScreenGate } from "@/components/screen-gate";
import {
  Badge,
  Button,
  Card,
  Field,
  Ltr,
  Page,
  PageHeader,
  Select,
  StatusBadge,
  TextInput,
} from "@/components/ui";
import type { Screen } from "@/domain/access";
import { roleLabel } from "@/domain/access";
import { he } from "@/i18n/he";

type Row = Record<string, unknown>;

const VIEW_TITLE: Record<string, string> = {
  users: he.mvp.usersTitle,
  products: he.mvp.productsTitle,
  locations: he.mvp.putawayTitle,
  orders: he.mvp.deskTitle,
  receiving: he.mvp.receivingTitle,
  returns: he.mvp.returnsTitle,
  counts: he.mvp.countsTitle,
  policies: he.mvp.policiesTitle,
  promotions: he.mvp.promotionsTitle,
  reports: he.mvp.reportsTitle,
  notices: he.mvp.noticesTitle,
  history: he.mvp.historyTitle,
  settings: he.mvp.settingsTitle,
};

export function MvpConsole({
  screen,
  title,
  view,
}: {
  screen: Screen;
  title?: string;
  view: string;
}) {
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [lookups, setLookups] = useState<Record<string, Row[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState("");

  async function load() {
    const params = new URLSearchParams(window.location.search);
    const query = new URLSearchParams({ view });
    if (view === "history" && params.get("productId")) query.set("productId", params.get("productId") ?? "");
    if (view === "reports") {
      for (const key of ["status", "productId", "from", "to"]) {
        const value = form[key] || params.get(key);
        if (value) query.set(key, value);
      }
    }
    const res = await fetch(`/api/mvp?${query.toString()}`);
    const json = await res.json();
    if (!res.ok) throw new Error(json.error ?? he.common.error);
    setData(json);
    if (view !== "users" && view !== "policies" && view !== "settings") {
      const lookupRes = await fetch("/api/mvp?view=lookups");
      if (lookupRes.ok) setLookups(await lookupRes.json());
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const query = new URLSearchParams({ view });
    if (view === "history" && params.get("productId")) {
      query.set("productId", params.get("productId") ?? "");
    }
    fetch(`/api/mvp?${query.toString()}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? he.common.error);
        setData(json);
        if (view !== "users" && view !== "policies" && view !== "settings") {
          const lookupRes = await fetch("/api/mvp?view=lookups");
          if (lookupRes.ok) setLookups(await lookupRes.json());
        }
      })
      .catch((err: Error) => setError(err.message));
  }, [view]);

  async function act(action: string, extra: Record<string, string> = {}) {
    setError(null);
    const res = await fetch("/api/mvp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...form, ...extra }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error ?? he.common.error);
      return;
    }
    if (action === "previewPromotion") {
      setData((current) => ({ ...(current ?? {}), preview: json.rows }));
      return;
    }
    await load();
  }

  const rows = useMemo(() => {
    const source =
      view === "notices"
        ? ((data?.messages as Row[] | undefined) ?? [])
        : view === "promotions"
          ? ((data?.promotions as Row[] | undefined) ?? [])
          : view === "reports"
            ? ((data?.counts as Row[] | undefined) ?? [])
            : ((data?.rows as Row[] | undefined) ?? []);
    const needle = filter.trim().toLowerCase();
    if (!needle) return source;
    return source.filter((row) => JSON.stringify(row).toLowerCase().includes(needle));
  }, [data, filter, view]);

  return (
    <ScreenGate screen={screen}>
      <Page>
        <PageHeader
          title={VIEW_TITLE[view] ?? title}
          subtitle={view === "orders" ? he.mvp.deskSubtitle : undefined}
        />
        {error && <p className="banner banner-danger">{error}</p>}
        <Card>
          <Form view={view} form={form} setForm={setForm} act={act} lookups={lookups} reload={() => void load()} />
        </Card>
        <Field label={he.mvp.filter}>
          <TextInput value={filter} onChange={(event) => setFilter(event.target.value)} />
        </Field>
        <RowsTable view={view} rows={rows} act={act} />
        {view === "orders" && (
          <Card>
            <h2 className="text-lg font-bold">{he.mvp.pendingRequests}</h2>
            <RowsTable view="requests" rows={(data?.requests as Row[] | undefined) ?? []} act={act} />
          </Card>
        )}
        {view === "reports" && (
          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.bestSellers}</h2>
              <RowsTable view="ranked" rows={(data?.bestSellers as Row[] | undefined) ?? []} act={act} />
            </Card>
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.slowMovers}</h2>
              <RowsTable view="ranked" rows={(data?.slowMovers as Row[] | undefined) ?? []} act={act} />
            </Card>
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.commissions}</h2>
              <RowsTable view="generic" rows={(data?.commissions as Row[] | undefined) ?? []} act={act} />
            </Card>
          </div>
        )}
        {view === "promotions" && (
          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.coupons}</h2>
              <RowsTable view="generic" rows={(data?.coupons as Row[] | undefined) ?? []} act={act} />
            </Card>
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.influencers}</h2>
              <RowsTable view="generic" rows={(data?.influencers as Row[] | undefined) ?? []} act={act} />
            </Card>
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.preview}</h2>
              <RowsTable view="generic" rows={(data?.preview as Row[] | undefined) ?? []} act={act} />
            </Card>
          </div>
        )}
        {view === "notices" && (
          <Card>
            <h2 className="mb-3 text-lg font-bold">{he.mvp.deadLetter}</h2>
            <RowsTable view="generic" rows={(data?.deadLetters as Row[] | undefined) ?? []} act={act} />
          </Card>
        )}
      </Page>
    </ScreenGate>
  );
}

function cell(value: unknown) {
  if (value == null || value === "") return "—";
  if (typeof value === "boolean") return value ? he.mvp.active : he.mvp.inactive;
  if (Array.isArray(value)) return value.map((item) => roleLabel(String(item))).join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function RowsTable({
  view,
  rows,
  act,
}: {
  view: string;
  rows: Row[];
  act: (action: string, extra?: Record<string, string>) => Promise<void>;
}) {
  const columns = columnsFor(view, rows);
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{labelFor(column)}</th>
            ))}
            {view === "users" && <th>{he.mvp.active}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length + 1}>{he.mvp.empty}</td>
            </tr>
          )}
          {rows.map((row, index) => (
            <tr key={String(row.id ?? index)}>
              {columns.map((column) => (
                <td key={column}>{renderCell(column, row[column])}</td>
              ))}
              {view === "users" && (
                <td>
                  <Button
                    tone="secondary"
                    onClick={() =>
                      void act("setUserActive", {
                        id: String(row.id),
                        active: row.active ? "false" : "true",
                      })
                    }
                  >
                    {row.active ? he.mvp.disable : he.mvp.enable}
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function columnsFor(view: string, rows: Row[]) {
  const preferred: Record<string, string[]> = {
    users: ["name", "username", "email", "phone", "roles", "active"],
    products: ["sku", "barcode", "description", "sizeClass", "consumerPrice", "storePrice", "onHand", "stockAgeDays"],
    locations: ["row", "column", "bin", "locationType"],
    orders: ["externalId", "recipientName", "channelName", "type", "status", "deliveryMethod"],
    receiving: ["supplier", "sku", "quantity", "status", "suggestedLocation"],
    returns: ["orderId", "productId", "quantity", "disposition", "status"],
    counts: ["id", "status", "expectedQty", "countedQty", "basketBarcode"],
    policies: ["key", "value"],
    settings: ["key", "value"],
    promotions: ["name", "couponCode", "giftQuantity", "minimumSpend", "active"],
    reports: ["status", "count"],
    notices: ["kind", "subject", "body", "status"],
    history: ["kind", "type", "quantity", "externalId", "status"],
    requests: ["id", "orderId", "kind", "status", "detail"],
    ranked: ["sku", "qty"],
  };
  if (preferred[view]) return preferred[view];
  const keys = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!["createdAt", "updatedAt", "googleSubject"].includes(key)) keys.add(key);
    }
  }
  return [...keys].slice(0, 8);
}

function labelFor(column: string) {
  const labels: Record<string, string> = {
    name: he.mvp.name,
    username: he.mvp.username,
    email: he.mvp.email,
    phone: he.mvp.phone,
    roles: he.mvp.role,
    active: he.mvp.active,
    sku: he.mvp.sku,
    barcode: he.mvp.barcode,
    description: he.mvp.description,
    sizeClass: he.mvp.size,
    consumerPrice: he.stock.consumer,
    storePrice: he.stock.store,
    onHand: he.stock.onHand,
    stockAgeDays: he.stock.daysInWarehouse,
    row: he.mvp.row,
    column: he.mvp.column,
    bin: he.mvp.bin,
    locationType: he.mvp.locationsTitle,
    externalId: he.mvp.order,
    recipientName: he.pick.customer,
    channelName: he.ops.channel,
    type: he.pick.kind,
    status: he.ops.status,
    deliveryMethod: he.handover.title,
    supplier: he.mvp.supplier,
    quantity: he.mvp.quantity,
    suggestedLocation: he.mvp.suggestedLocation,
    orderId: he.mvp.order,
    productId: he.mvp.product,
    disposition: he.mvp.disposition,
    expectedQty: he.mvp.quantity,
    countedQty: he.mvp.counted,
    basketBarcode: he.mvp.basket,
    key: he.mvp.key,
    value: he.mvp.value,
    couponCode: he.mvp.coupon,
    giftQuantity: he.mvp.giftQty,
    minimumSpend: he.mvp.minimum,
    count: he.ops.status,
    kind: he.pick.kind,
    subject: he.mvp.noticesTitle,
    body: he.mvp.detail,
    qty: he.mvp.quantity,
    detail: he.mvp.detail,
    id: he.mvp.task,
  };
  return labels[column] ?? column;
}

function renderCell(column: string, value: unknown) {
  if (column === "status" || column === "disposition" || column === "type") {
    return <StatusBadge value={String(value ?? "")} />;
  }
  if (column === "active") {
    return <Badge tone={value ? "success" : "neutral"}>{cell(value)}</Badge>;
  }
  if (column === "locationType") {
    const labels: Record<string, string> = {
      pick: he.mvp.locationPick,
      bulk: he.mvp.locationBulk,
      quarantine: he.mvp.locationQuarantine,
      returns: he.mvp.locationReturns,
    };
    return labels[String(value)] ?? cell(value);
  }
  if (column === "suggestedLocation" && value && typeof value === "object" && "code" in value) {
    return <Ltr>{String((value as { code: string }).code)}</Ltr>;
  }
  if (["sku", "barcode", "externalId", "phone", "email", "basketBarcode"].includes(column)) {
    return (
      <Ltr>
        <span className={column === "externalId" ? "order-id" : ""}>{cell(value)}</span>
      </Ltr>
    );
  }
  return cell(value);
}

function Form({
  view,
  form,
  setForm,
  act,
  lookups,
  reload,
}: {
  view: string;
  form: Record<string, string>;
  setForm: (next: Record<string, string>) => void;
  act: (action: string, extra?: Record<string, string>) => Promise<void>;
  lookups: Record<string, Row[]>;
  reload: () => void;
}) {
  const set = (key: string, value: string) => setForm({ ...form, [key]: value });
  const field = (key: string, label: string) => (
    <Field key={key} label={label}>
      <TextInput value={form[key] ?? ""} onChange={(event) => set(key, event.target.value)} />
    </Field>
  );
  const select = (key: string, label: string, options: Array<{ id: string; label: string }>) => (
    <Field key={key} label={label}>
      <Select value={form[key] ?? ""} onChange={(event) => set(key, event.target.value)}>
        <option value="">{he.mvp.choose}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </Select>
    </Field>
  );
  const products = (lookups.products ?? []).map((row) => ({
    id: String(row.id),
    label: `${row.sku} · ${row.description}`,
  }));
  const locationOptions = (lookups.locations ?? []).map((row) => ({
    id: String(row.id),
    label: `${row.row}-${row.column}-${row.bin}`,
  }));
  const orderOptions = (lookups.orders ?? []).map((row) => ({
    id: String(row.id),
    label: `${row.externalId} · ${row.status}`,
  }));

  if (view === "users") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {field("id", he.mvp.updateId)}
        {field("name", he.mvp.name)}
        {field("email", he.mvp.email)}
        {field("username", he.mvp.username)}
        {field("phone", he.mvp.phone)}
        {select("role", he.mvp.role, [
          { id: "picker", label: roleLabel("picker") },
          { id: "packer", label: roleLabel("packer") },
          { id: "receiving", label: roleLabel("receiving") },
          { id: "operations", label: roleLabel("operations") },
          { id: "sales", label: roleLabel("sales") },
          { id: "marketing", label: roleLabel("marketing") },
          { id: "purchasing", label: roleLabel("purchasing") },
          { id: "developer", label: roleLabel("developer") },
          { id: "admin", label: roleLabel("admin") },
        ])}
        <Button onClick={() => void act("saveUser")}>{he.mvp.saveUser}</Button>
      </div>
    );
  }
  if (view === "products") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {select("id", he.mvp.editProduct, products)}
        {field("sku", he.mvp.sku)}
        {field("barcode", he.mvp.barcode)}
        {field("description", he.mvp.description)}
        {field("consumerPrice", he.stock.consumer)}
        {field("storePrice", he.stock.store)}
        {field("sizeClass", he.mvp.size)}
        {field("recommendedAge", he.mvp.age)}
        {field("lengthCm", he.mvp.length)}
        {field("widthCm", he.mvp.width)}
        {field("heightCm", he.mvp.height)}
        {field("supplierName", he.mvp.supplier)}
        {field("csv", he.mvp.importCsv)}
        <Button onClick={() => void act("saveProduct")}>{he.mvp.saveProduct}</Button>
        <Button tone="secondary" onClick={() => void act("importProducts")}>
          {he.mvp.import}
        </Button>
      </div>
    );
  }
  if (view === "locations") {
    return (
      <div className="grid gap-3 sm:grid-cols-3">
        {field("row", he.mvp.row)}
        {field("column", he.mvp.column)}
        {field("bin", he.mvp.bin)}
        {select("productId", he.mvp.product, products)}
        {select("fromLocationId", he.mvp.fromLocation, locationOptions)}
        {select("toLocationId", he.mvp.toLocation, locationOptions)}
        {field("quantity", he.mvp.quantity)}
        {field("reason", he.mvp.reason)}
        <Button onClick={() => void act("saveLocation")}>{he.mvp.newLocation}</Button>
        <Button tone="secondary" onClick={() => void act("moveStock")}>
          {he.mvp.move}
        </Button>
        <Button
          tone="secondary"
          onClick={() => void act("adjustStock", { locationId: form.toLocationId || form.fromLocationId })}
        >
          {he.mvp.adjust}
        </Button>
      </div>
    );
  }
  if (view === "receiving") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {field("supplierName", he.mvp.supplier)}
        {select("productId", he.mvp.product, products)}
        {field("quantity", he.mvp.quantity)}
        {field("unitCost", he.mvp.unitCost)}
        {field("purchaseOrderId", he.mvp.purchaseOrder)}
        {field("receivedQty", he.mvp.received)}
        {field("damagedQty", he.mvp.damaged)}
        {select("locationId", he.mvp.suggestedLocation, locationOptions)}
        {field("locationBarcode", he.mvp.locationScan)}
        <Button onClick={() => void act("createPurchaseOrder")}>{he.mvp.createPo}</Button>
        <Button tone="secondary" onClick={() => void act("receivePurchaseOrder")}>
          {he.mvp.receive}
        </Button>
      </div>
    );
  }
  if (view === "orders") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {select("orderId", he.mvp.order, orderOptions)}
        {field("detail", he.mvp.detail)}
        {field("requestId", he.mvp.request)}
        <Button onClick={() => void act("requestOrderChange", { kind: "cancel" })}>{he.mvp.cancel}</Button>
        <Button tone="secondary" onClick={() => void act("requestOrderChange", { kind: "edit" })}>
          {he.mvp.edit}
        </Button>
        <Button tone="secondary" onClick={() => void act("decideOrderChange", { approve: "true" })}>
          {he.mvp.approveOps}
        </Button>
        <Button tone="secondary" onClick={() => void act("unpackOrder")}>
          {he.mvp.unpack}
        </Button>
      </div>
    );
  }
  if (view === "returns") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {select("orderId", he.mvp.order, orderOptions)}
        {select("productId", he.mvp.product, products)}
        {field("quantity", he.mvp.quantity)}
        {select("locationId", he.mvp.locationsTitle, locationOptions)}
        {select("disposition", he.mvp.disposition, [
          { id: "restock", label: he.mvp.restock },
          { id: "write_off", label: he.mvp.writeOff },
          { id: "return_to_supplier", label: he.mvp.returnSupplier },
        ])}
        <Button onClick={() => void act("createReturn")}>{he.mvp.recordReturn}</Button>
      </div>
    );
  }
  if (view === "counts") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {select("productId", he.mvp.product, products)}
        {select("locationId", he.mvp.locationsTitle, locationOptions)}
        {field("basketBarcode", he.mvp.basket)}
        {field("taskId", he.mvp.task)}
        {field("countedQty", he.mvp.counted)}
        <Button onClick={() => void act("createCount")}>{he.mvp.openCount}</Button>
        <Button tone="secondary" onClick={() => void act("submitCount")}>
          {he.mvp.submitCount}
        </Button>
        <Button tone="secondary" onClick={() => void act("decideCount", { approve: "true" })}>
          {he.mvp.approve}
        </Button>
      </div>
    );
  }
  if (view === "policies" || view === "settings") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {field("key", he.mvp.key)}
        {field("value", he.mvp.value)}
        <Button onClick={() => void act(view === "policies" ? "savePolicy" : "saveSetting")}>
          {he.mvp.save}
        </Button>
      </div>
    );
  }
  if (view === "promotions") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {field("name", he.mvp.influencer)}
        {field("commissionValue", he.mvp.commission)}
        {field("code", he.mvp.coupon)}
        {field("influencerId", he.mvp.influencer)}
        {field("discountValue", he.mvp.discount)}
        {select("giftProductId", he.mvp.giftProduct, products)}
        {field("giftQuantity", he.mvp.giftQty)}
        {field("couponCode", he.mvp.promoCoupon)}
        {field("minimumSpend", he.mvp.minimum)}
        {field("spend", he.mvp.spend)}
        <Button tone="secondary" onClick={() => void act("saveInfluencer")}>
          {he.mvp.influencer}
        </Button>
        <Button tone="secondary" onClick={() => void act("saveCoupon")}>
          {he.mvp.coupon}
        </Button>
        <Button onClick={() => void act("savePromotion", { name: form.name })}>{he.mvp.promotion}</Button>
        <Button tone="secondary" onClick={() => void act("previewPromotion")}>
          {he.mvp.preview}
        </Button>
      </div>
    );
  }
  if (view === "history") {
    return (
      <div className="grid gap-3">
        {select("productId", he.mvp.product, products)}
        <a className="btn btn-primary" href={`/history?productId=${form.productId ?? ""}`}>
          {he.mvp.showHistory}
        </a>
      </div>
    );
  }
  if (view === "reports") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {field("status", he.ops.status)}
        {select("productId", he.mvp.product, products)}
        {field("from", he.mvp.fromDate)}
        {field("to", he.mvp.toDate)}
        <Button onClick={reload}>{he.mvp.filterReport}</Button>
      </div>
    );
  }
  if (view === "notices") {
    return (
      <div className="grid gap-3">
        {field("id", he.mvp.deadLetter)}
        <Button tone="secondary" onClick={() => void act("replayDeadLetter")}>
          {he.mvp.replay}
        </Button>
      </div>
    );
  }
  return null;
}
