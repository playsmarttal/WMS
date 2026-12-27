import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";
import { Icon, type IconName } from "@/components/icons";

import { statusTone, type StatusTone } from "@/domain/status-tone";
import { he } from "@/i18n/he";

export function Page({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <main className={`page ${className}`.trim()}>{children}</main>;
}

export function PageHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="page-title">{title}</h1>
        {subtitle ? <p className="page-sub">{subtitle}</p> : null}
      </div>
      {action}
    </header>
  );
}

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <section className={`card card-pad ${className}`.trim()}>{children}</section>;
}

export function Button({
  tone = "primary",
  icon,
  children,
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: "primary" | "secondary" | "danger";
  icon?: IconName;
}) {
  return (
    <button type={type} className={`btn btn-${tone} ${className}`.trim()} {...props}>
      {icon ? <Icon name={icon} size={20} /> : null}
      {children}
    </button>
  );
}

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: StatusTone;
  children: ReactNode;
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function StatusBadge({
  value,
  label,
}: {
  value: string;
  label?: string;
}) {
  const text =
    label ??
    he.status[value as keyof typeof he.status] ??
    he.lineStatus[value as keyof typeof he.lineStatus] ??
    value;
  return <Badge tone={statusTone(value)}>{text}</Badge>;
}

export function Banner({
  tone = "info",
  title,
  children,
}: {
  tone?: StatusTone;
  title?: string;
  children: ReactNode;
}) {
  return (
    <div className={`banner banner-${tone}`}>
      <div>
        {title ? <div className="font-bold">{title}</div> : null}
        <div className="text-sm">{children}</div>
      </div>
    </div>
  );
}

export function ScanPanel({
  title,
  hint,
}: {
  title: string;
  hint?: string;
}) {
  return (
    <div className="scan-panel">
      <div className="flex items-start gap-3">
        <Icon name="scan" size={20} />
        <div>
          <div className="font-bold">{title}</div>
          {hint ? <p className="mt-1 text-sm">{hint}</p> : null}
        </div>
      </div>
    </div>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-2 text-sm font-medium text-[var(--text)]">
      {label}
      {children}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`field ${props.className ?? ""}`.trim()} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`field ${props.className ?? ""}`.trim()} />;
}

export function Ltr({ children }: { children: ReactNode }) {
  return <span className="ltr">{children}</span>;
}

export function Chip({
  active,
  children,
  onClick,
}: {
  active?: boolean;
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className={`chip ${active ? "chip-active" : ""}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function Progress({
  done,
  total,
  label,
}: {
  done: number;
  total: number;
  label: string;
}) {
  const steps = Math.max(total, 1);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-bold">{he.pick.nextStop}</span>
        <Badge tone="info">{label}</Badge>
      </div>
      <div className="progress" aria-hidden>
        {Array.from({ length: steps }, (_, index) => (
          <span key={index} className={index < done ? "done" : ""} />
        ))}
      </div>
    </div>
  );
}
