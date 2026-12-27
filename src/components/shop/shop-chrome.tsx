"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { SHOP_CATEGORIES } from "@/db/storefront-catalog";
import { useShopCart } from "./cart-context";

export function ShopChrome({ children }: { children: ReactNode }) {
  const { count } = useShopCart();
  const router = useRouter();
  const [query, setQuery] = useState("");

  return (
    <div className="shop">
      <div className="shop-demo">
        חנות הדגמה לפי עיצוב PlaySmart · הקטלוג סינתטי · התשלום מדומה · ההזמנה נכנסת למחסן
      </div>
      <header className="shop-top">
        <div className="shop-top-inner">
          <Link href="/shop" className="shop-logo">
            <strong>PlaySmart</strong>
            <span>מוצרים ומשחקים חינוכיים</span>
          </Link>
          <form
            className="shop-search"
            onSubmit={(event) => {
              event.preventDefault();
              router.push(`/shop/all?q=${encodeURIComponent(query.trim())}`);
            }}
          >
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="חיפוש מוצר"
              aria-label="חיפוש מוצרים"
            />
            <button type="submit">חיפוש</button>
          </form>
          <div className="shop-tools">
            <span>08-9359935</span>
            <Link href="/shop/cart" className="shop-cart-link">
              סל קניות ({count})
            </Link>
          </div>
        </div>
      </header>
      <nav className="shop-nav">
        <div className="shop-wrap shop-nav-inner">
          <Link href="/shop/all">כל המוצרים</Link>
          {SHOP_CATEGORIES.map((category) => (
            <Link key={category.id} href={`/shop/all?cat=${category.id}`}>
              {category.label}
            </Link>
          ))}
          <Link href="/shop/all?age=3%2B">חיפוש לפי גיל</Link>
        </div>
      </nav>
      {children}
      <footer className="shop-footer">
        <div className="shop-wrap">
          <p>PlaySmart · חנות הדגמה להזמנות מחסן</p>
          <p>איסוף עצמי: גד פינשטיין 13, רחובות</p>
          <p>טלפון 08-9359935 · אין חיוב אשראי באתר זה</p>
        </div>
      </footer>
    </div>
  );
}
