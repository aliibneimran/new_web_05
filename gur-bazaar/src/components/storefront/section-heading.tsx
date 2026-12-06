import { cn } from "@/lib/utils";

interface SectionHeadingProps {
  title: string;
  subtitle?: string;
  align?: "left" | "center";
  action?: React.ReactNode;
  className?: string;
}

export function SectionHeading({ title, subtitle, align = "left", action, className }: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "mb-6 flex flex-wrap items-end justify-between gap-3",
        align === "center" && "flex-col items-center text-center",
        className
      )}
    >
      <div className={cn(align === "center" && "flex flex-col items-center")}>
        <h2 className="relative inline-flex flex-col text-xl font-bold sm:text-2xl">
          {title}
          <span className="mt-1 h-1 w-14 rounded-full bg-gradient-to-r from-forest-600 to-gold-400" aria-hidden />
        </h2>
        {subtitle && <p className="mt-2 max-w-xl text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
