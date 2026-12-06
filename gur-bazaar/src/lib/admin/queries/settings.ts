import "server-only";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { STORE_SETTING_KEYS } from "@/lib/constants";

/**
 * /admin/settings page data — all StoreSetting rows grouped by tab plus the
 * banner manager rows.
 */

export interface SettingsPageData {
  configured: boolean;
  settings: Record<string, string>;
  banners: {
    id: string;
    title: string;
    titleBn: string | null;
    subtitle: string | null;
    subtitleBn: string | null;
    imageUrl: string;
    linkUrl: string | null;
    position: string;
    sortOrder: number;
    isActive: boolean;
  }[];
}

const SETTING_KEYS = Object.values(STORE_SETTING_KEYS) as string[];

export async function getSettingsPageData(): Promise<SettingsPageData> {
  if (!isDatabaseConfigured()) {
    return { configured: false, settings: {}, banners: [] };
  }

  const [rows, banners] = await Promise.all([
    prisma.storeSetting.findMany({ where: { key: { in: SETTING_KEYS } } }),
    prisma.banner.findMany({ orderBy: [{ position: "asc" }, { sortOrder: "asc" }] }),
  ]);

  const settings: Record<string, string> = {};
  for (const row of rows) {
    settings[row.key] =
      typeof row.value === "string"
        ? row.value
        : row.value === null || row.value === undefined
          ? ""
          : String(row.value);
  }

  return {
    configured: true,
    settings,
    banners: banners.map((b) => ({
      id: b.id,
      title: b.title,
      titleBn: b.titleBn,
      subtitle: b.subtitle,
      subtitleBn: b.subtitleBn,
      imageUrl: b.imageUrl,
      linkUrl: b.linkUrl,
      position: b.position,
      sortOrder: b.sortOrder,
      isActive: b.isActive,
    })),
  };
}
