"use client";

import { useEffect, useState } from "react";
export type ShopCatalogItem = {
  id: string;
  sku: string;
  barcode: string;
  description: string;
  category: string;
  recommendedAge: string | null;
  consumerPrice: string;
  available: number;
  sizeClass: string;
};

export function useShopCatalog() {
  const [products, setProducts] = useState<ShopCatalogItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    fetch("/api/shop/catalog")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "טעינת הקטלוג נכשלה");
        setProducts(data.products ?? []);
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setReady(true));
  }, []);

  return { products, error, ready };
}

export function formatIls(value: number | string) {
  return `₪${Number(value).toFixed(2)}`;
}

export const CATEGORY_ART: Record<string, string> = {
  thinking: "🧩",
  create: "🎨",
  build: "🛠️",
  toddler: "🧸",
  tech: "🤖",
};
