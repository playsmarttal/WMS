import type { IconName } from "@/components/icons";
import type { Screen } from "@/domain/access";
import { he } from "@/i18n/he";

export type NavItem = {
  href: string;
  screen: Screen | "home";
  label: string;
  icon: IconName;
  group: "work" | "inventory" | "more";
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/", screen: "home", label: he.nav.home, icon: "grid", group: "work" },
  { href: "/ops", screen: "ops", label: he.nav.ops, icon: "home", group: "work" },
  { href: "/bi", screen: "bi", label: he.nav.bi, icon: "chart", group: "work" },
  { href: "/desk", screen: "orders", label: he.nav.desk, icon: "orders", group: "work" },
  { href: "/pick", screen: "pick", label: he.nav.pick, icon: "scan", group: "work" },
  { href: "/pack", screen: "pack", label: he.nav.pack, icon: "box", group: "work" },
  { href: "/handover", screen: "handover", label: he.nav.handover, icon: "truck", group: "work" },
  { href: "/receiving", screen: "receiving", label: he.nav.receiving, icon: "inbox", group: "inventory" },
  { href: "/stock", screen: "stock", label: he.nav.stock, icon: "layers", group: "inventory" },
  { href: "/counts", screen: "counts", label: he.nav.counts, icon: "list", group: "inventory" },
  { href: "/locations", screen: "locations", label: he.nav.locations, icon: "pin", group: "inventory" },
  { href: "/products", screen: "products", label: he.nav.products, icon: "tag", group: "inventory" },
  { href: "/history", screen: "history", label: he.nav.history, icon: "clock", group: "inventory" },
  { href: "/returns", screen: "returns", label: he.nav.returns, icon: "returns", group: "inventory" },
  { href: "/promotions", screen: "promotions", label: he.nav.promotions, icon: "percent", group: "more" },
  { href: "/reports", screen: "reports", label: he.nav.reports, icon: "chart", group: "more" },
  { href: "/notices", screen: "notices", label: he.nav.notices, icon: "bell", group: "more" },
  { href: "/audit", screen: "audit", label: he.nav.audit, icon: "audit", group: "more" },
  { href: "/users", screen: "users", label: he.nav.users, icon: "user", group: "more" },
  { href: "/policies", screen: "policies", label: he.nav.policies, icon: "shield", group: "more" },
  { href: "/settings", screen: "settings", label: he.nav.settings, icon: "settings", group: "more" },
];

export const HOME_NAV = NAV_ITEMS[0];

export function crumbFor(path: string) {
  if (path.startsWith("/account")) return he.userMenu.account;
  if (path.startsWith("/pick/")) return he.pick.taskTitle;
  if (path.startsWith("/pack/")) return he.pack.title;
  if (path.startsWith("/locations")) return he.mvp.putawayTitle;
  const item = NAV_ITEMS.find((entry) =>
    entry.href === "/" ? path === "/" : path === entry.href || path.startsWith(`${entry.href}/`),
  );
  return item?.label ?? he.brand;
}

export function scannerLabelFor(path: string) {
  if (path.startsWith("/pack")) return he.shell.scannerPrinter;
  return he.shell.scanner;
}
