import { he } from "@/i18n/he";

/** Screens the bot may change, by the address people see. Settings, users and policies are left out. */
export const SCREENS: Record<string, string> = {
  "/": he.home,
  "/pick": he.nav.pick,
  "/pack": he.nav.pack,
  "/handover": he.nav.handover,
  "/desk": he.nav.desk,
  "/stock": he.nav.stock,
  "/ops": he.nav.ops,
  "/audit": he.nav.audit,
  "/products": he.nav.products,
  "/receiving": he.nav.receiving,
  "/locations": he.nav.locations,
  "/returns": he.nav.returns,
  "/counts": he.nav.counts,
  "/promotions": he.nav.promotions,
  "/reports": he.nav.reports,
  "/bi": he.nav.bi,
  "/notices": he.nav.notices,
  "/history": he.nav.history,
};

export const screenNames = (screens: string[]) => screens.map((screen) => SCREENS[screen] ?? screen).join(", ");
