import { z } from "zod";
import { ASSIGNABLE_ROLES } from "@/domain/access";
import { NOTICE_KINDS, NOTIFY_CHANNELS } from "@/domain/notify";
import { MAX_LEAD_DAYS } from "@/domain/supply";
import { daySchema } from "@/lib/period";
import { PAGE_SIZES } from "@/lib/pagination";
import { VIEWED_ROLES, type ViewedRole } from "@/domain/view-as";

export const uuid = z.string().uuid();

export const saveUserSchema = z.object({
  id: uuid.optional(),
  name: z.string().trim().min(1, "יש להזין שם").max(120),
  username: z.string().trim().max(64).optional(),
  email: z.string().trim().email("אימייל לא תקין").max(120),
  phone: z.string().trim().max(32).optional(),
  telegram: z.string().trim().max(64).optional(),
  roles: z.array(z.enum(["ops", ...ASSIGNABLE_ROLES])).min(1, "יש לבחור לפחות תפקיד אחד"),
});

export const viewAsSchema = z.object({ role: z.enum(VIEWED_ROLES as [ViewedRole, ...ViewedRole[]]).nullable() });

const noticeAddress = z.string().trim().max(120).default("");

export const noticePersonSchema = z.object({
  id: uuid.optional(),
  contact: z.boolean(),
  name: z.string().trim().max(80).optional(),
  kinds: z.array(z.enum(NOTICE_KINDS)),
  channels: z.array(z.enum(NOTIFY_CHANNELS)),
  own: z.object({ email: noticeAddress, telegram: noticeAddress, whatsapp: noticeAddress }),
});

export const removeNoticePersonSchema = z.object({ id: uuid, contact: z.boolean() });

/** The code inside the link that a person opens to connect their Telegram. */
export const telegramCodeSchema = z.object({ code: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/) });

const pageSize = z.number().int().refine((size) => PAGE_SIZES.some((option) => option === size));

export const pageSizesSchema = z.object({
  rowsPerPage: pageSize,
  pageRows: z.record(z.string().max(60), pageSize).refine((pages) => Object.keys(pages).length <= 60),
});

/** Null goes back to what the system works out by itself. */
export const supplySchema = z.union([
  z.object({ productId: uuid, days: z.number().int().min(1).max(MAX_LEAD_DAYS).nullable() }),
  z.object({ purchaseOrderId: uuid, expectedOn: daySchema.nullable() }),
]);

export const onboardingSchema = z.object({ userId: uuid, action: z.enum(["send", "copy"]) });

export const codeBotLevelSchema = z.object({ userId: uuid, level: z.number().int().min(0).max(3) });

export const setUserActiveSchema = z.object({ id: uuid, active: z.boolean() });

export const pickStartSchema = z.object({
  orderId: uuid,
  basketBarcode: z.string().trim().min(1).max(64),
});

export const pickScanSchema = z
  .object({
    pickTaskLineId: uuid.optional(),
    pickTaskId: uuid.optional(),
    barcode: z.string().trim().min(1).max(64),
    clientScanId: z.string().trim().min(8).max(128),
    quantity: z.number().int().min(1).max(999).optional(),
  })
  .refine((value) => Boolean(value.pickTaskLineId || value.pickTaskId), {
    message: "pick target required",
    path: ["pickTaskId"],
  });

export const pickTaskIdSchema = z.object({
  pickTaskId: uuid,
});

export const pickLineIdSchema = z.object({
  pickTaskLineId: uuid,
});

export const pickShortSchema = z.object({
  pickTaskLineId: uuid,
  foundQty: z.number().int().min(0).max(999),
});

export const pickCancelSchema = z.object({
  pickTaskId: uuid,
  reason: z.string().trim().max(500).optional(),
});

export const packStartSchema = z.object({
  basketBarcode: z.string().trim().min(1).max(64),
  orderId: uuid.optional(),
});

export const packScanSchema = z.object({
  packTaskLineId: uuid,
  barcode: z.string().trim().min(1).max(64),
  clientScanId: z.string().trim().min(8).max(128),
});

export const packTaskIdSchema = z.object({
  packTaskId: uuid,
});

export const packCompleteSchema = packTaskIdSchema.extend({
  simulateCarrierFailure: z.boolean().optional(),
});

export const holdActionSchema = z.object({
  orderId: uuid,
  explanation: z.string().trim().min(1).max(500),
  action: z.enum(["explain", "release", "cancel"]),
});

export const packExceptionSchema = z.object({
  packTaskId: uuid,
  reason: z.string().trim().min(1).max(500),
});

export const handoverScanSchema = z.object({
  tracking: z.string().trim().min(1).max(64),
});

export const orderLineSchema = z.object({
  productId: uuid,
  quantity: z.number().int().positive().max(999),
  type: z.enum(["purchased", "gift"]).optional(),
});

export const orderCreateSchema = z.object({
  externalId: z.string().trim().max(64).optional(),
  channelName: z.string().trim().max(64).optional(),
  type: z.enum(["standard", "same_day"]),
  priceTier: z.enum(["consumer", "store"]),
  notes: z.string().trim().max(1000).nullable().optional(),
  couponCode: z.string().trim().max(64).nullable().optional(),
  discountAmount: z.string().trim().max(32).nullable().optional(),
  recipientName: z.string().trim().min(1).max(120),
  recipientPhone: z.string().trim().min(7).max(32),
  recipientEmail: z.string().trim().email().max(120).nullable().optional(),
  shipStreet: z.string().trim().min(1).max(120),
  shipHouseNumber: z.string().trim().max(32).optional(),
  shipFloor: z.string().trim().max(32).optional(),
  shipApartment: z.string().trim().max(32).optional(),
  shipCity: z.string().trim().min(1).max(80),
  shipPostalCode: z.string().trim().max(16).optional(),
  lines: z.array(orderLineSchema).min(1).max(50),
  allocate: z.boolean().optional(),
  deliveryMethod: z.enum(["courier", "store_run", "self_pickup"]).optional(),
  deliveryInstruction: z.string().trim().max(500).nullable().optional(),
});

export const testNoticeSchema = z.object({
  targets: z
    .object({
      email: z.string().max(1000).optional(),
      telegram: z.string().max(1000).optional(),
      whatsapp: z.string().max(1000).optional(),
    })
    .strict()
    .optional(),
});

export const forecastQuerySchema = z.object({
  source: z.enum(["real", "sample"]).default("real"),
  leadDays: z.coerce.number().int().min(1).max(90).default(14),
  coverDays: z.coerce.number().int().min(7).max(120).default(28),
});

export const insightsQuerySchema = z.object({
  view: z.enum(["management", "marketing", "sales"]),
  source: z.enum(["real", "sample"]).default("real"),
  days: z.coerce.number().pipe(z.union([z.literal(7), z.literal(28), z.literal(90)])).default(28),
});

export const auditUndoSchema = z.object({
  eventId: uuid,
});

export const sessionSwitchSchema = z.object({
  email: z.string().trim().email().max(120),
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

const password = z.string().min(1).max(200);
/** A reply from the browser's passkey dialog. The passkey library checks its contents. */
const passkeyReply = z.looseObject({
  id: z.string().min(1).max(2000),
  rawId: z.string().min(1).max(2000),
  type: z.literal("public-key"),
  response: z.looseObject({ clientDataJSON: z.string().min(1).max(20_000) }),
  clientExtensionResults: z.looseObject({}),
});

export const passwordSignInSchema = z.object({ login: z.string().trim().min(1).max(200), password });
export const passwordForgotSchema = z.object({ login: z.string().trim().min(1).max(200) });
export const passwordResetSchema = z.object({ token: z.string().min(20).max(100), password });
export const passwordChangeSchema = z.object({ current: password.optional(), next: password });
export const passkeySignInSchema = z.object({ response: passkeyReply });
export const passkeyAddSchema = z.object({ response: passkeyReply, name: z.string().trim().min(1).max(60) });
export const passkeyRemoveSchema = z.object({ id: z.string().min(1).max(2000) });
export const userSignInSchema = z.object({ userId: uuid, action: z.enum(["link", "clear"]) });
export const userSignInQuerySchema = z.object({ user: uuid });
