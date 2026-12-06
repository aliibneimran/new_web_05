"use client";

import Link from "next/link";
import { Heart, ShoppingCart, Zap } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ProductImage } from "@/components/storefront/product-image";
import { RatingStars } from "@/components/storefront/rating-stars";
import { useCartStore } from "@/lib/store/cart";
import { useWishlistStore } from "@/lib/store/wishlist";
import { useMounted } from "@/lib/store/hooks";
import { discountPercent, formatBDT } from "@/lib/format";
import type { StoreProductCard } from "@/lib/storefront/types";
import { cn } from "@/lib/utils";

/**
 * Product card — Bangla-first commerce card with the signature dual CTA:
 *   • "কার্টে যোগ করুন" → adds the default variant (or simple product) to the
 *     Zustand cart and opens the slide-over Cart Drawer.
 *   • "অর্ডার করুন"     → navigates to /product/[slug]#instant-checkout, the
 *     embedded Instant Order Form at the bottom of the product page.
 * There is intentionally NO /checkout page in this platform.
 */

export function ProductCard({ product, className }: { product: StoreProductCard; className?: string }) {
  const mounted = useMounted();
  const addItem = useCartStore((s) => s.addItem);
  const openCart = useCartStore((s) => s.openCart);

  const wishlistItems = useWishlistStore((s) => s.items);
  const toggleWishlist = useWishlistStore((s) => s.toggle);
  const inWishlist = mounted && wishlistItems.some((i) => i.productId === product.id);

  const discount = discountPercent(product.regularPrice, product.salePrice);
  const unitPrice = product.salePrice && product.salePrice > 0 ? product.salePrice : product.regularPrice;
  const outOfStock = product.totalStock <= 0;
  const lowStock = !outOfStock && product.totalStock <= 5;

  const handleAddToCart = () => {
    if (product.type === "VARIABLE" && product.defaultVariant) {
      const result = addItem({
        productId: product.id,
        variantId: product.defaultVariant.id,
        slug: product.slug,
        name: product.nameBn,
        variantTitle: product.defaultVariant.title,
        sku: product.defaultVariant.sku,
        unitPrice: product.defaultVariant.unitPrice,
        regularPrice: product.defaultVariant.regularPrice,
        imageUrl: product.defaultVariant.imageUrl ?? product.imageUrl,
        maxStock: product.defaultVariant.maxStock,
        quantity: 1,
      });
      if (!result.ok) {
        toast.error(result.reason ?? "কার্টে যোগ করা যায়নি।");
        return;
      }
    } else if (product.type === "SIMPLE") {
      const result = addItem({
        productId: product.id,
        variantId: null,
        slug: product.slug,
        name: product.nameBn,
        variantTitle: null,
        sku: null,
        unitPrice,
        regularPrice: product.regularPrice,
        imageUrl: product.imageUrl,
        maxStock: product.totalStock,
        quantity: 1,
      });
      if (!result.ok) {
        toast.error(result.reason ?? "কার্টে যোগ করা যায়নি।");
        return;
      }
    } else {
      return;
    }
    toast.success("কার্টে যোগ হয়েছে", {
      description: `${product.nameBn} · ${formatBDT(unitPrice)}`,
    });
    openCart("cart");
  };

  const handleWishlist = () => {
    toggleWishlist({
      productId: product.id,
      slug: product.slug,
      name: product.nameBn,
      imageUrl: product.imageUrl,
      regularPrice: product.regularPrice,
      salePrice: product.salePrice,
      categoryName: product.categoryName,
    });
    toast.success(inWishlist ? "উইশলিস্ট থেকে সরানো হয়েছে" : "উইশলিস্টে যোগ হয়েছে");
  };

  return (
    <div
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border border-cream-200 bg-card shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lifted",
        className
      )}
    >
      {/* Image */}
      <Link
        href={`/product/${product.slug}`}
        className="relative block aspect-square overflow-hidden bg-cream-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={product.nameBn}
      >
        <ProductImage
          src={product.imageUrl}
          alt={product.imageAlt ?? product.nameBn}
          seed={product.id}
          className="h-full w-full transition-transform duration-300 group-hover:scale-105"
        />
        {/* badges */}
        <div className="absolute left-2 top-2 flex flex-col gap-1.5">
          {discount > 0 && (
            <span className="rounded-md bg-terracotta-600 px-2 py-0.5 text-xs font-bold text-white shadow-sm">
              -{discount}%
            </span>
          )}
          {product.isBestSeller && (
            <span className="rounded-md bg-gold-sheen px-2 py-0.5 text-xs font-bold text-forest-900 shadow-sm">
              বেস্ট সেলার
            </span>
          )}
        </div>
        {outOfStock && (
          <div className="absolute inset-0 flex items-center justify-center bg-cream-50/70 backdrop-blur-[1px]">
            <span className="rounded-md bg-forest-900/85 px-3 py-1.5 text-sm font-semibold text-cream-50">
              স্টক আউট
            </span>
          </div>
        )}
      </Link>

      {/* Wishlist toggle */}
      <button
        type="button"
        onClick={handleWishlist}
        aria-label={inWishlist ? "উইশলিস্ট থেকে সরান" : "উইশলিস্টে যোগ করুন"}
        className="absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-cream-200 bg-card/90 shadow-sm transition-colors hover:bg-terracotta-50"
      >
        <Heart className={cn("h-4 w-4 transition-colors", inWishlist ? "fill-terracotta-500 text-terracotta-600" : "text-muted-foreground")} />
      </button>

      {/* Content */}
      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
        <span className="text-[11px] font-medium uppercase tracking-wide text-terracotta-700">
          {product.categoryName}
        </span>
        <Link
          href={`/product/${product.slug}`}
          className="line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug text-foreground transition-colors hover:text-forest-700 sm:text-base"
        >
          {product.nameBn}
        </Link>

        <div className="flex items-center justify-between gap-2">
          <RatingStars rating={product.ratingAvg} count={product.ratingCount} />
          {product.soldCount > 0 && (
            <span className="text-[11px] text-muted-foreground">{product.soldCount}+ বিক্রি</span>
          )}
        </div>

        <div className="mt-auto flex flex-wrap items-baseline gap-x-2">
          <span className="text-lg font-bold text-forest-800">{formatBDT(unitPrice)}</span>
          {discount > 0 && (
            <span className="text-sm text-muted-foreground line-through">{formatBDT(product.regularPrice)}</span>
          )}
          <span className="text-xs text-muted-foreground">/ {product.unit}</span>
        </div>

        {lowStock && (
          <span className="text-[11px] font-medium text-terracotta-700">
            দ্রুত অর্ডার করুন — স্টকে মাত্র {product.totalStock} পিস!
          </span>
        )}

        {/* Dual CTA */}
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button
            type="button"
            size="sm"
            disabled={outOfStock}
            onClick={handleAddToCart}
            className="h-9 gap-1.5 bg-forest-700 px-2 text-xs font-semibold hover:bg-forest-800 sm:text-sm"
          >
            <ShoppingCart className="h-4 w-4 shrink-0" />
            কার্টে যোগ করুন
          </Button>
          <Button
            asChild
            size="sm"
            variant="outline"
            disabled={outOfStock}
            className={cn(
              "h-9 gap-1.5 border-terracotta-300 px-2 text-xs font-semibold text-terracotta-700 hover:bg-terracotta-50 hover:text-terracotta-800 sm:text-sm",
              outOfStock && "pointer-events-none"
            )}
          >
            <Link href={`/product/${product.slug}#instant-checkout`}>
              <Zap className="h-4 w-4 shrink-0" />
              অর্ডার করুন
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Compact card skeleton for Suspense/loading states. */
export function ProductCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-cream-200 bg-card">
      <div className="aspect-square animate-pulse bg-cream-200/60" />
      <div className="flex flex-col gap-2 p-4">
        <div className="h-3 w-1/3 animate-pulse rounded bg-cream-200" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-cream-200" />
        <div className="h-5 w-1/2 animate-pulse rounded bg-cream-200" />
        <div className="mt-2 grid grid-cols-2 gap-2">
          <div className="h-9 animate-pulse rounded-md bg-cream-200" />
          <div className="h-9 animate-pulse rounded-md bg-cream-200" />
        </div>
      </div>
    </div>
  );
}
