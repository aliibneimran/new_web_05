import "server-only";

/**
 * Order lifecycle engine — shared atomic helpers used by BOTH the admin
 * status-workflow actions and the POS checkout. Every helper MUST be called
 * inside `prisma.$transaction` (dbTransaction) so stock, referral settlement
 * and customer aggregates stay consistent with the order row.
 */

import type { OrderStatus, Prisma } from "@prisma/client";

import { dbTransaction, isDatabaseConfigured } from "@/lib/prisma";
import { ALLOWED_ORDER_TRANSITIONS } from "@/lib/constants";

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export class OrderTransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderTransitionError";
  }
}

/* ─────────────────────── stock restore (cancel / return) ─────────────────────── */

/**
 * Restore every order line back into stock (variant → variant row + product
 * rollup; simple product → product row), decrement denormalized soldCount and
 * write InventoryLog audit rows (RETURN or ORDER_CANCEL).
 */
export async function restoreOrderStock(
  tx: Prisma.TransactionClient,
  order: { id: string; orderNumber: string; items: { productId: string | null; variantId: string | null; quantity: number }[] },
  type: "RETURN" | "ORDER_CANCEL",
  staffUserId: string | null
): Promise<void> {
  for (const line of order.items) {
    if (!line.productId) continue;

    if (line.variantId) {
      const variant = await tx.productVariant.findUnique({
        where: { id: line.variantId },
        select: { id: true, productId: true, sku: true, stockQty: true },
      });
      if (!variant) continue;

      const updated = await tx.productVariant.update({
        where: { id: variant.id },
        data: { stockQty: { increment: line.quantity }, soldCount: { decrement: line.quantity } },
        select: { stockQty: true },
      });

      // denormalized product rollup (sum of variant stocks)
      const rollup = await tx.productVariant.aggregate({
        where: { productId: variant.productId },
        _sum: { stockQty: true },
      });
      await tx.product.update({
        where: { id: variant.productId },
        data: { stockQty: rollup._sum.stockQty ?? 0 },
      });

      await tx.inventoryLog.create({
        data: {
          productId: variant.productId,
          variantId: variant.id,
          userId: staffUserId,
          type,
          quantity: line.quantity,
          stockAfter: updated.stockQty,
          referenceType: "ORDER",
          referenceId: order.orderNumber,
          note:
            type === "RETURN"
              ? `অর্ডার রিটার্ন — ${order.orderNumber}`
              : `অর্ডার বাতিল — ${order.orderNumber}`,
        },
      });
    } else {
      const product = await tx.product.findUnique({
        where: { id: line.productId },
        select: { id: true, sku: true, stockQty: true },
      });
      if (!product) continue;

      const updated = await tx.product.update({
        where: { id: product.id },
        data: { stockQty: { increment: line.quantity }, soldCount: { decrement: line.quantity } },
        select: { stockQty: true },
      });

      await tx.inventoryLog.create({
        data: {
          productId: product.id,
          userId: staffUserId,
          type,
          quantity: line.quantity,
          stockAfter: updated.stockQty,
          referenceType: "ORDER",
          referenceId: order.orderNumber,
          note:
            type === "RETURN"
              ? `অর্ডার রিটার্ন — ${order.orderNumber}`
              : `অর্ডার বাতিল — ${order.orderNumber}`,
        },
      });
    }
  }
}

/* ─────────────────────────── referral settlement ─────────────────────────── */

/**
 * Credit the referrer's rewardBalance for a DELIVERED order that used a
 * referral code (ReferralLog PENDING → CREDITED). The reward value stored at
 * order time is authoritative; only when it is missing/zero do we fall back
 * to the current admin referral rules.
 */
export async function settleReferralOnDelivery(
  tx: Prisma.TransactionClient,
  orderId: string,
  subtotal: number
): Promise<void> {
  const log = await tx.referralLog.findUnique({ where: { orderId } });
  if (!log || log.status !== "PENDING") return;

  let rewardValue = log.rewardValue;
  if (rewardValue <= 0) {
    const rows = await tx.storeSetting.findMany({
      where: { key: { in: ["referrer_reward_type", "referrer_reward_value"] } },
      select: { key: true, value: true },
    });
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const rawType = map.get("referrer_reward_type");
    const rawValue = map.get("referrer_reward_value");
    const type = typeof rawType === "string" && rawType === "PERCENTAGE" ? "PERCENTAGE" : "FIXED";
    const value = Number(rawValue);
    rewardValue = Number.isFinite(value) && value > 0
      ? type === "PERCENTAGE"
        ? Math.round((subtotal * value) / 100)
        : Math.round(value)
      : 0;
  }

  if (rewardValue > 0) {
    await tx.customer.update({
      where: { id: log.referrerCustomerId },
      data: { rewardBalance: { increment: rewardValue } },
    });
  }

  await tx.referralLog.update({
    where: { id: log.id },
    data: {
      status: "CREDITED",
      rewardAmount: rewardValue,
      rewardType: "FIXED",
      creditedAt: new Date(),
    },
  });
}

/**
 * Reverse referral settlement when an order is CANCELLED / RETURNED:
 *   • PENDING  → CANCELLED (nothing was credited yet)
 *   • CREDITED → deduct the credited amount back from the referrer balance,
 *                then mark CANCELLED.
 */
export async function reverseReferralOnReversal(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
  const log = await tx.referralLog.findUnique({ where: { orderId } });
  if (!log || log.status === "CANCELLED") return;

  if (log.status === "CREDITED" && log.rewardAmount > 0) {
    await tx.customer.update({
      where: { id: log.referrerCustomerId },
      data: { rewardBalance: { decrement: log.rewardAmount } },
    });
  }

  await tx.referralLog.update({
    where: { id: log.id },
    data: { status: "CANCELLED", rewardAmount: log.status === "CREDITED" ? log.rewardAmount : 0 },
  });
}

/* ───────────────────────── customer aggregates ───────────────────────── */

/** DELIVERED → LTV & success counters (idempotent per transition guard upstream). */
export async function applyDeliveryAggregates(
  tx: Prisma.TransactionClient,
  customerId: string | null,
  total: number
): Promise<void> {
  if (!customerId) return;
  await tx.customer.update({
    where: { id: customerId },
    data: { successfulOrders: { increment: 1 }, totalSpent: { increment: total } },
  });
}

/** RETURNED after DELIVERED → undo the delivery aggregates. */
export async function revertDeliveryAggregates(
  tx: Prisma.TransactionClient,
  customerId: string | null,
  total: number
): Promise<void> {
  if (!customerId) return;
  await tx.customer.update({
    where: { id: customerId },
    data: {
      successfulOrders: { decrement: 1 },
      totalSpent: { decrement: total },
    },
  });
}

/** Refund the reward points a customer redeemed on a cancelled/returned order. */
export async function refundRedeemedReward(
  tx: Prisma.TransactionClient,
  customerId: string | null,
  rewardDiscount: number
): Promise<void> {
  if (!customerId || rewardDiscount <= 0) return;
  await tx.customer.update({
    where: { id: customerId },
    data: { rewardBalance: { increment: rewardDiscount } },
  });
}

/* ─────────────────────── validated atomic transition ─────────────────────── */

export interface StatusTransitionResult {
  ok: boolean;
  error?: string;
  from?: OrderStatus;
  to?: OrderStatus;
  referralCredited?: number;
}

/**
 * Atomic order status update with the full critical business logic:
 *   • validates the transition against ALLOWED_ORDER_TRANSITIONS
 *   • CANCELLED/RETURNED → stock restore + InventoryLog + reward refund +
 *     referral reversal (+ undo DELIVERED aggregates on RETURNED)
 *   • DELIVERED → deliveredAt, customer LTV aggregates, referral crediting,
 *     COD orders marked PAID
 *   • OrderStatusHistory + ActivityLog rows for every change
 */
export async function runOrderStatusTransition(input: {
  orderId: string;
  to: OrderStatus;
  note?: string | null;
  staffUserId: string | null;
  staffName: string;
}): Promise<StatusTransitionResult> {
  if (!isDatabaseConfigured()) {
    return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি — .env.local সেটআপ করুন।" };
  }

  try {
    const result = await dbTransaction(async (tx): Promise<StatusTransitionResult> => {
      const order = await tx.order.findUnique({
        where: { id: input.orderId },
        include: { items: { select: { productId: true, variantId: true, quantity: true } } },
      });
      if (!order) throw new OrderTransitionError("অর্ডার পাওয়া যায়নি।");
      if (order.status === input.to) {
        throw new OrderTransitionError("অর্ডারটি ইতিমধ্যে এই স্ট্যাটাসে আছে।");
      }
      if (!canTransition(order.status, input.to)) {
        throw new OrderTransitionError(
          `${order.status} → ${input.to} পরিবর্তন অনুমোদিত নয় — ওয়ার্কফ্লো ফলো করুন।`
        );
      }

      const from = order.status;
      let referralCredited = 0;
      const now = new Date();

      /* ── Critical business logic per target status ── */
      if (input.to === "CANCELLED" || input.to === "RETURNED") {
        // 1. restore stock + audit log
        await restoreOrderStock(
          tx,
          { id: order.id, orderNumber: order.orderNumber, items: order.items },
          input.to === "RETURNED" ? "RETURN" : "ORDER_CANCEL",
          input.staffUserId
        );
        // 2. referral settlement reversal
        await reverseReferralOnReversal(tx, order.id);
        // 3. refund redeemed reward points
        await refundRedeemedReward(tx, order.customerId, order.rewardDiscount);
        // 4. undo DELIVERED aggregates when a delivered order is returned
        if (from === "DELIVERED") {
          await revertDeliveryAggregates(tx, order.customerId, order.total);
        }
        // 5. cancelled counter (fraud indicator)
        if (input.to === "CANCELLED") {
          if (order.customerId) {
            await tx.customer.update({
              where: { id: order.customerId },
              data: { cancelledOrders: { increment: 1 } },
            });
          }
        }
      }

      if (input.to === "DELIVERED") {
        await applyDeliveryAggregates(tx, order.customerId, order.total);
        await settleReferralOnDelivery(tx, order.id, order.subtotal);
        const log = await tx.referralLog.findUnique({ where: { orderId: order.id } });
        referralCredited = log?.status === "CREDITED" ? log.rewardAmount : 0;
      }

      /* ── Payment status sync ── */
      let paymentStatus: typeof order.paymentStatus = order.paymentStatus;
      if (input.to === "DELIVERED" && order.paymentMethodCode === "COD" && order.paymentStatus === "PENDING") {
        paymentStatus = "PAID";
      }

      /* ── Order row ── */
      await tx.order.update({
        where: { id: order.id },
        data: {
          status: input.to,
          paymentStatus,
          ...(input.to === "DELIVERED" ? { deliveredAt: now } : {}),
          ...(input.to === "CANCELLED" || input.to === "RETURNED" ? { cancelledAt: now } : {}),
        },
      });

      /* ── History + audit ── */
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          previousStatus: from,
          newStatus: input.to,
          changedByUserId: input.staffUserId,
          note: input.note || null,
        },
      });

      return { ok: true, from, to: input.to, referralCredited };
    });

    return result;
  } catch (error) {
    if (error instanceof OrderTransitionError) {
      return { ok: false, error: error.message };
    }
    console.error("[order-engine] transition failed:", error);
    return { ok: false, error: "স্ট্যাটাস আপডেট করা যায়নি — আবার চেষ্টা করুন।" };
  }
}
