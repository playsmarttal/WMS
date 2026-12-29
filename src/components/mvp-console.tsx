"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FilterBar, useTableFilters, type ColumnFilter } from "@/components/filter-bar";
import { EditRecipientsLink } from "@/components/edit-recipients-link";
import { NotificationSettings } from "@/components/notification-settings";
import { Overlay } from "@/components/overlay";
import { OpenFailures } from "@/components/open-failures";
import { usePagedRows } from "@/components/pagination";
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
import { WaitingNotice } from "@/components/waiting-notice";
import type { Screen } from "@/domain/access";
import { roleLabel } from "@/domain/access";
import { isNotificationSetting } from "@/domain/notify";
import { matchesTableFilters } from "@/domain/table-filters";
import { channelName, TestNoticeForm, type NoticeChannel } from "@/components/test-notice-form";
import { he } from "@/i18n/he";
import type { FailureRow } from "@/lib/failure-text";
import { historyReasonLabel, ledgerTypeLabel } from "@/lib/history-labels";
import { applyTheme, isThemePreference, writeThemePreference } from "@/lib/theme";
import { formatWarehouseStamp } from "@/lib/warehouse-time";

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

const FORM_VIEWS = new Set([
  "users",
  "products",
  "locations",
  "orders",
  "receiving",
  "returns",
  "counts",
  "promotions",
  "reports",
  "notices",
]);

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
    if (view === "reports") {
      for (const key of ["status", "productId", "from", "to"]) {
        const value = form[key] || params.get(key);
        if (value) query.set(key, value);
      }
    }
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
    if (view !== "users" && view !== "policies" && view !== "settings") {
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
    if (view === "reports") return ((data?.counts as Row[] | undefined) ?? []);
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

  const overlayTitle =
    overlay === "addProduct"
      ? he.mvp.addProduct
      : overlay === "editProduct"
        ? he.mvp.editProductAction
        : overlay === "importProducts"
          ? he.mvp.import
          : overlay === "newLocation"
            ? he.mvp.newLocationAction
            : overlay === "moveStock"
              ? he.mvp.moveStockAction
              : overlay === "adjustStock"
                ? he.mvp.adjustStockAction
                : view === "notices"
                  ? he.mvp.sendTestNotice
                  : he.mvp.openForm;

  return (
    <ScreenGate screen={screen}>
      <Page>
        <PageHeader
          title={VIEW_TITLE[view] ?? title}
          subtitle={
            view === "orders"
              ? he.mvp.deskSubtitle
              : view === "reports"
                ? he.mvp.reportsHint
                : undefined
          }
          action={
            FORM_VIEWS.has(view) ? (
              <div className="flex flex-wrap gap-2">
                {view === "products" && (
                  <>
                    <Button
                      onClick={() => {
                        setForm({});
                        setOverlay("addProduct");
                      }}
                    >
                      {he.mvp.addProduct}
                    </Button>
                    <Button
                      tone="secondary"
                      onClick={() => {
                        setForm({});
                        setOverlay("importProducts");
                      }}
                    >
                      {he.mvp.import}
                    </Button>
                  </>
                )}
                {view === "locations" && (
                  <>
                    <Button onClick={() => setOverlay("newLocation")}>{he.mvp.newLocationAction}</Button>
                    <Button tone="secondary" onClick={() => setOverlay("moveStock")}>
                      {he.mvp.moveStockAction}
                    </Button>
                    <Button tone="secondary" onClick={() => setOverlay("adjustStock")}>
                      {he.mvp.adjustStockAction}
                    </Button>
                  </>
                )}
                {view !== "products" && view !== "locations" && (
                  <Button onClick={() => setOverlay("form")}>
                    {view === "notices" ? he.mvp.sendTestNotice : he.mvp.openForm}
                  </Button>
                )}
              </div>
            ) : undefined
          }
        />
        {error && <p className="banner banner-danger">{error}</p>}
        {!data && !error && <WaitingNotice />}

        {view === "notices" && (
          <>
          <OpenFailures rows={(data?.deadLetters as FailureRow[] | undefined) ?? []} onChanged={() => load()} />
          <Card>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold">{he.mvp.notifyChannels}</h2>
              <EditRecipientsLink className="btn btn-secondary">{he.mvp.editRecipients}</EditRecipientsLink>
            </div>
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
                  {row.failureRecipients != null && (
                    <p className="mt-2 text-sm font-bold">{he.mvp.recipientsGift}</p>
                  )}
                  <p className="mt-2 text-sm">
                    <span className="ltr break-words">{row.recipients || "—"}</span>
                  </p>
                  {row.failureRecipients != null && (
                    <>
                      <p className="mt-2 text-sm font-bold">{he.mvp.recipientsFailure}</p>
                      <p className="mt-2 text-sm">
                        <span className="ltr break-words">{row.failureRecipients || "—"}</span>
                      </p>
                    </>
                  )}
                </div>
              ))}
            </div>
          </Card>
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
              act={act}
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
          <Card>
            <h2 className="text-lg font-bold">{he.mvp.pendingRequests}</h2>
            <RowsTable view="requests" rows={(data?.requests as Row[] | undefined) ?? []} act={act} />
          </Card>
        )}
        {view === "reports" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.orderCounts}</h2>
              <ReportBars
                rows={((data?.counts as Row[] | undefined) ?? []).map((row) => ({
                  label: he.status[String(row.status ?? "") as keyof typeof he.status] ?? String(row.status ?? ""),
                  value: Number(row.count ?? 0),
                }))}
              />
            </Card>
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.bestSellers}</h2>
              <ReportBars
                rows={((data?.bestSellers as Row[] | undefined) ?? []).map((row) => ({
                  label: String(row.sku ?? ""),
                  value: Number(row.qty ?? 0),
                }))}
              />
            </Card>
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.slowMovers}</h2>
              <RowsTable view="ranked" rows={(data?.slowMovers as Row[] | undefined) ?? []} act={act} />
            </Card>
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.commissions}</h2>
              <ReportBars
                rows={((data?.commissions as Row[] | undefined) ?? []).map((row) => ({
                  label: String(row.influencer ?? ""),
                  value: Math.round(Number(row.commissionBase ?? 0)),
                }))}
              />
              <RowsTable view="generic" rows={(data?.commissions as Row[] | undefined) ?? []} act={act} />
            </Card>
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.stockLevels}</h2>
              <ReportBars
                rows={((data?.stock as Row[] | undefined) ?? []).map((row) => ({
                  label: String(row.sku ?? ""),
                  value: Number(row.onHand ?? 0),
                }))}
              />
            </Card>
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.cashFlow}</h2>
              <p className="page-sub">
                {he.mvp.cashTotal}: {Number((data?.cashFlow as { total?: number } | undefined)?.total ?? 0)}
              </p>
              <ReportBars
                rows={(((data?.cashFlow as { days?: Row[] } | undefined)?.days) ?? []).map((row) => ({
                  label: String(row.day ?? ""),
                  value: Math.round(Number(row.amount ?? 0)),
                }))}
              />
            </Card>
          </div>
        )}
        {view === "promotions" && (
          <div className="grid gap-4 lg:grid-cols-3">
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.coupons}</h2>
              <RowsTable view="coupons" rows={(data?.coupons as Row[] | undefined) ?? []} act={act} />
            </Card>
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.influencers}</h2>
              <RowsTable view="influencers" rows={(data?.influencers as Row[] | undefined) ?? []} act={act} />
            </Card>
            <Card>
              <h2 className="mb-3 text-lg font-bold">{he.mvp.preview}</h2>
              <RowsTable view="promotions" rows={(data?.preview as Row[] | undefined) ?? []} act={act} />
            </Card>
          </div>
        )}
        {view === "notices" && (
          <Card>
            <h2 className="mb-3 text-lg font-bold">{he.mvp.deadLetter}</h2>
            <RowsTable view="generic" rows={(data?.deadLetters as Row[] | undefined) ?? []} act={act} />
          </Card>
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
              <Form
                view={view}
                overlay={overlay}
                form={form}
                setForm={setForm}
                act={act}
                lookups={lookups}
                reload={() => void load()}
              />
            )}
          </Overlay>
        )}
      </Page>
    </ScreenGate>
  );
}

function ReportBars({ rows }: { rows: Array<{ label: string; value: number }> }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  if (rows.length === 0) return <p className="page-sub">{he.mvp.empty}</p>;
  return (
    <div className="report-bars">
      {rows.map((row) => (
        <div key={row.label} className="report-bar-row">
          <span className="truncate">{row.label}</span>
          <span className="report-bar-track">
            <span className="report-bar-fill" style={{ width: `${(row.value / max) * 100}%` }} />
          </span>
          <Ltr>{row.value}</Ltr>
        </div>
      ))}
    </div>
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
        <RowsTable view="history" resetKey={productId} rows={rows} act={async () => undefined} />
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
  act,
  onEditProduct,
  resetKey,
}: {
  view: string;
  rows: Row[];
  act: (action: string, extra?: Record<string, string>) => Promise<void>;
  onEditProduct?: (row: Row) => void;
  resetKey?: string;
}) {
  const columns = columnsFor(view, rows);
  const { pageRows, pager } = usePagedRows(rows, resetKey);
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{labelFor(column)}</th>
            ))}
            {view === "users" && <th>{he.mvp.active}</th>}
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
    users: ["name", "username", "email", "phone", "roles", "active"],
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
    reports: ["status", "count"],
    notices: ["kind", "channel", "recipients", "subject", "body", "status"],
    history: ["createdAt", "kind", "type", "quantity", "externalId", "reason"],
    requests: ["kind", "status", "detail"],
    ranked: ["sku", "qty"],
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
  reload,
}: {
  view: string;
  overlay: string;
  form: Record<string, string>;
  setForm: (next: Record<string, string>) => void;
  act: (action: string, extra?: Record<string, string>) => Promise<void>;
  lookups: Record<string, Row[]>;
  reload: () => void;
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
  if (view === "promotions") {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {field("name", he.mvp.influencer)}
        {field("commissionValue", he.mvp.commission)}
        <p className="page-sub sm:col-span-2">{he.mvp.commissionHint}</p>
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
  return null;
}
