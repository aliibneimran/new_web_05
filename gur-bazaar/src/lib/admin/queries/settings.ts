import "server-only";

import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { STORE_SETTING_KEYS } from "@/lib/constants";

/**
 * /admin/settings page data — all StoreSetting rows grouped by tab, the
 * banner manager rows and the TrackingEventLog viewer rows.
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

/* ─────────────────────── tracking event log viewer ───────────────────── */

export interface TrackingLogRow {
  id: string;
  eventId: string;
  eventName: string;
  platform: string;
  status: string;
  errorMessage: string | null;
  requestPayload: Record<string, unknown> | null;
  responsePayload: Record<string, unknown> | null;
  createdAt: Date;
}

export interface TrackingLogPage {
  configured: boolean;
  rows: TrackingLogRow[];
  summary: { total: number; success: number; failed: number; skipped: number; last24h: number };
}

export async function getTrackingEventLogs(): Promise<TrackingLogPage> {
  if (!isDatabaseConfigured()) {
    return { configured: false, rows: [], summary: { total: 0, success: 0, failed: 0, skipped: 0, last24h: 0 } };
  }

  const [rows, statusGroups, last24h] = await Promise.all([
    prisma.trackingEventLog.findMany({ orderBy: { createdAt: "desc" }, take: 80 }),
    prisma.trackingEventLog.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.trackingEventLog.count({ where: { createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } }),
  ]);

  const summary = { total: 0, success: 0, failed: 0, skipped: 0, last24h };
  for (const g of statusGroups) {
    summary.total += g._count._all;
    if (g.status === "SUCCESS") summary.success = g._count._all;
    if (g.status === "FAILED") summary.failed = g._count._all;
    if (g.status === "SKIPPED") summary.skipped = g._count._all;
  }

  return {
    configured: true,
    rows: rows.map((r) => ({
      id: r.id,
      eventId: r.eventId,
      eventName: r.eventName,
      platform: r.platform,
      status: r.status,
      errorMessage: r.errorMessage,
      requestPayload:
        r.requestPayload && typeof r.requestPayload === "object" && !Array.isArray(r.requestPayload)
          ? (r.requestPayload as Record<string, unknown>)
          : null,
      responsePayload:
        r.responsePayload && typeof r.responsePayload === "object" && !Array.isArray(r.responsePayload)
          ? (r.responsePayload as Record<string, unknown>)
          : null,
      createdAt: r.createdAt,
    })),
    summary,
  };
}
