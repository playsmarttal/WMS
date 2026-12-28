import { STOREFRONT_BY_SKU } from "@/db/storefront-catalog";
import { listStockOnHand } from "@/domain/stock";

export async function listWarehouseCatalog() {
  const stock = await listStockOnHand();
  return stock
    .map((row) => ({
      id: row.productId,
      sku: row.sku,
      barcode: row.barcode,
      description: row.description,
      category: STOREFRONT_BY_SKU.get(row.sku)?.category ?? "thinking",
      recommendedAge: row.recommendedAge,
      consumerPrice: String(row.consumerPrice),
      available: row.available,
      sizeClass: row.sizeClass,
    }))
    .sort((a, b) => a.sku.localeCompare(b.sku));
}
