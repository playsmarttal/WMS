import type { ReactNode } from "react";
import { Card, Ltr } from "@/components/ui";

export function Kpi({ label, value, hint }: { label: string; value: string; hint?: ReactNode }) {
  return (
    <Card>
      <div className="text-sm font-medium">{label}</div>
      <div className="stat-number"><Ltr>{value}</Ltr></div>
      {hint && <p className="page-sub">{hint}</p>}
    </Card>
  );
}
