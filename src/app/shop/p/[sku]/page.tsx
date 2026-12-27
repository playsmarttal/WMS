import { Suspense } from "react";
import { ShopProductClient } from "./product-client";

export const instant = false;

export default async function ShopProductPage({
  params,
}: {
  params: Promise<{ sku: string }>;
}) {
  const { sku } = await params;
  return (
    <Suspense
      fallback={
        <main className="shop-section">
          <div className="shop-wrap">טוען מוצר…</div>
        </main>
      }
    >
      <ShopProductClient sku={sku} />
    </Suspense>
  );
}
