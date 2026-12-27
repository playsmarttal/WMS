import type { ReactNode } from "react";
import { Suspense } from "react";
import { Assistant } from "next/font/google";
import { ShopCartProvider } from "@/components/shop/cart-context";
import { ShopChrome } from "@/components/shop/shop-chrome";
import "./shop.css";

const assistant = Assistant({
  subsets: ["hebrew", "latin"],
  variable: "--font-assistant",
});

export default function ShopLayout({ children }: { children: ReactNode }) {
  return (
    <div className={assistant.variable}>
      <ShopCartProvider>
        <Suspense fallback={<div className="shop">טוען חנות…</div>}>
          <ShopChrome>{children}</ShopChrome>
        </Suspense>
      </ShopCartProvider>
    </div>
  );
}
