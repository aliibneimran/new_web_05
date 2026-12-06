"use client";

import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { ProductCard } from "@/components/storefront/product-card";
import type { StoreProductCard } from "@/lib/storefront/types";

/**
 * Horizontal scrollable product row (carousel) with arrow controls — used for
 * category-wise sections on the home page.
 */

export function ProductRow({ products }: { products: StoreProductCard[] }) {
  const scroller = useRef<HTMLDivElement>(null);

  const scrollBy = (dir: 1 | -1) => {
    scroller.current?.scrollBy({ left: dir * 320, behavior: "smooth" });
  };

  return (
    <div className="relative">
      <div
        ref={scroller}
        className="scrollbar-thin flex snap-x gap-4 overflow-x-auto scroll-smooth pb-2"
      >
        {products.map((p) => (
          <ProductCard
            key={p.id}
            product={p}
            className="w-[240px] shrink-0 snap-start sm:w-[264px]"
          />
        ))}
      </div>

      {products.length > 4 && (
        <>
          <button
            type="button"
            onClick={() => scrollBy(-1)}
            aria-label="আগের পণ্য"
            className="absolute -left-3 top-[38%] z-10 hidden h-9 w-9 items-center justify-center rounded-full border border-cream-200 bg-card shadow-lifted transition hover:bg-cream-100 md:flex"
          >
            <ChevronLeft className="h-[1.15rem] w-[1.15rem]" />
          </button>
          <button
            type="button"
            onClick={() => scrollBy(1)}
            aria-label="পরের পণ্য"
            className="absolute -right-3 top-[38%] z-10 hidden h-9 w-9 items-center justify-center rounded-full border border-cream-200 bg-card shadow-lifted transition hover:bg-cream-100 md:flex"
          >
            <ChevronRight className="h-[1.15rem] w-[1.15rem]" />
          </button>
        </>
      )}
    </div>
  );
}
