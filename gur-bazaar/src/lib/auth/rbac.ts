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
 * It resolves the seeded SUPER_ADMIN user from the database so reviewers can
 * browse every /admin module without a live auth provider. Never enable
 * KB_PREVIEW_MODE in production.
 */
export function isPreviewAuthMode(): boolean {
  return process.env.KB_PREVIEW_MODE === "1" && !isSupabaseConfigured();
}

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
    if (!isDatabaseConfigured()) return null;
    const dbUser = await prisma.user.findFirst({
      where: { isActive: true, role: { name: "SUPER_ADMIN" } },
      include: STAFF_USER_INCLUDE,
    });
    if (!dbUser) return null;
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
