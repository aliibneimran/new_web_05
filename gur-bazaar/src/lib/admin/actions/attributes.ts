"use server";

import "server-only";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import {
  getStaffSession,
  hasPermission,
  requirePermission,
  PermissionDeniedError,
  logActivity,
} from "@/lib/auth/rbac";
import { attributeInputSchema } from "@/lib/validations/catalog";

export interface MutationResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  id?: string;
}

function toErrorResult(error: unknown, context: string): MutationResult {
  if (error instanceof PermissionDeniedError) {
    return { ok: false, error: "এই কাজের অনুমতি আপনার রোলে নেই।" };
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return { ok: false, error: "এই নাম/স্লাগ বা ভ্যালু আগে থেকেই আছে।" };
  }
  console.error(`[admin/${context}]`, error);
  return { ok: false, error: "সার্ভার সমস্যা হয়েছে — আবার চেষ্টা করুন।" };
}

/* ────────────────────────────── save attribute ───────────────────────────── */

/**
 * Create/update an attribute and replace its value list in one transaction.
 * Removing values that are already used by product variants is blocked — the
 * admin must first clean up the affected products (protects VariantValue integrity).
 */
export async function saveAttribute(input: unknown): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) {
      return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি — .env.local সেটআপ করুন।" };
    }
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে — আবার লগইন করুন।" };
    requirePermission(staff, "products.write");

    const parsed = attributeInputSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".") || "form";
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return { ok: false, error: "ফর্মে কিছু ভুল আছে — চেক করুন।", fieldErrors };
    }
    const data = parsed.data;

    // Duplicate values inside the submission
    const seen = new Set<string>();
    for (const v of data.values) {
      const key = v.value.toLowerCase();
      if (seen.has(key)) {
        return {
          ok: false,
          fieldErrors: { values: `"${v.value}" ভ্যালুটি একাধিকবার দেওয়া হয়েছে।` },
          error: "ফর্মে কিছু ভুল আছে।",
        };
      }
      seen.add(key);
    }

    const slugTaken = await prisma.attribute.findFirst({
      where: { slug: data.slug, ...(data.id ? { id: { not: data.id } } : {}) },
      select: { id: true },
    });
    if (slugTaken) {
      return { ok: false, fieldErrors: { slug: "এই স্লাগ আগে থেকেই আছে।" }, error: "ফর্মে কিছু ভুল আছে।" };
    }

    const result = await prisma.$transaction(async (tx) => {
      // Upsert the attribute itself
      const attribute = data.id
        ? await tx.attribute.update({
            where: { id: data.id },
            data: {
              name: data.name,
              nameBn: data.nameBn,
              slug: data.slug,
              isVariantOption: data.isVariantOption,
              isFilterable: data.isFilterable,
              isRequired: data.isRequired,
              sortOrder: data.sortOrder,
            },
          })
        : await tx.attribute.create({
            data: {
              name: data.name,
              nameBn: data.nameBn,
              slug: data.slug,
              isVariantOption: data.isVariantOption,
              isFilterable: data.isFilterable,
              isRequired: data.isRequired,
              sortOrder: data.sortOrder,
            },
          });

      const existingValues = await tx.attributeValue.findMany({ where: { attributeId: attribute.id } });
      const incomingIds = new Set(data.values.map((v) => v.id).filter(Boolean) as string[]);
      const removedValues = existingValues.filter((v) => !incomingIds.has(v.id));

      // Block removal of values already wired into product variants
      if (removedValues.length > 0) {
        const usedCount = await tx.variantValue.count({
          where: { attributeValueId: { in: removedValues.map((v) => v.id) } },
        });
        if (usedCount > 0) {
          const usedNames = removedValues
            .filter((v) => v.value)
            .map((v) => `"${v.value}"`)
            .join(", ");
          return {
            blocked: true as const,
            error: `ভ্যালু ${usedNames} ইতিমধ্যে ${usedCount}টি প্রোডাক্ট ভ্যারিয়েন্টে ব্যবহার হচ্ছে — ওই পণ্যগুলো আপডেট না করা পর্যন্ত ভ্যালুটি মুছতে পারবেন না।`,
          };
        }
      }

      // Replace value list: delete removed, upsert the rest
      await tx.attributeValue.deleteMany({ where: { id: { in: removedValues.map((v) => v.id) } } });

      for (const v of data.values) {
        if (v.id) {
          await tx.attributeValue.update({
            where: { id: v.id },
            data: { value: v.value, valueBn: v.valueBn, sortOrder: v.sortOrder },
          });
        } else {
          await tx.attributeValue.create({
            data: {
              attributeId: attribute.id,
              value: v.value,
              valueBn: v.valueBn,
              sortOrder: v.sortOrder,
            },
          });
        }
      }

      return { blocked: false as const, attributeId: attribute.id };
    });

    if (result.blocked) return { ok: false, error: result.error };

    await logActivity({
      userId: staff.id,
      action: data.id ? "ATTRIBUTE_UPDATE" : "ATTRIBUTE_CREATE",
      module: "catalog",
      description: `${staff.name} saved attribute ${data.name} (${data.values.length} values)`,
      metadata: { attributeId: result.attributeId, slug: data.slug },
    });

    revalidatePath("/admin/attributes");
    revalidatePath("/admin/products/new");
    return { ok: true, id: result.attributeId };
  } catch (error) {
    return toErrorResult(error, "save-attribute");
  }
}

/* ───────────────────────────── delete attribute ──────────────────────────── */

export async function deleteAttribute(id: string): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে — আবার লগইন করুন।" };
    requirePermission(staff, "products.write");

    const attribute = await prisma.attribute.findUnique({
      where: { id },
      include: {
        _count: { select: { products: true } },
        values: { select: { _count: { select: { variantValues: true } } } },
      },
    });
    if (!attribute) return { ok: false, error: "অ্যাট্রিবিউট খুঁজে পাওয়া যায়নি।" };

    const variantUsage = attribute.values.reduce((sum, v) => sum + v._count.variantValues, 0);
    if (attribute._count.products > 0 || variantUsage > 0) {
      return {
        ok: false,
        error: `"${attribute.name}" অ্যাট্রিবিউটটি ${attribute._count.products}টি পণ্য ও ${variantUsage}টি ভ্যারিয়েন্টে ব্যবহার হচ্ছে — প্রথমে ওই পণ্যগুলো থেকে সরান।`,
      };
    }

    await prisma.attribute.delete({ where: { id } });

    await logActivity({
      userId: staff.id,
      action: "ATTRIBUTE_DELETE",
      module: "catalog",
      description: `${staff.name} deleted attribute ${attribute.name}`,
      metadata: { attributeId: id, slug: attribute.slug },
    });

    revalidatePath("/admin/attributes");
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "delete-attribute");
  }
}

/* ────────────────────────────── read attributes ─────────────────────────── */

export interface AttributeManagerRow {
  id: string;
  name: string;
  nameBn: string | null;
  slug: string;
  isVariantOption: boolean;
  isFilterable: boolean;
  isRequired: boolean;
  sortOrder: number;
  productCount: number;
  values: { id: string; value: string; valueBn: string | null; sortOrder: number; variantUsage: number }[];
}

export async function getAttributesForManager(): Promise<
  MutationResult & { attributes?: AttributeManagerRow[]; canWrite?: boolean }
> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    if (!hasPermission(staff, "products.read")) return { ok: false, error: "এই পেজ দেখার অনুমতি নেই।" };

    const attributes = await prisma.attribute.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: {
        _count: { select: { products: true } },
        values: {
          orderBy: { sortOrder: "asc" },
          include: { _count: { select: { variantValues: true } } },
        },
      },
    });

    return {
      ok: true,
      attributes: attributes.map((a) => ({
        id: a.id,
        name: a.name,
        nameBn: a.nameBn,
        slug: a.slug,
        isVariantOption: a.isVariantOption,
        isFilterable: a.isFilterable,
        isRequired: a.isRequired,
        sortOrder: a.sortOrder,
        productCount: a._count.products,
        values: a.values.map((v) => ({
          id: v.id,
          value: v.value,
          valueBn: v.valueBn,
          sortOrder: v.sortOrder,
          variantUsage: v._count.variantValues,
        })),
      })),
      canWrite: hasPermission(staff, "products.write"),
    };
  } catch (error) {
    return toErrorResult(error, "get-attributes");
  }
}
