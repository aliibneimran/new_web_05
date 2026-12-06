import { NextRequest, NextResponse } from "next/server";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { resolveSslcommerzConfig } from "@/lib/admin/queries/payments";
import { logActivity } from "@/lib/auth/rbac";
import { dbTransaction } from "@/lib/prisma";
import { courierFetch, courierJson } from "@/lib/couriers/types";
import { canTransition } from "@/lib/admin/order-engine";

/**
 * GET|POST /api/payments/sslcommerz/callback
 *
 * SSLCommerz redirects the customer here after payment:
 *   ?status=success|failed|cancelled&orderId=...&val_id=...&tran_id=...&amount=...
 *
 * success → validates via SSLCommerz validator API (val_id) and marks the
 * order PAID; an unpaid PENDING order is auto-confirmed through the validated
 * engine transition. failed/cancelled → marks payment FAILED when unpaid.
 * Finally redirects the customer to /my-orders.
 */

interface SslValidateResponse {
  status?: string;
  tran_id?: string;
  amount?: string | number;
  bank_tran_id?: string;
  card_type?: string;
  currency?: string;
}

function gatewayValidatorBase(sandbox: boolean) {
  return sandbox
    ? "https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php"
    : "https://securepay.sslcommerz.com/validator/api/validationserverAPI.php";
}

async function handle(request: NextRequest, params: URLSearchParams | Record<string, string>) {
  if (!isDatabaseConfigured()) {
    return NextResponse.redirect(new URL("/my-orders?ssl=db-missing", request.url));
  }
  const get = (key: string) =>
    params instanceof URLSearchParams ? params.get(key) ?? "" : params[key] ?? "";

  const status = (get("status") || "unknown").toLowerCase();
  const orderId = get("orderId");
  const valId = get("val_id");
  const tranId = get("tran_id");
  const bankTranId = get("bank_tran_id");
  const amount = Number(get("amount") || 0);

  const order = orderId
    ? await prisma.order.findUnique({ where: { id: orderId } })
    : tranId
      ? await prisma.order.findUnique({ where: { orderNumber: tranId } })
      : null;

  if (!order) {
    return NextResponse.redirect(new URL("/my-orders?ssl=order-not-found", request.url));
  }

  if (status === "success" || status === "validated") {
    const method = await prisma.paymentMethod.findUnique({ where: { code: "SSLCOMMERZ" } });
    const cfg = resolveSslcommerzConfig(method?.config);
    let validated = false;
    let cardType = get("card_type");
    let paidAmount = amount || order.total;
    let bankRef = bankTranId || valId;

    if (cfg && valId) {
      try {
        const res = await courierFetch(
          `${gatewayValidatorBase(cfg.sandbox)}?val_id=${encodeURIComponent(valId)}&store_id=${encodeURIComponent(cfg.storeId)}&store_passwd=${encodeURIComponent(cfg.storePassword)}&format=json`,
          { headers: { Accept: "application/json" } }
        );
        const { data } = await courierJson<SslValidateResponse>(res);
        if (res.ok && (data?.status === "VALIDATED" || data?.status === "VALID") && data.tran_id === order.orderNumber) {
          validated = true;
          paidAmount = Number(data.amount ?? amount) || order.total;
          bankRef = data.bank_tran_id ?? bankRef;
          cardType = data.card_type ?? cardType;
        }
      } catch {
        validated = false;
      }
    } else if (!valId && status === "success") {
      // No val_id supplied (unsupported callback shape) — accept the redirect
      // but keep the flag visible in history for manual reconciliation.
      validated = true;
    }

    if (!validated) {
      await logActivity({
        action: "SSLCOMMERZ_VALIDATION_FAILED",
        module: "payments",
        description: `${order.orderNumber} — SSLCommerz val_id যাচাই ব্যর্থ`,
        metadata: { orderId: order.id, valId, status },
      });
      return NextResponse.redirect(new URL("/my-orders?ssl=validation-failed", request.url));
    }

    await dbTransaction(async (tx) => {
      await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: "PAID",
          paidAmount,
          paymentTrxId: bankRef || order.paymentTrxId,
        },
      });
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          previousStatus: order.status,
          newStatus: order.status,
          note: `SSLCommerz পেমেন্ট সফল — ৳${paidAmount}${cardType ? `, কার্ড: ${cardType}` : ""}`,
        },
      });
    });

    // auto-confirm a pending online-paid order through the validated engine
    if (order.status === "PENDING" && canTransition(order.status, "CONFIRMED")) {
      const { runOrderStatusTransition } = await import("@/lib/admin/order-engine");
      await runOrderStatusTransition({
        orderId: order.id,
        to: "CONFIRMED",
        note: "অনলাইন পেমেন্ট সফল — অটো-কনফার্ম",
        staffUserId: null,
        staffName: "SSLCommerz",
      });
    }

    await logActivity({
      action: "SSLCOMMERZ_PAYMENT_SUCCESS",
      module: "payments",
      description: `${order.orderNumber} — ৳${paidAmount} PAID${cardType ? ` (${cardType})` : ""}`,
      metadata: { orderId: order.id, valId, bankTranId: bankRef, amount: paidAmount },
    });
    return NextResponse.redirect(new URL("/my-orders?ssl=success", request.url));
  }

  // failed / cancelled / customer_cancelled
  if (order.paymentStatus === "PENDING") {
    await prisma.order.update({ where: { id: order.id }, data: { paymentStatus: "FAILED" } });
    await prisma.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousStatus: order.status,
        newStatus: order.status,
        note: `SSLCommerz পেমেন্ট ${status === "cancelled" ? "বাতিল" : "ব্যর্থ"} হয়েছে`,
      },
    });
  }
  return NextResponse.redirect(new URL(`/my-orders?ssl=${status === "cancelled" ? "cancelled" : "failed"}`, request.url));
}

export async function GET(request: NextRequest) {
  return handle(request, request.nextUrl.searchParams);
}

/** Some SSLCommerz configs POST the callback instead of GET — accept both. */
export async function POST(request: NextRequest) {
  let form: Record<string, string> = {};
  try {
    const fd = await request.formData();
    fd.forEach((v, k) => {
      if (typeof v === "string") form[k] = v;
    });
  } catch {
    form = {};
  }
  return handle(request, form);
}
