import { NextResponse, type NextRequest } from "next/server";

import { getProductsByIds } from "@/lib/storefront/queries";

/**
 * POST /api/wishlist  { ids: string[] }
 * Resolves guest-wishlist product ids (localStorage) into product cards.
 */
export async function POST(request: NextRequest) {
  let ids: string[] = [];
  try {
    const body = (await request.json()) as { ids?: unknown };
    ids = Array.isArray(body.ids)
      ? body.ids.filter((v): v is string => typeof v === "string").slice(0, 60)
      : [];
  } catch {
    return NextResponse.json({ products: [] }, { status: 200 });
  }

  const products = await getProductsByIds(ids);
  return NextResponse.json({
    products: products.map((p) => ({
      id: p.id,
      slug: p.slug,
      nameBn: p.nameBn,
      categoryName: p.categoryName,
      regularPrice: p.regularPrice,
      salePrice: p.salePrice,
      imageUrl: p.imageUrl,
      imageAlt: p.imageAlt,
      totalStock: p.totalStock,
      ratingAvg: p.ratingAvg,
      ratingCount: p.ratingCount,
      soldCount: p.soldCount,
      type: p.type,
      unit: p.unit,
    })),
  });
}
