import {
  STORES,
  idbClear,
  idbGetAll,
  idbMetaGet,
  idbMetaSet,
  idbPutAll,
} from "@/lib/idb";

/** Catalog product shape used by client cache (subset of DB row). */
export type CatalogProduct = {
  id: string;
  sku: string;
  barcode: string;
  description: string;
  consumerPrice: string;
  storePrice: string | null;
};

const META_FETCHED_AT = "catalogFetchedAt";
/** Refresh catalog from network after this TTL. */
export const CATALOG_TTL_MS = 30 * 60 * 1000;

export function isCatalogStale(fetchedAt: number | undefined, now = Date.now()): boolean {
  if (fetchedAt == null) return true;
  return now - fetchedAt > CATALOG_TTL_MS;
}

async function readCachedProducts(): Promise<CatalogProduct[]> {
  return idbGetAll<CatalogProduct>(STORES.catalog);
}

async function writeCachedProducts(products: CatalogProduct[]): Promise<void> {
  await idbClear(STORES.catalog);
  await idbPutAll(STORES.catalog, products);
  await idbMetaSet(META_FETCHED_AT, Date.now());
}

async function fetchCatalogFromNetwork(): Promise<CatalogProduct[]> {
  const res = await fetch("/api/catalog");
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Failed to load catalog");
  const products = (data.products ?? []) as CatalogProduct[];
  await writeCachedProducts(products);
  return products;
}

/**
 * Returns catalog products, preferring IndexedDB when fresh.
 * Stale/missing cache triggers a network refresh; on network failure,
 * returns stale cache if available.
 */
export async function getCatalog(options?: {
  forceRefresh?: boolean;
}): Promise<{ products: CatalogProduct[]; fromCache: boolean }> {
  const fetchedAt = await idbMetaGet<number>(META_FETCHED_AT);
  const cached = await readCachedProducts();
  const stale = isCatalogStale(fetchedAt);

  if (!options?.forceRefresh && cached.length > 0 && !stale) {
    return { products: cached, fromCache: true };
  }

  try {
    const products = await fetchCatalogFromNetwork();
    return { products, fromCache: false };
  } catch (err) {
    if (cached.length > 0) {
      return { products: cached, fromCache: true };
    }
    throw err;
  }
}

/** Warm IndexedDB in the background (safe to call on app mount). */
export function prefetchCatalog(): void {
  void getCatalog().catch(() => {
    /* ignore warm failures */
  });
}

export async function findProductByBarcode(
  barcode: string,
): Promise<CatalogProduct | undefined> {
  const needle = barcode.trim();
  if (!needle) return undefined;
  const { products } = await getCatalog();
  return products.find(
    (p) => p.barcode === needle || p.sku === needle,
  );
}
