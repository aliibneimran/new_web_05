"use server";

import "server-only";

import { revalidatePath } from "next/cache";
import { PaymentCode, OrderSource, OrderStatus, PaymentStatus } from "@prisma/client";

import { prisma, isDatabaseConfigured, dbTransaction } from "@/lib/prisma";
import {
  getStaffSession,
  requirePermission,
  PermissionDeniedError,
  logActivity,
} from "@/lib/auth/rbac";
import { generateOrderNumber, generateReferralCode, normalizeBDPhone } from "@/lib/format";
import { settleReferralOnDelivery } from "@/lib/admin/order-engine";
import { posOrderSchema, type PosSubmitResult, type PosCustomerLookupResult } from "@/lib/validations/orders";

/* ───────────────────────── phone lookup (prefill) ───────────────────────── */

export async function posLookupCustomer(rawPhone: string): Promise<PosCustomerLookupResult> {
  try {
    const phone = normalizeBDPhone(rawPhone);
    if (!phone || !isDatabaseConfigured()) return { found: false };

    const staff = await getStaffSession();
    if (!staff) return { found: false };

    const customer = await prisma.customer.findUnique({
      where: { phone },
      select: {
        id: true,
        name: true,
        phone: true,
        address: true,
        zone: true,
        rewardBalance: true,
        referralCode: true,
        tags: true,
        totalOrders: true,
        totalSpent: true,
        isBlocked: true,
      },
    });
    if (!customer) return { found: false };

    return {
      found: true,
      blocked: customer.isBlocked,
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        address: customer.address,
        zone: customer.zone,
        rewardBalance: customer.rewardBalance,
        referralCode: customer.referralCode,
        tags: customer.tags,
        totalOrders: customer.totalOrders,
        totalSpent: customer.totalSpent,
        isBlocked: customer.isBlocked,
      },
    };
  } catch (error) {
    console.error("[admin/pos] lookup failed:", error);
    return { found: false };
  }
}

/* ───────────────────────────── POS submit ───────────────────────────── */

class PosOrderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PosOrderError";
  }
}

function money(n: number): number {
  return Math.round(n);
}

/** Unique referral code with collision-safe retry. */
async function generateUniqueReferralCode(
  name: string,
  phone: string,
  tx: Parameters<Parameters<typeof dbTransaction>[0]>[0]
): Promise<string> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const candidate =
      attempt === 0
        ? generateReferralCode(name, phone)
        : `${generateReferralCode(name, phone).slice(0, 14)}${Math.floor(10 + Math.random() * 90)}`;
    const clash = await tx.customer.findUnique({ where: { referralCode: candidate }, select: { id: true } });
    if (!clash) return candidate;
  }
  return `KHATI-${phone.slice(-6)}${Math.floor(100 + Math.random() * 900)}`;
}

/**
 * POS / manual order entry — ONE atomic transaction:
 *   1. server-side re-pricing of every line (never trusts client prices)
 *   2. customer create/update (referral code auto-generated on first order)
 *   3. coupon / manual discount / reward-balance redemption
 *   4. race-safe stock deduction + InventoryLog
 *   5. Order + OrderItems + OrderStatusHistory
 *   6. walk-in orders fulfil immediately (DELIVERED → referral credit + LTV)
 */
export async function submitPosOrder(input: unknown): Promise<PosSubmitResult> {
  try {
    if (!isDatabaseConfigured()) {
      return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি — .env.local সেটআপ করুন।" };
    }
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে — আবার লগইন করুন।" };
    requirePermission(staff, "pos.access");

    const parsed = posOrderSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "ফর্মের তথ্য সঠিক নয়।" };
    }
    const data = parsed.data;
    const phone = normalizeBDPhone(data.phone)!;

    const result = await dbTransaction(async (tx) => {
      /* 1 ── Re-price items from the database */
      type Line = {
        productId: string;
        variantId: string | null;
        productName: string;
        variantTitle: string | null;
        sku: string | null;
        unitPrice: number;
        costPrice: number | null;
        quantity: number;
        currentStock: number;
      };

      const lines: Line[] = [];
      for (const item of data.items) {
        const product = await tx.product.findUnique({
          where: { id: item.productId },
          select: {
            id: true, name: true, nameBn: true, sku: true, type: true,
            isActive: true, stockQty: true, costPrice: true, regularPrice: true, salePrice: true,
            variants: {
              where: { isActive: true },
              select: {
                id: true, sku: true, title: true, regularPrice: true, salePrice: true,
                costPrice: true, stockQty: true,
              },
            },
          },
        });
        if (!product || !product.isActive) throw new PosOrderError("একটি পণ্য পাওয়া যাচ্ছে না — কার্ট আপডেট করুন।");

        if (product.type === "VARIABLE") {
          const variant = item.variantId ? product.variants.find((v) => v.id === item.variantId) : undefined;
          if (!variant) throw new PosOrderError(`"${product.nameBn}" এর ভ্যারিয়েন্ট নির্বাচন করুন।`);
          if (variant.stockQty < item.quantity) {
            throw new PosOrderError(`"${product.nameBn} — ${variant.title}" স্টকে মাত্র ${variant.stockQty} পিস আছে।`);
          }
          lines.push({
            productId: product.id,
            variantId: variant.id,
            productName: product.nameBn,
            variantTitle: variant.title,
            sku: variant.sku,
            unitPrice: variant.salePrice ?? variant.regularPrice,
            costPrice: variant.costPrice ?? product.costPrice,
            quantity: item.quantity,
            currentStock: variant.stockQty,
          });
        } else {
          if (product.stockQty < item.quantity) {
            throw new PosOrderError(`"${product.nameBn}" স্টকে মাত্র ${product.stockQty} পিস আছে।`);
          }
          lines.push({
            productId: product.id,
            variantId: null,
            productName: product.nameBn,
            variantTitle: null,
            sku: product.sku,
            unitPrice: product.salePrice ?? product.regularPrice,
            costPrice: product.costPrice,
            quantity: item.quantity,
            currentStock: product.stockQty,
          });
        }
      }

      const subtotal = money(lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0));

      /* 2 ── Delivery zone + charge (POS may override for walk-in) */
      const zone = await tx.deliveryZone.findFirst({ where: { id: data.zoneId, isActive: true } });
      if (!zone) throw new PosOrderError("ডেলিভারি এলাকা সঠিক নয়।");
      const deliveryCharge =
        data.deliveryChargeOverride !== null && data.deliveryChargeOverride !== undefined
          ? money(data.deliveryChargeOverride)
          : zone.charge;

      /* 3 ── Coupon OR manual discount (mutually exclusive, coupon wins) */
      let discountAmount = 0;
      let couponId: string | null = null;
      let couponCode: string | null = null;
      if (data.couponCode) {
        const coupon = await tx.coupon.findUnique({ where: { code: data.couponCode } });
        const now = new Date();
        const valid =
          coupon && coupon.isActive &&
          (!coupon.startsAt || coupon.startsAt <= now) &&
          (!coupon.expiresAt || coupon.expiresAt >= now) &&
          (coupon.usageLimit === null || coupon.usedCount < coupon.usageLimit) &&
          subtotal >= coupon.minOrderAmount;
        if (!valid) throw new PosOrderError("কুপন কোডটি প্রযোজ্য নয়।");
        couponId = coupon.id;
        couponCode = coupon.code;
        await tx.coupon.update({ where: { id: coupon.id }, data: { usedCount: { increment: 1 } } });
        if (coupon.discountType === "PERCENTAGE") {
          discountAmount = money(Math.min((subtotal * coupon.value) / 100, coupon.maxDiscountAmount ?? Number.MAX_SAFE_INTEGER));
        } else if (coupon.discountType === "FIXED") {
          discountAmount = coupon.value;
        } else {
          discountAmount = deliveryCharge; // FREE_SHIPPING → waive delivery
        }
      } else if (data.manualDiscount > 0) {
        if (data.manualDiscount > subtotal) {
          throw new PosOrderError("ম্যানুয়াল ডিসকাউন্ট সাবটোটালের চেয়ে বেশি হতে পারে না।");
        }
        discountAmount = money(data.manualDiscount);
      }

      /* 4 ── Customer (create or update · unique referral code on first order) */
      const existingCustomer = await tx.customer.findUnique({
        where: { phone },
        select: { id: true, name: true, address: true, rewardBalance: true, isBlocked: true },
      });
      if (existingCustomer?.isBlocked) {
        throw new PosOrderError("এই গ্রাহক ব্লক করা আছে — CRM এ চেক করুন।");
      }

      let customerId: string;
      let rewardBalance = existingCustomer?.rewardBalance ?? 0;
      if (existingCustomer) {
        customerId = existingCustomer.id;
        await tx.customer.update({
          where: { id: existingCustomer.id },
          data: {
            name: data.customerName,
            ...(data.customerAddress ? { address: data.customerAddress } : {}),
          },
        });
      } else {
        const created = await tx.customer.create({
          data: {
            name: data.customerName,
            phone,
            address: data.customerAddress,
            zone: zone.name,
            referralCode: await generateUniqueReferralCode(data.customerName, phone, tx),
          },
          select: { id: true, rewardBalance: true },
        });
        customerId = created.id;
        rewardBalance = created.rewardBalance;
      }

      /* 5 ── Reward balance redemption (POS supports redeeming existing balance) */
      let rewardDiscount = 0;
      if (data.redeemReward && rewardBalance > 0) {
        const grossBeforeReward = subtotal + deliveryCharge - discountAmount;
        const redeemable = Math.min(rewardBalance, Math.max(0, grossBeforeReward));
        if (redeemable > 0) {
          const updated = await tx.customer.updateMany({
            where: { id: customerId, rewardBalance: { gte: redeemable } },
            data: { rewardBalance: { decrement: redeemable } },
          });
          if (updated.count === 1) rewardDiscount = money(redeemable);
        }
      }

      /* 7 ── Totals */
      const total = Math.max(0, money(subtotal + deliveryCharge - discountAmount - rewardDiscount));

      /* 8 ── Order number */
      const dhakaNow = new Date(Date.now() + 6 * 60 * 60 * 1000);
      const startOfDay = new Date(dhakaNow);
      startOfDay.setUTCHours(0, 0, 0, 0);
      startOfDay.setTime(startOfDay.getTime() - 6 * 60 * 60 * 1000);
      let orderNumber = "";
      for (let attempt = 0; attempt < 6; attempt++) {
        const seq = (await tx.order.count({ where: { createdAt: { gte: startOfDay } } })) + 1 + attempt;
        const candidate = generateOrderNumber(seq, dhakaNow);
        const clash = await tx.order.findUnique({ where: { orderNumber: candidate }, select: { id: true } });
        if (!clash) { orderNumber = candidate; break; }
      }
      if (!orderNumber) orderNumber = `${generateOrderNumber(9999, dhakaNow)}-${Date.now().toString(36).toUpperCase()}`;

      /* 9 ── Fulfilment mode */
      const status: OrderStatus = data.fulfillNow ? "DELIVERED" : "CONFIRMED";
      const paymentStatus: PaymentStatus =
        data.fulfillNow || data.paidAmount >= total
          ? "PAID"
          : data.paidAmount > 0
            ? "ADVANCED"
            : data.paymentCode === "COD"
              ? "PENDING"
              : "ADVANCED";

      /* 10 ── Race-safe stock deduction + InventoryLog */
      for (const line of lines) {
        if (line.variantId) {
          const updated = await tx.productVariant.updateMany({
            where: { id: line.variantId, stockQty: { gte: line.quantity } },
            data: { stockQty: { decrement: line.quantity }, soldCount: { increment: line.quantity } },
          });
          if (updated.count !== 1) {
            throw new PosOrderError(`"${line.productName}" স্টক আপডেট করা যায়নি — রিফ্রেশ করে চেষ্টা করুন।`);
          }
          await tx.inventoryLog.create({
            data: {
              productId: line.productId,
              variantId: line.variantId,
              userId: staff.id,
              type: "SALE",
              quantity: -line.quantity,
              stockAfter: line.currentStock - line.quantity,
              referenceType: "ORDER",
              referenceId: orderNumber,
              note: `${data.source === "POS" ? "পিওএস" : "ম্যানুয়াল"} অর্ডার ${orderNumber}`,
            },
          });
        } else {
          const updated = await tx.product.updateMany({
            where: { id: line.productId, stockQty: { gte: line.quantity } },
            data: { stockQty: { decrement: line.quantity }, soldCount: { increment: line.quantity } },
          });
          if (updated.count !== 1) {
            throw new PosOrderError(`"${line.productName}" স্টক আপডেট করা যায়নি।`);
          }
          await tx.inventoryLog.create({
            data: {
              productId: line.productId,
              userId: staff.id,
              type: "SALE",
              quantity: -line.quantity,
              stockAfter: line.currentStock - line.quantity,
              referenceType: "ORDER",
              referenceId: orderNumber,
              note: `${data.source === "POS" ? "পিওএস" : "ম্যানুয়াল"} অর্ডার ${orderNumber}`,
            },
          });
        }
      }

      /* 11 ── Order + items + history */
      const order = await tx.order.create({
        data: {
          orderNumber,
          customerId,
          customerName: data.customerName,
          customerPhone: phone,
          customerAddress: data.customerAddress || zone.name,
          deliveryZoneId: zone.id,
          deliveryZoneName: zone.name,
          deliveryCharge,
          subtotal,
          discountAmount,
          couponId,
          couponCode,
          referralDiscount: 0,
          rewardDiscount,
          total,
          paidAmount: Math.min(data.paidAmount, total),
          paymentMethodId: (
            await tx.paymentMethod.findUnique({ where: { code: data.paymentCode as PaymentCode }, select: { id: true } })
          )?.id,
          paymentMethodCode: data.paymentCode as PaymentCode,
          paymentStatus,
          paymentTrxId: data.paymentTrxId || null,
          status,
          source: data.source as OrderSource,
          customerNote: data.note || null,
          ...(data.fulfillNow ? { deliveredAt: new Date() } : {}),
          items: {
            create: lines.map((l) => ({
              productId: l.productId,
              variantId: l.variantId,
              productName: l.productName,
              variantTitle: l.variantTitle,
              sku: l.sku,
              unitPrice: l.unitPrice,
              costPrice: l.costPrice,
              quantity: l.quantity,
              subtotal: money(l.unitPrice * l.quantity),
            })),
          },
        },
        select: { id: true, orderNumber: true, total: true },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          previousStatus: null,
          newStatus: status,
          changedByUserId: staff.id,
          note:
            data.source === "POS"
              ? "পিওএস কাউন্টার থেকে গৃহীত"
              : `ম্যানুয়াল অর্ডার এন্ট্রি (${data.source})`,
        },
      });

      /* 12 ── Walk-in completion: aggregates + referral credit */
      if (data.fulfillNow) {
        await tx.customer.update({
          where: { id: customerId },
          data: {
            totalOrders: { increment: 1 },
            successfulOrders: { increment: 1 },
            totalSpent: { increment: order.total },
          },
        });
        await settleReferralOnDelivery(tx, order.id, subtotal);
      } else {
        await tx.customer.update({
          where: { id: customerId },
          data: { totalOrders: { increment: 1 } },
        });
      }

      return { orderId: order.id, orderNumber: order.orderNumber, total: order.total };
    });

    await logActivity({
      userId: staff.id,
      action: "POS_ORDER_CREATE",
      module: "pos",
      description: `${staff.name} created ${data.source} order ${result.orderNumber} (৳${result.total})`,
      metadata: { orderId: result.orderId, source: data.source, total: result.total },
    });

    revalidatePath("/admin/orders");
    revalidatePath("/admin");
    revalidatePath("/admin/inventory");

    return {
      ok: true,
      orderId: result.orderId,
      orderNumber: result.orderNumber,
      total: result.total,
      printUrl: `/admin/orders/${result.orderId}/print?type=thermal`,
    };
  } catch (error) {
    if (error instanceof PosOrderError) return { ok: false, error: error.message };
    if (error instanceof PermissionDeniedError) {
      return { ok: false, error: "এই কাজের অনুমতি আপনার রোলে নেই।" };
    }
    console.error("[admin/pos] submit failed:", error);
    return { ok: false, error: "অর্ডার নেওয়া যায়নি — আবার চেষ্টা করুন।" };
  }
}
