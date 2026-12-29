import { redirect } from "next/navigation";
import { shopPublicUrl } from "@/lib/shop-url";

export const instant = false;

export default async function Page({ params }: { params: Promise<{ path?: string[] }> }) {
  const { path } = await params;
  redirect(shopPublicUrl(`/${(path ?? []).join("/")}`));
}
