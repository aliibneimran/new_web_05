import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ShopView } from "@/components/storefront/shop-view";
import { getStoreCategories } from "@/lib/storefront/queries";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const categories = await getStoreCategories();
  const all = categories.flatMap((c) => [c, ...c.children]);
  const category = all.find((c) => c.slug === slug);
  if (!category) return { title: "ক্যাটাগরি" };
  return {
    title: `${category.nameBn} — অনলাইনে কিনুন`,
    description: category.description ?? `${category.nameBn} ক্যাটাগরির সব পণ্য`,
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, resolved] = await Promise.all([params, searchParams]);

  const categories = await getStoreCategories();
  const all = categories.flatMap((c) => [c, ...c.children]);
  const category = all.find((c) => c.slug === slug);
  if (!category) notFound();

  return (
    <>
      {/* category banner */}
      <div className="border-b border-cream-200 bg-hero-warm">
        <div className="container py-8 text-center sm:py-12">
          <p className="text-xs font-semibold uppercase tracking-widest text-terracotta-700">ক্যাটাগরি</p>
          <h1 className="mt-1.5 text-3xl font-bold sm:text-4xl">{category.nameBn}</h1>
          {category.description && (
            <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground sm:text-base">
              {category.description}
            </p>
          )}
        </div>
      </div>
      <Suspense fallback={null}>
        <ShopView searchParams={resolved} lockedCategory={slug} />
      </Suspense>
    </>
  );
}
