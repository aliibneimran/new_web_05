import type { Metadata } from "next";

import { CartDrawer } from "@/components/storefront/cart-drawer";
import { FloatingActions } from "@/components/storefront/floating-actions";
import { SiteFooter } from "@/components/storefront/site-footer";
import { SiteHeader } from "@/components/storefront/site-header";
import { TrackingProvider } from "@/components/tracking/TrackingProvider";
import { getTrackingSettings } from "@/lib/storefront/tracking";
import { getPublicSettings } from "@/lib/storefront/settings";
import { getDeliveryZones, getPaymentMethods, getStoreCategories } from "@/lib/storefront/queries";

/**
 * Storefront route-group layout — header (announcement + nav + search +
 * wishlist/cart badges), footer, floating WhatsApp/Call actions and the global
 * Cart Drawer (with embedded Quick Checkout). /admin keeps its own layout.
 */

export const metadata: Metadata = {
  title: {
    default: "খাঁটি বাজার | খেজুরের গুড়, খাঁটি মধু ও ঘানি ঘি",
    template: "%s | খাঁটি বাজার",
  },
  description:
    "১০০% খাঁটি খেজুরের গুড়, সুন্দরবনের মধু, ঘানি ঘি ও অর্গানিক পণ্য — সারা বাংলাদেশে হোম ডেলিভারি, ক্যাশ অন ডেলিভারি।",
};

export default async function StorefrontLayout({ children }: { children: React.ReactNode }) {
  const [settings, categories, zones, paymentMethods, trackingSettings] = await Promise.all([
    getPublicSettings(),
    getStoreCategories(),
    getDeliveryZones(),
    getPaymentMethods(),
    getTrackingSettings(),
  ]);

  return (
    <div className="flex min-h-screen flex-col">
      {/* GTM / GA4 / Meta Pixel / TikTok + unified trackEvent (StoreSetting-driven) */}
      <TrackingProvider settings={trackingSettings} />

      <SiteHeader
        categories={categories}
        announcementText={settings.announcementText}
        hotline={settings.hotline}
      />

      <main className="flex-1">{children}</main>

      <SiteFooter settings={settings} categories={categories} paymentMethods={paymentMethods} />

      {/* Global cart drawer with embedded Quick Checkout */}
      <CartDrawer
        zones={zones}
        paymentMethods={paymentMethods}
        freeDeliveryThreshold={settings.freeDeliveryThreshold}
        referralRules={{
          refereeDiscountType: settings.referral.refereeDiscountType,
          refereeDiscountValue: settings.referral.refereeDiscountValue,
          minOrder: settings.referral.minOrder,
        }}
      />

      <FloatingActions hotline={settings.hotline} whatsappNumber={settings.whatsappNumber} />
    </div>
  );
}
