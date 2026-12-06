import { NextResponse, type NextRequest } from "next/server";

import { searchProducts } from "@/lib/storefront/queries";

/**
 * GET /api/search?q=<query>&limit=<n>
 * Header live-search endpoint — returns lightweight product cards.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").slice(0, 80);
  const limit = Math.min(Number(searchParams.get("limit") ?? 6) || 6, 12);

  if (!q.trim()) return NextResponse.json({ products: [] });

  const products = await searchProducts(q, limit);
  return NextResponse.json({
    products: products.map((p) => ({
      id: p.id,
      slug: p.slug,
      nameBn: p.nameBn,
      categoryName: p.categoryName,
      regularPrice: p.regularPrice,
      salePrice: p.salePrice,
      imageUrl: p.imageUrl,
      totalStock: p.totalStock,
    })),
  });
}
