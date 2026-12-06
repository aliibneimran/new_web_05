"use server";

import "server-only";

import { revalidatePath } from "next/cache";
import type { PaymentCode } from "@prisma/client";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { getStaffSession, requirePermission, logActivity, getRequestContext } from "@/lib/auth/rbac";
import { PAYMENT_CODE_LABELS } from "@/lib/constants";

/**
 * Payment method admin actions — toggle & configure COD, bKash, Nagad,
 * SSLCommerz. Secret config fields are merged (empty input keeps the stored
 * value) so secrets never travel back to the browser in plain form fields.
 */

export interface ActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

/** bKash merchant fields that behave like secrets on save */
const BKASH_SECRET_FIELDS = ["appSecret", "username", "password"] as const;

function mergeConfig(
  existing: unknown,
  incoming: Record<string, unknown>,
  secretFields: readonly string[]
): Record<string, unknown> {
  const base =
    existing && typeof existing === "object" && !Array.isArray(existing)
      ? { ...(existing as Record<string, unknown>) }
      : {};
  for (const [key, value] of Object.entries(incoming)) {
    if (secretFields.includes(key)) {
      const str = typeof value === "string" ? value.trim() : "";
      if (str) base[key] = str; // empty → keep existing
    } else {
      base[key] = value;
    }
  }
  return base;
}

export async function savePaymentMethodAction(input: {
  code: PaymentCode;
  name: string;
  nameBn?: string;
  instructions?: string;
  accountNumber?: string;
  isActive: boolean;
  config: Record<string, unknown>;
}): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "payments.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই — পেমেন্ট ব্যবস্থাপনা প্রয়োজন।" };
  }

  const existing = await prisma.paymentMethod.findUnique({ where: { code: input.code } });
  if (!existing) return { ok: false, error: "পেমেন্ট মেথড পাওয়া যায়নি।" };

  // SSLCommerz / bKash merchant validation — don't allow activation without credentials
  if (input.code === "SSLCOMMERZ" && input.isActive) {
    const merged = mergeConfig(existing.config, input.config, ["storePassword"]);
    const storeId = String(merged.storeId ?? "").trim();
    const storePassword = String(merged.storePassword ?? "").trim();
    if (!storeId || !storePassword) {
      return { ok: false, error: "SSLCommerz চালু করতে Store ID ও Store Password দুটোই প্রয়োজন।" };
    }
  }
  if (input.code === "BKASH" && input.isActive) {
    const merged = mergeConfig(existing.config, input.config, BKASH_SECRET_FIELDS);
    if (merged.mode === "merchant") {
      const hasCreds = ["appKey", "appSecret", "username", "password"].every((k) => String(merged[k] ?? "").trim());
      if (!hasCreds) {
        return { ok: false, error: "bKash Merchant API মোডে App Key/Secret, Username, Password সব দরকার।" };
      }
    }
  }

  const secretFields =
    input.code === "SSLCOMMERZ" ? ["storePassword"] : input.code === "BKASH" ? BKASH_SECRET_FIELDS : [];

  await prisma.paymentMethod.update({
    where: { code: input.code },
    data: {
      name: input.name.trim() || existing.name,
      nameBn: input.nameBn?.trim() || existing.nameBn,
      instructions: input.instructions?.trim() || null,
      accountNumber: input.accountNumber?.trim() || null,
      isActive: input.isActive,
      config: mergeConfig(existing.config, input.config, secretFields) as never,
    },
  });

  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "PAYMENT_METHOD_UPDATE",
    module: "payments",
    description: `${PAYMENT_CODE_LABELS[input.code].bn} কনফিগ আপডেট (${input.isActive ? "সক্রিয়" : "নিষ্ক্রিয়"})`,
    metadata: { code: input.code, active: input.isActive },
    ipAddress,
    userAgent,
  });

  revalidatePath("/admin/payments");
  revalidatePath("/"); // storefront shows active payment methods
  return { ok: true, message: `${PAYMENT_CODE_LABELS[input.code].bn} সংরক্ষিত হয়েছে।` };
}

export async function togglePaymentMethodAction(code: PaymentCode, isActive: boolean): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "payments.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই।" };
  }

  if (code === "SSLCOMMERZ" && isActive) {
    const method = await prisma.paymentMethod.findUnique({ where: { code } });
    const cfg = (method?.config && typeof method.config === "object" ? method.config : {}) as Record<string, unknown>;
    const hasCreds =
      (typeof cfg.storeId === "string" && cfg.storeId.trim() && typeof cfg.storePassword === "string" && cfg.storePassword.trim()) ||
      (process.env.SSLCOMMERZ_STORE_ID && process.env.SSLCOMMERZ_STORE_PASSWORD);
    if (!hasCreds) return { ok: false, error: "SSLCommerz credentials সেট করা হয়নি — আগে সেভ করুন।" };
  }

  await prisma.paymentMethod.update({ where: { code }, data: { isActive } });
  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "PAYMENT_METHOD_TOGGLE",
    module: "payments",
    description: `${PAYMENT_CODE_LABELS[code].bn} ${isActive ? "সক্রিয়" : "নিষ্ক্রিয়"} করা হয়েছে`,
    metadata: { code, isActive },
    ipAddress,
    userAgent,
  });
  revalidatePath("/admin/payments");
  revalidatePath("/");
  return { ok: true, message: isActive ? "পেমেন্ট মেথড সক্রিয় হয়েছে।" : "পেমেন্ট মেথড নিষ্ক্রিয় হয়েছে।" };
}
