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
import { customerUpdateSchema, rewardAdjustSchema } from "@/lib/validations/customers";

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

/* ──────────────────────── CRM profile update ──────────────────────── */

export async function updateCustomerCrm(input: unknown): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    requirePermission(staff, "customers.manage");

    const parsed = customerUpdateSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".") || "form";
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return { ok: false, error: "ফর্মে কিছু ভুল আছে — চেক করুন।", fieldErrors };
    }
    const data = parsed.data;

    const previous = await prisma.customer.findUnique({
      where: { id: data.customerId },
      select: { name: true, phone: true, isBlocked: true, tags: true },
    });
    if (!previous) return { ok: false, error: "কাস্টমার পাওয়া যায়নি।" };

    await prisma.customer.update({
      where: { id: data.customerId },
      data: {
        name: data.name,
        email: data.email,
        address: data.address,
        tags: data.tags,
        notes: data.notes,
        isBlocked: data.isBlocked,
        // blocking always forces the BLACKLISTED tag; unblocking removes it
        ...(data.isBlocked && !data.tags.includes("BLACKLISTED")
          ? { tags: [...data.tags, "BLACKLISTED" as const] }
          : {}),
        ...(!data.isBlocked && data.tags.includes("BLACKLISTED")
          ? { tags: data.tags.filter((t) => t !== "BLACKLISTED") }
          : {}),
      },
    });

    await logActivity({
      userId: staff.id,
      action: "CUSTOMER_UPDATE",
      module: "customers",
      description: `${staff.name} updated ${previous.name} (${previous.phone})${
        previous.isBlocked !== data.isBlocked ? data.isBlocked ? " — BLOCKED" : " — unblocked" : ""
      }`,
      metadata: {
        customerId: data.customerId,
        tags: data.tags,
        isBlocked: data.isBlocked,
        previousTags: previous.tags,
      },
    });

    revalidatePath("/admin/customers");
    revalidatePath(`/admin/customers/${data.customerId}`);
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "update-customer-crm");
  }
}

/* ───────────────────── manual reward adjustment ───────────────────── */

export interface RewardAdjustResult extends MutationResult {
  newBalance?: number;
}

/**
 * Manual reward-balance adjustment — atomic (balance update + audit) with a
 * mandatory reason. Mode SET replaces the balance, ADD/DEDUCT shift it
 * (DEDUCT is clamped at 0).
 */
export async function adjustRewardBalance(input: unknown): Promise<RewardAdjustResult> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    requirePermission(staff, "customers.manage");

    const parsed = rewardAdjustSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "ইনপুট সঠিক নয়।" };
    }
    const data = parsed.data;

    const result = await dbTransaction(async (tx) => {
      const customer = await tx.customer.findUnique({
        where: { id: data.customerId },
        select: { id: true, name: true, phone: true, rewardBalance: true },
      });
      if (!customer) throw new Error("CUSTOMER_NOT_FOUND");

      let newBalance: number;
      if (data.mode === "SET") {
        newBalance = Math.round(data.amount);
      } else if (data.mode === "ADD") {
        newBalance = Math.round(customer.rewardBalance + data.amount);
      } else {
        newBalance = Math.max(0, Math.round(customer.rewardBalance - data.amount));
      }

      await tx.customer.update({
        where: { id: customer.id },
        data: { rewardBalance: newBalance },
      });

      await tx.activityLog.create({
        data: {
          userId: staff.id,
          action: "REWARD_BALANCE_ADJUST",
          module: "customers",
          description: `${staff.name}: ${customer.name} (${customer.phone}) reward ৳${customer.rewardBalance} → ৳${newBalance} — ${data.reason}`,
          metadata: {
            customerId: customer.id,
            mode: data.mode,
            amount: data.amount,
            previousBalance: customer.rewardBalance,
            newBalance,
            reason: data.reason,
          },
        },
      });

      return { newBalance, label: `${customer.name} (${customer.phone})` };
    });

    await logActivity({
      userId: staff.id,
      action: "REWARD_ADJUST",
      module: "customers",
      description: `${result.label}: balance → ৳${result.newBalance} (${data.reason})`,
    });

    revalidatePath("/admin/customers");
    revalidatePath(`/admin/customers/${data.customerId}`);
    return { ok: true, newBalance: result.newBalance };
  } catch (error) {
    if (error instanceof Error && error.message === "CUSTOMER_NOT_FOUND") {
      return { ok: false, error: "কাস্টমার পাওয়া যায়নি।" };
    }
    return toErrorResult(error, "adjust-reward-balance");
  }
}
