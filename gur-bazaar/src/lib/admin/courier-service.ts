import "server-only";

/**
 * Courier service — the ONE shared entrypoint for consignment creation,
 * status sync and webhook ingestion. Used by:
 *   • /admin/couriers bulk push panel      (source: "bulk")
 *   • /admin/orders/[id] courier panel     (source: "panel")
 *   • POST /api/admin/orders/[id]/courier  (source: "api")
 *   • POST /api/webhooks/courier           (webhook)
 *
 * Consignment creation is a two-phase write so the network call never runs
 * inside a DB transaction:
 *   1) call the courier API (no transaction)
 *   2) atomic $transaction: order courier fields + status hop to SHIPPED
 *      (with OrderStatusHistory rows) + ActivityLog
 */

import type { CourierProvider, OrderStatus, Prisma } from "@prisma/client";

import { dbTransaction, prisma } from "@/lib/prisma";
import { ORDER_STATUS_LABELS } from "@/lib/constants";
import { logActivity } from "@/lib/auth/rbac";
import { resolveCourier, COURIER_LABELS } from "@/lib/couriers";
import { mapCourierStatusToOrderStatus } from "@/lib/couriers/types";
import { canTransition } from "@/lib/admin/order-engine";

export type CourierPushSource = "panel" | "bulk" | "api" | "webhook";

export interface CourierPushResult {
  ok: boolean;
  error?: string;
  trackingCode?: string;
  consignmentId?: string;
  courierStatus?: string;
  finalOrderStatus?: OrderStatus;
}

/* ─────────────────── status hop PENDING→…→SHIPPED ─────────────────── */

const SHIP_CHAIN: OrderStatus[] = ["PENDING", "CONFIRMED", "PACKAGING", "SHIPPED"];

/**
 * Advance an order to SHIPPED inside an existing transaction, stepping through
 * every intermediate status (PENDING→CONFIRMED→PACKAGING→SHIPPED) with an
 * OrderStatusHistory row per hop. Safe: no engine side-effects exist for the
 * intermediate steps (stock is deducted at creation, referral settles on
 * DELIVERED).
 */
async function advanceToShipped(
  tx: Prisma.TransactionClient,
  order: { id: string; status: OrderStatus },
  note: string
): Promise<{ status: OrderStatus; hops: number }> {
  const startIdx = SHIP_CHAIN.indexOf(order.status);
  if (startIdx === -1 || startIdx === SHIP_CHAIN.length - 1) {
    return { status: order.status, hops: 0 };
  }
  let hops = 0;
  for (let i = startIdx; i < SHIP_CHAIN.length - 1; i++) {
    const from = SHIP_CHAIN[i];
    const to = SHIP_CHAIN[i + 1];
    if (!canTransition(from, to)) return { status: from, hops };
    await tx.order.update({ where: { id: order.id }, data: { status: to } });
    await tx.orderStatusHistory.create({
      data: { orderId: order.id, previousStatus: from, newStatus: to, note },
    });
    hops += 1;
  }
  return { status: "SHIPPED", hops };
}

/* ───────────────────────── consignment creation ───────────────────── */

export async function pushOrderToCourier(input: {
  orderId: string;
  provider: CourierProvider;
  staffUserId: string | null;
  staffName?: string;
  source: CourierPushSource;
}): Promise<CourierPushResult> {
  const order = await prisma.order.findUnique({
    where: { id: input.orderId },
    include: { items: { select: { quantity: true, variantId: true } }, courierConfig: true },
  });
  if (!order) return { ok: false, error: "অর্ডার পাওয়া যায়নি।" };

  if (["CANCELLED", "RETURNED", "DELIVERED"].includes(order.status)) {
    return { ok: false, error: `${ORDER_STATUS_LABELS[order.status].bn} অর্ডার কুরিয়ারে পাঠানো যাবে না।` };
  }
  if (order.courierTrackingCode) {
    return {
      ok: false,
      error: `অর্ডারটি ইতিমধ্যে কুরিয়ারে আছে (${order.courierTrackingCode}) — প্রথমে সিঙ্ক দেখুন।`,
    };
  }

  const resolved = await resolveCourier(input.provider);
  if (!resolved) return { ok: false, error: "অজানা কুরিয়ার প্রোভাইডার।" };
  if (!resolved.isActive) return { ok: false, error: `${COURIER_LABELS[input.provider].bn} কুরিয়ার সক্রিয় নয় — /admin/couriers এ চালু করুন।` };

  const codAmount = Math.max(0, order.total - order.paidAmount);
  const weightGrams = order.items.length * 500; // sensible default; items are jars/pouches

  const result = await resolved.adapter.createConsignment(resolved.credentials, {
    orderNumber: order.orderNumber,
    recipientName: order.customerName,
    recipientPhone: order.customerPhone,
    recipientAddress: order.customerAddress,
    codAmount,
    note: order.customerNote ?? null,
    zoneName: order.deliveryZoneName,
    weightGrams,
    itemCount: order.items.length,
  });

  if (!result.ok || !result.trackingCode) {
    await logActivity({
      userId: input.staffUserId,
      action: "COURIER_PUSH_FAILED",
      module: "couriers",
      description: `${order.orderNumber} → ${COURIER_LABELS[input.provider].en}: ${result.error ?? "unknown"}`,
      metadata: { orderId: order.id, provider: input.provider, source: input.source },
    });
    return { ok: false, error: result.error };
  }

  const courierLabel = COURIER_LABELS[input.provider].bn;
  const historyNote = `কুরিয়ারে প্রদান — ${courierLabel}, ট্র্যাকিং: ${result.trackingCode}`;
  const courierRow = await prisma.courierConfig.findUnique({ where: { provider: input.provider } });

  await dbTransaction(async (tx) => {
    let finalStatus = order.status;
    if (order.status !== "SHIPPED") {
      const hop = await advanceToShipped(tx, { id: order.id, status: order.status }, historyNote);
      finalStatus = hop.status;
    }
    await tx.order.update({
      where: { id: order.id },
      data: {
        courierConfigId: courierRow?.id ?? null,
        courierTrackingCode: result.trackingCode,
        courierConsignmentId: result.consignmentId ?? null,
        courierStatus: result.courierStatus ?? "Pickup Pending",
        courierSyncedAt: new Date(),
        status: finalStatus,
      },
    });
    // When no hop happened (order already SHIPPED) still record the push.
    if (finalStatus === order.status) {
      await tx.orderStatusHistory.create({
        data: { orderId: order.id, previousStatus: order.status, newStatus: order.status, note: historyNote },
      });
    }
  });

  await logActivity({
    userId: input.staffUserId,
    action: "COURIER_CONSIGNMENT_CREATE",
    module: "couriers",
    description: `${order.orderNumber} → ${COURIER_LABELS[input.provider].en}, tracking ${result.trackingCode}`,
    metadata: { orderId: order.id, provider: input.provider, source: input.source, trackingCode: result.trackingCode },
  });

  return {
    ok: true,
    trackingCode: result.trackingCode,
    consignmentId: result.consignmentId,
    courierStatus: result.courierStatus,
    finalOrderStatus: "SHIPPED",
  };
}

/* ───────────────────────────── status sync ────────────────────────── */

export interface CourierSyncResult {
  ok: boolean;
  error?: string;
  courierStatus?: string;
  mappedOrderStatus?: OrderStatus;
}

/** Pull the latest status for one order's consignment from its courier. */
export async function syncOrderCourierStatus(
  orderId: string,
  staffUserId: string | null
): Promise<CourierSyncResult> {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { courierConfig: true } });
  if (!order) return { ok: false, error: "অর্ডার পাওয়া যায়নি।" };
  if (!order.courierConfigId || !order.courierTrackingCode || !order.courierConfig) {
    return { ok: false, error: "এই অর্ডার কোনো কুরিয়ারে পাঠানো হয়নি।" };
  }

  const provider = order.courierConfig.provider;
  const resolved = await resolveCourier(provider);
  if (!resolved) return { ok: false, error: "অজানা কুরিয়ার প্রোভাইডার।" };

  const result = await resolved.adapter.fetchStatus(resolved.credentials, order.courierTrackingCode, order.courierConsignmentId);
  if (!result.ok) return { ok: false, error: result.error ?? "স্ট্যাটাস আনা যায়নি।" };

  const mapped = mapCourierStatusToOrderStatus(result.status);
  await dbTransaction(async (tx) => {
    await tx.order.update({
      where: { id: order.id },
      data: { courierStatus: result.status ?? null, courierSyncedAt: new Date() },
    });
    if (result.status) {
      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          previousStatus: order.status,
          newStatus: order.status,
          note: `কুরিয়ার সিঙ্ক (${COURIER_LABELS[provider].bn}): ${result.status}`,
        },
      });
    }
  });

  await logActivity({
    userId: staffUserId,
    action: "COURIER_STATUS_SYNC",
    module: "couriers",
    description: `${order.orderNumber}: ${COURIER_LABELS[provider].en} status → ${result.status ?? "unknown"}`,
    metadata: { orderId: order.id, provider, courierStatus: result.status },
  });

  return { ok: true, courierStatus: result.status ?? undefined, mappedOrderStatus: mapped ?? undefined };
}

/* ─────────────────────────── webhook ingestion ────────────────────── */

export interface WebhookIngestResult {
  ok: boolean;
  error?: string;
  orderNumber?: string;
  courierStatus?: string;
  orderStatusChanged?: boolean;
}

/**
 * Shared webhook ingestion used by POST /api/webhooks/courier.
 * Locates the order by consignment id or tracking code, stores the reported
 * status and — only for unambiguous DELIVERED / RETURNED reports — advances
 * the order through the validated engine transition.
 */
export async function ingestCourierWebhook(payload: {
  provider: CourierProvider;
  consignmentId?: string | null;
  trackingCode?: string | null;
  status: string;
  secretOk: boolean;
  raw: string;
}): Promise<WebhookIngestResult> {
  if (!payload.secretOk) return { ok: false, error: "Webhook secret invalid" };

  const order = await prisma.order.findFirst({
    where: {
      OR: [
        ...(payload.consignmentId ? [{ courierConsignmentId: payload.consignmentId }] : []),
        ...(payload.trackingCode ? [{ courierTrackingCode: payload.trackingCode }] : []),
      ],
    },
    include: { courierConfig: true },
  });
  if (!order) return { ok: false, error: "Order not found for consignment/tracking id" };
  if (order.courierConfig && order.courierConfig.provider !== payload.provider) {
    return { ok: false, error: "Provider mismatch" };
  }

  await dbTransaction(async (tx) => {
    await tx.order.update({
      where: { id: order.id },
      data: { courierStatus: payload.status, courierSyncedAt: new Date() },
    });
    await tx.orderStatusHistory.create({
      data: {
        orderId: order.id,
        previousStatus: order.status,
        newStatus: order.status,
        note: `কুরিয়ার ওয়েবহুক (${COURIER_LABELS[payload.provider].bn}): ${payload.status}`,
      },
    });
  });

  const mapped = mapCourierStatusToOrderStatus(payload.status);
  if (mapped && mapped !== order.status) {
    const { runOrderStatusTransition } = await import("@/lib/admin/order-engine");
    const transition = await runOrderStatusTransition({
      orderId: order.id,
      to: mapped,
      note: `কুরিয়ার ওয়েবহুক: ${payload.status}`,
      staffUserId: null,
      staffName: "Courier Webhook",
    });
    return {
      ok: true,
      orderNumber: order.orderNumber,
      courierStatus: payload.status,
      orderStatusChanged: transition.ok,
    };
  }

  return { ok: true, orderNumber: order.orderNumber, courierStatus: payload.status, orderStatusChanged: false };
}
