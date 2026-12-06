import { Star } from "lucide-react";

import { cn } from "@/lib/utils";

interface RatingStarsProps {
  rating: number;
  count?: number;
  size?: "sm" | "md";
  showCount?: boolean;
  className?: string;
}

export function RatingStars({ rating, count, size = "sm", showCount = true, className }: RatingStarsProps) {
  const dimension = size === "sm" ? "h-3.5 w-3.5" : "h-[1.15rem] w-[1.15rem]";
  const rounded = Math.round(rating * 2) / 2; // nearest half
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <span className="inline-flex items-center gap-0.5" aria-label={`রেটিং ${rating}/৫`}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            className={cn(
              dimension,
              i <= rounded
                ? "fill-gold-400 text-gold-500"
                : i - 0.5 === rounded
                  ? "fill-gold-200 text-gold-400"
                  : "fill-cream-200 text-cream-300"
            )}
          />
        ))}
      </span>
      {showCount && count !== undefined && count > 0 && (
        <span className="text-xs text-muted-foreground">({count})</span>
      )}
      {showCount && count === 0 && (
        <span className="text-xs text-muted-foreground">নতুন</span>
      )}
    </span>
  );
}
