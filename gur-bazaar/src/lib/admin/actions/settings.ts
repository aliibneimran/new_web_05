"use server";

import "server-only";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { STORE_SETTING_KEYS } from "@/lib/constants";
import { getStaffSession, requirePermission, logActivity, getRequestContext } from "@/lib/auth/rbac";

/**
 * Settings admin actions — tabbed StoreSetting editor + banner CRUD.
 * Only whitelisted keys (STORE_SETTING_KEYS) can be written; every save is
 * logged to the ActivityLog audit trail.
 */

export interface ActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

const SETTING_KEYS = Object.values(STORE_SETTING_KEYS) as string[];
const NUMERIC_KEYS = new Set<string>(["free_delivery_threshold"]);

export async function saveSettingsAction(
  entries: { key: string; value: string }[]
): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "settings.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই — সেটিংস ব্যবস্থাপনা প্রয়োজন।" };
  }

  const validEntries = entries.filter((e) => SETTING_KEYS.includes(e.key));
  if (validEntries.length === 0) return { ok: false, error: "সঠিক সেটিংস কী পাওয়া যায়নি।" };

  await prisma.$transaction(
    validEntries.map((entry) => {
      const value = NUMERIC_KEYS.has(entry.key)
        ? Number(entry.value) || 0
        : entry.value;
      return prisma.storeSetting.upsert({
        where: { key: entry.key },
        create: { key: entry.key, value: value as never, group: "general", label: entry.key },
        update: { value: value as never },
      });
    })
  );

  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "SETTINGS_UPDATE",
    module: "settings",
    description: `${validEntries.length}টি সেটিংস আপডেট (${validEntries.map((e) => e.key).slice(0, 4).join(", ")}${validEntries.length > 4 ? "…" : ""})`,
    metadata: { keys: validEntries.map((e) => e.key) },
    ipAddress,
    userAgent,
  });

  revalidatePath("/admin/settings");
  revalidatePath("/", "layout"); // settings feed header/footer/storefront
  return { ok: true, message: "সেটিংস সংরক্ষিত হয়েছে।" };
}

/* ─────────────────────────────── banners ───────────────────────────── */

export interface BannerInput {
  id?: string;
  title: string;
  titleBn?: string;
  subtitle?: string;
  subtitleBn?: string;
  imageUrl: string;
  linkUrl?: string;
  position: "HERO" | "STRIP" | "CATEGORY";
  sortOrder?: number;
  isActive: boolean;
}

export async function saveBannerAction(input: BannerInput): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  // banners live on the storefront → marketing.manage OR settings.manage
  if (!staff.permissions.some((p) => ["marketing.manage", "settings.manage"].includes(p.key))) {
    return { ok: false, error: "অনুমতি নেই।" };
  }

  if (!input.title.trim()) return { ok: false, error: "ব্যানার শিরোনাম পূরণ করুন।" };
  if (!input.imageUrl.trim()) return { ok: false, error: "ব্যানার ইমেজ আপলোড বা URL দিন।" };

  const data = {
    title: input.title.trim(),
    titleBn: input.titleBn?.trim() || null,
    subtitle: input.subtitle?.trim() || null,
    subtitleBn: input.subtitleBn?.trim() || null,
    imageUrl: input.imageUrl.trim(),
    linkUrl: input.linkUrl?.trim() || null,
    position: input.position,
    sortOrder: input.sortOrder ?? 0,
    isActive: input.isActive,
  };

  if (input.id) {
    await prisma.banner.update({ where: { id: input.id }, data });
  } else {
    await prisma.banner.create({ data });
  }

  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: input.id ? "BANNER_UPDATE" : "BANNER_CREATE",
    module: "settings",
    description: `ব্যানার ${data.title} ${input.id ? "আপডেট" : "তৈরি"}`,
    ipAddress,
    userAgent,
  });

  revalidatePath("/admin/settings");
  revalidatePath("/");
  return { ok: true, message: "ব্যানার সংরক্ষিত হয়েছে।" };
}

export async function deleteBannerAction(id: string): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  if (!staff.permissions.some((p) => ["marketing.manage", "settings.manage"].includes(p.key))) {
    return { ok: false, error: "অনুমতি নেই।" };
  }

  const banner = await prisma.banner.findUnique({ where: { id } });
  if (!banner) return { ok: false, error: "ব্যানার পাওয়া যায়নি।" };
  await prisma.banner.delete({ where: { id } });

  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "BANNER_DELETE",
    module: "settings",
    description: `ব্যানার ${banner.title} ডিলিট`,
    ipAddress,
    userAgent,
  });
  revalidatePath("/admin/settings");
  revalidatePath("/");
  return { ok: true, message: "ব্যানার ডিলিট হয়েছে।" };
}

export async function toggleBannerAction(id: string, isActive: boolean): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  if (!staff.permissions.some((p) => ["marketing.manage", "settings.manage"].includes(p.key))) {
    return { ok: false, error: "অনুমতি নেই।" };
  }
  await prisma.banner.update({ where: { id }, data: { isActive } });
  revalidatePath("/admin/settings");
  revalidatePath("/");
  return { ok: true, message: isActive ? "ব্যানার সক্রিয় হয়েছে।" : "ব্যানার নিষ্ক্রিয় হয়েছে।" };
}

/* ────────────────────── tracking logs & test event ───────────────────── */

export interface TrackingTestResult extends ActionResult {
  metaStatus?: "SUCCESS" | "FAILED" | "SKIPPED";
  ga4Status?: "SUCCESS" | "FAILED" | "SKIPPED";
  eventId?: string;
}

/**
 * Send a synthetic PageView test event through the full server pipeline
 * (Meta CAPI with test_event_code + GA4 MP) and log both attempts into
 * TrackingEventLog — verifyable in Meta Events Manager "Test Events" tab
 * and in the admin tracking log table.
 */
export async function sendTestTrackingEventAction(): Promise<TrackingTestResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "settings.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই — সেটিংস ব্যবস্থাপনা প্রয়োজন।" };
  }

  const { dispatchServerEvent } = await import("@/lib/tracking/server");
  const eventId = randomUUID();
  const result = await dispatchServerEvent(
    {
      eventId,
      eventName: "PageView",
      payload: { test: true, source: "admin-test-button" },
      userAgent: "KhatiBazar-Admin-Test/1.0",
      eventSourceUrl: "/admin/settings (test event)",
    },
    "TEST" // forces Meta test_event_code semantics when a real code is configured
  );

  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "TRACKING_TEST_EVENT",
    module: "tracking",
    description: `টেস্ট ট্র্যাকিং ইভেন্ট পাঠানো হয়েছে — Meta: ${result.meta.status}, GA4: ${result.ga4.status}`,
    metadata: { eventId, meta: result.meta, ga4: result.ga4 },
    ipAddress,
    userAgent,
  });

  const ok = result.meta.status !== "FAILED" || result.ga4.status !== "FAILED";
  return {
    ok,
    eventId,
    metaStatus: result.meta.status,
    ga4Status: result.ga4.status,
    message: `Meta: ${result.meta.status} · GA4: ${result.ga4.status}${result.meta.message ? ` — ${result.meta.message}` : ""}`,
    error: ok ? undefined : "উভয় প্ল্যাটফর্মে পাঠানো ব্যর্থ — লগ দেখুন।",
  };
}

/** Purge tracking logs (housekeeping) — last 80 are always re-fetchable live. */
export async function clearTrackingLogsAction(): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "settings.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই।" };
  }

  const result = await prisma.trackingEventLog.deleteMany({});
  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "TRACKING_LOGS_CLEAR",
    module: "tracking",
    description: `${result.count}টি ট্র্যাকিং লগ মুছে ফেলা হয়েছে`,
    ipAddress,
    userAgent,
  });
  revalidatePath("/admin/settings");
  return { ok: true, message: `${result.count}টি লগ মুছে ফেলা হয়েছে।` };
}
