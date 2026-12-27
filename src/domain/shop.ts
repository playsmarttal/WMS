import { STOREFRONT_BY_SKU, type ShopCategoryId } from "@/db/storefront-catalog";
import { createSimulatedOrder } from "@/domain/orders";
import { listStockOnHand } from "@/domain/stock";
import {
  deliveryToWarehouse,
  shippingFee,
  type ShopDelivery,
} from "@/lib/shop-pricing";

export type { ShopDelivery };
export { deliveryToWarehouse, shippingFee };

export type ShopCatalogItem = {
  id: string;
  sku: string;
  barcode: string;
  description: string;
  category: ShopCategoryId;
  recommendedAge: string | null;
  consumerPrice: string;
  available: number;
  sizeClass: string;
};

export async function listShopCatalog(): Promise<ShopCatalogItem[]> {
  const stock = await listStockOnHand();
  return stock
    .map((row) => {
      const meta = STOREFRONT_BY_SKU.get(row.sku);
      return {
        id: row.productId,
        sku: row.sku,
        barcode: row.barcode,
        description: row.description,
        category: meta?.category ?? "thinking",
        recommendedAge: row.recommendedAge,
        consumerPrice: String(row.consumerPrice),
        available: row.available,
        sizeClass: row.sizeClass,
      };
    })
    .sort((a, b) => a.sku.localeCompare(b.sku));
}

export async function getShopProduct(sku: string) {
  const items = await listShopCatalog();
  return items.find((item) => item.sku === sku) ?? null;
}

export async function checkoutShopOrder(input: {
  recipientName: string;
  recipientPhone: string;
  recipientEmail?: string | null;
  shipStreet: string;
  shipHouseNumber?: string;
  shipCity: string;
  delivery: ShopDelivery;
  notes?: string | null;
  lines: Array<{ productId: string; quantity: number }>;
}) {
  if (!input.lines.length) throw new Error("הסל ריק");
  const catalog = await listShopCatalog();
  const byId = new Map(catalog.map((item) => [item.id, item]));

  let subtotal = 0;
  for (const line of input.lines) {
    const product = byId.get(line.productId);
    if (!product) throw new Error("מוצר לא נמצא");
    if (line.quantity < 1) throw new Error("כמות לא תקינה");
    if (product.available < line.quantity) {
      throw new Error(`${product.description} אזל במלאי`);
    }
    subtotal += Number(product.consumerPrice) * line.quantity;
  }

  const fee = shippingFee(input.delivery, subtotal);
  const mapped = deliveryToWarehouse(input.delivery);
  const noteParts = [
    "הזמנת חנות הדגמה · תשלום מדומה · אין חיוב",
    input.recipientEmail ? `אימייל ${input.recipientEmail}` : null,
    `משלוח ${fee.toFixed(2)} ₪`,
    input.notes?.trim() || null,
  ].filter(Boolean);

  const result = await createSimulatedOrder({
    channelName: "website",
    type: mapped.type,
    priceTier: "consumer",
    notes: noteParts.join(" · "),
    deliveryMethod: mapped.deliveryMethod,
    recipientName: input.recipientName,
    recipientPhone: input.recipientPhone,
    shipStreet: input.shipStreet,
    shipHouseNumber: input.shipHouseNumber,
    shipCity: input.shipCity,
    lines: input.lines.map((line) => ({
      productId: line.productId,
      quantity: line.quantity,
      type: "purchased" as const,
    })),
    allocate: true,
  });

  return {
    order: result.order,
    allocation: result.allocation,
    duplicate: "duplicate" in result ? result.duplicate : false,
    subtotal,
    shipping: fee,
    total: subtotal + fee,
  };
}
