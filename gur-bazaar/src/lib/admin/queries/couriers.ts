import "server-only";

import type { CourierProvider } from "@prisma/client";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";

/**
 * /admin/couriers page data — courier cards, delivery zones and the pending
 * consignment queue for bulk courier push.
 */

export interface CourierCard {
  provider: CourierProvider;
  name: string;
  apiUrl: string;
  apiKey: string | null;
  secretKey: string | null;
  extraConfig: Record<string, unknown>;
  isActive: boolean;
  /** which credential fields the adapter needs — drives the dynamic form */
  fields: "steadfast" | "pathao" | "redx";
  consignmentCount: number;
}

export interface CourierPageData {
  configured: boolean;
  couriers: CourierCard[];
  zones: {
    id: string;
    name: string;
    nameBn: string | null;
    charge: number;
    freeDeliveryThreshold: number | null;
    estimatedDays: string | null;
    sortOrder: number;
    isActive: boolean;
    orderCount: number;
  }[];
  webhookUrl: string | null;
  webhookSecretSet: boolean;
}

export async function getCourierPageData(): Promise<CourierPageData> {
  if (!isDatabaseConfigured()) {
    return { configured: false, couriers: [], zones: [], webhookUrl: null, webhookSecretSet: false };
  }

  const [courierRows, zoneRows, settingsRows] = await Promise.all([
    prisma.courierConfig.findMany({ orderBy: { provider: "asc" }, include: { _count: { select: { orders: true } } } }),
    prisma.deliveryZone.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { orders: true } } } }),
    prisma.storeSetting.findMany({ where: { key: { in: ["courier_webhook_secret"] } }, select: { key: true, value: true } }),
  ]);

  const couriers: CourierCard[] = courierRows.map((c) => ({
    provider: c.provider,
    name: c.name,
    apiUrl: c.apiUrl ?? "",
    apiKey: c.apiKey,
    secretKey: c.secretKey,
    extraConfig:
      c.extraConfig && typeof c.extraConfig === "object" && !Array.isArray(c.extraConfig)
        ? (c.extraConfig as Record<string, unknown>)
        : {},
    isActive: c.isActive,
    fields:
      c.provider === "STEADFAST" ? "steadfast" : c.provider === "PATHAO" ? "pathao" : "redx",
    consignmentCount: c._count.orders,
  }));

  return {
    configured: true,
    couriers,
    zones: zoneRows.map((z) => ({
      id: z.id,
      name: z.name,
      nameBn: z.nameBn,
      charge: z.charge,
      freeDeliveryThreshold: z.freeDeliveryThreshold,
      estimatedDays: z.estimatedDays,
      sortOrder: z.sortOrder,
      isActive: z.isActive,
      orderCount: z._count.orders,
    })),
    webhookUrl: "/api/webhooks/courier",
    webhookSecretSet: settingsRows.some((r) => typeof r.value === "string" && (r.value as string).length > 0),
  };
}

export interface PendingConsignmentRow {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  deliveryZoneName: string;
  total: number;
  paidAmount: number;
  status: string;
  source: string;
  createdAt: Date;
}

/** Orders eligible for courier push (PENDING / CONFIRMED / PACKAGING, no tracking code). */
export async function getPendingConsignmentOrders(): Promise<{ configured: boolean; rows: PendingConsignmentRow[] }> {
  if (!isDatabaseConfigured()) return { configured: false, rows: [] };
  const rows = await prisma.order.findMany({
    where: { status: { in: ["PENDING", "CONFIRMED", "PACKAGING"] }, courierTrackingCode: null },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      orderNumber: true,
      customerName: true,
      customerPhone: true,
      deliveryZoneName: true,
      total: true,
      paidAmount: true,
      status: true,
      source: true,
      createdAt: true,
    },
  });
  return { configured: true, rows };
}

/** Orders currently with a courier (for the recent consignments list). */
export async function getRecentConsignments() {
  if (!isDatabaseConfigured()) return { configured: false, rows: [] };
  const rows = await prisma.order.findMany({
    where: { courierTrackingCode: { not: null } },
    orderBy: { courierSyncedAt: "desc" },
    take: 12,
    select: {
      id: true,
      orderNumber: true,
      customerName: true,
      courierTrackingCode: true,
      courierStatus: true,
      courierSyncedAt: true,
      status: true,
      courierConfig: { select: { provider: true, name: true } },
    },
  });
  return { configured: true, rows };
}
