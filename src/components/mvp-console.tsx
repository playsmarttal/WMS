"use client";

import { useEffect, useMemo, useState } from "react";
import { ScreenGate } from "@/components/screen-gate";
import type { Screen } from "@/domain/access";

type Row = Record<string, unknown>;

export function MvpConsole({
  screen,
  title,
  view,
}: {
  screen: Screen;
  title: string;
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
    if (!res.ok) throw new Error(json.error ?? "שגיאה");
    setData(json);
    if (view !== "users" && view !== "policies" && view !== "settings") {
      const lookupRes = await fetch("/api/mvp?view=lookups");
      if (lookupRes.ok) setLookups(await lookupRes.json());
    }
  }

  useEffect(() => {
    load().catch((err: Error) => setError(err.message));
    // The first load uses the URL. Later loads are triggered by actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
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
      setError(json.error ?? "שגיאה");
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
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-6">
        <h1 className="text-3xl font-semibold">{title}</h1>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-red-800">{error}</p>}
        <Form view={view} form={form} setForm={setForm} act={act} lookups={lookups} reload={() => void load()} />
        <label className="flex flex-col gap-1 text-sm">
          סינון
          <input
            className="rounded-lg border border-zinc-300 px-3 py-2"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
        </label>
        <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-white">
          <table className="min-w-full text-right text-sm">
            <tbody>
              {rows.map((row, index) => (
                <tr key={String(row.id ?? index)} className="border-t border-zinc-100">
                  <td className="px-3 py-2">{summarize(row)}</td>
                  {view === "users" && (
                    <td className="px-3 py-2">
                      <button
                        className="rounded-lg border px-3 py-1"
                        onClick={() =>
                          void act("setUserActive", {
                            id: String(row.id),
                            active: row.active ? "false" : "true",
                          })
                        }
                      >
                        {row.active ? "השבתה" : "הפעלה"}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {view === "orders" && (
          <p className="text-sm text-zinc-600">בקשות ממתינות: {JSON.stringify(data?.requests ?? [])}</p>
        )}
        {view === "reports" && (
          <div className="rounded-xl border border-zinc-200 bg-white p-4 text-sm">
            <p>רבי מכר: {JSON.stringify(data?.bestSellers ?? [])}</p>
            <p className="mt-2">איטיים: {JSON.stringify(data?.slowMovers ?? [])}</p>
            <p className="mt-2">עמלות: {JSON.stringify(data?.commissions ?? [])}</p>
          </div>
        )}
        {view === "promotions" && (
          <div className="rounded-xl border border-zinc-200 bg-white p-4 text-sm">
            <p>קופונים: {JSON.stringify(data?.coupons ?? [])}</p>
            <p className="mt-2">משפיענים: {JSON.stringify(data?.influencers ?? [])}</p>
            <p className="mt-2">תצוגה: {JSON.stringify(data?.preview ?? [])}</p>
          </div>
        )}
        {view === "notices" && (
          <pre className="whitespace-pre-wrap rounded-xl border border-zinc-200 bg-white p-4 text-sm">
            {JSON.stringify(data?.deadLetters ?? [], null, 2)}
          </pre>
        )}
      </main>
    </ScreenGate>
  );
}

function summarize(row: Row) {
  return Object.entries(row)
    .filter(([key]) => !["createdAt", "updatedAt", "googleSubject"].includes(key))
    .slice(0, 10)
    .map(([key, value]) => `${key}: ${formatValue(value)}`)
    .join(" · ");
}

function formatValue(value: unknown) {
  if (Array.isArray(value)) return value.join(", ");
  if (value && typeof value === "object") return JSON.stringify(value);
  return String(value ?? "");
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
    <label key={key} className="flex flex-col gap-1 text-sm">
      {label}
      <input
        className="rounded-lg border border-zinc-300 px-3 py-2"
        value={form[key] ?? ""}
        onChange={(event) => set(key, event.target.value)}
      />
    </label>
  );
  const select = (key: string, label: string, options: Array<{ id: string; label: string }>) => (
    <label key={key} className="flex flex-col gap-1 text-sm">
      {label}
      <select
        className="rounded-lg border border-zinc-300 px-3 py-2"
        value={form[key] ?? ""}
        onChange={(event) => set(key, event.target.value)}
      >
        <option value="">בחירה</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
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
      <div className="grid gap-2 sm:grid-cols-2">
        {field("id", "מזהה לעדכון")}
        {field("name", "שם")}
        {field("email", "אימייל")}
        {field("username", "שם משתמש")}
        {field("phone", "טלפון")}
        {select("role", "תפקיד", [
          { id: "picker", label: "ליקוט" },
          { id: "packer", label: "אריזה" },
          { id: "receiving", label: "קבלה" },
          { id: "operations", label: "תפעול" },
          { id: "sales", label: "מכירות" },
          { id: "marketing", label: "שיווק" },
          { id: "purchasing", label: "רכש" },
          { id: "developer", label: "פיתוח" },
          { id: "admin", label: "ניהול" },
        ])}
        <button className="rounded-lg bg-blue-700 px-4 py-2 text-white" onClick={() => void act("saveUser")}>
          שמירת משתמש
        </button>
      </div>
    );
  }
  if (view === "products") {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {select("id", "מוצר לעריכה", products)}
        {field("sku", "מק״ט")}
        {field("barcode", "ברקוד")}
        {field("description", "תיאור")}
        {field("consumerPrice", "מחיר צרכן")}
        {field("storePrice", "מחיר חנות")}
        {field("sizeClass", "גודל")}
        {field("recommendedAge", "גיל")}
        {field("lengthCm", "אורך")}
        {field("widthCm", "רוחב")}
        {field("heightCm", "גובה")}
        {field("supplierName", "ספק")}
        {field("csv", "ייבוא CSV")}
        <button className="rounded-lg bg-blue-700 px-4 py-2 text-white" onClick={() => void act("saveProduct")}>
          שמירת מוצר
        </button>
        <button className="rounded-lg border px-4 py-2" onClick={() => void act("importProducts")}>
          ייבוא
        </button>
      </div>
    );
  }
  if (view === "locations") {
    return (
      <div className="grid gap-2 sm:grid-cols-3">
        {field("row", "שורה")}
        {field("column", "עמודה")}
        {field("bin", "תא")}
        {select("productId", "מוצר", products)}
        {select("fromLocationId", "ממיקום", locationOptions)}
        {select("toLocationId", "למיקום", locationOptions)}
        {field("quantity", "כמות")}
        {field("reason", "סיבת תיקון")}
        <button className="rounded-lg bg-blue-700 px-4 py-2 text-white" onClick={() => void act("saveLocation")}>
          מיקום חדש
        </button>
        <button className="rounded-lg border px-4 py-2" onClick={() => void act("moveStock")}>
          העברה
        </button>
        <button className="rounded-lg border px-4 py-2" onClick={() => void act("adjustStock", { locationId: form.toLocationId || form.fromLocationId })}>
          תיקון מלאי
        </button>
      </div>
    );
  }
  if (view === "receiving") {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {field("supplierName", "ספק")}
        {select("productId", "מוצר", products)}
        {field("quantity", "כמות")}
        {field("unitCost", "עלות")}
        {field("purchaseOrderId", "הזמנת רכש")}
        {field("receivedQty", "התקבל")}
        {field("damagedQty", "פגום")}
        {select("locationId", "מיקום מוצע", locationOptions)}
        {field("locationBarcode", "סריקת מיקום")}
        <button className="rounded-lg bg-blue-700 px-4 py-2 text-white" onClick={() => void act("createPurchaseOrder")}>
          יצירת רכש
        </button>
        <button className="rounded-lg border px-4 py-2" onClick={() => void act("receivePurchaseOrder")}>
          קבלה
        </button>
      </div>
    );
  }
  if (view === "orders") {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {select("orderId", "הזמנה", orderOptions)}
        {field("detail", "פירוט")}
        {field("requestId", "בקשה")}
        <button className="rounded-lg bg-blue-700 px-4 py-2 text-white" onClick={() => void act("requestOrderChange", { kind: "cancel" })}>
          ביטול
        </button>
        <button className="rounded-lg border px-4 py-2" onClick={() => void act("requestOrderChange", { kind: "edit" })}>
          עריכה
        </button>
        <button className="rounded-lg border px-4 py-2" onClick={() => void act("decideOrderChange", { approve: "true" })}>
          אישור תפעול
        </button>
        <button className="rounded-lg border px-4 py-2" onClick={() => void act("unpackOrder")}>
          פריקה ותווית מחדש
        </button>
      </div>
    );
  }
  if (view === "returns") {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {select("orderId", "הזמנה", orderOptions)}
        {select("productId", "מוצר", products)}
        {field("quantity", "כמות")}
        {select("locationId", "מיקום", locationOptions)}
        {select("disposition", "טיפול", [
          { id: "restock", label: "החזרה למלאי" },
          { id: "write_off", label: "גריטה" },
          { id: "return_to_supplier", label: "החזרה לספק" },
        ])}
        <button className="rounded-lg bg-blue-700 px-4 py-2 text-white" onClick={() => void act("createReturn")}>
          רישום החזרה
        </button>
      </div>
    );
  }
  if (view === "counts") {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {select("productId", "מוצר", products)}
        {select("locationId", "מיקום", locationOptions)}
        {field("basketBarcode", "סלסלה")}
        {field("taskId", "משימה")}
        {field("countedQty", "נספר")}
        <button className="rounded-lg bg-blue-700 px-4 py-2 text-white" onClick={() => void act("createCount")}>
          פתיחת ספירה
        </button>
        <button className="rounded-lg border px-4 py-2" onClick={() => void act("submitCount")}>
          הגשה
        </button>
        <button className="rounded-lg border px-4 py-2" onClick={() => void act("decideCount", { approve: "true" })}>
          אישור
        </button>
      </div>
    );
  }
  if (view === "policies" || view === "settings") {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {field("key", "מפתח")}
        {field("value", "ערך")}
        <button
          className="rounded-lg bg-blue-700 px-4 py-2 text-white"
          onClick={() => void act(view === "policies" ? "savePolicy" : "saveSetting")}
        >
          שמירה
        </button>
      </div>
    );
  }
  if (view === "promotions") {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {field("name", "משפיען או מבצע")}
        {field("commissionValue", "עמלה")}
        {field("code", "קופון")}
        {field("influencerId", "משפיען")}
        {field("discountValue", "הנחה")}
        {select("giftProductId", "מוצר מתנה", products)}
        {field("giftQuantity", "כמות מתנה")}
        {field("couponCode", "קופון למבצע")}
        {field("minimumSpend", "מינימום")}
        {field("spend", "סכום לתצוגה")}
        <button className="rounded-lg border px-4 py-2" onClick={() => void act("saveInfluencer")}>
          משפיען
        </button>
        <button className="rounded-lg border px-4 py-2" onClick={() => void act("saveCoupon")}>
          קופון
        </button>
        <button className="rounded-lg bg-blue-700 px-4 py-2 text-white" onClick={() => void act("savePromotion", { name: form.name })}>
          מבצע
        </button>
        <button className="rounded-lg border px-4 py-2" onClick={() => void act("previewPromotion")}>
          תצוגה
        </button>
      </div>
    );
  }
  if (view === "history") {
    return (
      <div className="grid gap-2">
        {select("productId", "מוצר", products)}
        <a className="text-blue-700" href={`/history?productId=${form.productId ?? ""}`}>
          הצגה
        </a>
      </div>
    );
  }
  if (view === "reports") {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        {field("status", "סטטוס")}
        {select("productId", "מוצר", products)}
        {field("from", "מתאריך")}
        {field("to", "עד תאריך")}
        <button className="rounded-lg bg-blue-700 px-4 py-2 text-white" onClick={reload}>
          סינון דוח
        </button>
      </div>
    );
  }
  if (view === "notices") {
    return (
      <div className="grid gap-2">
        {field("id", "תור כשל")}
        <button className="rounded-lg border px-4 py-2" onClick={() => void act("replayDeadLetter")}>
          הרצה מחדש
        </button>
      </div>
    );
  }
  return null;
}
