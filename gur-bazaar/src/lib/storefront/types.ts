/**
 * Storefront view-model types — serialized shapes shared by server queries,
 * demo fallback data, API routes and client components.
 * (Dates are ISO strings so these objects can cross the server/client boundary.)
 */

import type { LandingContent } from "@/lib/landing-content";
import type { DiscountType, PaymentCode } from "@prisma/client";

export interface StoreVariant {
  id: string;
  sku: string;
  title: string;
  regularPrice: number;
  salePrice: number | null;
  stockQty: number;
  lowStockThreshold: number;
  imageUrl: string | null;
  isDefault: boolean;
}

/** Compact variant snapshot used by product cards for Add-to-Cart. */
export interface CardDefaultVariant {
  id: string;
  sku: string;
  title: string;
  unitPrice: number;
  regularPrice: number;
  maxStock: number;
  imageUrl: string | null;
}

export interface StoreProductCard {
  id: string;
  name: string;
  nameBn: string;
  slug: string;
  unit: string;
  type: "SIMPLE" | "VARIABLE";
  tags: string[];
  ratingAvg: number;
  ratingCount: number;
  soldCount: number;
  /** Parent display pricing (default variant for VARIABLE products — seed keeps these in sync). */
  regularPrice: number;
  salePrice: number | null;
  totalStock: number;
  /** Present for VARIABLE products — the default variant the card adds to cart. */
  defaultVariant?: CardDefaultVariant;
  imageUrl: string | null;
  imageAlt: string | null;
  categoryName: string;
  categorySlug: string;
  brandName: string | null;
  isFeatured: boolean;
  isBestSeller: boolean;
  createdAt: string;
}

export interface StoreProductDetail extends StoreProductCard {
  shortDescription: string | null;
  description: string | null;
  metaDescription: string | null;
  images: { url: string; alt: string | null }[];
  variants: StoreVariant[];
  landing: LandingContent;
}

export interface StoreCategory {
  id: string;
  name: string;
  nameBn: string;
  slug: string;
  imageUrl: string | null;
  description: string | null;
  sortOrder: number;
  children: StoreCategory[];
}

export interface StoreBrand {
  id: string;
  name: string;
  nameBn: string | null;
  slug: string;
  logoUrl: string | null;
}

export interface StoreZone {
  id: string;
  name: string;
  nameBn: string | null;
  charge: number;
  estimatedDays: string | null;
  freeDeliveryThreshold: number | null;
}

export interface StorePaymentMethod {
  id: string;
  code: PaymentCode;
  name: string;
  nameBn: string | null;
  instructions: string | null;
  accountNumber: string | null;
  isOnline: boolean;
}

export interface StoreReview {
  id: string;
  customerName: string;
  rating: number;
  title: string | null;
  comment: string | null;
  isVerifiedPurchase: boolean;
  createdAt: string;
  productName?: string;
  productSlug?: string;
}

export interface StoreCampaign {
  id: string;
  name: string;
  nameBn: string | null;
  slug: string;
  discountType: DiscountType;
  discountValue: number;
  startsAt: string;
  endsAt: string;
}

export interface HeroBannerSlide {
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  linkUrl: string | null;
  ctaLabel: string;
}

/* ───────────────────────────── Checkout ─────────────────────────────── */

export interface CheckoutItem {
  productId: string;
  variantId: string | null;
  productName: string;
  variantTitle: string | null;
  sku: string | null;
  imageUrl: string | null;
  unitPrice: number;
  regularPrice: number;
  costPrice: number | null;
  quantity: number;
  maxStock: number;
}

export interface AppliedCoupon {
  code: string;
  description: string | null;
  discountType: DiscountType;
  value: number;
  discountAmount: number;
}

/* ────────────────────────────── Orders ─────────────────────────────── */

export interface StoreOrderItem {
  productName: string;
  variantTitle: string | null;
  sku: string | null;
  imageUrl: string | null;
  unitPrice: number;
  quantity: number;
  subtotal: number;
}

export interface StoreOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  deliveryZoneName: string;
  deliveryCharge: number;
  subtotal: number;
  discountAmount: number;
  couponCode: string | null;
  referralDiscount: number;
  rewardDiscount: number;
  total: number;
  paymentMethodCode: PaymentCode | null;
  paymentStatus: string;
  paymentTrxId: string | null;
  status: string;
  source: string;
  customerNote: string | null;
  createdAt: string;
  estimatedDeliveryNote?: string | null;
  items: StoreOrderItem[];
}

export interface ReferralProfile {
  name: string;
  phone: string;
  referralCode: string | null;
  rewardBalance: number;
  totalOrders: number;
}

export type { LandingContent };
