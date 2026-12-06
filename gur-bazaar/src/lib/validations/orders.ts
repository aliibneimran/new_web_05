/**
 * Zod validation schemas for admin order management & POS checkout.
 */

import { z } from "zod";

import { normalizeBDPhone } from "@/lib/format";

/* ──────────────────────── status workflow update ──────────────────────── */

export const ORDER_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "PACKAGING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "RETURNED",
] as const;

export type OrderStatusKey = (typeof ORDER_STATUSES)[number];

export const orderStatusUpdateSchema = z.object({
  orderId: z.string().trim().min(1, "অর্ডার আইডি আবশ্যক।"),
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(400).optional().nullable().transform((v) => v || null),
});

export type OrderStatusUpdateInput = z.infer<typeof orderStatusUpdateSchema>;

/* ────────────────────────── internal notes ────────────────────────── */

export const orderNotesSchema = z.object({
  orderId: z.string().trim().min(1),
  internalNote: z.string().trim().max(2000).optional().nullable().transform((v) => v || null),
});

export type OrderNotesInput = z.infer<typeof orderNotesSchema>;

/* ────────────────────────── payment update ────────────────────────── */

export const orderPaymentSchema = z.object({
  orderId: z.string().trim().min(1),
  paymentStatus: z.enum(["PENDING", "ADVANCED", "PAID", "PARTIAL_REFUND", "REFUNDED", "FAILED"]),
  paidAmount: z.coerce.number().min(0).max(1_000_000).default(0),
  paymentTrxId: z.string().trim().max(60).optional().nullable().transform((v) => v || null),
});

export type OrderPaymentInput = z.infer<typeof orderPaymentSchema>;

/* ───────────────────────────── POS order ───────────────────────────── */

export const POS_SOURCES = ["POS", "CALL", "MESSENGER", "WHATSAPP"] as const;

const posItemSchema = z.object({
  productId: z.string().trim().min(1),
  variantId: z.string().trim().min(1).nullable(),
  quantity: z.coerce.number().int().min(1).max(999),
});

export const posOrderSchema = z.object({
  items: z.array(posItemSchema).min(1, "কার্টে অন্তত একটি পণ্য যোগ করুন।").max(60),
  customerName: z.string().trim().min(2, "গ্রাহকের নাম লিখুন।").max(120),
  phone: z
    .string()
    .trim()
    .refine((v) => normalizeBDPhone(v) !== null, "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।"),
  customerAddress: z.string().trim().max(500).optional().nullable().transform((v) => v || null),
  zoneId: z.string().trim().min(1, "ডেলিভারি এলাকা নির্বাচন করুন।"),
  source: z.enum(POS_SOURCES),
  // discounts
  couponCode: z.string().trim().max(40).optional().nullable().transform((v) => (v ? v.toUpperCase() : null)),
  manualDiscount: z.coerce.number().min(0).max(1_000_000).default(0),
  redeemReward: z.boolean().default(false),
  // payment
  paymentCode: z.enum(["COD", "BKASH", "NAGAD"]),
  paidAmount: z.coerce.number().min(0).max(1_000_000).default(0),
  paymentTrxId: z.string().trim().max(60).optional().nullable().transform((v) => v || null),
  // walk-in fulfilment (shop counter sale completed immediately)
  fulfillNow: z.boolean().default(false),
  // POS may override delivery charge (0 for walk-in pickup)
  deliveryChargeOverride: z.coerce.number().min(0).max(10_000).optional().nullable(),
  note: z.string().trim().max(500).optional().nullable().transform((v) => v || null),
});

export type PosOrderInput = z.infer<typeof posOrderSchema>;

export interface PosSubmitResult {
  ok: boolean;
  error?: string;
  orderId?: string;
  orderNumber?: string;
  total?: number;
  /** walkthrough dialog payload */
  printUrl?: string;
}

/* ─────────────────────── POS customer lookup ─────────────────────── */

export interface PosCustomerLookupResult {
  found: boolean;
  blocked?: boolean;
  customer?: {
    id: string;
    name: string;
    phone: string;
    address: string | null;
    zone: string | null;
    rewardBalance: number;
    referralCode: string | null;
    tags: string[];
    totalOrders: number;
    totalSpent: number;
    isBlocked: boolean;
  };
}
