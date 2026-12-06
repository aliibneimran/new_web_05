"use server";

import "server-only";

import { revalidatePath } from "next/cache";

import { prisma, isDatabaseConfigured, dbTransaction } from "@/lib/prisma";
import {
  getStaffSession,
  requirePermission,
  PermissionDeniedError,
  logActivity,
} from "@/lib/auth/rbac";
import { STORE_SETTING_KEYS } from "@/lib/constants";
import { slugify, randomSlugSuffix } from "@/lib/validations/catalog";
import {
  campaignInputSchema,
  couponInputSchema,
  referralSettingsSchema,
  type ReferralSettingsResult,
} from "@/lib/validations/marketing";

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

function fieldErrorsOf(error: ReturnType<typeof campaignInputSchema.safeParse>): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  if (error.success) return fieldErrors;
  for (const issue of error.error.issues) {
    const key = issue.path.join(".") || "form";
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}

/* ─────────────────────────────── campaigns ─────────────────────────────── */

export async function saveCampaign(input: unknown): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    requirePermission(staff, "marketing.manage");

    const parsed = campaignInputSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "ফর্ম সঠিক নয়।", fieldErrors: fieldErrorsOf(parsed) };
    }
    const data = parsed.data;

    const startsAt = new Date(data.startsAt);
    const endsAt = new Date(data.endsAt);

    await dbTransaction(async (tx) => {
      // slug uniqueness (append suffix on clash for new campaigns)
      let slug = data.slug;
      const clash = await tx.campaign.findFirst({
        where: { slug, ...(data.id ? { id: { not: data.id } } : {}) },
        select: { id: true },
      });
      if (clash) slug = `${slug}-${randomSlugSuffix(4)}`;

      if (data.id) {
        await tx.campaign.update({
          where: { id: data.id },
          data: {
            name: data.name,
            nameBn: data.nameBn,
            slug,
            type: data.type,
            discountType: data.discountType,
            discountValue: data.discountValue,
            bannerImageUrl: data.bannerImageUrl,
            startsAt,
            endsAt,
            isActive: data.isActive,
            campaignProducts: {
              deleteMany: {},
              create: data.productIds.map((productId) => ({ productId })),
            },
          },
        });
      } else {
        await tx.campaign.create({
          data: {
            name: data.name,
            nameBn: data.nameBn,
            slug,
            type: data.type,
            discountType: data.discountType,
            discountValue: data.discountValue,
            bannerImageUrl: data.bannerImageUrl,
            startsAt,
            endsAt,
            isActive: data.isActive,
            campaignProducts: {
              create: data.productIds.map((productId) => ({ productId })),
            },
          },
        });
      }
    });

    await logActivity({
      userId: staff.id,
      action: data.id ? "CAMPAIGN_UPDATE" : "CAMPAIGN_CREATE",
      module: "marketing",
      description: `${staff.name} ${data.id ? "updated" : "created"} campaign "${data.name}" (${data.productIds.length} products)`,
      metadata: { name: data.name, type: data.type, discountValue: data.discountValue },
    });

    revalidatePath("/admin/marketing");
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "save-campaign");
  }
}

export async function toggleCampaign(input: { id: string; isActive: boolean }): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    requirePermission(staff, "marketing.manage");

    await prisma.campaign.update({
      where: { id: input.id },
      data: { isActive: input.isActive },
    });

    await logActivity({
      userId: staff.id,
      action: "CAMPAIGN_TOGGLE",
      module: "marketing",
      description: `${staff.name} ${input.isActive ? "activated" : "deactivated"} campaign`,
      metadata: { id: input.id, isActive: input.isActive },
    });

    revalidatePath("/admin/marketing");
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "toggle-campaign");
  }
}

export async function deleteCampaign(input: { id: string }): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    requirePermission(staff, "marketing.manage");

    await prisma.campaign.delete({ where: { id: input.id } });

    await logActivity({
      userId: staff.id,
      action: "CAMPAIGN_DELETE",
      module: "marketing",
      description: `${staff.name} deleted campaign`,
      metadata: { id: input.id },
    });

    revalidatePath("/admin/marketing");
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "delete-campaign");
  }
}

/* ──────────────────────────────── coupons ──────────────────────────────── */

export async function saveCoupon(input: unknown): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    requirePermission(staff, "marketing.manage");

    const parsed = couponInputSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "ফর্ম সঠিক নয়।", fieldErrors: fieldErrorsOf(parsed) };
    }
    const data = parsed.data;

    const codeClash = await prisma.coupon.findFirst({
      where: { code: data.code, ...(data.id ? { id: { not: data.id } } : {}) },
      select: { id: true },
    });
    if (codeClash) return { ok: false, error: `"${data.code}" কোডটি ইতিমধ্যে ব্যবহৃত হচ্ছে।` };

    const payload = {
      code: data.code,
      description: data.description,
      discountType: data.discountType,
      value: data.value,
      minOrderAmount: data.minOrderAmount,
      maxDiscountAmount: data.maxDiscountAmount,
      usageLimit: data.usageLimit,
      perUserLimit: data.perUserLimit,
      startsAt: data.startsAt,
      expiresAt: data.expiresAt,
      isActive: data.isActive,
    };

    if (data.id) {
      await prisma.coupon.update({ where: { id: data.id }, data: payload });
    } else {
      await prisma.coupon.create({ data: payload });
    }

    await logActivity({
      userId: staff.id,
      action: data.id ? "COUPON_UPDATE" : "COUPON_CREATE",
      module: "marketing",
      description: `${staff.name} ${data.id ? "updated" : "created"} coupon ${data.code}`,
      metadata: { code: data.code, discountType: data.discountType, value: data.value },
    });

    revalidatePath("/admin/marketing");
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "save-coupon");
  }
}

export async function toggleCoupon(input: { id: string; isActive: boolean }): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    requirePermission(staff, "marketing.manage");

    await prisma.coupon.update({
      where: { id: input.id },
      data: { isActive: input.isActive },
    });

    await logActivity({
      userId: staff.id,
      action: "COUPON_TOGGLE",
      module: "marketing",
      description: `${staff.name} ${input.isActive ? "activated" : "deactivated"} coupon`,
      metadata: { id: input.id, isActive: input.isActive },
    });

    revalidatePath("/admin/marketing");
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "toggle-coupon");
  }
}

export async function deleteCoupon(input: { id: string }): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    requirePermission(staff, "marketing.manage");

    const coupon = await prisma.coupon.findUnique({
      where: { id: input.id },
      select: { code: true, usedCount: true },
    });
    if (!coupon) return { ok: false, error: "কুপন পাওয়া যায়নি।" };
    if (coupon.usedCount > 0) {
      return { ok: false, error: `"${coupon.code}" ইতিমধ্যে ${coupon.usedCount} বার ব্যবহৃত — ডিলিটের বদলে নিষ্ক্রিয় করুন।` };
    }

    await prisma.coupon.delete({ where: { id: input.id } });

    await logActivity({
      userId: staff.id,
      action: "COUPON_DELETE",
      module: "marketing",
      description: `${staff.name} deleted coupon ${coupon.code}`,
      metadata: { id: input.id },
    });

    revalidatePath("/admin/marketing");
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "delete-coupon");
  }
}

/* ──────────────────────── referral program settings ──────────────────────── */

export async function saveReferralSettings(input: unknown): Promise<ReferralSettingsResult> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    requirePermission(staff, "marketing.manage");

    const parsed = referralSettingsSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".") || "form";
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return { ok: false, error: "ফর্মে কিছু ভুল আছে — চেক করুন।", fieldErrors };
    }
    const data = parsed.data;

    const settings: { key: string; value: string | number; label: string }[] = [
      { key: STORE_SETTING_KEYS.REFERRAL_ENABLED, value: data.enabled ? "true" : "false", label: "রেফারেল প্রোগ্রাম চালু" },
      { key: STORE_SETTING_KEYS.REFERRER_REWARD_TYPE, value: data.referrerRewardType, label: "রেফারার রিওয়ার্ড টাইপ" },
      { key: STORE_SETTING_KEYS.REFERRER_REWARD_VALUE, value: data.referrerRewardValue, label: "রেফারার রিওয়ার্ড পরিমাণ" },
      { key: STORE_SETTING_KEYS.REFEREE_DISCOUNT_TYPE, value: data.refereeDiscountType, label: "রেফারি ডিসকাউন্ট টাইপ" },
      { key: STORE_SETTING_KEYS.REFEREE_DISCOUNT_VALUE, value: data.refereeDiscountValue, label: "রেফারি ডিসকাউন্ট পরিমাণ" },
      { key: STORE_SETTING_KEYS.REFERRAL_MIN_ORDER, value: data.minOrder, label: "রেফারেলের ন্যূনতম অর্ডার" },
    ];

    for (const s of settings) {
      await prisma.storeSetting.upsert({
        where: { key: s.key },
        create: { key: s.key, value: s.value as never, group: "referral", label: s.label },
        update: { value: s.value as never, group: "referral", label: s.label },
      });
    }

    await logActivity({
      userId: staff.id,
      action: "REFERRAL_SETTINGS_UPDATE",
      module: "marketing",
      description: `${staff.name} updated referral rules (enabled: ${data.enabled})`,
      metadata: { ...data },
    });

    revalidatePath("/admin/marketing");
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    if (error instanceof PermissionDeniedError) {
      return { ok: false, error: "এই কাজের অনুমতি আপনার রোলে নেই।" };
    }
    console.error("[admin/save-referral-settings]", error);
    return { ok: false, error: "সার্ভার সমস্যা হয়েছে — আবার চেষ্টা করুন।" };
  }
}

/** Auto-slug helper exposed for the campaign dialog (Bangla names → ASCII fallback). */
export async function suggestCampaignSlug(name: string): Promise<{ slug: string }> {
  const base = slugify(name) || `campaign-${randomSlugSuffix(6)}`;
  return { slug: base };
}
