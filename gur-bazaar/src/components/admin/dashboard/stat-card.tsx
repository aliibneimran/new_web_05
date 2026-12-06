import Link from "next/link";
import { TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface StatCardProps {
  title: string;
  titleBn: string;
  value: string;
  sub?: string;
  icon: LucideIcon;
  href?: string;
  trend?: { value: string; up: boolean; label: string };
  tone?: "forest" | "gold" | "terracotta" | "blue";
}

const TONE_CLASSES = {
  forest: "bg-forest-100 text-forest-700",
  gold: "bg-gold-100 text-gold-700",
  terracotta: "bg-terracotta-100 text-terracotta-700",
  blue: "bg-blue-100 text-blue-700",
} as const;

/** KPI card for the admin overview — live Prisma aggregates. */
export function StatCard({ title, titleBn, value, sub, icon: Icon, href, trend, tone = "forest" }: StatCardProps) {
  const body = (
    <Card className="h-full border-cream-200 shadow-soft transition-shadow hover:shadow-lifted">
      <CardContent className="flex items-start gap-3 p-4 sm:p-5">
        <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", TONE_CLASSES[tone])}>
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted-foreground sm:text-[13px]">
            {titleBn}
            {title && <span className="ml-1 hidden text-[11px] opacity-70 lg:inline">· {title}</span>}
          </p>
          <p className="mt-1 truncate text-xl font-bold tracking-tight sm:text-2xl" title={value}>
            {value}
          </p>
          <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
            {trend && (
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 font-semibold",
                  trend.up ? "text-forest-600" : "text-terracotta-600"
                )}
              >
                {trend.up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                {trend.value}
              </span>
            )}
            {sub && <span className="truncate">{sub}</span>}
          </div>
        </div>
      </CardContent>
    </Card>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full">
        {body}
      </Link>
    );
  }
  return body;
}
