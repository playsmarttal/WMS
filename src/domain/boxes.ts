import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { boxSizes, packTaskLines, products } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function listBoxSizes() {
  const db = getDb();
  return db.select().from(boxSizes).orderBy(asc(boxSizes.name));
}

/** PAK-9: suggest smallest box whose volume fits sum of product volumes. */
export async function suggestBoxForPack(packTaskId: string) {
  const db = getDb();
  const lines = await db
    .select({
      qty: packTaskLines.expectedQty,
      lengthCm: products.lengthCm,
      widthCm: products.widthCm,
      heightCm: products.heightCm,
    })
    .from(packTaskLines)
    .innerJoin(products, eq(packTaskLines.productId, products.id))
    .where(eq(packTaskLines.packTaskId, packTaskId));

  let volume = 0;
  for (const line of lines) {
    const l = Number(line.lengthCm ?? 10);
    const w = Number(line.widthCm ?? 10);
    const h = Number(line.heightCm ?? 10);
    volume += l * w * h * line.qty;
  }

  const boxes = await listBoxSizes();
  if (boxes.length === 0) {
    return { suggested: null, volume, boxes: [] };
  }

  const ranked = boxes
    .map((b) => ({
      ...b,
      volume: Number(b.lengthCm) * Number(b.widthCm) * Number(b.heightCm),
    }))
    .sort((a, b) => a.volume - b.volume);

  const suggested = ranked.find((b) => b.volume >= volume) ?? ranked[ranked.length - 1];
  return { suggested, volume, boxes: ranked };
}
