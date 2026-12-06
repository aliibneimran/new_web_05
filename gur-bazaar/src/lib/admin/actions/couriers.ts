"use server";

import "server-only";

import { revalidatePath } from "next/cache";
import type { CourierProvider } from "@prisma/client";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { getStaffSession, requirePermission, logActivity, getRequestContext } from "@/lib/auth/rbac";
import { resolveCourier, COURIER_LABELS } from "@/lib/couriers";
import { pushOrderToCourier } from "@/lib/admin/courier-service";

/**
 * Courier admin actions — provider credential config, delivery-zone CRUD,
 * connection tests and bulk consignment push. Every action re-checks the
 * `couriers.manage` permission server-side.
 */

export interface ActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

function maskKeep(existing: string | null | undefined, incoming: string): string | null {
  // Empty secret input → keep the stored value (UI never echoes secrets).
  const trimmed = incoming.trim();
  if (trimmed) return trimmed;
  return existing ?? null;
}

export async function saveCourierConfigAction(input: {
  provider: CourierProvider;
  apiUrl: string;
  apiKey: string;
  secretKey: string;
  extraJson: string;
  isActive: boolean;
}): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "couriers.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই — কুরিয়ার ব্যবস্থাপনা প্রয়োজন।" };
  }

  let extraConfig: Record<string, unknown> = {};
  if (input.extraJson.trim()) {
    try {
      const parsed: unknown = JSON.parse(input.extraJson);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { ok: false, error: "এক্সট্রা কনফিগ JSON হতে হবে (object)।" };
      }
      extraConfig = parsed as Record<string, unknown>;
    } catch {
      return { ok: false, error: "এক্সট্রা কনফিগ JSON পার্স করা যায়নি।" };
    }
  }

  const existing = await prisma.courierConfig.findUnique({ where: { provider: input.provider } });

  const data = {
    apiUrl: input.apiUrl.trim() || undefined,
    apiKey: maskKeep(existing?.apiKey, input.apiKey) ?? undefined,
    secretKey: maskKeep(existing?.secretKey, input.secretKey) ?? undefined,
    extraConfig: extraConfig as never,
    isActive: input.isActive,
  };

  const saved = await prisma.courierConfig.upsert({
    where: { provider: input.provider },
    create: { provider: input.provider, name: COURIER_LABELS[input.provider].en + " Courier", ...data },
    update: data,
  });

  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "COURIER_CONFIG_UPDATE",
    module: "couriers",
    description: `${COURIER_LABELS[input.provider].bn} কনফিগ আপডেট (${saved.isActive ? "সক্রিয়" : "নিষ্ক্রিয়"})`,
    metadata: { provider: input.provider, active: saved.isActive },
    ipAddress,
    userAgent,
  });

  revalidatePath("/admin/couriers");
  return { ok: true, message: `${COURIER_LABELS[input.provider].bn} কনফিগ সংরক্ষিত হয়েছে।` };
}

export async function toggleCourierAction(provider: CourierProvider, isActive: boolean): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "couriers.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই।" };
  }

  await prisma.courierConfig.update({ where: { provider }, data: { isActive } });
  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "COURIER_TOGGLE",
    module: "couriers",
    description: `${COURIER_LABELS[provider].bn} ${isActive ? "সক্রিয়" : "নিষ্ক্রিয়"} করা হয়েছে`,
    metadata: { provider, isActive },
    ipAddress,
    userAgent,
  });
  revalidatePath("/admin/couriers");
  return { ok: true, message: isActive ? "কুরিয়ার সক্রিয় করা হয়েছে।" : "কুরিয়ার নিষ্ক্রিয় করা হয়েছে।" };
}

export async function testCourierConnectionAction(provider: CourierProvider): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "couriers.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই।" };
  }

  const resolved = await resolveCourier(provider);
  if (!resolved) return { ok: false, error: "অজানা প্রোভাইডার।" };
  const result = await resolved.adapter.testConnection(resolved.credentials);
  return { ok: result.ok, message: result.message, error: result.ok ? undefined : result.message };
}

/* ───────────────────────── delivery zones CRUD ───────────────────── */

export interface DeliveryZoneInput {
  id?: string;
  name: string;
  nameBn?: string;
  charge: number;
  freeDeliveryThreshold?: number | null;
  estimatedDays?: string;
  sortOrder?: number;
  isActive: boolean;
}

export async function saveDeliveryZoneAction(input: DeliveryZoneInput): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "couriers.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই।" };
  }

  const name = input.name.trim();
  if (!name) return { ok: false, error: "জোনের নাম পূরণ করুন।" };
  if (!Number.isFinite(input.charge) || input.charge < 0) return { ok: false, error: "ডেলিভারি চার্জ সঠিক সংখ্যা হতে হবে।" };

  const data = {
    name,
    nameBn: input.nameBn?.trim() || null,
    charge: input.charge,
    freeDeliveryThreshold: input.freeDeliveryThreshold ?? null,
    estimatedDays: input.estimatedDays?.trim() || null,
    sortOrder: input.sortOrder ?? 0,
    isActive: input.isActive,
  };

  if (input.id) {
    await prisma.deliveryZone.update({ where: { id: input.id }, data });
  } else {
    await prisma.deliveryZone.create({ data });
  }

  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: input.id ? "DELIVERY_ZONE_UPDATE" : "DELIVERY_ZONE_CREATE",
    module: "couriers",
    description: `ডেলিভারি জোন ${name} (${input.id ? "আপডেট" : "তৈরি"}) — চার্জ ${input.charge}৳`,
    ipAddress,
    userAgent,
  });

  revalidatePath("/admin/couriers");
  revalidatePath("/"); // zone charges feed the storefront checkout
  return { ok: true, message: `জোন "${name}" সংরক্ষিত হয়েছে।` };
}

export async function deleteDeliveryZoneAction(id: string): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "couriers.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই।" };
  }

  const zone = await prisma.deliveryZone.findUnique({ where: { id }, include: { _count: { select: { orders: true } } } });
  if (!zone) return { ok: false, error: "জোন পাওয়া যায়নি।" };
  if (zone._count.orders > 0) {
    return { ok: false, error: `${zone._count.orders} অর্ডার এই জোনে আছে — ডিলিট করা যাবে না, নিষ্ক্রিয় করুন।` };
  }

  await prisma.deliveryZone.delete({ where: { id } });
  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "DELIVERY_ZONE_DELETE",
    module: "couriers",
    description: `ডেলিভারি জোন ${zone.name} ডিলিট`,
    ipAddress,
    userAgent,
  });
  revalidatePath("/admin/couriers");
  return { ok: true, message: "জোন ডিলিট হয়েছে।" };
}

/* ─────────────────────────── bulk courier push ───────────────────── */

export async function bulkPushCourierAction(input: {
  orderIds: string[];
  provider: CourierProvider;
}): Promise<ActionResult & { pushed: number; failed: number; details: string[] }> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।", pushed: 0, failed: 0, details: [] };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।", pushed: 0, failed: 0, details: [] };
  try {
    requirePermission(staff, "couriers.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই।", pushed: 0, failed: 0, details: [] };
  }
  if (input.orderIds.length === 0) return { ok: false, error: "অর্ডার সিলেক্ট করুন।", pushed: 0, failed: 0, details: [] };
  if (input.orderIds.length > 25) return { ok: false, error: "একবারে সর্বোচ্চ ২৫টি অর্ডার পাঠানো যায়।", pushed: 0, failed: 0, details: [] };

  let pushed = 0;
  let failed = 0;
  const details: string[] = [];

  for (const orderId of input.orderIds) {
    const result = await pushOrderToCourier({
      orderId,
      provider: input.provider,
      staffUserId: staff.id,
      staffName: staff.name,
      source: "bulk",
    });
    if (result.ok) {
      pushed += 1;
      details.push(`✓ ${result.trackingCode ?? ""} — সফল`);
    } else {
      failed += 1;
      details.push(`✗ ${result.error ?? "ব্যর্থ"}`);
    }
  }

  revalidatePath("/admin/couriers");
  revalidatePath("/admin/orders");
  return {
    ok: pushed > 0,
    pushed,
    failed,
    details,
    message: pushed > 0 ? `${pushed}টি অর্ডার কুরিয়ারে পাঠানো হয়েছে।` : undefined,
    error: failed > 0 && pushed === 0 ? "সব পুশ ব্যর্থ — বিস্তারিত দেখুন।" : undefined,
  };
}
