"use server";

import "server-only";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";

import { prisma, isDatabaseConfigured, dbTransaction } from "@/lib/prisma";
import {
  getStaffSession,
  requirePermission,
  PermissionDeniedError,
  logActivity,
} from "@/lib/auth/rbac";
import { productInputSchema } from "@/lib/validations/catalog";
import { normalizeLandingContent } from "@/lib/landing-content";
import { deleteMedia } from "@/lib/supabase/storage";

export interface MutationResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  id?: string;
  slug?: string;
}

function toErrorResult(error: unknown, context: string): MutationResult {
  if (error instanceof PermissionDeniedError) {
    return { ok: false, error: "এই কাজের অনুমতি আপনার রোলে নেই।" };
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const target = Array.isArray(error.meta?.target) ? (error.meta.target as string[]) : [];
      if (target.includes("sku")) {
        return { ok: false, error: "এই SKU আগে থেকেই ব্যবহার হচ্ছে — অন্য SKU দিন।" };
      }
      return { ok: false, fieldErrors: { slug: "এই স্লাগ আগে থেকেই আছে।" }, error: "স্লাগ বা SKU ডুপ্লিকেট।" };
    }
    if (error.code === "P2025") {
      return { ok: false, error: "রেকর্ডটি খুঁজে পাওয়া যায়নি — পেজ রিফ্রেশ করে আবার চেষ্টা করুন।" };
    }
  }
  console.error(`[admin/${context}]`, error);
  return { ok: false, error: "সার্ভার সমস্যা হয়েছে — আবার চেষ্টা করুন।" };
}

/* ─────────────────────────────── save product ────────────────────────────── */

/**
 * Create or update a product atomically:
 *   product row → images diff → variant attributes → variant matrix diff
 *   → OPENING InventoryLog for brand-new variants → denormalized price/stock rollup.
 *
 * Variant matching is by ordered attributeValueIds combo, so re-generating the
 * matrix preserves stock/price edits of unchanged combos.
 */
export async function saveProduct(input: unknown): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) {
      return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি — .env.local সেটআপ করুন।" };
    }
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে — আবার লগইন করুন।" };
    requirePermission(staff, "products.write");

    const parsed = productInputSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".") || "form";
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return { ok: false, error: "ফর্মে কিছু ভুল আছে — চেক করুন।", fieldErrors };
    }
    const data = parsed.data;

    // ── Pre-flight validation ──
    const categoryExists = await prisma.category.findUnique({
      where: { id: data.categoryId },
      select: { id: true },
    });
    if (!categoryExists) {
      return { ok: false, fieldErrors: { categoryId: "ক্যাটাগরি পাওয়া যায়নি।" }, error: "ফর্মে কিছু ভুল আছে।" };
    }
    if (data.brandId) {
      const brandExists = await prisma.brand.findUnique({ where: { id: data.brandId }, select: { id: true } });
      if (!brandExists) {
        return { ok: false, fieldErrors: { brandId: "ব্র্যান্ড পাওয়া যায়নি।" }, error: "ফর্মে কিছু ভুল আছে।" };
      }
    }

    const slugTaken = await prisma.product.findFirst({
      where: { slug: data.slug, ...(data.id ? { id: { not: data.id } } : {}) },
      select: { id: true },
    });
    if (slugTaken) {
      return { ok: false, fieldErrors: { slug: "এই স্লাগ আগে থেকেই আছে।" }, error: "ফর্মে কিছু ভুল আছে।" };
    }

    if (data.sku) {
      const skuTaken = await prisma.product.findFirst({
        where: { sku: data.sku, ...(data.id ? { id: { not: data.id } } : {}) },
        select: { id: true },
      });
      if (skuTaken) {
        return { ok: false, fieldErrors: { sku: "এই বেস SKU আগে থেকেই আছে।" }, error: "ফর্মে কিছু ভুল আছে।" };
      }
    }

    // attributeIds must exist & be variant options
    if (data.attributeIds.length > 0) {
      const found = await prisma.attribute.count({
        where: { id: { in: data.attributeIds }, isVariantOption: true },
      });
      if (found !== data.attributeIds.length) {
        return {
          ok: false,
          fieldErrors: { attributeIds: "এক বা একাধিক অ্যাট্রিবিউট অবৈধ বা ভ্যারিয়েন্ট অপশন নয়।" },
          error: "ফর্মে কিছু ভুল আছে।",
        };
      }
    }

    // All attributeValueIds referenced by variants must belong to the selected attributes
    const requestedValueIds = Array.from(new Set(data.variants.flatMap((v) => v.attributeValueIds)));
    if (requestedValueIds.length > 0) {
      const foundValues = await prisma.attributeValue.count({
        where: { id: { in: requestedValueIds }, attributeId: { in: data.attributeIds } },
      });
      if (foundValues !== requestedValueIds.length) {
        return {
          ok: false,
          fieldErrors: { variants: "ভ্যারিয়েন্ট কম্বিনেশনে অবৈধ অ্যাট্রিবিউট ভ্যালু আছে — ম্যাট্রিক্স আবার জেনারেট করুন।" },
          error: "ফর্মে কিছু ভুল আছে।",
        };
      }
    }

    // Duplicate combo keys guard
    const comboKeys = new Set<string>();
    for (const variant of data.variants) {
      const key = [...variant.attributeValueIds].sort().join("|");
      if (comboKeys.has(key)) {
        return {
          ok: false,
          fieldErrors: { variants: "একই অ্যাট্রিবিউট কম্বিনেশনে একাধিক ভ্যারিয়েন্ট আছে।" },
          error: "ফর্মে কিছু ভুল আছে।",
        };
      }
      comboKeys.add(key);
    }

    // Duplicate SKUs among variants / vs base
    const skuSet = new Set<string>();
    for (const variant of data.variants) {
      const key = variant.sku.toLowerCase();
      if (data.sku && key === data.sku.toLowerCase()) {
        return { ok: false, fieldErrors: { variants: `ভ্যারিয়েন্ট SKU "${variant.sku}" বেস SKU-এর সাথে মিলে গেছে।` }, error: "ফর্মে কিছু ভুল আছে।" };
      }
      if (skuSet.has(key)) {
        return { ok: false, fieldErrors: { variants: `ডুপ্লিকেট ভ্যারিয়েন্ট SKU: "${variant.sku}"` }, error: "ফর্মে কিছু ভুল আছে।" };
      }
      skuSet.add(key);
    }
    const skuTakenByOthers = await prisma.productVariant.findMany({
      where: { sku: { in: data.variants.map((v) => v.sku) }, ...(data.id ? { productId: { not: data.id } } : {}) },
      select: { sku: true },
    });
    if (skuTakenByOthers.length > 0) {
      return {
        ok: false,
        fieldErrors: { variants: `SKU অন্য পণ্যে ব্যবহৃত: ${skuTakenByOthers.map((v) => v.sku).join(", ")}` },
        error: "ফর্মে কিছু ভুল আছে।",
      };
    }

    // Landing content normalization (schema already validated the shape)
    const landing = data.landingContent ? normalizeLandingContent(data.landingContent) : null;

    // Denormalized rollup for VARIABLE products (min price / total stock across variants)
    const rollup =
      data.type === "VARIABLE" && data.variants.length > 0
        ? {
            regularPrice: Math.min(...data.variants.map((v) => v.regularPrice)),
            salePrice: (() => {
              const salePrices = data.variants
                .map((v) => v.salePrice)
                .filter((p): p is number => p !== null && p !== undefined);
              return salePrices.length > 0 ? Math.min(...salePrices) : null;
            })(),
            stockQty: data.variants.reduce((sum, v) => sum + v.stockQty, 0),
          }
        : {
            regularPrice: data.regularPrice,
            salePrice: data.salePrice ?? null,
            stockQty: data.stockQty,
          };

    // Exactly one primary image
    const images = data.images.map((img, i) => ({
      ...img,
      sortOrder: img.sortOrder ?? i,
      isPrimary: data.images.some((x) => x.isPrimary) ? Boolean(img.isPrimary) : i === 0,
    }));

    const productId = await dbTransaction(async (tx) => {
      // 1. Product row
      const product = data.id
        ? await tx.product.update({
            where: { id: data.id },
            data: {
              name: data.name,
              nameBn: data.nameBn,
              slug: data.slug,
              sku: data.sku,
              type: data.type,
              categoryId: data.categoryId,
              brandId: data.brandId,
              unit: data.unit,
              shortDescription: data.shortDescription,
              description: data.description,
              regularPrice: rollup.regularPrice,
              salePrice: rollup.salePrice,
              costPrice: data.type === "SIMPLE" ? data.costPrice : null,
              stockQty: rollup.stockQty,
              lowStockThreshold: data.lowStockThreshold,
              isActive: data.isActive,
              isFeatured: data.isFeatured,
              isBestSeller: data.isBestSeller,
              tags: data.tags,
              landingContent: (landing ?? undefined) as never,
              metaTitle: data.metaTitle,
              metaDescription: data.metaDescription,
            },
          })
        : await tx.product.create({
            data: {
              name: data.name,
              nameBn: data.nameBn,
              slug: data.slug,
              sku: data.sku,
              type: data.type,
              categoryId: data.categoryId,
              brandId: data.brandId,
              unit: data.unit,
              shortDescription: data.shortDescription,
              description: data.description,
              regularPrice: rollup.regularPrice,
              salePrice: rollup.salePrice,
              costPrice: data.type === "SIMPLE" ? data.costPrice : null,
              stockQty: rollup.stockQty,
              lowStockThreshold: data.lowStockThreshold,
              isActive: data.isActive,
              isFeatured: data.isFeatured,
              isBestSeller: data.isBestSeller,
              tags: data.tags,
              landingContent: (landing ?? undefined) as never,
              metaTitle: data.metaTitle,
              metaDescription: data.metaDescription,
            },
          });

      // 2. Images diff (existing rows kept by id, removed rows deleted)
      const existingImages = await tx.productImage.findMany({
        where: { productId: product.id, variantId: null },
        select: { id: true, url: true },
      });
      const keepImageIds = new Set(images.map((img) => img.id).filter(Boolean) as string[]);
      const removedImages = existingImages.filter((img) => !keepImageIds.has(img.id));
      if (removedImages.length > 0) {
        await tx.productImage.deleteMany({ where: { id: { in: removedImages.map((img) => img.id) } } });
      }
      for (const img of images) {
        if (img.id) {
          await tx.productImage.update({
            where: { id: img.id },
            data: { url: img.url, alt: img.alt, isPrimary: img.isPrimary, sortOrder: img.sortOrder },
          });
        } else {
          await tx.productImage.create({
            data: {
              productId: product.id,
              url: img.url,
              alt: img.alt,
              isPrimary: img.isPrimary,
              sortOrder: img.sortOrder,
            },
          });
        }
      }

      // 3. Variant attributes (which attributes participate)
      await tx.productAttribute.deleteMany({ where: { productId: product.id } });
      if (data.type === "VARIABLE" && data.attributeIds.length > 0) {
        await tx.productAttribute.createMany({
          data: data.attributeIds.map((attributeId, i) => ({
            productId: product.id,
            attributeId,
            isVariantOption: true,
            sortOrder: i,
          })),
        });
      }

      // 4. Variant matrix diff
      if (data.type === "VARIABLE") {
        const existingVariants = await tx.productVariant.findMany({
          where: { productId: product.id },
          select: {
            id: true,
            sku: true,
            stockQty: true,
            variantValues: { select: { attributeValueId: true } },
          },
        });

        // key = sorted attributeValueIds combo
        const existingByCombo = new Map<string, { id: string; sku: string }>();
        for (const variant of existingVariants) {
          const key = variant.variantValues.map((vv) => vv.attributeValueId).sort().join("|");
          existingByCombo.set(key, { id: variant.id, sku: variant.sku });
        }

        const incomingKeys = new Set<string>();
        for (const variant of data.variants) {
          const key = [...variant.attributeValueIds].sort().join("|");
          incomingKeys.add(key);

          const match = existingByCombo.get(key);
          if (match) {
            await tx.productVariant.update({
              where: { id: match.id },
              data: {
                sku: variant.sku,
                title: variant.title,
                regularPrice: variant.regularPrice,
                salePrice: variant.salePrice,
                costPrice: variant.costPrice,
                stockQty: variant.stockQty,
                lowStockThreshold: variant.lowStockThreshold,
                imageUrl: variant.imageUrl,
                isDefault: variant.isDefault,
                isActive: variant.isActive,
              },
            });
          } else {
            const created = await tx.productVariant.create({
              data: {
                productId: product.id,
                sku: variant.sku,
                title: variant.title,
                regularPrice: variant.regularPrice,
                salePrice: variant.salePrice,
                costPrice: variant.costPrice,
                stockQty: variant.stockQty,
                lowStockThreshold: variant.lowStockThreshold,
                imageUrl: variant.imageUrl,
                isDefault: variant.isDefault,
                isActive: variant.isActive,
              },
            });
            await tx.variantValue.createMany({
              data: variant.attributeValueIds.map((attributeValueId) => ({
                variantId: created.id,
                attributeValueId,
              })),
            });
            // Opening stock audit entry for brand-new variants
            if (created.stockQty > 0) {
              await tx.inventoryLog.create({
                data: {
                  productId: product.id,
                  variantId: created.id,
                  userId: staff.id,
                  type: "OPENING",
                  quantity: created.stockQty,
                  stockAfter: created.stockQty,
                  referenceType: "MANUAL",
                  note: "নতুন ভ্যারিয়েন্টের ওপেনিং স্টক",
                },
              });
            }
          }
        }

        // Remove variants whose combos were dropped
        const removedIds = existingVariants
          .filter((v) => {
            const key = v.variantValues.map((vv) => vv.attributeValueId).sort().join("|");
            return !incomingKeys.has(key);
          })
          .map((v) => v.id);
        if (removedIds.length > 0) {
          await tx.productVariant.deleteMany({ where: { id: { in: removedIds } } });
        }
      } else {
        // SIMPLE products carry no variants
        await tx.productVariant.deleteMany({ where: { productId: product.id } });
        await tx.productAttribute.deleteMany({ where: { productId: product.id } });
      }

      // 5. Opening stock audit for a brand-new SIMPLE product
      if (!data.id && data.type === "SIMPLE" && data.stockQty > 0) {
        await tx.inventoryLog.create({
          data: {
            productId: product.id,
            userId: staff.id,
            type: "OPENING",
            quantity: data.stockQty,
            stockAfter: data.stockQty,
            referenceType: "MANUAL",
            note: "নতুন পণ্যের ওপেনিং স্টক",
          },
        });
      }

      return product.id;
    });

    await logActivity({
      userId: staff.id,
      action: data.id ? "PRODUCT_UPDATE" : "PRODUCT_CREATE",
      module: "products",
      description: `${staff.name} saved product ${data.nameBn} (${data.type}, ${data.variants.length || 1} SKU)`,
      metadata: { productId, slug: data.slug, type: data.type },
    });

    revalidatePath("/admin/products");
    revalidatePath("/admin/inventory");
    revalidatePath("/"); // storefront home (featured grids)
    return { ok: true, id: productId, slug: data.slug };
  } catch (error) {
    return toErrorResult(error, "save-product");
  }
}

/* ────────────────────────────── delete product ───────────────────────────── */

export async function deleteProduct(id: string): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে — আবার লগইন করুন।" };
    requirePermission(staff, "products.write");

    const product = await prisma.product.findUnique({
      where: { id },
      include: { _count: { select: { orderItems: true } }, images: { select: { url: true } } },
    });
    if (!product) return { ok: false, error: "পণ্য খুঁজে পাওয়া যায়নি।" };

    if (product._count.orderItems > 0) {
      return {
        ok: false,
        error: `এই পণ্যের ${product._count.orderItems}টি অর্ডার রেকর্ড আছে — মুছা যাবে না। পণ্যটি নিষ্ক্রিয় (inactive) করে দিন।`,
      };
    }

    await prisma.product.delete({ where: { id } });

    // Best-effort storage cleanup of its images
    for (const image of product.images) {
      try {
        await deleteMedia(image.url);
      } catch {
        // non-fatal
      }
    }

    await logActivity({
      userId: staff.id,
      action: "PRODUCT_DELETE",
      module: "products",
      description: `${staff.name} deleted product ${product.nameBn}`,
      metadata: { productId: id, slug: product.slug },
    });

    revalidatePath("/admin/products");
    revalidatePath("/admin/inventory");
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "delete-product");
  }
}

/* ───────────────────────────── toggle active flag ────────────────────────── */

export async function toggleProductActive(id: string, isActive: boolean): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে — আবার লগইন করুন।" };
    requirePermission(staff, "products.write");

    await prisma.product.update({ where: { id }, data: { isActive } });

    await logActivity({
      userId: staff.id,
      action: "PRODUCT_STATUS_CHANGE",
      module: "products",
      description: `${staff.name} set product ${id} ${isActive ? "active" : "inactive"}`,
      metadata: { productId: id, isActive },
    });

    revalidatePath("/admin/products");
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "toggle-product");
  }
}

/* ─────────────────────────── products list query ─────────────────────────── */

export interface ProductListRow {
  id: string;
  name: string;
  nameBn: string;
  slug: string;
  type: "SIMPLE" | "VARIABLE";
  imageUrl: string | null;
  categoryName: string;
  categoryNameBn: string | null;
  brandName: string | null;
  minPrice: number;
  maxPrice: number;
  hasDiscount: boolean;
  discountPercent: number;
  stockQty: number;
  lowStockThreshold: number;
  variantCount: number;
  soldCount: number;
  isActive: boolean;
  isFeatured: boolean;
  isBestSeller: boolean;
  createdAt: string;
}

export async function getProductsForManager(params: {
  q?: string;
  categoryId?: string;
  status?: string; // all | active | inactive | low
  page?: number;
}): Promise<MutationResult & { rows?: ProductListRow[]; total?: number; pageCount?: number; canWrite?: boolean }> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    if (!hasPermissionRead(staff)) return { ok: false, error: "এই পেজ দেখার অনুমতি নেই।" };

    const page = Math.max(1, params.page ?? 1);
    const perPage = 15;

    const where: Prisma.ProductWhereInput = {};
    if (params.q) {
      const q = params.q.trim();
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { nameBn: { contains: q } },
        { sku: { contains: q, mode: "insensitive" } },
        { variants: { some: { sku: { contains: q, mode: "insensitive" } } } },
      ];
    }
    if (params.categoryId) where.categoryId = params.categoryId;
    if (params.status === "active") where.isActive = true;
    if (params.status === "inactive") where.isActive = false;

    // Low-stock filter needs the variant threshold comparison, which SQL can't
    // express as a field-vs-field filter here — fetch the full filtered set
    // (bounded) and paginate in JS for that mode; DB pagination otherwise.
    const isLowMode = params.status === "low";
    const take = isLowMode ? 500 : perPage;
    const skip = isLowMode ? undefined : (page - 1) * perPage;

    const [total, products] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        select: {
          id: true,
          name: true,
          nameBn: true,
          slug: true,
          type: true,
          regularPrice: true,
          salePrice: true,
          stockQty: true,
          lowStockThreshold: true,
          soldCount: true,
          isActive: true,
          isFeatured: true,
          isBestSeller: true,
          createdAt: true,
          category: { select: { name: true, nameBn: true } },
          brand: { select: { name: true } },
          images: { where: { isPrimary: true }, select: { url: true }, take: 1 },
          variants: { where: { isActive: true }, select: { regularPrice: true, salePrice: true, stockQty: true } },
        },
      }),
    ]);

    const rows: ProductListRow[] = products.map((p) => {
      if (p.type === "VARIABLE" && p.variants.length > 0) {
        const prices = p.variants.map((v) => v.salePrice ?? v.regularPrice);
        const minPrice = Math.min(...prices);
        const maxPrice = Math.max(...prices);
        const hasDiscount = p.variants.some((v) => v.salePrice !== null && v.salePrice < v.regularPrice);
        const discountPercent = hasDiscount
          ? Math.max(
              ...p.variants.map((v) =>
                v.salePrice && v.salePrice < v.regularPrice
                  ? Math.floor(((v.regularPrice - v.salePrice) / v.regularPrice) * 100)
                  : 0
              )
            )
          : 0;
        return {
          id: p.id,
          name: p.name,
          nameBn: p.nameBn,
          slug: p.slug,
          type: p.type,
          imageUrl: p.images[0]?.url ?? null,
          categoryName: p.category.name,
          categoryNameBn: p.category.nameBn,
          brandName: p.brand?.name ?? null,
          minPrice,
          maxPrice,
          hasDiscount,
          discountPercent,
          stockQty: p.variants.reduce((sum, v) => sum + v.stockQty, 0),
          lowStockThreshold: p.lowStockThreshold,
          variantCount: p.variants.length,
          soldCount: p.soldCount,
          isActive: p.isActive,
          isFeatured: p.isFeatured,
          isBestSeller: p.isBestSeller,
          createdAt: p.createdAt.toISOString(),
        };
      }
      const price = p.salePrice ?? p.regularPrice;
      return {
        id: p.id,
        name: p.name,
        nameBn: p.nameBn,
        slug: p.slug,
        type: p.type,
        imageUrl: p.images[0]?.url ?? null,
        categoryName: p.category.name,
        categoryNameBn: p.category.nameBn,
        brandName: p.brand?.name ?? null,
        minPrice: price,
        maxPrice: price,
        hasDiscount: p.salePrice !== null && p.salePrice < p.regularPrice,
        discountPercent:
          p.salePrice && p.salePrice < p.regularPrice
            ? Math.floor(((p.regularPrice - p.salePrice) / p.regularPrice) * 100)
            : 0,
        stockQty: p.stockQty,
        lowStockThreshold: p.lowStockThreshold,
        variantCount: 0,
        soldCount: p.soldCount,
        isActive: p.isActive,
        isFeatured: p.isFeatured,
        isBestSeller: p.isBestSeller,
        createdAt: p.createdAt.toISOString(),
      };
    });

    const lowFiltered = isLowMode ? rows.filter((r) => r.stockQty <= r.lowStockThreshold) : rows;
    const finalRows = isLowMode
      ? lowFiltered.slice((page - 1) * perPage, page * perPage)
      : lowFiltered;

    return {
      ok: true,
      rows: finalRows,
      total: isLowMode ? lowFiltered.length : total,
      pageCount: Math.max(1, Math.ceil((isLowMode ? lowFiltered.length : total) / perPage)),
      canWrite: hasPermissionWrite(staff),
    };
  } catch (error) {
    return toErrorResult(error, "get-products");
  }
}

function hasPermissionRead(
  staff: NonNullable<Awaited<ReturnType<typeof getStaffSession>>>
): boolean {
  return staff.permissions.some((p) => p.key === "products.read");
}

function hasPermissionWrite(
  staff: NonNullable<Awaited<ReturnType<typeof getStaffSession>>>
): boolean {
  return staff.permissions.some((p) => p.key === "products.write");
}
