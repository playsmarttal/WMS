"use client";

import { Field, Select } from "@/components/ui";
import { he } from "@/i18n/he";
import { useLoaded } from "@/lib/use-loaded";

type Order = { order: { lines: Array<{ productId: string; sku: string; description: string; quantity: number }> } };

/** The products of one order, instead of the whole catalogue. */
export function OrderProductSelect({
  orderId,
  value,
  onChange,
}: {
  orderId: string;
  value: string;
  onChange: (productId: string) => void;
}) {
  const { data, error } = useLoaded<Order>(`/api/orders/${orderId}?view=floor`);
  const products = new Map(data?.order.lines.map((line) => [line.productId, line]));
  return (
    <Field label={he.mvp.product}>
      <Select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{error ?? (data ? he.mvp.choose : he.common.loading)}</option>
        {[...products.values()].map((line) => (
          <option key={line.productId} value={line.productId}>
            {line.sku} · {line.description}
          </option>
        ))}
      </Select>
    </Field>
  );
}
