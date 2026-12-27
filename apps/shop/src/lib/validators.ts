import { z } from "zod";

export const shopCheckoutSchema = z.object({
  recipientName: z.string().trim().min(1).max(120),
  recipientPhone: z.string().trim().min(7).max(32),
  recipientEmail: z.string().trim().email().max(120).optional().nullable(),
  shipStreet: z.string().trim().min(1).max(120),
  shipHouseNumber: z.string().trim().max(32).optional(),
  shipCity: z.string().trim().min(1).max(80),
  delivery: z.enum(["courier", "pickup_point", "self_pickup", "express"]),
  notes: z.string().trim().max(500).nullable().optional(),
  demoPayment: z.literal(true),
  lines: z
    .array(
      z.object({
        productId: z.string().uuid(),
        quantity: z.number().int().positive().max(20),
      }),
    )
    .min(1)
    .max(30),
});

export function parseBody<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    const msg = result.error.issues
      .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
      .join("; ");
    throw new Error(msg);
  }
  return result.data;
}
