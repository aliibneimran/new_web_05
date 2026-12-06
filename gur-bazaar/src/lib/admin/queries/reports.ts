import "server-only";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";

/**
 * /admin/reports aggregation engine — date-range driven analytics with CSV
 * export support. Revenue = orders not CANCELLED/RETURNED in range; COGS uses
 * the per-item costPrice snapshot. All queries degrade gracefully when the DB
 * is not configured (preview demo mode).
 */

export interface ReportRange {
  from: Date;
  to: Date;
}

export interface ReportsSummary {
  grossSales: number;
  discounts: number;
  deliveryRevenue: number;
  netRevenue: number;
  cogs: number;
  profit: number;
  orderCount: number;
  deliveredCount: number;
  cancelledCount: number;
  returnedCount: number;
  itemsSold: number;
  avgOrderValue: number;
}

export interface DailyPoint {
  date: string;
  revenue: number;
  cogs: number;
  orders: number;
}

export interface TopProductRow {
  name: string;
  qty: number;
  revenue: number;
  profit: number;
}

export interface InventoryRow {
  productName: string;
  variantTitle: string;
  sku: string;
  stockQty: number;
  costPrice: number;
  retailPrice: number;
  stockValueCost: number;
  stockValueRetail: number;
}

export interface SourceRow {
  source: string;
  count: number;
  revenue: number;
}

export interface CourierRateRow {
  provider: string;
  total: number;
  delivered: number;
  returned: number;
  inTransit: number;
  successRate: number;
  returnRate: number;
}

export interface CouponRow {
  code: string;
  uses: number;
  discountTotal: number;
  revenue: number;
}

export interface ReferralSummary {
  pending: number;
  credited: number;
  cancelled: number;
  totalRewards: number;
  topReferrers: { name: string; phone: string; code: string; creditedCount: number; creditedAmount: number }[];
}

export interface ReportsData {
  configured: boolean;
  range: { from: string; to: string };
  summary: ReportsSummary;
  daily: DailyPoint[];
  topProducts: TopProductRow[];
  inventory: { totalSkus: number; totalUnits: number; stockValueCost: number; stockValueRetail: number; lowStockCount: number; rows: InventoryRow[] };
  sources: SourceRow[];
  couriers: CourierRateRow[];
  coupons: CouponRow[];
  referral: ReferralSummary;
}

const ACTIVE_STATUSES = ["PENDING", "CONFIRMED", "PACKAGING", "SHIPPED", "DELIVERED"] as const;

export function defaultReportRange(): ReportRange {
  const to = new Date();
  const from = new Date(to.getTime() - 29 * 24 * 60 * 60 * 1000);
  from.setHours(0, 0, 0, 0);
  return { from, to };
}

export async function getReportsData(range?: ReportRange): Promise<ReportsData> {
  const r = range ?? defaultReportRange();
  const iso = (d: Date) => d.toISOString().slice(0, 10);

  const empty: ReportsData = {
    configured: false,
    range: { from: iso(r.from), to: iso(r.to) },
    summary: {
      grossSales: 0, discounts: 0, deliveryRevenue: 0, netRevenue: 0, cogs: 0, profit: 0,
      orderCount: 0, deliveredCount: 0, cancelledCount: 0, returnedCount: 0, itemsSold: 0, avgOrderValue: 0,
    },
    daily: [], topProducts: [],
    inventory: { totalSkus: 0, totalUnits: 0, stockValueCost: 0, stockValueRetail: 0, lowStockCount: 0, rows: [] },
    sources: [], couriers: [], coupons: [],
    referral: { pending: 0, credited: 0, cancelled: 0, totalRewards: 0, topReferrers: [] },
  };

  if (!isDatabaseConfigured()) return empty;

  try {
    const inRange = { createdAt: { gte: r.from, lte: r.to } };

    // ── orders + items for revenue/cogs/daily/topProducts ──
    const orders = await prisma.order.findMany({
      where: { ...inRange, status: { in: [...ACTIVE_STATUSES] } },
      select: {
        createdAt: true,
        subtotal: true,
        discountAmount: true,
        deliveryCharge: true,
        total: true,
        items: { select: { costPrice: true, quantity: true, subtotal: true, productName: true, productId: true } },
      },
      take: 2000,
      orderBy: { createdAt: "asc" },
    });

    const summary: ReportsSummary = {
      grossSales: 0, discounts: 0, deliveryRevenue: 0, netRevenue: 0, cogs: 0, profit: 0,
      orderCount: orders.length, deliveredCount: 0, cancelledCount: 0, returnedCount: 0, itemsSold: 0, avgOrderValue: 0,
    };
    const dailyMap = new Map<string, DailyPoint>();
    const productMap = new Map<string, TopProductRow>();

    for (const o of orders) {
      summary.grossSales += o.subtotal;
      summary.discounts += o.discountAmount;
      summary.deliveryRevenue += o.deliveryCharge;
      summary.netRevenue += o.total;

      let orderCogs = 0;
      for (const item of o.items) {
        const cogs = (item.costPrice ?? 0) * item.quantity;
        orderCogs += cogs;
        summary.itemsSold += item.quantity;

        const key = `${item.productId ?? item.productName}`;
        const row = productMap.get(key) ?? { name: item.productName, qty: 0, revenue: 0, profit: 0 };
        row.qty += item.quantity;
        row.revenue += item.subtotal;
        row.profit += item.subtotal - cogs;
        productMap.set(key, row);
      }
      summary.cogs += orderCogs;

      const dayKey = o.createdAt.toISOString().slice(0, 10);
      const day = dailyMap.get(dayKey) ?? { date: dayKey, revenue: 0, cogs: 0, orders: 0 };
      day.revenue += o.total;
      day.cogs += orderCogs;
      day.orders += 1;
      dailyMap.set(dayKey, day);
    }
    summary.profit = summary.netRevenue - summary.cogs;
    summary.avgOrderValue = orders.length > 0 ? summary.netRevenue / orders.length : 0;

    const statusCounts = await prisma.order.groupBy({
      by: ["status"],
      where: inRange,
      _count: { _all: true },
    });
    for (const sc of statusCounts) {
      if (sc.status === "DELIVERED") summary.deliveredCount = sc._count._all;
      if (sc.status === "CANCELLED") summary.cancelledCount = sc._count._all;
      if (sc.status === "RETURNED") summary.returnedCount = sc._count._all;
    }

    // ── inventory valuation (current stock, not range-bound) ──
    const variants = await prisma.productVariant.findMany({
      where: { isActive: true },
      include: { product: { select: { name: true, nameBn: true } } },
      orderBy: [{ product: { name: "asc" } }],
    });
    const inventoryRows: InventoryRow[] = variants.map((v) => {
      const cost = v.costPrice ?? Math.round((v.salePrice ?? v.regularPrice) * 0.7);
      const retail = v.salePrice ?? v.regularPrice;
      return {
        productName: v.product.nameBn,
        variantTitle: v.title,
        sku: v.sku,
        stockQty: v.stockQty,
        costPrice: cost,
        retailPrice: retail,
        stockValueCost: cost * v.stockQty,
        stockValueRetail: retail * v.stockQty,
      };
    });
    const inventory = {
      totalSkus: inventoryRows.length,
      totalUnits: inventoryRows.reduce((s, r) => s + r.stockQty, 0),
      stockValueCost: inventoryRows.reduce((s, r) => s + r.stockValueCost, 0),
      stockValueRetail: inventoryRows.reduce((s, r) => s + r.stockValueRetail, 0),
      lowStockCount: await prisma.productVariant.count({ where: { isActive: true, stockQty: { lte: 5 } } }),
      rows: inventoryRows.sort((a, b) => b.stockValueCost - a.stockValueCost),
    };

    // ── order sources ──
    const sourceGroups = await prisma.order.groupBy({
      by: ["source"],
      where: inRange,
      _count: { _all: true },
      _sum: { total: true },
    });
    const sources: SourceRow[] = sourceGroups
      .map((s) => ({ source: s.source, count: s._count._all, revenue: s._sum.total ?? 0 }))
      .sort((a, b) => b.count - a.count);

    // ── courier performance (orders with a courier in range) ──
    const courierOrders = await prisma.order.findMany({
      where: { ...inRange, courierTrackingCode: { not: null } },
      select: { status: true, courierConfig: { select: { provider: true } } },
    });
    const courierMap = new Map<string, CourierRateRow>();
    for (const o of courierOrders) {
      const provider = o.courierConfig?.provider ?? "—";
      const row = courierMap.get(provider) ?? { provider, total: 0, delivered: 0, returned: 0, inTransit: 0, successRate: 0, returnRate: 0 };
      row.total += 1;
      if (o.status === "DELIVERED") row.delivered += 1;
      if (o.status === "RETURNED") row.returned += 1;
      if (o.status === "SHIPPED") row.inTransit += 1;
      courierMap.set(provider, row);
    }
    const couriers = [...courierMap.values()].map((row) => {
      const resolved = row.delivered + row.returned;
      row.successRate = resolved > 0 ? Math.round((row.delivered / resolved) * 100) : 0;
      row.returnRate = resolved > 0 ? Math.round((row.returned / resolved) * 100) : 0;
      return row;
    });

    // ── coupon performance ──
    const couponGroups = await prisma.order.groupBy({
      by: ["couponCode"],
      where: { ...inRange, couponCode: { not: null } },
      _count: { _all: true },
      _sum: { discountAmount: true, total: true },
    });
    const coupons: CouponRow[] = couponGroups
      .filter((c) => c.couponCode)
      .map((c) => ({
        code: c.couponCode as string,
        uses: c._count._all,
        discountTotal: c._sum.discountAmount ?? 0,
        revenue: c._sum.total ?? 0,
      }))
      .sort((a, b) => b.uses - a.uses);

    // ── referral performance ──
    const referralLogs = await prisma.referralLog.findMany({
      where: { createdAt: { gte: r.from, lte: r.to } },
      include: { referrerCustomer: { select: { name: true, phone: true, referralCode: true } } },
    });
    const referral: ReferralSummary = {
      pending: referralLogs.filter((l) => l.status === "PENDING").length,
      credited: referralLogs.filter((l) => l.status === "CREDITED").length,
      cancelled: referralLogs.filter((l) => l.status === "CANCELLED").length,
      totalRewards: referralLogs.filter((l) => l.status === "CREDITED").reduce((s, l) => s + l.rewardAmount, 0),
      topReferrers: [],
    };
    const referrerMap = new Map<string, { name: string; phone: string; code: string; creditedCount: number; creditedAmount: number }>();
    for (const log of referralLogs) {
      if (log.status !== "CREDITED") continue;
      const key = log.referrerCustomerId;
      const row = referrerMap.get(key) ?? {
        name: log.referrerCustomer.name,
        phone: log.referrerCustomer.phone,
        code: log.referrerCustomer.referralCode ?? "—",
        creditedCount: 0,
        creditedAmount: 0,
      };
      row.creditedCount += 1;
      row.creditedAmount += log.rewardAmount;
      referrerMap.set(key, row);
    }
    referral.topReferrers = [...referrerMap.values()].sort((a, b) => b.creditedAmount - a.creditedAmount).slice(0, 10);

    return {
      configured: true,
      range: { from: iso(r.from), to: iso(r.to) },
      summary,
      daily: [...dailyMap.values()].sort((a, b) => a.date.localeCompare(b.date)),
      topProducts: [...productMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 10),
      inventory,
      sources,
      couriers,
      coupons,
      referral,
    };
  } catch (error) {
    console.error("[reports] aggregation failed:", error);
    return empty;
  }
}
