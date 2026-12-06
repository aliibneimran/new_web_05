import "server-only";

/**
 * Admin customer CRM queries — list with fraud-risk ratio, tags, LTV and
 * full 360° detail (orders, referral tree, referral earnings).
 */

import type { OrderStatus } from "@prisma/client";

import { isDatabaseConfigured, prisma } from "@/lib/prisma";

export interface AdminCustomerRow {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  tags: string[];
  isBlocked: boolean;
  totalOrders: number;
  successfulOrders: number;
  cancelledOrders: number;
  totalSpent: number;
  rewardBalance: number;
  referralCode: string | null;
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  successRatio: number; // 0..100
  createdAt: string;
}

export interface CustomersPageData {
  configured: boolean;
  rows: AdminCustomerRow[];
  total: number;
  page: number;
  pageCount: number;
}

export interface CustomersFilter {
  search?: string;
  tag?: string; // ALL | tag
  risk?: string; // ALL | LOW | MEDIUM | HIGH
  page?: number;
}

const PAGE_SIZE = 20;

/** Fraud / risk model: cancelled+returned share of all orders. */
export function computeRisk(totalOrders: number, cancelledOrders: number): {
  riskLevel: "LOW" | "MEDIUM" | "HIGH";
  successRatio: number;
} {
  const failed = cancelledOrders;
  const failRatio = totalOrders >= 1 ? failed / totalOrders : 0;
  const successRatio = totalOrders >= 1 ? Math.round(((totalOrders - failed) / totalOrders) * 100) : 100;

  let riskLevel: "LOW" | "MEDIUM" | "HIGH" = "LOW";
  if (totalOrders >= 2 && (cancelledOrders >= 3 || failRatio >= 0.5)) riskLevel = "HIGH";
  else if (totalOrders >= 1 && (cancelledOrders >= 1 || failRatio >= 0.25)) riskLevel = "MEDIUM";

  return { riskLevel, successRatio };
}

function emptyCustomers(): CustomersPageData {
  return { configured: false, rows: [], total: 0, page: 1, pageCount: 1 };
}

export async function getCustomersPage(filter: CustomersFilter): Promise<CustomersPageData> {
  if (!isDatabaseConfigured()) return emptyCustomers();

  const page = Math.max(1, filter.page ?? 1);
  const where = {
    ...(filter.search?.trim()
      ? {
          OR: [
            { phone: { contains: filter.search.trim() } },
            { name: { contains: filter.search.trim(), mode: "insensitive" as const } },
            { email: { contains: filter.search.trim(), mode: "insensitive" as const } },
          ],
        }
      : {}),
    ...(filter.tag && filter.tag !== "ALL" ? { tags: { has: filter.tag } } : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      orderBy: [{ totalSpent: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.customer.count({ where }),
  ]);

  const mapped: AdminCustomerRow[] = rows.map((c) => {
    const risk = computeRisk(c.totalOrders, c.cancelledOrders);
    return {
      id: c.id,
      name: c.name,
      phone: c.phone,
      email: c.email,
      tags: c.tags,
      isBlocked: c.isBlocked,
      totalOrders: c.totalOrders,
      successfulOrders: c.successfulOrders,
      cancelledOrders: c.cancelledOrders,
      totalSpent: c.totalSpent,
      rewardBalance: c.rewardBalance,
      referralCode: c.referralCode,
      ...risk,
      createdAt: c.createdAt.toISOString(),
    };
  });

  const filtered =
    filter.risk && filter.risk !== "ALL" ? mapped.filter((r) => r.riskLevel === filter.risk) : mapped;

  // Risk filter narrows within the page slice — recompute pagination loosely
  return {
    configured: true,
    rows: filtered,
    total: filter.risk && filter.risk !== "ALL" ? filtered.length : total,
    page,
    pageCount: filter.risk && filter.risk !== "ALL" ? 1 : Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

/* ──────────────────────────── customer detail ──────────────────────────── */

export interface AdminCustomerDetail {
  configured: boolean;
  customer?: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    address: string | null;
    zone: string | null;
    tags: string[];
    notes: string | null;
    isBlocked: boolean;
    totalOrders: number;
    successfulOrders: number;
    cancelledOrders: number;
    totalSpent: number;
    rewardBalance: number;
    referralCode: string | null;
    createdAt: string;
    referredBy: { id: string; name: string; phone: string; referralCode: string | null } | null;
    referredCustomers: { id: string; name: string; phone: string; totalOrders: number; totalSpent: number; createdAt: string }[];
    referralEarnings: {
      id: string;
      orderNumber: string | null;
      refereePhone: string;
      rewardValue: number;
      rewardAmount: number;
      status: string;
      createdAt: string;
      creditedAt: string | null;
    }[];
    orders: {
      id: string;
      orderNumber: string;
      total: number;
      status: OrderStatus;
      source: string;
      paymentMethodCode: string | null;
      paymentStatus: string;
      createdAt: string;
      itemCount: number;
    }[];
    riskLevel: "LOW" | "MEDIUM" | "HIGH";
    successRatio: number;
  };
}

export async function getCustomerDetail(customerId: string): Promise<AdminCustomerDetail> {
  if (!isDatabaseConfigured()) return { configured: false };

  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: {
      referredBy: { select: { id: true, name: true, phone: true, referralCode: true } },
      referredCustomers: {
        select: { id: true, name: true, phone: true, totalOrders: true, totalSpent: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      },
      referralRewards: {
        orderBy: { createdAt: "desc" },
        take: 50,
        include: { order: { select: { orderNumber: true } } },
      },
      orders: {
        orderBy: { createdAt: "desc" },
        take: 50,
        select: {
          id: true,
          orderNumber: true,
          total: true,
          status: true,
          source: true,
          paymentMethodCode: true,
          paymentStatus: true,
          createdAt: true,
          _count: { select: { items: true } },
        },
      },
    },
  });

  if (!customer) return { configured: false };

  const risk = computeRisk(customer.totalOrders, customer.cancelledOrders);

  return {
    configured: true,
    customer: {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      address: customer.address,
      zone: customer.zone,
      tags: customer.tags,
      notes: customer.notes,
      isBlocked: customer.isBlocked,
      totalOrders: customer.totalOrders,
      successfulOrders: customer.successfulOrders,
      cancelledOrders: customer.cancelledOrders,
      totalSpent: customer.totalSpent,
      rewardBalance: customer.rewardBalance,
      referralCode: customer.referralCode,
      createdAt: customer.createdAt.toISOString(),
      referredBy: customer.referredBy,
      referredCustomers: customer.referredCustomers.map((r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone,
        totalOrders: r.totalOrders,
        totalSpent: r.totalSpent,
        createdAt: r.createdAt.toISOString(),
      })),
      referralEarnings: customer.referralRewards.map((r) => ({
        id: r.id,
        orderNumber: r.order?.orderNumber ?? null,
        refereePhone: r.refereePhone,
        rewardValue: r.rewardValue,
        rewardAmount: r.rewardAmount,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
        creditedAt: r.creditedAt?.toISOString() ?? null,
      })),
      orders: customer.orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        total: o.total,
        status: o.status,
        source: o.source,
        paymentMethodCode: o.paymentMethodCode,
        paymentStatus: o.paymentStatus,
        createdAt: o.createdAt.toISOString(),
        itemCount: o._count.items,
      })),
      ...risk,
    },
  };
}
