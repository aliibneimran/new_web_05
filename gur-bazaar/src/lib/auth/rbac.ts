import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import type { Role } from "@prisma/client";
import { getSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { isDatabaseConfigured, prisma } from "@/lib/prisma";

/**
 * Role-Based Access Control (RBAC) — session & permission guards.
 *
 * Auth identity  → Supabase Auth (email + password)
 * Authorization  → Prisma `User` row + Role + RolePermission join
 *
 * Usage in admin pages / server actions:
 *   const staff = await requireStaff();                  // redirect to /admin/login if missing
 *   requirePermission(staff, "orders.manage");           // 403 when missing
 */

export interface StaffPermission {
  id: string;
  key: string;
  module: string;
  action: string;
  nameBn: string | null;
}

export interface StaffSession {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  avatarUrl: string | null;
  roleId: string;
  role: Pick<Role, "id" | "name" | "nameBn" | "description">;
  permissions: StaffPermission[];
  supabaseUserId: string | null;
}

/**
 * Preview auth bridge — sandbox/demo fallback ONLY.
 *
 * Active when `KB_PREVIEW_MODE=1` is set AND no Supabase env exists, which by
 * construction can never happen in a real deployment that configured Supabase.
 *
 * Two tiers:
 *  • DATABASE configured  → resolves the seeded SUPER_ADMIN user from the DB.
 *  • DATABASE missing     → synthesizes a full-permission demo session so
 *    published demo sites (no cloud DB) can still browse every /admin module
 *    with demo data. Write actions will surface DB errors as toasts.
 *
 * Never enable KB_PREVIEW_MODE in production.
 */
export function isPreviewAuthMode(): boolean {
  return process.env.KB_PREVIEW_MODE === "1" && !isSupabaseConfigured();
}

/** Permission catalog mirrored from prisma/seed.ts — used by the DB-less demo session. */
const PREVIEW_PERMISSIONS: StaffPermission[] = [
  { id: "preview-1", key: "products.read", module: "products", action: "read", nameBn: "পণ্য দেখা" },
  { id: "preview-2", key: "products.write", module: "products", action: "write", nameBn: "পণ্য পরিবর্তন" },
  { id: "preview-3", key: "inventory.read", module: "inventory", action: "read", nameBn: "স্টক দেখা" },
  { id: "preview-4", key: "inventory.manage", module: "inventory", action: "manage", nameBn: "স্টক ব্যবস্থাপনা" },
  { id: "preview-5", key: "orders.read", module: "orders", action: "read", nameBn: "অর্ডার দেখা" },
  { id: "preview-6", key: "orders.manage", module: "orders", action: "manage", nameBn: "অর্ডার ব্যবস্থাপনা" },
  { id: "preview-7", key: "pos.access", module: "pos", action: "access", nameBn: "পিওএস ব্যবহার" },
  { id: "preview-8", key: "customers.read", module: "customers", action: "read", nameBn: "কাস্টমার দেখা" },
  { id: "preview-9", key: "customers.manage", module: "customers", action: "manage", nameBn: "কাস্টমার ব্যবস্থাপনা" },
  { id: "preview-10", key: "marketing.read", module: "marketing", action: "read", nameBn: "মার্কেটিং দেখা" },
  { id: "preview-11", key: "marketing.manage", module: "marketing", action: "manage", nameBn: "মার্কেটিং ব্যবস্থাপনা" },
  { id: "preview-12", key: "couriers.manage", module: "couriers", action: "manage", nameBn: "কুরিয়ার ব্যবস্থাপনা" },
  { id: "preview-13", key: "payments.manage", module: "payments", action: "manage", nameBn: "পেমেন্ট ব্যবস্থাপনা" },
  { id: "preview-14", key: "reports.view", module: "reports", action: "view", nameBn: "রিপোর্ট দেখা" },
  { id: "preview-15", key: "settings.manage", module: "settings", action: "manage", nameBn: "সেটিংস ব্যবস্থাপনা" },
  { id: "preview-16", key: "users.manage", module: "users", action: "manage", nameBn: "ইউজার ব্যবস্থাপনা" },
  { id: "preview-17", key: "tracking.read", module: "tracking", action: "read", nameBn: "ট্র্যাকিং লগ দেখা" },
];

const PREVIEW_STAFF_SESSION: StaffSession = {
  id: "preview-super-admin",
  email: "demo@khatibazar.com",
  name: "ডেমো অ্যাডমিন",
  phone: "01700000000",
  avatarUrl: null,
  roleId: "preview-role-super-admin",
  role: {
    id: "preview-role-super-admin",
    name: "SUPER_ADMIN",
    nameBn: "সুপার অ্যাডমিন",
    description: "Preview bridge — full access demo session",
  },
  permissions: PREVIEW_PERMISSIONS,
  supabaseUserId: null,
};

interface StaffDbUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  avatarUrl: string | null;
  supabaseUserId: string | null;
  roleId: string;
  role: {
    id: string;
    name: string;
    nameBn: string | null;
    description: string | null;
    permissions: { permission: { id: string; key: string; module: string; action: string; nameBn: string | null } }[];
  };
}

function toStaffSession(dbUser: StaffDbUser, supabaseUserId: string | null): StaffSession {
  return {
    id: dbUser.id,
    email: dbUser.email,
    name: dbUser.name,
    phone: dbUser.phone,
    avatarUrl: dbUser.avatarUrl,
    roleId: dbUser.roleId,
    role: {
      id: dbUser.role.id,
      name: dbUser.role.name,
      nameBn: dbUser.role.nameBn,
      description: dbUser.role.description,
    },
    permissions: dbUser.role.permissions.map(
      ({ permission }): StaffPermission => ({
        id: permission.id,
        key: permission.key,
        module: permission.module,
        action: permission.action,
        nameBn: permission.nameBn,
      })
    ),
    supabaseUserId,
  };
}

const STAFF_USER_INCLUDE = {
  role: {
    include: {
      permissions: {
        include: { permission: true },
      },
    },
  },
} as const;

/** Cache per-request: multiple guards in one render share a single DB round-trip. */
export const getStaffSession = cache(async (): Promise<StaffSession | null> => {
  if (isPreviewAuthMode()) {
    // DB-less demo (published demo site / sandbox without a database):
    // hand out the synthetic full-permission session.
    if (!isDatabaseConfigured()) return PREVIEW_STAFF_SESSION;
    const dbUser = await prisma.user.findFirst({
      where: { isActive: true, role: { name: "SUPER_ADMIN" } },
      include: STAFF_USER_INCLUDE,
    });
    if (!dbUser) return PREVIEW_STAFF_SESSION;
    return toStaffSession(dbUser, null);
  }

  if (!isSupabaseConfigured() || !isDatabaseConfigured()) return null;

  const supabase = await getSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return null;

  const dbUser = await prisma.user.findFirst({
    where: {
      OR: [{ supabaseUserId: user.id }, { email: user.email.toLowerCase() }],
    },
    include: STAFF_USER_INCLUDE,
  });

  if (!dbUser || !dbUser.isActive) return null;
  return toStaffSession(dbUser, user.id);
});

/** Guard for /admin pages — redirects to login when there is no active staff session. */
export async function requireStaff(returnTo?: string): Promise<StaffSession> {
  const staff = await getStaffSession();
  if (!staff) {
    const target = returnTo
      ? `/admin/login?next=${encodeURIComponent(returnTo)}`
      : "/admin/login";
    redirect(target);
  }
  return staff;
}

export function hasPermission(staff: StaffSession | null, permissionKey: string): boolean {
  if (!staff) return false;
  return staff.permissions.some((p) => p.key === permissionKey);
}

/** Guard for privileged server actions — throws a typed error (never redirects). */
export class PermissionDeniedError extends Error {
  constructor(permissionKey: string) {
    super(`Permission denied: ${permissionKey}`);
    this.name = "PermissionDeniedError";
  }
}

export function requirePermission(staff: StaffSession, permissionKey: string): void {
  if (!hasPermission(staff, permissionKey)) {
    throw new PermissionDeniedError(permissionKey);
  }
}

// ───────────────────────── Customer session helpers ─────────────────────────

export interface CustomerProfile {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
  referralCode: string | null;
  rewardBalance: number;
  isBlocked: boolean;
}

/**
 * Resolve the logged-in Supabase user to a `Customer` row.
 * Matching order: supabaseUserId → phone → email.
 * Returns null for guests (checkout remains phone-first, no account required).
 */
export const getCustomerProfile = cache(async (): Promise<CustomerProfile | null> => {
  if (!isSupabaseConfigured() || !isDatabaseConfigured()) return null;

  const supabase = await getSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const email = user.email?.toLowerCase() ?? null;
  const phone = (user.phone ?? "").replace(/^\+880/, "0") || null;

  const customer = await prisma.customer.findFirst({
    where: {
      OR: [
        { supabaseUserId: user.id },
        ...(phone ? [{ phone }] : []),
        ...(email ? [{ email }] : []),
      ],
      AND: [{ isBlocked: false }],
    },
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      address: true,
      referralCode: true,
      rewardBalance: true,
      isBlocked: true,
    },
  });

  return customer;
});

// ─────────────────────────────── Activity log ───────────────────────────────

export interface ActivityLogInput {
  userId?: string | null;
  action: string;
  module: string;
  description?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/** Fire-and-forget audit logging (never throws into the main flow). */
export async function logActivity(input: ActivityLogInput): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    await prisma.activityLog.create({
      data: {
        userId: input.userId ?? undefined,
        action: input.action,
        module: input.module,
        description: input.description,
        metadata: (input.metadata ?? undefined) as never,
        ipAddress: input.ipAddress ?? undefined,
        userAgent: input.userAgent ?? undefined,
      },
    });
  } catch (error) {
    console.error("[activity-log] failed:", error);
  }
}

/** Extract client IP + user agent from standard Next.js headers. */
export async function getRequestContext(): Promise<{ ipAddress: string | null; userAgent: string | null }> {
  const { headers } = await import("next/headers");
  const h = await headers();
  return {
    ipAddress:
      h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null,
    userAgent: h.get("user-agent"),
  };
}
