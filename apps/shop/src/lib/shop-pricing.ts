export type ShopDelivery = "courier" | "pickup_point" | "self_pickup" | "express";

export function shippingFee(delivery: ShopDelivery, subtotal: number): number {
  if (delivery === "self_pickup") return 0;
  if (delivery === "pickup_point") return subtotal >= 199 ? 0 : 15;
  if (delivery === "express") {
    if (subtotal >= 599) return 9.9;
    if (subtotal >= 399) return 19.9;
    return 39;
  }
  return subtotal >= 349 ? 0 : 25;
}

export function deliveryToWarehouse(delivery: ShopDelivery): {
  deliveryMethod: "courier" | "store_run" | "self_pickup";
  type: "standard" | "same_day";
} {
  if (delivery === "self_pickup") return { deliveryMethod: "self_pickup", type: "standard" };
  if (delivery === "pickup_point") return { deliveryMethod: "store_run", type: "standard" };
  if (delivery === "express") return { deliveryMethod: "courier", type: "same_day" };
  return { deliveryMethod: "courier", type: "standard" };
}
