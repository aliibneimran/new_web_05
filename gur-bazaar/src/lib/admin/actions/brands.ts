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
import { brandInputSchema } from "@/lib/validations/catalog";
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
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    return { ok: false, error: "এই স্লাগ আগে থেকেই ব্যবহার হচ্ছে — অন্য একটি স্লাগ দিন।" };
  }
  console.error(`[admin/${context}]`, error);
  return { ok: false, error: "সার্ভার সমস্যা হয়েছে — আবার চেষ্টা করুন।" };
}

/* ──────────────────────────────── save brand ─────────────────────────────── */

export async function saveBrand(input: unknown): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) {
      return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি — .env.local সেটআপ করুন।" };
    }
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে — আবার লগইন করুন।" };
    requirePermission(staff, "products.write");

    const parsed = brandInputSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path.join(".") || "form";
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      return { ok: false, error: "ফর্মে কিছু ভুল আছে — চেক করুন।", fieldErrors };
    }
    const data = parsed.data;

    const slugTaken = await prisma.brand.findFirst({
      where: { slug: data.slug, ...(data.id ? { id: { not: data.id } } : {}) },
      select: { id: true },
    });
    if (slugTaken) {
      return { ok: false, fieldErrors: { slug: "এই স্লাগ আগে থেকেই আছে।" }, error: "ফর্মে কিছু ভুল আছে।" };
    }

    let brand;
    if (data.id) {
      brand = await prisma.brand.update({
        where: { id: data.id },
        data: {
          name: data.name,
          nameBn: data.nameBn,
          slug: data.slug,
          description: data.description,
          logoUrl: data.logoUrl,
          website: data.website,
          isActive: data.isActive,
        },
      });
      await logActivity({
        userId: staff.id,
        action: "BRAND_UPDATE",
        module: "catalog",
        description: `${staff.name} updated brand ${data.name}`,
        metadata: { brandId: brand.id, slug: data.slug },
      });
    } else {
      brand = await prisma.brand.create({
        data: {
          name: data.name,
          nameBn: data.nameBn,
          slug: data.slug,
          description: data.description,
          logoUrl: data.logoUrl,
          website: data.website,
          isActive: data.isActive,
        },
      });
      await logActivity({
        userId: staff.id,
        action: "BRAND_CREATE",
        module: "catalog",
        description: `${staff.name} created brand ${data.name}`,
        metadata: { brandId: brand.id, slug: data.slug },
      });
    }

    revalidatePath("/admin/brands");
    revalidatePath("/");
    return { ok: true, id: brand.id };
  } catch (error) {
    return toErrorResult(error, "save-brand");
  }
}

/* ─────────────────────────────── delete brand ────────────────────────────── */

export async function deleteBrand(id: string): Promise<MutationResult> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে — আবার লগইন করুন।" };
    requirePermission(staff, "products.write");

    const brand = await prisma.brand.findUnique({
      where: { id },
      include: { _count: { select: { products: true } } },
    });
    if (!brand) return { ok: false, error: "ব্র্যান্ড খুঁজে পাওয়া যায়নি।" };

    if (brand._count.products > 0) {
      return {
        ok: false,
        error: `এই ব্র্যান্ডে ${brand._count.products}টি পণ্য আছে — পণ্য সরিয়ে নিলে মুছতে পারবেন। বিকল্প: নিষ্ক্রিয় (inactive) করে দিন।`,
      };
    }

    await prisma.brand.delete({ where: { id } });

    if (brand.logoUrl) {
      try {
        await deleteMedia(brand.logoUrl);
      } catch {
        // storage cleanup is non-fatal
      }
    }

    await logActivity({
      userId: staff.id,
      action: "BRAND_DELETE",
      module: "catalog",
      description: `${staff.name} deleted brand ${brand.name}`,
      metadata: { brandId: id, slug: brand.slug },
    });

    revalidatePath("/admin/brands");
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "delete-brand");
  }
}

/* ──────────────────────────────── read brands ────────────────────────────── */

export interface BrandManagerRow {
  id: string;
  name: string;
  nameBn: string | null;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  website: string | null;
  isActive: boolean;
  productCount: number;
}

export async function getBrandsForManager(): Promise<
  MutationResult & { brands?: BrandManagerRow[]; canWrite?: boolean }
> {
  try {
    if (!isDatabaseConfigured()) return { ok: false, error: "ডেটাবেজ কনফিগার করা হয়নি।" };
    const staff = await getStaffSession();
    if (!staff) return { ok: false, error: "সেশন শেষ হয়ে গেছে।" };
    if (!hasPermission(staff, "products.read")) return { ok: false, error: "এই পেজ দেখার অনুমতি নেই।" };

    const brands = await prisma.brand.findMany({
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
      include: { _count: { select: { products: true } } },
    });

    return {
      ok: true,
      brands: brands.map((b) => ({
        id: b.id,
        name: b.name,
        nameBn: b.nameBn,
        slug: b.slug,
        description: b.description,
        logoUrl: b.logoUrl,
        website: b.website,
        isActive: b.isActive,
        productCount: b._count.products,
      })),
      canWrite: hasPermission(staff, "products.write"),
    };
  } catch (error) {
    return toErrorResult(error, "get-brands");
  }
}
