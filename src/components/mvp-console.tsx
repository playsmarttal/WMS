"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FilterBar, useTableFilters, type ColumnFilter } from "@/components/filter-bar";
import { CollapsibleCard } from "@/components/collapsible-card";
import { EditRecipientsLink } from "@/components/edit-recipients-link";
import { NotificationSettings } from "@/components/notification-settings";
import { Overlay } from "@/components/overlay";
import { OpenFailures } from "@/components/open-failures";
import { useSortedPages } from "@/components/sort-table";
import { OrderProductSelect } from "@/components/order-product-select";
import { ScreenGate } from "@/components/screen-gate";
import {
  Badge,
  Button,
 
  Field,
  Ltr,
  Page,
  PageHeader,
  Select,
  StatusBadge,
  TextInput,
} from "@/components/ui";
import { WaitingNotice } from "@/components/waiting-notice";
import type { Screen } from "@/domain/access";
import { roleLabel } from "@/domain/access";
import { isNotificationSetting } from "@/domain/notify";
import { matchesTableFilters } from "@/domain/table-filters";
import { channelName, TestNoticeForm, type NoticeChannel } from "@/components/test-notice-form";
import { statusOrder } from "@/domain/status-tone";
import { he } from "@/i18n/he";
import type { SortValue } from "@/lib/sort";
import type { FailureRow } from "@/lib/failure-text";
import { historyReasonLabel, ledgerTypeLabel } from "@/lib/history-labels";
import { applyTheme, isThemePreference, writeThemePreference } from "@/lib/theme";
import { formatWarehouseStamp } from "@/lib/warehouse-time";

type Row = Record<string, unknown>;

const VIEW_TITLE: Record<string, string> = {
  products: he.mvp.productsTitle,
  locations: he.mvp.putawayTitle,
  orders: he.mvp.deskTitle,
  receiving: he.mvp.receivingTitle,
  returns: he.mvp.returnsTitle,
  counts: he.mvp.countsTitle,
  policies: he.mvp.policiesTitle,
  promotions: he.mvp.promotionsTitle,
  notices: he.mvp.noticesTitle,
  history: he.mvp.historyTitle,
  settings: he.mvp.settingsTitle,
};

type FormButton = { id: string; label: string };

/** One button for each thing a screen can add or do, named after that thing. The dialog has the same title. */
const FORM_BUTTONS: Record<string, FormButton[]> = {
  products: [
    { id: "addProduct", label: he.mvp.addProduct },
    { id: "importProducts", label: he.mvp.import },
  ],
  locations: [
    { id: "newLocation", label: he.mvp.newLocationAction },
    { id: "moveStock", label: he.mvp.moveStockAction },
    { id: "adjustStock", label: he.mvp.adjustStockAction },
  ],
  returns: [{ id: "recordReturn", label: he.mvp.recordReturn }],
  promotions: [
    { id: "addPromotion", label: he.mvp.addPromotion },
    { id: "addCoupon", label: he.mvp.addCoupon },
    { id: "addInfluencer", label: he.mvp.addInfluencer },
    { id: "checkPromotions", label: he.mvp.checkPromotions },
  ],
  notices: [{ id: "sendTestNotice", label: he.mvp.sendTestNotice }],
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
  const [overlay, setOverlay] = useState<string | null>(null);
  const [historyProductId, setHistoryProductId] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("productId") ?? "";
  });
  const { search, setSearch, values, setValue } = useTableFilters();
  const loadSeq = useRef(0);

  async function load(nextHistoryId = historyProductId) {
    const seq = ++loadSeq.current;
    const params = new URLSearchParams(window.location.search);
    const query = new URLSearchParams({ view });
    const productId = nextHistoryId || params.get("productId") || "";
    if (view === "history" && productId) query.set("productId", productId);
    const json =
      view === "history" && !productId
        ? { rows: [] }
        : await fetch(`/api/mvp?${query.toString()}`).then(async (res) => {
            const body = await res.json();
            if (!res.ok) throw new Error(body.error ?? he.common.error);
            return body;
          });
    if (seq !== loadSeq.current) return;
    setData(json);
    if (view !== "policies" && view !== "settings") {
      const lookupRes = await fetch("/api/mvp?view=lookups");
      if (seq !== loadSeq.current) return;
      if (lookupRes.ok) setLookups(await lookupRes.json());
    }
  }

  useEffect(() => {
    let stop = false;
    void Promise.resolve()
      .then(() => load(historyProductId))
      .catch((err: Error) => {
        if (!stop) setError(err.message);
      });
    return () => {
      stop = true;
    };
    // Initial load only; later reloads go through load().
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      setOverlay(null);
      return;
    }
    if (action === "saveSetting" && (extra.key === "theme" || form.key === "theme")) {
      const theme = extra.value || form.value;
      if (isThemePreference(theme)) {
        writeThemePreference(theme);
        applyTheme(theme);
      }
    }
    setOverlay(null);
    await load();
  }

  const noticeChannels = (data?.channels as NoticeChannel[] | undefined) ?? [];

  const sourceRows = useMemo(() => {
    if (view === "notices") return ((data?.messages as Row[] | undefined) ?? []);
    if (view === "promotions") return ((data?.promotions as Row[] | undefined) ?? []);
    return ((data?.rows as Row[] | undefined) ?? []);
  }, [data, view]);

  const productFilters: ColumnFilter[] = [
    { id: "sku", label: he.mvp.sku, dir: "ltr" },
    { id: "barcode", label: he.mvp.barcode, dir: "ltr" },
    { id: "description", label: he.mvp.description },
    { id: "supplierName", label: he.mvp.supplier },
    {
      id: "sizeClass",
      label: he.mvp.size,
      options: [
        { value: "small", label: "small" },
        { value: "medium", label: "medium" },
        { value: "large", label: "large" },
      ],
    },
  ];

  const rows = useMemo(() => {
    if (view !== "products") {
      const needle = search.trim().toLowerCase();
      if (!needle) return sourceRows;
      return sourceRows.filter((row) => JSON.stringify(row).toLowerCase().includes(needle));
    }
    return sourceRows.filter((row) =>
      matchesTableFilters(
        `${row.sku ?? ""} ${row.barcode ?? ""} ${row.description ?? ""} ${row.supplierName ?? ""}`,
        search,
        [
          { query: values.sku ?? "", text: String(row.sku ?? "") },
          { query: values.barcode ?? "", text: String(row.barcode ?? "") },
          { query: values.description ?? "", text: String(row.description ?? "") },
          { query: values.supplierName ?? "", text: String(row.supplierName ?? "") },
          { query: values.sizeClass ?? "", text: String(row.sizeClass ?? ""), exact: true },
        ],
      ),
    );
  }, [search, sourceRows, values, view]);

  const buttons = FORM_BUTTONS[view] ?? [];
  const overlayTitle =
    overlay === "editProduct" ? he.mvp.editProductAction : (buttons.find((button) => button.id === overlay)?.label ?? "");

  return (
    <ScreenGate screen={screen}>
      <Page>
        <PageHeader
          title={VIEW_TITLE[view] ?? title}
          subtitle={view === "orders" ? he.mvp.deskSubtitle : undefined}
          action={
            buttons.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {buttons.map((button, index) => (
                  <Button
                    key={button.id}
                    tone={index === 0 ? "primary" : "secondary"}
                    onClick={() => {
                      setForm({});
                      setError(null);
                      setOverlay(button.id);
                    }}
                  >
                    {button.label}
                  </Button>
                ))}
              </div>
            ) : undefined
          }
        />
        {error && !overlay && <p className="banner banner-danger">{error}</p>}
        {!data && !error && <WaitingNotice />}

        {view === "notices" && (
          <>
          <OpenFailures rows={(data?.deadLetters as FailureRow[] | undefined) ?? []} onChanged={() => load()} />
          <CollapsibleCard
            id="notice-channels"
            title={he.mvp.notifyChannels}
            action={<EditRecipientsLink className="btn btn-secondary">{he.mvp.editRecipients}</EditRecipientsLink>}
          >
            {data && !noticeChannels.some((row) => row.enabled) && (
              <p className="page-sub">{he.mvp.notificationsNone}</p>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              {noticeChannels.filter((row) => row.enabled).map((row) => (
                <div key={row.channel} className="rounded-xl border border-[var(--border)] p-3">
                  <p className="font-bold">{channelName(row.channel)}</p>
                  <p className="page-sub">
                    {row.mode === "live" ? he.mvp.channelLive : he.mvp.channelSimulated}
                  </p>
                  <ul className="mt-2 space-y-2 text-sm">
                    {row.recipients.length === 0 && <li>—</li>}
                    {row.recipients.map((person) => (
                      <li key={`${person.name}:${person.address}`}>
                        <span className="font-bold">{person.name}</span>{" "}
                        {person.address !== person.name && <span className="ltr break-words">{person.address || "—"}</span>}
                        <br />
                        <span className="page-sub">{person.kinds.map((kind) => he.alerts.kinds[kind]).join(", ")}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </CollapsibleCard>
          </>
        )}

        {view === "settings" || view === "policies" ? (
          <CatalogCards
            view={view}
            rows={(data?.rows as Row[] | undefined) ?? []}
            onSave={(key, value) =>
              void act(view === "policies" ? "savePolicy" : "saveSetting", { key, value })
            }
          />
        ) : view === "history" ? (
          <HistoryPanel
            products={lookups.products ?? []}
            productId={historyProductId}
            rows={(data?.rows as Row[] | undefined) ?? []}
            onChoose={(id) => {
              setHistoryProductId(id);
              void load(id).catch((err: Error) => setError(err.message));
            }}
          />
        ) : (
          <>
            {view === "products" ? (
              <FilterBar
                search={search}
                onSearchChange={setSearch}
                fields={productFilters}
                values={values}
                onValueChange={setValue}
              />
            ) : (
              <Field label={he.mvp.filter}>
                <TextInput value={search} onChange={(event) => setSearch(event.target.value)} />
              </Field>
            )}
            <RowsTable
              view={view}
              rows={rows}
              resetKey={JSON.stringify([search, values])}
              onEditProduct={(row) => {
                setForm({
                  id: String(row.id ?? ""),
                  sku: String(row.sku ?? ""),
                  barcode: String(row.barcode ?? ""),
                  description: String(row.description ?? ""),
                  consumerPrice: String(row.consumerPrice ?? ""),
                  storePrice: String(row.storePrice ?? ""),
                  sizeClass: String(row.sizeClass ?? "small"),
                  recommendedAge: String(row.recommendedAge ?? ""),
                  lengthCm: String(row.lengthCm ?? ""),
                  widthCm: String(row.widthCm ?? ""),
                  heightCm: String(row.heightCm ?? ""),
                  supplierName: String(row.supplierName ?? ""),
                });
                setOverlay("editProduct");
              }}
            />
          </>
        )}

        {view === "orders" && (
          <CollapsibleCard id="requests" title={he.mvp.pendingRequests}>
            <RowsTable view="requests" rows={(data?.requests as Row[] | undefined) ?? []} />
          </CollapsibleCard>
        )}
        {view === "promotions" && (
          <div className="grid gap-4 lg:grid-cols-3">
            <CollapsibleCard id="coupons" title={he.mvp.coupons}>
              <RowsTable view="coupons" rows={(data?.coupons as Row[] | undefined) ?? []} />
            </CollapsibleCard>
            <CollapsibleCard id="influencers" title={he.mvp.influencers}>
              <RowsTable view="influencers" rows={(data?.influencers as Row[] | undefined) ?? []} />
            </CollapsibleCard>
            <CollapsibleCard id="preview" title={he.mvp.previewTitle}>
              <RowsTable view="promotions" rows={(data?.preview as Row[] | undefined) ?? []} />
            </CollapsibleCard>
          </div>
        )}
        {view === "notices" && (
          <CollapsibleCard
            id="dead-letters"
            title={he.mvp.deadLetter}
            count={((data?.deadLetters as Row[] | undefined) ?? []).length}
          >
            <RowsTable view="generic" rows={(data?.deadLetters as Row[] | undefined) ?? []} />
          </CollapsibleCard>
        )}

        {overlay && (
          <Overlay title={overlayTitle} onClose={() => setOverlay(null)}>
            {view === "notices" ? (
              <TestNoticeForm
                channels={noticeChannels}
                onSent={async () => {
                  setOverlay(null);
                  await load();
                }}
              />
            ) : (
              <>
                {error && <p className="banner banner-danger mb-3">{error}</p>}
                <Form
                  view={view}
                  overlay={overlay}
                  form={form}
                  setForm={setForm}
                  act={act}
                  lookups={lookups}
                  influencers={(data?.influencers as Row[] | undefined) ?? []}
                />
              </>
            )}
          </Overlay>
        )}
      </Page>
    </ScreenGate>
  );
}

function CatalogCards({
  view,
  rows,
  onSave,
}: {
  view: "settings" | "policies";
  rows: Row[];
  onSave: (key: string, value: string) => void;
}) {
  const grouped = view === "settings" ? rows.filter((row) => isNotificationSetting(String(row.key))) : [];
  return (
    <div className="catalog-list">
      {rows.filter((row) => !grouped.includes(row)).map((row) => (
        <CatalogCard
          key={`${String(row.key)}:${String(row.value)}`}
          view={view}
          row={row}
          onSave={onSave}
        />
      ))}
      {grouped.length > 0 && (
        <NotificationSettings
          rows={grouped.map((row) => ({
            key: String(row.key),
            value: String(row.value ?? ""),
            name: String(row.name ?? ""),
            description: String(row.description ?? ""),
          }))}
        />
      )}
    </div>
  );
}

function CatalogCard({
  view,
  row,
  onSave,
}: {
  view: "settings" | "policies";
  row: Row;
  onSave: (key: string, value: string) => void;
}) {
  const saved = String(row.value ?? "");
  const [value, setValue] = useState(saved);
  const options = (row.options as Array<{ value: string; label: string }> | undefined) ?? [];
  function commit(next = value) {
    if (next !== saved) onSave(String(row.key), next);
  }
  return (
    <div className="catalog-row">
      <div>
        <h2 className="text-base font-bold">{String(row.name ?? (view === "settings" ? he.mvp.settingName : he.mvp.policyName))}</h2>
        <p className="page-sub">{String(row.description ?? "")}</p>
      </div>
      {options.length > 0 ? (
        <Select
          value={value}
          onChange={(event) => {
            const next = event.target.value;
            setValue(next);
            commit(next);
          }}
          onBlur={() => commit()}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      ) : (
        <TextInput
          dir={row.ltr ? "ltr" : undefined}
          aria-label={String(row.name ?? "")}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onBlur={() => commit()}
        />
      )}
    </div>
  );
}

function HistoryPanel({
  products,
  productId,
  rows,
  onChoose,
}: {
  products: Row[];
  productId: string;
  rows: Row[];
  onChoose: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <Field label={he.mvp.product}>
        <Select value={productId} onChange={(event) => onChoose(event.target.value)}>
          <option value="">{he.mvp.choose}</option>
          {products.map((row) => (
            <option key={String(row.id)} value={String(row.id)}>
              {String(row.sku)} · {String(row.description)}
            </option>
          ))}
        </Select>
      </Field>
      {!productId ? (
        <p className="page-sub">{he.mvp.chooseProduct}</p>
      ) : (
        <RowsTable view="history" resetKey={productId} rows={rows} />
      )}
    </div>
  );
}

/** Form fields that hold Latin text or codes, which read wrongly in a right-to-left field. */
const LTR_FIELDS = new Set([
  "email",
  "username",
  "phone",
  "sku",
  "barcode",
  "code",
  "couponCode",
  "locationBarcode",
  "basketBarcode",
]);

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
  onEditProduct,
  resetKey,
}: {
  view: string;
  rows: Row[];
  onEditProduct?: (row: Row) => void;
  resetKey?: string;
}) {
  const columns = columnsFor(view, rows);
  const { pageRows, pager, th } = useSortedPages(
    rows,
    Object.fromEntries(columns.map((column) => [column, (row: Row) => sortValue(column, row[column], row)])),
    { resetKey, first: view === "history" ? "createdAt:asc" : undefined },
  );
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((column) => th(column, labelFor(column)))}
            {view === "products" && <th>{he.mvp.edit}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length + 1}>{he.mvp.empty}</td>
            </tr>
          )}
          {pageRows.map((row, index) => (
            <tr key={String(row.id ?? `${row.kind ?? "row"}-${index}`)}>
              {columns.map((column) => (
                <td key={column}>{renderCell(column, row[column], row)}</td>
              ))}
              {view === "products" && (
                <td>
                  <Button tone="secondary" onClick={() => onEditProduct?.(row)}>
                    {he.mvp.edit}
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {pager}
    </div>
  );
}

function columnsFor(view: string, rows: Row[]) {
  const preferred: Record<string, string[]> = {
    products: ["sku", "barcode", "description", "sizeClass", "consumerPrice", "storePrice", "onHand", "stockAgeDays"],
    locations: ["row", "column", "bin", "locationType"],
    orders: ["externalId", "recipientName", "channelName", "type", "status", "deliveryMethod"],
    receiving: ["supplier", "sku", "quantity", "status", "suggestedLocation"],
    returns: ["orderId", "productId", "quantity", "disposition", "status"],
    counts: ["status", "expectedQty", "countedQty", "basketBarcode"],
    policies: ["name", "description", "displayValue"],
    settings: ["name", "description", "displayValue"],
    promotions: ["name", "couponCode", "giftQuantity", "minimumSpend", "active"],
    coupons: ["code", "discountValue", "active"],
    influencers: ["name", "commissionValue", "active"],
    notices: ["kind", "channel", "recipients", "subject", "body", "status"],
    history: ["createdAt", "kind", "type", "quantity", "externalId", "reason"],
    requests: ["kind", "status", "detail"],
    generic: ["kind", "subject", "error", "status"],
  };
  if (preferred[view]) return preferred[view];
  const keys = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!["id", "createdAt", "updatedAt", "googleSubject", "influencerId", "giftProductId"].includes(key)) {
        keys.add(key);
      }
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
    displayValue: he.mvp.value,
    couponCode: he.mvp.coupon,
    giftQuantity: he.mvp.giftQty,
    minimumSpend: he.mvp.minimum,
    count: he.ops.status,
    kind: he.mvp.historyKind,
    subject: he.mvp.noticeSubject,
    body: he.mvp.detail,
    recipients: he.mvp.recipients,
    channel: he.mvp.channel,
    qty: he.mvp.quantity,
    detail: he.mvp.detail,
    createdAt: he.mvp.historyWhen,
    reason: he.mvp.reason,
    code: he.mvp.coupon,
    discountValue: he.mvp.discount,
    commissionValue: he.mvp.commission,
    error: he.common.error,
  };
  return labels[column] ?? column;
}

/** Money and amounts arrive as text, so text that is a number sorts as one. */
function sortValue(column: string, value: unknown, row: Row): SortValue {
  if (value == null || value === "") return null;
  if (["sku", "barcode", "externalId", "code", "createdAt"].includes(column)) return String(value);
  if (typeof value === "number") return value;
  if (typeof value === "string" && Number.isFinite(Number(value))) return Number(value);
  if (column === "status") return statusOrder(String(value));
  const shown = renderCell(column, value, row);
  return typeof shown === "string" ? shown : String(cell(value));
}

function renderCell(column: string, value: unknown, row: Row) {
  if (column === "status" || column === "disposition" || column === "type") {
    if (row.kind === "ledger") return ledgerTypeLabel(String(value ?? ""));
    return <StatusBadge value={String(value ?? "")} />;
  }
  if (column === "reason") return historyReasonLabel(String(value ?? "")) || "—";
  if (column === "kind") {
    if (value === "ledger") return he.mvp.historyLedger;
    if (value === "order") return he.mvp.historyOrder;
    if (value === "gift_out_of_stock") return he.mvp.kindGiftOos;
    if (value === "integration_failed") return he.mvp.kindIntegrationFailed;
    if (value === "password_request") return he.mvp.kindPasswordRequest;
    if (value === "order_problem") return he.mvp.kindOrderProblem;
    if (value === "test_notice") return he.mvp.kindTestNotice;
    if (value === "channel_update") return he.mvp.kindChannelUpdate;
    if (typeof value === "string" && value.startsWith("notify:")) {
      const channel = value.slice("notify:".length);
      if (channel === "telegram") return `${he.mvp.kindNotifyFailed} · ${he.mvp.channelTelegram}`;
      if (channel === "whatsapp") return `${he.mvp.kindNotifyFailed} · ${he.mvp.channelWhatsApp}`;
      if (channel === "email") return `${he.mvp.kindNotifyFailed} · ${he.mvp.channelEmail}`;
    }
    return cell(value);
  }
  if (column === "channel") {
    if (value === "telegram") return he.mvp.channelTelegram;
    if (value === "whatsapp") return he.mvp.channelWhatsApp;
    if (value === "email") return he.mvp.channelEmail;
    if (value === "channel") return he.mvp.kindChannelUpdate;
    return cell(value);
  }
  if (column === "recipients") {
    return <span className="ltr break-words">{cell(value)}</span>;
  }
  if (column === "createdAt" && value) {
    const stamp = formatWarehouseStamp(String(value));
    return (
      <Ltr>
        {stamp.date} {stamp.time}
      </Ltr>
    );
  }
  if (column === "commissionValue") return `${cell(value)}%`;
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
  if (["sku", "barcode", "externalId", "phone", "email", "username", "basketBarcode", "code", "couponCode"].includes(column)) {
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
  overlay,
  form,
  setForm,
  act,
  lookups,
  influencers,
}: {
  view: string;
  overlay: string;
  form: Record<string, string>;
  setForm: (next: Record<string, string>) => void;
  act: (action: string, extra?: Record<string, string>) => Promise<void>;
  lookups: Record<string, Row[]>;
  influencers: Row[];
}) {
  const set = (key: string, value: string) => setForm({ ...form, [key]: value });
  const field = (key: string, label: string) => (
    <Field key={key} label={label}>
      <TextInput
        dir={LTR_FIELDS.has(key) ? "ltr" : undefined}
        value={form[key] ?? ""}
        onChange={(event) => set(key, event.target.value)}
      />
    </Field>
  );
  const select = (key: string, label: string, options: Array<{ id: string; label: string }>, none: string = he.mvp.choose) => (
    <Field key={key} label={label}>
      <Select value={form[key] ?? ""} onChange={(event) => set(key, event.target.value)}>
        <option value="">{none}</option>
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
  // Only an order that left the warehouse can come back.
  const orderOptions = (lookups.orders ?? []).filter((row) => ["handed_over", "handed_to_carrier"].includes(String(row.status))).map((row) => ({
    id: String(row.id),
    label: String(row.externalId),
  }));

  if (view === "products") {
    if (overlay === "importProducts") {
      return (
        <div className="grid gap-3">
          {field("csv", he.mvp.importCsv)}
          <Button onClick={() => void act("importProducts")}>{he.mvp.import}</Button>
        </div>
      );
    }
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {field("sku", he.mvp.sku)}
        {field("barcode", he.mvp.barcode)}
        {field("description", he.mvp.description)}
        {field("consumerPrice", he.stock.consumer)}
        {field("storePrice", he.stock.store)}
        {select("sizeClass", he.mvp.size, [
          { id: "small", label: "small" },
          { id: "medium", label: "medium" },
          { id: "large", label: "large" },
        ])}
        {field("recommendedAge", he.mvp.age)}
        {field("lengthCm", he.mvp.length)}
        {field("widthCm", he.mvp.width)}
        {field("heightCm", he.mvp.height)}
        {field("supplierName", he.mvp.supplier)}
        <Button onClick={() => void act("saveProduct")}>{he.mvp.saveProduct}</Button>
      </div>
    );
  }
  if (view === "locations") {
    if (overlay === "newLocation") {
      return (
        <div className="grid gap-3 sm:grid-cols-3">
          {field("row", he.mvp.row)}
          {field("column", he.mvp.column)}
          {field("bin", he.mvp.bin)}
          <Button onClick={() => void act("saveLocation")}>{he.mvp.newLocation}</Button>
        </div>
      );
    }
    if (overlay === "moveStock") {
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          {select("productId", he.mvp.product, products)}
          {select("fromLocationId", he.mvp.fromLocation, locationOptions)}
          {select("toLocationId", he.mvp.toLocation, locationOptions)}
          {field("quantity", he.mvp.quantity)}
          <Button onClick={() => void act("moveStock")}>{he.mvp.move}</Button>
        </div>
      );
    }
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {select("productId", he.mvp.product, products)}
        {select("toLocationId", he.mvp.toLocation, locationOptions)}
        {field("quantity", he.mvp.quantity)}
        {field("reason", he.mvp.reason)}
        <Button
          onClick={() => void act("adjustStock", { locationId: form.toLocationId || form.fromLocationId })}
        >
          {he.mvp.adjust}
        </Button>
      </div>
    );
  }
  if (view === "returns") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={he.mvp.order}>
          <Select
            value={form.orderId ?? ""}
            onChange={(event) => setForm({ ...form, orderId: event.target.value, productId: "" })}
          >
            <option value="">{he.mvp.choose}</option>
            {orderOptions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </Select>
        </Field>
        {form.orderId ? (
          <OrderProductSelect
            key={form.orderId}
            orderId={form.orderId}
            value={form.productId ?? ""}
            onChange={(productId) => set("productId", productId)}
          />
        ) : (
          <Field label={he.mvp.product}>
            <Select disabled value="">
              <option value="">{he.mvp.chooseOrderFirst}</option>
            </Select>
          </Field>
        )}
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
  if (overlay === "addInfluencer") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {field("name", he.mvp.influencerName)}
        {field("commissionValue", he.mvp.commission)}
        <p className="page-sub sm:col-span-2">{he.mvp.commissionHint}</p>
        <Button onClick={() => void act("saveInfluencer")}>{he.mvp.addInfluencer}</Button>
      </div>
    );
  }
  if (overlay === "addCoupon") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {field("code", he.mvp.coupon)}
        {select(
          "influencerId",
          he.mvp.influencer,
          influencers.map((row) => ({ id: String(row.id), label: String(row.name) })),
          he.mvp.noInfluencer,
        )}
        {field("discountValue", he.mvp.discount)}
        <Button className="self-end" onClick={() => void act("saveCoupon")}>
          {he.mvp.addCoupon}
        </Button>
      </div>
    );
  }
  if (overlay === "addPromotion") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {field("name", he.mvp.promotionName)}
        {select("giftProductId", he.mvp.giftProduct, products)}
        {field("giftQuantity", he.mvp.giftQty)}
        {field("couponCode", he.mvp.promoCoupon)}
        {field("minimumSpend", he.mvp.minimum)}
        <Button className="self-end" onClick={() => void act("savePromotion")}>
          {he.mvp.addPromotion}
        </Button>
      </div>
    );
  }
  if (overlay === "checkPromotions") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {field("couponCode", he.mvp.coupon)}
        {field("spend", he.mvp.spend)}
        <Button onClick={() => void act("previewPromotion")}>{he.mvp.checkPromotionsRun}</Button>
      </div>
    );
  }
  return null;
}
