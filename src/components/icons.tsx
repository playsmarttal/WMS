import type { ReactNode } from "react";

export type IconName =
  | "home"
  | "pick"
  | "pack"
  | "handover"
  | "orders"
  | "stock"
  | "ops"
  | "audit"
  | "scan"
  | "back"
  | "check"
  | "cancel"
  | "alert"
  | "plus"
  | "label"
  | "select";

/** Bold filled marks, drawn to stay readable at arm's length. */
export function Icon({
  name,
  size = 48,
}: {
  name: IconName;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="currentColor"
      aria-hidden="true"
      className="shrink-0"
    >
      {paths[name]}
    </svg>
  );
}

const paths: Record<IconName, ReactNode> = {
  home: (
    <path d="M6 22.2 24 7l18 15.2V42a2 2 0 0 1-2 2H30V29H18v15H8a2 2 0 0 1-2-2V22.2Z" />
  ),
  pick: (
    <>
      <path d="M8 18h32l-3.2 20H11.2L8 18Z" />
      <path
        d="M17 18c0-7 14-7 14 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </>
  ),
  pack: (
    <>
      <path d="M5 17 24 27V44L5 34Z" opacity="0.55" />
      <path d="M24 27 43 17V34L24 44Z" />
      <path d="M24 6.5 5 16.4 24 27.2Z" opacity="0.68" />
      <path d="M24 6.5 43 16.4 24 27.2Z" />
    </>
  ),
  handover: (
    <>
      <path d="M3 16h24v16H3a2 2 0 0 1-2-2V18a2 2 0 0 1 2-2Z" />
      <path d="M27 22h9l8 7v3H27V22Z" />
      <path
        fillRule="evenodd"
        d="M13 31a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z"
      />
      <path
        fillRule="evenodd"
        d="M31 31a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z"
      />
    </>
  ),
  orders: (
    <>
      <circle cx="15" cy="15" r="7" />
      <circle cx="33" cy="33" r="7" />
      <path
        d="M36.8 8.8 11.2 39.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
      />
    </>
  ),
  stock: (
    <>
      <rect x="6" y="6" width="36" height="8" rx="2" />
      <rect x="6" y="20" width="36" height="8" rx="2" />
      <rect x="6" y="34" width="36" height="8" rx="2" />
    </>
  ),
  ops: (
    <>
      <rect x="4" y="4" width="18" height="18" rx="3" />
      <rect x="26" y="4" width="18" height="18" rx="3" />
      <rect x="4" y="26" width="18" height="18" rx="3" />
      <rect x="26" y="26" width="18" height="18" rx="3" />
    </>
  ),
  audit: (
    <path
      fillRule="evenodd"
      d="M8 6h32a3 3 0 0 1 3 3v30a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3Zm6 8h20v4H14v-4Zm4 8h16v4H18v-4Zm4 8h12v4H22v-4Z"
    />
  ),
  scan: (
    <>
      <rect x="5" y="8" width="5" height="32" rx="1" />
      <rect x="13" y="8" width="3" height="32" />
      <rect x="19" y="8" width="7" height="32" rx="1" />
      <rect x="29" y="8" width="3" height="32" />
      <rect x="35" y="8" width="5" height="32" rx="1" />
      <rect x="42" y="8" width="2" height="32" />
    </>
  ),
  back: <path d="M18 6l18 18-18 18-6-6 12-12L12 12l6-6Z" />,
  check: <path d="M6 25.5 17 38 42 8l-6-5L17 26 12 20.5 6 25.5Z" />,
  cancel: (
    <path d="M10 6.5 24 20.5 38 6.5l5.5 5.5L29.5 26 43.5 40 38 45.5 24 31.5 10 45.5 4.5 40 18.5 26 4.5 12 10 6.5Z" />
  ),
  alert: (
    <>
      <path d="M24 4 46 42H2L24 4Z" />
      <rect x="21" y="16" width="6" height="14" rx="2" fill="white" />
      <rect x="21" y="33" width="6" height="6" rx="2" fill="white" />
    </>
  ),
  plus: <path d="M20 6h8v14h14v8H28v14h-8V28H6v-8h14V6Z" />,
  label: (
    <path
      fillRule="evenodd"
      d="M4 12h24l16 12-16 12H4V12Zm10 8a4 4 0 1 0 .1 0Z"
    />
  ),
  select: (
    <>
      <path
        fillRule="evenodd"
        d="M24 4a20 20 0 1 0 0 40 20 20 0 0 0 0-40Zm0 8a12 12 0 1 0 0 24 12 12 0 0 0 0-24Z"
      />
      <circle cx="24" cy="24" r="5" />
    </>
  ),
};
