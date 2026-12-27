"use client";

import Link from "next/link";
import { ProductCard } from "@/components/shop/product-card";
import { useShopCatalog } from "@/components/shop/use-shop-catalog";
import { SHOP_CATEGORIES } from "@/db/storefront-catalog";

const AGES = ["0+", "1+", "3+", "5+", "8+"];

export default function ShopHomePage() {
  const { products, error, ready } = useShopCatalog();
  const featured = products.slice(0, 10);
  const gifts = products.filter((item) => Number(item.consumerPrice) <= 100).slice(0, 8);

  return (
    <main>
      <section className="shop-hero">
        <div className="shop-wrap">
          <h1>משחקים חינוכיים, לילדים, חנות משחקים</h1>
          <p>
            חנות הדגמה להזמנות מחסן. בוחרים מוצרים, ממלאים סל, ומסיימים בתשלום מדומה.
            ההזמנה נוצרת בערוץ האתר של המחסן.
          </p>
        </div>
      </section>

      <section className="shop-section">
        <div className="shop-wrap">
          <h2>לפי תחומי עניין</h2>
          <div className="shop-cats">
            {SHOP_CATEGORIES.map((category) => (
              <Link key={category.id} className="shop-chip" href={`/shop/all?cat=${category.id}`}>
                {category.label}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="shop-section">
        <div className="shop-wrap">
          <h2>לפי גילאים</h2>
          <div className="shop-ages">
            {AGES.map((age) => (
              <Link key={age} className="shop-chip" href={`/shop/all?age=${encodeURIComponent(age)}`}>
                גילאי {age}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="shop-section">
        <div className="shop-wrap">
          <h2>הנמכרים ביותר החודש</h2>
          {!ready && <p>טוען קטלוג…</p>}
          {error && <p>{error}</p>}
          <div className="shop-grid">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </section>

      <section className="shop-section">
        <div className="shop-wrap">
          <h2>מתנות עד 100 ₪</h2>
          <div className="shop-grid">
            {gifts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
          <p style={{ marginTop: "1rem" }}>
            <Link href="/shop/all">לכל המוצרים</Link>
          </p>
        </div>
      </section>
    </main>
  );
}
