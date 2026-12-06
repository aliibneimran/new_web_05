"use server";

import "server-only";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";

import { prisma, isDatabaseConfigured, dbTransaction } from "@/lib/prisma";
import {
  getStaffSession,
  hasPermission,
  requirePermission,
  PermissionDeniedError,
  logActivity,
} from "@/lib/auth/rbac";
import { inventoryAdjustInputSchema, INVENTORY_ADJUST_LABELS } from "@/lib/validations/catalog";

export interface MutationResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  stockAfter?: number;
}

function toErrorResult(error: unknown, context: string): MutationResult {
  if (error instanceof PermissionDeniedError) {
    return { ok: false, error: "এই কাজের অনুমতি আপনার রোলে নেই।" };
  }
  console.error(`[admin/${context}]`, error);
  return { ok: false, error: "সার্ভার সমস্যা হয়েছে — আবার চেষ্টা করুন।" };
}

/* ─────────────────────────── stock adjustment ─────────────────────────── */

type AdjustTxResult =
  | { kind: "ok"; stockAfter: number; delta: number; skuLabel: string }
  | { kind: "blocked"; error: string }
  | { kind: "skipped"; stockAfter: number };

/**
 * Atomic stock adjustment (PURCHASE / DAMAGE / RETURN / ADJUSTMENT):
 *   1. lock the current stock row (variant or simple product)
 *   2. compute the signed delta
 *   3. update stockQty (+ denormalized product rollup)
 *   4. insert InventoryLog audit row — all inside prisma.$transaction
 */
export async function adjustStock(input: unknown): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) {
      return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি — .env.local সেটআপ করুন।" };
    }
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে — আবার লগইন করুন।" };
    requirePermission(staff, "inventory.manage");

    const parsed = inventoryAdjustInputSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".") || "form";
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return { ok: false, error: "ফর্মে কিছু ভুল আছে — চেক করুন।", fieldErrors };
    }
    const data = parsed.data;

    const result = await dbTransaction(async (tx): Promise<AdjustTxResult> => {
      let productId: string;
      let variantId: string | null;
      let currentStock: number;
      let skuLabel: string;

      if (data.variantId) {
        const variant = await tx.productVariant.findUnique({
          where: { id: data.variantId },
          select: { id: true, sku: true, title: true, stockQty: true, productId: true, product: { select: { name: true, nameBn: true } } },
        });
        if (!variant) throw new Error("VARIANT_NOT_FOUND");
        productId = variant.productId;
        variantId = variant.id;
        currentStock = variant.stockQty;
        skuLabel = variant.sku;
      } else if (data.productId) {
        const product = await tx.product.findUnique({
          where: { id: data.productId },
          select: { id: true, sku: true, name: true, nameBn: true, stockQty: true, type: true },
        });
        if (!product) throw new Error("PRODUCT_NOT_FOUND");
        if (product.type !== "SIMPLE") throw new Error("NOT_SIMPLE_PRODUCT");
        productId = product.id;
        variantId = null;
        currentStock = product.stockQty;
        skuLabel = product.sku ?? "—";
      } else {
        throw new Error("NO_TARGET");
      }

      // Compute signed delta
      let delta: number;
      let stockAfter: number;
      if (data.type === "ADJUSTMENT") {
        const absolute = data.absoluteStock ?? 0;
        delta = absolute - currentStock;
        stockAfter = absolute;
        if (delta === 0) {
          return { kind: "skipped" as const, stockAfter: currentStock };
        }
      } else if (data.type === "PURCHASE" || data.type === "RETURN") {
        delta = data.quantity;
        stockAfter = currentStock + delta;
      } else {
        // DAMAGE
        delta = -data.quantity;
        stockAfter = currentStock + delta;
        if (stockAfter < 0) {
          return {
            kind: "blocked" as const,
            error: `বর্তমান স্টক (${currentStock}) এর চেয়ে বেশি ড্যামেজ এন্ট্রি দেওয়া যাবে না।`,
          };
        }
      }

      // 1. Update stock row
      if (variantId) {
        await tx.productVariant.update({ where: { id: variantId }, data: { stockQty: stockAfter } });
      } else {
        await tx.product.update({ where: { id: productId }, data: { stockQty: stockAfter } });
      }

      // 2. Denormalized product rollup — sum of variant stocks for VARIABLE products
      if (variantId) {
        const rollup = await tx.productVariant.aggregate({
          where: { productId },
          _sum: { stockQty: true },
        });
        await tx.product.update({ where: { id: productId }, data: { stockQty: rollup._sum.stockQty ?? 0 } });
      }

      // 3. Audit trail
      await tx.inventoryLog.create({
        data: {
          productId,
          variantId,
          userId: staff.id,
          type: data.type,
          quantity: delta,
          stockAfter,
          referenceType: "MANUAL",
          note: data.note,
        },
      });

      return { kind: "ok" as const, stockAfter, delta, skuLabel };
    });

    if (result.kind === "blocked") {
      return { ok: false, error: result.error };
    }
    if (result.kind === "skipped") {
      return { ok: false, error: "নতুন স্টক বর্তমান স্টকের সমান — কোনো পরিবর্তন হয়নি।" };
    }

    const label = INVENTORY_ADJUST_LABELS[data.type].bn;
    await logActivity({
      userId: staff.id,
      action: "INVENTORY_ADJUST",
      module: "inventory",
      description: `${staff.name} — ${label} ${result.delta > 0 ? "+" : ""}${result.delta} (${result.skuLabel}) → ${result.stockAfter}`,
      metadata: {
        productId: data.productId ?? undefined,
        variantId: data.variantId ?? undefined,
        type: data.type,
        quantity: data.type === "ADJUSTMENT" ? (data.absoluteStock ?? 0) : data.quantity,
        stockAfter: result.stockAfter,
      },
    });

    revalidatePath("/admin/inventory");
    revalidatePath("/admin/products");
    revalidatePath("/admin");
    return { ok: true, stockAfter: result.stockAfter };
  } catch (error) {
    if (error instanceof Error && ["VARIANT_NOT_FOUND", "PRODUCT_NOT_FOUND", "NOT_SIMPLE_PRODUCT", "NO_TARGET"].includes(error.message)) {
      return { ok: false, error: "টার্গেট পণ্য/ভ্যারিয়েন্ট পাওয়া যায়নি বা এই ধরনের পণ্যে সরাসরি স্টক এন্ট্রি দেওয়া যায় না।" };
    }
    return toErrorResult(error, "adjust-stock");
  }
}

/* ────────────────────────── per-row movement log ───────────────────────── */

export interface RowLogEntry {
  id: string;
  type: string;
  quantity: number;
  stockAfter: number;
  note: string | null;
  referenceType: string | null;
  userName: string | null;
  createdAt: string;
}

/** Recent movement entries for a single variant or simple product (history dialog). */
export async function getRowLogs(target: {
  variantId?: string;
  productId?: string;
}): Promise<MutationResult & { logs?: RowLogEntry[] }> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    if (!hasPermission(staff, "inventory.read") && !hasPermission(staff, "inventory.manage")) {
      return { ok: false, error: "এই তথ্য দেখার অনুমতি নেই।" };
    }

    const where: Prisma.InventoryLogWhereInput = {};
    if (target.variantId) where.variantId = target.variantId;
    else if (target.productId) {
      where.productId = target.productId;
      where.variantId = null;
    } else {
      return { ok: false, error: "টার্গেট নির্বাচন করা হয়নি।" };
    }

    const logs = await prisma.inventoryLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 15,
      include: { user: { select: { name: true } } },
    });

    return {
      ok: true,
      logs: logs.map((log) => ({
        id: log.id,
        type: log.type,
        quantity: log.quantity,
        stockAfter: log.stockAfter,
        note: log.note,
        referenceType: log.referenceType,
        userName: log.user?.name ?? null,
        createdAt: log.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    return toErrorResult(error, "get-row-logs");
  }
}
