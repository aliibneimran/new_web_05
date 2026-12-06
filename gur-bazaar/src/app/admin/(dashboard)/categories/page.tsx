import type { Metadata } from "next";
import { getCategoriesForManager } from "@/lib/admin/actions/categories";
import { CategoryManager, type CategoryParentRow } from "@/components/admin/category-manager";

export const metadata: Metadata = { title: "ক্যাটাগরি ম্যানেজমেন্ট" };
export const dynamic = "force-dynamic";

export default async function AdminCategoriesPage() {
  const result = await getCategoriesForManager();

  if (!result.ok || !result.categories) {
    return (
      <div className="rounded-xl border border-terracotta-200 bg-terracotta-50 p-6 text-sm text-terracotta-800">
        {result.error ?? "ডেটা লোড করা যায়নি।"}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-bold sm:text-xl">ক্যাটাগরি ম্যানেজমেন্ট</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          পণ্যের শ্রেণিবিন্যাস — প্যারেন্ট ও সাব-ক্যাটাগরি, ইমেজ ও স্টোরফ্রন্ট নেভিগেশন অর্ডার।
        </p>
      </div>
      <CategoryManager
        initialCategories={result.categories as CategoryParentRow[]}
        canWrite={Boolean(result.canWrite)}
      />
    </div>
  );
}
