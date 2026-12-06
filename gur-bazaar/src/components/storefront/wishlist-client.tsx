"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Heart, ShoppingBag } from "lucide-react";

import { ProductCard, ProductCardSkeleton } from "@/components/storefront/product-card";
import { SectionHeading } from "@/components/storefront/section-heading";
import { Button } from "@/components/ui/button";
import { useWishlistStore, type WishlistItem } from "@/lib/store/wishlist";
import { useMounted } from "@/lib/store/hooks";
import type { StoreProductCard } from "@/lib/storefront/types";

/**
 * /wishlist — guest wishlist persisted in localStorage, resolved to full
 * product cards via /api/wishlist (works identically in DB & demo modes).
 */

interface WishlistApiProduct extends StoreProductCard {
  id: string;
}

export function WishlistClient() {
  const mounted = useMounted();
  const items = useWishlistStore((s) => s.items);
  const [products, setProducts] = useState<WishlistApiProduct[] | null>(null);
  const [loading, setLoading] = useState(false);

  const ids = items.map((i) => i.productId).join(",");

  useEffect(() => {
    if (!mounted) return;
    const idList = ids ? ids.split(",") : [];
    if (idList.length === 0) {
      setProducts([]);
      return;
    }
    setLoading(true);
    fetch("/api/wishlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: idList }),
    })
      .then((res) => res.json())
      .then((data: { products: WishlistApiProduct[] }) => setProducts(data.products ?? []))
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  }, [ids, mounted]);

  if (!mounted) return null;

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed border-cream-300 bg-cream-50/50 py-20 text-center">
        <span className="flex h-20 w-20 items-center justify-center rounded-full bg-terracotta-50">
          <Heart className="h-9 w-9 text-terracotta-300" />
        </span>
        <div>
          <p className="text-base font-bold">উইশলিস্ট এখনো খালি</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            পণ্যের কার্ডে হার্ট আইকনে ক্লিক করে পরে কেনার জন্য সেভ করে রাখুন
          </p>
        </div>
        <Button asChild className="bg-forest-700 hover:bg-forest-800">
          <Link href="/shop">
            <ShoppingBag className="h-4 w-4" />
            পণ্য দেখুন
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">{items.length} টি পণ্য সেভ করা আছে</p>
      {loading && products === null ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {items.slice(0, 8).map((i) => (
            <ProductCardSkeleton key={i.productId} />
          ))}
        </div>
      ) : products && products.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-cream-300 bg-cream-50/50 p-8 text-center text-sm text-muted-foreground">
          সেভ করা পণ্যগুলো এখন পাওয়া যাচ্ছে না — হয়তো স্টক শেষ বা সরিয়ে ফেলা হয়েছে।
        </p>
      )}
    </div>
  );
}
