import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";

import { getProductsForManager } from "@/lib/admin/actions/products";
import { getCatalogFormOptions } from "@/lib/admin/queries";
import { Button } from "@/components/ui/button";
import { ProductsTable } from "@/components/admin/products-table";

export const metadata: Metadata = { title: "পণ্য ম্যানেজমেন্ট" };
export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ q?: string; category?: string; status?: string; page?: string }>;
}

export default async function AdminProductsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const [list, options] = await Promise.all([
    getProductsForManager({
      q: params.q,
      categoryId: params.category,
      status: params.status,
      page: Number(params.page ?? 1) || 1,
    }),
    getCatalogFormOptions(),
  ]);

  if (!list.ok || !list.rows) {
    return (
      <div className="rounded-xl border border-terracotta-200 bg-terracotta-50 p-6 text-sm text-terracotta-800">
        {list.error ?? "ডেটা লোড করা যায়নি।"}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold sm:text-xl">পণ্য ম্যানেজমেন্ট</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {list.total ?? 0}টি পণ্য — ইমেজ, ভ্যারিয়েন্ট ম্যাট্রিক্স ও ল্যান্ডিং কনটেন্টসহ সম্পূর্ণ ব্যবস্থাপনা।
          </p>
        </div>
        {list.canWrite && (
          <Button asChild>
            <Link href="/admin/products/new">
              <Plus className="h-4 w-4" />
              নতুন পণ্য
            </Link>
          </Button>
        )}
      </div>

      <ProductsTable
        rows={list.rows}
        total={list.total ?? 0}
        pageCount={list.pageCount ?? 1}
        page={Number(params.page ?? 1) || 1}
        categories={options.categories}
        canWrite={Boolean(list.canWrite)}
        currentFilters={{
          q: params.q ?? "",
          category: params.category ?? "",
          status: params.status ?? "all",
        }}
      />
    </div>
  );
}
