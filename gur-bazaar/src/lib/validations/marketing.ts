/**
 * Zod validation schemas — marketing engine (campaigns / flash sales,
 * coupons, referral program settings).
 */

import { z } from "zod";

const isoDate = z
  .string()
  .trim()
  .min(1, "তারিখ আবশ্যক।")
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "সঠিক তারিখ দিন।");

/* ───────────────────────────── campaigns ───────────────────────────── */

export const campaignInputSchema = z
  .object({
    id: z.string().trim().max(40).optional(), // present → update
    name: z.string().trim().min(2, "ক্যাম্পেইনের নাম আবশ্যক।").max(120),
    nameBn: z.string().trim().max(120).optional().nullable().transform((v) => v || null),
    slug: z
      .string()
      .trim()
      .min(1, "স্লাগ আবশ্যক।")
      .max(90)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "স্লাগ: ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন।"),
    type: z.enum(["FLASH_SALE", "SEASONAL", "REGULAR"]),
    discountType: z.enum(["PERCENTAGE", "FIXED"]),
    discountValue: z.coerce.number().min(1, "ডিসকাউন্ট ভ্যালু ১ বা তার বেশি।").max(1_000_000),
    bannerImageUrl: z.string().trim().max(600).optional().nullable().transform((v) => v || null),
    startsAt: isoDate,
    endsAt: isoDate,
    isActive: z.boolean().default(true),
    productIds: z.array(z.string().trim().min(1)).min(1, "অন্তত একটি পণ্য নির্বাচন করুন।").max(100),
  })
  .superRefine((data, ctx) => {
    if (new Date(data.endsAt).getTime() <= new Date(data.startsAt).getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endsAt"],
        message: "শেষ সময় শুরুর সময়ের পরে হতে হবে।",
      });
    }
    if (data.discountType === "PERCENTAGE" && data.discountValue > 90) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discountValue"],
        message: "পার্সেন্টেজ ডিসকাউন্ট সর্বোচ্চ ৯০% হতে পারে।",
      });
    }
  });

export type CampaignInput = z.infer<typeof campaignInputSchema>;

/* ─────────────────────────────── coupons ─────────────────────────────── */

export const couponInputSchema = z
  .object({
    id: z.string().trim().max(40).optional(),
    code: z
      .string()
      .trim()
      .min(3, "কুপন কোড কমপক্ষে ৩ অক্ষর।")
      .max(40)
      .transform((v) => v.toUpperCase().replace(/\s+/g, ""))
      .refine((v) => /^[A-Z0-9_-]+$/.test(v), "কোডে শুধু ইংরেজি বড় হাতের অক্ষর, সংখ্যা, - ও _ ব্যবহার করুন।"),
    description: z.string().trim().max(300).optional().nullable().transform((v) => v || null),
    discountType: z.enum(["PERCENTAGE", "FIXED", "FREE_SHIPPING"]),
    value: z.coerce.number().min(0).max(1_000_000).default(0),
    minOrderAmount: z.coerce.number().min(0).max(1_000_000).default(0),
    maxDiscountAmount: z.coerce
      .number()
      .min(0)
      .max(1_000_000)
      .optional()
      .nullable()
      .transform((v) => (v && v > 0 ? v : null)),
    usageLimit: z.coerce
      .number()
      .int()
      .min(1)
      .max(1_000_000)
      .optional()
      .nullable()
      .transform((v) => (v && v > 0 ? v : null)),
    perUserLimit: z.coerce
      .number()
      .int()
      .min(1)
      .max(1000)
      .optional()
      .nullable()
      .transform((v) => (v && v > 0 ? v : null)),
    startsAt: isoDate.optional().nullable().transform((v) => (v ? new Date(v) : null)),
    expiresAt: isoDate.optional().nullable().transform((v) => (v ? new Date(v) : null)),
    isActive: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.discountType === "PERCENTAGE" && (data.value <= 0 || data.value > 90)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["value"],
        message: "পার্সেন্টেজ কুপনে ভ্যালু ১–৯০ এর মধ্যে হতে হবে।",
      });
    }
    if (data.discountType === "FIXED" && data.value <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["value"],
        message: "ফিক্সড কুপনে ভ্যালু ০ এর বেশি হতে হবে।",
      });
    }
    if (
      data.startsAt &&
      data.expiresAt &&
      data.expiresAt.getTime() <= data.startsAt.getTime()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["expiresAt"],
        message: "মেয়াদোত্তীর্ণ তারিখ শুরুর তারিখের পরে হতে হবে।",
      });
    }
  });

export type CouponInput = z.infer<typeof couponInputSchema>;

/* ──────────────────────── referral program settings ──────────────────────── */

export const referralSettingsSchema = z.object({
  enabled: z.boolean().default(true),
  referrerRewardType: z.enum(["PERCENTAGE", "FIXED"]),
  referrerRewardValue: z.coerce.number().min(0, "০ বা তার বেশি হতে হবে।").max(100_000),
  refereeDiscountType: z.enum(["PERCENTAGE", "FIXED"]),
  refereeDiscountValue: z.coerce.number().min(0).max(90),
  minOrder: z.coerce.number().min(0).max(1_000_000),
});

export type ReferralSettingsInput = z.infer<typeof referralSettingsSchema>;

export interface ReferralSettingsResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}
