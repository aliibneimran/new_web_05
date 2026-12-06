import Link from "next/link";
import { Suspense } from "react";
import { PackageOpen, SearchX } from "lucide-react";

import { ProductCard } from "@/components/storefront/product-card";
import { ActiveFilterChips, ShopFilters, ShopSortSelect } from "@/components/storefront/shop-filters";
import {
  getShopFacets,
  getShopProducts,
  type ShopFilters as ShopFiltersParams,
} from "@/lib/storefront/queries";

/**
 * Shared shop listing view — URL-synced filters sidebar, sort select, product
 * grid and pagination. Used by both /shop and /category/[slug].
 *
 * Filters/sort/page all live in the querystring so results are shareable and
 * SSR-rendered.
 */

interface ShopViewProps {
  searchParams: Record<string, string | string[] | undefined>;
  /** when rendered on /category/[slug], lock the category facet */
  lockedCategory?: string;
}

function first(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value ?? undefined;
}

export async function ShopView({ searchParams, lockedCategory }: ShopViewProps) {
  const q = first(searchParams.q);
  const category = lockedCategory ?? first(searchParams.category);
  const brand = first(searchParams.brand);
  const min = first(searchParams.min);
  const max = first(searchParams.max);
  const sort = first(searchParams.sort);
  const page = Number(first(searchParams.page) ?? 1) || 1;

  const attributes: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(searchParams)) {
    if (key.startsWith("attr-")) {
      const slug = key.slice(5);
      const raw = Array.isArray(value) ? value.join(",") : value ?? "";
      const values = raw.split(",").filter(Boolean);
      if (values.length > 0) attributes[slug] = values;
    }
  }

  const filters: ShopFiltersParams = {
    q,
    categorySlug: category,
    brandSlug: brand,
    minPrice: min !== undefined && Number(min) > 0 ? Number(min) : undefined,
    maxPrice: max !== undefined && Number(max) > 0 ? Number(max) : undefined,
    attributes: Object.keys(attributes).length > 0 ? attributes : undefined,
    sort: (sort as ShopFiltersParams["sort"]) ?? "new",
    page,
  };

  const [facets, result] = await Promise.all([getShopFacets(), getShopProducts(filters)]);

  /* pagination URLs preserve every active filter */
  const pageHref = (targetPage: number) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (!lockedCategory && category) params.set("category", category);
    if (brand) params.set("brand", brand);
    if (min) params.set("min", min);
    if (max) params.set("max", max);
    if (sort && sort !== "new") params.set("sort", sort);
    for (const [slug, values] of Object.entries(attributes)) params.set(`attr-${slug}`, values.join(","));
    if (targetPage > 1) params.set("page", String(targetPage));
    const base = lockedCategory ? `/category/${lockedCategory}` : "/shop";
    return `${base}?${params.toString()}`;
  };

  const start = (result.page - 1) * result.pageSize + 1;
  const end = Math.min(result.page * result.pageSize, result.total);

  return (
    <div className="container py-6 sm:py-10">
      {/* toolbar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Suspense fallback={null}>
            <ShopFilters facets={facets} lockedCategory={lockedCategory} />
          </Suspense>
          <p className="text-sm text-muted-foreground">
            {result.total > 0
              ? `${result.total} টি পণ্য পাওয়া গেছে (${start}–${end} দেখানো হচ্ছে)`
              : "কোনো পণ্য পাওয়া যায়নি"}
          </p>
        </div>
        <Suspense fallback={null}>
          <ShopSortSelect lockedCategory={lockedCategory} />
        </Suspense>
      </div>

      <Suspense fallback={null}>
        <ActiveFilterChips lockedCategory={lockedCategory} />
      </Suspense>

      {result.products.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-cream-300 bg-cream-50/50 py-16 text-center">
          {q ? <SearchX className="h-12 w-12 text-cream-400" /> : <PackageOpen className="h-12 w-12 text-cream-400" />}
          <div>
            <p className="text-base font-bold">
              {q ? `"${q}" এর জন্য কোনো পণ্য পাওয়া যায়নি` : "এই ফিল্টারে কোনো পণ্য পাওয়া যায়নি"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন</p>
          </div>
          <Link
            href={lockedCategory ? `/category/${lockedCategory}` : "/shop"}
            className="rounded-md bg-forest-700 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-800"
          >
            সব পণ্য দেখুন
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {result.products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}

      {/* pagination */}
      {result.totalPages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-1.5" aria-label="পেজিনেশন">
          {result.page > 1 && (
            <Link
              href={pageHref(result.page - 1)}
              className="rounded-md border border-cream-200 bg-card px-3 py-2 text-sm font-semibold hover:bg-cream-100"
            >
              ← আগের
            </Link>
          )}
          {Array.from({ length: result.totalPages }, (_, i) => i + 1)
            .filter((p) => p === 1 || p === result.totalPages || Math.abs(p - result.page) <= 1)
            .map((p, idx, arr) => (
              <span key={p} className="flex items-center gap-1.5">
                {idx > 0 && arr[idx - 1] !== p - 1 && <span className="text-muted-foreground">…</span>}
                <Link
                  href={pageHref(p)}
                  aria-current={p === result.page ? "page" : undefined}
                  className={
                    p === result.page
                      ? "rounded-md bg-forest-700 px-3.5 py-2 text-sm font-bold text-white"
                      : "rounded-md border border-cream-200 bg-card px-3.5 py-2 text-sm font-semibold hover:bg-cream-100"
                  }
                >
                  {p}
                </Link>
              </span>
            ))}
          {result.page < result.totalPages && (
            <Link
              href={pageHref(result.page + 1)}
              className="rounded-md border border-cream-200 bg-card px-3 py-2 text-sm font-semibold hover:bg-cream-100"
            >
              পরের →
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
