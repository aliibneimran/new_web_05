"use server";

import "server-only";

import { revalidatePath } from "next/cache";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { getStaffSession, requirePermission, logActivity, getRequestContext } from "@/lib/auth/rbac";
import { getSupabaseAdminClient, isSupabaseAdminConfigured } from "@/lib/supabase/server";

/**
 * Users & roles admin actions — granular permission matrix CRUD, staff user
 * management (Supabase Admin API when configured, DB-only rows otherwise)
 * and password reset. Every mutation is permission-gated + activity-logged.
 */

export interface ActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/* ─────────────────────────────── roles ─────────────────────────────── */

export async function saveRoleAction(input: {
  id?: string;
  name: string;
  nameBn?: string;
  description?: string;
  permissionKeys: string[];
}): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "users.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই — ইউজার ব্যবস্থাপনা প্রয়োজন।" };
  }

  const name = input.name.trim().toUpperCase().replace(/\s+/g, "_");
  if (!/^[A-Z][A-Z0-9_]{2,39}$/.test(name)) {
    return { ok: false, error: "রোল নাম ইংরেজি বড় হাতের/আন্ডারস্কোর দিয়ে ৩-৪০ অক্ষর হতে হবে (যেমন WAREHOUSE_LEAD)।" };
  }

  const duplicate = await prisma.role.findFirst({ where: { name, ...(input.id ? { id: { not: input.id } } : {}) } });
  if (duplicate) return { ok: false, error: `"${name}" নামে রোল আগেই আছে।` };

  const { ipAddress, userAgent } = await getRequestContext();

  if (input.id) {
    const role = await prisma.role.findUnique({ where: { id: input.id } });
    if (!role) return { ok: false, error: "রোল পাওয়া যায়নি।" };
    await prisma.$transaction(async (tx) => {
      await tx.role.update({
        where: { id: role.id },
        data: { name, nameBn: input.nameBn?.trim() || null, description: input.description?.trim() || null },
      });
      await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
      if (input.permissionKeys.length > 0) {
        const perms = await tx.permission.findMany({ where: { key: { in: input.permissionKeys } } });
        await tx.rolePermission.createMany({
          data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })),
          skipDuplicates: true,
        });
      }
    });
    await logActivity({
      userId: staff.id,
      action: "ROLE_UPDATE",
      module: "users",
      description: `রোল ${name} আপডেট (${input.permissionKeys.length} permissions)`,
      ipAddress,
      userAgent,
    });
  } else {
    await prisma.$transaction(async (tx) => {
      const role = await tx.role.create({
        data: { name, nameBn: input.nameBn?.trim() || null, description: input.description?.trim() || null },
      });
      if (input.permissionKeys.length > 0) {
        const perms = await tx.permission.findMany({ where: { key: { in: input.permissionKeys } } });
        await tx.rolePermission.createMany({
          data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })),
          skipDuplicates: true,
        });
      }
    });
    await logActivity({
      userId: staff.id,
      action: "ROLE_CREATE",
      module: "users",
      description: `রোল ${name} তৈরি (${input.permissionKeys.length} permissions)`,
      ipAddress,
      userAgent,
    });
  }

  revalidatePath("/admin/users");
  return { ok: true, message: "রোল সংরক্ষিত হয়েছে।" };
}

export async function deleteRoleAction(id: string): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "users.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই।" };
  }

  const role = await prisma.role.findUnique({ where: { id }, include: { _count: { select: { users: true } } } });
  if (!role) return { ok: false, error: "রোল পাওয়া যায়নি।" };
  if (role.isSystem) return { ok: false, error: "সিস্টেম রোল ডিলিট করা যাবে না।" };
  if (role._count.users > 0) {
    return { ok: false, error: `${role._count.users} জন স্টাফ এই রোলে আছে — আগে সরান।` };
  }

  await prisma.role.delete({ where: { id } });
  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "ROLE_DELETE",
    module: "users",
    description: `রোল ${role.name} ডিলিট`,
    ipAddress,
    userAgent,
  });
  revalidatePath("/admin/users");
  return { ok: true, message: "রোল ডিলিট হয়েছে।" };
}

/* ─────────────────────────────── staff ─────────────────────────────── */

export async function createStaffAction(input: {
  name: string;
  email: string;
  phone?: string;
  roleId: string;
  password?: string;
}): Promise<ActionResult & { tempPassword?: string }> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "users.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই।" };
  }

  const email = input.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { ok: false, error: "সঠিক ইমেইল দিন।" };
  if (!input.name.trim()) return { ok: false, error: "নাম পূরণ করুন।" };
  if (input.phone && !/^01\d{9}$/.test(input.phone.replace(/\D/g, ""))) {
    return { ok: false, error: "ফোন নম্বর 01XXXXXXXXX ফরম্যাটে দিন।" };
  }

  const role = await prisma.role.findUnique({ where: { id: input.roleId } });
  if (!role) return { ok: false, error: "রোল নির্বাচন করুন।" };

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return { ok: false, error: "এই ইমেইলে স্টাফ আগেই আছে।" };

  let supabaseUserId: string | null = null;
  let tempPassword: string | undefined = input.password?.trim() || undefined;

  if (isSupabaseAdminConfigured()) {
    const admin = getSupabaseAdminClient();
    if (admin) {
      // generate a strong temp password when none supplied
      if (!tempPassword) {
        tempPassword = `Kb-${Math.random().toString(36).slice(2, 8)}-${Math.random().toString(36).toUpperCase().slice(2, 8)}!${Math.floor(Math.random() * 90 + 10)}`;
      }
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password: tempPassword,
        email_confirm: true,
        user_metadata: { full_name: input.name.trim(), role: role.name },
      });
      if (error) {
        if (!error.message.toLowerCase().includes("already been registered")) {
          return { ok: false, error: `Supabase Auth: ${error.message}` };
        }
        const { data: list } = await admin.auth.admin.listUsers({ perPage: 500 });
        supabaseUserId = list?.users?.find((u) => u.email?.toLowerCase() === email)?.id ?? null;
      } else {
        supabaseUserId = data.user?.id ?? null;
      }
    }
  }

  await prisma.user.create({
    data: {
      name: input.name.trim(),
      email,
      phone: input.phone?.replace(/\D/g, "") || null,
      roleId: role.id,
      isActive: true,
      supabaseUserId,
    },
  });

  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "STAFF_CREATE",
    module: "users",
    description: `স্টাফ ${input.name.trim()} (${email}) তৈরি — রোল ${role.name}`,
    metadata: { email, roleId: role.id, supabaseLinked: Boolean(supabaseUserId) },
    ipAddress,
    userAgent,
  });

  revalidatePath("/admin/users");
  return {
    ok: true,
    message: supabaseUserId
      ? "স্টাফ তৈরি হয়েছে — Supabase Auth অ্যাকাউন্টও তৈরি হয়েছে।"
      : "স্টাফ তৈরি হয়েছে (DB-only — Supabase service key কনফিগার থাকলে অ্যাকাউন্ট লিংক হবে)।",
    tempPassword,
  };
}

export async function updateStaffAction(input: {
  id: string;
  name?: string;
  phone?: string;
  roleId?: string;
  isActive?: boolean;
}): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "users.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই।" };
  }

  const target = await prisma.user.findUnique({ where: { id: input.id }, include: { role: true } });
  if (!target) return { ok: false, error: "স্টাফ পাওয়া যায়নি।" };

  const deactivating = input.isActive === false && target.isActive;
  if (deactivating && target.id === staff.id) {
    return { ok: false, error: "নিজেকে ডিঅ্যাক্টিভেট করা যাবে না।" };
  }
  if (input.roleId && target.role.name === "SUPER_ADMIN" && target.id === staff.id) {
    return { ok: false, error: "নিজের রোল পরিবর্তন করা যাবে না।" };
  }

  await prisma.user.update({
    where: { id: input.id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() || target.name } : {}),
      ...(input.phone !== undefined ? { phone: input.phone.replace(/\D/g, "") || null } : {}),
      ...(input.roleId ? { roleId: input.roleId } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
  });

  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "STAFF_UPDATE",
    module: "users",
    description: `স্টাফ ${target.name} আপডেট${input.isActive !== undefined ? ` (${input.isActive ? "সক্রিয়" : "নিষ্ক্রিয়"})` : ""}`,
    metadata: { targetId: target.id, ...input },
    ipAddress,
    userAgent,
  });
  revalidatePath("/admin/users");
  return { ok: true, message: "স্টাফ আপডেট হয়েছে।" };
}

export async function deleteStaffAction(id: string): Promise<ActionResult> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "users.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই।" };
  }

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return { ok: false, error: "স্টাফ পাওয়া যায়নি।" };
  if (target.id === staff.id) return { ok: false, error: "নিজেকে ডিলিট করা যাবে না।" };
  if (target.supabaseUserId) {
    return { ok: false, error: "Supabase লিংকড অ্যাকাউন্ট ডিলিট হয় না — ডিঅ্যাক্টিভেট করুন।" };
  }

  await prisma.user.delete({ where: { id } });
  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "STAFF_DELETE",
    module: "users",
    description: `স্টাফ ${target.name} (${target.email}) ডিলিট`,
    ipAddress,
    userAgent,
  });
  revalidatePath("/admin/users");
  return { ok: true, message: "স্টাফ ডিলিট হয়েছে।" };
}

export async function resetStaffPasswordAction(id: string, newPassword?: string): Promise<ActionResult & { tempPassword?: string }> {
  if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
  const staff = await getStaffSession();
  if (!staff) return { ok: false, error: "সেশন শেষ — আবার লগইন করুন।" };
  try {
    requirePermission(staff, "users.manage");
  } catch {
    return { ok: false, error: "অনুমতি নেই।" };
  }

  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return { ok: false, error: "স্টাফ পাওয়া যায়নি।" };

  const adminClient = getSupabaseAdminClient();
  if (!adminClient || !target.supabaseUserId) {
    return {
      ok: false,
      error:
        "পাসওয়ার্ড রিসেট করতে Supabase service role key এবং Supabase-লিংকড অ্যাকাউন্ট দুটোই দরকার। Supabase কনসোল থেকে ম্যানুয়ালি রিসেট করুন।",
    };
  }

  const tempPassword = newPassword?.trim() || `Kb-${Math.random().toString(36).slice(2, 10)}!${Math.floor(Math.random() * 90 + 10)}`;
  const { error } = await adminClient.auth.admin.updateUserById(target.supabaseUserId, { password: tempPassword });
  if (error) return { ok: false, error: `Supabase: ${error.message}` };

  const { ipAddress, userAgent } = await getRequestContext();
  await logActivity({
    userId: staff.id,
    action: "STAFF_PASSWORD_RESET",
    module: "users",
    description: `স্টাফ ${target.name} পাসওয়ার্ড রিসেট`,
    ipAddress,
    userAgent,
  });
  revalidatePath("/admin/users");
  return { ok: true, message: "পাসওয়ার্ড রিসেট হয়েছে।", tempPassword };
}
