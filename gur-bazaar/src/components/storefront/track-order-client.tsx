"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  CircleDashed,
  Clock,
  MapPin,
  Package,
  PackageCheck,
  PackageSearch,
  Phone,
  Truck,
  XCircle,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { trackOrder, type TrackOrderResult } from "@/lib/storefront/actions/orders";
import { ORDER_STATUS_LABELS, ORDER_STATUS_TIMELINE } from "@/lib/constants";
import { formatBDT, formatDateTime, formatBDPhone } from "@/lib/format";
import { PAYMENT_CODE_LABELS, PAYMENT_STATUS_LABELS } from "@/lib/constants";
import type { OrderStatus } from "@prisma/client";
import { cn } from "@/lib/utils";

/**
 * /track-order — public order tracking by order number. Renders a live status
 * timeline (PENDING → CONFIRMED → PACKAGING → SHIPPED → DELIVERED), order
 * items and delivery info. Works in DB & demo modes.
 */

const TIMELINE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  PENDING: Clock,
  CONFIRMED: Package,
  PACKAGING: PackageCheck,
  SHIPPED: Truck,
  DELIVERED: CheckCircle2,
};

export function TrackOrderClient() {
  const searchParams = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(searchParams.get("order") ?? "");
  const [result, setResult] = useState<TrackOrderResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!orderNumber.trim()) return;
    setLoading(true);
    try {
      const res = await trackOrder(orderNumber.trim());
      setResult(res);
      setSearched(true);
    } finally {
      setLoading(false);
    }
  };

  const currentStatus = result?.order?.status as OrderStatus | undefined;
  const timelineIdx =
    currentStatus && currentStatus !== "CANCELLED" && currentStatus !== "RETURNED"
      ? ORDER_STATUS_TIMELINE.indexOf(currentStatus)
      : -1;

  return (
    <div className="mx-auto max-w-3xl">
      <form onSubmit={handleSubmit} className="flex gap-2.5">
        <Input
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
          placeholder="অর্ডার নম্বর লিখুন (যেমন: KB-260101-0001)"
          className="h-12 bg-card font-mono uppercase"
          aria-label="অর্ডার নম্বর"
          required
        />
        <Button type="submit" disabled={loading} className="h-12 shrink-0 gap-2 bg-forest-700 px-6 font-bold hover:bg-forest-800">
          <PackageSearch className="h-[1.15rem] w-[1.15rem]" />
          {loading ? "খোঁজা হচ্ছে..." : "ট্র্যাক করুন"}
        </Button>
      </form>

      {searched && result && !result.ok && (
        <p className="mt-6 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
          {result.error}
        </p>
      )}

      {result?.ok && result.order && (
        <div className="mt-8 space-y-6">
          {/* status header */}
          <div className="rounded-xl border border-cream-200 bg-card p-5 shadow-soft">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground">অর্ডার নম্বর</p>
                <p className="font-mono text-lg font-bold text-forest-800">{result.order.orderNumber}</p>
                <p className="mt-1 text-xs text-muted-foreground">অর্ডার করা হয়েছে: {formatDateTime(result.order.createdAt)}</p>
              </div>
              <Badge
                className={cn(
                  "px-3 py-1.5 text-sm font-bold",
                  ORDER_STATUS_LABELS[currentStatus as OrderStatus]?.color ?? "bg-cream-100 text-cream-900"
                )}
              >
                {ORDER_STATUS_LABELS[currentStatus as OrderStatus]?.bn ?? result.order.status}
              </Badge>
            </div>
            {result.order.estimatedDeliveryNote && (
              <p className="mt-3 rounded-lg bg-forest-50 px-3 py-2 text-sm font-medium text-forest-800">
                {result.order.estimatedDeliveryNote}
              </p>
            )}
            {result.demo && (
              <p className="mt-3 rounded-lg border border-gold-200 bg-gold-50 px-3 py-2 text-xs font-medium text-gold-800">
                ডেমো মোড — ডাটাবেজ কনফিগার না থাকায় নমুনা অর্ডার দেখানো হচ্ছে। প্রোডাকশনে আসল অর্ডার লাইভ ট্র্যাক হবে।
              </p>
            )}
          </div>

          {/* timeline / cancelled state */}
          {currentStatus === "CANCELLED" || currentStatus === "RETURNED" ? (
            <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-5">
              <XCircle className="h-8 w-8 shrink-0 text-red-600" />
              <div>
                <p className="font-bold text-red-800">
                  অর্ডারটি {ORDER_STATUS_LABELS[currentStatus].bn} হয়েছে
                </p>
                <p className="text-sm text-red-700/80">যেকোনো প্রশ্নে হটলাইনে কল করুন — আমরা সাহায্য করব।</p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-cream-200 bg-card p-5 shadow-soft">
              <h2 className="mb-5 text-sm font-bold uppercase tracking-wide text-muted-foreground">
                ডেলিভারি স্ট্যাটাস
              </h2>
              <ol className="relative space-y-0">
                {ORDER_STATUS_TIMELINE.map((status, i) => {
                  const Icon = TIMELINE_ICONS[status] ?? CircleDashed;
                  const done = timelineIdx >= i;
                  const isCurrent = timelineIdx === i;
                  const isLast = i === ORDER_STATUS_TIMELINE.length - 1;
                  return (
                    <li key={status} className="relative flex gap-4 pb-8 last:pb-0">
                      {!isLast && (
                        <span
                          className={cn(
                            "absolute left-[15px] top-8 h-[calc(100%-2rem)] w-0.5",
                            timelineIdx > i ? "bg-forest-600" : "bg-cream-200"
                          )}
                        />
                      )}
                      <span
                        className={cn(
                          "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2",
                          done
                            ? "border-forest-600 bg-forest-600 text-white"
                            : "border-cream-300 bg-card text-cream-400"
                        )}
                      >
                        <Icon className={cn("h-4 w-4", isCurrent && "animate-pulse")} />
                      </span>
                      <div className="pt-1">
                        <p className={cn("text-sm font-bold", done ? "text-forest-800" : "text-muted-foreground")}>
                          {ORDER_STATUS_LABELS[status].bn}
                          {isCurrent && <span className="ml-2 text-xs font-semibold text-terracotta-700">← বর্তমান অবস্থা</span>}
                        </p>
                        <p className="text-xs text-muted-foreground">{ORDER_STATUS_LABELS[status].en}</p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {/* order details */}
          <div className="rounded-xl border border-cream-200 bg-card p-5 shadow-soft">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted-foreground">অর্ডারের বিবরণ</h2>
            <ul className="space-y-2.5">
              {result.order.items.map((item, i) => (
                <li key={`${item.productName}-${i}`} className="flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold">{item.productName}</p>
                    {item.variantTitle && <p className="text-xs text-muted-foreground">{item.variantTitle}</p>}
                  </div>
                  <p className="shrink-0 text-right">
                    <span className="font-bold text-forest-800">{formatBDT(item.subtotal)}</span>
                    <span className="block text-[11px] text-muted-foreground">× {item.quantity}</span>
                  </p>
                </li>
              ))}
            </ul>
            <Separator className="my-4" />
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">সাবটোটাল</dt>
                <dd>{formatBDT(result.order.subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">ডেলিভারি ({result.order.deliveryZoneName})</dt>
                <dd>{formatBDT(result.order.deliveryCharge)}</dd>
              </div>
              {result.order.discountAmount > 0 && (
                <div className="flex justify-between text-forest-700">
                  <dt>কুপন ছাড় {result.order.couponCode && `(${result.order.couponCode})`}</dt>
                  <dd>−{formatBDT(result.order.discountAmount)}</dd>
                </div>
              )}
              {result.order.rewardDiscount > 0 && (
                <div className="flex justify-between text-forest-700">
                  <dt>রিওয়ার্ড ব্যালেন্স</dt>
                  <dd>−{formatBDT(result.order.rewardDiscount)}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-cream-200 pt-2 text-base font-bold">
                <dt>সর্বমোট</dt>
                <dd className="text-forest-800">{formatBDT(result.order.total)}</dd>
              </div>
            </dl>
          </div>

          {/* delivery + payment info */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-cream-200 bg-card p-5">
              <h3 className="mb-2.5 flex items-center gap-1.5 text-sm font-bold">
                <MapPin className="h-4 w-4 text-terracotta-600" />
                ডেলিভারি ঠিকানা
              </h3>
              <p className="text-sm font-semibold">{result.order.customerName}</p>
              <p className="mt-0.5 text-sm text-muted-foreground">{result.order.customerAddress}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                <Phone className="mr-1 inline h-3.5 w-3.5" />
                {formatBDPhone(result.order.customerPhone)}
              </p>
            </div>
            <div className="rounded-xl border border-cream-200 bg-card p-5">
              <h3 className="mb-2.5 flex items-center gap-1.5 text-sm font-bold">
                <Package className="h-4 w-4 text-terracotta-600" />
                পেমেন্ট
              </h3>
              <p className="text-sm font-semibold">
                {result.order.paymentMethodCode ? PAYMENT_CODE_LABELS[result.order.paymentMethodCode].bn : "—"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                স্ট্যাটাস: {PAYMENT_STATUS_LABELS[result.order.paymentStatus as keyof typeof PAYMENT_STATUS_LABELS]?.bn ?? result.order.paymentStatus}
              </p>
              {result.order.paymentTrxId && (
                <p className="mt-1 font-mono text-xs text-muted-foreground">TrxID: {result.order.paymentTrxId}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
