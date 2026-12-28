import { redirect } from "next/navigation";
import { shopPublicUrl } from "@/lib/shop-url";

export const instant = false;

export default function Page() {
  redirect(shopPublicUrl("/shop"));
}
