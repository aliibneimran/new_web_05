"use server";

import "server-only";

import { randomUUID } from "node:crypto";

/**
 * Storefront order actions — phone-first checkout engine.
 *
 * placeOrder() runs a SINGLE atomic Prisma transaction that:
 *   1. re-fetches & re-validates every product/variant (never trusts client prices)
 *   2. creates/updates the Customer (auto-generates a unique referralCode on first order)
 *   3. deducts variant/product stock with a conditional atomic UPDATE (race-safe)
 *      and writes InventoryLog rows
 *   4. validates + applies coupon / referral discount / reward-balance redemption
 *   5. creates Order + OrderItems + OrderStatusHistory with a unique order number
 *
 * All monetary figures are re-derived server-side from DB prices.
 */

import { Prisma, PaymentCode, OrderSource } from "@prisma/client";
import { z } from "zod";

import { dbTransaction, isDatabaseConfigured, prisma } from "@/lib/prisma";
import { generateOrderNumber, generateReferralCode, normalizeBDPhone } from "@/lib/format";
import { STORE_SETTING_KEYS } from "@/lib/constants";
import { dispatchPurchaseEvent } from "@/lib/tracking/server";
import type { AppliedCoupon, CheckoutItem, ReferralProfile, StoreOrder } from "@/lib/storefront/types";

/* ───────────────────────────── Validation ───────────────────────────── */

const checkoutItemSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1).nullable(),
  quantity: z.number().int().min(1).max(99),
  // display price sent by the client — used ONLY for the no-database preview
  // estimate; real orders always re-price from the database inside the transaction
  unitPrice: z.number().min(0).optional(),
});

/**
 * Validation schema — internal (non-async exports are not allowed in
 * "use server" files; client components receive PlaceOrderInput type only).
 */
const placeOrderSchema = z.object({
  items: z.array(checkoutItemSchema).min(1, "কার্ট খালি — অন্তত একটি পণ্য নিন।").max(30),
  customerName: z.string().trim().min(3, "সম্পূর্ণ নাম লিখুন (কমপক্ষে ৩ অক্ষর)।").max(120),
  phone: z
    .string()
    .trim()
    .refine((v) => normalizeBDPhone(v) !== null, "সঠিক মোবাইল নম্বর দিন (যেমন: 01712345678)।"),
  address: z.string().trim().min(10, "সম্পূর্ণ ঠিকানা লিখুন (কমপক্ষে ১০ অক্ষর)।").max(500),
  zoneId: z.string().min(1, "ডেলিভারি এলাকা নির্বাচন করুন।"),
  paymentCode: z.enum(["COD", "BKASH", "NAGAD", "SSLCOMMERZ"]),
  paymentTrxId: z.string().trim().max(60).optional().nullable(),
  paymentSenderNumber: z.string().trim().max(20).optional().nullable(),
  couponCode: z.string().trim().max(40).optional().nullable(),
  referralCode: z.string().trim().max(40).optional().nullable(),
  redeemReward: z.boolean().default(false),
  customerNote: z.string().trim().max(500).optional().nullable(),
  /** UUID the browser pixel used for Purchase — forwarded to Meta CAPI for dedup */
  trackingEventId: z.string().trim().max(80).optional().nullable(),
});

export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;

export interface PlaceOrderResult {
  ok: boolean;
  error?: string;
  orderNumber?: string;
  total?: number;
  /** true when the database is not configured — preview returns a simulated order */
  demo?: boolean;
  /** payment instructions to show on the thank-you screen (manual bKash/Nagad) */
  paymentInstructions?: string | null;
}

export interface CouponCheckResult {
  ok: boolean;
  error?: string;
  coupon?: AppliedCoupon;
}

export interface PhoneLookupResult {
  found: boolean;
  name?: string;
  address?: string;
  zoneName?: string;
  rewardBalance?: number;
  hasRewardBalance?: boolean;
  blocked?: boolean;
}

/* ─────────────────────────── Helpers ─────────────────────────────── */

function money(n: number): number {
  return Math.round(n);
}

/** Unique referral code with collision-safe retry (appends phone digits). */
async function generateUniqueReferralCode(name: string, phone: string, tx: Prisma.TransactionClient): Promise<string> {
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

class OrderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderError";
  }
}

/* ────────────────── Phone lookup (prefill + reward balance) ────────────────── */

export async function lookupCustomerByPhone(rawPhone: string): Promise<PhoneLookupResult> {
  const phone = normalizeBDPhone(rawPhone);
  if (!phone || !isDatabaseConfigured()) return { found: false };

  try {
    const customer = await prisma.customer.findUnique({
      where: { phone },
      select: { name: true, address: true, zone: true, rewardBalance: true, isBlocked: true },
    });
    if (!customer) return { found: false };
    if (customer.isBlocked) return { found: true, blocked: true };
    return {
      found: true,
      name: customer.name,
      address: customer.address ?? undefined,
      zoneName: customer.zone ?? undefined,
      rewardBalance: customer.rewardBalance,
      hasRewardBalance: customer.rewardBalance >= 50,
    };
  } catch (error) {
    console.error("[storefront] lookupCustomerByPhone:", error);
    return { found: false };
  }
}

/* ────────────────────────── Coupon validation ─────────────────────────── */

export async function validateCoupon(rawCode: string, subtotal: number): Promise<CouponCheckResult> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { ok: false, error: "কুপন কোড লিখুন।" };
  if (!isDatabaseConfigured()) {
    // Demo coupons mirror the seed
    if (code === "FIRST10" && subtotal >= 500) {
      return { ok: true, coupon: { code, description: "প্রথম অর্ডারে ১০% ছাড় (সর্বোচ্চ ১০০৳)", discountType: "PERCENTAGE", value: 10, discountAmount: Math.min(subtotal * 0.1, 100) } };
    }
    if (code === "GUR50" && subtotal >= 1000) {
      return { ok: true, coupon: { code, description: "১,০০০৳+ অর্ডারে ৫০৳ ফ্ল্যাট ছাড়", discountType: "FIXED", value: 50, discountAmount: 50 } };
    }
    return { ok: false, error: "ডেমো কুপন: FIRST10 (৫০০৳+) বা GUR50 (১,০০০৳+) ব্যবহার করুন।" };
  }

  try {
    const coupon = await prisma.coupon.findUnique({ where: { code } });
    if (!coupon || !coupon.isActive) return { ok: false, error: "কুপন কোডটি সঠিক নয় বা নিষ্ক্রিয়।" };
    const now = new Date();
    if (coupon.startsAt && coupon.startsAt > now) return { ok: false, error: "কুপনটি এখনো চালু হয়নি।" };
    if (coupon.expiresAt && coupon.expiresAt < now) return { ok: false, error: "কুপনটির মেয়াদ শেষ হয়ে গেছে।" };
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) return { ok: false, error: "কুপনটির ব্যবহার সীমা শেষ।" };
    if (subtotal < coupon.minOrderAmount) {
      return { ok: false, error: `এই কুপনের জন্য ন্যূনতম ৳${coupon.minOrderAmount} মূল্যের অর্ডার দরকার।` };
    }
    let discountAmount = 0;
    if (coupon.discountType === "PERCENTAGE") {
      discountAmount = Math.min((subtotal * coupon.value) / 100, coupon.maxDiscountAmount ?? Number.MAX_SAFE_INTEGER);
    } else if (coupon.discountType === "FIXED") {
      discountAmount = coupon.value;
    } else {
      // FREE_SHIPPING → handled at order level; preview shows the intent
      return { ok: true, coupon: { code: coupon.code, description: coupon.description, discountType: coupon.discountType, value: coupon.value, discountAmount: 0 } };
    }
    return {
      ok: true,
      coupon: {
        code: coupon.code,
        description: coupon.description,
        discountType: coupon.discountType,
        value: coupon.value,
        discountAmount: money(discountAmount),
      },
    };
  } catch (error) {
    console.error("[storefront] validateCoupon:", error);
    return { ok: false, error: "কুপন যাচাই করা যাচ্ছে না — একটু পরে চেষ্টা করুন।" };
  }
}

/* ──────────────────────────── Place order ─────────────────────────────── */

export async function placeOrder(rawInput: PlaceOrderInput): Promise<PlaceOrderResult> {
  const parsed = placeOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, error: first?.message ?? "ফর্মের তথ্য সঠিক নয়।" };
  }
  const input = parsed.data;
  const phone = normalizeBDPhone(input.phone)!;

  // Preview mode without a database → simulate a successful order so the
  // full flow stays testable. Production (DATABASE_URL set) always hits the
  // atomic transaction below.
  if (!isDatabaseConfigured()) {
    const demoTotal =
      input.items.reduce((sum, i) => sum + (i.unitPrice ?? 500) * i.quantity, 0) + 60;
    return {
      ok: true,
      demo: true,
      orderNumber: generateOrderNumber(Math.floor(1 + Math.random() * 40)),
      total: money(demoTotal),
      paymentInstructions:
        input.paymentCode === "BKASH"
          ? "বিকাশ সেন্ড মানি: 01712-345678"
          : input.paymentCode === "NAGAD"
            ? "নগদ সেন্ড মানি: 01812-345678"
            : null,
    };
  }

  try {
    const result = await dbTransaction(async (tx) => {
      /* 1 ── Re-fetch & validate items (authoritative pricing + stock) */
      const productIds = input.items.map((i) => i.productId);
      const products = await tx.product.findMany({
        where: { id: { in: productIds }, isActive: true },
        select: {
          id: true, name: true, nameBn: true, slug: true, sku: true, type: true,
          unit: true, stockQty: true, costPrice: true, regularPrice: true, salePrice: true,
          variants: {
            where: { isActive: true },
            select: {
              id: true, sku: true, title: true, regularPrice: true, salePrice: true,
              costPrice: true, stockQty: true, imageUrl: true,
            },
          },
        },
      });
      const productMap = new Map(products.map((p) => [p.id, p]));

      type ResolvedLine = {
        productId: string; variantId: string | null; productName: string; variantTitle: string | null;
        sku: string | null; imageUrl: string | null; unitPrice: number; regularPrice: number;
        costPrice: number | null; quantity: number; currentStock: number;
      };
      const lines: ResolvedLine[] = input.items.map((item) => {
        const product = productMap.get(item.productId);
        if (!product) throw new OrderError("একটি পণ্য আর পাওয়া যাচ্ছে না — কার্ট আপডেট করুন।");

        if (product.type === "VARIABLE") {
          const variant = item.variantId ? product.variants.find((v) => v.id === item.variantId) : undefined;
          if (!variant) throw new OrderError(`"${product.nameBn}" এর ভ্যারিয়েন্ট নির্বাচন করুন।`);
          if (variant.stockQty < item.quantity) {
            throw new OrderError(`"${product.nameBn} — ${variant.title}" স্টকে মাত্র ${variant.stockQty} পিস আছে।`);
          }
          return {
            productId: product.id, variantId: variant.id, productName: product.nameBn,
            variantTitle: variant.title, sku: variant.sku, imageUrl: variant.imageUrl,
            unitPrice: variant.salePrice ?? variant.regularPrice, regularPrice: variant.regularPrice,
            costPrice: variant.costPrice ?? product.costPrice, quantity: item.quantity, currentStock: variant.stockQty,
          };
        }
        if (product.stockQty < item.quantity) {
          throw new OrderError(`"${product.nameBn}" স্টকে মাত্র ${product.stockQty} পিস আছে।`);
        }
        return {
          productId: product.id, variantId: null, productName: product.nameBn, variantTitle: null,
          sku: product.sku, imageUrl: null, unitPrice: product.salePrice ?? product.regularPrice,
          regularPrice: product.regularPrice, costPrice: product.costPrice, quantity: item.quantity,
          currentStock: product.stockQty,
        };
      });

      const subtotal = money(lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0));

      /* 2 ── Delivery zone */
      const zone = await tx.deliveryZone.findFirst({ where: { id: input.zoneId, isActive: true } });
      if (!zone) throw new OrderError("ডেলিভারি এলাকা সঠিক নয় — আবার নির্বাচন করুন।");

      /* 3 ── Coupon (validate + consume usage) */
      let couponDiscount = 0;
      let couponId: string | null = null;
      let couponCode: string | null = null;
      if (input.couponCode) {
        const coupon = await tx.coupon.findUnique({ where: { code: input.couponCode.trim().toUpperCase() } });
        const now = new Date();
        const valid =
          coupon && coupon.isActive &&
          (!coupon.startsAt || coupon.startsAt <= now) &&
          (!coupon.expiresAt || coupon.expiresAt >= now) &&
          (coupon.usageLimit === null || coupon.usedCount < coupon.usageLimit) &&
          subtotal >= coupon.minOrderAmount;
        if (!valid) throw new OrderError("কুপন কোডটি প্রযোজ্য নয়।");
        couponDiscount =
          coupon.discountType === "PERCENTAGE"
            ? money(Math.min((subtotal * coupon.value) / 100, coupon.maxDiscountAmount ?? Number.MAX_SAFE_INTEGER))
            : coupon.discountType === "FIXED"
              ? coupon.value
              : 0; // FREE_SHIPPING
        couponId = coupon.id;
        couponCode = coupon.code;
        await tx.coupon.update({ where: { id: coupon.id }, data: { usedCount: { increment: 1 } } });
      }

      /* 4 ── Referral (referee discount now · referrer reward credited on DELIVERED) */
      let referralDiscount = 0;
      let referralCodeUsed: string | null = null;
      let referrerCustomer: { id: string } | null = null;
      let referrerRewardAmount = 0;
      if (input.referralCode) {
        const rules = await loadReferralRulesTx(tx);
        const code = input.referralCode.trim().toUpperCase();
        if (rules.enabled) {
          const referrer = await tx.customer.findUnique({
            where: { referralCode: code },
            select: { id: true, phone: true, isBlocked: true },
          });
          if (!referrer || referrer.isBlocked) throw new OrderError("রেফারেল কোডটি সঠিক নয়।");
          if (referrer.phone === phone) throw new OrderError("নিজের রেফারেল কোড ব্যবহার করা যাবে না।");
          if (subtotal < rules.minOrder) {
            throw new OrderError(`রেফারেল ছাড়ের জন্য ন্যূনতম ৳${rules.minOrder} অর্ডার দরকার।`);
          }
          referralCodeUsed = code;
          referrerCustomer = { id: referrer.id };
          referralDiscount =
            rules.refereeDiscountType === "PERCENTAGE"
              ? money((subtotal * rules.refereeDiscountValue) / 100)
              : money(rules.refereeDiscountValue);
          referrerRewardAmount =
            rules.referrerRewardType === "PERCENTAGE"
              ? money((subtotal * rules.referrerRewardValue) / 100)
              : money(rules.referrerRewardValue);
        }
      }

      /* 5 ── Customer (create or update · unique referral code on first order) */
      const existingCustomer = await tx.customer.findUnique({
        where: { phone },
        select: { id: true, name: true, address: true, rewardBalance: true, isBlocked: true, referralCode: true },
      });
      if (existingCustomer?.isBlocked) throw new OrderError("এই নম্বরে অর্ডার গ্রহণ বর্তমানে বন্ধ আছে — সহায়তার জন্য কল করুন।");

      let customer: { id: string; rewardBalance: number };
      if (existingCustomer) {
        customer = { id: existingCustomer.id, rewardBalance: existingCustomer.rewardBalance };
        await tx.customer.update({
          where: { id: existingCustomer.id },
          data: { name: input.customerName, address: input.address },
        });
      } else {
        const newReferralCode = await generateUniqueReferralCode(input.customerName, phone, tx);
        const created = await tx.customer.create({
          data: {
            name: input.customerName,
            phone,
            address: input.address,
            zone: zone.name,
            referralCode: newReferralCode,
          },
          select: { id: true, rewardBalance: true },
        });
        customer = created;
      }

      /* 6 ── Reward balance redemption (atomic decrement, capped by balance) */
      let rewardDiscount = 0;
      if (input.redeemReward && customer.rewardBalance > 0) {
        const grossBeforeReward = subtotal + zone.charge - couponDiscount - referralDiscount;
        const redeemable = Math.min(customer.rewardBalance, Math.max(0, grossBeforeReward));
        if (redeemable > 0) {
          const updated = await tx.customer.updateMany({
            where: { id: customer.id, rewardBalance: { gte: redeemable } },
            data: { rewardBalance: { decrement: redeemable } },
          });
          if (updated.count === 1) rewardDiscount = money(redeemable);
        }
      }

      /* 7 ── Order number (unique, retry on collision) */
      const dhakaToday = new Date(Date.now() + 6 * 60 * 60 * 1000); // UTC+6 wall clock
      const startOfDay = new Date(dhakaToday);
      startOfDay.setUTCHours(0, 0, 0, 0);
      startOfDay.setTime(startOfDay.getTime() - 6 * 60 * 60 * 1000);
      let orderNumber = "";
      for (let attempt = 0; attempt < 6; attempt++) {
        const seq = (await tx.order.count({ where: { createdAt: { gte: startOfDay } } })) + 1 + attempt;
        const candidate = generateOrderNumber(seq, dhakaToday);
        const clash = await tx.order.findUnique({ where: { orderNumber: candidate }, select: { id: true } });
        if (!clash) { orderNumber = candidate; break; }
      }
      if (!orderNumber) orderNumber = `${generateOrderNumber(9999, dhakaToday)}-${Date.now().toString(36).toUpperCase()}`;

      /* 8 ── Payment method row */
      const paymentMethod = await tx.paymentMethod.findUnique({ where: { code: input.paymentCode as PaymentCode } });

      /* 9 ── Totals */
      const total = Math.max(
        0,
        money(subtotal + zone.charge - couponDiscount - referralDiscount - rewardDiscount)
      );

      /* 10 ── Race-safe stock deduction + InventoryLog rows */
      for (const line of lines) {
        if (line.variantId) {
          const updated = await tx.productVariant.updateMany({
            where: { id: line.variantId, stockQty: { gte: line.quantity } },
            data: { stockQty: { decrement: line.quantity }, soldCount: { increment: line.quantity } },
          });
          if (updated.count !== 1) {
            throw new OrderError(`"${line.productName}" স্টক আপডেট করা যায়নি — স্টক শেষ হয়ে যেতে পারে। পরিমাণ কমিয়ে চেষ্টা করুন।`);
          }
          await tx.inventoryLog.create({
            data: {
              productId: line.productId,
              variantId: line.variantId,
              type: "SALE",
              quantity: -line.quantity,
              stockAfter: line.currentStock - line.quantity,
              referenceType: "ORDER",
              referenceId: orderNumber,
              note: `অনলাইন অর্ডার ${orderNumber}`,
            },
          });
        } else {
          const updated = await tx.product.updateMany({
            where: { id: line.productId, stockQty: { gte: line.quantity } },
            data: { stockQty: { decrement: line.quantity }, soldCount: { increment: line.quantity } },
          });
          if (updated.count !== 1) {
            throw new OrderError(`"${line.productName}" স্টক আপডেট করা যায়নি। পরিমাণ কমিয়ে চেষ্টা করুন।`);
          }
          await tx.inventoryLog.create({
            data: {
              productId: line.productId,
              type: "SALE",
              quantity: -line.quantity,
              stockAfter: line.currentStock - line.quantity,
              referenceType: "ORDER",
              referenceId: orderNumber,
              note: `অনলাইন অর্ডার ${orderNumber}`,
            },
          });
        }
      }

      /* 11 ── Order + items + history */
      const order = await tx.order.create({
        data: {
          orderNumber,
          customerId: customer.id,
          customerName: input.customerName,
          customerPhone: phone,
          customerAddress: input.address,
          deliveryZoneId: zone.id,
          deliveryZoneName: zone.name,
          deliveryCharge: zone.charge,
          subtotal,
          discountAmount: couponDiscount,
          couponId,
          couponCode,
          referralCodeUsed,
          referralDiscount,
          rewardDiscount,
          total,
          paymentMethodId: paymentMethod?.id,
          paymentMethodCode: input.paymentCode as PaymentCode,
          paymentStatus: input.paymentCode === "COD" ? "PENDING" : "ADVANCED",
          paymentTrxId: input.paymentTrxId || null,
          paymentSenderNumber: input.paymentSenderNumber || null,
          status: "PENDING",
          source: OrderSource.WEBSITE,
          customerNote: input.customerNote || null,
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
        select: { id: true },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          previousStatus: null,
          newStatus: "PENDING",
          note: "ওয়েবসাইট থেকে অর্ডার গৃহীত",
        },
      });

      /* 12 ── Referral log (reward credited automatically on DELIVERED) */
      if (referrerCustomer && referralCodeUsed) {
        await tx.referralLog.create({
          data: {
            orderId: order.id,
            referrerCustomerId: referrerCustomer.id,
            refereeCustomerId: customer.id,
            refereePhone: phone,
            referralCode: referralCodeUsed,
            rewardType: referrerRewardAmount > 0 ? "FIXED" : "FIXED",
            rewardValue: referrerRewardAmount,
            rewardAmount: 0, // credited to referrer.rewardBalance when order hits DELIVERED
            status: "PENDING",
          },
        });
      }

      /* 13 ── Customer aggregates */
      await tx.customer.update({
        where: { id: customer.id },
        data: { totalOrders: { increment: 1 } },
      });

      return {
        orderNumber,
        total,
        purchaseCtx: {
          zoneName: zone.name,
          city: input.address.split(",").slice(-1)[0]?.trim() || zone.name,
          lines: lines.map((l) => ({
            productId: l.productId,
            variantId: l.variantId,
            productName: l.productName,
            sku: l.sku,
            unitPrice: l.unitPrice,
            quantity: l.quantity,
          })),
        },
      };
    });

    /* 14 ── Guaranteed server-side Purchase (Meta CAPI + GA4 MP).
       Fire-and-forget: tracking problems must never fail an order. The
       eventId is the SAME UUID the browser pixel used (checkout payload)
       so Meta deduplicates browser vs server events. */
    const purchaseEventId = input.trackingEventId || randomUUID();
    void dispatchPurchaseEvent({
      eventId: purchaseEventId,
      orderNumber: result.orderNumber,
      total: result.total,
      lines: result.purchaseCtx.lines,
      customerName: input.customerName,
      customerPhone: phone,
      city: result.purchaseCtx.city,
      eventSourceUrl: `/product/checkout?order=${result.orderNumber}`,
    }).catch((error) => console.error("[tracking] server Purchase dispatch failed:", error));

    const instructions =
      input.paymentCode === "BKASH" || input.paymentCode === "NAGAD"
        ? (await prisma.paymentMethod.findUnique({ where: { code: input.paymentCode as PaymentCode }, select: { instructions: true } }))?.instructions ?? null
        : null;

    return { ok: true, orderNumber: result.orderNumber, total: result.total, paymentInstructions: instructions };
  } catch (error) {
    if (error instanceof OrderError) return { ok: false, error: error.message };
    console.error("[storefront] placeOrder failed:", error);
    return { ok: false, error: "অর্ডার নেওয়া যায়নি — অনুগ্রহ করে আবার চেষ্টা করুন বা কল করুন।" };
  }
}

/** Referral rules loader usable inside a transaction. */
async function loadReferralRulesTx(tx: Prisma.TransactionClient) {
  const rows = await tx.storeSetting.findMany({
    where: {
      key: {
        in: [
          STORE_SETTING_KEYS.REFERRAL_ENABLED,
          STORE_SETTING_KEYS.REFEREE_DISCOUNT_TYPE,
          STORE_SETTING_KEYS.REFEREE_DISCOUNT_VALUE,
          STORE_SETTING_KEYS.REFERRER_REWARD_TYPE,
          STORE_SETTING_KEYS.REFERRER_REWARD_VALUE,
          STORE_SETTING_KEYS.REFERRAL_MIN_ORDER,
        ],
      },
    },
    select: { key: true, value: true },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const num = (k: string, fb: number) => {
    const v = map.get(k);
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) && n >= 0 ? n : fb;
  };
  const str = (k: string, fb: string) => {
    const v = map.get(k);
    return typeof v === "string" && v ? v : fb;
  };
  const enabledRaw = map.get(STORE_SETTING_KEYS.REFERRAL_ENABLED);
  const enabled = enabledRaw === undefined ? true : typeof enabledRaw === "boolean" ? enabledRaw : String(enabledRaw) !== "false";
  return {
    enabled,
    refereeDiscountType: str(STORE_SETTING_KEYS.REFEREE_DISCOUNT_TYPE, "PERCENTAGE") === "FIXED" ? "FIXED" : "PERCENTAGE",
    refereeDiscountValue: num(STORE_SETTING_KEYS.REFEREE_DISCOUNT_VALUE, 5),
    referrerRewardType: str(STORE_SETTING_KEYS.REFERRER_REWARD_TYPE, "FIXED") === "PERCENTAGE" ? "PERCENTAGE" : "FIXED",
    referrerRewardValue: num(STORE_SETTING_KEYS.REFERRER_REWARD_VALUE, 50),
    minOrder: num(STORE_SETTING_KEYS.REFERRAL_MIN_ORDER, 500),
  };
}

/* ─────────────────────────── Order tracking ───────────────────────────── */

function mapOrder(order: Prisma.OrderGetPayload<{ include: { items: true } }>, estimatedNote?: string | null): StoreOrder {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerAddress: order.customerAddress,
    deliveryZoneName: order.deliveryZoneName,
    deliveryCharge: order.deliveryCharge,
    subtotal: order.subtotal,
    discountAmount: order.discountAmount,
    couponCode: order.couponCode,
    referralDiscount: order.referralDiscount,
    rewardDiscount: order.rewardDiscount,
    total: order.total,
    paymentMethodCode: order.paymentMethodCode,
    paymentStatus: order.paymentStatus,
    paymentTrxId: order.paymentTrxId,
    status: order.status,
    source: order.source,
    customerNote: order.customerNote,
    createdAt: order.createdAt.toISOString(),
    estimatedDeliveryNote: estimatedNote ?? null,
    items: order.items.map((i) => ({
      productName: i.productName,
      variantTitle: i.variantTitle,
      sku: i.sku,
      imageUrl: i.imageUrl,
      unitPrice: i.unitPrice,
      quantity: i.quantity,
      subtotal: i.subtotal,
    })),
  };
}

export interface TrackOrderResult {
  ok: boolean;
  error?: string;
  order?: StoreOrder;
  demo?: boolean;
}

export async function trackOrder(rawOrderNumber: string): Promise<TrackOrderResult> {
  const orderNumber = rawOrderNumber.trim().toUpperCase();
  if (!orderNumber) return { ok: false, error: "অর্ডার নম্বর লিখুন (যেমন: KB-260101-0001)।" };

  if (!isDatabaseConfigured()) {
    // Demo: render a realistic shipped order so the timeline is testable
    return {
      ok: true,
      demo: true,
      order: {
        id: "demo-track",
        orderNumber: orderNumber,
        customerName: "রহিম উদ্দিন",
        customerPhone: "01812345678",
        customerAddress: "বাড়ি ২৪, লেন ৩, মিরপুর ডিওএইচএস, ঢাকা-১২১৬",
        deliveryZoneName: "Inside Dhaka",
        deliveryCharge: 60,
        subtotal: 1030,
        discountAmount: 100,
        couponCode: "FIRST10",
        referralDiscount: 0,
        rewardDiscount: 0,
        total: 990,
        paymentMethodCode: "COD",
        paymentStatus: "PENDING",
        paymentTrxId: null,
        status: "SHIPPED",
        source: "WEBSITE",
        customerNote: null,
        createdAt: new Date(Date.now() - 36 * 60 * 60 * 1000).toISOString(),
        estimatedDeliveryNote: "আজকের মধ্যে ডেলিভারি হওয়ার সম্ভাবনা",
        items: [
          { productName: "খেজুরের পাটালি গুড়", variantTitle: "৫০০ গ্রাম", sku: "KB-GUR-PAT-500GM", imageUrl: null, unitPrice: 480, quantity: 1, subtotal: 480 },
          { productName: "সুন্দরবনের খাঁটি মধু", variantTitle: "২৫০ গ্রাম", sku: "KB-MDH-SUN-250GM", imageUrl: null, unitPrice: 550, quantity: 1, subtotal: 550 },
        ],
      },
    };
  }

  try {
    const order = await prisma.order.findUnique({
      where: { orderNumber },
      include: { items: true },
    });
    if (!order) return { ok: false, error: "এই নম্বরে কোনো অর্ডার পাওয়া যায়নি — নম্বরটি যাচাই করুন।" };
    const note =
      order.status === "SHIPPED" ? "কুরিয়ারে হস্তান্তরিত — শীঘ্রই ডেলিভারি হবে"
      : order.status === "DELIVERED" ? "ডেলিভারি সম্পন্ন — খাঁটি বাজারের সাথে থাকার জন্য ধন্যবাদ"
      : order.status === "PENDING" ? "অর্ডার গৃহীত — শীঘ্রই কল কনফার্মেশন পাবেন"
      : null;
    return { ok: true, order: mapOrder(order, note) };
  } catch (error) {
    console.error("[storefront] trackOrder:", error);
    return { ok: false, error: "অর্ডার খুঁজে দেখা যাচ্ছে না — একটু পরে চেষ্টা করুন।" };
  }
}

/* ────────────────────────── My orders (by phone) ───────────────────────── */

export interface MyOrdersResult {
  ok: boolean;
  error?: string;
  demo?: boolean;
  orders?: StoreOrder[];
  referral?: ReferralProfile;
}

export async function getMyOrders(rawPhone: string): Promise<MyOrdersResult> {
  const phone = normalizeBDPhone(rawPhone);
  if (!phone) return { ok: false, error: "সঠিক মোবাইল নম্বর দিন (যেমন: 01712345678)।" };

  if (!isDatabaseConfigured()) {
    return {
      ok: true,
      demo: true,
      orders: [
        {
          id: "demo-myorder-1",
          orderNumber: "KB-260101-0001",
          customerName: "রহিম উদ্দিন",
          customerPhone: phone,
          customerAddress: "বাড়ি ২৪, লেন ৩, মিরপুর ডিওএইচএস, ঢাকা-১২১৬",
          deliveryZoneName: "Inside Dhaka",
          deliveryCharge: 60,
          subtotal: 1030,
          discountAmount: 100,
          couponCode: "FIRST10",
          referralDiscount: 0,
          rewardDiscount: 0,
          total: 990,
          paymentMethodCode: "COD",
          paymentStatus: "PAID",
          paymentTrxId: null,
          status: "DELIVERED",
          source: "WEBSITE",
          customerNote: null,
          createdAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString(),
          items: [
            { productName: "খেজুরের পাটালি গুড়", variantTitle: "৫০০ গ্রাম", sku: "KB-GUR-PAT-500GM", imageUrl: null, unitPrice: 480, quantity: 1, subtotal: 480 },
            { productName: "সুন্দরবনের খাঁটি মধু", variantTitle: "২৫০ গ্রাম", sku: "KB-MDH-SUN-250GM", imageUrl: null, unitPrice: 550, quantity: 1, subtotal: 550 },
          ],
        },
        {
          id: "demo-myorder-2",
          orderNumber: "KB-260205-0007",
          customerName: "রহিম উদ্দিন",
          customerPhone: phone,
          customerAddress: "বাড়ি ২৪, লেন ৩, মিরপুর ডিওএইচএস, ঢাকা-১২১৬",
          deliveryZoneName: "Inside Dhaka",
          deliveryCharge: 60,
          subtotal: 499,
          discountAmount: 0,
          couponCode: null,
          referralDiscount: 0,
          rewardDiscount: 0,
          total: 559,
          paymentMethodCode: "BKASH",
          paymentStatus: "PAID",
          paymentTrxId: "8N7HK2M1",
          status: "SHIPPED",
          source: "WEBSITE",
          customerNote: null,
          createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
          items: [
            { productName: "খাঁটি গরুর ঘি (ঘানি পদ্ধতি)", variantTitle: "২৫০ গ্রাম", sku: "KB-GHI-COW-250GM", imageUrl: null, unitPrice: 499, quantity: 1, subtotal: 499 },
          ],
        },
      ],
      referral: {
        name: "রহিম উদ্দিন",
        phone,
        referralCode: "KHATI-RU5678",
        rewardBalance: 150,
        totalOrders: 12,
      },
    };
  }

  try {
    const [orders, customer] = await Promise.all([
      prisma.order.findMany({
        where: { customerPhone: phone },
        orderBy: { createdAt: "desc" },
        take: 30,
        include: { items: true },
      }),
      prisma.customer.findUnique({
        where: { phone },
        select: { name: true, referralCode: true, rewardBalance: true, totalOrders: true },
      }),
    ]);
    return {
      ok: true,
      orders: orders.map((o) => mapOrder(o)),
      referral: customer
        ? {
            name: customer.name,
            phone,
            referralCode: customer.referralCode,
            rewardBalance: customer.rewardBalance,
            totalOrders: customer.totalOrders,
          }
        : undefined,
    };
  } catch (error) {
    console.error("[storefront] getMyOrders:", error);
    return { ok: false, error: "অর্ডার হিস্ট্রি লোড করা যাচ্ছে না — একটু পরে চেষ্টা করুন।" };
  }
}
