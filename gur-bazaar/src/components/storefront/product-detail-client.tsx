"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronRight,
  Heart,
  Lock,
  MessageCircle,
  Minus,
  Package,
  Phone,
  PhoneCall,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Zap,
} from "lucide-react";
import { toast } from "sonner";

import { trackEvent } from "@/lib/tracking/client";
import { Button } from "@/components/ui/button";
import { ProductImage } from "@/components/storefront/product-image";
import { RatingStars } from "@/components/storefront/rating-stars";
import { CheckoutForm, type ReferralRulesPreview } from "@/components/storefront/checkout-form";
import { ThankYouDialog } from "@/components/storefront/thank-you-dialog";
import { useCartStore } from "@/lib/store/cart";
import { useWishlistStore } from "@/lib/store/wishlist";
import { useMounted } from "@/lib/store/hooks";
import { discountPercent, formatBDT } from "@/lib/format";
import type { StoreProductDetail, StorePaymentMethod, StoreZone, CheckoutItem } from "@/lib/storefront/types";
import type { PlaceOrderResult } from "@/lib/storefront/actions/orders";
import { cn } from "@/lib/utils";

/**
 * Interactive product detail client tree:
 *   gallery + variant selector (price/discount%/stock live-update) + quantity +
 *   wishlist + WhatsApp/Call prefilled actions … then the server-rendered
 *   landing storytelling blocks (children) … then the embedded
 *   #instant-checkout order form driven by the SAME selected variant/quantity.
 *
 * A sticky mobile bar keeps the order button reachable at all times.
 * There is NO /checkout route — everything happens on this page.
 */

interface ProductDetailClientProps {
  product: StoreProductDetail;
  zones: StoreZone[];
  paymentMethods: StorePaymentMethod[];
  freeDeliveryThreshold: number;
  referralRules: ReferralRulesPreview;
  hotline: string;
  whatsappNumber: string;
  children: React.ReactNode; // landing sections (server-rendered)
}

function variantLine(product: StoreProductDetail, variantId: string | null, quantity: number): CheckoutItem {
  if (product.type === "VARIABLE") {
    const v = product.variants.find((x) => x.id === variantId) ?? product.variants[0];
    if (v) {
      return {
        productId: product.id,
        variantId: v.id,
        productName: product.nameBn,
        variantTitle: v.title,
        sku: v.sku,
        imageUrl: v.imageUrl ?? product.imageUrl,
        unitPrice: v.salePrice ?? v.regularPrice,
        regularPrice: v.regularPrice,
        costPrice: null,
        quantity,
        maxStock: v.stockQty,
      };
    }
  }
  return {
    productId: product.id,
    variantId: null,
    productName: product.nameBn,
    variantTitle: null,
    sku: null,
    imageUrl: product.imageUrl,
    unitPrice: product.salePrice ?? product.regularPrice,
    regularPrice: product.regularPrice,
    costPrice: null,
    quantity,
    maxStock: product.totalStock,
  };
}

export function ProductDetailClient({
  product,
  zones,
  paymentMethods,
  freeDeliveryThreshold,
  referralRules,
  hotline,
  whatsappNumber,
  children,
}: ProductDetailClientProps) {
  const mounted = useMounted();
  const addItem = useCartStore((s) => s.addItem);
  const openCart = useCartStore((s) => s.openCart);
  const wishlistItems = useWishlistStore((s) => s.items);
  const toggleWishlist = useWishlistStore((s) => s.toggle);

  const initialVariant = product.variants.find((v) => v.isDefault) ?? product.variants[0] ?? null;
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(initialVariant?.id ?? null);
  const [quantity, setQuantity] = useState(1);
  const [activeImage, setActiveImage] = useState<string | null>(product.imageUrl);

  const selectedVariant =
    product.type === "VARIABLE"
      ? product.variants.find((v) => v.id === selectedVariantId) ?? initialVariant
      : null;

  const unitPrice = selectedVariant ? selectedVariant.salePrice ?? selectedVariant.regularPrice : product.salePrice ?? product.regularPrice;
  const regularPrice = selectedVariant ? selectedVariant.regularPrice : product.regularPrice;
  const stock = selectedVariant ? selectedVariant.stockQty : product.totalStock;
  const discount = discountPercent(regularPrice, unitPrice === regularPrice ? null : unitPrice);
  const outOfStock = stock <= 0;
  const maxStock = Math.max(stock, 0);

  /* gallery: product images + variant images */
  const galleryImages = useMemo(() => {
    const urls = new Set<string | null>();
    if (product.images.length > 0) product.images.forEach((i) => urls.add(i.url));
    else urls.add(product.imageUrl);
    product.variants.forEach((v) => v.imageUrl && urls.add(v.imageUrl));
    if (urls.size === 0) urls.add(null); // placeholder
    return Array.from(urls).slice(0, 6);
  }, [product]);

  const inWishlist = mounted && wishlistItems.some((i) => i.productId === product.id);

  /* Unified ViewContent — fires on mount and whenever the selected pack
     changes; the same event_id fans out to Pixel + CAPI server-side. */
  const viewContentId = selectedVariant?.sku ?? product.variants[0]?.sku ?? product.id;
  useEffect(() => {
    trackEvent("ViewContent", {
      content_ids: [viewContentId],
      content_name: product.nameBn,
      content_type: "product",
      value: unitPrice * quantity,
      currency: "BDT",
      contents: [{ id: viewContentId, quantity, item_price: unitPrice }],
      num_items: quantity,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewContentId]);

  const productUrl = typeof window !== "undefined" ? window.location.href : "";
  const waMessage = encodeURIComponent(
    `আসসালামু আলাইকুম! আমি অর্ডার করতে চাই:\n\n• ${product.nameBn}${selectedVariant ? `\n• প্যাক: ${selectedVariant.title}` : ""}\n• পরিমাণ: ${quantity}\n• মূল্য: ${formatBDT(unitPrice * quantity)}\n\n${productUrl}`
  );

  const handleAddToCart = () => {
    const line = variantLine(product, selectedVariantId, quantity);
    const result = addItem({
      productId: line.productId,
      variantId: line.variantId,
      slug: product.slug,
      name: line.productName,
      variantTitle: line.variantTitle,
      sku: line.sku,
      unitPrice: line.unitPrice,
      regularPrice: line.regularPrice,
      imageUrl: line.imageUrl,
      maxStock: line.maxStock,
      quantity,
    });
    if (!result.ok) {
      toast.error(result.reason ?? "কার্টে যোগ করা যায়নি।");
      return;
    }
    toast.success("কার্টে যোগ হয়েছে", {
      description: `${line.productName}${line.variantTitle ? ` — ${line.variantTitle}` : ""} × ${quantity}`,
    });
    openCart("cart");
  };

  /* ── Instant checkout state ── */
  const [checkoutItems, setCheckoutItems] = useState<CheckoutItem[]>([
    variantLine(product, selectedVariantId, quantity),
  ]);
  const [thankYou, setThankYou] = useState<PlaceOrderResult & { orderNumber: string; phone: string } | null>(null);
  const [thankYouOpen, setThankYouOpen] = useState(false);

  const handleVariantChange = (variantId: string) => {
    setSelectedVariantId(variantId);
    const v = product.variants.find((x) => x.id === variantId);
    if (v && v.imageUrl) setActiveImage(v.imageUrl);
    setQuantity(1);
    setCheckoutItems([variantLine(product, variantId, 1)]);
  };

  const handleQuantityChange = (qty: number) => {
    const safe = Math.max(1, Math.min(qty, maxStock || 1));
    setQuantity(safe);
    setCheckoutItems([variantLine(product, selectedVariantId, safe)]);
  };

  const handleInstantOrderSuccess = (result: PlaceOrderResult & { orderNumber: string; phone: string }) => {
    setThankYou(result);
    setThankYouOpen(true);
  };

  const handleWishlist = () => {
    toggleWishlist({
      productId: product.id,
      slug: product.slug,
      name: product.nameBn,
      imageUrl: product.imageUrl,
      regularPrice: product.regularPrice,
      salePrice: product.salePrice,
      categoryName: product.categoryName,
    });
    toast.success(inWishlist ? "উইশলিস্ট থেকে সরানো হয়েছে" : "উইশলিস্টে যোগ হয়েছে");
  };

  return (
    <>
      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        {/* ── Gallery ── */}
        <div className="flex flex-col gap-3">
          <div className="relative aspect-square overflow-hidden rounded-2xl border border-cream-200 bg-cream-100 shadow-soft">
            <ProductImage
              src={activeImage ?? galleryImages[0]}
              alt={product.nameBn}
              seed={product.id}
              className="h-full w-full"
              iconClassName="h-16 w-16"
            />
            {discount > 0 && (
              <span className="absolute left-3 top-3 rounded-md bg-terracotta-600 px-2.5 py-1 text-sm font-bold text-white shadow">
                -{discount}% ছাড়
              </span>
            )}
            {outOfStock && (
              <div className="absolute inset-0 flex items-center justify-center bg-cream-50/70">
                <span className="rounded-lg bg-forest-900/90 px-4 py-2 font-bold text-cream-50">স্টক আউট</span>
              </div>
            )}
          </div>
          {galleryImages.length > 1 && (
            <div className="flex gap-2.5 overflow-x-auto scrollbar-thin pb-1">
              {galleryImages.map((url, i) => (
                <button
                  key={`${url ?? "ph"}-${i}`}
                  type="button"
                  onClick={() => setActiveImage(url)}
                  aria-label={`ছবি ${i + 1}`}
                  className={cn(
                    "h-[4.5rem] w-[4.5rem] shrink-0 overflow-hidden rounded-lg border-2 transition-all",
                    (activeImage ?? galleryImages[0]) === url
                      ? "border-forest-600 ring-1 ring-forest-600"
                      : "border-cream-200 opacity-80 hover:opacity-100"
                  )}
                >
                  <ProductImage src={url} alt={`${product.nameBn} ${i + 1}`} seed={`${product.id}-${i}`} className="h-full w-full" iconClassName="h-5 w-5" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ── Purchase panel ── */}
        <div className="flex flex-col">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link href={`/category/${product.categorySlug}`} className="rounded-full bg-terracotta-50 px-2.5 py-1 font-semibold text-terracotta-700 hover:bg-terracotta-100">
              {product.categoryName}
            </Link>
            {product.brandName && (
              <span className="rounded-full bg-cream-100 px-2.5 py-1 font-medium text-cream-900">
                ব্র্যান্ড: {product.brandName}
              </span>
            )}
            {product.isBestSeller && (
              <span className="rounded-full bg-gold-sheen px-2.5 py-1 font-bold text-forest-900">বেস্ট সেলার</span>
            )}
          </div>

          <h1 className="mt-3 text-2xl font-bold leading-snug sm:text-3xl">{product.nameBn}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{product.name}</p>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <RatingStars rating={product.ratingAvg} count={product.ratingCount} size="md" />
            <span className="text-sm text-muted-foreground">
              <strong className="text-foreground">{product.soldCount}</strong>+ বিক্রি হয়েছে
            </span>
            <a href="#reviews" className="text-sm font-semibold text-forest-700 hover:underline">
              রিভিউ দেখুন
            </a>
          </div>

          {/* price */}
          <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-xl border border-cream-200 bg-cream-50/60 px-4 py-3">
            <span className="text-3xl font-bold text-forest-800">{formatBDT(unitPrice)}</span>
            {discount > 0 && (
              <span className="text-lg text-muted-foreground line-through">{formatBDT(regularPrice)}</span>
            )}
            <span className="text-sm text-muted-foreground">/ {product.unit}</span>
            {discount > 0 && (
              <span className="rounded-md bg-terracotta-50 px-2 py-0.5 text-xs font-bold text-terracotta-700">
                আপনি বাঁচাচ্ছেন {formatBDT(regularPrice - unitPrice)}
              </span>
            )}
          </div>

          {/* variant selector */}
          {product.type === "VARIABLE" && product.variants.length > 0 && (
            <div className="mt-5">
              <p className="mb-2 text-sm font-bold">
                প্যাক সাইজ নির্বাচন করুন:
                {selectedVariant && <span className="ml-1 text-terracotta-700">({selectedVariant.title})</span>}
              </p>
              <div className="flex flex-wrap gap-2.5">
                {product.variants.map((v) => {
                  const vPrice = v.salePrice ?? v.regularPrice;
                  const vDiscount = discountPercent(v.regularPrice, v.salePrice);
                  const active = selectedVariantId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleVariantChange(v.id)}
                      disabled={v.stockQty <= 0}
                      className={cn(
                        "relative rounded-lg border-2 px-3.5 py-2 text-left transition-all",
                        active
                          ? "border-forest-600 bg-forest-50 shadow-soft"
                          : "border-cream-200 bg-card hover:border-cream-300",
                        v.stockQty <= 0 && "cursor-not-allowed opacity-50"
                      )}
                    >
                      <span className="block text-sm font-bold">{v.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        {formatBDT(vPrice)}
                        {vDiscount > 0 && <span className="ml-1 line-through">{formatBDT(v.regularPrice)}</span>}
                      </span>
                      {active && (
                        <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-forest-600 text-white">
                          <Check className="h-3 w-3" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* stock + quantity */}
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
            <div className="flex items-center rounded-lg border border-cream-300 bg-card">
              <button
                type="button"
                onClick={() => handleQuantityChange(quantity - 1)}
                disabled={quantity <= 1 || outOfStock}
                aria-label="পরিমাণ কমান"
                className="flex h-10 w-10 items-center justify-center rounded-l-lg transition hover:bg-cream-100 disabled:opacity-40"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-12 text-center text-base font-bold">{quantity}</span>
              <button
                type="button"
                onClick={() => handleQuantityChange(quantity + 1)}
                disabled={quantity >= maxStock || outOfStock}
                aria-label="পরিমাণ বাড়ান"
                className="flex h-10 w-10 items-center justify-center rounded-r-lg transition hover:bg-cream-100 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            <p className={cn("text-sm font-semibold", outOfStock ? "text-destructive" : stock <= 5 ? "text-terracotta-700" : "text-forest-700")}>
              {outOfStock
                ? "স্টক আউট — শীঘ্রই আসছে"
                : stock <= 5
                  ? `দ্রুত করুন! মাত্র ${stock} পিস বাকি`
                  : `${stock} পিস স্টকে আছে`}
            </p>
          </div>

          {/* CTAs */}
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Button
              onClick={handleAddToCart}
              disabled={outOfStock}
              className="h-12 gap-2 bg-forest-700 text-sm font-bold hover:bg-forest-800"
            >
              <ShoppingCart className="h-[1.15rem] w-[1.15rem]" />
              কার্টে যোগ করুন
            </Button>
            <a
              href="#instant-checkout"
              aria-disabled={outOfStock}
              onClick={(e) => outOfStock && e.preventDefault()}
              className={cn(
                "inline-flex h-12 items-center justify-center gap-2 rounded-md bg-terracotta-600 text-sm font-bold text-white shadow-soft transition-colors hover:bg-terracotta-700",
                outOfStock && "pointer-events-none opacity-50"
              )}
            >
              <Zap className="h-[1.15rem] w-[1.15rem] fill-current" />
              এখনই অর্ডার করুন
            </a>
          </div>

          {/* wishlist + contact */}
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Button
              variant="outline"
              onClick={handleWishlist}
              className="h-11 gap-2 border-cream-300 text-sm"
            >
              <Heart className={cn("h-4 w-4", inWishlist && "fill-terracotta-500 text-terracotta-600")} />
              {inWishlist ? "উইশলিস্টে আছে" : "উইশলিস্টে রাখুন"}
            </Button>
            <Button asChild variant="outline" className="h-11 gap-2 border-cream-300 text-sm">
              <a href={`https://wa.me/${whatsappNumber.replace(/^\+/, "")}?text=${waMessage}`} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="h-4 w-4 text-[#25D366]" />
                হোয়াটসঅ্যাপে জিজ্ঞেস করুন
              </a>
            </Button>
            <a
              href={`tel:${hotline}`}
              className="col-span-2 inline-flex h-11 items-center justify-center gap-2 rounded-md border border-forest-200 bg-forest-50 text-sm font-semibold text-forest-800 transition-colors hover:bg-forest-100"
            >
              <PhoneCall className="h-4 w-4" />
              সরাসরি কল করুন {hotline} — এই পণ্যের অর্ডার/তথ্যের জন্য
            </a>
          </div>

          {/* mini trust row */}
          <ul className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-forest-100 bg-forest-50/60 p-3 text-center">
            <li className="text-[11px] font-medium leading-tight text-forest-900 sm:text-xs">
              <ShieldCheck className="mx-auto mb-1 h-[1.15rem] w-[1.15rem] text-forest-700" />
              ১০০% খাঁটি গ্যারান্টি
            </li>
            <li className="text-[11px] font-medium leading-tight text-forest-900 sm:text-xs">
              <Truck className="mx-auto mb-1 h-[1.15rem] w-[1.15rem] text-forest-700" />
              দ্রুত হোম ডেলিভারি
            </li>
            <li className="text-[11px] font-medium leading-tight text-forest-900 sm:text-xs">
              <Lock className="mx-auto mb-1 h-[1.15rem] w-[1.15rem] text-forest-700" />
              ক্যাশ অন ডেলিভারি
            </li>
          </ul>
        </div>
      </div>

      {/* ── Landing storytelling blocks (server-rendered) ── */}
      <div className="mt-12 sm:mt-16">{children}</div>

      {/* ── Instant Checkout (embedded — NO /checkout page) ── */}
      <section id="instant-checkout" className="mt-12 scroll-mt-32 sm:mt-16">
        <div className="rounded-2xl border-2 border-forest-200 bg-gradient-to-b from-forest-50/70 to-card p-5 shadow-lifted sm:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-forest-200 pb-4">
            <div>
              <h2 className="flex items-center gap-2 text-xl font-bold text-forest-900 sm:text-2xl">
                <Package className="h-6 w-6 text-terracotta-600" />
                ইনস্ট্যান্ট অর্ডার ফর্ম
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                ফর্ম পূরণ করুন — নাম, মোবাইল ও ঠিকানা দিয়েই অর্ডার সম্পন্ন হবে। পণ্য হাতে পেয়ে মূল্য দিন।
              </p>
            </div>
            <div className="flex items-center gap-1.5 rounded-full bg-forest-700 px-3.5 py-1.5 text-xs font-bold text-cream-50">
              <Lock className="h-3.5 w-3.5" />
              সুরক্ষিত অর্ডার
            </div>
          </div>

          {outOfStock ? (
            <p className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-center text-sm font-semibold text-destructive">
              দুঃখিত! পণ্যটি বর্তমানে স্টক আউট — শীঘ্রই আবার স্টকে আসবে।
            </p>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
              <CheckoutForm
                items={checkoutItems}
                zones={zones}
                paymentMethods={paymentMethods}
                freeDeliveryThreshold={freeDeliveryThreshold}
                referralRules={referralRules}
                source="instant"
                onSuccess={handleInstantOrderSuccess}
              />

              {/* order recap aside */}
              <aside className="hidden lg:block">
                <div className="sticky top-32 rounded-xl border border-cream-200 bg-card p-4 shadow-soft">
                  <h3 className="mb-3 text-sm font-bold">অর্ডারের বিবরণ</h3>
                  {checkoutItems.map((item) => (
                    <div key={`${item.productId}-${item.variantId ?? "base"}`} className="flex items-center gap-3 border-b border-dashed border-cream-200 pb-3">
                      <ProductImage src={item.imageUrl} alt={item.productName} seed={item.productId} className="h-14 w-14 rounded-lg" iconClassName="h-5 w-5" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold leading-snug">{item.productName}</p>
                        {item.variantTitle && <p className="text-xs text-muted-foreground">{item.variantTitle}</p>}
                        <p className="text-xs text-muted-foreground">পরিমাণ: {item.quantity}</p>
                      </div>
                      <p className="text-sm font-bold text-forest-800">{formatBDT(item.unitPrice * item.quantity)}</p>
                    </div>
                  ))}
                  <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-forest-600" />
                    অর্ডার কনফার্মের পর স্টক সাথে সাথে সংরক্ষিত হয়
                  </p>
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-forest-600" />
                    সাহায্য লাগবে? কল করুন {hotline}
                  </p>
                </div>
              </aside>
            </div>
          )}
        </div>
      </section>

      {/* ── Sticky mobile order bar ── */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-cream-200 bg-card/95 px-4 py-2.5 backdrop-blur md:hidden" style={{ paddingRight: "4.5rem" }}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">{selectedVariant ? selectedVariant.title : product.nameBn}</p>
            <p className="text-lg font-bold leading-tight text-forest-800">
              {formatBDT(unitPrice * quantity)}
              {discount > 0 && <span className="ml-1.5 text-xs font-normal text-muted-foreground line-through">{formatBDT(regularPrice * quantity)}</span>}
            </p>
          </div>
          <a
            href="#instant-checkout"
            onClick={(e) => outOfStock && e.preventDefault()}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md bg-terracotta-600 px-4 text-sm font-bold text-white",
              outOfStock && "pointer-events-none opacity-50"
            )}
          >
            <Zap className="h-4 w-4 fill-current" />
            অর্ডার করুন
          </a>
        </div>
      </div>

      {/* thank you modal */}
      <ThankYouDialog
        open={thankYouOpen}
        onOpenChange={(open) => {
          setThankYouOpen(open);
          if (!open) setThankYou(null);
        }}
        result={thankYou}
        total={thankYou?.total}
      />
    </>
  );
}

/* Breadcrumb helper (server-safe — pure markup) */
export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="ব্রেডকাম্ব" className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
      {items.map((item, i) => (
        <span key={`${item.label}-${i}`} className="flex items-center gap-1">
          {i > 0 && <ChevronRight className="h-3 w-3" />}
          {item.href ? (
            <Link href={item.href} className="hover:text-forest-700">
              {item.label}
            </Link>
          ) : (
            <span className="font-semibold text-foreground">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
