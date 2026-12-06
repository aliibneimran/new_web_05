import "server-only";

/**
 * Admin order queries — filterable list (status tabs, source, date range,
 * search), per-status counters and full order detail hydration.
 * Degrades to empty data when the database is not configured (preview mode).
 */

import type { Prisma, OrderStatus, OrderSource } from "@prisma/client";

import { isDatabaseConfigured, prisma } from "@/lib/prisma";
import { ORDER_STATUSES } from "@/lib/validations/orders";
import type { OrderStatusKey } from "@/lib/validations/orders";

export interface AdminOrderRow {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  deliveryZoneName: string;
  total: number;
  paymentMethodCode: string | null;
  paymentStatus: string;
  status: OrderStatus;
  source: OrderSource;
  itemCount: number;
  createdAt: string;
  hasReferral: boolean;
}

export interface OrdersPageData {
  configured: boolean;
  rows: AdminOrderRow[];
  total: number;
  page: number;
  pageCount: number;
  statusCounts: Record<string, number>;
}

export interface OrdersFilter {
  status?: string; // ALL | OrderStatus
  source?: string; // ALL | OrderSource
  search?: string; // order#/phone/name
  from?: string; // YYYY-MM-DD (Dhaka)
  to?: string;
  page?: number;
}

const PAGE_SIZE = 20;

function parseDateBound(value: string | undefined, endOfDay: boolean): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  // Dhaka wall-clock day → UTC instant (UTC+6)
  const instant = endOfDay ? `${value}T23:59:59+06:00` : `${value}T00:00:00+06:00`;
  const d = new Date(instant);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export function buildOrderWhere(filter: OrdersFilter): Prisma.OrderWhereInput {
  const where: Prisma.OrderWhereInput = {};

  if (filter.status && filter.status !== "ALL" && ORDER_STATUSES.includes(filter.status as OrderStatusKey)) {
    where.status = filter.status as OrderStatus;
  }
  if (filter.source && filter.source !== "ALL") {
    where.source = filter.source as OrderSource;
  }
  const q = filter.search?.trim();
  if (q) {
    where.OR = [
      { orderNumber: { contains: q, mode: "insensitive" } },
      { customerPhone: { contains: q } },
      { customerName: { contains: q, mode: "insensitive" } },
    ];
  }
  const gte = parseDateBound(filter.from, false);
  const lte = parseDateBound(filter.to, true);
  if (gte || lte) {
    where.createdAt = { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) };
  }
  return where;
}

function emptyOrders(): OrdersPageData {
  return { configured: false, rows: [], total: 0, page: 1, pageCount: 1, statusCounts: {} };
}

export async function getOrdersPage(filter: OrdersFilter): Promise<OrdersPageData> {
  if (!isDatabaseConfigured()) return emptyOrders();

  const page = Math.max(1, filter.page ?? 1);
  const where = buildOrderWhere(filter);

  const [rows, total, statusGroups] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        orderNumber: true,
        customerName: true,
        customerPhone: true,
        deliveryZoneName: true,
        total: true,
        paymentMethodCode: true,
        paymentStatus: true,
        status: true,
        source: true,
        referralCodeUsed: true,
        createdAt: true,
        _count: { select: { items: true } },
      },
    }),
    prisma.order.count({ where }),
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  const statusCounts: Record<string, number> = {};
  for (const g of statusGroups) {
    statusCounts[g.status] = g._count._all;
  }

  return {
    configured: true,
    rows: rows.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      customerPhone: o.customerPhone,
      deliveryZoneName: o.deliveryZoneName,
      total: o.total,
      paymentMethodCode: o.paymentMethodCode,
      paymentStatus: o.paymentStatus,
      status: o.status,
      source: o.source,
      itemCount: o._count.items,
      createdAt: o.createdAt.toISOString(),
      hasReferral: Boolean(o.referralCodeUsed),
    })),
    total,
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    statusCounts,
  };
}

/* ────────────────────────────── order detail ────────────────────────────── */

export interface AdminOrderDetail {
  configured: boolean;
  order?: {
    id: string;
    orderNumber: string;
    customerId: string | null;
    customerName: string;
    customerPhone: string;
    customerEmail: string | null;
    customerAddress: string;
    customerNote: string | null;
    internalNote: string | null;
    deliveryZoneId: string | null;
    deliveryZoneName: string;
    deliveryCharge: number;
    subtotal: number;
    discountAmount: number;
    couponCode: string | null;
    referralCodeUsed: string | null;
    referralDiscount: number;
    rewardDiscount: number;
    total: number;
    paidAmount: number;
    paymentMethodCode: string | null;
    paymentStatus: string;
    paymentTrxId: string | null;
    paymentSenderNumber: string | null;
    status: OrderStatus;
    source: OrderSource;
    // courier
    courierConfig: { provider: string; name: string } | null;
    courierTrackingCode: string | null;
    courierConsignmentId: string | null;
    courierStatus: string | null;
    courierSyncedAt: string | null;
    createdAt: string;
    deliveredAt: string | null;
    cancelledAt: string | null;
    items: {
      id: string;
      productName: string;
      variantTitle: string | null;
      sku: string | null;
      unitPrice: number;
      quantity: number;
      subtotal: number;
    }[];
    statusHistory: {
      id: string;
      previousStatus: string | null;
      newStatus: string;
      note: string | null;
      changedByName: string | null;
      createdAt: string;
    }[];
    referralLog: {
      id: string;
      referralCode: string;
      refereePhone: string;
      rewardValue: number;
      rewardAmount: number;
      status: string;
      creditedAt: string | null;
    } | null;
    customer: {
      id: string;
      tags: string[];
      totalOrders: number;
      totalSpent: number;
      cancelledOrders: number;
    } | null;
  };
}

export async function getOrderDetail(orderId: string): Promise<AdminOrderDetail> {
  if (!isDatabaseConfigured()) return { configured: false };

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      items: true,
      statusHistory: {
        orderBy: { createdAt: "desc" },
        include: { changedByUser: { select: { name: true } } },
      },
      referralLog: true,
      courierConfig: { select: { provider: true, name: true } },
      customer: {
        select: {
          id: true,
          tags: true,
          totalOrders: true,
          totalSpent: true,
          cancelledOrders: true,
        },
      },
    },
  });

  if (!order) return { configured: false };

  return {
    configured: true,
    order: {
      id: order.id,
      orderNumber: order.orderNumber,
      customerId: order.customerId,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      customerEmail: order.customerEmail,
      customerAddress: order.customerAddress,
      customerNote: order.customerNote,
      internalNote: order.internalNote,
      deliveryZoneId: order.deliveryZoneId,
      deliveryZoneName: order.deliveryZoneName,
      deliveryCharge: order.deliveryCharge,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      couponCode: order.couponCode,
      referralCodeUsed: order.referralCodeUsed,
      referralDiscount: order.referralDiscount,
      rewardDiscount: order.rewardDiscount,
      total: order.total,
      paidAmount: order.paidAmount,
      paymentMethodCode: order.paymentMethodCode,
      paymentStatus: order.paymentStatus,
      paymentTrxId: order.paymentTrxId,
      paymentSenderNumber: order.paymentSenderNumber,
      status: order.status,
      source: order.source,
      courierConfig: order.courierConfig,
      courierTrackingCode: order.courierTrackingCode,
      courierConsignmentId: order.courierConsignmentId,
      courierStatus: order.courierStatus,
      courierSyncedAt: order.courierSyncedAt?.toISOString() ?? null,
      createdAt: order.createdAt.toISOString(),
      deliveredAt: order.deliveredAt?.toISOString() ?? null,
      cancelledAt: order.cancelledAt?.toISOString() ?? null,
      items: order.items.map((i) => ({
        id: i.id,
        productName: i.productName,
        variantTitle: i.variantTitle,
        sku: i.sku,
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        subtotal: i.subtotal,
      })),
      statusHistory: order.statusHistory.map((h) => ({
        id: h.id,
        previousStatus: h.previousStatus,
        newStatus: h.newStatus,
        note: h.note,
        changedByName: h.changedByUser?.name ?? null,
        createdAt: h.createdAt.toISOString(),
      })),
      referralLog: order.referralLog
        ? {
            id: order.referralLog.id,
            referralCode: order.referralLog.referralCode,
            refereePhone: order.referralLog.refereePhone,
            rewardValue: order.referralLog.rewardValue,
            rewardAmount: order.referralLog.rewardAmount,
            status: order.referralLog.status,
            creditedAt: order.referralLog.creditedAt?.toISOString() ?? null,
          }
        : null,
      customer: order.customer,
    },
  };
}
