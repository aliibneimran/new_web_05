import { Leaf } from "lucide-react";
import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  variant?: "light" | "dark";
  size?: "sm" | "md" | "lg";
  showEnglish?: boolean;
}

/** Khati Bazar brand mark — leaf-sprout in a forest-green rounded square. */
export function Logo({ className, variant = "dark", size = "md", showEnglish = true }: LogoProps) {
  const boxSizes = { sm: "h-8 w-8", md: "h-10 w-10", lg: "h-12 w-12" } as const;
  const iconSizes = { sm: "h-4 w-4", md: "h-5 w-5", lg: "h-6 w-6" } as const;
  const textSizes = { sm: "text-base", md: "text-lg", lg: "text-xl" } as const;

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "flex shrink-0 items-center justify-center rounded-xl bg-forest-700 shadow-soft ring-1 ring-forest-900/20",
          boxSizes[size]
        )}
      >
        <Leaf className={cn(iconSizes[size], "text-gold-300")} strokeWidth={2.2} />
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-bold tracking-tight",
            textSizes[size],
            variant === "dark" ? "text-foreground" : "text-cream-50"
          )}
        >
          খাঁটি বাজার
        </span>
        {showEnglish && (
          <span
            className={cn(
              "mt-1 text-[11px] font-medium uppercase tracking-[0.18em]",
              variant === "dark" ? "text-muted-foreground" : "text-cream-300"
            )}
          >
            Khati Bazar
          </span>
        )}
      </span>
    </span>
  );
}
