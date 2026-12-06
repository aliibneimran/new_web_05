"use client";

import { useState } from "react";
import { ImageOff, Leaf } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Product image with a warm organic fallback placeholder (no external asset
 * needed in demo/first-run). Arbitrary admin-supplied URLs render via <img>
 * (any host) with lazy loading; Supabase Storage URLs remain the canonical source.
 */

const PLACEHOLDER_GRADIENTS = [
  "from-forest-100 via-cream-100 to-gold-100",
  "from-gold-100 via-cream-100 to-terracotta-100",
  "from-terracotta-100 via-cream-100 to-forest-100",
  "from-cream-100 via-gold-100 to-forest-100",
];

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

interface ProductImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  /** stable key (id/slug) that picks the placeholder gradient */
  seed?: string;
  iconClassName?: string;
}

export function ProductImage({ src, alt, className, seed = "kb", iconClassName }: ProductImageProps) {
  const [failed, setFailed] = useState(false);
  const gradient = PLACEHOLDER_GRADIENTS[hashString(seed) % PLACEHOLDER_GRADIENTS.length];

  if (!src || failed) {
    return (
      <div
        aria-label={alt}
        role="img"
        className={cn(
          "relative flex items-center justify-center bg-gradient-to-br",
          gradient,
          className
        )}
      >
        <Leaf className={cn("h-10 w-10 text-forest-600/40", iconClassName)} strokeWidth={1.5} />
        <span className="absolute bottom-1.5 right-2 text-[10px] font-medium text-forest-700/50">
          খাঁটি বাজার
        </span>
        <ImageOff className="absolute right-2 top-2 h-3.5 w-3.5 text-forest-700/30" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn("object-cover", className)}
    />
  );
}
