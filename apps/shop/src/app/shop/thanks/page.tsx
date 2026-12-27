"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

function Thanks() {
  const params = useSearchParams();
  const order = params.get("order");
  return (
    <main className="shop-section">
      <div className="shop-wrap shop-panel">
        <h1>ההזמנה התקבלה</h1>
        <p>התשלום היה מדומה. ההזמנה נכנסה למחסן בערוץ האתר.</p>
        {order && <p>מספר הזמנה: {order}</p>}
        <p>
          <Link href="/shop">חזרה לחנות</Link>
          {" · "}
          <Link href="/desk">שולחן ההזמנות במחסן</Link>
        </p>
      </div>
    </main>
  );
}

export default function ShopThanksPage() {
  return (
    <Suspense>
      <Thanks />
    </Suspense>
  );
}
