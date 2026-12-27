import {
  serviceHeaders,
  warehouseBaseUrl,
  type WarehouseCatalogItem,
  type WarehouseOrderRequest,
} from "@playsmart/contract";

async function warehouseJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${warehouseBaseUrl()}${path}`, {
    ...init,
    headers: { ...serviceHeaders(), ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `Warehouse ${response.status}`);
  return data;
}

export async function fetchCatalog(): Promise<WarehouseCatalogItem[]> {
  const data = await warehouseJson<{ products: WarehouseCatalogItem[] }>("/api/warehouse/catalog");
  return data.products ?? [];
}

export async function createOrder(body: WarehouseOrderRequest) {
  return warehouseJson<{ order: { id: string; externalId: string }; allocation: unknown; duplicate?: boolean }>(
    "/api/warehouse/orders",
    { method: "POST", body: JSON.stringify(body) },
  );
}
