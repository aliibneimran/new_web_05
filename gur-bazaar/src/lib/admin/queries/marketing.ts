import "server-only";

/**
 * Marketing engine queries — campaigns (flash sales), coupons, referral
 * program settings + ReferralLog table.
 */

import { isDatabaseConfigured, prisma } from "@/lib/prisma";

/* ─────────────────────────────── campaigns ─────────────────────────────── */

export interface AdminCampaignRow {
  id: string;
  name: string;
  nameBn: string | null;
  slug: string;
  type: string;
  discountType: string;
  discountValue: number;
  bannerImageUrl: string | null;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  productCount: number;
  productIds: string[];
  phase: "ACTIVE" | "SCHEDULED" | "ENDED";
}

export async function getCampaigns(): Promise<{ configured: boolean; campaigns: AdminCampaignRow[] }> {
  if (!isDatabaseConfigured()) return { configured: false, campaigns: [] };

  const now = new Date();
  const rows = await prisma.campaign.findMany({
    orderBy: { startsAt: "desc" },
    include: { campaignProducts: { select: { productId: true } } },
  });

  return {
    configured: true,
    campaigns: rows.map((c) => ({
      id: c.id,
      name: c.name,
      nameBn: c.nameBn,
      slug: c.slug,
      type: c.type,
      discountType: c.discountType,
      discountValue: c.discountValue,
      bannerImageUrl: c.bannerImageUrl,
      startsAt: c.startsAt.toISOString(),
      endsAt: c.endsAt.toISOString(),
      isActive: c.isActive,
      productCount: c.campaignProducts.length,
      productIds: c.campaignProducts.map((cp) => cp.productId),
      phase: c.endsAt < now ? "ENDED" : c.startsAt > now ? "SCHEDULED" : "ACTIVE",
    })),
  };
}

/** Product options for the campaign product picker. */
export async function getMarketingProductOptions(): Promise<{ id: string; nameBn: string; name: string }[]> {
  if (!isDatabaseConfigured()) return [];
  const rows = await prisma.product.findMany({
    where: { isActive: true },
    orderBy: { nameBn: "asc" },
    select: { id: true, name: true, nameBn: true },
    take: 300,
  });
  return rows;
}

/* ──────────────────────────────── coupons ──────────────────────────────── */

export interface AdminCouponRow {
  id: string;
  code: string;
  description: string | null;
  discountType: string;
  value: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  usageLimit: number | null;
  usedCount: number;
  perUserLimit: number | null;
  startsAt: string | null;
  expiresAt: string | null;
  isActive: boolean;
  phase: "ACTIVE" | "SCHEDULED" | "EXPIRED" | "EXHAUSTED";
}

export async function getCoupons(): Promise<{ configured: boolean; coupons: AdminCouponRow[] }> {
  if (!isDatabaseConfigured()) return { configured: false, coupons: [] };

  const now = new Date();
  const rows = await prisma.coupon.findMany({ orderBy: { createdAt: "desc" } });

  return {
    configured: true,
    coupons: rows.map((c) => {
      const exhausted = c.usageLimit !== null && c.usedCount >= c.usageLimit;
      const phase: AdminCouponRow["phase"] = exhausted
        ? "EXHAUSTED"
        : c.expiresAt && c.expiresAt < now
          ? "EXPIRED"
          : c.startsAt && c.startsAt > now
            ? "SCHEDULED"
            : "ACTIVE";
      return {
        id: c.id,
        code: c.code,
        description: c.description,
        discountType: c.discountType,
        value: c.value,
        minOrderAmount: c.minOrderAmount,
        maxDiscountAmount: c.maxDiscountAmount,
        usageLimit: c.usageLimit,
        usedCount: c.usedCount,
        perUserLimit: c.perUserLimit,
        startsAt: c.startsAt?.toISOString() ?? null,
        expiresAt: c.expiresAt?.toISOString() ?? null,
        isActive: c.isActive,
        phase,
      };
    }),
  };
}

/* ──────────────────────── referral settings & log ──────────────────────── */

export interface ReferralSettingsData {
  enabled: boolean;
  referrerRewardType: "PERCENTAGE" | "FIXED";
  referrerRewardValue: number;
  refereeDiscountType: "PERCENTAGE" | "FIXED";
  refereeDiscountValue: number;
  minOrder: number;
}

export async function getReferralSettings(): Promise<ReferralSettingsData> {
  const fallback: ReferralSettingsData = {
    enabled: true,
    referrerRewardType: "FIXED",
    referrerRewardValue: 50,
    refereeDiscountType: "PERCENTAGE",
    refereeDiscountValue: 5,
    minOrder: 500,
  };
  if (!isDatabaseConfigured()) return fallback;

  const rows = await prisma.storeSetting.findMany({
    where: {
      key: {
        in: [
          "referral_enabled",
          "referrer_reward_type",
          "referrer_reward_value",
          "referee_discount_type",
          "referee_discount_value",
          "referral_min_order",
        ],
      },
    },
    select: { key: true, value: true },
  });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const str = (k: string, fb: string) => {
    const v = map.get(k);
    return typeof v === "string" && v ? v : fb;
  };
  const num = (k: string, fb: number) => {
    const v = map.get(k);
    const n = typeof v === "number" ? v : Number(v);
    return Number.isFinite(n) && n >= 0 ? n : fb;
  };

  return {
    enabled: str("referral_enabled", "true") !== "false",
    referrerRewardType: str("referrer_reward_type", "FIXED") === "PERCENTAGE" ? "PERCENTAGE" : "FIXED",
    referrerRewardValue: num("referrer_reward_value", 50),
    refereeDiscountType: str("referee_discount_type", "PERCENTAGE") === "FIXED" ? "FIXED" : "PERCENTAGE",
    refereeDiscountValue: num("referee_discount_value", 5),
    minOrder: num("referral_min_order", 500),
  };
}

export interface ReferralLogRow {
  id: string;
  orderNumber: string | null;
  orderId: string | null;
  referrerName: string;
  referrerPhone: string;
  refereePhone: string;
  referralCode: string;
  rewardValue: number;
  rewardAmount: number;
  status: string;
  createdAt: string;
  creditedAt: string | null;
}

export async function getReferralLogs(): Promise<{ configured: boolean; rows: ReferralLogRow[] }> {
  if (!isDatabaseConfigured()) return { configured: false, rows: [] };

  const rows = await prisma.referralLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      referrerCustomer: { select: { name: true, phone: true } },
      order: { select: { orderNumber: true } },
    },
  });

  return {
    configured: true,
    rows: rows.map((r) => ({
      id: r.id,
      orderNumber: r.order?.orderNumber ?? null,
      orderId: r.orderId,
      referrerName: r.referrerCustomer.name,
      referrerPhone: r.referrerCustomer.phone,
      refereePhone: r.refereePhone,
      referralCode: r.referralCode,
      rewardValue: r.rewardValue,
      rewardAmount: r.rewardAmount,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      creditedAt: r.creditedAt?.toISOString() ?? null,
    })),
  };
}
