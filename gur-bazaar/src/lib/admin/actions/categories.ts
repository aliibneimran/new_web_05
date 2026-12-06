"use server";

import "server-only";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import {
  getStaffSession,
  hasPermission,
  requirePermission,
  PermissionDeniedError,
  logActivity,
} from "@/lib/auth/rbac";
import { categoryInputSchema } from "@/lib/validations/catalog";
import { deleteMedia } from "@/lib/supabase/storage";

export interface MutationResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  id?: string;
}

function toErrorResult(error: unknown, context: string): MutationResult {
  if (error instanceof PermissionDeniedError) {
    return { ok: false, error: "এই কাজের অনুমতি আপনার রোলে নেই।" };
  }
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return {
      ok: false,
      error: "এই স্লাগ আগে থেকেই ব্যবহার হচ্ছে — অন্য একটি স্লাগ দিন।",
    };
  }
  console.error(`[admin/${context}]`, error);
  return { ok: false, error: "সার্ভার সমস্যা হয়েছে — আবার চেষ্টা করুন।" };
}

/* ─────────────────────────────── save category ─────────────────────────────── */

export async function saveCategory(input: unknown): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) {
      return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি — .env.local সেটআপ করুন।" };
    }
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে — আবার লগইন করুন।" };
    requirePermission(staff, "products.write");

    const parsed = categoryInputSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".") || "form";
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return { ok: false, error: "ফর্মে কিছু ভুল আছে — চেক করুন।", fieldErrors };
    }
    const data = parsed.data;

    // Parent validation — two-level tree only (top-level → child)
    if (data.parentId) {
      if (data.parentId === data.id) {
        return { ok: false, fieldErrors: { parentId: "নিজেকে প্যারেন্ট করা যাবে না।" }, error: "ফর্মে কিছু ভুল আছে।" };
      }
      const parent = await prisma.category.findUnique({ where: { id: data.parentId } });
      if (!parent) {
        return { ok: false, fieldErrors: { parentId: "প্যারেন্ট ক্যাটাগরি পাওয়া যায়নি।" }, error: "ফর্মে কিছু ভুল আছে।" };
      }
      if (parent.parentId) {
        return {
          ok: false,
          fieldErrors: { parentId: "সাব-ক্যাটাগরির নিচে আরেকটি স্তর রাখা যাবে না (সর্বোচ্চ ২ স্তর)।" },
          error: "ফর্মে কিছু ভুল আছে।",
        };
      }
    }

    // Slug uniqueness (excluding self)
    const slugTaken = await prisma.category.findFirst({
      where: { slug: data.slug, ...(data.id ? { id: { not: data.id } } : {}) },
      select: { id: true },
    });
    if (slugTaken) {
      return { ok: false, fieldErrors: { slug: "এই স্লাগ আগে থেকেই আছে।" }, error: "ফর্মে কিছু ভুল আছে।" };
    }

    // Prevent deactivating a category that still has active children? (allowed — informational)
    let category;
    if (data.id) {
      category = await prisma.category.update({
        where: { id: data.id },
        data: {
          name: data.name,
          nameBn: data.nameBn,
          slug: data.slug,
          parentId: data.parentId,
          description: data.description,
          imageUrl: data.imageUrl,
          icon: data.icon,
          sortOrder: data.sortOrder,
          isActive: data.isActive,
          metaTitle: data.metaTitle,
          metaDescription: data.metaDescription,
        },
      });
      await logActivity({
        userId: staff.id,
        action: "CATEGORY_UPDATE",
        module: "catalog",
        description: `${staff.name} updated category ${data.name}`,
        metadata: { categoryId: category.id, slug: data.slug },
      });
    } else {
      category = await prisma.category.create({
        data: {
          name: data.name,
          nameBn: data.nameBn,
          slug: data.slug,
          parentId: data.parentId,
          description: data.description,
          imageUrl: data.imageUrl,
          icon: data.icon,
          sortOrder: data.sortOrder,
          isActive: data.isActive,
          metaTitle: data.metaTitle,
          metaDescription: data.metaDescription,
        },
      });
      await logActivity({
        userId: staff.id,
        action: "CATEGORY_CREATE",
        module: "catalog",
        description: `${staff.name} created category ${data.name}`,
        metadata: { categoryId: category.id, slug: data.slug },
      });
    }

    revalidatePath("/admin/categories");
    revalidatePath("/"); // storefront category nav
    return { ok: true, id: category.id };
  } catch (error) {
    return toErrorResult(error, "save-category");
  }
}

/* ────────────────────────────── delete category ────────────────────────────── */

export async function deleteCategory(id: string): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) {
      return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    }
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে — আবার লগইন করুন।" };
    requirePermission(staff, "products.write");

    const category = await prisma.category.findUnique({
      where: { id },
      include: { _count: { select: { children: true, products: true } } },
    });
    if (!category) return { ok: false, error: "ক্যাটাগরি খুঁজে পাওয়া যায়নি।" };

    if (category._count.children > 0) {
      return {
        ok: false,
        error: `প্রথমে এর সাব-ক্যাটাগরিগুলো মুছুন (${category._count.children}টি সাব-ক্যাটাগরি আছে)।`,
      };
    }
    if (category._count.products > 0) {
      return {
        ok: false,
        error: `এই ক্যাটাগরিতে ${category._count.products}টি পণ্য আছে — পণ্য সরিয়ে নিলে মুছতে পারবেন। বিকল্প: নিচের টগল দিয়ে নিষ্ক্রিয় করুন।`,
      };
    }

    await prisma.category.delete({ where: { id } });

    // Best-effort cleanup of the category image
    if (category.imageUrl) {
      try {
        await deleteMedia(category.imageUrl);
      } catch {
        // storage cleanup is non-fatal
      }
    }

    await logActivity({
      userId: staff.id,
      action: "CATEGORY_DELETE",
      module: "catalog",
      description: `${staff.name} deleted category ${category.name}`,
      metadata: { categoryId: id, slug: category.slug },
    });

    revalidatePath("/admin/categories");
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "delete-category");
  }
}

/* ────────────────────────────── taxonomy read ────────────────────────────── */

/**
 * Categories with children + product counts for the manager UI.
 * Exported as a server action so the client manager can refresh after mutations.
 */
export async function getCategoriesForManager(): Promise<
  MutationResult & {
    categories?: {
      id: string;
      parentId: string | null;
      name: string;
      nameBn: string | null;
      slug: string;
      description: string | null;
      imageUrl: string | null;
      icon: string | null;
      sortOrder: number;
      isActive: boolean;
      metaTitle: string | null;
      metaDescription: string | null;
      productCount: number;
      children: {
        id: string;
        name: string;
        nameBn: string | null;
        slug: string;
        imageUrl: string | null;
        sortOrder: number;
        isActive: boolean;
        productCount: number;
      }[];
    }[];
    canWrite?: boolean;
  }
> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    if (!hasPermission(staff, "products.read")) {
      return { ok: false, error: "এই পেজ দেখার অনুমতি নেই।" };
    }

    const categories = await prisma.category.findMany({
      orderBy: [{ sortOrder: "asc" }, { nameBn: "asc" }],
      include: {
        _count: { select: { products: true } },
      },
    });

    const byParent = new Map<string | null, typeof categories>();
    for (const c of categories) {
      const list = byParent.get(c.parentId) ?? [];
      list.push(c);
      byParent.set(c.parentId, list);
    }

    const mapChild = (c: (typeof categories)[number]) => ({
      id: c.id,
      parentId: c.parentId,
      name: c.name,
      nameBn: c.nameBn,
      slug: c.slug,
      imageUrl: c.imageUrl,
      sortOrder: c.sortOrder,
      isActive: c.isActive,
      productCount: c._count.products,
    });

    const parents = (byParent.get(null) ?? []).map((parent) => ({
      id: parent.id,
      parentId: null as string | null,
      name: parent.name,
      nameBn: parent.nameBn,
      slug: parent.slug,
      description: parent.description,
      imageUrl: parent.imageUrl,
      icon: parent.icon,
      sortOrder: parent.sortOrder,
      isActive: parent.isActive,
      metaTitle: parent.metaTitle,
      metaDescription: parent.metaDescription,
      productCount: parent._count.products,
      children: (byParent.get(parent.id) ?? []).map(mapChild),
    }));

    return { ok: true, categories: parents, canWrite: hasPermission(staff, "products.write") };
  } catch (error) {
    return toErrorResult(error, "get-categories");
  }
}
