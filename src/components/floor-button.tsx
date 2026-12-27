import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "./icons";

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

function buttonTone(tone: Tone) {
  if (tone === "light" || tone === "slate") return "btn-secondary";
  if (tone === "danger" || tone === "amber") return "btn-danger";
  return "btn-primary";
}

export function floorClass(tone: Tone, extra = "") {
  return `btn ${buttonTone(tone)} floor-btn ${extra}`.trim();
}

export function FloorButton({
  icon,
  children,
  tone = "blue",
  className = "",
  iconSize = 20,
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
  tone = "blue",
  className = "",
  iconSize = 20,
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
  tone = "blue",
  className = "",
  iconSize = 20,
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
