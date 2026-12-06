"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ClipboardList,
  Copy,
  CreditCard,
  Gift,
  Loader2,
  Phone,
  Printer,
  Search,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { getMyOrders, type MyOrdersResult } from "@/lib/storefront/actions/orders";
import { ORDER_STATUS_LABELS } from "@/lib/constants";
import { formatBDT, formatBDPhone, formatDateTime } from "@/lib/format";
import { PAYMENT_CODE_LABELS } from "@/lib/constants";
import type { OrderStatus, PaymentCode } from "@prisma/client";
import { cn } from "@/lib/utils";

/**
 * /my-orders — phone-first order history (no account required): expandable
 * orders, printable invoices, the customer's personal referral code with
 * 1-click copy and the earned Referral Reward Balance.
 */

export function MyOrdersClient() {
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<MyOrdersResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);

  /** SSLCommerz "Pay Now" — starts a gateway session for an unpaid order. */
  const handlePayNow = async (orderId: string) => {
    setPaying(orderId);
    try {
      const res = await fetch("/api/payments/sslcommerz/init", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const json = (await res.json()) as { ok: boolean; error?: string; redirectUrl?: string };
      if (json.ok && json.redirectUrl) {
        window.location.href = json.redirectUrl;
        return;
      }
      toast.error(json.error ?? "পেমেন্ট শুরু করা যায়নি।");
    } catch {
      toast.error("নেটওয়ার্ক সমস্যা — আবার চেষ্টা করুন।");
    }
    setPaying(null);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await getMyOrders(phone);
      setResult(res);
      setSearched(true);
    } finally {
      setLoading(false);
    }
  };

  const copyReferral = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("রেফারেল কোড কপি হয়েছে!", {
        description: "বন্ধুকে পাঠান — তার প্রথম অর্ডারে সে ছাড় পাবে, ডেলিভারির পর আপনি রিওয়ার্ড।",
      });
    } catch {
      toast.error("কপি করা যায়নি — ম্যানুয়ালি সিলেক্ট করে কপি করুন।");
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {/* phone lookup */}
      <form onSubmit={handleSubmit} className="flex gap-2.5">
        <div className="relative flex-1">
          <Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="আপনার মোবাইল নম্বর (যেমন: 01712345678)"
            inputMode="numeric"
            className="h-12 bg-card pl-9"
            aria-label="মোবাইল নম্বর"
            required
          />
        </div>
        <Button type="submit" disabled={loading} className="h-12 shrink-0 gap-2 bg-forest-700 px-6 font-bold hover:bg-forest-800">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4.5 w-4.5" />}
          খুঁজুন
        </Button>
      </form>
      <p className="-mt-4 text-xs text-muted-foreground">
        অ্যাকাউন্ট ছাড়াই মোবাইল নম্বর দিয়ে সব অর্ডার, ইনভয়েস ও রেফারেল ব্যালেন্স দেখুন। লগইন করতে{" "}
        <Link href="/login" className="font-semibold text-forest-700 underline">
          এখানে ক্লিক
        </Link>{" "}
        করুন।
      </p>

      {searched && result && !result.ok && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
          {result.error}
        </p>
      )}

      {searched && result?.ok && (
        <>
          {result.demo && (
            <p className="rounded-lg border border-gold-200 bg-gold-50 px-3 py-2 text-xs font-medium text-gold-800">
              ডেমো মোড — ডাটাবেজ কনফিগার না থাকায় নমুনা ডেটা দেখানো হচ্ছে।
            </p>
          )}

          {/* referral card */}
          {result.referral?.referralCode && (
            <div className="overflow-hidden rounded-xl border border-gold-300 bg-gradient-to-br from-gold-50 via-cream-50 to-forest-50 shadow-soft">
              <div className="flex items-center gap-2 border-b border-dashed border-gold-200 px-5 pt-4 pb-3">
                <Gift className="h-5 w-5 text-gold-600" />
                <h2 className="text-base font-bold text-forest-900">আপনার রেফারেল প্রোগ্রাম</h2>
              </div>
              <div className="grid gap-4 p-5 sm:grid-cols-[1.2fr_1fr]">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">আপনার ইউনিক রেফারেল কোড</p>
                  <div className="mt-1.5 flex items-center gap-2.5">
                    <code className="rounded-lg border border-gold-300 bg-white px-3.5 py-2 font-mono text-lg font-bold tracking-wider text-forest-800">
                      {result.referral.referralCode}
                    </code>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => copyReferral(result.referral!.referralCode!)}
                      className="shrink-0 gap-1.5 border-gold-300"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      কপি
                    </Button>
                  </div>
                  <p className="mt-2.5 flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
                    <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest-600" />
                    বন্ধু আপনার কোড ব্যবহার করে অর্ডার করলে সে ছাড় পাবে; অর্ডার <strong>ডেলিভারি হলে</strong> আপনার
                    রিওয়ার্ড ব্যালেন্সে টাকা যোগ হবে — পরের অর্ডারে সরাসরি কাটা যাবে।
                  </p>
                </div>
                <div className="flex flex-col justify-center gap-2 rounded-lg border border-forest-200 bg-card p-4 text-center">
                  <p className="text-xs font-medium text-muted-foreground">রিওয়ার্ড ব্যালেন্স</p>
                  <p className="text-3xl font-bold text-forest-700">{formatBDT(result.referral.rewardBalance)}</p>
                  <p className="text-[11px] text-muted-foreground">
                    মোট অর্ডার: {result.referral.totalOrders} টি
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* orders */}
          {(!result.orders || result.orders.length === 0) ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-cream-300 bg-cream-50/50 py-14 text-center">
              <ClipboardList className="h-10 w-10 text-cream-400" />
              <p className="text-sm font-semibold">এই নম্বরে কোনো অর্ডার পাওয়া যায়নি</p>
              <Button asChild variant="outline" size="sm">
                <Link href="/shop">প্রথম অর্ডার করুন</Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-3.5">
              <h2 className="text-lg font-bold">অর্ডার হিস্ট্রি ({result.orders.length} টি)</h2>
              {result.orders.map((order) => {
                const isOpen = expanded === order.id;
                const status = order.status as OrderStatus;
                return (
                  <div key={order.id} className="overflow-hidden rounded-xl border border-cream-200 bg-card shadow-soft">
                    <button
                      type="button"
                      onClick={() => setExpanded(isOpen ? null : order.id)}
                      className="flex w-full flex-wrap items-center justify-between gap-2 p-4 text-left transition-colors hover:bg-cream-50"
                      aria-expanded={isOpen}
                    >
                      <div>
                        <p className="font-mono text-sm font-bold text-forest-800">{order.orderNumber}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(order.createdAt)}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-base font-bold text-forest-800">{formatBDT(order.total)}</span>
                        <Badge className={cn("px-2.5 py-1 text-xs font-bold", ORDER_STATUS_LABELS[status]?.color)}>
                          {ORDER_STATUS_LABELS[status]?.bn ?? order.status}
                        </Badge>
                        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", isOpen && "rotate-180")} />
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t border-dashed border-cream-200 bg-cream-50/40 p-4">
                        <ul className="space-y-2.5">
                          {order.items.map((item, i) => (
                            <li key={`${order.id}-item-${i}`} className="flex items-center justify-between gap-3 text-sm">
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
                        <Separator className="my-3" />
                        <dl className="space-y-1 text-xs">
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">সাবটোটাল</dt>
                            <dd>{formatBDT(order.subtotal)}</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-muted-foreground">ডেলিভারি ({order.deliveryZoneName})</dt>
                            <dd>{formatBDT(order.deliveryCharge)}</dd>
                          </div>
                          {order.discountAmount > 0 && (
                            <div className="flex justify-between text-forest-700">
                              <dt>কুপন {order.couponCode && `(${order.couponCode})`}</dt>
                              <dd>−{formatBDT(order.discountAmount)}</dd>
                            </div>
                          )}
                          {order.referralDiscount > 0 && (
                            <div className="flex justify-between text-forest-700">
                              <dt>রেফারেল ছাড়</dt>
                              <dd>−{formatBDT(order.referralDiscount)}</dd>
                            </div>
                          )}
                          {order.rewardDiscount > 0 && (
                            <div className="flex justify-between text-forest-700">
                              <dt>রিওয়ার্ড</dt>
                              <dd>−{formatBDT(order.rewardDiscount)}</dd>
                            </div>
                          )}
                          <div className="flex justify-between pt-1 text-sm font-bold">
                            <dt>সর্বমোট</dt>
                            <dd className="text-forest-800">{formatBDT(order.total)}</dd>
                          </div>
                          <div className="flex justify-between pt-1 text-xs">
                            <dt className="text-muted-foreground">পেমেন্ট</dt>
                            <dd>
                              {order.paymentMethodCode
                                ? PAYMENT_CODE_LABELS[order.paymentMethodCode as PaymentCode]?.bn
                                : "—"}
                              {order.paymentTrxId && <span className="ml-1 font-mono">({order.paymentTrxId})</span>}
                            </dd>
                          </div>
                        </dl>
                        <div className="mt-3.5 flex flex-wrap gap-2">
                          <Button asChild size="sm" variant="outline" className="gap-1.5">
                            <a
                              href={`/invoice/${encodeURIComponent(order.orderNumber)}?phone=${encodeURIComponent(order.customerPhone)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              ইনভয়েস প্রিন্ট
                            </a>
                          </Button>
                          <Button asChild size="sm" variant="ghost" className="gap-1.5 text-forest-700">
                            <Link href={`/track-order?order=${encodeURIComponent(order.orderNumber)}`}>
                              লাইভ ট্র্যাক →
                            </Link>
                          </Button>
                          {order.paymentMethodCode === "SSLCOMMERZ" &&
                            (order.paymentStatus === "PENDING" || order.paymentStatus === "FAILED") && (
                            <Button
                              size="sm"
                              className="gap-1.5 bg-gold-sheen text-gold-950 hover:bg-gold-400"
                              disabled={paying !== null}
                              onClick={() => void handlePayNow(order.id)}
                            >
                              {paying === order.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CreditCard className="h-3.5 w-3.5" />}
                              এখনই পেমেন্ট করুন
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
