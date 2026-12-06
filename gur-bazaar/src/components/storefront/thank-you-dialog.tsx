"use client";

import Link from "next/link";
import { CheckCircle2, Printer, PackageSearch, PartyPopper } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatBDT } from "@/lib/format";
import type { PlaceOrderResult } from "@/lib/storefront/actions/orders";

/**
 * Order confirmation modal — shown after a successful Instant/Quick checkout.
 * Contains the order number and a print-invoice action (opens the dedicated
 * /invoice/[orderNumber] page which is print-optimized).
 */

interface ThankYouDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  result: PlaceOrderResult & { orderNumber: string; phone: string } | null;
  total?: number;
}

export function ThankYouDialog({ open, onOpenChange, result, total }: ThankYouDialogProps) {
  if (!result) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="items-center text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-forest-100">
            <CheckCircle2 className="h-8 w-8 text-forest-600" />
          </span>
          <DialogTitle className="flex items-center justify-center gap-2 text-xl font-bold text-forest-800">
            <PartyPopper className="h-5 w-5 text-gold-500" />
            অর্ডার সফল হয়েছে!
          </DialogTitle>
          <DialogDescription className="text-center text-sm leading-relaxed">
            ধন্যবাদ! আপনার অর্ডার আমরা পেয়েছি — শীঘ্রই আমাদের প্রতিনিধি কল দিয়ে নিশ্চিত করবেন।
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-lg border border-forest-200 bg-forest-50 px-4 py-3">
            <span className="text-sm font-medium text-forest-900">অর্ডার নম্বর</span>
            <span className="font-mono text-lg font-bold tracking-wide text-forest-800">{result.orderNumber}</span>
          </div>
          {result.demo && (
            <p className="rounded-lg border border-gold-200 bg-gold-50 px-3 py-2 text-xs font-medium text-gold-800">
              ডেমো মোড: ডাটাবেজ কনফিগার না থাকায় অর্ডারটি সিমুলেট করা হয়েছে। প্রোডাকশনে (DATABASE_URL সেট করলে)
              একই ফ্লো আসল ট্রানজেকশনে চলবে।
            </p>
          )}
          {total !== undefined && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">সর্বমোট পরিশোধযোগ্য</span>
              <span className="text-lg font-bold text-forest-800">{formatBDT(total)}</span>
            </div>
          )}
          {result.paymentInstructions && (
            <p className="rounded-lg border border-gold-200 bg-gold-50 px-3 py-2 text-xs leading-relaxed text-forest-900">
              {result.paymentInstructions}
            </p>
          )}
          <p className="text-xs leading-relaxed text-muted-foreground">
            অর্ডার নম্বরটি সংরক্ষণ করুন — <Link href="/track-order" className="font-semibold text-forest-700 underline">অর্ডার ট্র্যাকিং</Link> পেজে এটি দিয়েই লাইভ স্ট্যাটাস দেখতে পারবেন।
          </p>
        </div>

        <DialogFooter className="flex-row items-center justify-center gap-2 sm:justify-center">
          <Button asChild variant="outline" className="gap-2">
            <a
              href={`/invoice/${encodeURIComponent(result.orderNumber)}?phone=${encodeURIComponent(result.phone)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Printer className="h-4 w-4" />
              ইনভয়েস প্রিন্ট
            </a>
          </Button>
          <Button asChild variant="outline" className="gap-2">
            <Link href={`/track-order?order=${encodeURIComponent(result.orderNumber)}`}>
              <PackageSearch className="h-4 w-4" />
              ট্র্যাক করুন
            </Link>
          </Button>
          <Button onClick={() => onOpenChange(false)} className="bg-forest-700 hover:bg-forest-800">
            ঠিক আছে
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
