import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { userDetails } from "@/db/schema";
import { readPageSizes, type PageSizes } from "@/lib/page-sizes";

export async function pageSizesOf(userId: string): Promise<PageSizes> {
  const [row] = await getDb().select().from(userDetails).where(eq(userDetails.userId, userId)).limit(1);
  return readPageSizes(row);
}

export async function savePageSizes(userId: string, sizes: PageSizes) {
  const values = { rowsPerPage: sizes.rowsPerPage, pageRows: sizes.pageRows, updatedAt: new Date() };
  await getDb()
    .insert(userDetails)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: userDetails.userId, set: values });
}
