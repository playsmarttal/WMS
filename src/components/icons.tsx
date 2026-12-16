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
  | "user"
  | "scan"
  | "back"
  | "check"
  | "cancel"
  | "alert"
  | "plus"
  | "label"
  | "select";

/** Sheet illustrations. They keep their own colors, so they sit on a light tile. */
const PICTORIAL = new Set<IconName>([
  "pick",
  "pack",
  "handover",
  "orders",
  "stock",
  "ops",
  "audit",
  "user",
]);

type PictorialName = "pick" | "pack" | "handover" | "orders" | "stock" | "ops" | "audit" | "user";

export function isPictorialIcon(name: IconName): name is PictorialName {
  return PICTORIAL.has(name);
}

const INK = "#3c546c";

/**
 * Bold marks for the warehouse floor.
 * Home, back, scan, check, cancel, alert, plus, and label stay single-color.
 * The eight sheet pictures are full color on a light tile so they stay visible
 * on a solid button.
 */
export function Icon({
  name,
  size = 48,
}: {
  name: IconName;
  size?: number;
}) {
  const pictorial = isPictorialIcon(name);
  return (
    <svg
      width={size}
      height={size}
      viewBox={pictorial ? "0 0 64 64" : "0 0 48 48"}
      fill={pictorial ? "none" : "currentColor"}
      aria-hidden="true"
      className="shrink-0"
    >
      {pictorial ? (
        <>
          <rect x="1.25" y="1.25" width="61.5" height="61.5" rx="14" fill="#f7fafb" stroke="#d5e0ea" strokeWidth="1.25" />
          {sheet[name]}
        </>
      ) : (
        mono[name]
      )}
    </svg>
  );
}

function outlined(children: ReactNode, strokeWidth = 1.65) {
  return (
    <g stroke={INK} strokeWidth={strokeWidth} strokeLinejoin="round" strokeLinecap="round">
      {children}
    </g>
  );
}

const sheet: Record<PictorialName, ReactNode> = {
  pick: outlined(
    <>
      <rect x="5" y="14" width="31" height="28" rx="2" fill="#e4b56e" />
      <path d="M5 21.5h31" fill="none" />
      <rect x="17" y="14" width="7" height="6.2" rx="0.8" fill="#d29a58" />
      <rect x="11" y="24.5" width="17" height="9.5" rx="1" fill="#fff" />
      <path d="M11 26.6V24.5h2.2M25.8 24.5H28v2.1M28 32V34h-2.2M13.2 34H11v-2" fill="none" strokeWidth="1.2" />
      <g stroke="none" fill={INK}>
        <rect x="13.6" y="26.6" width="1.15" height="5.4" />
        <rect x="15.3" y="26.6" width="0.6" height="5.4" />
        <rect x="16.5" y="26.6" width="1.7" height="5.4" />
        <rect x="18.8" y="26.6" width="0.6" height="5.4" />
        <rect x="20" y="26.6" width="1.15" height="5.4" />
        <rect x="21.7" y="26.6" width="0.6" height="5.4" />
        <rect x="22.9" y="26.6" width="1.55" height="5.4" />
      </g>
      <path d="M13.2 37.6v3.4M11.8 39.2l1.4-1.6 1.4 1.6M18.2 37.6v3.4M16.8 39.2l1.4-1.6 1.4 1.6" fill="none" strokeWidth="1.25" />
      <path d="M28.5 28.6 48 31.2 28.5 33.6Z" fill="#6ee7b7" stroke="none" opacity="0.8" />
      <path d="M20 30.2h24" stroke="#34d399" strokeWidth="1.5" fill="none" />
      <path d="M39 25.5h14.5a3.2 3.2 0 0 1 3.2 3.2v5.2a2.6 2.6 0 0 1-2.6 2.6H48l-1.6 2.4h-3.6l.8-2.4h-2.2a3.2 3.2 0 0 1-3.2-3.2v-4.4a3.2 3.2 0 0 1 3.2-3.2Z" fill="#5c7290" />
      <rect x="43.2" y="27.4" width="9.2" height="4.4" rx="0.8" fill="#d5e6ea" />
      <rect x="50.2" y="32.4" width="3.6" height="1.5" rx="0.4" fill="#34d399" stroke="none" />
      <path d="M43.2 36.2 45.6 39.6h2.4l-1.3-3.4Z" fill="#f97316" />
      <path d="M44.4 38.6h6.2l1.6 10.2h-8.2Z" fill="#46566e" />
      <path d="M49.6 41.2c2.2-.2 4.4 1.2 5.2 3.2.8 2 .1 3.8-1.5 4.6-1.3.6-2.8.4-3.8-.6l-1.4 3.4c-.5 1.3-1.8 2.1-3.2 1.8-1.5-.3-2.5-1.7-2.2-3.2l1-6.4c.3-1.6 1.6-2.8 3.2-3 .9-.1 1.8 0 2.7.2Z" fill="#f3c2a0" />
      <path d="M52.4 45.4c1 .5 1.4 1.6.7 2.5" fill="none" strokeWidth="1.15" />
    </>,
  ),
  pack: outlined(
    <>
      <path d="M16 16.5 38 25.5 27 31.5 5 22.5Z" fill="#f0c98a" />
      <path d="M5 22.5 27 31.5V49L5 40Z" fill="#e2ac68" />
      <path d="M27 31.5 38 25.5V43L27 49Z" fill="#cf9250" />
      <path d="M14 19.2 22 22.6 24.2 33.5 16.2 30.2Z" fill="#f7e6c4" />
      <path d="M22 22.2 26.5 18.2c2.2-2 5.2-.6 4.2 2.2-.6 1.6-2.4 2.4-3.6 1.6" fill="none" strokeWidth="1.5" />
      <path d="M16.2 30.2 20.4 32.2 20.4 41.5 16.4 39.2Z" fill="#f3ddb0" />
      <rect x="30.2" y="34.5" width="5.2" height="4.2" rx="0.4" fill="#f8fafc" strokeWidth="1.1" />
      <path d="M31.2 36h3.2M31.2 37.4h2.4" stroke="#94a3b8" strokeWidth="0.7" fill="none" />
      <circle cx="12.2" cy="48" r="6.8" fill="#f6e7c8" />
      <circle cx="12.2" cy="48" r="2.15" fill="#efe2cc" />
      <circle cx="12.2" cy="48" r="1.05" fill="#f7fafb" stroke="none" />
      <path d="M6.2 52.4h12.2l1.4 3.1H4.8Z" fill="#f97316" />
      <rect x="38" y="32" width="18" height="22" rx="2" fill="#fff" />
      <rect x="42.5" y="29.2" width="9" height="4.2" rx="1.1" fill="#c5d0dc" />
      <path d="M43.2 38.2 45.2 40.2 48.6 36.2" fill="none" stroke="#22c55e" strokeWidth="1.5" />
      <path d="M43.2 43.2 45.2 45.2 48.6 41.2" fill="none" stroke="#22c55e" strokeWidth="1.5" />
      <path d="M43.2 48.2 45.2 50.2 48.6 46.2" fill="none" stroke="#22c55e" strokeWidth="1.5" />
      <path d="M50 38.5h4.2M50 43.5h4.2M50 48.5h4.2" stroke="#cbd5e1" strokeWidth="1.2" fill="none" />
    </>,
  ),
  handover: outlined(
    <>
      <path d="M6 27h8M5 31.5h9M7 36h6" strokeWidth="1.7" fill="none" />
      <rect x="16" y="18" width="26" height="22" rx="2.2" fill="#f7fafc" />
      <path d="M42 26h7.2l6.2 6.2V40H42Z" fill="#f97316" />
      <path d="M44.2 28.2h5.2l3.6 3.6v2.2h-8.8Z" fill="#7dd3fc" />
      <rect x="16" y="38.5" width="39" height="3.4" rx="1" fill="#3c546c" stroke="none" />
      <circle cx="26" cy="46" r="5.2" fill="#3c546c" />
      <circle cx="26" cy="46" r="2.1" fill="#e8eef3" />
      <circle cx="50" cy="46" r="5.2" fill="#3c546c" />
      <circle cx="50" cy="46" r="2.1" fill="#e8eef3" />
      <path d="M8 49.5h52" strokeWidth="1.4" fill="none" />
      <path d="M27 20.2c0-3.3 5.2-3.3 5.2 0 0 2.5-2.6 4.1-2.6 6.6 0-2.5-2.6-4.1-2.6-6.6Z" fill="#f97316" />
      <circle cx="29.6" cy="20" r="1.45" fill="#fff" stroke="none" />
      <ellipse cx="29.6" cy="31.5" rx="3.2" ry="1.1" fill="#cbd5e1" stroke="none" />
      <path d="M34.5 28.5h7.2" stroke="#3b82f6" strokeWidth="1.8" fill="none" />
      <path d="M39.2 25.8 42.4 28.5 39.2 31.2" stroke="#3b82f6" strokeWidth="1.8" fill="none" />
    </>,
  ),
  orders: outlined(
    <>
      <rect x="8" y="12" width="30" height="40" rx="3" fill="#3d6ea5" />
      <rect x="12" y="18" width="22" height="30" rx="1.4" fill="#f8fafc" />
      <rect x="16" y="9.2" width="14" height="5.2" rx="1.4" fill="#c5d0dc" />
      <circle cx="23" cy="9.2" r="2.1" fill="#eef3f8" />
      <path d="M15.5 24h14M15.5 28h11" stroke="#d5dee8" strokeWidth="1.3" fill="none" />
      <rect x="15.2" y="32" width="3.2" height="3.2" rx="0.4" fill="#e2e8f0" stroke="none" />
      <rect x="15.2" y="37" width="3.2" height="3.2" rx="0.4" fill="#e2e8f0" stroke="none" />
      <circle cx="11.5" cy="27" r="6" fill="#22c55e" />
      <path d="M11.5 24v6M8.5 27h6" stroke="#fff" strokeWidth="1.8" fill="none" />
      <g transform="rotate(-38 18 44)">
        <rect x="8" y="41.2" width="16" height="3.6" rx="0.5" fill="#f5c542" />
        <rect x="8" y="41.2" width="3.2" height="3.6" fill="#f472b6" stroke="none" />
        <path d="M24 41.2 28.2 43 24 44.8Z" fill="#f3c2a0" />
        <path d="M28.2 43 30.4 44.1 28.2 45.2Z" fill={INK} />
      </g>
      <path d="M30 24h16.5l6 6.2V54H30Z" fill="#fff" />
      <path d="M46.5 24v6.2H52.5" fill="#e7eef5" />
      <rect x="40" y="31" width="7" height="5.6" rx="0.4" fill="#e4b56e" />
      <path d="M40 33.2h7" strokeWidth="1" fill="none" />
      <rect x="33.5" y="40" width="15" height="8" fill="none" />
      <path d="M38.5 40v8M43.5 40v8M33.5 44h15" strokeWidth="1.1" fill="none" />
      <rect x="40" y="50" width="8" height="2.1" rx="0.5" fill="#f97316" stroke="none" />
    </>,
  ),
  stock: outlined(
    <>
      <rect x="8" y="12" width="3.4" height="40" rx="1" fill="#8aa0b4" />
      <rect x="34" y="12" width="3.4" height="40" rx="1" fill="#8aa0b4" />
      <rect x="6.5" y="22" width="32.5" height="3.1" rx="0.6" fill="#e39a4a" />
      <rect x="6.5" y="35" width="32.5" height="3.1" rx="0.6" fill="#e39a4a" />
      <rect x="6.5" y="48" width="32.5" height="3.1" rx="0.6" fill="#e39a4a" />
      <rect x="13" y="14.2" width="9" height="7.6" rx="0.5" fill="#e4b56e" />
      <rect x="23" y="15.6" width="8" height="6.2" rx="0.5" fill="#d7a45e" />
      <path d="M17.5 14.2v7.6M27 15.6v6.2" strokeWidth="1" fill="none" />
      <rect x="12.5" y="26.2" width="11" height="8.6" rx="0.5" fill="#e8bc78" />
      <rect x="24.5" y="27.4" width="8" height="7.4" rx="0.5" fill="#d29a58" />
      <path d="M18 26.2v8.6M28.5 27.4v7.4" strokeWidth="1" fill="none" />
      <rect x="12" y="39.6" width="12" height="8.2" rx="0.5" fill="#e4b56e" />
      <path d="M18 39.6v8.2" strokeWidth="1" fill="none" />
      <rect x="30" y="32" width="20" height="22" rx="2" fill="#fff" />
      <rect x="35" y="29.2" width="10" height="4.4" rx="1.2" fill="#c5d0dc" />
      <circle cx="35.2" cy="29.2" r="1.5" fill="#eef3f8" />
      <rect x="33.2" y="37" width="2.6" height="2.6" rx="0.3" fill="none" />
      <rect x="33.2" y="41.5" width="2.6" height="2.6" rx="0.3" fill="none" />
      <rect x="33.2" y="46" width="2.6" height="2.6" rx="0.3" fill="none" />
      <path d="M37.4 38.4h8M37.4 42.9h8M37.4 47.4h6" stroke="#cbd5e1" strokeWidth="1.2" fill="none" />
      <circle cx="46" cy="48" r="6.2" fill="#f7fafb" />
      <circle cx="46" cy="48" r="3.6" fill="#fff" stroke="none" />
      <path d="M50.6 52.6 55.2 57.2" stroke="#f97316" strokeWidth="2.4" fill="none" />
    </>,
  ),
  ops: outlined(
    <>
      <rect x="5" y="10" width="54" height="44" rx="4" fill="#243e66" />
      <circle cx="11" cy="15.2" r="1.35" fill="#ff5f57" stroke="none" />
      <circle cx="15.2" cy="15.2" r="1.35" fill="#febc2e" stroke="none" />
      <circle cx="19.4" cy="15.2" r="1.35" fill="#28c840" stroke="none" />
      <rect x="5" y="18.4" width="12" height="35.6" fill="#1b3254" stroke="none" />
      <path d="M5 50.2c0 2.2 1.8 3.8 4 3.8H17" fill="none" stroke="none" />
      <rect x="7.4" y="22" width="7.2" height="2.3" rx="0.6" fill="#3b82f6" stroke="none" />
      <rect x="7.4" y="26.4" width="7.2" height="1.6" rx="0.5" fill="#8aa0b8" stroke="none" />
      <rect x="7.4" y="29.6" width="7.2" height="1.6" rx="0.5" fill="#8aa0b8" stroke="none" />
      <rect x="7.4" y="32.8" width="7.2" height="1.6" rx="0.5" fill="#8aa0b8" stroke="none" />
      <circle cx="8.4" cy="37.6" r="1.1" fill="#8aa0b8" stroke="none" />
      <rect x="18.6" y="21" width="18.2" height="14.2" rx="1.6" fill="#f8fafc" />
      <path d="M20.2 28.6a3.2 3.2 0 0 1 6.4 0" stroke="#22c55e" strokeWidth="1.7" fill="none" />
      <path d="M23.4 28.6 25.2 26.2" strokeWidth="1.15" fill="none" />
      <path d="M28.4 28.6a3.2 3.2 0 0 1 6.4 0" stroke="#fb923c" strokeWidth="1.7" fill="none" />
      <path d="M31.6 28.6 33.8 25.8" strokeWidth="1.15" fill="none" />
      <rect x="21" y="32.2" width="7.4" height="1.5" rx="0.5" fill="#86efac" stroke="none" />
      <rect x="29.4" y="32.2" width="5.6" height="1.5" rx="0.5" fill="#fdba74" stroke="none" />
      <rect x="38.2" y="21" width="17.2" height="14.2" rx="1.6" fill="#f8fafc" />
      <rect x="40.2" y="29.6" width="2.2" height="3.4" rx="0.3" fill="#60a5fa" stroke="none" />
      <rect x="43.2" y="27.2" width="2.2" height="5.8" rx="0.3" fill="#34d399" stroke="none" />
      <rect x="46.2" y="25.2" width="2.2" height="7.8" rx="0.3" fill="#fbbf24" stroke="none" />
      <rect x="49.2" y="23.6" width="2.2" height="9.4" rx="0.3" fill="#fb7185" stroke="none" />
      <rect x="40.4" y="23.2" width="8.2" height="3.2" rx="1.6" fill="#d1fae5" stroke="none" />
      <circle cx="46.6" cy="24.8" r="1.15" fill="#22c55e" stroke="none" />
      <rect x="18.6" y="36.6" width="18.2" height="13.6" rx="1.6" fill="#f8fafc" />
      <rect x="21" y="44.2" width="2.2" height="3.6" fill="#60a5fa" stroke="none" />
      <rect x="24" y="41.6" width="2.2" height="6.2" fill="#fb923c" stroke="none" />
      <rect x="27" y="39.2" width="2.2" height="8.6" fill="#34d399" stroke="none" />
      <path d="M21 43.2 25.2 40.2 29.4 37.2 33.2 34.8" stroke="#2563eb" strokeWidth="1.2" fill="none" />
      <path d="M31.2 34.6h2.4v2.2" stroke="#2563eb" strokeWidth="1.2" fill="none" />
      <rect x="38.2" y="36.6" width="17.2" height="13.6" rx="1.6" fill="#f8fafc" />
      <path d="M40.4 40.2h6.2v3.2h-2.4v4.2h-3.8Z" fill="#e8eef5" />
      <path d="M46.8 43.6h6.4v4.6h-3.2v-2.2h-3.2Z" fill="#e7c49a" />
      <path d="M40.4 40.2h13.2M46.6 40.2v8M43.2 43.4h3.4" strokeWidth="0.9" fill="none" />
    </>,
  ),
  audit: outlined(
    <>
      <path d="M18 8h24l10 10v36H18Z" fill="#fff" />
      <path d="M42 8v10h10" fill="#e7eef5" />
      <g fill={INK} stroke="none">
        <circle cx="22.2" cy="14.6" r="1.05" />
        <circle cx="24.2" cy="13.7" r="1" />
        <circle cx="26" cy="14.4" r="0.9" />
        <path d="M22.4 17.4c1.7-.7 3.5.2 3.8 1.8.5 2.2-.4 4.6-1.8 5.1-1.6.6-3.4-.7-3.8-2.8-.4-1.8.3-3.4 1.8-4.1z" />
        <circle cx="27.2" cy="18.2" r="0.95" />
        <circle cx="29" cy="17.4" r="0.9" />
        <circle cx="30.6" cy="18" r="0.8" />
        <path d="M27.4 20.6c1.5-.6 3.1.2 3.4 1.6.4 2-.3 4.1-1.6 4.5-1.4.5-3-.6-3.4-2.5-.3-1.6.3-3 1.6-3.6z" />
      </g>
      <path d="M33 16v32" strokeWidth="1.3" fill="none" />
      <circle cx="33" cy="16" r="1.7" fill="#34d399" />
      <circle cx="33" cy="24" r="1.55" fill="#fb923c" />
      <circle cx="33" cy="32" r="1.55" fill="#fb923c" />
      <circle cx="33" cy="40" r="1.55" fill="#fb923c" />
      <circle cx="33" cy="48" r="1.55" fill="#fb923c" />
      <circle cx="40.2" cy="24" r="2.3" fill="none" />
      <path d="M40.2 22.8v1.5l1 .6" strokeWidth="1" fill="none" />
      <path d="M44 23.4h6" stroke="#cbd5e1" strokeWidth="1.2" fill="none" />
      <path d="M37.2 31.2 38.8 32.8 41.6 29.6" stroke="#22c55e" strokeWidth="1.4" fill="none" />
      <path d="M43.2 31.4h7" stroke="#cbd5e1" strokeWidth="1.2" fill="none" />
      <path d="M37.2 39.2 38.8 40.8 41.6 37.6" stroke="#22c55e" strokeWidth="1.4" fill="none" />
      <path d="M43.2 39.4h7" stroke="#cbd5e1" strokeWidth="1.2" fill="none" />
      <path d="M37.2 47.2 38.8 48.8 41.6 45.6" stroke="#22c55e" strokeWidth="1.4" fill="none" />
      <path d="M43.2 47.4h5.5" stroke="#cbd5e1" strokeWidth="1.2" fill="none" />
      <circle cx="20" cy="46" r="8" fill="#f7fafb" />
      <circle cx="20" cy="46" r="5.2" fill="#fff" />
      <path d="M20 43.2v3.2l2.2 1.3" strokeWidth="1.35" fill="none" />
      <path d="M25.6 51.8 31.2 57.4" stroke="#f97316" strokeWidth="2.6" fill="none" />
    </>,
  ),
  user: outlined(
    <>
      <path d="M14 56.5v-8.2c0-6.2 6.2-10.8 18-10.8s18 4.6 18 10.8v8.2H14Z" fill="#3b82f6" />
      <path d="M20.5 42.5 32 37.2l11.5 5.3 5.2 14H15.3Z" fill="#fb923c" />
      <path d="M24.2 46.2 28.4 45.2 26.2 56.5h-5.2Z" fill="#f8fafc" stroke="none" />
      <path d="M35.6 45.2 39.8 46.2 43 56.5h-5.2Z" fill="#f8fafc" stroke="none" />
      <rect x="36.2" y="49.2" width="7.2" height="5.2" rx="0.8" fill="#fff" />
      <path d="M37.6 50.8h4.4M37.6 52.6h2.8" stroke="#94a3b8" strokeWidth="0.7" fill="none" />
      <path d="M28.2 36.8h7.6l.6 5.2c.2 1.6-1.2 3-2.8 3h-3.2c-1.6 0-3-1.4-2.8-3Z" fill="#f3c7a4" stroke="none" />
      <ellipse cx="32" cy="28.5" rx="8.4" ry="9.2" fill="#f3c7a4" />
      <path d="M23.2 26.2c.6-7.4 4.4-12.2 8.8-12.2s8.2 4.8 8.8 12.2c-2.2-1.6-5.2-2.4-8.8-2.4s-6.6.8-8.8 2.4Z" fill="#f5b429" />
      <path d="M18.2 26.4h27.6c.4 2.2-2.2 4.2-6.2 4.6-3.2.4-6.6.4-9.6 0-3.6-.4-6.2-2.2-5.8-4.6Z" fill="#f0a31c" />
      <path d="M32 14.2v8.6" stroke="#e09512" strokeWidth="1.15" fill="none" />
    </>,
  ),
};

const mono: Record<
  Exclude<IconName, "pick" | "pack" | "handover" | "orders" | "stock" | "ops" | "audit" | "user">,
  ReactNode
> = {
  home: (
    <path d="M6 22.2 24 7l18 15.2V42a2 2 0 0 1-2 2H30V29H18v15H8a2 2 0 0 1-2-2V22.2Z" />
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
