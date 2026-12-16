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
  | "close"
  | "alert"
  | "plus"
  | "label"
  | "select"
  | "filter"
  | "ceo"
  | "marketing"
  | "operations"
  | "worker"
  | "wholesale"
  | "developer";

/** Every picture keeps its own colors on a light tile, including navigation and roles. */
const PICTORIAL = new Set<IconName>([
  "home",
  "pick",
  "pack",
  "handover",
  "orders",
  "stock",
  "ops",
  "audit",
  "user",
  "scan",
  "back",
  "check",
  "cancel",
  "close",
  "alert",
  "plus",
  "label",
  "select",
  "filter",
  "ceo",
  "marketing",
  "operations",
  "worker",
  "wholesale",
  "developer",
]);

export function isPictorialIcon(name: IconName): boolean {
  return PICTORIAL.has(name);
}

const INK = "#3c546c";

/**
 * Warehouse pictures.
 * The eight floor pictures (pick, pack, handover, orders, stock, ops, audit, user)
 * stay as drawn. Navigation, actions, and sign-in roles are full color on the
 * same light tile so they stay visible on a solid button.
 */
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
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="1.25" y="1.25" width="61.5" height="61.5" rx="14" fill="#f7fafb" stroke="#d5e0ea" strokeWidth="1.25" />
      {sheet[name]}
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

function gear(cx: number, cy: number, r = 5.5, fill = "#94a3b8") {
  return (
    <g transform={`translate(${cx} ${cy})`}>
      {[0, 45, 90, 135].map((deg) => (
        <g key={deg} transform={`rotate(${deg})`}>
          <rect x={-1.15} y={-r} width={2.3} height={r * 0.42} rx={0.45} fill={fill} />
          <rect x={-1.15} y={r * 0.58} width={2.3} height={r * 0.42} rx={0.45} fill={fill} />
        </g>
      ))}
      <circle r={r * 0.7} fill={fill} />
      <circle r={r * 0.3} fill="#f7fafb" stroke="none" />
    </g>
  );
}

const sheet: Record<IconName, ReactNode> = {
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
  home: outlined(
    <>
      <rect x="16" y="32" width="32" height="21" rx="1.4" fill="#fff" />
      <path d="M8 34 32 14l24 20v2.2H8Z" fill="#6f9bc4" />
      <circle cx="32" cy="26.2" r="3" fill="#e7f1f8" />
      <rect x="43.2" y="16.2" width="5.2" height="11" rx="0.8" fill="#8aa0b4" />
      <rect x="20.5" y="38" width="8.2" height="15" rx="1" fill="#f97316" />
      <circle cx="26.8" cy="45.6" r="0.75" fill="#9a3412" stroke="none" />
      <rect x="33.2" y="36.6" width="11.2" height="16.4" rx="1" fill="#e7eef5" />
      <path d="M33.2 40.4h11.2" strokeWidth="1.15" />
      <rect x="35.6" y="43.4" width="6.4" height="5.8" rx="0.4" fill="#e4b56e" />
      <path d="M38.8 43.4v5.8" strokeWidth="0.95" />
    </>,
  ),
  back: outlined(
    <>
      <path
        d="M24 34c0-10 10-16 20-12 7 3 9 12 4 18-4 5-12 6-17 2"
        fill="none"
        stroke="#8aa0b4"
        strokeWidth="6.4"
        strokeLinecap="round"
      />
      <path
        d="M24 26 11 34l14 8"
        fill="none"
        stroke="#8aa0b4"
        strokeWidth="6.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="16" y="46" width="4.2" height="4.2" rx="1" fill="#f97316" stroke="none" />
      <path d="M22.4 48.1h14" stroke="#cbd5e1" strokeWidth="2.1" fill="none" />
      <rect x="16" y="52" width="4.2" height="4.2" rx="1" fill="#3b82f6" stroke="none" />
      <path d="M22.4 54.1h12" stroke="#cbd5e1" strokeWidth="2.1" fill="none" />
      <rect x="16" y="58" width="4.2" height="4.2" rx="1" fill="#fb923c" stroke="none" />
      <path d="M22.4 60.1h10" stroke="#cbd5e1" strokeWidth="2.1" fill="none" />
    </>,
  ),
  close: outlined(
    <>
      <circle cx="32" cy="32" r="16.5" fill="#fff" />
      <circle cx="32" cy="32" r="16.5" fill="none" stroke="#94a3b8" strokeWidth="4" />
      <path
        d="M25.2 25.2 38.8 38.8M38.8 25.2 25.2 38.8"
        stroke="#f97316"
        strokeWidth="4"
        strokeLinecap="round"
        fill="none"
      />
    </>,
  ),
  scan: outlined(
    <>
      <rect x="5" y="26" width="22" height="18" rx="1.6" fill="#e4b56e" />
      <path d="M5 32.2h22" strokeWidth="1.15" />
      <rect x="8" y="34.4" width="12.5" height="6.4" rx="0.4" fill="#fff" stroke="none" />
      <g fill={INK} stroke="none">
        <rect x="9" y="35.2" width="1.05" height="4.8" />
        <rect x="10.6" y="35.2" width="0.55" height="4.8" />
        <rect x="11.7" y="35.2" width="1.55" height="4.8" />
        <rect x="13.8" y="35.2" width="0.55" height="4.8" />
        <rect x="14.9" y="35.2" width="1.15" height="4.8" />
        <rect x="16.6" y="35.2" width="0.55" height="4.8" />
        <rect x="17.7" y="35.2" width="1.5" height="4.8" />
      </g>
      <path d="M14 31 36 24.5 14 42.5Z" fill="#fb7185" stroke="none" opacity="0.85" />
      <path d="M34 17.5h15.5a3 3 0 0 1 3 3v6.4a2.5 2.5 0 0 1-2.5 2.5H45.2l-1.5 3.2h-3.3l.8-3.2h-4.2a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-2.9Z" fill="#5c7290" />
      <rect x="38.2" y="20.2" width="9.4" height="4.2" rx="0.7" fill="#d5e6ea" />
      <rect x="45.6" y="25.4" width="3.2" height="1.5" rx="0.4" fill="#34d399" stroke="none" />
      <path d="M47.2 29.6v8.4" strokeWidth="1.5" />
    </>,
  ),
  check: outlined(
    <>
      <path
        d="M14 34.5 27 48.5 52 18"
        fill="none"
        stroke="#0f766e"
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 32.5 27 46.5 52 16"
        fill="none"
        stroke="#2dd4bf"
        strokeWidth="8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>,
  ),
  cancel: outlined(
    <>
      <rect x="12" y="12" width="30" height="38" rx="3" fill="#fff" stroke="#3b82f6" strokeWidth="2.6" />
      <rect x="20.5" y="8.5" width="13" height="6.2" rx="1.6" fill="#93c5fd" />
      <path d="M18 24h16M18 29h16M18 34h12" stroke="#d5dee8" strokeWidth="1.5" fill="none" />
      <path
        d="M19 20 35 40M35 20 19 40"
        stroke="#ef4444"
        strokeWidth="3.8"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="44" cy="46" r="8.2" fill="#ef4444" />
      <path
        d="M40.4 42.4 47.6 49.6M47.6 42.4 40.4 49.6"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
    </>,
  ),
  alert: outlined(
    <>
      <path d="M32 8 56 52H8Z" fill="#f97316" />
      <path d="M32 14 50 48H14Z" fill="#fbbf24" />
      <rect x="29.4" y="24" width="5.2" height="13" rx="1.6" fill="#1e293b" stroke="none" />
      <circle cx="32" cy="41.6" r="2.5" fill="#1e293b" stroke="none" />
    </>,
  ),
  plus: outlined(
    <>
      <path d="M8 30 24 22l16 8-16 8Z" fill="#f0c98a" />
      <path d="M8 30v14l16 8V38Z" fill="#e2ac68" />
      <path d="M24 38v14l16-8V30Z" fill="#d29a58" />
      <path d="M14 34.5 22 30.6v6.2" fill="none" strokeWidth="1.15" />
      <path d="M18 28.2v3.2M16.6 29.8h2.8" strokeWidth="1.05" fill="none" />
      <path d="M28 26.2v3.2M26.6 27.8h2.8" strokeWidth="1.05" fill="none" />
      <path d="M40 14h6v6h6v6h-6v6h-6v-6h-6v-6h6Z" fill="#14b8a6" />
      <rect x="38" y="36" width="16" height="18" rx="1.6" fill="#fff" />
      <path d="M41.2 42.2 43.2 44.2 46.4 40.6" stroke="#22c55e" strokeWidth="1.45" fill="none" />
      <path d="M41.2 47.4 43.2 49.4 46.4 45.8" stroke="#22c55e" strokeWidth="1.45" fill="none" />
      <path d="M48 42.4h4M48 47.6h4" stroke="#cbd5e1" strokeWidth="1.2" fill="none" />
    </>,
  ),
  label: outlined(
    <>
      <path
        d="M10 12h28v30l-3.5 3.5L31 42l-3.5 3.5L24 42l-3.5 3.5L17 42l-3.5 3.5L10 42Z"
        fill="#fff"
      />
      <path d="M15 18h16M15 23h12M15 28h14" stroke="#d5dee8" strokeWidth="1.45" fill="none" />
      <g fill={INK} stroke="none">
        <rect x="14" y="32" width="1.15" height="8" />
        <rect x="15.8" y="32" width="0.55" height="8" />
        <rect x="17" y="32" width="1.6" height="8" />
        <rect x="19.2" y="32" width="0.55" height="8" />
        <rect x="20.4" y="32" width="1.2" height="8" />
        <rect x="22.2" y="32" width="0.55" height="8" />
        <rect x="23.4" y="32" width="1.55" height="8" />
        <rect x="25.5" y="32" width="0.6" height="8" />
        <rect x="26.7" y="32" width="1.3" height="8" />
      </g>
      <rect x="36" y="8" width="16" height="11" rx="1.6" fill="#e8eef5" />
      <rect x="40" y="5.2" width="8" height="4.2" rx="0.8" fill="#fff" />
      <path d="M44 19v6" strokeWidth="1.3" />
      <circle cx="46" cy="42" r="9" fill="#14b8a6" />
      <path d="M46 36.2a6 6 0 0 1 5.2 3.2" stroke="#fff" strokeWidth="1.7" fill="none" strokeLinecap="round" />
      <path d="M49.6 36.2 51.4 39.6 47.8 40" fill="#fff" stroke="none" />
      <path d="M46 47.8a6 6 0 0 1-5.2-3.2" stroke="#fff" strokeWidth="1.7" fill="none" strokeLinecap="round" />
      <path d="M42.4 47.8 40.6 44.4 44.2 44" fill="#fff" stroke="none" />
    </>,
  ),
  select: outlined(
    <>
      <rect x="8" y="18" width="3" height="36" rx="0.8" fill="#8aa0b4" />
      <rect x="38" y="18" width="3" height="36" rx="0.8" fill="#8aa0b4" />
      <rect x="6.5" y="28" width="36" height="2.8" rx="0.5" fill="#c5d0dc" />
      <rect x="6.5" y="40" width="36" height="2.8" rx="0.5" fill="#c5d0dc" />
      <rect x="6.5" y="51.5" width="36" height="2.8" rx="0.5" fill="#c5d0dc" />
      <rect x="13" y="20" width="7.2" height="6.6" rx="0.4" fill="#e4b56e" />
      <rect x="21.4" y="21" width="6.6" height="5.6" rx="0.4" fill="#d29a58" />
      <rect x="29.2" y="20.4" width="6.4" height="6.2" rx="0.4" fill="#e8bc78" />
      <rect x="13" y="32" width="7.4" height="6.6" rx="0.4" fill="#e8bc78" />
      <rect x="21.6" y="32.8" width="7" height="5.8" rx="0.4" fill="#d29a58" />
      <rect x="29.6" y="32.2" width="6.2" height="6.4" rx="0.4" fill="#e4b56e" />
      <rect x="15" y="44" width="8" height="6.4" rx="0.4" fill="#e4b56e" />
      <rect x="24.4" y="44.6" width="7.2" height="5.8" rx="0.4" fill="#d29a58" />
      <path d="M22.2 8c0-3.4 7.2-3.4 7.2 0 0 2.8-3.6 4.6-3.6 7.4 0-2.8-3.6-4.6-3.6-7.4Z" fill="#ef4444" />
      <circle cx="25.8" cy="8.1" r="1.45" fill="#fff" stroke="none" />
      <path
        d="M46 36c.8-7 6.2-8 6.6-1.4.2 2.4-.4 4-.4 4H56v7.4c0 3.2-2.6 5.4-5.6 5.4h-7.4l-2.4-3.4 3.6-.6v-4.2h-3.4l1.4-3.6 4 .8c.6-1.6 1.2-3.2.2-4.4Z"
        fill="#f3c7a4"
      />
      <path d="M44 50.5h13v5.2c0 1.8-1.6 3-3.6 3h-7.2c-1.8 0-3-1-3.2-2.6v-5.6Z" fill="#3b82f6" />
    </>,
  ),
  filter: outlined(
    <>
      <path d="M12 12h40L38 28v7l-12 8V28Z" fill="#d5dee8" />
      <path d="M17 12h30L36 26v6l-8 6V26Z" fill="#f8fafc" />
      <rect x="12" y="9.2" width="40" height="4.2" rx="1.4" fill="#94a3b8" />
      <path d="M14 44h16" stroke="#cbd5e1" strokeWidth="2.1" fill="none" />
      <circle cx="16" cy="44" r="2.15" fill="#f97316" stroke="none" />
      <circle cx="26" cy="44" r="2.15" fill="#3b82f6" stroke="none" />
      <path d="M20 50h18" stroke="#cbd5e1" strokeWidth="2.1" fill="none" />
      <circle cx="24" cy="50" r="2.15" fill="#f97316" stroke="none" />
      <circle cx="36" cy="50" r="2.15" fill="#14b8a6" stroke="none" />
      <path d="M24 56h16" stroke="#cbd5e1" strokeWidth="2.1" fill="none" />
      <circle cx="28" cy="56" r="2.15" fill="#3b82f6" stroke="none" />
      <circle cx="40" cy="56" r="2.15" fill="#f97316" stroke="none" />
    </>,
  ),
  ceo: outlined(
    <>
      <circle cx="49" cy="15" r="6.4" fill="#f5c542" />
      <path d="M49 11.2 50.3 14.2h3.2l-2.6 1.9.9 3.1L49 17.4l-2.8 1.8.9-3.1-2.6-1.9h3.2Z" fill="#fff" stroke="none" />
      <path d="M45.2 20.2 43.2 28h4.6l1.2-5.2Z" fill="#3b82f6" />
      <path d="M52.8 20.2 54.8 28h-4.6l-1.2-5.2Z" fill="#2563eb" />
      <ellipse cx="28" cy="28" rx="8.6" ry="9" fill="#f3c7a4" />
      <path d="M19.6 24.5c.5-8 4.2-12.2 8.4-12.2s7.9 4.2 8.4 12.2c-2.2-1.8-5.2-2.8-8.4-2.8s-6.2 1-8.4 2.8Z" fill="#3d4c5e" />
      <rect x="21.6" y="26.6" width="5.8" height="4" rx="1.1" fill="none" strokeWidth="1.25" />
      <rect x="28.6" y="26.6" width="5.8" height="4" rx="1.1" fill="none" strokeWidth="1.25" />
      <path d="M27.4 28.5h1.2" fill="none" strokeWidth="1.2" />
      <path d="M22.4 34.2h11.2l.4 4.2H22Z" fill="#f3c7a4" stroke="none" />
      <path d="M14 56.5V44c0-6.2 5.4-10.4 14-10.4s14 4.2 14 10.4v12.5H14Z" fill="#243e66" />
      <path d="M24.2 36.2 28 48.5 31.8 36.2" fill="#fff" />
      <path d="M26.8 36.4h2.4L28 46.2Z" fill="#1e293b" />
      <rect x="36" y="42" width="16" height="11" rx="1.3" fill="#64748b" />
      <rect x="37.5" y="43.4" width="13" height="8.2" rx="0.6" fill="#dbeafe" stroke="none" />
    </>,
  ),
  marketing: outlined(
    <>
      <path d="M44 8h5.2l9 4.6v6.2L49.2 23.4H44Z" fill="#fb7185" />
      <rect x="41.2" y="12.2" width="4" height="6.6" rx="1" fill="#e11d48" />
      <path d="M58.4 11.2c2.2 2.2 2.2 8.2 0 10.4" fill="none" stroke="#fb923c" strokeWidth="1.35" />
      <path d="M16 36c0-12 5.2-18 12.2-18s12.2 6 12.2 18v5H16Z" fill="#6b4428" />
      <ellipse cx="28.2" cy="27" rx="8" ry="8.4" fill="#f3c7a4" />
      <path d="M20.2 25.2c.8-7.2 4.2-11.2 8-11.2s7.2 4 8 11.2c-2.2-2-5.2-3-8-3s-5.8 1-8 3Z" fill="#6b4428" />
      <path d="M20 22.5c0-6.2 16.4-6.2 16.4 0" fill="none" strokeWidth="1.8" />
      <rect x="17.2" y="21.4" width="4.2" height="6" rx="1.4" fill="#334155" />
      <path d="M19.2 27.2c1.6 3 .4 5.8-1.2 6.8" fill="none" strokeWidth="1.2" />
      <path d="M12 56.5V44c0-6 5.4-10.2 16.2-10.2S44.4 38 44.4 44v12.5H12Z" fill="#64748b" />
      <path d="M23.4 36.4 28.2 47 33 36.4" fill="#fff" />
      <rect x="34" y="32" width="18" height="22" rx="2" fill="#fff" />
      <rect x="39" y="30" width="8" height="4" rx="1.1" fill="#c5d0dc" />
      <path d="M38 46v-6M42.2 46V38M46.4 46v-5" stroke="#3b82f6" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M37 44.2 42.2 39.2 46.2 42.4 50 37.2" fill="none" stroke="#22c55e" strokeWidth="1.35" />
    </>,
  ),
  operations: outlined(
    <>
      {gear(50, 12, 5.2)}
      {gear(57, 20, 3.6, "#7c8ea3")}
      <rect x="6" y="34" width="10" height="18" rx="1.8" fill="#1e293b" />
      <rect x="9.2" y="30.2" width="2.2" height="5" rx="0.6" fill="#334155" />
      <rect x="7.6" y="37.2" width="6.8" height="3.6" rx="0.5" fill="#22c55e" stroke="none" />
      <circle cx="9.2" cy="44.2" r="1.15" fill="#94a3b8" stroke="none" />
      <circle cx="12.6" cy="47.2" r="1.15" fill="#94a3b8" stroke="none" />
      <path d="M18 30c.4-8 4.6-12.5 11-12.5s10.6 4.5 11 12.5H18Z" fill="#2563eb" />
      <path d="M15.5 29.5h27c.4 2.2-2.4 3.8-6.4 4.2-3.4.4-7 .4-10.4 0-4-.4-7.4-2-7.2-4.2h-3Z" fill="#1d4ed8" />
      <ellipse cx="29" cy="31" rx="7.6" ry="8" fill="#f3c7a4" />
      <path d="M21.2 26.5c0-5.6 15.6-5.6 15.6 0" fill="none" strokeWidth="1.7" />
      <rect x="19" y="26" width="4" height="5.6" rx="1.3" fill="#1e293b" />
      <path d="M21 31.4c1.4 2.6.2 5-1.2 5.8" fill="none" strokeWidth="1.15" />
      <path d="M14 56.5V44.5c0-6 5.6-10 15-10s15 4 15 10v12H14Z" fill="#3b82f6" />
      <path d="M24.5 37h9l.6 6.5h-10.2Z" fill="#1d4ed8" />
      <rect x="40" y="34" width="15" height="19" rx="1.6" fill="#fff" />
      <rect x="43.6" y="32" width="7.8" height="3.8" rx="1" fill="#c5d0dc" />
      <path d="M43.2 40.2 45 42 48 38.6" stroke="#22c55e" strokeWidth="1.35" fill="none" />
      <path d="M43.2 45.2 45 47 48 43.6" stroke="#22c55e" strokeWidth="1.35" fill="none" />
      <path d="M49.2 40.6h4M49.2 45.6h4" stroke="#cbd5e1" strokeWidth="1.15" fill="none" />
    </>,
  ),
  worker: outlined(
    <>
      <path d="M18 28c.8-8.4 5-13.2 12-13.2s11.2 4.8 12 13.2c-2.8-1.8-6.8-2.8-12-2.8s-9.2 1-12 2.8Z" fill="#f5b429" />
      <path d="M14 27.6h32c.4 2.4-2.6 4.4-7 4.8-4 .5-8.2.5-12.2 0-4.4-.4-8.2-2.4-7.8-4.8h-5Z" fill="#e8a317" />
      <ellipse cx="30" cy="32" rx="8" ry="8.4" fill="#e8b48a" />
      <path d="M14 56.5V45c0-6 6-10.2 16-10.2s16 4.2 16 10.2v11.5H14Z" fill="#3b82f6" />
      <path d="M18 46.5 30 40.2l12 6.3 3.2 10H14.8Z" fill="#fb923c" />
      <path d="M25.2 46.8h4.2l.6 9.7h-5.4Z" fill="#f8fafc" stroke="none" />
      <path d="M32.4 46.8h4.2l.6 9.7h-5.4Z" fill="#f8fafc" stroke="none" />
      <path d="M42 34h12.4a2.6 2.6 0 0 1 2.6 2.6v5.6a2.2 2.2 0 0 1-2.2 2.2H50l-1.2 2.8h-2.8l.7-2.8h-4.7a2.6 2.6 0 0 1-2.6-2.6v-5.2a2.6 2.6 0 0 1 2.6-2.6Z" fill="#334155" />
      <rect x="45.2" y="36.2" width="7.2" height="3.2" rx="0.5" fill="#d5e6ea" />
      <rect x="51.2" y="40.2" width="2.4" height="1.2" rx="0.3" fill="#34d399" stroke="none" />
    </>,
  ),
  wholesale: outlined(
    <>
      <g transform="translate(46 6) rotate(-28)">
        <rect width="8" height="5.2" rx="2" fill="#3b82f6" />
        <rect y="11" width="8" height="5.2" rx="2" fill="#3b82f6" />
        <path d="M4 5.2c4.2.6 5.2 3.2 4 5.8" stroke="#3b82f6" strokeWidth="2.3" fill="none" />
      </g>
      <path d="M57 7.2c2.2 1.2 2.8 3.4.8 4.6" fill="none" stroke="#60a5fa" strokeWidth="1.3" />
      <path d="M59.2 5.4c3 1.8 3.6 5.2 1 7" fill="none" stroke="#93c5fd" strokeWidth="1.3" />
      <path d="M14 38c0-12 5-18 12-18s12 6 12 18v4H14Z" fill="#6b4428" />
      <ellipse cx="26" cy="28.5" rx="7.8" ry="8.2" fill="#f3c7a4" />
      <path d="M18.2 26.6c.8-7 4.2-11 7.8-11s7 4 7.8 11c-2-1.8-4.8-2.8-7.8-2.8s-5.8 1-7.8 2.8Z" fill="#6b4428" />
      <path d="M10 56.5V44c0-6 5.6-10.4 16-10.4s16 4.4 16 10.4v12.5H10Z" fill="#3b82f6" />
      <path d="M21 36.2 26 46.5 31 36.2" fill="#fff" />
      <rect x="8" y="44" width="11" height="8.5" rx="0.6" fill="#e4b56e" />
      <path d="M8 48h11" strokeWidth="1" />
      <rect x="11" y="38.2" width="9.5" height="7.2" rx="0.6" fill="#d29a58" />
      <path d="M11 41.6h9.5" strokeWidth="1" />
      <rect x="36" y="34" width="15" height="20" rx="1.6" fill="#fff" />
      <rect x="40" y="32" width="7" height="3.8" rx="1" fill="#c5d0dc" />
      <path d="M39.2 40.2 41 42 44 38.6" stroke="#22c55e" strokeWidth="1.35" fill="none" />
      <path d="M39.2 45.2 41 47 44 43.6" stroke="#22c55e" strokeWidth="1.35" fill="none" />
      <path d="M45.2 40.6h4.2M45.2 45.6h4.2" stroke="#cbd5e1" strokeWidth="1.15" fill="none" />
    </>,
  ),
  developer: outlined(
    <>
      <rect x="5" y="12" width="16" height="11" rx="2.4" fill="#e0f2fe" />
      <path d="M9 23h6l-4 4Z" fill="#e0f2fe" />
      <path d="M8 16.2h10M8 19.2h7" stroke="#94a3b8" strokeWidth="1.2" fill="none" />
      {gear(56, 20, 6)}
      <path d="M20 30c.5-8 4.8-12.4 10.5-12.4S40.5 22 41 30c-2.4-2-6-3-10.5-3s-8.1 1-10.5 3Z" fill="#243044" />
      <ellipse cx="30.5" cy="30.5" rx="7.8" ry="8.2" fill="#f3c7a4" />
      <rect x="24.2" y="29.4" width="5.6" height="3.8" rx="1" fill="none" strokeWidth="1.15" />
      <rect x="31" y="29.4" width="5.6" height="3.8" rx="1" fill="none" strokeWidth="1.15" />
      <path d="M29.8 31.1h1.2" fill="none" strokeWidth="1.1" />
      <path d="M22.4 26c0-5.4 16.2-5.4 16.2 0" fill="none" strokeWidth="1.8" />
      <rect x="19.6" y="25.2" width="4.2" height="5.8" rx="1.4" fill="#1e293b" />
      <rect x="37.2" y="25.2" width="4.2" height="5.8" rx="1.4" fill="#1e293b" />
      <path d="M21.6 30.8c1.2 2.4.2 4.6-1.4 5.4" fill="none" strokeWidth="1.15" />
      <path d="M16 56.5V45c0-5.6 5.4-9.2 14.5-9.2S45 39.4 45 45v11.5H16Z" fill="#1e3a5f" />
      <path d="M14 50h36l-2.2 4.2H16.2Z" fill="#94a3b8" />
      <rect x="18" y="40" width="28" height="12" rx="1.4" fill="#0f172a" />
      <path d="M26.2 42.4 23.2 45l3 2.6M31.2 48.4 33.4 42M34.6 42.4l3 2.6-3 2.6" stroke="#34d399" strokeWidth="1.45" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>,
  ),
};
