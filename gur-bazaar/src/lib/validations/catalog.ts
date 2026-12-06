/**
 * Zod validation schemas + helpers for the catalog admin module
 * (categories, brands, attributes, products, inventory adjustments).
 * Every admin server action parses its input through one of these.
 */

import { z } from "zod";
import { landingContentSchema } from "@/lib/landing-content";

/* ─────────────────────────────── slug helper ─────────────────────────────── */

/**
 * Latin slug generator. Bangla characters are dropped (slugs stay ASCII for
 * SEO-friendly URLs) — when the result is empty the caller falls back to a
 * random suffix and the admin edits the slug manually.
 */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** Random short suffix for slug collision fallbacks: k7x2m9 */
export function randomSlugSuffix(length = 6): string {
  return Math.random()
    .toString(36)
    .slice(2, 2 + length);
}

const slugSchema = z
  .string()
  .trim()
  .min(1, "স্লাগ আবশ্যক।")
  .max(90)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "স্লাগ শুধুমাত্র ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও হাইফেন ধারণ করতে পারে।");

/* ──────────────────────────────── categories ─────────────────────────────── */

export const categoryInputSchema = z.object({
  id: z.string().trim().optional(), // present → update
  name: z.string().trim().min(1, "ক্যাটাগরির নাম (ইংরেজি) আবশ্যক।").max(80),
  nameBn: z.string().trim().min(1, "ক্যাটাগরির বাংলা নাম আবশ্যক।").max(80),
  slug: slugSchema,
  parentId: z
    .string()
    .trim()
    .max(40)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
  description: z.string().trim().max(600).optional().nullable().transform((v) => v || null),
  imageUrl: z.string().trim().max(600).optional().nullable().transform((v) => v || null),
  icon: z.string().trim().max(40).optional().nullable().transform((v) => v || null),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
  metaTitle: z.string().trim().max(120).optional().nullable().transform((v) => v || null),
  metaDescription: z.string().trim().max(300).optional().nullable().transform((v) => v || null),
});

export type CategoryInput = z.infer<typeof categoryInputSchema>;

/* ────────────────────────────────── brands ───────────────────────────────── */

export const brandInputSchema = z.object({
  id: z.string().trim().optional(),
  name: z.string().trim().min(1, "ব্র্যান্ডের নাম (ইংরেজি) আবশ্যক।").max(80),
  nameBn: z.string().trim().max(80).optional().nullable().transform((v) => v || null),
  slug: slugSchema,
  description: z.string().trim().max(600).optional().nullable().transform((v) => v || null),
  logoUrl: z.string().trim().max(600).optional().nullable().transform((v) => v || null),
  website: z
    .string()
    .trim()
    .max(300)
    .optional()
    .nullable()
    .transform((v) => v || null)
    .refine((v) => !v || /^https?:\/\//i.test(v), "ওয়েবসাইট লিংক http(s):// দিয়ে শুরু হতে হবে।"),
  isActive: z.boolean().default(true),
});

export type BrandInput = z.infer<typeof brandInputSchema>;

/* ──────────────────────────────── attributes ─────────────────────────────── */

export const attributeValueInputSchema = z.object({
  id: z.string().trim().max(40).optional(), // present → keep/update
  value: z.string().trim().min(1, "অ্যাট্রিবিউট ভ্যালু আবশ্যক।").max(60),
  valueBn: z.string().trim().max(60).optional().nullable().transform((v) => v || null),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const attributeInputSchema = z.object({
  id: z.string().trim().optional(),
  name: z.string().trim().min(1, "অ্যাট্রিবিউটের নাম আবশ্যক।").max(60),
  nameBn: z.string().trim().max(60).optional().nullable().transform((v) => v || null),
  slug: slugSchema,
  isVariantOption: z.boolean().default(true),
  isFilterable: z.boolean().default(true),
  isRequired: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  values: z.array(attributeValueInputSchema).max(30),
});

export type AttributeInput = z.infer<typeof attributeInputSchema>;

/* ────────────────────────────────── products ─────────────────────────────── */

export const productImageInputSchema = z.object({
  id: z.string().trim().max(40).optional(), // existing ProductImage id
  url: z.string().trim().min(1, "ইমেজ URL আবশ্যক।").max(600),
  alt: z.string().trim().max(160).optional().nullable().transform((v) => v || null),
  isPrimary: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(999).default(0),
});

export const productVariantInputSchema = z.object({
  /** client-side combo key: ordered attributeValueIds joined with "|" */
  key: z.string().trim().max(300),
  attributeValueIds: z.array(z.string().trim().min(1)).max(4),
  sku: z.string().trim().min(1, "ভ্যারিয়েন্ট SKU আবশ্যক।").max(50),
  title: z.string().trim().min(1, "ভ্যারিয়েন্ট টাইটেল আবশ্যক।").max(120),
  regularPrice: z.coerce.number().min(0, "রেগুলার প্রাইস ০ বা তার বেশি হতে হবে।").max(1_000_000),
  salePrice: z.coerce
    .number()
    .min(0)
    .max(1_000_000)
    .nullable()
    .optional()
    .transform((v) => (v === null || v === undefined || v <= 0 ? null : v)),
  costPrice: z.coerce
    .number()
    .min(0)
    .max(1_000_000)
    .nullable()
    .optional()
    .transform((v) => (v === null || v === undefined || v <= 0 ? null : v)),
  stockQty: z.coerce.number().int().min(0, "স্টক ০ বা তার বেশি হতে হবে।").max(1_000_000),
  lowStockThreshold: z.coerce.number().int().min(0).max(10_000).default(5),
  imageUrl: z.string().trim().max(600).optional().nullable().transform((v) => v || null),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export type ProductVariantInput = z.infer<typeof productVariantInputSchema>;

export const productInputSchema = z
  .object({
    id: z.string().trim().max(40).optional(), // present → update
    name: z.string().trim().min(1, "পণ্যের নাম (ইংরেজি) আবশ্যক।").max(140),
    nameBn: z.string().trim().min(1, "পণ্যের বাংলা নাম আবশ্যক।").max(140),
    slug: slugSchema,
    sku: z
      .string()
      .trim()
      .max(50)
      .optional()
      .nullable()
      .transform((v) => (v ? v : null)),
    type: z.enum(["SIMPLE", "VARIABLE"]),
    categoryId: z.string().trim().min(1, "ক্যাটাগরি নির্বাচন করুন।"),
    brandId: z.string().trim().max(40).optional().nullable().transform((v) => (v ? v : null)),
    unit: z.string().trim().min(1).max(20).default("pcs"),
    shortDescription: z.string().trim().max(400).optional().nullable().transform((v) => v || null),
    description: z.string().trim().max(20_000).optional().nullable().transform((v) => v || null),
    // simple-product fields (validated conditionally below)
    regularPrice: z.coerce.number().min(0).max(1_000_000).default(0),
    salePrice: z.coerce
      .number()
      .min(0)
      .max(1_000_000)
      .nullable()
      .optional()
      .transform((v) => (v === null || v === undefined || v <= 0 ? null : v)),
    costPrice: z.coerce
      .number()
      .min(0)
      .max(1_000_000)
      .nullable()
      .optional()
      .transform((v) => (v === null || v === undefined || v <= 0 ? null : v)),
    stockQty: z.coerce.number().int().min(0).max(1_000_000).default(0),
    lowStockThreshold: z.coerce.number().int().min(0).max(10_000).default(5),
    isActive: z.boolean().default(true),
    isFeatured: z.boolean().default(false),
    isBestSeller: z.boolean().default(false),
    tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
    metaTitle: z.string().trim().max(140).optional().nullable().transform((v) => v || null),
    metaDescription: z.string().trim().max(400).optional().nullable().transform((v) => v || null),
    landingContent: landingContentSchema.nullable().optional(),
    images: z.array(productImageInputSchema).max(12).default([]),
    attributeIds: z.array(z.string().trim().min(1)).max(4).default([]),
    variants: z.array(productVariantInputSchema).max(50).default([]),
  })
  .superRefine((data, ctx) => {
    if (data.type === "SIMPLE") {
      if (data.regularPrice <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["regularPrice"],
          message: "সিম্পল পণ্যের রেগুলার প্রাইস আবশ্যক (০ এর বেশি)।",
        });
      }
      if (data.salePrice !== null && data.salePrice >= data.regularPrice && data.regularPrice > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["salePrice"],
          message: "সেল প্রাইস রেগুলার প্রাইসের চেয়ে কম হতে হবে।",
        });
      }
    } else {
      if (data.variants.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["variants"],
          message: "ভ্যারিয়েবল পণ্যে অন্তত একটি ভ্যারিয়েন্ট তৈরি করুন।",
        });
      }
      if (data.attributeIds.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["attributeIds"],
          message: "ভ্যারিয়েবল পণ্যের জন্য অ্যাট্রিবিউট (যেমন Weight) নির্বাচন করুন।",
        });
      }
      const defaultCount = data.variants.filter((v) => v.isDefault).length;
      if (defaultCount > 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["variants"],
          message: "শুধুমাত্র একটি ডিফল্ট ভ্যারিয়েন্ট হতে পারে।",
        });
      }
    }
  });

export type ProductInput = z.infer<typeof productInputSchema>;

/* ────────────────────────── inventory adjustments ────────────────────────── */

export const INVENTORY_ADJUST_TYPES = ["PURCHASE", "DAMAGE", "RETURN", "ADJUSTMENT"] as const;
export type InventoryAdjustType = (typeof INVENTORY_ADJUST_TYPES)[number];

export const INVENTORY_ADJUST_LABELS: Record<
  InventoryAdjustType,
  { bn: string; sign: "+" | "-" | "="; desc: string }
> = {
  PURCHASE: {
    bn: "ক্রয় / রিস্টক",
    sign: "+",
    desc: "সাপ্লায়ার থেকে নতুন পণ্য এসেছে — স্টক বাড়বে",
  },
  DAMAGE: {
    bn: "ড্যামেজ / নষ্ট",
    sign: "-",
    desc: "ভাঙা বা মেয়াদোত্তীর্ণ পণ্য — স্টক কমবে",
  },
  RETURN: {
    bn: "কাস্টমার রিটার্ন",
    sign: "+",
    desc: "ফেরত আসা পণ্য আবার স্টকে যোগ হবে",
  },
  ADJUSTMENT: {
    bn: "ম্যানুয়াল কারেকশন",
    sign: "=",
    desc: "ফিজিক্যাল গণনার ভিত্তিতে সঠিক স্টক সংখ্যা সেট করুন",
  },
};

export const inventoryAdjustInputSchema = z
  .object({
    variantId: z.string().trim().max(40).optional().nullable(),
    productId: z.string().trim().max(40).optional().nullable(),
    type: z.enum(INVENTORY_ADJUST_TYPES),
    quantity: z.coerce.number().int().min(0).max(100_000).default(0), // for +/- types
    absoluteStock: z.coerce.number().int().min(0).max(1_000_000).optional().nullable(), // for ADJUSTMENT
    note: z.string().trim().max(300).optional().nullable().transform((v) => v || null),
  })
  .superRefine((data, ctx) => {
    if (!data.variantId && !data.productId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["productId"],
        message: "ভ্যারিয়েন্ট বা পণ্য নির্বাচন করা হয়নি।",
      });
    }
    if (data.variantId && data.productId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["variantId"],
        message: "একসাথে ভ্যারিয়েন্ট ও পণ্য দুটোই সিলেক্ট করা যাবে না।",
      });
    }
    if (data.type === "ADJUSTMENT") {
      if (data.absoluteStock === null || data.absoluteStock === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["absoluteStock"],
          message: "সঠিক স্টক সংখ্যা (physical count) লিখুন।",
        });
      }
    } else if (data.quantity <= 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["quantity"],
        message: "পরিমাণ (quantity) ০ এর বেশি হতে হবে।",
      });
    }
  });

export type InventoryAdjustInput = z.infer<typeof inventoryAdjustInputSchema>;
