import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, isPictorialIcon, type IconName } from "./icons";

export type Tone =
  | "blue"
  | "slate"
  | "orange"
  | "violet"
  | "green"
  | "cyan"
  | "teal"
  | "indigo"
  | "rose"
  | "danger"
  | "amber"
  | "light";

const toneClass: Record<Tone, string> = {
  blue: "bg-blue-700 text-white [--floor-edge:#1e3a8a]",
  slate: "bg-slate-600 text-white [--floor-edge:#1e293b]",
  orange: "bg-orange-600 text-white [--floor-edge:#9a3412]",
  violet: "bg-violet-700 text-white [--floor-edge:#4c1d95]",
  green: "bg-emerald-600 text-white [--floor-edge:#065f46]",
  cyan: "bg-cyan-700 text-white [--floor-edge:#164e63]",
  teal: "bg-teal-700 text-white [--floor-edge:#134e4a]",
  indigo: "bg-indigo-700 text-white [--floor-edge:#312e81]",
  rose: "bg-rose-600 text-white [--floor-edge:#9f1239]",
  danger: "bg-red-600 text-white [--floor-edge:#7f1d1d]",
  amber: "bg-amber-400 text-zinc-950 [--floor-edge:#92400e]",
  light: "border border-zinc-300 bg-white text-zinc-900 [--floor-edge:#a1a1aa]",
};

const iconTone: Record<IconName, Tone> = {
  home: "blue",
  back: "slate",
  pick: "orange",
  pack: "violet",
  handover: "green",
  orders: "cyan",
  stock: "teal",
  ops: "indigo",
  audit: "rose",
  scan: "blue",
  check: "green",
  cancel: "danger",
  close: "slate",
  alert: "amber",
  plus: "cyan",
  label: "violet",
  select: "light",
  filter: "slate",
  user: "slate",
  ceo: "blue",
  marketing: "rose",
  operations: "indigo",
  worker: "orange",
  wholesale: "cyan",
  developer: "slate",
};

export function floorClass(tone: Tone, extra = "") {
  return `floor-btn ${toneClass[tone]} ${extra}`.trim();
}

function floorIconSize(icon: IconName, iconSize: number) {
  return isPictorialIcon(icon) ? Math.max(iconSize, 56) : iconSize;
}

export function FloorButton({
  icon,
  children,
  tone,
  className = "",
  iconSize = 48,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: IconName;
  tone?: Tone;
  iconSize?: number;
}) {
  return (
    <button type={type} className={floorClass(tone ?? iconTone[icon], className)} {...props}>
      <Icon name={icon} size={floorIconSize(icon, iconSize)} />
      <span>{children}</span>
    </button>
  );
}

export function FloorLink({
  href,
  icon,
  children,
  tone,
  className = "",
  iconSize = 48,
}: {
  href: string;
  icon: IconName;
  children: ReactNode;
  tone?: Tone;
  className?: string;
  iconSize?: number;
}) {
  return (
    <Link href={href} className={floorClass(tone ?? iconTone[icon], className)}>
      <Icon name={icon} size={floorIconSize(icon, iconSize)} />
      <span>{children}</span>
    </Link>
  );
}

export function FloorAnchor({
  icon,
  children,
  tone,
  className = "",
  iconSize = 48,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  icon: IconName;
  tone?: Tone;
  iconSize?: number;
}) {
  return (
    <a className={floorClass(tone ?? iconTone[icon], className)} {...props}>
      <Icon name={icon} size={floorIconSize(icon, iconSize)} />
      <span>{children}</span>
    </a>
  );
}
