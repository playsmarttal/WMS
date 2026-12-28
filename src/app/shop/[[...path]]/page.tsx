import { redirect } from "next/navigation";
import { shopPublicUrl } from "@/lib/shop-url";

export const instant = false;

export default async function Page({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = await params;
  const suffix = path?.length ? `/shop/${path.join("/")}` : "/shop";
  redirect(shopPublicUrl(suffix));
}
