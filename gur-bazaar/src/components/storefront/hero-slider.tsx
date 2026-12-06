"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Sparkles, Star } from "lucide-react";

import { ProductImage } from "@/components/storefront/product-image";
import type { HeroBannerSlide } from "@/lib/storefront/types";
import { cn } from "@/lib/utils";

/**
 * Hero slider — auto-advancing banner carousel with arrows, dots and gradient
 * fallback slides (when no Banner rows exist yet). Supports DB-driven slides
 * with optional images from Supabase Storage.
 */

const SLIDE_GRADIENTS = [
  "bg-forest-deep",
  "bg-[linear-gradient(140deg,hsl(28_45%_26%)_0%,hsl(18_55%_35%)_60%,hsl(38_60%_30%)_100%)]",
  "bg-[linear-gradient(140deg,hsl(38_55%_28%)_0%,hsl(35_70%_40%)_55%,hsl(144_35%_20%)_100%)]",
];

export function HeroSlider({ slides }: { slides: HeroBannerSlide[] }) {
  const [index, setIndex] = useState(0);
  const count = slides.length;

  const go = useCallback((next: number) => setIndex(((next % count) + count) % count), [count]);

  useEffect(() => {
    if (count <= 1) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % count), 6000);
    return () => clearInterval(timer);
  }, [count]);

  if (count === 0) return null;

  return (
    <section className="relative overflow-hidden" aria-roledescription="carousel">
      <div className="relative h-[380px] sm:h-[440px] lg:h-[500px]">
        {slides.map((slide, i) => (
          <div
            key={`${slide.title}-${i}`}
            className={cn(
              "absolute inset-0 transition-opacity duration-700",
              i === index ? "opacity-100" : "pointer-events-none opacity-0"
            )}
            aria-hidden={i !== index}
          >
            {/* backdrop */}
            {slide.imageUrl ? (
              <ProductImage src={slide.imageUrl} alt={slide.title} seed={`hero-${i}`} className="h-full w-full" iconClassName="h-16 w-16" />
            ) : (
              <div className={cn("h-full w-full", SLIDE_GRADIENTS[i % SLIDE_GRADIENTS.length])}>
                {/* decorative glow */}
                <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-gold-400/20 blur-3xl" />
                <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-terracotta-500/20 blur-3xl" />
              </div>
            )}

            {/* content */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/25 to-black/10" />
            <div className="container absolute inset-0 flex flex-col justify-center">
              <div className="max-w-2xl text-cream-50">
                <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-gold-400/95 px-3 py-1 text-xs font-bold text-forest-950">
                  <Sparkles className="h-3.5 w-3.5" />
                  ১০০% খাঁটি · সরাসরি উৎপাদক থেকে
                </span>
                <h1 className="text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">
                  {slide.title}
                </h1>
                {slide.subtitle && (
                  <p className="mt-3 max-w-xl text-sm leading-relaxed text-cream-100/90 sm:text-base">
                    {slide.subtitle}
                  </p>
                )}
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href={slide.linkUrl ?? "/shop"}
                    className="inline-flex h-11 items-center gap-2 rounded-md bg-terracotta-600 px-6 text-sm font-bold shadow-lifted transition-colors hover:bg-terracotta-700"
                  >
                    {slide.ctaLabel}
                  </Link>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-cream-50/30 bg-cream-50/10 px-3 py-2 text-xs font-medium backdrop-blur">
                    <Star className="h-3.5 w-3.5 fill-gold-300 text-gold-300" />
                    ২০,০০০+ সন্তুষ্ট পরিবার
                  </span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* arrows */}
      {count > 1 && (
        <>
          <button
            type="button"
            onClick={() => go(index - 1)}
            aria-label="আগের স্লাইড"
            className="absolute left-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur transition hover:bg-black/55"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => go(index + 1)}
            aria-label="পরের স্লাইড"
            className="absolute right-3 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur transition hover:bg-black/55"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          {/* dots */}
          <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 gap-2">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => go(i)}
                aria-label={`স্লাইড ${i + 1}`}
                className={cn(
                  "h-2 rounded-full transition-all",
                  i === index ? "w-6 bg-gold-300" : "w-2 bg-cream-50/50 hover:bg-cream-50/80"
                )}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
