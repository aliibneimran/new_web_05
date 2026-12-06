"use client";

import { useEffect, useState } from "react";
import { Timer } from "lucide-react";

/**
 * Flash-sale live countdown — ticks every second toward the campaign `endsAt`.
 * Renders a neutral placeholder on first paint to avoid SSR/client hydration
 * mismatches, then goes live after mount.
 */

interface CountdownProps {
  endsAt: string;
  compact?: boolean;
}

function diffParts(target: number) {
  const total = Math.max(0, target - Date.now());
  const seconds = Math.floor(total / 1000);
  return {
    expired: total === 0,
    d: Math.floor(seconds / 86400),
    h: Math.floor((seconds % 86400) / 3600),
    m: Math.floor((seconds % 3600) / 60),
    s: seconds % 60,
  };
}

export function Countdown({ endsAt, compact = false }: CountdownProps) {
  const target = new Date(endsAt).getTime();
  // null until mounted → identical server & first-client render
  const [parts, setParts] = useState<ReturnType<typeof diffParts> | null>(null);

  useEffect(() => {
    setParts(diffParts(target));
    const timer = setInterval(() => setParts(diffParts(target)), 1000);
    return () => clearInterval(timer);
  }, [target]);

  if (parts === null) {
    return (
      <span className="inline-flex items-center gap-1.5" aria-label="অফার শেষ হতে বাকি সময়">
        <Timer className={compact ? "h-4 w-4 text-terracotta-600" : "h-4 w-4 sm:h-5 sm:w-5 text-terracotta-600"} />
        <span className="font-mono text-sm font-bold text-muted-foreground">--:--:--</span>
      </span>
    );
  }

  if (parts.expired) {
    return <span className="text-sm font-semibold text-muted-foreground">অফার শেষ হয়ে গেছে</span>;
  }

  const Cell = ({ value, label }: { value: number; label: string }) => (
    <span className="flex flex-col items-center">
      <span
        className={
          compact
            ? "min-w-9 rounded-md bg-forest-950 px-1.5 py-1 text-center font-mono text-sm font-bold text-gold-300"
            : "min-w-11 rounded-md bg-forest-950 px-2 py-1.5 text-center font-mono text-lg font-bold text-gold-300 sm:text-xl"
        }
      >
        {String(value).padStart(2, "0")}
      </span>
      {!compact && <span className="mt-1 text-[10px] font-medium text-muted-foreground">{label}</span>}
    </span>
  );

  return (
    <span className="inline-flex items-center gap-1.5" role="timer" aria-label="অফার শেষ হতে বাকি সময়">
      <Timer className={compact ? "h-4 w-4 text-terracotta-600" : "h-4 w-4 sm:h-5 sm:w-5 text-terracotta-600"} />
      <Cell value={parts.d} label="দিন" />
      <span className="font-bold text-terracotta-600">:</span>
      <Cell value={parts.h} label="ঘণ্টা" />
      <span className="font-bold text-terracotta-600">:</span>
      <Cell value={parts.m} label="মিনিট" />
      <span className="font-bold text-terracotta-600">:</span>
      <Cell value={parts.s} label="সেকেন্ড" />
    </span>
  );
}
