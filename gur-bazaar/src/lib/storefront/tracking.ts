import "server-only";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { STORE_SETTING_KEYS } from "@/lib/constants";

/**
 * Tracking & scripts settings for storefront injection — configured from
 * /admin/settings (tab "ট্র্যাকিং ও স্ক্রিপ্ট"), stored in StoreSetting.
 * Secrets (CAPI token / GA4 API secret) are only ever consumed server-side
 * (script init + /lib/tracking/server.ts dispatchers).
 */

export interface TrackingSettings {
  metaPixelId: string;
  metaCapiAccessToken: string;
  metaTestEventCode: string;
  ga4MeasurementId: string;
  ga4ApiSecret: string;
  gtmContainerId: string;
  tiktokPixelId: string;
  customHeadScripts: string;
  customBodyScripts: string;
}

const EMPTY: TrackingSettings = {
  metaPixelId: "",
  metaCapiAccessToken: "",
  metaTestEventCode: "",
  ga4MeasurementId: "",
  ga4ApiSecret: "",
  gtmContainerId: "",
  tiktokPixelId: "",
  customHeadScripts: "",
  customBodyScripts: "",
};

export async function getTrackingSettings(): Promise<TrackingSettings> {
  if (!isDatabaseConfigured()) return EMPTY;
  try {
    const rows = await prisma.storeSetting.findMany({
      where: {
        key: {
          in: [
            STORE_SETTING_KEYS.META_PIXEL_ID,
            STORE_SETTING_KEYS.META_CAPI_ACCESS_TOKEN,
            STORE_SETTING_KEYS.META_TEST_EVENT_CODE,
            STORE_SETTING_KEYS.GA4_MEASUREMENT_ID,
            STORE_SETTING_KEYS.GA4_API_SECRET,
            STORE_SETTING_KEYS.GTM_CONTAINER_ID,
            STORE_SETTING_KEYS.TIKTOK_PIXEL_ID,
            STORE_SETTING_KEYS.CUSTOM_HEAD_SCRIPTS,
            STORE_SETTING_KEYS.CUSTOM_BODY_SCRIPTS,
          ],
        },
      },
      select: { key: true, value: true },
    });
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const str = (key: string) => (typeof map.get(key) === "string" ? (map.get(key) as string) : "");
    return {
      metaPixelId: str(STORE_SETTING_KEYS.META_PIXEL_ID),
      metaCapiAccessToken: str(STORE_SETTING_KEYS.META_CAPI_ACCESS_TOKEN),
      metaTestEventCode: str(STORE_SETTING_KEYS.META_TEST_EVENT_CODE),
      ga4MeasurementId: str(STORE_SETTING_KEYS.GA4_MEASUREMENT_ID),
      ga4ApiSecret: str(STORE_SETTING_KEYS.GA4_API_SECRET),
      gtmContainerId: str(STORE_SETTING_KEYS.GTM_CONTAINER_ID),
      tiktokPixelId: str(STORE_SETTING_KEYS.TIKTOK_PIXEL_ID),
      customHeadScripts: str(STORE_SETTING_KEYS.CUSTOM_HEAD_SCRIPTS),
      customBodyScripts: str(STORE_SETTING_KEYS.CUSTOM_BODY_SCRIPTS),
    };
  } catch {
    return EMPTY;
  }
}
