import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "./icons";

type Tone = "dark" | "green" | "light" | "danger" | "amber";

const toneClass: Record<Tone, string> = {
  dark: "bg-zinc-900 text-white [--floor-edge:#09090b]",
  green: "bg-emerald-700 text-white [--floor-edge:#064e3b]",
  light: "border border-zinc-300 bg-white text-zinc-900 [--floor-edge:#a1a1aa]",
  danger: "bg-red-700 text-white [--floor-edge:#7f1d1d]",
  amber: "bg-amber-400 text-zinc-950 [--floor-edge:#92400e]",
};

export function floorClass(tone: Tone = "dark", extra = "") {
  return `floor-btn ${toneClass[tone]} ${extra}`.trim();
}

export function FloorButton({
  icon,
  children,
  tone = "dark",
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
    <button type={type} className={floorClass(tone, className)} {...props}>
      <Icon name={icon} size={iconSize} />
      <span>{children}</span>
    </button>
  );
}

export function FloorLink({
  href,
  icon,
  children,
  tone = "light",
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
    <Link href={href} className={floorClass(tone, className)}>
      <Icon name={icon} size={iconSize} />
      <span>{children}</span>
    </Link>
  );
}

export function FloorAnchor({
  icon,
  children,
  tone = "dark",
  className = "",
  iconSize = 48,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  icon: IconName;
  tone?: Tone;
  iconSize?: number;
}) {
  return (
    <a className={floorClass(tone, className)} {...props}>
      <Icon name={icon} size={iconSize} />
      <span>{children}</span>
    </a>
  );
}
