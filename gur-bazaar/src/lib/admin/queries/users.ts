import "server-only";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";

/**
 * /admin/users page data — staff users, roles + granular permission matrix
 * and the admin activity log viewer.
 */

export interface StaffRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  supabaseLinked: boolean;
  role: { id: string; name: string; nameBn: string | null };
  activityCount: number;
}

export interface RoleRow {
  id: string;
  name: string;
  nameBn: string | null;
  description: string | null;
  isSystem: boolean;
  permissionKeys: string[];
  userCount: number;
}

export interface PermissionRow {
  id: string;
  key: string;
  module: string;
  action: string;
  nameBn: string | null;
  description: string | null;
}

export interface ActivityRow {
  id: string;
  action: string;
  module: string;
  description: string | null;
  ipAddress: string | null;
  createdAt: Date;
  userName: string | null;
}

export interface UsersPageData {
  configured: boolean;
  users: StaffRow[];
  roles: RoleRow[];
  permissions: PermissionRow[];
  activity: ActivityRow[];
  supabaseAdminConfigured: boolean;
}

export async function getUsersPageData(): Promise<UsersPageData> {
  if (!isDatabaseConfigured()) {
    return { configured: false, users: [], roles: [], permissions: [], activity: [], supabaseAdminConfigured: false };
  }

  const [users, roles, permissions, activity] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        role: { select: { id: true, name: true, nameBn: true } },
        _count: { select: { activityLogs: true } },
      },
    }),
    prisma.role.findMany({
      orderBy: { createdAt: "asc" },
      include: { permissions: { include: { permission: { select: { key: true } } } }, _count: { select: { users: true } } },
    }),
    prisma.permission.findMany({ orderBy: [{ module: "asc" }, { key: "asc" }] }),
    prisma.activityLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 120,
      include: { user: { select: { name: true } } },
    }),
  ]);

  return {
    configured: true,
    supabaseAdminConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL),
    users: users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      isActive: u.isActive,
      lastLoginAt: u.lastLoginAt,
      createdAt: u.createdAt,
      supabaseLinked: Boolean(u.supabaseUserId),
      role: { id: u.role.id, name: u.role.name, nameBn: u.role.nameBn },
      activityCount: u._count.activityLogs,
    })),
    roles: roles.map((r) => ({
      id: r.id,
      name: r.name,
      nameBn: r.nameBn,
      description: r.description,
      isSystem: r.isSystem,
      permissionKeys: r.permissions.map((rp) => rp.permission.key),
      userCount: r._count.users,
    })),
    permissions: permissions.map((p) => ({
      id: p.id,
      key: p.key,
      module: p.module,
      action: p.action,
      nameBn: p.nameBn,
      description: p.description,
    })),
    activity: activity.map((a) => ({
      id: a.id,
      action: a.action,
      module: a.module,
      description: a.description,
      ipAddress: a.ipAddress,
      createdAt: a.createdAt,
      userName: a.user?.name ?? null,
    })),
  };
}
