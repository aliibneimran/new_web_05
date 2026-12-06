"use client";

import { MessageCircle, PhoneCall } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Floating quick-contact actions — WhatsApp chat (pre-filled greeting) and
 * direct call. Always visible on the storefront for BD-style COD trust.
 */

interface FloatingActionsProps {
  hotline: string;
  whatsappNumber: string;
  className?: string;
}

export function FloatingActions({ hotline, whatsappNumber, className }: FloatingActionsProps) {
  const waHref = `https://wa.me/${whatsappNumber.replace(/^\+/, "")}?text=${encodeURIComponent(
    "আসসালামু আলাইকুম! আমি খাঁটি বাজার থেকে অর্ডার করতে চাই।"
  )}`;

  return (
    <div className={cn("fixed bottom-5 right-4 z-40 flex flex-col gap-2.5", className)}>
      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="WhatsApp এ মেসেজ করুন"
        className="group flex h-12 w-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lifted transition-transform hover:scale-105"
      >
        <MessageCircle className="h-6 w-6 fill-white" />
        <span className="pointer-events-none absolute right-14 whitespace-nowrap rounded-md bg-forest-950 px-2.5 py-1.5 text-xs font-semibold text-cream-100 opacity-0 shadow-md transition-opacity group-hover:opacity-100">
          WhatsApp এ অর্ডার করুন
        </span>
      </a>
      <a
        href={`tel:${hotline}`}
        aria-label={`কল করুন ${hotline}`}
        className="group flex h-12 w-12 items-center justify-center rounded-full bg-forest-700 text-white shadow-lifted transition-transform hover:scale-105"
      >
        <PhoneCall className="h-[1.4rem] w-[1.4rem]" />
        <span className="pointer-events-none absolute right-14 whitespace-nowrap rounded-md bg-forest-950 px-2.5 py-1.5 text-xs font-semibold text-cream-100 opacity-0 shadow-md transition-opacity group-hover:opacity-100">
          কল করুন {hotline}
        </span>
      </a>
    </div>
  );
}
