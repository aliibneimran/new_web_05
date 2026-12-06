/**
 * Zod validation schemas — customer CRM management (tags, blocking, notes,
 * manual reward-balance adjustments).
 */

import { z } from "zod";

/** Free-form CRM tags seeded by convention: VIP / REGULAR / RISKY / BLACKLISTED / WHOLESALE */
export const CUSTOMER_TAG_OPTIONS = ["VIP", "REGULAR", "RISKY", "BLACKLISTED", "WHOLESALE"] as const;
export type CustomerTagOption = (typeof CUSTOMER_TAG_OPTIONS)[number];

export const CUSTOMER_TAG_LABELS: Record<CustomerTagOption, { bn: string; tone: "gold" | "success" | "danger" | "secondary" | "outline" }> = {
  VIP: { bn: "ভিআইপি", tone: "gold" },
  REGULAR: { bn: "রেগুলার", tone: "success" },
  RISKY: { bn: "ঝুঁকিপূর্ণ", tone: "danger" },
  BLACKLISTED: { bn: "ব্ল্যাকলিস্টেড", tone: "secondary" },
  WHOLESALE: { bn: "হোলসেল", tone: "outline" },
};

export const customerUpdateSchema = z.object({
  customerId: z.string().trim().min(1, "কাস্টমার আইডি আবশ্যক।"),
  name: z.string().trim().min(2, "নাম কমপক্ষে ২ অক্ষর।").max(120),
  email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .nullable()
    .transform((v) => (v ? v.toLowerCase() : null))
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "ইমেইল ফরম্যাট সঠিক নয়।"),
  address: z.string().trim().max(500).optional().nullable().transform((v) => v || null),
  tags: z.array(z.enum(CUSTOMER_TAG_OPTIONS)).max(5).default([]),
  notes: z.string().trim().max(1000).optional().nullable().transform((v) => v || null),
  isBlocked: z.boolean().default(false),
});

export type CustomerUpdateInput = z.infer<typeof customerUpdateSchema>;

export const rewardAdjustSchema = z
  .object({
    customerId: z.string().trim().min(1),
    mode: z.enum(["ADD", "DEDUCT", "SET"]),
    amount: z.coerce.number().min(0, "পরিমাণ ০ বা তার বেশি হতে হবে।").max(100_000),
    reason: z.string().trim().min(3, "সমন্বয়ের কারণ লিখুন (অডিটের জন্য আবশ্যক)।").max(300),
  })
  .superRefine((data, ctx) => {
    if (data.mode !== "SET" && data.amount <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["amount"],
        message: "যোগ/বাদ মোডে পরিমাণ ০ এর বেশি হতে হবে।",
      });
    }
  });

export type RewardAdjustInput = z.infer<typeof rewardAdjustSchema>;
