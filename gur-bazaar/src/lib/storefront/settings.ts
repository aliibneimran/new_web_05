import "server-only";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { APP_NAME, APP_NAME_EN, FREE_DELIVERY_THRESHOLD_DEFAULT, STORE_SETTING_KEYS } from "@/lib/constants";

/**
 * Public storefront settings — read from StoreSetting rows (admin-editable),
 * with safe defaults so the storefront never hard-fails on a fresh install.
 * Zero hardcoded credentials: hotline/whatsapp/pixels all come from the DB
 * (seeded defaults) or env fallbacks defined here.
 */

export interface PublicSettings {
  brandName: string;
  brandNameEn: string;
  tagline: string;
  hotline: string;
  whatsappNumber: string;
  supportEmail: string;
  address: string;
  announcementText: string;
  freeDeliveryThreshold: number;
  socialFacebook: string;
  socialInstagram: string;
  socialYoutube: string;
  socialTiktok: string;
  brandStory: string;
  referral: {
    referrerRewardType: "PERCENTAGE" | "FIXED";
    referrerRewardValue: number;
    refereeDiscountType: "PERCENTAGE" | "FIXED";
    refereeDiscountValue: number;
    minOrder: number;
  };
}

const DEFAULT_SETTINGS: PublicSettings = {
  brandName: APP_NAME,
  brandNameEn: APP_NAME_EN,
  tagline: "১০০% খাঁটি অর্গানিক পণ্য — সরাসরি উৎপাদক থেকে আপনার ঘরে",
  hotline: "01712-345678",
  whatsappNumber: "8801712345678",
  supportEmail: "support@khatibazar.com",
  address: "বাড়ি ১২, রোড ৫, ধানমন্ডি, ঢাকা-১২০৫",
  announcementText: "১,৫০০৳+ অর্ডারে ফ্রি ডেলিভারি! সারা দেশে ক্যাশ অন ডেলিভারি",
  freeDeliveryThreshold: FREE_DELIVERY_THRESHOLD_DEFAULT,
  socialFacebook: "https://facebook.com/khatibazar",
  socialInstagram: "https://instagram.com/khatibazar",
  socialYoutube: "",
  socialTiktok: "",
  brandStory:
    "২০১৯ সালে চান্দপুরের এক গুড়-কারিগরের পরিবার থেকে যাত্রা শুরু — আজ সারা বাংলাদেশে ২০,০০০+ পরিবার খাঁটি বাজারের নির্ভরতা। আমরা মাঝখানের কোনো ফড়িয়া ছাড়াই সরাসরি উৎপাদকের কাছ থেকে সংগ্রহ করি।",
  referral: {
    referrerRewardType: "FIXED",
    referrerRewardValue: 50,
    refereeDiscountType: "PERCENTAGE",
    refereeDiscountValue: 5,
    minOrder: 500,
  },
};

function asString(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** Read all storefront-relevant settings in one query; falls back to defaults. */
export async function getPublicSettings(): Promise<PublicSettings> {
  if (!isDatabaseConfigured()) return DEFAULT_SETTINGS;

  try {
    const rows = await prisma.storeSetting.findMany({
      where: { key: { in: Object.values(STORE_SETTING_KEYS) } },
      select: { key: true, value: true },
    });
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const s = (key: string) => map.get(key);
    const str = (key: string, fb: string) => asString(s(key), fb);
    const num = (key: string, fb: number) => asNumber(s(key), fb);

    const refType = str(STORE_SETTING_KEYS.REFERRER_REWARD_TYPE, "FIXED");
    const refDiscType = str(STORE_SETTING_KEYS.REFEREE_DISCOUNT_TYPE, "PERCENTAGE");

    return {
      ...DEFAULT_SETTINGS,
      brandName: str(STORE_SETTING_KEYS.BRAND_NAME, DEFAULT_SETTINGS.brandName),
      brandNameEn: str(STORE_SETTING_KEYS.BRAND_NAME_EN, DEFAULT_SETTINGS.brandNameEn),
      tagline: str(STORE_SETTING_KEYS.TAGLINE, DEFAULT_SETTINGS.tagline),
      hotline: str(STORE_SETTING_KEYS.HOTLINE, DEFAULT_SETTINGS.hotline),
      whatsappNumber: str(STORE_SETTING_KEYS.WHATSAPP_NUMBER, DEFAULT_SETTINGS.whatsappNumber),
      supportEmail: str(STORE_SETTING_KEYS.SUPPORT_EMAIL, DEFAULT_SETTINGS.supportEmail),
      address: str(STORE_SETTING_KEYS.ADDRESS, DEFAULT_SETTINGS.address),
      announcementText: str(STORE_SETTING_KEYS.ANNOUNCEMENT_TEXT, DEFAULT_SETTINGS.announcementText),
      freeDeliveryThreshold: num(STORE_SETTING_KEYS.FREE_DELIVERY_THRESHOLD, DEFAULT_SETTINGS.freeDeliveryThreshold),
      socialFacebook: str(STORE_SETTING_KEYS.SOCIAL_FACEBOOK, DEFAULT_SETTINGS.socialFacebook),
      socialInstagram: str(STORE_SETTING_KEYS.SOCIAL_INSTAGRAM, DEFAULT_SETTINGS.socialInstagram),
      socialYoutube: str(STORE_SETTING_KEYS.SOCIAL_YOUTUBE, ""),
      socialTiktok: str(STORE_SETTING_KEYS.SOCIAL_TIKTOK, ""),
      brandStory: str(STORE_SETTING_KEYS.BRAND_STORY, DEFAULT_SETTINGS.brandStory),
      referral: {
        referrerRewardType: refType === "PERCENTAGE" ? "PERCENTAGE" : "FIXED",
        referrerRewardValue: num(STORE_SETTING_KEYS.REFERRER_REWARD_VALUE, 50),
        refereeDiscountType: refDiscType === "FIXED" ? "FIXED" : "PERCENTAGE",
        refereeDiscountValue: num(STORE_SETTING_KEYS.REFEREE_DISCOUNT_VALUE, 5),
        minOrder: num(STORE_SETTING_KEYS.REFERRAL_MIN_ORDER, 500),
      },
    };
  } catch (error) {
    console.error("[settings] failed to load, using defaults:", error);
    return DEFAULT_SETTINGS;
  }
}
