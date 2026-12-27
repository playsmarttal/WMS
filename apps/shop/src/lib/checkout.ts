import { deliveryToWarehouse, shippingFee, type ShopDelivery } from "@/lib/shop-pricing";
import { createOrder, fetchCatalog } from "@/lib/warehouse";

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
  const catalog = await fetchCatalog();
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

  const result = await createOrder({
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
    duplicate: result.duplicate ?? false,
    subtotal,
    shipping: fee,
    total: subtotal + fee,
  };
}
