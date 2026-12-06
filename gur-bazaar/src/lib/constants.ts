/**
 * Shared domain constants — labels, status maps and config keys.
 * Bangla-first UI: every status has a Bangla display label.
 */

import type { OrderStatus, OrderSource, PaymentCode, PaymentStatus } from "@prisma/client";

export const APP_NAME = "খাঁটি বাজার";
export const APP_NAME_EN = "Khati Bazar";

export const FREE_DELIVERY_THRESHOLD_DEFAULT = Number(process.env.DEFAULT_FREE_DELIVERY_THRESHOLD ?? 1500);

export const ORDER_STATUS_LABELS: Record<OrderStatus, { bn: string; en: string; color: string }> = {
  PENDING: { bn: "অপেক্ষমাণ", en: "Pending", color: "bg-gold-100 text-gold-800 border-gold-200" },
  CONFIRMED: { bn: "নিশ্চিত", en: "Confirmed", color: "bg-forest-100 text-forest-800 border-forest-200" },
  PACKAGING: { bn: "প্যাকেজিং চলছে", en: "Packaging", color: "bg-cream-200 text-cream-900 border-cream-300" },
  SHIPPED: { bn: "শিপমেন্টে", en: "Shipped", color: "bg-blue-100 text-blue-800 border-blue-200" },
  DELIVERED: { bn: "ডেলিভারি সম্পন্ন", en: "Delivered", color: "bg-forest-200 text-forest-900 border-forest-300" },
  CANCELLED: { bn: "বাতিল", en: "Cancelled", color: "bg-red-100 text-red-800 border-red-200" },
  RETURNED: { bn: "ফেরত", en: "Returned", color: "bg-terracotta-100 text-terracotta-800 border-terracotta-200" },
};

/**
 * Allowed status workflow transitions (admin order management).
 * CANCELLED / RETURNED are terminal — stock restore & referral reversal
 * run exactly once when the order enters them.
 */
export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PACKAGING", "CANCELLED"],
  PACKAGING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "RETURNED"],
  DELIVERED: ["RETURNED"],
  CANCELLED: [],
  RETURNED: [],
};

/** Timeline order used by /track-order */
export const ORDER_STATUS_TIMELINE: OrderStatus[] = [
  "PENDING",
  "CONFIRMED",
  "PACKAGING",
  "SHIPPED",
  "DELIVERED",
];

export const ORDER_SOURCE_LABELS: Record<OrderSource, { bn: string; en: string }> = {
  WEBSITE: { bn: "ওয়েবসাইট", en: "Website" },
  POS: { bn: "পিওএস (দোকান)", en: "POS" },
  CALL: { bn: "ফোন কল", en: "Call" },
  MESSENGER: { bn: "মেসেঞ্জার", en: "Messenger" },
  WHATSAPP: { bn: "হোয়াটসঅ্যাপ", en: "WhatsApp" },
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, { bn: string; en: string }> = {
  PENDING: { bn: "অপরিশোধিত", en: "Unpaid" },
  ADVANCED: { bn: "অগ্রিম", en: "Advance paid" },
  PAID: { bn: "পরিশোধিত", en: "Paid" },
  PARTIAL_REFUND: { bn: "আংশিক রিফান্ড", en: "Partial refund" },
  REFUNDED: { bn: "রিফান্ড সম্পন্ন", en: "Refunded" },
  FAILED: { bn: "ব্যর্থ", en: "Failed" },
};

export const PAYMENT_CODE_LABELS: Record<PaymentCode, { bn: string; en: string }> = {
  COD: { bn: "ক্যাশ অন ডেলিভারি", en: "Cash on Delivery" },
  BKASH: { bn: "বিকাশ", en: "bKash" },
  NAGAD: { bn: "নগদ", en: "Nagad" },
  SSLCOMMERZ: { bn: "এসএসএল কমার্জ", en: "SSLCommerz" },
};

export const DELIVERY_ZONE_OPTIONS = ["INSIDE_DHAKA", "SUB_DHAKA", "OUTSIDE_DHAKA"] as const;
export type DeliveryZoneKey = (typeof DELIVERY_ZONE_OPTIONS)[number];

export const DELIVERY_ZONE_LABELS: Record<DeliveryZoneKey, { bn: string; en: string }> = {
  INSIDE_DHAKA: { bn: "ঢাকার ভিতরে", en: "Inside Dhaka" },
  SUB_DHAKA: { bn: "ঢাকার পাশে", en: "Sub-Dhaka" },
  OUTSIDE_DHAKA: { bn: "ঢাকার বাইরে", en: "Outside Dhaka" },
};

/** StoreSetting keys (single source of truth for admin settings + storefront reads) */
export const STORE_SETTING_KEYS = {
  BRAND_NAME: "brand_name",
  BRAND_NAME_EN: "brand_name_en",
  TAGLINE: "tagline",
  LOGO_URL: "logo_url",
  FAVICON_URL: "favicon_url",
  HOTLINE: "hotline",
  WHATSAPP_NUMBER: "whatsapp_number",
  SUPPORT_EMAIL: "support_email",
  ADDRESS: "address",
  ANNOUNCEMENT_TEXT: "announcement_text",
  FREE_DELIVERY_THRESHOLD: "free_delivery_threshold",
  SOCIAL_FACEBOOK: "social_facebook",
  SOCIAL_INSTAGRAM: "social_instagram",
  SOCIAL_YOUTUBE: "social_youtube",
  SOCIAL_TIKTOK: "social_tiktok",
  BRAND_STORY: "brand_story",
  // referral engine
  REFERRAL_ENABLED: "referral_enabled", // true | false — master switch
  REFERRER_REWARD_TYPE: "referrer_reward_type", // PERCENTAGE | FIXED
  REFERRER_REWARD_VALUE: "referrer_reward_value",
  REFEREE_DISCOUNT_TYPE: "referee_discount_type",
  REFEREE_DISCOUNT_VALUE: "referee_discount_value",
  REFERRAL_MIN_ORDER: "referral_min_order",
  // courier webhook ingestion
  COURIER_WEBHOOK_SECRET: "courier_webhook_secret",
  // tracking & pixels
  META_PIXEL_ID: "meta_pixel_id",
  META_CAPI_ACCESS_TOKEN: "meta_capi_access_token",
  META_TEST_EVENT_CODE: "meta_test_event_code",
  GA4_MEASUREMENT_ID: "ga4_measurement_id",
  GA4_API_SECRET: "ga4_api_secret",
  GTM_CONTAINER_ID: "gtm_container_id",
  TIKTOK_PIXEL_ID: "tiktok_pixel_id",
  CUSTOM_HEAD_SCRIPTS: "custom_head_scripts",
  CUSTOM_BODY_SCRIPTS: "custom_body_scripts",
} as const;

export type StoreSettingKey = (typeof STORE_SETTING_KEYS)[keyof typeof STORE_SETTING_KEYS];

/** RBAC permission catalogue — seeded into Permission table, enforced by lib/auth/rbac.ts */
export const RBAC_PERMISSIONS = [
  { key: "products.read", module: "products", action: "read", nameBn: "পণ্য দেখা", description: "View products & categories" },
  { key: "products.write", module: "products", action: "write", nameBn: "পণ্য পরিবর্তন", description: "Create/update/delete products, categories, brands, attributes" },
  { key: "inventory.read", module: "inventory", action: "read", nameBn: "স্টক দেখা", description: "View stock levels & inventory logs" },
  { key: "inventory.manage", module: "inventory", action: "manage", nameBn: "স্টক ব্যবস্থাপনা", description: "Stock adjustments, purchase, damage, return entries" },
  { key: "orders.read", module: "orders", action: "read", nameBn: "অর্ডার দেখা", description: "View online & POS orders" },
  { key: "orders.manage", module: "orders", action: "manage", nameBn: "অর্ডার ব্যবস্থাপনা", description: "Status updates, invoices, notes, courier push" },
  { key: "pos.access", module: "pos", action: "access", nameBn: "পিওএস ব্যবহার", description: "Use POS / manual order entry" },
  { key: "customers.read", module: "customers", action: "read", nameBn: "কাস্টমার দেখা", description: "View customer directory" },
  { key: "customers.manage", module: "customers", action: "manage", nameBn: "কাস্টমার ব্যবস্থাপনা", description: "Tags, blocking, reward adjustments" },
  { key: "marketing.read", module: "marketing", action: "read", nameBn: "মার্কেটিং দেখা", description: "View campaigns & coupons" },
  { key: "marketing.manage", module: "marketing", action: "manage", nameBn: "মার্কেটিং ব্যবস্থাপনা", description: "Campaigns, coupons, banners, referral rules" },
  { key: "couriers.manage", module: "couriers", action: "manage", nameBn: "কুরিয়ার ব্যবস্থাপনা", description: "Courier config, delivery zones, consignments" },
  { key: "payments.manage", module: "payments", action: "manage", nameBn: "পেমেন্ট ব্যবস্থাপনা", description: "Payment method configuration" },
  { key: "reports.view", module: "reports", action: "view", nameBn: "রিপোর্ট দেখা", description: "Reports & analytics, CSV export" },
  { key: "settings.manage", module: "settings", action: "manage", nameBn: "সেটিংস ব্যবস্থাপনা", description: "Store settings, scripts & pixels" },
  { key: "users.manage", module: "users", action: "manage", nameBn: "ইউজার ব্যবস্থাপনা", description: "Roles, staff users, activity logs" },
  { key: "tracking.read", module: "tracking", action: "read", nameBn: "ট্র্যাকিং লগ দেখা", description: "View tracking event logs" },
] as const;

export type RBACPermissionKey = (typeof RBAC_PERMISSIONS)[number]["key"];

/** System role definitions → seeded in prisma/seed.ts */
export const RBAC_ROLES = [
  {
    name: "SUPER_ADMIN",
    nameBn: "সুপার অ্যাডমিন",
    description: "Full access to every module including user & settings management.",
    permissions: "*" as const,
  },
  {
    name: "STORE_MANAGER",
    nameBn: "স্টোর ম্যানেজার",
    description: "Manages products, orders, marketing and reports. No user management.",
    permissions: [
      "products.read", "products.write",
      "inventory.read", "inventory.manage",
      "orders.read", "orders.manage",
      "pos.access",
      "customers.read", "customers.manage",
      "marketing.read", "marketing.manage",
      "couriers.manage",
      "reports.view",
      "tracking.read",
    ],
  },
  {
    name: "ORDER_AGENT",
    nameBn: "অর্ডার এজেন্ট",
    description: "Handles phone/Messenger/WhatsApp orders, POS and order status updates.",
    permissions: [
      "products.read",
      "orders.read", "orders.manage",
      "pos.access",
      "customers.read",
      "reports.view",
    ],
  },
  {
    name: "INVENTORY_MANAGER",
    nameBn: "ইনভেন্টরি ম্যানেজার",
    description: "Manages stock, purchases and product catalog data.",
    permissions: [
      "products.read", "products.write",
      "inventory.read", "inventory.manage",
      "reports.view",
    ],
  },
] as const;
