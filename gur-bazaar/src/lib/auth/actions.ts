"use server";

import "server-only";

import { redirect } from "next/navigation";
import { getSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { getStaffSession, hasPermission, logActivity, getRequestContext } from "@/lib/auth/rbac";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

/**
 * Auth server actions — wired to /login and /admin/login forms.
 */

export interface AdminVerifyResult {
  ok: boolean;
  error?: string;
  redirectTo?: string;
  staff?: { name: string; role: string; roleBn: string | null };
}

/**
 * Called by /admin/login right after a successful supabase.auth.signInWithPassword.
 * Verifies the authenticated user maps to an active staff `User` row with a role.
 */
export async function verifyAdminAccess(): Promise<AdminVerifyResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase কনফিগার করা হয়নি — প্রথমে .env.local সেটআপ করুন।" };
  }
  if (!isDatabaseConfigured()) {
    return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি — DATABASE_URL সেট করুন ও seed চালান।" };
  }

  const staff = await getStaffSession();
  if (!staff) {
    // Authenticated but not an active staff member → destroy the session.
    const supabase = await getSupabaseServerClient();
    if (supabase) await supabase.auth.signOut();
    return { ok: false, error: "এই অ্যাকাউন্টে অ্যাডমিন প্রবেশাধিকার নেই।" };
  }

  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "ADMIN_LOGIN",
    module: "auth",
    description: `${staff.name} logged in as ${staff.role.name}`,
    ipAddress,
    userAgent,
  });

  return {
    ok: true,
    redirectTo: "/admin",
    staff: { name: staff.name, role: staff.role.name, roleBn: staff.role.nameBn },
  };
}

/** Sign the current user out (staff & customer share this). */
export async function signOut(): Promise<void> {
  const supabase = await getSupabaseServerClient();
  const staff = await getStaffSession();
  if (staff) {
    const { ipAddress, userAgent } = await getRequestContext();
    await logActivity({
      userId: staff.id,
      action: "ADMIN_LOGOUT",
      module: "auth",
      description: `${staff.name} logged out`,
      ipAddress,
      userAgent,
    });
  }
  if (supabase) await supabase.auth.signOut();
  redirect("/");
}

/** Update lastLoginAt for a staff member (fire-and-forget from login flow). */
export async function touchStaffLastLogin(email: string): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    await prisma.user.update({
      where: { email: email.toLowerCase() },
      data: { lastLoginAt: new Date() },
    });
  } catch {
    // user row may not exist yet — non-fatal
  }
}

/** Check a permission for the current staff session (used by client gate components). */
export async function checkPermission(permissionKey: string): Promise<boolean> {
  const staff = await getStaffSession();
  return hasPermission(staff, permissionKey);
}

export interface SyncCustomerResult {
  ok: boolean;
  error?: string;
}

/**
 * After a customer signs up / signs in, sync their Supabase identity to the
 * `Customer` CRM row. Matching is phone-first (checkout is phone-first), then
 * email, then supabaseUserId. Idempotent — safe to call on every login.
 */
export async function syncCustomerRecord(input: {
  name?: string;
  phone?: string;
}): Promise<SyncCustomerResult> {
  if (!isSupabaseConfigured() || !isDatabaseConfigured()) {
    return { ok: false, error: "Supabase/ডেটাবেজ কনফিগার করা হয়নি।" };
  }

  const supabase = await getSupabaseServerClient();
  if (!supabase) return { ok: false, error: "Supabase ক্লায়েন্ট তৈরি করা যায়নি।" };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "লগইন সেশন পাওয়া যায়নি।" };

  const email = user.email?.toLowerCase() ?? null;
  const phone = input.phone?.replace(/[^\d]/g, "") || null;
  const name = input.name?.trim() || "কাস্টমার";

  try {
    // 1) existing row linked to this auth user?
    let customer = await prisma.customer.findFirst({
      where: { OR: [{ supabaseUserId: user.id }, ...(email ? [{ email }] : []), ...(phone ? [{ phone }] : [])] },
    });

    if (customer) {
      customer = await prisma.customer.update({
        where: { id: customer.id },
        data: {
          supabaseUserId: user.id,
          name: input.name?.trim() || customer.name,
          phone: phone ?? customer.phone,
          email: email ?? customer.email,
        },
      });
    } else {
      // 2) create — phone is the CRM identity; generate one when absent
      const finalPhone = phone ?? `9${user.id.replace(/\D/g, "").padStart(10, "0").slice(0, 10)}`;
      customer = await prisma.customer.create({
        data: {
          name,
          phone: finalPhone,
          email,
          supabaseUserId: user.id,
        },
      });
    }

    const { ipAddress, userAgent } = await getRequestContext();
    await logActivity({
      userId: null,
      action: "CUSTOMER_LOGIN",
      module: "auth",
      description: `Customer ${customer.name} (${customer.phone}) synced`,
      metadata: { customerId: customer.id, supabaseUserId: user.id },
      ipAddress,
      userAgent,
    });

    return { ok: true };
  } catch (error) {
    console.error("[syncCustomerRecord]", error);
    return { ok: false, error: "কাস্টমার প্রোফাইল সিঙ্ক করা যায়নি — আবার চেষ্টা করুন।" };
  }
}
