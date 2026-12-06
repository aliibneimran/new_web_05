"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, PackageCheck, RotateCcw, XCircle } from "lucide-react";
import { toast } from "sonner";

import { updateOrderStatus } from "@/lib/admin/actions/orders";
import { ORDER_STATUS_LABELS } from "@/lib/constants";
import type { OrderStatus } from "@prisma/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const FORWARD_ICON: Record<string, typeof PackageCheck> = {
  CONFIRMED: PackageCheck,
  PACKAGING: PackageCheck,
  SHIPPED: PackageCheck,
  DELIVERED: PackageCheck,
};

interface StatusControlProps {
  orderId: string;
  status: OrderStatus;
  allowedNext: OrderStatus[];
  canManage: boolean;
}

/**
 * Status workflow updater — forward buttons + cancel/return with a mandatory
 * confirm dialog (explains the automatic side-effects of each transition).
 */
export function OrderStatusControl({ orderId, status, allowedNext, canManage }: StatusControlProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState<OrderStatus | null>(null);
  const [note, setNote] = useState("");

  const forward = allowedNext.filter((s) => s !== "CANCELLED" && s !== "RETURNED");
  const reverse = allowedNext.filter((s) => s === "CANCELLED" || s === "RETURNED");

  const confirmTransition = () => {
    if (!target) return;
    startTransition(async () => {
      const result = await updateOrderStatus({ orderId, status: target, note: note || null });
      if (result.ok) {
        toast.success(
          `স্ট্যাটাস আপডেট: ${ORDER_STATUS_LABELS[status].bn} → ${ORDER_STATUS_LABELS[target].bn}`,
          {
            description:
              target === "DELIVERED" && result.referralCredited && result.referralCredited > 0
                ? `রেফারার বোনাস ৳${result.referralCredited} রিওয়ার্ড ব্যালেন্সে যোগ হয়েছে।`
                : target === "CANCELLED" || target === "RETURNED"
                  ? "স্টক রিস্টোর + রেফারেল/রিওয়ার্ড রিভার্সাল সম্পন্ন হয়েছে।"
                  : undefined,
          }
        );
        setTarget(null);
        setNote("");
        router.refresh();
      } else {
        toast.error(result.error ?? "স্ট্যাটাস আপডেট ব্যর্থ।");
      }
    });
  };

  if (!canManage) {
    return (
      <p className="text-xs text-muted-foreground">
        স্ট্যাটাস পরিবর্তনের পারমিশন (orders.manage) আপনার রোলে নেই।
      </p>
    );
  }

  if (allowedNext.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        {ORDER_STATUS_LABELS[status].bn} একটি টার্মিনাল স্ট্যাটাস — আর পরিবর্তন করা যাবে না।
      </p>
    );
  }

  const effectNote = (to: OrderStatus): string => {
    switch (to) {
      case "DELIVERED":
        return "ডেলিভারি নিশ্চিত হলে কাস্টমারের LTV আপডেট হবে এবং রেফারেল কোড ব্যবহৃত হলে রেফারারের রিওয়ার্ড ব্যালেন্স অটো-ক্রেডিট হবে। COD অর্ডার পরিশোধিত (PAID) হিসেবে চিহ্নিত হবে।";
      case "CANCELLED":
        return "সব আইটেমের স্টক অটো-রিস্টোর হবে (InventoryLog: অর্ডার বাতিল), রেফারেল লগ বাতিল হবে এবং কাটা রিওয়ার্ড পয়েন্ট ফেরত যাবে। এটি টার্মিনাল — পরে আর বদলানো যাবে না।";
      case "RETURNED":
        return "স্টক রিস্টোর হবে (InventoryLog: রিটার্ন), DELIVERED হয়ে থাকলে LTV ও রেফারার বোনাস ব্যাক-ডিডাক্ট হবে। এটি টার্মিনাল।";
      default:
        return "স্ট্যাটাস হিস্ট্রিতে পরিবর্তন রেকর্ড হবে।";
    }
  };

  return (
    <div className="space-y-2.5">
      {forward.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {forward.map((to) => {
            const Icon = FORWARD_ICON[to] ?? ArrowRight;
            return (
              <Button key={to} size="sm" onClick={() => setTarget(to)} className="gap-1.5">
                <Icon className="h-4 w-4" />
                {ORDER_STATUS_LABELS[to].bn} করুন
              </Button>
            );
          })}
        </div>
      )}
      {reverse.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {reverse.map((to) =>
            to === "CANCELLED" ? (
              <Button
                key={to}
                size="sm"
                variant="outline"
                onClick={() => setTarget(to)}
                className="gap-1.5 border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
              >
                <XCircle className="h-4 w-4" />
                বাতিল করুন
              </Button>
            ) : (
              <Button
                key={to}
                size="sm"
                variant="outline"
                onClick={() => setTarget(to)}
                className="gap-1.5 border-terracotta-200 text-terracotta-700 hover:bg-terracotta-50 hover:text-terracotta-800"
              >
                <RotateCcw className="h-4 w-4" />
                রিটার্ন নিন
              </Button>
            )
          )}
        </div>
      )}

      {/* Confirm dialog */}
      <Dialog open={target !== null} onOpenChange={(open) => !open && setTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {target && `${ORDER_STATUS_LABELS[status].bn} → ${ORDER_STATUS_LABELS[target].bn}`} — নিশ্চিত করুন
            </DialogTitle>
            <DialogDescription>{target && effectNote(target)}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="transition-note">নোট (ঐচ্ছিক)</Label>
            <Textarea
              id="transition-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="যেমন: কাস্টমার ফোনে বাতিল করতে বলেছেন..."
              rows={2}
              maxLength={400}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTarget(null)} disabled={pending}>
              বাতিল
            </Button>
            <Button onClick={confirmTransition} disabled={pending} className="gap-1.5">
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              নিশ্চিত করুন
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
