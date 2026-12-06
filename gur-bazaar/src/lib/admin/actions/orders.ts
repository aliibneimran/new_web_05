"use server";

import "server-only";

import { revalidatePath } from "next/cache";

import { isDatabaseConfigured, prisma, dbTransaction } from "@/lib/prisma";
import {
  getStaffSession,
  hasPermission,
  requirePermission,
  PermissionDeniedError,
  logActivity,
} from "@/lib/auth/rbac";
import { runOrderStatusTransition } from "@/lib/admin/order-engine";
import {
  orderStatusUpdateSchema,
  orderNotesSchema,
  orderPaymentSchema,
} from "@/lib/validations/orders";

export interface MutationResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}

function toErrorResult(error: unknown, context: string): MutationResult {
  if (error instanceof PermissionDeniedError) {
    return { ok: false, error: "এই কাজের অনুমতি আপনার রোলে নেই।" };
  }
  console.error(`[admin/${context}]`, error);
  return { ok: false, error: "সার্ভার সমস্যা হয়েছে — আবার চেষ্টা করুন।" };
}

/* ─────────────────────────── status workflow ─────────────────────────── */

export interface StatusUpdateResult extends MutationResult {
  referralCredited?: number;
}

/**
 * Move an order through the status workflow. Critical business logic
 * (stock restore, referral crediting/reversal, reward refunds, customer
 * aggregates) runs atomically inside runOrderStatusTransition.
 */
export async function updateOrderStatus(input: unknown): Promise<StatusUpdateResult> {
  try {
    if (!isDatabaseConfigured()) {
      return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি — .env.local সেটআপ করুন।" };
    }
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে — আবার লগইন করুন।" };
    requirePermission(staff, "orders.manage");

    const parsed = orderStatusUpdateSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "ইনপুট সঠিক নয়।" };
    }
    const data = parsed.data;

    const result = await runOrderStatusTransition({
      orderId: data.orderId,
      to: data.status,
      note: data.note,
      staffUserId: staff.id,
      staffName: staff.name,
    });
    if (!result.ok) return { ok: false, error: result.error ?? "স্ট্যাটাস আপডেট ব্যর্থ।" };

    await logActivity({
      userId: staff.id,
      action: "ORDER_STATUS_UPDATE",
      module: "orders",
      description: `${staff.name}: ${result.from} → ${result.to}${data.note ? ` — ${data.note}` : ""}`,
      metadata: { orderId: data.orderId, from: result.from, to: result.to, note: data.note },
    });

    revalidatePath("/admin/orders");
    revalidatePath(`/admin/orders/${data.orderId}`);
    revalidatePath("/admin");
    return {
      ok: true,
      referralCredited: result.referralCredited,
    };
  } catch (error) {
    return toErrorResult(error, "update-order-status");
  }
}

/* ──────────────────────────── internal notes ──────────────────────────── */

export async function updateOrderNotes(input: unknown): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) {
      return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    }
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    if (!hasPermission(staff, "orders.manage") && !hasPermission(staff, "orders.read")) {
      return { ok: false, error: "এই কাজের অনুমতি নেই।" };
    }

    const parsed = orderNotesSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "নোট সেভ করা যায়নি — ইনপুট সঠিক নয়।" };

    await prisma.order.update({
      where: { id: parsed.data.orderId },
      data: { internalNote: parsed.data.internalNote },
    });

    await logActivity({
      userId: staff.id,
      action: "ORDER_NOTE_UPDATE",
      module: "orders",
      description: `${staff.name} updated internal note`,
      metadata: { orderId: parsed.data.orderId },
    });

    revalidatePath(`/admin/orders/${parsed.data.orderId}`);
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "update-order-notes");
  }
}

/* ──────────────────────────── payment update ──────────────────────────── */

export async function updateOrderPayment(input: unknown): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) {
      return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    }
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    requirePermission(staff, "orders.manage");

    const parsed = orderPaymentSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "পেমেন্ট আপডেট সঠিক নয়।" };
    }
    const data = parsed.data;

    await dbTransaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: data.orderId },
        select: { id: true, total: true, orderNumber: true },
      });
      if (!order) throw new Error("ORDER_NOT_FOUND");

      await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: data.paymentStatus,
          paidAmount: Math.min(data.paidAmount, order.total),
          ...(data.paymentTrxId ? { paymentTrxId: data.paymentTrxId } : {}),
        },
      });
    });

    await logActivity({
      userId: staff.id,
      action: "ORDER_PAYMENT_UPDATE",
      module: "orders",
      description: `${staff.name}: payment ${data.paymentStatus} ৳${data.paidAmount}`,
      metadata: { orderId: data.orderId, paymentStatus: data.paymentStatus, paidAmount: data.paidAmount },
    });

    revalidatePath(`/admin/orders/${data.orderId}`);
    revalidatePath("/admin/orders");
    return { ok: true };
  } catch (error) {
    if (error instanceof Error && error.message === "ORDER_NOT_FOUND") {
      return { ok: false, error: "অর্ডার পাওয়া যায়নি।" };
    }
    return toErrorResult(error, "update-order-payment");
  }
}
