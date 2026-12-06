"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash2, Truck, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { ProductImage } from "@/components/storefront/product-image";
import { CheckoutForm, type ReferralRulesPreview } from "@/components/storefront/checkout-form";
import { ThankYouDialog } from "@/components/storefront/thank-you-dialog";
import { cartLineKey, cartSubtotal, useCartStore } from "@/lib/store/cart";
import { formatBDT } from "@/lib/format";
import type { CheckoutItem, StorePaymentMethod, StoreZone } from "@/lib/storefront/types";
import type { PlaceOrderResult } from "@/lib/storefront/actions/orders";
import { cn } from "@/lib/utils";

/**
 * Slide-over Cart Drawer with TWO embedded views:
 *   • "cart"      → quantity controls + free-delivery progress + subtotal
 *   • "checkout"  → Quick Checkout (the SAME order form as the product page,
 *                   compact variant) — there is NO /checkout page by design.
 */

interface CartDrawerProps {
  zones: StoreZone[];
  paymentMethods: StorePaymentMethod[];
  freeDeliveryThreshold: number;
  referralRules: ReferralRulesPreview;
}

export function CartDrawer({ zones, paymentMethods, freeDeliveryThreshold, referralRules }: CartDrawerProps) {
  const isOpen = useCartStore((s) => s.isOpen);
  const closeCart = useCartStore((s) => s.closeCart);
  const view = useCartStore((s) => s.view);
  const setView = useCartStore((s) => s.setView);
  const items = useCartStore((s) => s.items);
  const setQuantity = useCartStore((s) => s.setQuantity);
  const removeItem = useCartStore((s) => s.removeItem);
  const clear = useCartStore((s) => s.clear);

  const [thankYou, setThankYou] = useState<PlaceOrderResult & { orderNumber: string; phone: string } | null>(null);
  const [thankYouOpen, setThankYouOpen] = useState(false);

  const subtotal = useMemo(() => cartSubtotal(items), [items]);
  const freeDeliveryRemaining = Math.max(0, freeDeliveryThreshold - subtotal);
  const progress = Math.min(100, Math.round((subtotal / freeDeliveryThreshold) * 100));

  /* Convert cart lines to authoritative checkout items (prices already
     snapshotted from the server data at add-time). */
  const checkoutItems: CheckoutItem[] = items.map((i) => ({
    productId: i.productId,
    variantId: i.variantId,
    productName: i.name,
    variantTitle: i.variantTitle,
    sku: i.sku,
    imageUrl: i.imageUrl,
    unitPrice: i.unitPrice,
    regularPrice: i.regularPrice,
    costPrice: null,
    quantity: i.quantity,
    maxStock: i.maxStock,
  }));

  const handleQuickCheckoutSuccess = (result: PlaceOrderResult & { orderNumber: string; phone: string }) => {
    clear();
    setThankYouOpen(true);
    setThankYou(result);
  };

  const handleThankYouClose = (open: boolean) => {
    setThankYouOpen(open);
    if (!open) {
      setThankYou(null);
      setView("cart");
      closeCart();
    }
  };

  return (
    <>
      <Sheet open={isOpen} onOpenChange={(open) => (!open ? closeCart() : undefined)}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          {view === "cart" ? (
            <>
              <SheetHeader className="border-b border-cream-200 px-4 py-3.5">
                <SheetTitle className="flex items-center gap-2 text-base">
                  <ShoppingBag className="h-[1.15rem] w-[1.15rem] text-forest-700" />
                  আপনার কার্ট
                  {items.length > 0 && (
                    <span className="rounded-full bg-forest-100 px-2 py-0.5 text-xs font-bold text-forest-800">
                      {items.reduce((n, i) => n + i.quantity, 0)} পিস
                    </span>
                  )}
                </SheetTitle>
                <SheetDescription className="text-xs">
                  ফ্রি ডেলিভারি + ক্যাশ অন ডেলিভারি সুবিধা সহ দ্রুত চেকআউট
                </SheetDescription>
              </SheetHeader>

              {items.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
                  <span className="flex h-20 w-20 items-center justify-center rounded-full bg-cream-100">
                    <ShoppingBag className="h-9 w-9 text-cream-500" />
                  </span>
                  <div>
                    <p className="text-base font-semibold">কার্ট এখনো খালি</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      খাঁটি গুড়, মধু ও ঘি দেখে নিন — সব পণ্য সরাসরি উৎপাদক থেকে।
                    </p>
                  </div>
                  <Button asChild onClick={closeCart} className="bg-forest-700 hover:bg-forest-800">
                    <Link href="/shop">শপিং শুরু করুন</Link>
                  </Button>
                </div>
              ) : (
                <>
                  {/* Free delivery progress */}
                  <div className="border-b border-cream-200 bg-cream-50 px-4 py-2.5">
                    <p className="flex items-center gap-1.5 text-xs font-medium">
                      <Truck className="h-3.5 w-3.5 text-forest-700" />
                      {freeDeliveryRemaining > 0 ? (
                        <span>
                          আরও <strong className="text-terracotta-700">{formatBDT(freeDeliveryRemaining)}</strong> এর
                          পণ্য নিলেই <strong className="text-forest-700">ফ্রি ডেলিভারি</strong>
                        </span>
                      ) : (
                        <span className="font-semibold text-forest-700">আপনি ফ্রি ডেলিভারি পেয়ে গেছেন!</span>
                      )}
                    </p>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-cream-200">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-forest-600 to-gold-400 transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Items */}
                  <div className="flex-1 overflow-y-auto px-4 py-3">
                    <ul className="space-y-3">
                      {items.map((item) => {
                        const key = cartLineKey(item);
                        return (
                          <li key={key} className="flex gap-3 rounded-lg border border-cream-200 p-2.5">
                            <Link
                              href={`/product/${item.slug}`}
                              onClick={closeCart}
                              className="shrink-0 overflow-hidden rounded-md"
                            >
                              <ProductImage
                                src={item.imageUrl}
                                alt={item.name}
                                seed={item.productId}
                                className="h-16 w-16"
                                iconClassName="h-6 w-6"
                              />
                            </Link>
                            <div className="flex min-w-0 flex-1 flex-col">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <Link
                                    href={`/product/${item.slug}`}
                                    onClick={closeCart}
                                    className="line-clamp-1 text-sm font-semibold hover:text-forest-700"
                                  >
                                    {item.name}
                                  </Link>
                                  {item.variantTitle && (
                                    <p className="text-xs text-muted-foreground">{item.variantTitle}</p>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => removeItem(key)}
                                  aria-label="কার্ট থেকে সরান"
                                  className="text-muted-foreground transition-colors hover:text-destructive"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                              <div className="mt-auto flex items-center justify-between pt-2">
                                {/* Quantity stepper */}
                                <div className="flex items-center rounded-md border border-cream-300">
                                  <button
                                    type="button"
                                    onClick={() => setQuantity(key, item.quantity - 1)}
                                    disabled={item.quantity <= 1}
                                    aria-label="কমান"
                                    className="flex h-7 w-7 items-center justify-center disabled:opacity-40"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="w-8 text-center text-sm font-semibold">{item.quantity}</span>
                                  <button
                                    type="button"
                                    onClick={() => setQuantity(key, item.quantity + 1)}
                                    disabled={item.quantity >= item.maxStock}
                                    aria-label="বাড়ান"
                                    className="flex h-7 w-7 items-center justify-center disabled:opacity-40"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <div className="text-right">
                                  <p className="text-sm font-bold text-forest-800">
                                    {formatBDT(item.unitPrice * item.quantity)}
                                  </p>
                                  {item.unitPrice < item.regularPrice && (
                                    <p className="text-[11px] text-muted-foreground line-through">
                                      {formatBDT(item.regularPrice * item.quantity)}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* Footer: subtotal + quick checkout CTA */}
                  <div className="border-t border-cream-200 bg-card px-4 py-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">সাবটোটাল</span>
                      <span className="text-lg font-bold text-forest-800">{formatBDT(subtotal)}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      ডেলিভারি চার্জ ও কুপন ছাড় চেকআউট ধাপে যোগ হবে
                    </p>
                    <Button
                      onClick={() => setView("checkout")}
                      className="mt-3 h-11 w-full bg-terracotta-600 text-base font-bold hover:bg-terracotta-700"
                    >
                      চেকআউট করুন — {formatBDT(subtotal)}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={closeCart}
                      className="mt-1.5 w-full text-sm"
                    >
                      শপিং চালিয়ে যান
                    </Button>
                  </div>
                </>
              )}
            </>
          ) : (
            /* ── Quick Checkout view (embedded in the drawer — no /checkout route) ── */
            <>
              <SheetHeader className="border-b border-cream-200 px-4 py-3.5">
                <SheetTitle className="flex items-center gap-2 text-base">
                  <ShoppingBag className="h-[1.15rem] w-[1.15rem] text-forest-700" />
                  কুইক চেকআউট
                </SheetTitle>
                <SheetDescription className="text-xs">
                  নিচের ফর্ম পূরণ করে সাথে সাথে অর্ডার কনফার্ম করুন — কোনো আলাদা পেজে যেতে হবে না
                </SheetDescription>
              </SheetHeader>
              <div className="flex-1 overflow-y-auto px-4 py-4">
                {items.length === 0 ? (
                  <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                    <ShoppingBag className="h-10 w-10 text-cream-400" />
                    <p className="text-sm text-muted-foreground">কার্ট খালি — প্রথমে পণ্য যোগ করুন।</p>
                    <Button variant="outline" size="sm" onClick={() => setView("cart")}>
                      কার্টে ফিরে যান
                    </Button>
                  </div>
                ) : (
                  <CheckoutForm
                    items={checkoutItems}
                    zones={zones}
                    paymentMethods={paymentMethods}
                    freeDeliveryThreshold={freeDeliveryThreshold}
                    referralRules={referralRules}
                    source="quick"
                    compact
                    onSuccess={handleQuickCheckoutSuccess}
                    onCancel={() => setView("cart")}
                  />
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <ThankYouDialog open={thankYouOpen} onOpenChange={handleThankYouClose} result={thankYou} total={thankYou?.total} />
    </>
  );
}

/** Re-exported hook for the header cart badge. */
export { useCartStore };
